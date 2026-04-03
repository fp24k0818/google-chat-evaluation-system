/**
 * WebApp.gs
 * GAS Webアプリ エントリーポイント
 *
 * doGet(e) でクエリパラメータ "page" を見て表示画面を切り替える：
 *   ?page=vote    → 機能② 月間投票フォーム
 *   ?page=result  → 機能③ アンケート結果共有画面（?month=YYYY-MM）
 *   ?page=admin   → 機能④ 管理者集計ダッシュボード（?from=YYYY-MM&to=YYYY-MM）
 *   （省略時）    → インデックスページ
 *
 * doPost(e) で投票フォームの送信データを受け取り保存する
 */

// ============================================================
// doGet：ページルーティング
// ============================================================

/**
 * HTTP GET リクエストを処理するエントリーポイント
 * @param {Object} e  クエリパラメータオブジェクト
 * @return {HtmlOutput}
 */
function doGet(e) {
  try {
    var params = e && e.parameter ? e.parameter : {};
    var page   = params.page || 'index';

    switch (page) {
      case 'vote':
        return serveVoteForm(params);
      case 'result':
        return serveResultView(params);
      case 'admin':
        return serveAdminDashboard(params);
      default:
        return serveIndexPage();
    }
  } catch (err) {
    Logger.log('doGet エラー: ' + err.message);
    return HtmlService.createHtmlOutput(
      '<h2>エラーが発生しました</h2><p>' + err.message + '</p>'
    ).setTitle('エラー');
  }
}

// ============================================================
// 機能②：月間投票フォーム
// ============================================================

/**
 * 月間投票フォームページを返す
 * @param {Object} params  クエリパラメータ
 * @return {HtmlOutput}
 */
