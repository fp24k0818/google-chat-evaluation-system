/**
 * Code.gs
 * Google Chat Bot ハンドラ（機能①：評価メッセージ投稿）
 *
 * イベントハンドラ：
 *  - onMessage(event)    : メンション・メッセージ受信時にカードUIを返す
 *  - onCardClick(event)  : カード上のボタン押下時に評価を保存する
 *  - onAddToSpace(event) : ボットがスペースに追加されたとき
 *  - onRemoveFromSpace(event) : ボットがスペースから削除されたとき
 */

// ============================================================
// メインハンドラ
// ============================================================

/**
 * Google Chat からメッセージを受信したときに呼ばれるハンドラ
 * @param {Object} event  Chat イベントオブジェクト
 * @return {Object} Chat レスポンス（Card v2）
 */
function onMessage(event) {
  try {
    var text = (event.message && event.message.text) ? event.message.text : '';

    // スラッシュコマンド /help の処理
    if (event.message && event.message.slashCommand) {
      var commandId = event.message.slashCommand.commandId;
      if (commandId === '1') {
        return buildHelpCard();
      }
    }

    // メンション or テキストに「評価」「ひょうか」が含まれる場合
    if (text.match(/評価|ひょうか|evaluate/i)) {
      return buildEvalInputCard(event);
    }

    // デフォルト：評価入力カードを表示
    return buildEvalInputCard(event);
  } catch (e) {
    Logger.log('onMessage エラー: ' + e.message);
    return buildErrorCard('メッセージ処理中にエラーが発生しました: ' + e.message);
  }
}

/**
 * カード上のインタラクション（ボタン押下など）を受信するハンドラ
 * @param {Object} event  Chat イベントオブジェクト
 * @return {Object} Chat レスポンス
 */
function onCardClick(event) {
  try {
    var action = event.action && event.action.actionMethodName;

    switch (action) {
      case 'submitEvaluation':
        return handleEvalSubmit(event);
      case 'openEvalForm':
        return buildEvalInputCard(event);
      case 'cancelEval':
        return { text: 'キャンセルしました。何かあれば再度メンションしてください。' };
      default:
        Logger.log('未知のアクション: ' + action);
        return buildErrorCard('不明なアクションです: ' + action);
    }
  } catch (e) {
    Logger.log('onCardClick エラー: ' + e.message);
    return buildErrorCard('処理中にエラーが発生しました: ' + e.message);
  }
}

/**
 * ボットがスペースに追加されたときのハンドラ
 * @param {Object} event
 * @return {Object}
 */
function onAddToSpace(event) {
  return {
    text: '社内相互評価ボットへようこそ！\n\n' +
          '私にメンションするか、評価について話しかけると、評価フォームが表示されます。\n\n' +
          '使い方: @評価ボット と入力して評価を投稿してください。'
  };
}

/**
 * ボットがスペースから削除されたときのハンドラ
 * @param {Object} event
 */
function onRemoveFromSpace(event) {
  Logger.log('ボットがスペースから削除されました: ' + JSON.stringify(event.space));
}

// ============================================================
// 評価フォーム処理
// ============================================================

/**
 * 評価フォーム送信を処理しスプレッドシートに保存する
 * @param {Object} event
 * @return {Object} 完了メッセージカード
 */
