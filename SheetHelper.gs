/**
 * SheetHelper.gs
 * スプレッドシート操作の共通関数モジュール
 *
 * このファイルは以下を提供します：
 *  - スプレッドシート・シートの取得ユーティリティ
 *  - 評価ログへの書き込み・読み込み
 *  - 投票ログへの書き込み・読み込み
 *  - 社員マスタ・設定シートの読み込み
 *  - ダミーデータ初期投入
 */

// ============================================================
// 定数
// ============================================================

/** スプレッドシートIDを設定してください（デプロイ後に変更） */
var SPREADSHEET_ID = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID') || '';

var SHEET_EVAL    = '評価ログ';
var SHEET_VOTE    = '投票ログ';
var SHEET_MEMBERS = '社員マスタ';
var SHEET_CONFIG  = '設定';

// 評価ログ列インデックス（0始まり）
var COL_EVAL_TIMESTAMP  = 0;
var COL_EVAL_SENDER     = 1;
var COL_EVAL_TARGET     = 2;
var COL_EVAL_CATEGORY   = 3;
var COL_EVAL_COMMENT    = 4;
var COL_EVAL_YEARMONTH  = 5;

// 投票ログ列インデックス（0始まり）
var COL_VOTE_TIMESTAMP  = 0;
var COL_VOTE_VOTER      = 1;
var COL_VOTE_EVAL_ID    = 2;
var COL_VOTE_REASON     = 3;
var COL_VOTE_YEARMONTH  = 4;

// ============================================================
// スプレッドシート取得
// ============================================================

/**
 * スプレッドシートを取得する
 * SPREADSHEET_ID が空の場合はアクティブなスプレッドシートを返す
 * @return {Spreadsheet}
 */