function serveVoteForm(params) {
  var template = HtmlService.createTemplateFromFile('VoteForm');

  // 表示対象の年月（未指定時は当月）
  var now = new Date();
  var defaultMonth = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM');
  template.currentMonth = params.month || defaultMonth;

  return template.evaluate()
    .setTitle('社内相互評価 - 月間投票フォーム')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * 指定月の評価ログをJSON形式で返す（クライアントサイドから呼ばれる）
 * @param {string} yearMonth  例: "2025-04"
 * @return {Array<Object>}
 */
function getEvalListForVote(yearMonth) {
  try {
    return getEvalLogByMonth(yearMonth);
  } catch (e) {
    Logger.log('getEvalListForVote エラー: ' + e.message);
    return [];
  }
}

/**
 * 投票フォームの送信を処理する（クライアントサイドから呼ばれる）
 * @param {Object} formData  { voter, evalId, reason }
 * @return {Object} { success: boolean, message: string }
 */
function submitVote(formData) {
  try {
    // バリデーション
    if (!formData.voter || formData.voter.trim() === '') {
      return { success: false, message: '投票者名を入力してください' };
    }
    if (!formData.evalId) {
      return { success: false, message: '評価を選択してください' };
    }

    var rowNum = appendVoteLog(
      formData.voter.trim(),
      Number(formData.evalId),
      formData.reason ? formData.reason.trim() : ''
    );

    return { success: true, message: '投票が完了しました（記録ID: #' + rowNum + '）' };
  } catch (e) {
    Logger.log('submitVote エラー: ' + e.message);
    return { success: false, message: 'サーバーエラー: ' + e.message };
  }
}

// ============================================================
// 機能③：アンケート結果共有画面
// ============================================================

/**
 * 結果共有ページを返す
 * @param {Object} params  クエリパラメータ（month=YYYY-MM）
 * @return {HtmlOutput}
 */
function serveResultView(params) {
  var template = HtmlService.createTemplateFromFile('ResultView');

  var now = new Date();
  var defaultMonth = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM');
  var yearMonth = params.month || defaultMonth;

  // 集計データをテンプレートに渡す
  template.yearMonth  = yearMonth;
  template.resultData = JSON.stringify(aggregateVoteResult(yearMonth));

  return template.evaluate()
    .setTitle('社内相互評価 - ' + yearMonth + ' 結果')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * 指定月の投票集計結果を返す（クライアントサイドから呼ばれる）
 * @param {string} yearMonth
 * @return {Object}
 */
function getResultData(yearMonth) {
  try {
    return aggregateVoteResult(yearMonth);
  } catch (e) {
    Logger.log('getResultData エラー: ' + e.message);
    return { topEvals: [], allVotes: [] };
  }
}

// ============================================================
// 機能④：管理者集計ダッシュボード
// ============================================================

/**
 * 管理者ダッシュボードページを返す
 * @param {Object} params  クエリパラメータ（from=YYYY-MM, to=YYYY-MM）
 * @return {HtmlOutput}
 */
function serveAdminDashboard(params) {
  var template = HtmlService.createTemplateFromFile('AdminDashboard');

  var now = new Date();
  var thisMonth = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM');

  var fromYM = params.from || '2025-01';
  var toYM   = params.to   || thisMonth;

  // 集計データをテンプレートに渡す
  var evalList = getEvalLogByRange(fromYM, toYM);
  template.fromYM         = fromYM;
  template.toYM           = toYM;
  template.targetRanking  = JSON.stringify(aggregateByTarget(evalList));
  template.categoryStats  = JSON.stringify(aggregateByCategory(evalList));
  template.monthlyTrend   = JSON.stringify(aggregateByMonth(evalList));
  template.totalCount     = evalList.length;

  return template.evaluate()
    .setTitle('社内相互評価 - 管理者ダッシュボード')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * 指定期間の集計データを返す（クライアントサイドから呼ばれる）
 * @param {string} fromYM
 * @param {string} toYM
 * @return {Object}
 */
function getAdminStats(fromYM, toYM) {
  try {
    var evalList = getEvalLogByRange(fromYM, toYM);
    return {
      targetRanking: aggregateByTarget(evalList),
      categoryStats: aggregateByCategory(evalList),
      monthlyTrend:  aggregateByMonth(evalList),
      totalCount:    evalList.length,
    };
  } catch (e) {
    Logger.log('getAdminStats エラー: ' + e.message);
    return { targetRanking: [], categoryStats: [], monthlyTrend: [], totalCount: 0 };
  }
}

// ============================================================
// インデックスページ
// ============================================================

/**
 * トップページ（機能一覧）を返す
 * @return {HtmlOutput}
 */
function serveIndexPage() {
  var html = '<!DOCTYPE html><html lang="ja"><head>' +
    '<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>社内相互評価システム</title>' +
    '<style>' +
    'body{font-family:"Noto Sans JP",sans-serif;background:#f5f5f5;margin:0;padding:2rem;}' +
    '.container{max-width:700px;margin:0 auto;background:#fff;border-radius:8px;padding:2rem;box-shadow:0 2px 8px rgba(0,0,0,.1);}' +
    'h1{color:#1a73e8;border-bottom:3px solid #1a73e8;padding-bottom:.5rem;}' +
    '.card{background:#f8f9fa;border-left:4px solid #1a73e8;border-radius:4px;padding:1rem 1.5rem;margin:1rem 0;}' +
    '.card h2{margin:0 0 .5rem;font-size:1rem;color:#1a73e8;}' +
    '.card p{margin:0 0 .5rem;color:#555;font-size:.9rem;}' +
    'a.btn{display:inline-block;background:#1a73e8;color:#fff;padding:.5rem 1.2rem;border-radius:4px;text-decoration:none;font-size:.9rem;}' +
    'a.btn:hover{background:#1558b0;}' +
    '</style></head><body>' +
    '<div class="container">' +
    '<h1>社内相互評価システム</h1>' +
    '<p>Google Workspace 内で完結する相互評価システムのデモです。</p>' +
    '<div class="card"><h2>② 月間投票フォーム</h2><p>今月の「ベスト評価」を選んで投票できます。</p>' +
    '<a class="btn" href="?page=vote">投票フォームを開く</a></div>' +
    '<div class="card"><h2>③ 結果共有画面</h2><p>投票結果のランキングを表示します（?month=YYYY-MM を指定）。</p>' +
    '<a class="btn" href="?page=result&month=2025-04">2025年4月の結果を見る</a></div>' +
    '<div class="card"><h2>④ 管理者ダッシュボード</h2><p>期間を指定して評価数の統計を確認できます。</p>' +
    '<a class="btn" href="?page=admin&from=2025-01&to=2025-04">ダッシュボードを開く</a></div>' +
    '<div class="card"><h2>① Chat Bot（評価投稿）</h2><p>Google Chat 上のボットにメンションすると評価フォームが表示されます。</p></div>' +
    '</div></body></html>';

  return HtmlService.createHtmlOutput(html)
    .setTitle('社内相互評価システム')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