function handleEvalSubmit(event) {
  var inputs = event.action && event.action.parameters;
  if (!inputs) {
    return buildErrorCard('フォームデータが取得できませんでした。');
  }

  // フォーム値を取得（parametersは配列）
  var formInputs = event.common && event.common.formInputs;

  var target   = '';
  var category = '';
  var comment  = '';

  if (formInputs) {
    target   = getFormInputValue(formInputs, 'target');
    category = getFormInputValue(formInputs, 'category');
    comment  = getFormInputValue(formInputs, 'comment');
  } else {
    // フォールバック: action.parameters から取得
    inputs.forEach(function(p) {
      if (p.key === 'target')   target   = p.value;
      if (p.key === 'category') category = p.value;
      if (p.key === 'comment')  comment  = p.value;
    });
  }

  // バリデーション
  var errors = [];
  if (!target || target.trim() === '')   errors.push('評価対象者を入力してください');
  if (!category || category.trim() === '') errors.push('カテゴリを選択してください');
  if (!comment || comment.trim() === '')  errors.push('コメントを入力してください');

  if (errors.length > 0) {
    return buildErrorCard('入力エラー:\n' + errors.join('\n'));
  }

  // 投稿者名を Chat イベントから取得
  var sender = getSenderName(event);

  // スプレッドシートに保存
  var rowNum = appendEvalLog(sender, target.trim(), category.trim(), comment.trim());

  // 完了カードを返す
  return buildSuccessCard(sender, target.trim(), category.trim(), comment.trim(), rowNum);
}

/**
 * formInputs オブジェクトから指定キーの値を取得するヘルパー
 * @param {Object} formInputs
 * @param {string} key
 * @return {string}
 */
function getFormInputValue(formInputs, key) {
  if (!formInputs[key]) return '';
  var input = formInputs[key];
  if (input.stringInputs && input.stringInputs.value) {
    return input.stringInputs.value[0] || '';
  }
  return '';
}

/**
 * イベントから送信者の表示名を取得する
 * @param {Object} event
 * @return {string}
 */
function getSenderName(event) {
  try {
    if (event.user && event.user.displayName) {
      return event.user.displayName;
    }
    if (event.message && event.message.sender && event.message.sender.displayName) {
      return event.message.sender.displayName;
    }
    return '不明なユーザー';
  } catch (e) {
    return '不明なユーザー';
  }
}

// ============================================================
// Card v2 ビルダー
// ============================================================

/**
 * 評価入力カードを生成する（Card v2 形式）
 * @param {Object} event
 * @return {Object}
 */
function buildEvalInputCard(event) {
  var members    = getMemberList();
  var categories = getCategoryList();

  // 社員マスタが空の場合のフォールバック
  if (members.length === 0) {
    members = ['田中太郎', '佐藤花子', '鈴木一郎', '山田美咲', '高橋健太'];
  }

  // 評価対象者のドロップダウン選択肢
  var memberOptions = members.map(function(name) {
    return { text: name, value: name };
  });

  // カテゴリのドロップダウン選択肢
  var categoryOptions = categories.map(function(cat) {
    return { text: cat, value: cat };
  });

  return {
    cardsV2: [
      {
        cardId: 'eval_form_card',
        card: {
          header: {
            title: '社内相互評価フォーム',
            subtitle: '同僚の素晴らしい行動を評価しましょう',
            imageUrl: 'https://fonts.gstatic.com/s/i/googlematerialicons/star/v15/googlematerialicons-star-48dp/1x/baseline_star_black_48dp.png',
            imageType: 'CIRCLE',
          },
          sections: [
            {
              header: '評価情報を入力してください',
              widgets: [
                // 評価対象者（ドロップダウン）
                {
                  selectionInput: {
                    name:  'target',
                    label: '評価対象者',
                    type:  'DROPDOWN',
                    items: memberOptions,
                  }
                },
                // カテゴリ（ドロップダウン）
                {
                  selectionInput: {
                    name:  'category',
                    label: '評価カテゴリ',
                    type:  'DROPDOWN',
                    items: categoryOptions,
                  }
                },
                // コメント（テキスト入力）
                {
                  textInput: {
                    name:        'comment',
                    label:       'コメント（具体的なエピソードを入力）',
                    type:        'MULTIPLE_LINE',
                    hintText:    '例：プロジェクトXでリードとして的確な判断をしてくれた',
                    value:       '',
                  }
                },
              ]
            },
            {
              widgets: [
                {
                  buttonList: {
                    buttons: [
                      {
                        text: '評価を送信',
                        color: { red: 0.29, green: 0.53, blue: 0.91, alpha: 1 },
                        onClick: {
                          action: {
                            function:         'onCardClick',
                            actionMethodName: 'submitEvaluation',
                            loadIndicator:    'SPINNER',
                          }
                        }
                      },
                      {
                        text: 'キャンセル',
                        onClick: {
                          action: {
                            function:         'onCardClick',
                            actionMethodName: 'cancelEval',
                          }
                        }
                      }
                    ]
                  }
                }
              ]
            }
          ]
        }
      }
    ]
  };
}