function getSpreadsheet() {
  if (SPREADSHEET_ID) {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

/**
 * 指定名のシートを取得する（存在しなければ作成する）
 * @param {string} sheetName
 * @return {Sheet}
 */
function getOrCreateSheet(sheetName) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  return sheet;
}

// ============================================================
// スプレッドシート初期化
// ============================================================

/**
 * 全シートのヘッダー行を初期化する
 * 初回セットアップ時にスクリプトエディタから手動実行してください
 */
function initializeSheets() {
  try {
    // 評価ログ
    var evalSheet = getOrCreateSheet(SHEET_EVAL);
    if (evalSheet.getLastRow() === 0) {
      evalSheet.appendRow(['タイムスタンプ', '投稿者', '評価対象者', 'カテゴリ', 'コメント', '年月']);
      evalSheet.getRange(1, 1, 1, 6).setFontWeight('bold').setBackground('#4a86e8').setFontColor('#ffffff');
    }

    // 投票ログ
    var voteSheet = getOrCreateSheet(SHEET_VOTE);
    if (voteSheet.getLastRow() === 0) {
      voteSheet.appendRow(['タイムスタンプ', '投票者', '選択した評価ID', '投票理由', '年月']);
      voteSheet.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#4a86e8').setFontColor('#ffffff');
    }

    // 社員マスタ
    var memberSheet = getOrCreateSheet(SHEET_MEMBERS);
    if (memberSheet.getLastRow() === 0) {
      memberSheet.appendRow(['社員名']);
      memberSheet.getRange(1, 1).setFontWeight('bold').setBackground('#4a86e8').setFontColor('#ffffff');
      var members = ['田中太郎', '佐藤花子', '鈴木一郎', '山田美咲', '高橋健太'];
      members.forEach(function(name) {
        memberSheet.appendRow([name]);
      });
    }

    // 設定シート
    var configSheet = getOrCreateSheet(SHEET_CONFIG);
    if (configSheet.getLastRow() === 0) {
      configSheet.appendRow(['設定名', '値']);
      configSheet.getRange(1, 1, 1, 2).setFontWeight('bold').setBackground('#4a86e8').setFontColor('#ffffff');
      var categories = ['チームワーク', 'リーダーシップ', '技術力', 'コミュニケーション', 'チャレンジ精神'];
      categories.forEach(function(cat) {
        configSheet.appendRow(['カテゴリ', cat]);
      });
    }

    Logger.log('シート初期化完了');
    return '初期化完了';
  } catch (e) {
    Logger.log('initializeSheets エラー: ' + e.message);
    throw e;
  }
}

/**
 * デモ用ダミーデータを「評価ログ」シートに投入する
 * 初回セットアップ時にスクリプトエディタから手動実行してください
 */
function insertDummyData() {
  try {
    var sheet = getOrCreateSheet(SHEET_EVAL);

    // ヘッダーのみの場合は初期化
    if (sheet.getLastRow() === 0) {
      initializeSheets();
    }

    var dummyRows = [
      ['2025-03-05 09:00:00', '田中太郎', '佐藤花子', 'チームワーク',       'プレゼン資料の作成を積極的に手伝ってくれた',           '2025-03'],
      ['2025-03-10 10:30:00', '鈴木一郎', '田中太郎', 'リーダーシップ',     'チームの方向性を明確に示してくれた',                   '2025-03'],
      ['2025-03-15 14:00:00', '山田美咲', '高橋健太', '技術力',             '難しいバグを迅速に解決してくれた',                     '2025-03'],
      ['2025-03-20 11:00:00', '高橋健太', '山田美咲', 'コミュニケーション', '顧客との折衝を丁寧に対応してくれた',                   '2025-03'],
      ['2025-03-25 16:00:00', '佐藤花子', '鈴木一郎', 'チャレンジ精神',     '新しい分析手法の勉強会を自主的に開いてくれた',         '2025-03'],
      ['2025-04-01 09:15:00', '佐藤花子', '鈴木一郎', 'チャレンジ精神',     '新しいツールの導入を自ら提案・推進した',               '2025-04'],
      ['2025-04-05 10:00:00', '田中太郎', '山田美咲', 'チームワーク',       '他チームとの連携をスムーズに進めてくれた',             '2025-04'],
      ['2025-04-08 13:30:00', '鈴木一郎', '佐藤花子', 'リーダーシップ',     'プロジェクトの進行管理が的確だった',                   '2025-04'],
      ['2025-04-10 15:00:00', '山田美咲', '田中太郎', '技術力',             'コードレビューで的確なアドバイスをくれた',             '2025-04'],
      ['2025-04-12 09:45:00', '高橋健太', '鈴木一郎', 'コミュニケーション', '定例ミーティングのファシリテーションが上手だった',     '2025-04'],
      ['2025-04-15 11:00:00', '佐藤花子', '高橋健太', 'チャレンジ精神',     '未経験のタスクに積極的に取り組んでくれた',             '2025-04'],
    ];

    dummyRows.forEach(function(row) {
      sheet.appendRow(row);
    });

    Logger.log('ダミーデータ投入完了: ' + dummyRows.length + '件');
    return 'ダミーデータ投入完了';
  } catch (e) {
    Logger.log('insertDummyData エラー: ' + e.message);
    throw e;
  }
}

// ============================================================
// 評価ログ操作
// ============================================================

/**
 * 評価ログに1行追記する
 * @param {string} sender    投稿者名
 * @param {string} target    評価対象者名
 * @param {string} category  カテゴリ
 * @param {string} comment   コメント
 * @return {number} 追記した行番号（1始まり）
 */
function appendEvalLog(sender, target, category, comment) {
  try {
    var sheet = getOrCreateSheet(SHEET_EVAL);
    var now = new Date();
    var yearMonth = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM');
    var timestamp = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss');

    sheet.appendRow([timestamp, sender, target, category, comment, yearMonth]);
    var rowNum = sheet.getLastRow();
    Logger.log('評価ログ追記: 行' + rowNum);
    return rowNum;
  } catch (e) {
    Logger.log('appendEvalLog エラー: ' + e.message);
    throw e;
  }
}

/**
 * 指定年月の評価ログを取得する
 * @param {string} yearMonth  例: "2025-04"
 * @return {Array<Object>} 評価オブジェクトの配列
 */
function getEvalLogByMonth(yearMonth) {
  try {
    var sheet = getOrCreateSheet(SHEET_EVAL);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return [];

    var data = sheet.getRange(2, 1, lastRow - 1, 6).getValues();
    var results = [];

    data.forEach(function(row, index) {
      if (String(row[COL_EVAL_YEARMONTH]) === yearMonth) {
        results.push({
          rowNum:    index + 2,         // シート上の行番号（ヘッダー込み）
          timestamp: row[COL_EVAL_TIMESTAMP],
          sender:    row[COL_EVAL_SENDER],
          target:    row[COL_EVAL_TARGET],
          category:  row[COL_EVAL_CATEGORY],
          comment:   row[COL_EVAL_COMMENT],
          yearMonth: row[COL_EVAL_YEARMONTH],
        });
      }
    });

    return results;
  } catch (e) {
    Logger.log('getEvalLogByMonth エラー: ' + e.message);
    return [];
  }
}

/**
 * 指定期間の評価ログを取得する
 * @param {string} fromYM  開始年月 例: "2025-01"
 * @param {string} toYM    終了年月 例: "2025-04"
 * @return {Array<Object>}
 */
function getEvalLogByRange(fromYM, toYM) {
  try {
    var sheet = getOrCreateSheet(SHEET_EVAL);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return [];

    var data = sheet.getRange(2, 1, lastRow - 1, 6).getValues();
    var results = [];

    data.forEach(function(row, index) {
      var ym = String(row[COL_EVAL_YEARMONTH]);
      if (ym >= fromYM && ym <= toYM) {
        results.push({
          rowNum:    index + 2,
          timestamp: row[COL_EVAL_TIMESTAMP],
          sender:    row[COL_EVAL_SENDER],
          target:    row[COL_EVAL_TARGET],
          category:  row[COL_EVAL_CATEGORY],
          comment:   row[COL_EVAL_COMMENT],
          yearMonth: ym,
        });
      }
    });

    return results;
  } catch (e) {
    Logger.log('getEvalLogByRange エラー: ' + e.message);
    return [];
  }
}

/**
 * 行番号から評価ログの1件を取得する
 * @param {number} rowNum  シート上の行番号（1始まり）
 * @return {Object|null}
 */
function getEvalLogByRowNum(rowNum) {
  try {
    var sheet = getOrCreateSheet(SHEET_EVAL);
    if (rowNum < 2 || rowNum > sheet.getLastRow()) return null;

    var row = sheet.getRange(rowNum, 1, 1, 6).getValues()[0];
    return {
      rowNum:    rowNum,
      timestamp: row[COL_EVAL_TIMESTAMP],
      sender:    row[COL_EVAL_SENDER],
      target:    row[COL_EVAL_TARGET],
      category:  row[COL_EVAL_CATEGORY],
      comment:   row[COL_EVAL_COMMENT],
      yearMonth: row[COL_EVAL_YEARMONTH],
    };
  } catch (e) {
    Logger.log('getEvalLogByRowNum エラー: ' + e.message);
    return null;
  }
}

// ============================================================
// 投票ログ操作
// ============================================================

/**
 * 投票ログに1行追記する
 * @param {string} voter    投票者名
 * @param {number} evalId   評価ログの行番号
 * @param {string} reason   投票理由
 * @return {number} 追記した行番号
 */
function appendVoteLog(voter, evalId, reason) {
  try {
    var sheet = getOrCreateSheet(SHEET_VOTE);
    var now = new Date();
    var yearMonth = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM');
    var timestamp = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss');

    sheet.appendRow([timestamp, voter, evalId, reason || '', yearMonth]);
    var rowNum = sheet.getLastRow();
    Logger.log('投票ログ追記: 行' + rowNum);
    return rowNum;
  } catch (e) {
    Logger.log('appendVoteLog エラー: ' + e.message);
    throw e;
  }
}

/**
 * 指定年月の投票ログを取得する
 * @param {string} yearMonth
 * @return {Array<Object>}
 */
function getVoteLogByMonth(yearMonth) {
  try {
    var sheet = getOrCreateSheet(SHEET_VOTE);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return [];

    var data = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    var results = [];

    data.forEach(function(row) {
      if (String(row[COL_VOTE_YEARMONTH]) === yearMonth) {
        results.push({
          timestamp: row[COL_VOTE_TIMESTAMP],
          voter:     row[COL_VOTE_VOTER],
          evalId:    row[COL_VOTE_EVAL_ID],
          reason:    row[COL_VOTE_REASON],
          yearMonth: row[COL_VOTE_YEARMONTH],
        });
      }
    });

    return results;
  } catch (e) {
    Logger.log('getVoteLogByMonth エラー: ' + e.message);
    return [];
  }
}

// ============================================================
// 社員マスタ・設定
// ============================================================

/**
 * 社員名リストを取得する
 * @return {Array<string>}
 */
function getMemberList() {
  try {
    var sheet = getOrCreateSheet(SHEET_MEMBERS);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return [];

    var data = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    return data.map(function(row) { return String(row[0]); }).filter(function(name) { return name !== ''; });
  } catch (e) {
    Logger.log('getMemberList エラー: ' + e.message);
    return [];
  }
}

/**
 * カテゴリリストを取得する
 * @return {Array<string>}
 */
function getCategoryList() {
  try {
    var sheet = getOrCreateSheet(SHEET_CONFIG);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return getDefaultCategories();

    var data = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    var categories = [];
    data.forEach(function(row) {
      if (String(row[0]) === 'カテゴリ' && row[1]) {
        categories.push(String(row[1]));
      }
    });
    return categories.length > 0 ? categories : getDefaultCategories();
  } catch (e) {
    Logger.log('getCategoryList エラー: ' + e.message);
    return getDefaultCategories();
  }
}

/**
 * デフォルトカテゴリリストを返す
 * @return {Array<string>}
 */
function getDefaultCategories() {
  return ['チームワーク', 'リーダーシップ', '技術力', 'コミュニケーション', 'チャレンジ精神'];
}

// ============================================================
// 集計ユーティリティ
// ============================================================

/**
 * 投票ログから最多得票の評価を集計する
 * @param {string} yearMonth
 * @return {Object} { topEvals: Array, allVotes: Array }
 */
function aggregateVoteResult(yearMonth) {
  var votes = getVoteLogByMonth(yearMonth);
  if (votes.length === 0) return { topEvals: [], allVotes: [] };

  // evalId ごとに集計
  var countMap = {};
  var reasonMap = {};

  votes.forEach(function(v) {
    var id = String(v.evalId);
    countMap[id] = (countMap[id] || 0) + 1;
    if (!reasonMap[id]) reasonMap[id] = [];
    if (v.reason) reasonMap[id].push({ voter: v.voter, reason: v.reason });
  });

  // 最多票数を特定
  var maxCount = Math.max.apply(null, Object.values(countMap));

  // 同率1位をすべて取得
  var topEvals = [];
  Object.keys(countMap).forEach(function(id) {
    if (countMap[id] === maxCount) {
      var evalEntry = getEvalLogByRowNum(Number(id));
      topEvals.push({
        evalId:  id,
        count:   maxCount,
        eval:    evalEntry,
        reasons: reasonMap[id] || [],
      });
    }
  });

  return { topEvals: topEvals, allVotes: votes };
}

/**
 * 評価ログから社員別被評価数を集計する
 * @param {Array<Object>} evalList
 * @return {Array<Object>} 降順ソート済み { name, count }
 */
function aggregateByTarget(evalList) {
  var map = {};
  evalList.forEach(function(e) {
    var name = e.target;
    map[name] = (map[name] || 0) + 1;
  });
  return Object.keys(map).map(function(name) {
    return { name: name, count: map[name] };
  }).sort(function(a, b) { return b.count - a.count; });
}

/**
 * 評価ログからカテゴリ別件数を集計する
 * @param {Array<Object>} evalList
 * @return {Array<Object>} 降順ソート済み { category, count }
 */
function aggregateByCategory(evalList) {
  var map = {};
  evalList.forEach(function(e) {
    var cat = e.category;
    map[cat] = (map[cat] || 0) + 1;
  });
  return Object.keys(map).map(function(cat) {
    return { category: cat, count: map[cat] };
  }).sort(function(a, b) { return b.count - a.count; });
}

/**
 * 評価ログから月別件数を集計する
 * @param {Array<Object>} evalList
 * @return {Array<Object>} 昇順ソート済み { yearMonth, count }
 */
function aggregateByMonth(evalList) {
  var map = {};
  evalList.forEach(function(e) {
    var ym = e.yearMonth;
    map[ym] = (map[ym] || 0) + 1;
  });
  return Object.keys(map).map(function(ym) {
    return { yearMonth: ym, count: map[ym] };
  }).sort(function(a, b) { return a.yearMonth < b.yearMonth ? -1 : 1; });
}