/**
 * 評価送信完了カードを生成する
 * @param {string} sender
 * @param {string} target
 * @param {string} category
 * @param {string} comment
 * @param {number} rowNum
 * @return {Object}
 */
function buildSuccessCard(sender, target, category, comment, rowNum) {
  return {
    cardsV2: [
      {
        cardId: 'eval_success_card',
        card: {
          header: {
            title: '評価を送信しました！',
            subtitle: '記録ID: #' + rowNum,
            imageUrl: 'https://fonts.gstatic.com/s/i/googlematerialicons/check_circle/v15/googlematerialicons-check_circle-48dp/1x/baseline_check_circle_black_48dp.png',
            imageType: 'CIRCLE',
          },
          sections: [
            {
              widgets: [
                {
                  decoratedText: {
                    topLabel: '投稿者',
                    text:     sender,
                    startIcon: { knownIcon: 'PERSON' }
                  }
                },
                {
                  decoratedText: {
                    topLabel: '評価対象者',
                    text:     target,
                    startIcon: { knownIcon: 'STAR' }
                  }
                },
                {
                  decoratedText: {
                    topLabel: 'カテゴリ',
                    text:     category,
                    startIcon: { knownIcon: 'BOOKMARK' }
                  }
                },
                {
                  decoratedText: {
                    topLabel: 'コメント',
                    text:     comment,
                    wrapText: true,
                    startIcon: { knownIcon: 'DESCRIPTION' }
                  }
                },
              ]
            },
            {
              widgets: [
                {
                  buttonList: {
                    buttons: [
                      {
                        text: '続けて評価する',
                        onClick: {
                          action: {
                            function:         'onCardClick',
                            actionMethodName: 'openEvalForm',
                          }
                        }
                      }
                    ]
                  }
                }
              ]
            }
          ]
        }
      }
    ]
  };
}

/**
 * エラーカードを生成する
 * @param {string} message
 * @return {Object}
 */
function buildErrorCard(message) {
  return {
    cardsV2: [
      {
        cardId: 'eval_error_card',
        card: {
          header: {
            title: 'エラーが発生しました',
            subtitle: '入力内容を確認してください',
          },
          sections: [
            {
              widgets: [
                {
                  textParagraph: {
                    text: '<font color="#d32f2f">' + message + '</font>'
                  }
                }
              ]
            },
            {
              widgets: [
                {
                  buttonList: {
                    buttons: [
                      {
                        text: 'もう一度試す',
                        onClick: {
                          action: {
                            function:         'onCardClick',
                            actionMethodName: 'openEvalForm',
                          }
                        }
                      }
                    ]
                  }
                }
              ]
            }
          ]
        }
      }
    ]
  };
}

/**
 * ヘルプカードを生成する
 * @return {Object}
 */
function buildHelpCard() {
  return {
    cardsV2: [
      {
        cardId: 'help_card',
        card: {
          header: {
            title: '社内相互評価ボット ヘルプ',
          },
          sections: [
            {
              header: '使い方',
              widgets: [
                {
                  textParagraph: {
                    text: '・<b>@評価ボット</b> または <b>評価</b> と入力すると評価フォームが表示されます。\n' +
                          '・フォームに必要事項を入力して「評価を送信」を押してください。\n' +
                          '・投稿した評価はスプレッドシートに記録されます。'
                  }
                },
              ]
            },
            {
              header: 'カテゴリ一覧',
              widgets: [
                {
                  textParagraph: {
                    text: '・チームワーク\n・リーダーシップ\n・技術力\n・コミュニケーション\n・チャレンジ精神'
                  }
                }
              ]
            }
          ]
        }
      }
    ]
  };
}
