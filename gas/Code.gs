/**
 * 西軽精機ナレッジ バックエンド
 * DBスプレッドシート: 1wmPkFZ-EdtUQchWlVGspeclP3yHbO9YyViAM5AraQj0
 *
 * デプロイ後の確認手順は加工ナレッジ/CLAUDE.mdの「デプロイ・動作確認の手順」に準拠。
 * setupSheets はタブ構成を作る一回限りの関数。GASエディタで手動実行すること。
 * gas/への変更はmainにpushすればGitHub Actionsが自動でclasp push/deployする
 * （.github/workflows/deploy-gas.yml、2026-08-30導入）。
 */

var SHEET_QUALITY_LOG = '品質情報記録ログ';
var SHEET_TOOL_MEMO = 'ツール配置メモ';
var SHEET_TOOL_POSITIONS = 'ツール配置ポジション';
var SHEET_SHIPPING_SPEC = '出荷仕様';
var SHEET_ZUBAN_INDEX = '図番インデックス';
var SHEET_SEIBAN_INDEX = '製番インデックス';
var SHEET_PROCESS_DEFECTS = '工程内不良ログ';
var SHEET_PROCESS_QTY_SNAPSHOT = '加工数スナップショット';

// 「進捗状況照会」共有スプレッドシート。製造番号・品番(図番)・品名・得意先コード・得意先名が
// 同じ行に揃っているI-PRO同期データ。以前は見つからない場合に大きい「I-Pro Source」（全件、
// 約1.4MB・60列）へフォールバックしていたが、実質同じデータでフォールバック先で見つかることは
// ほぼ無く、存在しない図番の検索のたびに数十秒かかる原因になっていたため2026-08-31に廃止し、
// こちらのみを見る方式にした（ユーザー確認）。どちらも直近数か月の受注分のみの抽出であり、
// それより古い図番は実在してもヒットしないことがある（仕様上の既知の制約）。
var IPRO_PROGRESS_SPREADSHEET_ID = '1F9Iu5t62WDW5lg_eeEa6XW9ngCUJ2DmXTKjqd5oXrac';

// 社員マスタ「組織図マスタ」。氏名・Mail Address・課名・工程名の列を持つ。部署ごとの機能出し分けに使う。
var ORG_MASTER_SPREADSHEET_ID = '1fffjE_bwrzswvRO62U0OHwvqrs5b_UuSV5IbudUMxec';

// 「検査記録ポータル マスタ」。旧・図番ごとの「{図番} 品質情報」スプレッドシート（Driveの個別ファイル）は
// 検査記録ポータル側に統合・移行済み（2026-11-11、ユーザー確認）。「品質情報」タブの構成は
// 西軽精機ナレッジ自身のSHEET_QUALITY_LOGと同じ（投稿ID/タイムスタンプ/図番/部署/外観ランク/内容/
// 写真URL/共有フラグ/投稿者名/投稿者メール）。編集・削除は検査記録ポータル側で行う前提のため、
// 西軽精機ナレッジ側は共有フラグ=trueの行を閲覧専用で表示するだけに留める。
var KENSA_PORTAL_MASTER_SPREADSHEET_ID = '1dT9bSPSSQfgw7avxu-inPsKWpmOo_XWVIbY2L-4WxYw';
var KENSA_PORTAL_SHEET_QUALITY = '品質情報';

// Google OAuthクライアントID（index.htmlのGOOGLE_CLIENT_IDと同じ値）。IDトークンのサーバー側検証で、
// 他アプリ向けに発行されたトークンを受け付けないようaudクレームと突き合わせるのに使う。
var OAUTH_CLIENT_ID = '800178947678-t49i9pr40ci70th6dgpuslfr4dldqjqh.apps.googleusercontent.com';

// 動作確認用：全部署の画面にアクセスできるアカウント（本来の役割による出し分けとは別に、確認のため常時allAccess:trueを返す）。
var ALL_ACCESS_EMAILS = ['n-moriizumi@nishikaru.co.jp'];

// ④紙の取込確認（ツールレイアウト表のAI読み取り）で使うGeminiモデル。APIキー自体はコードに書かず
// スクリプトのプロパティ「GEMINI_API_KEY」に保存する（このリポジトリはpublicのため、コードに
// 書くとキーが漏洩する）。2026-08-31のパイロットテストで最も精度が高かったモデルを採用。
var GEMINI_MODEL = 'gemini-3.1-pro-preview';

/** タブとヘッダー行を作る。既存タブがあれば何もしない。GASエディタで1回だけ手動実行。 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  ensureSheet_(ss, SHEET_QUALITY_LOG, [
    '投稿ID', 'タイムスタンプ', '図番', '部署', '投稿者メール', '投稿者名',
    '外観ランク', '内容', '写真URL', '共有フラグ',
    '超音波', 'バレルメディア', 'バレル周波数', 'バレル時間', 'バレルワイヤー', '操作した人のメール'
  ]);

  ensureSheet_(ss, SHEET_TOOL_MEMO, [
    '投稿ID', 'タイムスタンプ', '図番', '機械名', '投稿者メール', '投稿者名',
    'タイトル', '内容', '写真URL', '共有フラグ', '操作した人のメール'
  ]);

  ensureSheet_(ss, SHEET_TOOL_POSITIONS, [
    '図番', '機械名', '列区分', '順番', 'Tナンバー', 'オフセットNo.', '工具種類', '工具種類詳細', '詳細情報', 'シフト', 'メーカー', '品番',
    '主軸', '取付方式', '取付位置', 'Y軸位置', '突切方向', '突切刃形', 'クーラント種別', 'Mコード',
    '正面チャック径', '背面チャック径', 'サイクルタイム',
    '専用ツール保管', '前進端位置', 'プログラム番号（メイン）', 'プログラム番号（サブ）', '最終更新者メール', '最終更新日時', '操作した人のメール'
  ]);

  ensureSheet_(ss, SHEET_SHIPPING_SPEC, [
    '図番',
    '検査記録の添付', 'ミルシート', 'トレー梱包', 'NG限度見本', 'キーエンス測定', 'キーエンスプログラム名',
    'カット品', 'テストピース', '借用ゲージ有無', '借用ゲージ種類',
    '梱包方法', 'その他必要事項', '梱包写真URL',
    '仕上専用メモ', '超音波', 'バレルメディア', 'バレル周波数', 'バレル時間', 'バレルワイヤー',
    '最終更新者メール', '最終更新日時', '操作した人のメール'
  ]);

  ensureSheet_(ss, SHEET_ZUBAN_INDEX, [
    '図番', '品名', '得意先コード', '検査記録フォルダURL', '品質情報リンク', '改善計画書リンク', '親フォルダ名', '更新日時', '得意先名'
  ]);

  ensureSheet_(ss, SHEET_SEIBAN_INDEX, [
    '製造番号', '図番', '品名', '得意先コード', '更新日時', '機械名', '機番', '材種名', '得意先名'
  ]);

  ensureSheet_(ss, SHEET_PROCESS_DEFECTS, [
    '投稿ID', 'タイムスタンプ', '図番', '製造番号', '品名', '得意先', '機械名', '機番', '材種名',
    '加工日', '良品数', '不良数計', '寸法出し数', '大分類', '詳細', '個数', '備考',
    '投稿者メール', '投稿者名', '操作した人のメール'
  ]);

  ensureSheet_(ss, SHEET_PROCESS_QTY_SNAPSHOT, [
    '製造番号', '図番', '得意先', '完了数量', '完了日時', '初回取得日', '最終更新日'
  ]);

  // デフォルトのSheet1が残っていれば削除（タブ構成を綺麗に保つ）
  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }

  Logger.log('セットアップ完了: ' + ss.getSheets().map(function (s) { return s.getName(); }).join(', '));
}

/**
 * 「この人として操作」機能の追加（2026-11-23）に伴い、既存の本番シート5枚に監査用の
 * 「操作した人のメール」列を追加する（初回のみ手動実行。既に追加済みのシートはスキップする
 * ので複数回実行しても安全）。なりすましていない通常の投稿では、この列は投稿者メールと同じ値になる。
 */
function addImpersonationAuditColumn() {
  var sheetNames = [SHEET_QUALITY_LOG, SHEET_TOOL_MEMO, SHEET_TOOL_POSITIONS, SHEET_SHIPPING_SPEC, SHEET_PROCESS_DEFECTS];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  sheetNames.forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet) { Logger.log(name + ': シートが見つかりません'); return; }
    var lastCol = sheet.getLastColumn();
    var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    if (header.indexOf('操作した人のメール') !== -1) { Logger.log(name + ': 既に追加済み'); return; }
    sheet.getRange(1, lastCol + 1).setValue('操作した人のメール');
    Logger.log(name + ': ' + (lastCol + 1) + '列目に追加しました');
  });
}

function ensureSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * GET API
 * ?action=zubanInfo&zuban=XXXX  … 図番に紐づく過去トラ・品質情報・出荷仕様等をまとめて返す
 */
function doGet(e) {
  try {
    var action = e.parameter.action;
    if (action === 'zubanInfo') {
      // part=core：品名・得意先・過去トラだけ（先に表示する用）／part=detail：残りの投稿・仕様データ／省略：全部
      if (e.parameter.part === 'core') return jsonResponse_(getZubanCore_(e.parameter.zuban));
      if (e.parameter.part === 'detail') return jsonResponse_(getZubanDetail_(e.parameter.zuban));
      return jsonResponse_(getZubanInfo_(e.parameter.zuban));
    }
    if (action === 'resolveZuban') {
      return jsonResponse_(resolveZubanFromSeiban_(e.parameter.seiban));
    }
    if (action === 'scanZuban') {
      return jsonResponse_(scanZuban_(e.parameter.seiban, e.parameter.part));
    }
    if (action === 'role') {
      return jsonResponse_(getRole_(e.parameter.email));
    }
    if (action === 'toolFieldSuggestions') {
      return jsonResponse_(getToolFieldSuggestions_());
    }
    if (action === 'senjouFieldSuggestions') {
      return jsonResponse_(getSenjouFieldSuggestions_());
    }
    if (action === 'searchZuban') {
      return jsonResponse_(searchZubanCandidates_(e.parameter.query));
    }
    if (action === 'lookupProcessDefect') {
      return jsonResponse_(getProcessDefectByZubanDate_(e.parameter.zuban, e.parameter.workDate));
    }
    if (action === 'processDefectDashboard') {
      return jsonResponse_(buildProcessDefectDashboardData_());
    }
    return jsonResponse_({ error: 'unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({ error: String(err) });
  }
}

/**
 * POST API（JSON body、{action: '...', ...} の形）
 * action: postQualityLog / postToolMemo / updateQualityLog / deleteQualityLog / updateToolMemo / deleteToolMemo /
 *         saveToolPositions / saveShippingSpec / uploadPhoto
 */
function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var action = payload.action;
    if (action === 'postQualityLog') return jsonResponse_(postQualityLog_(payload));
    if (action === 'postToolMemo') return jsonResponse_(postToolMemo_(payload));
    if (action === 'updateQualityLog') return jsonResponse_(updateQualityLog_(payload));
    if (action === 'deleteQualityLog') return jsonResponse_(deleteQualityLog_(payload));
    if (action === 'updateToolMemo') return jsonResponse_(updateToolMemo_(payload));
    if (action === 'deleteToolMemo') return jsonResponse_(deleteToolMemo_(payload));
    if (action === 'saveToolPositions') return jsonResponse_(saveToolPositions_(payload));
    if (action === 'saveShippingSpec') return jsonResponse_(saveShippingSpec_(payload));
    if (action === 'uploadPhoto') return jsonResponse_(uploadPhoto_(payload));
    if (action === 'ocrToolLayout') return jsonResponse_(ocrToolLayout_(payload));
    if (action === 'ocrFreeMemo') return jsonResponse_(ocrFreeMemo_(payload));
    if (action === 'renameToolMachine') return jsonResponse_(renameToolMachine_(payload));
    if (action === 'copyToolMachine') return jsonResponse_(copyToolMachine_(payload));
    if (action === 'deleteToolMachine') return jsonResponse_(deleteToolMachine_(payload));
    if (action === 'postProcessDefect') return jsonResponse_(postProcessDefect_(payload));
    if (action === 'getImpersonationList') return jsonResponse_(getImpersonationList_(payload));
    return jsonResponse_({ error: 'unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({ error: String(err) });
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * 図番に紐づく情報一式を集めて返す。
 * I-PRO同期データの参照（lookupZubanMaster_）とDrive全体検索（findPastTrouble_）が重いため、
 * 5分間キャッシュする（CacheService）。品質情報記録・ツール配置メモ等を投稿/保存した際は
 * invalidateZubanCache_でその図番のキャッシュを即座に破棄し、「送信したら即座に反映」を保つ。
 */
function getZubanInfo_(zuban, knownMaster) {
  if (!zuban) return { error: 'zuban is required' };

  var cache = CacheService.getScriptCache();
  var cacheKey = 'zubanInfo:' + zuban;
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var core = getZubanCore_(zuban, knownMaster);
  var detail = getZubanDetail_(zuban);
  var result = Object.assign({}, core, detail);

  try { cache.put(cacheKey, JSON.stringify(result), 300); } catch (e) {} // 5分。サイズ超過等は無視して素通りさせる

  return result;
}

/**
 * 図番の情報のうち「先に画面へ出したい部分」（品名・得意先・過去トラ・共有情報）だけを返す。
 * 残り（品質情報記録・ツール配置・出荷仕様・工程内不良の履歴）は getZubanDetail_ で別に返し、
 * フロントは先にこちらを表示してから裏で残りを読み込む（2027-01-02、読み込み待ちの体感短縮）。
 * knownMaster（{hinmei, tokuisaki, tokuisakiName}）が渡された場合はI-PROスキャンを省略する（scanZuban_から使用）。
 */
function getZubanCore_(zuban, knownMaster) {
  if (!zuban) return { error: 'zuban is required' };
  var cache = CacheService.getScriptCache();
  var cacheKey = 'zubanCore:' + zuban;
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var master = knownMaster || lookupZubanMaster_(zuban);
  var pastTrouble = findPastTrouble_(zuban, master.tokuisaki);

  // 得意先はコード（例:"1234"）で持っているため、画面表示用に名前も引いておく
  // （2026-09-22追加。工程内不良入力画面で「コードじゃなくて名前にしたい」との指摘を受けて追加）。
  // knownMaster.tokuisakiNameが渡されている場合（scanZuban_が製造番号ベースの行から既に
  // 得意先名を取得済みの場合）は、得意先コードでの再スキャン（lookupTokuisakiName_）を省略する
  // （2026-11-14）。図番インデックスに保存済みの得意先名があればそれも使う（2027-01-02）。
  var tokuisakiName = (knownMaster && knownMaster.tokuisakiName) ? knownMaster.tokuisakiName : null;
  if (!tokuisakiName && master.tokuisaki) {
    var idxRow = findZubanIndexRow_(zuban);
    tokuisakiName = idxRow && idxRow['得意先名'] ? String(idxRow['得意先名']) : null;
    if (!tokuisakiName) {
      tokuisakiName = lookupTokuisakiName_(master.tokuisaki);
      if (tokuisakiName && idxRow) { try { upsertZubanIndex_(zuban, { '得意先名': tokuisakiName }); } catch (e) {} }
    }
  }

  var result = {
    zuban: zuban,
    hinmei: master.hinmei,
    tokuisaki: master.tokuisaki,
    tokuisakiName: tokuisakiName,
    pastTrouble: pastTrouble       // 品質情報／不具合改善計画書（都度Drive検索）＋共有された品質情報記録／ツール配置メモ
  };
  try { cache.put(cacheKey, JSON.stringify(result), 300); } catch (e) {}
  return result;
}

/** getZubanCore_の残り：品質情報記録・ツール配置メモ・ツール配置ポジション・出荷仕様・工程内不良の履歴。 */
function getZubanDetail_(zuban) {
  if (!zuban) return { error: 'zuban is required' };
  var cache = CacheService.getScriptCache();
  var cacheKey = 'zubanDetail:' + zuban;
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var result = {
    qualityLog: readQualityLog_(zuban),           // 自部署の品質情報（共有フラグOFFのもの）
    toolMemo: readToolMemo_(zuban),               // ツール配置メモ（一次・二次加工向け）
    toolPositions: readToolPositions_(zuban),     // ツール配置ポジション（正面／背面／サイクルタイム）
    shippingSpec: readShippingSpec_(zuban),       // 出荷仕様
    processDefects: readProcessDefects_(zuban)    // 工程内不良の投稿履歴（日付降順、⑥画面の「過去の入力履歴」用）
  };
  try { cache.put(cacheKey, JSON.stringify(result), 300); } catch (e) {}
  return result;
}

/** 図番のzubanInfoキャッシュを破棄する。投稿・保存系のAPIが完了した直後に呼ぶこと。 */
function invalidateZubanCache_(zuban) {
  if (!zuban) return;
  try { CacheService.getScriptCache().removeAll(['zubanInfo:' + zuban, 'zubanCore:' + zuban, 'zubanDetail:' + zuban]); } catch (e) {}
}

/**
 * QRから取り出した製番（例: I-PROのURL末尾の値）から、対応する図番を探す。
 * まず「製番インデックス」シートを見て、あれば即座に返す（I-PROスキャン省略）。
 * 無ければI-PRO同期データの「製造番号」列と一致する行を探し、見つかった単一候補の場合のみ
 * インデックスに書き込む（1製番に図番が複数見つかるケースはインデックス化しない。稀なケースであり、
 * 常にライブスキャンで正しく複数候補を出したいため）。
 */
/**
 * 「進捗状況照会」の品番(図番)列には、社内不良(KP)・客先クレーム(CC)関連の改善計画書が
 * 紐づく作業行だけ、先頭に"KP "/"CC "という注記が付くことがある（実データで確認、2026-08-30。
 * 例：「KP 210-404133-1」）。これは実際のDriveフォルダ名やI-Pro Source側の値には出てこない、
 * 進捗状況照会シート内だけの注記のため、図番として扱う際は取り除く。
 */
function stripZubanPrefix_(value) {
  return String(value || '').replace(/^(KP|CC)\s+/, '');
}

/**
 * 数字だけの図番を照合する際のキーを作る（2026-08-30）。
 * 「進捗状況照会」は10分ごとに外部連携でデータが更新されるため、数字だけの図番
 * （例:"03624100"）のセルがテキスト（0付き）と数値（0落ち、"3624100"）の間で
 * 更新のたびに不安定に変わることが実データで確認された。単純な文字列一致で
 * 図番インデックスの行を照合すると、この0落ちのタイミングで「別の図番」と
 * 誤認識され、seedZubanIndexが同じ図番を何度も新規と判定して重複行を量産して
 * しまう（実例：3624100が50行以上重複）。数字だけの図番は先頭の0の有無に
 * 関わらず同じ図番として扱うため、整数値としてのキーに正規化する。
 * 数字以外を含む図番（ハイフンや英字入り）はそのまま。
 */
function numericZubanKey_(value) {
  // 前後の空白差（Driveフォルダ名で実例が見つかった半角スペース混入等、2026-09-04）でも
  // 別図番と誤判定されないよう、数字専用の0落ち吸収に加えて常にtrimする。
  var s = String(value || '').trim();
  return /^\d+$/.test(s) ? String(parseInt(s, 10)) : s;
}

function resolveZubanFromSeiban_(seiban) {
  if (!seiban) return { error: 'seiban is required' };

  var indexed = findSeibanIndexRow_(seiban);
  if (indexed) {
    var indexedResult = {
      found: true, seiban: seiban, multiple: false,
      candidates: [{ zuban: indexed['図番'], hinmei: indexed['品名'] || null, tokuisakiCode: indexed['得意先コード'] || null }],
      zuban: indexed['図番'], hinmei: indexed['品名'] || null, tokuisakiCode: indexed['得意先コード'] || null
    };
    // 機械名・材種名等も索引に保存済みなら、進捗状況照会の再検索（約4秒）を省略できる（2027-01-02）
    var indexedAutofill = seibanIndexAutofill_(indexed);
    if (indexedAutofill) indexedResult.autofill = indexedAutofill;
    return indexedResult;
  }

  var rows = findIproRowsByColumn_('製造番号', seiban);
  if (rows.length === 0) return { found: false, seiban: seiban };
  var candidates = rows.map(function (row) {
    return {
      zuban: stripZubanPrefix_(row['品番(図番）'] || row['品番(図番)']),
      hinmei: row['品名'],
      tokuisakiCode: row['得意先コード']
    };
  }).filter(function (c) {
    // 「製造番号」列を持つが図番の列名が違う／無い別タブ（進捗管理など）がヒットして
    // 空の候補が混ざることがあるため、図番が取れているものだけ残す
    return !!c.zuban;
  });
  // 図番が重複している場合（同じ図番が別行にある等）は1つにまとめる
  var uniqueByZuban = {};
  candidates.forEach(function (c) { uniqueByZuban[c.zuban] = c; });
  var uniqueCandidates = Object.keys(uniqueByZuban).map(function (z) { return uniqueByZuban[z]; });

  var result = {
    found: true,
    seiban: seiban,
    // 1製番に図番が複数見つかった場合、呼び出し側（フロント）で選択画面を出す
    multiple: uniqueCandidates.length > 1,
    candidates: uniqueCandidates,
    zuban: uniqueCandidates.length === 1 ? uniqueCandidates[0].zuban : null,
    hinmei: uniqueCandidates.length === 1 ? uniqueCandidates[0].hinmei : null,
    tokuisakiCode: uniqueCandidates.length === 1 ? uniqueCandidates[0].tokuisakiCode : null,
    // 2026-11-14：ここで取得済みのrowsから直接算出しておく（scanZuban_が同じ製造番号で
    // lookupProcessAutofillBySeiban_を再度呼んで進捗状況照会を二重スキャンしていた無駄を解消）。
    autofill: extractProcessAutofillFromIproRows_(rows)
  };

  if (!result.multiple && result.zuban) {
    upsertSeibanIndex_(seiban, result.zuban, result.hinmei, result.tokuisakiCode, result.autofill);
  }
  return result;
}

/**
 * 材質名の生値（「進捗状況照会」の「品名・型格」列）から材質そのものだけを取り出す。
 * 品質不具合管理システムの同名関数と同じロジック（カッコと中身を除去→ハイフン/×より
 * 後ろを切り捨て→前後・内部の余分なスペースを除去。「SUS303-G」のように末尾に加工方法等の
 * 付随情報が付いていることがあり、材質そのものだけを欲しいため）。2026-09-22追加。
 */
function cleanMaterialName_(raw) {
  var s = (raw || '').toString();
  s = s.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '');
  var cutIndex = s.length;
  var hyphenIdx = s.indexOf('-');
  if (hyphenIdx !== -1) cutIndex = Math.min(cutIndex, hyphenIdx);
  var xIdx = s.indexOf('×');
  if (xIdx !== -1) cutIndex = Math.min(cutIndex, xIdx);
  s = s.slice(0, cutIndex);
  s = s.replace(/[\s　]/g, '');
  return s;
}

/**
 * 「進捗状況照会」の製造番号一致行（複数、工程ごと）から、工程内不良入力画面の機械名・機番・
 * 材種名・得意先名の初期値を組み立てる（2026-11-14、resolveZubanFromSeiban_・
 * lookupProcessAutofillBySeiban_の両方が同じ製造番号で同じスプレッドシートを別々に
 * 再スキャンしていた無駄を解消するため、rowsを受け取る側に共通化）。
 * 同じ製造番号は工程ごとに複数行あるため、機種名(設備名)・設備No.は工程順=1の行、
 * 材質(品名・型格)・得意先名はどの行でも同じ想定のため最初に見つかった行を採用する。
 */
function extractProcessAutofillFromIproRows_(rows) {
  if (!rows || rows.length === 0) return { machine: '', machineNo: '', material: '', customer: '' };
  var firstProcessRow = null;
  rows.forEach(function (row) {
    if (Number(row['工程順']) === 1 && !firstProcessRow) firstProcessRow = row;
  });
  var machineRow = firstProcessRow || rows[0];
  return {
    machine: String(machineRow['設備名'] || '').trim(),
    machineNo: String(machineRow['設備No.'] || '').replace(/^No\.?\s*/i, '').trim(),
    material: cleanMaterialName_(rows[0]['品名・型格']),
    customer: String(rows[0]['得意先名'] || '').trim()
  };
}

/**
 * 工程内不良入力画面の機械名・機番・材種名の初期値を、製造番号から「進捗状況照会」を検索して
 * 求める（品質不具合管理システムのlookupByMfgNo_と同じ考え方。2026-09-22追加、
 * 「機械名と材種名も品質不具合管理システムと同じように自動で入るようにしたい」との要望）。
 * scanZuban_がresolveZubanFromSeiban_で既にrowsを取得済みの場合はそちらを使うため呼ばれない
 * （2026-11-14）。製番インデックスにヒットした場合（ライブスキャンが省略された場合）のみ、
 * ここで1回だけ必要になる。
 */
function lookupProcessAutofillBySeiban_(seiban) {
  if (!seiban) return { machine: '', machineNo: '', material: '', customer: '' };
  var rows = findRowsInSpreadsheet_(IPRO_PROGRESS_SPREADSHEET_ID, '製造番号', seiban);
  return extractProcessAutofillFromIproRows_(rows);
}

/**
 * QRスキャン専用の統合エンドポイント。①製番→図番変換と②その図番の情報一式取得を1回のリクエストに
 * まとめる。resolveZuban→zubanInfoを別々に呼ぶと、どちらも内部でI-PRO同期データ（大きいスプレッドシート）
 * をスキャンするため、QRスキャン1回あたりの待ち時間がほぼ倍になっていた（2026-08-29発見）。
 * resolveZubanFromSeiban_の時点で品名・得意先は既に分かっているため、getZubanInfo_に渡してスキャンを省略する。
 */
function scanZuban_(seiban, part) {
  var resolved = resolveZubanFromSeiban_(seiban);
  if (resolved.error || !resolved.found || resolved.multiple) {
    // 見つからない／複数候補の場合はフロント側で処理する（追加のzubanInfo取得はしない）
    return resolved;
  }
  // 工程内不良入力画面の機械名・機番・材種名・得意先名の初期値（2026-09-22/2026-10-25追加）。
  // resolved.autofillはresolveZubanFromSeiban_がライブスキャンした場合に既に算出済み
  // （製番インデックスにヒットしてライブスキャンを省略した場合のみ、ここで1回だけ取得する。
  // 2026-11-14、同じ製造番号で進捗状況照会を複数回スキャンしていた無駄を解消）。
  var autofill = resolved.autofill || lookupProcessAutofillBySeiban_(seiban);
  // 索引に機械名が無く再検索した場合は、次回以降の省略のため結果を索引へ書き戻す（機械名が
  // まだ進捗状況照会に入っていない段階のものは、後で変わるので保存しない）
  if (!resolved.autofill && autofill.machine && resolved.zuban) {
    try { upsertSeibanIndex_(seiban, resolved.zuban, resolved.hinmei, resolved.tokuisakiCode, autofill); } catch (e) {}
  }
  // 製造番号で見つかる行は品名が入っていないシートのこともあるため（2026-08-29実データで確認）、
  // hinmeiが取れている場合だけ渡して省略し、取れていない場合はgetZubanInfo_側の
  // lookupZubanMaster_（図番での再検索）にフォールバックさせて正しさを優先する。
  // tokuisakiNameも分かっていれば渡し、getZubanInfo_側の得意先コードでの再スキャンを省略する。
  var knownMaster = resolved.hinmei
    ? { hinmei: resolved.hinmei, tokuisaki: resolved.tokuisakiCode, tokuisakiName: autofill.customer || null }
    : null;
  // part==='core'の場合は品名・得意先・過去トラだけ返し、残りはフロントが別途（part=detail）読み込む
  var info = part === 'core' ? getZubanCore_(resolved.zuban, knownMaster) : getZubanInfo_(resolved.zuban, knownMaster);
  info.seiban = seiban;
  info.found = true;
  info.multiple = false;
  info.suggestedMachine = autofill.machine;
  info.suggestedMachineNo = autofill.machineNo;
  info.suggestedMaterial = autofill.material;
  info.suggestedCustomerName = autofill.customer;
  return info;
}

/**
 * 手入力された図番を、進む前に照合する（2026-09-02新設）。
 * それまで手入力は一切照合せず入力値をそのまま図番として扱っていたため、誤入力（誤字・脱字）が
 * あっても気づかないまま空の新規図番として進んでしまう問題があった（ユーザー指摘）。
 * ①図番インデックス（これまでこのアプリで扱った図番の蓄積）を完全一致・部分一致の両方で検索し、
 * ②完全一致が無ければI-PROへ完全一致でライブ照会、③それでも無ければI-PROへ部分一致でライブ照会する
 * （図番インデックスはI-PROの進捗状況照会＋このアプリの利用実績から後追いで作られる一覧のため、
 * 　実在するのにまだインデックスに載っていない図番は部分一致でも拾えないことがあるため、2026-09-03追加）。
 * 数字だけの図番は頭0の有無に関わらず同じ図番として扱う（numericZubanKey_、既存の頭0落ち対策と同じ考え方）。
 */
/**
 * 図番インクリメンタル検索（searchZubanCandidates_）用に、「図番インデックス」の図番・品名列だけを
 * 軽量な配列にして5分キャッシュする（2026-11-13の速度調査で追加。入力のたびにデバウンスはしているが、
 * それでも毎回別のリクエストとして全件を読み直していたため、タイピング中の候補表示が重かった）。
 */
function getZubanIndexLite_() {
  var cacheKey = 'zubanIndexLite';
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var list = [];
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
  if (sheet && sheet.getLastRow() >= 2) {
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var zubanCol = header.indexOf('図番');
    var hinmeiCol = header.indexOf('品名');
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    for (var i = 0; i < rows.length; i++) {
      var z = String(rows[i][zubanCol] || '');
      if (z) list.push({ zuban: z, hinmei: rows[i][hinmeiCol] || '' });
    }
  }
  try { cache.put(cacheKey, JSON.stringify(list), 300); } catch (e) {} // サイズ超過等は無視して素通りさせる
  return list;
}

function searchZubanCandidates_(query) {
  if (!query) return { error: 'query is required' };
  var queryKey = numericZubanKey_(query);
  var queryLower = String(query).trim().toLowerCase();

  var exact = null;
  var partial = [];
  var seenPartial = {};
  var list = getZubanIndexLite_();
  for (var i = 0; i < list.length; i++) {
    var z = list[i].zuban;
    if (!exact && numericZubanKey_(z) === queryKey) {
      exact = { zuban: z, hinmei: list[i].hinmei };
      continue;
    }
    var zLower = z.toLowerCase();
    // 双方向の部分一致：インデックス側の図番が入力値を含む場合だけでなく、逆に入力値が
    // インデックス側の図番を含む場合（余分な文字を打ってしまった等）も候補に拾う
    // （2026-09-03、片方向だけだったのを修正。「部分一致しているのに候補が出ない」というユーザー報告で発覚）。
    if (!seenPartial[z] && (zLower.indexOf(queryLower) !== -1 || queryLower.indexOf(zLower) !== -1)) {
      seenPartial[z] = true;
      partial.push({ zuban: z, hinmei: list[i].hinmei });
      if (partial.length >= 10) break;
    }
  }

  if (!exact) {
    // インデックスに無いだけで実在する図番のこともあるため、I-PROへ完全一致でライブ照会する。
    var master = scanZubanMaster_(query);
    if (master.hinmei) exact = { zuban: query, hinmei: master.hinmei };
  }

  if (!exact && partial.length === 0) {
    // 図番インデックスに部分一致すら無い場合、I-PROの実データ（進捗状況照会）を直接
    // 部分一致で探す（品名までは引かず図番のみ、動作を軽くするため）。
    var known = listAllKnownZubans_();
    for (var k = 0; k < known.length && partial.length < 10; k++) {
      var kLower = String(known[k]).toLowerCase();
      if (kLower.indexOf(queryLower) !== -1 || queryLower.indexOf(kLower) !== -1) {
        partial.push({ zuban: known[k], hinmei: '' });
      }
    }
  }

  // I-PRO（進捗状況照会）は全ての図番を持っているわけではない（長期間受注が無いと抽出対象から
  // 外れる。I-PRO抽出フォルダ参照）。そのためインデックス・I-PROどちらにも無くても、Driveに実際の
  // 図番フォルダが既に存在するなら「実在する図番」として扱ってよい（2026-09-04追加、ユーザー指摘）。
  if (!exact) {
    var driveFolder = findZubanFolder_(query);
    if (driveFolder) exact = { zuban: query, hinmei: '' };
  }

  if (!exact && partial.length === 0) {
    // Driveフォルダ名の部分一致も候補に加える。Driveには図番以外のフォルダ（会社名・「写真」等）も
    // 多くノイズが混ざりやすいが、ここは人が選ぶための候補一覧に過ぎないため実害は小さい。
    var driveMatches = driveFilesList_(
      "name contains '" + query.replace(/'/g, "\\'") + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    );
    driveMatches.forEach(function (f) {
      var name = String(f.name).trim();
      if (!name || seenPartial[name] || partial.length >= 10) return;
      var nameLower = name.toLowerCase();
      if (nameLower.indexOf(queryLower) === -1 && queryLower.indexOf(nameLower) === -1) return;
      seenPartial[name] = true;
      partial.push({ zuban: name, hinmei: '' });
    });
  }

  return { exact: exact, candidates: partial };
}

/**
 * 図番から品名・得意先コードを引く（②画面のヘッダー表示用）。
 * まず「図番インデックス」シートを見て、あれば即座に返す（I-PROスキャン省略）。
 * 無ければライブスキャン（scanZubanMaster_）し、結果をインデックスに書き込む。
 */
function lookupZubanMaster_(zuban) {
  var indexed = findZubanIndexRow_(zuban);
  if (indexed && indexed['品名']) {
    return { hinmei: indexed['品名'] || null, tokuisaki: indexed['得意先コード'] || null };
  }
  var master = scanZubanMaster_(zuban);
  if (master.hinmei) {
    upsertZubanIndex_(zuban, { '品名': master.hinmei, '得意先コード': master.tokuisaki || '' });
  }
  return master;
}

/**
 * lookupZubanMaster_のインデックスを使わない版。インデックス自体の再構築（refreshOneZuban_）で使う。
 * 「進捗状況照会」の品番(図番)列には、社内不良(KP)・客先クレーム(CC)関連の作業行だけ
 * 「KP 」「CC 」という接頭辞が付くことがある（stripZubanPrefix_の説明を参照）。図番から逆引きする
 * ここでは、接頭辞付きの値でも見つけられるよう両方の形で探す（2026-08-30、実データで発覚・修正）。
 */
function scanZubanMaster_(zuban) {
  // 表記ゆれ（全角/半角カッコの列名）・接頭辞（KP/CC）ありなしを、以前は6通り総当たりで
  // 1つずつ別呼び出ししていたため、I-PROに存在しない図番だと6回ともI-Pro Source（大きい方）まで
  // フォールバックしてしまい、1回のzubanInfoが2分以上かかる不具合があった（2026-08-31、実機ログで確認）。
  // 列名・値の候補をまとめて渡し、シートの読み込み自体は1回で済むようにした。
  var row = findIproRowByColumn_(
    ['品番(図番）', '品番(図番)'],
    [zuban, 'KP ' + zuban, 'CC ' + zuban]
  );
  if (!row) return { hinmei: null, tokuisaki: null };
  return { hinmei: row['品名'] || null, tokuisaki: row['得意先コード'] || null };
}

/**
 * I-PRO関連データから、指定列が指定値と一致する最初の行を返す。
 * どのタブに目的の列があるか固定できていないため、全タブを順に探す。
 */
function findIproRowByColumn_(columnName, value) {
  // 先頭の1件しか使わないため、1タブあたり1件に絞って読む（メモリ不足の予防）
  var rows = findRowsInSpreadsheet_(IPRO_PROGRESS_SPREADSHEET_ID, columnName, value, 1);
  return rows.length > 0 ? rows[0] : null;
}

/**
 * findIproRowByColumn_ の複数件版。1製番に図番が複数ある場合の検出に使う。
 * 「進捗状況照会」（製造番号・品番(図番)・品名・得意先が同じ行に揃っている）だけを見る。
 * 以前は見つからない場合に大きい「I-Pro Source」（全件、約10倍のサイズ）へフォールバック
 * していたが、進捗状況照会はI-Pro Sourceを集約したもので実質同じデータのため、フォールバック先で
 * 見つかることはほぼ無いのに、存在しない図番の検索のたびに数十秒かかる原因になっていた。
 * ユーザー指摘により2026-08-31にフォールバックを廃止（ユーザー確認：進捗状況照会とI-Pro Sourceは
 * 基本同じデータ。なおどちらも直近数か月の受注分のみの抽出であり、それより古い図番は
 * 実在してもヒットしないことがある＝仕様上の既知の制約）。
 */
function findIproRowsByColumn_(columnName, value) {
  if (!value) return [];
  return findRowsInSpreadsheet_(IPRO_PROGRESS_SPREADSHEET_ID, columnName, value);
}

/**
 * 指定スプレッドシート内で、指定列（表記ゆれ等の候補を配列で渡せる）が指定値（複数候補可）の
 * いずれかと一致する行をすべて返す（全タブ対象）。columnName/valueは単一の文字列でも配列でもよい
 * （単一値を渡す既存の呼び出し元とも互換）。
 * パフォーマンス上の注意：目的の列を持たないタブの全データを読み込まない（ヘッダー行だけ先に確認し、
 * 列が無ければ即スキップする）。これが無いと1回の呼び出しに30秒近くかかっていた（2026-08-29計測）。
 * また列名・値の候補が複数ある場合も、シートの読み込み自体は1回で済むようにしている
 * （以前は候補の組み合わせごとに毎回シートを開き直しており、I-PROに存在しない図番だと
 * 数分かかる不具合の原因になっていた。2026-08-31修正）。
 */
function findRowsInSpreadsheet_(spreadsheetId, columnNames, values, maxPerSheet) {
  var columnNameList = [].concat(columnNames);
  // 数字だけの値（得意先コード・製造番号等）は、進捗状況照会側の自動連携で先頭0が
  // 不安定に付いたり落ちたりする既知の問題があるため、図番と同じくnumericZubanKey_でも
  // 照合できるようにしておく（2026-11-14、得意先コード"1530010"が実際は"01530010"だった
  // ため得意先名が引けなかった不具合の対応）。
  var valueSet = {};
  [].concat(values).forEach(function (v) {
    valueSet[String(v)] = true;
    valueSet[numericZubanKey_(v)] = true;
  });

  var ss = SpreadsheetApp.openById(spreadsheetId);
  var sheets = ss.getSheets();
  var out = [];
  for (var s = 0; s < sheets.length; s++) {
    var sheet = sheets[s];
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) continue;
    var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var col = -1;
    for (var c = 0; c < columnNameList.length; c++) {
      col = header.indexOf(columnNameList[c]);
      if (col !== -1) break;
    }
    if (col === -1) continue; // 目的の列が無いタブは全データを読み込まずスキップ
    // 2026-12-26：進捗状況照会が全履歴化で約8.4万行になり、1列をgetValuesで読むだけで約17.7秒
    // かかることを実測で確認したため、サーバー側検索のTextFinder（同条件で約0.4秒）で一致行を
    // 特定し、一致した行だけを読む方式に変更した。数字だけの値は先頭0の有無を問わず一致する。
    var matchedRows = findMatchedRowsByTextFinder_(sheet, col + 1, lastRow, valueSet, maxPerSheet);
    // 先頭の数件しか使わない呼び出し元（得意先名・図番の品名引き等）は、1タブあたりの件数を絞る
    // （得意先コードは数千行に一致し、全部読むとメモリ不足になるため。2027-01-02）。
    if (maxPerSheet && matchedRows.length > maxPerSheet) matchedRows = matchedRows.slice(0, maxPerSheet);
    if (!matchedRows.length) continue;
    // 近い行（200行以内）は1ブロックにまとめて読み、離れた行は別ブロックで読む
    var blocks = [];
    matchedRows.forEach(function (r) {
      var lastBlock = blocks[blocks.length - 1];
      if (lastBlock && r - lastBlock.end <= 200) lastBlock.end = r;
      else blocks.push({ start: r, end: r });
    });
    if (blocks.length > 30) {
      // 離れた一致が非常に多い場合は呼び出し回数を抑えるため、まとめて読む。ただし範囲全体を1回で
      // 読むと約8.4万行×30列でメモリ不足になるため、最大3000行ごとに区切り、一致が無い区間は読まない。
      var chunked = [];
      var CHUNK = 3000;
      matchedRows.forEach(function (r) {
        var lb = chunked[chunked.length - 1];
        if (lb && r - lb.start < CHUNK) lb.end = r;
        else chunked.push({ start: r, end: r });
      });
      blocks = chunked;
    }
    var wanted = {};
    matchedRows.forEach(function (r) { wanted[r] = true; });
    blocks.forEach(function (blk) {
      var data = sheet.getRange(blk.start, 1, blk.end - blk.start + 1, lastCol).getValues();
      for (var k = 0; k < data.length; k++) {
        if (wanted[blk.start + k]) out.push(rowToObject_(header, data[k]));
      }
    });
  }
  return out;
}

/**
 * 指定列（1始まり）から、valueSetのキー（値および数字だけの値の正規化キー）に一致するセルの
 * シート上の行番号（昇順・重複なし）を返す。TextFinderはサーバー側で検索するため、
 * 列全体をgetValuesで読むより桁違いに速い。
 */
function findMatchedRowsByTextFinder_(sheet, colNumber, lastRow, valueSet, maxCount) {
  var patterns = [];
  var seen = {};
  Object.keys(valueSet).forEach(function (k) {
    var s = String(k).trim();
    if (!s) return;
    var p;
    if (/^\d+$/.test(s)) {
      p = '0*' + (s.replace(/^0+/, '') || '0');
    } else {
      p = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    if (!seen[p]) { seen[p] = true; patterns.push(p); }
  });
  if (!patterns.length) return [];
  var regex = '^\\s*(?:' + patterns.join('|') + ')\\s*$';
  var range = sheet.getRange(2, colNumber, lastRow - 1, 1);
  var finder = range.createTextFinder(regex).useRegularExpression(true);
  var rowSet = {};
  if (maxCount) {
    // 先頭の数件だけ欲しい場合は、findAllで全一致（得意先コードは数万行になり得る）のRangeを
    // 作らず、findNextで必要な件数だけ取る（メモリ不足の予防）。
    for (var n = 0; n < maxCount; n++) {
      var hit = finder.findNext();
      if (!hit) break;
      rowSet[hit.getRow()] = true;
    }
  } else {
    finder.findAll().forEach(function (r) { rowSet[r.getRow()] = true; });
  }
  return Object.keys(rowSet).map(Number).sort(function (a, b) { return a - b; });
}

/**
 * DriveApp.searchFiles() / Folder.searchFiles() / Folder.getFoldersByName() は、
 * 共有ドライブ（Team Drive）上のファイルを検索対象に含められない既知の制限があり、
 * 検査記録フォルダ等が共有ドライブ「ドライブ」配下にあるため常に0件になっていた
 * （2026-08-29、DriveApp.getFolderByIdでの直接アクセスは成功するのに検索系だけ0件になる現象で発覚）。
 * 代わりにAdvanced Drive Service（appsscript.jsonでenabledAdvancedServicesに追加済み）の
 * Drive.Files.listをsupportsAllDrives/includeItemsFromAllDrives付きで使う。
 */
function driveFilesList_(query) {
  var res = Drive.Files.list({
    q: query,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    corpora: 'allDrives',
    fields: 'files(id, name, mimeType, webViewLink)'
  });
  return res.files || [];
}

/**
 * 過去トラ：{図番} 品質情報 スプレッドシート／改善計画書フォルダを検索し、内容を要約して返す。
 * 品質情報はそのまま、改善計画書は一行要約＋元ファイルへのリンクのみ返す（本文は開かない）。
 *
 * まず「図番インデックス」シートを見て、既に調べたことがあれば（更新日時があれば）そのリンクを
 * そのまま使い、Drive検索を省略する。無ければscanPastTroubleFiles_でライブ検索し、結果をインデックスに書き込む。
 * refreshZubanIndex()が毎日1回、インデックス済みの図番だけ再スキャンして最新化する。
 */
function findPastTrouble_(zuban, tokuisakiCode) {
  var items = [];
  var seenKeys = {};
  function pushUnique(item, key) {
    if (seenKeys[key]) return;
    seenKeys[key] = true;
    items.push(item);
  }

  // 「更新日時」は品名等インデックス（lookupZubanMaster_）と共用の列のため、そちらだけが先に
  // 書き込まれているケースがある（getZubanInfo_内でlookupZubanMaster_→findPastTrouble_の順に呼ばれるため）。
  // 更新日時だけでなく、この機能が実際に書き込む品質情報リンク・改善計画書リンク自体が
  // 存在するか（JSON.stringifyされた文字列は結果が0件でも"[]"という空でない文字列になる）で判定する。
  var indexed = findZubanIndexRow_(zuban);
  var qiFiles, fkFiles, parentName;
  if (indexed && indexed['品質情報リンク'] && indexed['改善計画書リンク']) {
    try { qiFiles = JSON.parse(indexed['品質情報リンク'] || '[]'); } catch (e) { qiFiles = []; }
    try { fkFiles = JSON.parse(indexed['改善計画書リンク'] || '[]'); } catch (e) { fkFiles = []; }
    parentName = indexed['親フォルダ名'] || '';
  } else {
    var scanned = scanPastTroubleFiles_(zuban, tokuisakiCode);
    qiFiles = scanned.qi;
    fkFiles = scanned.fk;
    parentName = scanned.parentName || '';
    upsertZubanIndex_(zuban, {
      '品質情報リンク': JSON.stringify(qiFiles),
      '改善計画書リンク': JSON.stringify(fkFiles),
      '親フォルダ名': parentName
    });
  }

  // 旧・図番ごとの「{図番} 品質情報」スプレッドシート（qiFiles、Drive検索）は検査記録ポータルへの
  // 統合移行により廃止。代わりに検査記録ポータル マスタの「品質情報」タブから、共有フラグ=trueの
  // 行を閲覧専用のtip-cardとして表示する（2026-11-11追加）。
  items = items.concat(findSharedQualityInfoFromKensaPortal_(zuban));
  fkFiles.forEach(function (f) {
    pushUnique({
      source: '不適合改善計画書', // 2026-11-11、表示ラベルを「改善計画書」から変更（ユーザー指摘）
      title: f.name,
      url: f.url,
      note: '一行要約（不適合事象）の自動抽出は未実装。まずはフォルダへのリンクのみ。'
    }, f.url);
  });

  // 新システム内で「共有する」を選んだ品質情報記録・ツール配置メモ
  items = items.concat(findSharedEntries_(SHEET_QUALITY_LOG, zuban));
  items = items.concat(findSharedEntries_(SHEET_TOOL_MEMO, zuban));

  // シリーズフォルダの旧「{シリーズ名} 品質情報」ファイルを移行した投稿は、図番が個別の
  // 実図番ではなくシリーズ名（例：「FV-60-001-E(シリーズ)」）のまま登録されているため、
  // 個別図番で検索しても見つからない。親フォルダ名（シリーズ名）でも重ねて探す（2026-09-04追加）。
  if (parentName && parentName !== zuban) {
    items = items.concat(findSharedEntries_(SHEET_QUALITY_LOG, parentName));
    items = items.concat(findSharedEntries_(SHEET_TOOL_MEMO, parentName));
  }

  return items;
}

/**
 * findPastTrouble_のライブスキャン部分（インデックスを使わない）。
 * 改善計画書フォルダの命名・置き場所は実データ上ゆれが大きいことが判明済み（2026-08-29）：
 * 「不具合改善計画書」「不適合改善計画書」の両方の表記があり、置き場所も
 * 少なくとも3パターン確認済み（①「(KP)社内不良改善計画書」フォルダ直下、
 * ②「(CC)客先クレーム改善計画書」フォルダ直下、③図番フォルダ自体の直下）。
 * 集約フォルダが今後も増える／変わる可能性があるため、特定の親フォルダに絞り込む
 * アプローチはやめ、両方の表記に共通する「改善計画書」で緩く一致させたうえで
 * 共有ドライブ全体を対象に検索する（Advanced Drive Serviceで共有ドライブ対応済みのため可能）。
 */
function scanPastTroubleFiles_(zuban, tokuisakiCode) {
  // 旧・図番ごとの「{図番} 品質情報」スプレッドシートのDrive検索は廃止（検査記録ポータルへ統合移行済み、
  // 2026-11-11）。qiは常に空配列（findSharedQualityInfoFromKensaPortal_側で表示するため）。
  var qi = [];
  var parentName = '';
  var zubanFolder = findZubanFolder_(zuban, tokuisakiCode);
  if (zubanFolder) {
    // 類似図番をまとめる「シリーズ」フォルダの下に個別の図番フォルダが分かれているケースがあるため、
    // 親フォルダ名は品質情報記録ログの共有投稿（findSharedEntries_）を親名でも探すために控えておく
    // （実例：池田ネジ商会/FV-60-001-E(シリーズ)/FV-60-001-E-R1.25 等、2026-09-04ユーザー確認）。
    var parents = zubanFolder.getParents();
    if (parents.hasNext()) {
      parentName = parents.next().getName();
    }
  }

  var zubanEsc = String(zuban).replace(/'/g, "\\'");
  var fk = driveFilesList_(
    "name contains '" + zubanEsc + "' and name contains '改善計画書' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  ).map(function (f) { return { name: f.name, url: f.webViewLink }; });

  return { qi: qi, fk: fk, parentName: parentName };
}

function findSharedEntries_(sheetName, zuban) {
  var rows = getSheetValuesMemo_(sheetName);
  if (!rows) return [];
  var header = rows[0];
  var zubanCol = header.indexOf('図番');
  var shareCol = header.indexOf('共有フラグ');
  // 数字だけの図番（例：919365190108）はSheets側で数値型として保存されるため、
  // 文字列との厳密等価（===）では一致しない。numericZubanKey_で正規化して比較する
  // （2026-09-05発覚。図番インデックス側は既にnumericZubanKey_対応済みだったが、
  // 品質情報記録ログ等の実データ読み取り側がこの対応漏れで、共有投稿が表示されなかった）。
  var key = numericZubanKey_(zuban);
  var out = [];
  for (var i = 1; i < rows.length; i++) {
    if (numericZubanKey_(rows[i][zubanCol]) === key && rows[i][shareCol] === true) {
      out.push({ source: sheetName, row: rowToObject_(header, rows[i]) });
    }
  }
  return out;
}

/**
 * 検査記録ポータル マスタの「品質情報」タブから、指定図番・共有フラグ=trueの行を読む
 * （2026-11-11追加。旧・図番ごとの「{図番} 品質情報」スプレッドシートの後継。KENSA_PORTAL_*参照）。
 * 編集・削除は検査記録ポータル側で行う前提のため、ここでは閲覧専用として返す
 * （item.sourceを'品質情報記録ログ'と区別し、フロント側で編集ボタンを出さないようにしてある）。
 */
function findSharedQualityInfoFromKensaPortal_(zuban) {
  var map = getKensaPortalSharedQualityMap_();
  var rows = map[numericZubanKey_(zuban)] || [];
  return rows.map(function (obj) { return { source: '品質情報（検査記録ポータル）', row: obj }; });
}

/**
 * 検査記録ポータル マスタの「品質情報」シート全体を1回読み、共有フラグ=trueの行だけを図番
 * （正規化キー）ごとにまとめたマップにして5分キャッシュする（2026-11-13の速度調査で追加。
 * 別スプレッドシートを図番を見るたびに毎回開いて全件読み直していたのが重かったため。
 * getZubanInfo_自体の5分キャッシュと揃えてあり、一度どれか1つの図番で温まれば、その後5分間は
 * 他の図番の初回アクセスもこちらのキャッシュが効く）。
 */
function getKensaPortalSharedQualityMap_() {
  var cacheKey = 'kensaPortalSharedQualityMap';
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var map = {};
  try {
    var sheet = SpreadsheetApp.openById(KENSA_PORTAL_MASTER_SPREADSHEET_ID).getSheetByName(KENSA_PORTAL_SHEET_QUALITY);
    if (sheet) {
      var rows = sheet.getDataRange().getValues();
      if (rows.length >= 2) {
        var header = rows[0];
        var zubanCol = header.indexOf('図番');
        var shareCol = header.indexOf('共有フラグ');
        for (var i = 1; i < rows.length; i++) {
          var shared = rows[i][shareCol];
          var isShared = shared === true || String(shared).toLowerCase() === 'true';
          if (!isShared) continue;
          var obj = rowToObject_(header, rows[i]);
          obj['共有フラグ'] = true; // 文字列"true"等でも以後のフロント側判定(===true)が効くよう正規化
          var key = numericZubanKey_(rows[i][zubanCol]);
          if (!map[key]) map[key] = [];
          map[key].push(obj);
        }
      }
    }
  } catch (e) {
    return {}; // アクセス不可・シート構成変更等でも⑥画面全体を壊さないようにする（この場合はキャッシュしない）
  }
  try { cache.put(cacheKey, JSON.stringify(map), 300); } catch (e) {} // サイズ超過等は無視して素通りさせる
  return map;
}

function readQualityLog_(zuban) {
  return readRowsByZuban_(SHEET_QUALITY_LOG, zuban).filter(function (r) { return r['共有フラグ'] !== true; });
}

function readToolMemo_(zuban) {
  return readRowsByZuban_(SHEET_TOOL_MEMO, zuban);
}

function readToolPositions_(zuban) {
  return readRowsByZuban_(SHEET_TOOL_POSITIONS, zuban);
}

function readShippingSpec_(zuban) {
  var rows = readRowsByZuban_(SHEET_SHIPPING_SPEC, zuban);
  return rows.length > 0 ? rows[rows.length - 1] : null; // 図番ごとに1件・上書き想定
}

// getZubanInfo_1回の実行内で、SHEET_QUALITY_LOG・SHEET_TOOL_MEMOはreadQualityLog_/readToolMemo_
// から1回ずつ、findPastTrouble_からfindSharedEntries_でさらに1〜2回ずつ（図番用・親フォルダ名用）、
// 同じシートを毎回getDataRange().getValues()で読み直していた（2026-11-13の速度調査で判明）。
// この2関数はgetZubanInfo_の読み取り専用の呼び出し経路以外からは呼ばれないため
// （書き込み系のpost/save関数はこの2つを使わない）、実行中だけ有効なメモ化で安全に省略できる。
var _sheetValuesMemo_ = {};
function getSheetValuesMemo_(sheetName) {
  if (!(sheetName in _sheetValuesMemo_)) {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
    _sheetValuesMemo_[sheetName] = (sheet && sheet.getLastRow() >= 2) ? sheet.getDataRange().getValues() : null;
  }
  return _sheetValuesMemo_[sheetName];
}

function readRowsByZuban_(sheetName, zuban) {
  var rows = getSheetValuesMemo_(sheetName);
  if (!rows) return [];
  var header = rows[0];
  var zubanCol = header.indexOf('図番');
  // findSharedEntries_と同じ理由（数字だけの図番がSheets側で数値型になる）でnumericZubanKey_を使う。
  var key = numericZubanKey_(zuban);
  var out = [];
  for (var i = 1; i < rows.length; i++) {
    if (numericZubanKey_(rows[i][zubanCol]) === key) out.push(rowToObject_(header, rows[i]));
  }
  return out;
}

function rowToObject_(header, row) {
  var obj = {};
  for (var i = 0; i < header.length; i++) obj[header[i]] = row[i];
  return obj;
}

/**
 * 図番インデックス・製番インデックス（2026-08-30追加）。
 * 一度調べた図番・製番の結果（品名・得意先・検査記録フォルダ・品質情報リンク・改善計画書リンク）を
 * 「西軽精機ナレッジ DB」の専用シートに保存し、次回以降はI-PROスキャンやDrive検索を省略して
 * このシートを読むだけで返せるようにする（ユーザー提案、2026-08-30）。refreshZubanIndex()が
 * 毎日1回、既にインデックス済みの分だけ再スキャンして最新化する。
 */
function findSeibanIndexRow_(seiban) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SEIBAN_INDEX);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var values = sheet.getDataRange().getValues();
  var header = values[0];
  var col = header.indexOf('製造番号');
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][col]) === String(seiban)) return rowToObject_(header, values[i]);
  }
  return null;
}

/**
 * 図番インデックス／製番インデックスへの書き込み前に、数字だけの値が入りうる列
 * （図番・得意先コード・製造番号）をテキスト形式に固定する（2026-11-14追加）。
 * これらの列は書き込み時点でSheets側に自動的に数値型へ変換され頭0が失われることがあり
 * （Tナンバー等と同種の既知の問題）、得意先コードの0落ちで得意先名が引けなかった不具合
 * （H01-007200A、2026-11-14）の再発防止策。既存のTナンバー等と同じ「書き込み前に
 * setNumberFormat('@')を適用してからsetValuesする」パターンをここでも使う。
 */
function setTextFormatForIndexColumns_(sheet, rowIndex, header, columnNames) {
  columnNames.forEach(function (name) {
    var col = header.indexOf(name);
    if (col !== -1) sheet.getRange(rowIndex, col + 1).setNumberFormat('@');
  });
}

function upsertSeibanIndex_(seiban, zuban, hinmei, tokuisakiCode, autofill) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SEIBAN_INDEX);
    var values = sheet.getDataRange().getValues();
    var header = values[0];
    var col = header.indexOf('製造番号');
    var fields = { '製造番号': seiban, '図番': zuban, '品名': hinmei || '', '得意先コード': tokuisakiCode || '', '更新日時': new Date() };
    if (autofill) {
      fields['機械名'] = autofill.machine || '';
      fields['機番'] = autofill.machineNo || '';
      fields['材種名'] = autofill.material || '';
      fields['得意先名'] = autofill.customer || '';
    }
    var textCols = ['製造番号', '図番', '得意先コード', '機番'];
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][col]) === String(seiban)) {
        var merged = Object.assign({}, rowToObject_(header, values[i]), fields);
        var updated = header.map(function (h) { return merged[h] !== undefined ? merged[h] : ''; });
        setTextFormatForIndexColumns_(sheet, i + 1, header, textCols);
        sheet.getRange(i + 1, 1, 1, header.length).setValues([updated]);
        return;
      }
    }
    var newRow = header.map(function (h) { return fields[h] !== undefined ? fields[h] : ''; });
    var appendRowIndex = sheet.getLastRow() + 1;
    setTextFormatForIndexColumns_(sheet, appendRowIndex, header, textCols);
    sheet.getRange(appendRowIndex, 1, 1, newRow.length).setValues([newRow]);
  } finally {
    lock.releaseLock();
  }
}

/** 製番インデックスの行から、工程内不良入力の自動入力値を取り出す。機械名が未保存なら（再検索させるため）nullを返す。 */
function seibanIndexAutofill_(row) {
  if (!row || !String(row['機械名'] || '').trim()) return null;
  return {
    machine: String(row['機械名']).trim(),
    machineNo: String(row['機番'] || '').trim(),
    material: String(row['材種名'] || '').trim(),
    customer: String(row['得意先名'] || '').trim()
  };
}

/**
 * 見出し行から指定した列名の位置を探す。見つからなければ例外を投げる。
 * 図番インデックスのA1セルが誤って書き換わった際、この確認をしていなかったせいで
 * upsertZubanIndex_・findZubanIndexRow_が軒並み「既存行なし」と誤判定し続け、
 * 実際の図番が空欄のまま新規行が量産される事故が起きた（2026-09-05）。同じ事故が
 * 起きてもすぐ気づけるよう、該当列が見つからない場合は静かに-1を扱わず例外にする。
 */
function requireColumnIndex_(header, columnName) {
  var col = header.indexOf(columnName);
  if (col === -1) {
    throw new Error('シートの見出し行に「' + columnName + '」列が見つかりません（header=' + JSON.stringify(header) + '）。見出しセルが書き換わっていないか確認してください。');
  }
  return col;
}

// getZubanInfo_1回の実行内で、lookupZubanMaster_・findPastTrouble_の両方からfindZubanIndexRow_が
// 呼ばれ、同じ「図番インデックス」シート（行数が多い）を毎回丸ごと読み直していた（2026-11-13の
// 速度調査で判明）。実行中だけ有効なメモ化（スクリプトのグローバル変数、リクエストをまたいでは
// 保持されない）で2回目以降の全件読み直しを省略する。upsertZubanIndex_で書き込んだ直後は破棄する。
var _zubanIndexSnapshot_ = null;
function findZubanIndexRow_(zuban) {
  if (!_zubanIndexSnapshot_) {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
    _zubanIndexSnapshot_ = (sheet && sheet.getLastRow() >= 2) ? sheet.getDataRange().getValues() : [];
  }
  if (!_zubanIndexSnapshot_.length) return null;
  var header = _zubanIndexSnapshot_[0];
  var col = requireColumnIndex_(header, '図番');
  var key = numericZubanKey_(zuban);
  for (var i = 1; i < _zubanIndexSnapshot_.length; i++) {
    if (numericZubanKey_(_zubanIndexSnapshot_[i][col]) === key) return rowToObject_(header, _zubanIndexSnapshot_[i]);
  }
  return null;
}

/**
 * fieldsに渡したキーだけ更新する（他の既存フィールドはそのまま残す）。図番の行が無ければ新規追加。
 * 読み取り→書き込みの間にLockServiceで排他制御し、実行が重なっても重複行ができないようにする
 * （2026-08-30、図番インデックスに大量の重複行が発生した問題への対処の一環）。
 */
function upsertZubanIndex_(zuban, fields) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
    var values = sheet.getDataRange().getValues();
    var header = values[0];
    var col = requireColumnIndex_(header, '図番');
    var key = numericZubanKey_(zuban);
    for (var i = 1; i < values.length; i++) {
      if (numericZubanKey_(values[i][col]) === key) {
        var existing = rowToObject_(header, values[i]);
        var merged = Object.assign({}, existing, fields, { '更新日時': new Date() });
        var updatedRow = header.map(function (h) { return merged[h] !== undefined ? merged[h] : ''; });
        setTextFormatForIndexColumns_(sheet, i + 1, header, ['図番', '得意先コード']);
        sheet.getRange(i + 1, 1, 1, header.length).setValues([updatedRow]);
        return;
      }
    }
    var merged2 = Object.assign({ '図番': zuban }, fields, { '更新日時': new Date() });
    var newRow = header.map(function (h) { return merged2[h] !== undefined ? merged2[h] : ''; });
    var appendRowIndex = sheet.getLastRow() + 1;
    setTextFormatForIndexColumns_(sheet, appendRowIndex, header, ['図番', '得意先コード']);
    sheet.getRange(appendRowIndex, 1, 1, newRow.length).setValues([newRow]);
  } finally {
    lock.releaseLock();
    _zubanIndexSnapshot_ = null; // findZubanIndexRow_のメモ化を無効化（書き込み後は必ず読み直す）
    try { CacheService.getScriptCache().remove('zubanIndexLite'); } catch (e) {} // searchZubanCandidates_のキャッシュも破棄
  }
}

/**
 * GoogleのIDトークンをサーバー側で検証し、検証済みのメールアドレス・氏名を返す（2026-08-30追加）。
 * これまではクライアント側でJWTをデコードしただけの値（`payload.userEmail`/`userName`）を
 * そのまま信用していたため、理論上は誰でもfetch()を直接叩いて他人になりすまして投稿できた。
 * 投稿者の身元を記録する系のAPI（postQualityLog_/postToolMemo_/saveToolPositions_/
 * saveShippingSpec_）は、この検証を通った値だけを信用するようにする。
 * GAS単体でJWTの署名検証を実装するのは煩雑なため、Google公式のtokeninfoエンドポイントを使う
 * （検証はGoogle側で行われ、結果としてデコード済みのクレームが返る）。
 */
function verifyIdToken_(idToken) {
  if (!idToken) return { error: 'ログインが必要です（IDトークンがありません）' };
  var res;
  try {
    res = UrlFetchApp.fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
      { muteHttpExceptions: true }
    );
  } catch (e) {
    return { error: 'ログイン情報の確認に失敗しました: ' + String(e) };
  }
  if (res.getResponseCode() !== 200) {
    return { error: 'ログイン情報が無効です。再度サインインしてからお試しください。' };
  }
  var claims = JSON.parse(res.getContentText());
  if (claims.aud !== OAUTH_CLIENT_ID) {
    return { error: 'ログイン情報が無効です（対象アプリが一致しません）' };
  }
  if (claims.email_verified !== 'true' && claims.email_verified !== true) {
    return { error: 'メールアドレスが確認されていません' };
  }
  if (!claims.email || claims.email.toLowerCase().indexOf('@nishikaru.co.jp') === -1) {
    return { error: '社内アカウントでのログインが必要です' };
  }
  return { email: claims.email, name: claims.name || claims.email };
}

/**
 * payload.idTokenを検証し、成功したら検証済みidentityを渡してfnを実行する。失敗時はエラーをそのまま返す。
 *
 * 【2026-11-23追加】「この人として操作」機能：実際にログインしている人がALL_ACCESS_EMAILSに
 * 含まれ、かつpayload.asEmailが指定されている場合、投稿データの氏名・メールアドレスはasEmailの
 * 人（組織図マスタから氏名を引く）に差し替える。ただし実際に操作した人のメールは
 * identity.realEmail/realNameとして必ず保持し、呼び出し側（postQualityLog_等）が
 * 「操作した人のメール」列に書き込めるようにする（なりすましていない通常の投稿では
 * realEmail===emailになる）。ALL_ACCESS_EMAILSに含まれない人がasEmailを送ってきても
 * 無視する（本人の投稿として扱う）ため、なりすまし防止の安全性は変わらない。
 */
function withVerifiedIdentity_(payload, fn) {
  var identity = verifyIdToken_(payload.idToken);
  if (identity.error) return identity;
  identity.realEmail = identity.email;
  identity.realName = identity.name;
  if (payload.asEmail && ALL_ACCESS_EMAILS.indexOf(String(identity.email).trim().toLowerCase()) !== -1) {
    var asKey = String(payload.asEmail).trim().toLowerCase();
    var asPerson = getOrgMasterMap_()[asKey];
    identity = {
      email: payload.asEmail,
      name: (asPerson && asPerson.name) || payload.asEmail,
      realEmail: identity.realEmail,
      realName: identity.realName
    };
  }
  return fn(identity);
}

/** 品質情報記録の投稿（⑤画面）。承認フローなし、送信したら即座に反映。 */
function postQualityLog_(payload) {
  return withVerifiedIdentity_(payload, function (identity) {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
    var id = Utilities.getUuid();
    sheet.appendRow([
      id, new Date(), payload.zuban, payload.department,
      identity.email, identity.name,
      payload.rank || '', payload.content || '', payload.photoUrl || '',
      !!payload.shared,
      payload.ultrasonic || '', payload.barrelMedia || '', payload.barrelFreq || '', payload.barrelTime || '', payload.barrelWire || '',
      identity.realEmail
    ]);
    invalidateZubanCache_(payload.zuban);
    if (payload.department === '洗浄') { try { CacheService.getScriptCache().remove('senjouFieldSuggestions'); } catch (e) {} }
    return { id: id };
  });
}

/** ツール配置メモの投稿（③画面）。承認フローなし。 */
function postToolMemo_(payload) {
  return withVerifiedIdentity_(payload, function (identity) {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_MEMO);
    var id = Utilities.getUuid();
    sheet.appendRow([
      id, new Date(), payload.zuban, payload.machineName || '',
      identity.email, identity.name,
      payload.title || '', payload.content || '', payload.photoUrl || '',
      !!payload.shared, identity.realEmail
    ]);
    invalidateZubanCache_(payload.zuban);
    return { id: id };
  });
}

/**
 * 工程内不良ログの投稿（一次・二次加工向け）。承認フローなし、送信したら即座に反映。
 * 不良明細（大分類・詳細・個数）は品質不具合管理システムの「不良〇月」シートと同じ考え方で、
 * 大分類・詳細・個数をそれぞれ独立した列に持ち、1件の投稿で複数種類の不良があった場合は
 * 2件目以降を追加の行として書き込む（1行目＝メイン行に共通項目一式＋1件目の明細、
 * 2行目以降＝投稿IDと明細（大分類・詳細・個数）のみ、他の列は空欄）。
 * 2026-09-22、JSON文字列や1セルへのテキストまとめ書きを廃止しこの方式に変更
 * （列を分けた方が集計・フィルタしやすいとの指摘を受けて）。
 * 製造番号（2026-09-26追加、Phase 2）：QRスキャン時に取得済みの製造番号(seiban)を保存し、
 * 「加工数スナップショット」（同じ製造番号の完了数量を定期取得して蓄積するシート）と
 * 突き合わせてロット単位の不良率を出せるようにする（品質不具合管理システムが製造番号を
 * 後から追加したのと同じ理由）。手入力等で製造番号が無い経路では空欄のまま。
 */

/**
 * 「加工日」セルの値をyyyy-MM-dd形式の文字列に揃えて比較できるようにする（2026-10-25追加）。
 * 書き込んだ時は"2026-10-14"のような文字列でも、Google Sheets側がセルを日付型として自動認識し、
 * GASの getValues() では文字列ではなくDateオブジェクトとして返ってくることがある（スプレッドシート上の
 * 表示は文字列に見えても内部的には日付型という、このプロジェクトでT番号・図番の頭0落ちで
 * 繰り返し踏んできたのと同じ種類の問題）。Dateのまま String() 比較すると曜日付きの文字列になり
 * 一致しなくなるため、比較前に必ずこの関数を通す。
 */
function normalizeDateForCompare_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, 'Asia/Tokyo', 'yyyy-MM-dd');
  }
  // 保存形式を"2026-10-14"（HTMLのdate入力そのまま）から"2026/10/14"
  // （シート内の他の日付欄と同じ区切り、2026-10-25変更）に変えたため、
  // どちらの区切りで来ても同じ形に揃えてから比較する。
  return String(value || '').trim().replace(/\//g, '-');
}

/** 加工日の保存形式。"2026-10-14"（HTMLのdate入力）を"2026/10/14"（シート内の他の日付欄と同じ区切り）にする。 */
function formatWorkDateForSheet_(isoDateStr) {
  return String(isoDateStr || '').trim().replace(/-/g, '/');
}

/**
 * 図番・加工日が一致する既存の工程内不良投稿を1件返す（2026-10-25追加）。
 * postProcessDefect_の上書き判定と同じキー（図番・加工日）で検索し、見つかれば⑥画面で
 * 「前回入力した内容」として編集画面に事前表示するために使う（送信すると上書きされるため、
 * 何が上書きされるのか事前に見えるようにする）。メイン行＋同じ投稿IDの明細行（大分類・
 * 詳細・個数）をまとめて返す。
 */
function getProcessDefectByZubanDate_(zuban, workDate) {
  if (!zuban || !workDate) return { found: false };
  // getProcessDefectsByZubanMap_と同じキャッシュを使う（2026-11-13、以前はこの関数独自に
  // 全件読み直していた。postProcessDefect_の上書き判定と同じキー＝図番＋加工日で検索する点は従来通り）。
  var map = getProcessDefectsByZubanMap_();
  var subs = map[String(zuban)] || [];
  var targetDate = normalizeDateForCompare_(workDate);
  var sub = subs.filter(function (s) { return s.workDate === targetDate; })[0];
  if (!sub) return { found: false };
  return {
    found: true,
    machineName: sub.machineName || '',
    machineNo: sub.machineNo || '',
    material: sub.material || '',
    goodQty: sub.goodQty || 0,
    dimensionCheckQty: sub.dimensionCheckQty || 0,
    note: sub.note || '',
    defectDetails: sub.details
  };
}

/**
 * 図番に紐づく工程内不良の投稿履歴を日付降順で返す（2026-11-08追加）。
 * ⑥工程内不良入力で「何日に何の項目で何個入力したか」を振り返れるようにするため。
 * 投稿ID単位でグループ化し、メイン行の図番・加工日を同じ投稿の明細行（継続行、図番・加工日は
 * 空欄）にも適用してから集計する（buildProcessDefectDashboardData_と同じグルーピング手法）。
 */
function readProcessDefects_(zuban) {
  if (!zuban) return [];
  var map = getProcessDefectsByZubanMap_();
  var result = (map[String(zuban)] || []).slice();
  result.sort(function (a, b) { return a.workDate < b.workDate ? 1 : (a.workDate > b.workDate ? -1 : 0); });
  return result;
}

/**
 * 「工程内不良ログ」全体を1回読み、投稿ID単位でグループ化してから図番ごとにまとめたマップを
 * 5分キャッシュする（2026-11-13の速度調査で追加。過去データ移行で1300行超になり、図番を見る
 * たびに毎回全件を読み直して集計し直すのが重かったため。processDefectDashboardのキャッシュと
 * 同じ考え方・同じ破棄タイミング）。
 */
function getProcessDefectsByZubanMap_() {
  var cacheKey = 'processDefectsByZuban';
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PROCESS_DEFECTS);
  var lastRow = sheet.getLastRow();
  var map = {};
  if (lastRow >= 2) {
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var idCol = header.indexOf('投稿ID');
    var zubanCol = header.indexOf('図番');
    var dateCol = header.indexOf('加工日');
    var categoryCol = header.indexOf('大分類');
    var detailCol = header.indexOf('詳細');
    var qtyCol = header.indexOf('個数');
    var machineNameCol = header.indexOf('機械名');
    var machineNoCol = header.indexOf('機番');
    var materialCol = header.indexOf('材種名');
    var goodQtyCol = header.indexOf('良品数');
    var dimensionQtyCol = header.indexOf('寸法出し数');
    var noteCol = header.indexOf('備考');
    var values = sheet.getRange(2, 1, lastRow - 1, header.length).getValues();
    // 投稿ID -> {zuban, workDate(yyyy-MM-dd), details:[{category,detail,qty}], 機械名/機番/材種名/良品数/寸法出し数/備考}
    // （機械名等はメイン行にしか入っていない。継続行＝明細の追加行は図番・日付・これらも全て空欄）
    var submissions = {};
    values.forEach(function (row) {
      var id = row[idCol];
      if (!id) return;
      if (!submissions[id]) submissions[id] = { zuban: '', workDate: '', details: [] };
      var sub = submissions[id];
      if (row[zubanCol]) sub.zuban = row[zubanCol];
      if (row[dateCol]) sub.workDate = normalizeDateForCompare_(row[dateCol]);
      if (row[machineNameCol]) sub.machineName = row[machineNameCol];
      if (row[machineNoCol]) sub.machineNo = row[machineNoCol];
      if (row[materialCol]) sub.material = row[materialCol];
      if (row[goodQtyCol] !== '') sub.goodQty = row[goodQtyCol];
      if (row[dimensionQtyCol] !== '') sub.dimensionCheckQty = row[dimensionQtyCol];
      if (row[noteCol]) sub.note = row[noteCol];
      var category = row[categoryCol], detail = row[detailCol], qty = row[qtyCol];
      if (category && detail && qty !== '') {
        sub.details.push({ category: category, detail: detail, qty: Number(qty) || 0 });
      }
    });
    Object.keys(submissions).forEach(function (id) {
      var sub = submissions[id];
      if (!sub.zuban) return;
      var key = String(sub.zuban);
      if (!map[key]) map[key] = [];
      map[key].push({
        workDate: sub.workDate, details: sub.details,
        machineName: sub.machineName || '', machineNo: sub.machineNo || '', material: sub.material || '',
        goodQty: sub.goodQty || 0, dimensionCheckQty: sub.dimensionCheckQty || 0, note: sub.note || ''
      });
    });
  }
  try { cache.put(cacheKey, JSON.stringify(map), 300); } catch (e) {} // サイズ超過等は無視して素通りさせる
  return map;
}

// ==== 工程内不良ログの過去データ移行（2026-11-08、旧・花里さん管理の月次スプレッドシートより） ====
// 対象：2025年11月分〜2026年9月分（本番運用開始前のため実施。ユーザー確認済み：「工程内不良ログ」に
// 現在入っているのは全てテスト投稿）。旧シートは月によってレイアウトが2種類ある：
// ①「品番別」等の名前を持つシートに、図番ごとの月間集計表（不良項目の内訳つき、列E:AP）と、
//   日付ごとの生ログ（加工日〜寸法出し、列AV:BF）が左右に別の表として同居しているもの（ほとんどの月）。
//   この2つの表は行が揃っていない（集計表は図番順、生ログは日付順）ため、「いつ・どの項目」という
//   対応は復元できない。ユーザー確認の上、月間集計表（内訳つき）だけを採用する方針とした
//   （2026-11-08、個別の日付ではなく月初日をダミー日付として1図番1行で取り込む）。
// ②「○年○月製造工程不良元データ」という名前で、1行に日付・内訳が両方入っているもの（2026年4月のみ、
//   この月だけ正式な「一覧」版が作られなかった模様）。こちらはこちらで図番ごとに月内を集計し直す。
var HISTORICAL_PROCESS_DEFECT_FILES_ = [
  { label: '2025-11', fileId: '1qI1QOu4Z78vnXYgmzxGmcT2FjKWQZWobaR2vNCJocNA' },
  { label: '2025-12', fileId: '1fuwH6uDNb6Maj7oGQu2WxN06VUwApLiFVrUKevTixD4' },
  { label: '2026-01', fileId: '1YER3AMl0PI0l9WqhBZMLwRxNXp_2l5QDWN5T_vV4S1w' },
  { label: '2026-02', fileId: '1dl2_o3gBsFbrlX4EAYaVpDVXe1YNCk0N_NZ5DzVhFsE' },
  { label: '2026-03', fileId: '1r4bekpxKx5LVor2gIul5Yz6hQYca09o_RO7UkLhKSao' },
  { label: '2026-04', fileId: '1E6xudY3u47Pq8UVdXnngizBxRChvHPH6CUUjJTwG87Y' }, // 「2026年4月製造工程不良元データ」（この月だけ正式版「一覧」ファイルが無い）
  { label: '2026-05', fileId: '1ELnOOZgyn_pglYJJPqqjqOKc0f-pVL9KS0rKAoR6Im0' },
  { label: '2026-06', fileId: '1X7UtvHa-N73vEkuHQRPJzBtUQ0utM9mH16wyDDrsYFQ' },
  { label: '2026-07', fileId: '1oDi0Tvp9gR494D31c6mYvhcc3V699InddkZ71Yf1z18' },
  { label: '2026-08', fileId: '1t5MfksNJOiHFf9_UtXmg62Xl8vxBdZ8qycEZWF-N7Uc' },
  { label: '2026-09', fileId: '1qoTXmA2t4INuBx1EUuAclPZkfKI7zmAfw7yhbu7B_5E' }
];

// 旧シートの不良項目38列（見出し文字列）→新・大分類/詳細（index.htmlのDEFECT_CATEGORY_MAPと対応）。
var OLD_DEFECT_HEADER_MAP_ = {
  'エンドミル（面取りカッター含む） 欠け・折れ': { category: '刃物欠け・折れ', detail: 'エンドミル(面取りカッター含む)' },
  '前挽き 欠け・折れ': { category: '刃物欠け・折れ', detail: '前挽き' },
  '後挽き 欠け・折れ': { category: '刃物欠け・折れ', detail: '後挽き' },
  'ドリル （センター含む）欠け・折れ': { category: '刃物欠け・折れ', detail: 'ドリル(センター含む)' },
  'タップ 欠け・折れ': { category: '刃物欠け・折れ', detail: 'タップ' },
  '中ぐり 欠け・折れ': { category: '刃物欠け・折れ', detail: '中ぐり' },
  '内径ネジ・内径ミゾ 欠け・折れ': { category: '刃物欠け・折れ', detail: '内径ネジ・内径ミゾ' },
  '突切 欠け・折れ': { category: '刃物欠け・折れ', detail: '突切' },
  'ねじ切り 欠け・折れ': { category: '刃物欠け・折れ', detail: 'ねじ切り' },
  'ミゾ 欠け・折れ': { category: '刃物欠け・折れ', detail: 'ミゾ' },
  'その他（シェーパー・スレッドミル・キーシードカッターなど）欠け・折れ': { category: '刃物欠け・折れ', detail: 'その他(シェーパー・スレッドミル・キーシードカッターなど)' },
  '外径大': { category: '寸法不良', detail: '外径大' },
  '外径小': { category: '寸法不良', detail: '外径小' },
  '内径大': { category: '寸法不良', detail: '内径大' },
  '内径小': { category: '寸法不良', detail: '内径小' },
  '長さ不良': { category: '寸法不良', detail: '長さ不良' },
  '2次加工部寸法不良': { category: '寸法不良', detail: '2次加工部寸法不良' },
  'ネジ不良': { category: '寸法不良', detail: 'ネジ不良' },
  '穴ズレ': { category: '寸法不良', detail: '穴ズレ' },
  '芯ズレ・振れ大': { category: '寸法不良', detail: '芯ズレ・振れ大' },
  'テーパ不良': { category: '寸法不良', detail: 'テーパ不良' },
  '面取りの不良': { category: '寸法不良', detail: '面取りの不良' },
  '挽目不良（面粗度）': { category: '寸法不良', detail: '挽目不良(面粗度)' },
  'その他の寸法不良': { category: '寸法不良', detail: 'その他の寸法不良' },
  '圧痕': { category: '外観不良', detail: '圧痕' },
  '打痕': { category: '外観不良', detail: '打痕' },
  '溶着': { category: '外観不良', detail: '溶着' },
  '段差': { category: '外観不良', detail: '段差' },
  '外径G/B傷': { category: '外観不良', detail: '外径G/B傷' },
  'バリ': { category: '外観不良', detail: 'バリ' },
  '曲がり': { category: '外観不良', detail: '曲がり' },
  '変形': { category: '外観不良', detail: '変形' },
  '修正不良': { category: '外観不良', detail: '修正不良' },
  'その他の外観不良': { category: '外観不良', detail: 'その他の外観不良' },
  '材料違い': { category: 'その他', detail: '材料違い' },
  '人為的なミス': { category: 'その他', detail: '人為的なミス' },
  '未加工': { category: 'その他', detail: '未加工' },
  '該当項目以外の不良': { category: 'その他', detail: '該当項目以外の不良' }
};

/**
 * 旧シート1ファイル分から、図番ごとの月間集計（良品数・不良数・不良項目内訳）を抽出する。
 * ①「品番別」等のシート（月間集計表＋日付別生ログが同居）と②「元データ」シート（日付別生ログのみ、
 * 内訳も同じ行にある）の両方に対応する。見分け方は「良品数合計」という列があるかどうか
 * （①にはある、②には無い＝自分で図番ごとに集計し直す必要がある）。
 */
function parseHistoricalProcessDefectFile_(fileId) {
  var ss = SpreadsheetApp.openById(fileId);
  var sheets = ss.getSheets();
  for (var s = 0; s < sheets.length; s++) {
    var values = sheets[s].getDataRange().getValues();
    var headerRowIndex = -1, header = null;
    for (var r = 0; r < Math.min(values.length, 20); r++) {
      // 「品番」列があり、かつ「加工日」（日付別生ログ）か「良品数合計」（月間集計表）のどちらかも
      // あればヘッダー行とみなす。2026年1〜3月分は月間集計表だけで日付別生ログが無く、「加工日」列
      // 自体が存在しないため「加工日」だけでは判定できない（2026-11-08発覚）が、「品番」を必須に
      // しないと「月別総計」シート（こちらにも「良品数合計」列がある。ただし「品番」列は無い、
      // 月ごとの集計のため）を誤って拾ってしまう（2026-11-08再発覚・修正）。
      if (values[r].indexOf('品番') !== -1 && (values[r].indexOf('加工日') !== -1 || values[r].indexOf('良品数合計') !== -1)) {
        headerRowIndex = r; header = values[r]; break;
      }
    }
    if (!header) continue;
    var dateCol = header.indexOf('加工日'); // 無ければ-1（月間集計表のみの月。①の集計表側「品番」列には影響しない）

    var defectCols = [];
    header.forEach(function (h, idx) {
      var key = String(h || '').trim();
      if (!key) return;
      if (OLD_DEFECT_HEADER_MAP_[key]) {
        defectCols.push({ col: idx, category: OLD_DEFECT_HEADER_MAP_[key].category, detail: OLD_DEFECT_HEADER_MAP_[key].detail });
      }
    });

    var byZuban = {}; // zuban -> {zuban, goodQty, defectQty, details:{key:qty}}
    var ensure = function (zuban) {
      if (!byZuban[zuban]) byZuban[zuban] = { zuban: zuban, goodQty: 0, defectQty: 0, details: {} };
      return byZuban[zuban];
    };
    var addDetails = function (entry, row) {
      defectCols.forEach(function (dc) {
        var qty = Number(row[dc.col]);
        if (qty > 0) {
          var key = dc.category + '|||' + dc.detail;
          if (!entry.details[key]) entry.details[key] = { category: dc.category, detail: dc.detail, qty: 0 };
          entry.details[key].qty += qty;
        }
      });
    };

    var goodTotalCol = header.indexOf('良品数合計');
    Logger.log('  （シート「' + sheets[s].getName() + '」、不良項目列' + defectCols.length + '個を検出、' + (goodTotalCol !== -1 ? '①月間集計表形式' : '②生ログのみ形式') + '）');
    if (goodTotalCol !== -1) {
      // ①月間集計表（品番別）：A列=品番、B=良品数合計、C=不良数合計、E:AP=不良項目内訳。
      // 「加工日」より前の列にある（集計表側の「品番」は「加工日」より前、生ログ側の「品番」は後ろ）。
      var pivotZubanCol = header.indexOf('品番');
      var pivotGoodCol = goodTotalCol;
      var pivotDefectCol = header.indexOf('不良数合計');
      for (var i = headerRowIndex + 1; i < values.length; i++) {
        var row = values[i];
        var zuban = String(row[pivotZubanCol] || '').trim();
        // シート末尾の合計行（「総計」「月別総計貼り付け用（値の貼り付け）」等）を図番として
        // 取り込んでしまうと、月合計を二重に加算してしまう（2026-11-08、実際にこの不具合で
        // 2025-11分の内訳合計が本来の約2倍になっていたことが判明・修正）。
        if (!zuban || zuban === '総計' || zuban.indexOf('貼り付け') !== -1) continue;
        var entry = ensure(zuban);
        entry.goodQty += Number(row[pivotGoodCol]) || 0;
        entry.defectQty += Number(row[pivotDefectCol]) || 0;
        addDetails(entry, row);
      }
    } else {
      // ②生ログのみ（元データ）：1行1投稿、自分で図番ごとに合算する。
      var rawZubanCol = header.indexOf('品番', dateCol);
      var rawGoodCol = header.indexOf('良品数', dateCol);
      var rawDefectCol = header.indexOf('不良数計', dateCol);
      for (var j = headerRowIndex + 1; j < values.length; j++) {
        var row2 = values[j];
        var zuban2 = String(row2[rawZubanCol] || '').trim();
        if (!zuban2) continue;
        var entry2 = ensure(zuban2);
        entry2.goodQty += Number(row2[rawGoodCol]) || 0;
        entry2.defectQty += Number(row2[rawDefectCol]) || 0;
        addDetails(entry2, row2);
      }
    }

    return Object.keys(byZuban).map(function (z) {
      var e = byZuban[z];
      return {
        zuban: e.zuban,
        goodQty: e.goodQty,
        defectQty: e.defectQty,
        details: Object.keys(e.details).map(function (k) { return e.details[k]; })
      };
    });
  }
  return [];
}

/**
 * 過去データ移行のプレビュー（書き込みは一切行わない）。対象11ファイルを読み、月ごとの
 * 件数・不良個数を実行ログに出す。内容を確認してから importProcessDefectHistory() を実行すること。
 */
function previewProcessDefectHistoryImport() {
  HISTORICAL_PROCESS_DEFECT_FILES_.forEach(function (f) {
    var rows = parseHistoricalProcessDefectFile_(f.fileId);
    var totalDefect = 0;
    rows.forEach(function (r) { r.details.forEach(function (d) { totalDefect += d.qty; }); });
    Logger.log(f.label + '：図番' + rows.length + '件、不良内訳合計' + totalDefect + '個');
  });
}

/**
 * 過去データ移行の本実行。対象11ファイルを読み、「工程内不良ログ」へ1図番1行（月初日をダミーの
 * 加工日として）で書き込む。図番＋加工日をキーに既存投稿を上書きするため、再実行しても安全
 * （postProcessDefect_と同じ上書き方式）。実行前にclearProcessDefectTestData()でテスト投稿を
 * 消しておくこと（ユーザー確認済み：現在の投稿は全てテスト）。
 */
function importProcessDefectHistory() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PROCESS_DEFECTS);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var idCol = header.indexOf('投稿ID');
  var zubanCol = header.indexOf('図番');
  var dateCol = header.indexOf('加工日');

  // 図番→品名の高速ルックアップ。「図番インデックス」シートを1回だけ読み込んでメモリ上の
  // 対応表を作る方式にした（2026-11-08修正）。当初は`lookupZubanMaster_`を図番ごとに呼んでいたが、
  // インデックスに無い図番（過去データは未登録のものが多い）はI-PRO全データの全タブスキャンという
  // 重い処理にフォールバックする仕組みのため、合計でGASの実行時間上限（6分）に達して止まってしまった
  // （実機で確認）。インデックスに無い図番は品名空欄のまま取り込む方針のため、この遅いフォールバックは
  // そもそも不要と判断し、インデックスの直接参照だけで済ませるようにした。
  var hinmeiByZubanKey_ = {};
  (function () {
    var idxSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
    if (!idxSheet || idxSheet.getLastRow() < 2) return;
    var idxValues = idxSheet.getDataRange().getValues();
    var idxHeader = idxValues[0];
    var idxZubanCol = idxHeader.indexOf('図番');
    var idxHinmeiCol = idxHeader.indexOf('品名');
    for (var ii = 1; ii < idxValues.length; ii++) {
      if (idxValues[ii][idxHinmeiCol]) hinmeiByZubanKey_[numericZubanKey_(idxValues[ii][idxZubanCol])] = idxValues[ii][idxHinmeiCol];
    }
  })();
  var getHinmei = function (zuban) {
    return hinmeiByZubanKey_[numericZubanKey_(zuban)] || '';
  };

  // 先に11ファイル分をすべて解析してからまとめて書き込む（1件ずつsheet操作すると遅く、
  // GASの実行時間制限に近づくため。appendRowの繰り返しではなく最後に1回のsetValuesで書く）。
  var allSubmissions = [];
  HISTORICAL_PROCESS_DEFECT_FILES_.forEach(function (f) {
    var placeholderDate = f.label + '-01'; // "yyyy-MM-01"。月単位集計のため代表日として月初日を使う
    var rows = parseHistoricalProcessDefectFile_(f.fileId);
    rows.forEach(function (sub) {
      allSubmissions.push({
        zuban: sub.zuban, placeholderDate: placeholderDate, workDateForSheet: placeholderDate.replace(/-/g, '/'),
        goodQty: sub.goodQty, defectQty: sub.defectQty, details: sub.details
      });
    });
    Logger.log(f.label + '：図番' + rows.length + '件を解析');
  });

  // 同じ図番・同じ加工日（今回は月初ダミー日）の既存投稿があれば、書き込み前にまとめて削除する
  // （postProcessDefect_と同じ上書き方式。再実行しても安全なようにするため）。
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var keySet = {};
    allSubmissions.forEach(function (sub) { keySet[sub.zuban + '|||' + sub.placeholderDate] = true; });
    var existingValues = sheet.getRange(2, 1, lastRow - 1, header.length).getValues();
    var idsToDelete = {};
    existingValues.forEach(function (row) {
      var z = row[zubanCol], d = row[dateCol];
      if (z && d && keySet[String(z) + '|||' + normalizeDateForCompare_(d)]) idsToDelete[row[idCol]] = true;
    });
    var rowsToDelete = [];
    existingValues.forEach(function (row, i) {
      if (idsToDelete[row[idCol]]) rowsToDelete.push(i + 2);
    });
    rowsToDelete.sort(function (a, b) { return b - a; });
    rowsToDelete.forEach(function (r) { sheet.deleteRow(r); });
  }

  // まとめて書き込む用の配列を組む
  var outRows = [];
  allSubmissions.forEach(function (sub) {
    var id = Utilities.getUuid();
    var details = sub.details;
    var first = details[0] || {};
    var note = '過去データ・月次集計（旧・製造工程不良一覧表より移行、日付は便宜上の月初日）';
    var hinmei = getHinmei(sub.zuban);
    outRows.push([
      id, new Date(), sub.zuban, '', hinmei, '', '', '', '',
      sub.workDateForSheet, sub.goodQty, sub.defectQty, 0,
      first.category || '', first.detail || '', (first.qty === undefined ? '' : first.qty),
      note, '', '過去データ移行'
    ]);
    for (var k = 1; k < details.length; k++) {
      var d = details[k];
      outRows.push([id, '', '', '', '', '', '', '', '', '', '', '', '', d.category, d.detail, d.qty, '', '', '']);
    }
    invalidateZubanCache_(sub.zuban);
  });

  if (outRows.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    if (dateCol !== -1) sheet.getRange(startRow, dateCol + 1, outRows.length, 1).setNumberFormat('@');
    sheet.getRange(startRow, 1, outRows.length, header.length).setValues(outRows);
  }

  invalidateProcessDefectCaches_();
  Logger.log('合計' + allSubmissions.length + '件の図番集計（' + outRows.length + '行）を書き込みました');
}

/**
 * 工程内不良まわりの5分キャッシュ（不良ダッシュボード・⑥画面の過去の入力履歴）をまとめて破棄する。
 * 投稿・過去データ移行の直後に呼ぶこと（2026-11-13、2つとも5分キャッシュを追加したため統合）。
 */
function invalidateProcessDefectCaches_() {
  var cache = CacheService.getScriptCache();
  try { cache.remove('processDefectDashboard'); } catch (e) {}
  try { cache.remove('processDefectsByZuban'); } catch (e) {}
}

/**
 * 「工程内不良ログ」の中身を全削除する（2026-11-08、過去データ移行前の一回限りの実行用）。
 * 本番運用開始前で、現在入っている投稿は全てテストであることをユーザーに確認済み。
 */
function clearProcessDefectTestData() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PROCESS_DEFECTS);
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).clearContent();
  invalidateProcessDefectCaches_();
  Logger.log((lastRow >= 2 ? lastRow - 1 : 0) + '行削除しました');
}

/**
 * ⑥工程内不良入力のダッシュボード（Webページ版、2026-10-25追加、Phase 2）用の集計データを返す。
 * ログイン不要（品質不具合管理システムのdashboard.htmlと同じ、読み取り専用のため）。
 * 「工程内不良ログ」（投稿IDでグループ化し、メイン行の共通項目を同じ投稿の明細行にも適用してから
 * 集計。継続行は図番・加工日等が空欄のため、そのままでは集計できない）と「加工数スナップショット」
 * （完了数量、不良率の分母。進捗状況照会を定期取得して蓄積している、Phase 2の仕組み）の両方を参照する。
 * 「不良発生時だけ入力」の運用のため、全体の加工数（不良率の分母）は工程内不良ログ単体からは
 * 出せない、という2026-09-22の設計方針メモに基づく。
 */
function buildProcessDefectDashboardData_() {
  // 過去データ移行で工程内不良ログが1300行超になり、ページを開くたびに毎回全件集計し直すのが
  // 重くなっていた（2026-11-13の速度調査で判明、このダッシュボードには元々キャッシュが無かった）。
  // 読み取り専用の集計ページのため、5分キャッシュ（他の集計系と同じ長さ）で十分と判断。
  var dashCacheKey = 'processDefectDashboard';
  var dashCache = CacheService.getScriptCache();
  var dashCached = dashCache.get(dashCacheKey);
  if (dashCached) return JSON.parse(dashCached);

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PROCESS_DEFECTS);
  var lastRow = sheet.getLastRow();
  var submissions = {}; // 投稿ID -> {zuban, hinmei, workDate(yyyy-MM-dd), details:[{category,detail,qty}]}
  if (lastRow >= 2) {
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var idCol = header.indexOf('投稿ID');
    var zubanCol = header.indexOf('図番');
    var hinmeiCol = header.indexOf('品名');
    var dateCol = header.indexOf('加工日');
    var categoryCol = header.indexOf('大分類');
    var detailCol = header.indexOf('詳細');
    var qtyCol = header.indexOf('個数');
    var goodQtyCol = header.indexOf('良品数');
    var defectQtyTotalCol = header.indexOf('不良数計');
    var values = sheet.getRange(2, 1, lastRow - 1, header.length).getValues();
    values.forEach(function (row) {
      var id = row[idCol];
      if (!id) return;
      if (!submissions[id]) submissions[id] = { zuban: '', hinmei: '', workDate: '', goodQty: 0, defectQtyTotal: 0, details: [] };
      var sub = submissions[id];
      if (row[zubanCol]) sub.zuban = row[zubanCol];
      if (row[hinmeiCol]) sub.hinmei = row[hinmeiCol];
      if (row[dateCol]) sub.workDate = normalizeDateForCompare_(row[dateCol]); // "yyyy-MM-dd"に統一
      // メイン行にしか入っていない（継続行は空欄）。過去データ移行分の不良率代用分母に使う（下記参照）。
      if (row[goodQtyCol] !== '') sub.goodQty = Number(row[goodQtyCol]) || 0;
      if (row[defectQtyTotalCol] !== '') sub.defectQtyTotal = Number(row[defectQtyTotalCol]) || 0;
      var category = row[categoryCol], detail = row[detailCol], qty = row[qtyCol];
      if (category && detail && qty !== '') {
        sub.details.push({ category: category, detail: detail, qty: Number(qty) || 0 });
      }
    });
  }

  // 加工数スナップショット（完了数量、不良率の分母）
  var qtySheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PROCESS_QTY_SNAPSHOT);
  var qtyByZuban = {};
  var qtyByMonth = {};
  var qLastRow = qtySheet ? qtySheet.getLastRow() : 0;
  if (qLastRow >= 2) {
    var qHeader = qtySheet.getRange(1, 1, 1, qtySheet.getLastColumn()).getValues()[0];
    var qZubanCol = qHeader.indexOf('図番');
    var qQtyCol = qHeader.indexOf('完了数量');
    var qDateCol = qHeader.indexOf('完了日時');
    var qValues = qtySheet.getRange(2, 1, qLastRow - 1, qHeader.length).getValues();
    qValues.forEach(function (row) {
      var z = row[qZubanCol];
      var qty = Number(row[qQtyCol]) || 0;
      if (z) qtyByZuban[z] = (qtyByZuban[z] || 0) + qty;
      var d = row[qDateCol];
      if (d instanceof Date) {
        var ym = Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy-MM');
        qtyByMonth[ym] = (qtyByMonth[ym] || 0) + qty;
      }
    });
  }

  var byZuban = {};     // zuban -> {zuban, hinmei, defectQty, incidentCount}
  var byCategory = {};  // category -> qty
  var byDetail = {};    // "category|||detail" -> {category, detail, qty}
  var byMonth = {};     // yyyy-MM -> {defectQty, incidentCount}
  var totalDefectQty = 0, totalIncidentCount = 0;

  // 加工数スナップショットが無い月・図番（2026-09-26より前＝過去データ移行分はすべて該当）向けの
  // 代用分母（2026-11-08追加）。工程内不良ログ自体の「良品数＋不良数計」（投稿時にメイン行へ
  // 書き込まれる値）を合計し、スナップショットが無い場合だけこちらで不良率を計算する。
  // 月次集計で移行した過去データは「その月の申告ベース合計」、新しい月はI-PRO由来の真の完了数量と、
  // 分母の性質が異なる点に注意（CLAUDE.md参照）。
  var rawCompletedByZuban = {};
  var rawCompletedByMonth = {};
  Object.keys(submissions).forEach(function (id) {
    var sub = submissions[id];
    if (!sub.zuban) return;
    var completed = (sub.goodQty || 0) + (sub.defectQtyTotal || 0);
    if (completed > 0) {
      rawCompletedByZuban[sub.zuban] = (rawCompletedByZuban[sub.zuban] || 0) + completed;
      if (sub.workDate) {
        var ymRaw = sub.workDate.slice(0, 7);
        rawCompletedByMonth[ymRaw] = (rawCompletedByMonth[ymRaw] || 0) + completed;
      }
    }
  });

  Object.keys(submissions).forEach(function (id) {
    var sub = submissions[id];
    if (!sub.zuban) return;
    sub.details.forEach(function (d) {
      totalDefectQty += d.qty;
      totalIncidentCount++;

      if (!byZuban[sub.zuban]) byZuban[sub.zuban] = { zuban: sub.zuban, hinmei: sub.hinmei, defectQty: 0, incidentCount: 0, categories: {} };
      byZuban[sub.zuban].defectQty += d.qty;
      byZuban[sub.zuban].incidentCount++;
      byZuban[sub.zuban].categories[d.category] = (byZuban[sub.zuban].categories[d.category] || 0) + d.qty;

      byCategory[d.category] = (byCategory[d.category] || 0) + d.qty;

      var dKey = d.category + '|||' + d.detail;
      if (!byDetail[dKey]) byDetail[dKey] = { category: d.category, detail: d.detail, qty: 0 };
      byDetail[dKey].qty += d.qty;

      if (sub.workDate) {
        var ym = sub.workDate.slice(0, 7); // "yyyy-MM-dd" -> "yyyy-MM"
        if (!byMonth[ym]) byMonth[ym] = { defectQty: 0, incidentCount: 0, details: {}, zubanSet: {} };
        byMonth[ym].defectQty += d.qty;
        byMonth[ym].incidentCount++;
        byMonth[ym].details[dKey] = (byMonth[ym].details[dKey] || 0) + d.qty;
        byMonth[ym].zubanSet[sub.zuban] = true; // KPIタイルの「当月の対象品番数」用（2026-11-09追加）
      }
    });
  });

  var monthKeys = {};
  Object.keys(byMonth).forEach(function (k) { monthKeys[k] = true; });
  Object.keys(qtyByMonth).forEach(function (k) { monthKeys[k] = true; });
  var monthly = Object.keys(monthKeys).sort().map(function (ym) {
    var defect = byMonth[ym] || { defectQty: 0, incidentCount: 0, details: {}, zubanSet: {} };
    var iproQty = qtyByMonth[ym] || 0;
    var rawQty = rawCompletedByMonth[ym] || 0;
    // I-PRO同期データ（進捗状況照会）は直近数ヶ月分しか保持しないため、加工数スナップショットの
    // 初回取得時（2026-09-26）に古い月の完了実績がたまたま一部だけ残っていることがある
    // （例：2026年5〜6月分が数百件だけ拾われ、過去データ移行分の申告ベース合計より小さくなり、
    // 不良率が100%を超える異常値になる不具合が実機で発生・2026-11-08判明）。
    // 常に大きい方（＝より完全な集計）を採用することで、どちらが不完全でも極端な値にならないようにする。
    var completedQty = Math.max(iproQty, rawQty);
    var completedQtySource = (rawQty > iproQty) ? 'raw' : 'ipro'; // 過去データ移行分の代用分母（良品数＋不良数計の申告ベース）
    return {
      month: ym,
      defectQty: defect.defectQty,
      incidentCount: defect.incidentCount,
      zubanCount: Object.keys(defect.zubanSet || {}).length, // KPIタイル「前月の対象品番数」用
      completedQty: completedQty,
      completedQtySource: completedQtySource,
      rate: completedQty > 0 ? defect.defectQty / completedQty : null,
      details: defect.details
    };
  });

  var zubanRate = Object.keys(byZuban).map(function (z) {
    var row = byZuban[z];
    var iproQtyZ = qtyByZuban[z] || 0;
    var rawQtyZ = rawCompletedByZuban[z] || 0;
    // monthlyと同じ理由（I-PROの保持期間切れ際に古い完了実績が一部だけ残ることがある）で、
    // 常に大きい方を採用する（2026-11-08修正）。
    var completedQty = Math.max(iproQtyZ, rawQtyZ);
    var completedQtySource = (rawQtyZ > iproQtyZ) ? 'raw' : 'ipro';
    return {
      zuban: row.zuban,
      hinmei: row.hinmei,
      defectQty: row.defectQty,
      incidentCount: row.incidentCount,
      completedQty: completedQty,
      completedQtySource: completedQtySource,
      rate: completedQty > 0 ? row.defectQty / completedQty : null,
      categories: row.categories
    };
  }).sort(function (a, b) { return b.defectQty - a.defectQty; });

  var dashResult = {
    generatedAt: new Date(),
    kpi: {
      totalDefectQty: totalDefectQty,
      totalIncidentCount: totalIncidentCount,
      zubanCount: Object.keys(byZuban).length
    },
    byZuban: zubanRate.slice(),
    byCategory: Object.keys(byCategory).map(function (c) { return { category: c, qty: byCategory[c] }; })
      .sort(function (a, b) { return b.qty - a.qty; }),
    byDetail: Object.keys(byDetail).map(function (k) { return byDetail[k]; })
      .sort(function (a, b) { return b.qty - a.qty; }),
    detailColumns: Object.keys(byDetail).map(function (k) { return { key: k, category: byDetail[k].category, detail: byDetail[k].detail, qty: byDetail[k].qty }; })
      .sort(function (a, b) { return b.qty - a.qty; }),
    monthly: monthly,
    zubanRate: zubanRate
  };
  try { dashCache.put(dashCacheKey, JSON.stringify(dashResult), 300); } catch (e) {} // サイズ超過等は無視して素通りさせる
  return dashResult;
}

function postProcessDefect_(payload) {
  return withVerifiedIdentity_(payload, function (identity) {
    if (!payload.zuban) return { error: 'zuban is required' };
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PROCESS_DEFECTS);

    // 同じ図番・同じ加工日の既存投稿があれば、新規追加ではなく上書きする（2026-10-25、ユーザー要望）。
    // メイン行だけが図番・加工日を持つため（明細の追加行は空欄）、このキーでの検索はメイン行にしか
    // 一致しない。一致したら、その投稿ID（メイン行＋明細の追加行すべて）をまとめて削除してから
    // 新しい内容で書き直す。
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var idCol = header.indexOf('投稿ID');
    var zubanCol = header.indexOf('図番');
    var dateCol = header.indexOf('加工日');
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2 && idCol !== -1 && zubanCol !== -1 && dateCol !== -1) {
      var values = sheet.getRange(2, 1, lastRow - 1, header.length).getValues();
      var existingId = null;
      var targetDate = normalizeDateForCompare_(payload.workDate || '');
      for (var i = 0; i < values.length; i++) {
        if (String(values[i][zubanCol]) === String(payload.zuban) && normalizeDateForCompare_(values[i][dateCol]) === targetDate) {
          existingId = values[i][idCol];
          break;
        }
      }
      if (existingId) {
        var rowsToDelete = [];
        for (var j = 0; j < values.length; j++) {
          if (String(values[j][idCol]) === String(existingId)) rowsToDelete.push(j + 2);
        }
        rowsToDelete.sort(function (a, b) { return b - a; }); // 大きい行番号から削除（インデックスずれ防止）
        rowsToDelete.forEach(function (r) { sheet.deleteRow(r); });
      }
    }

    var id = Utilities.getUuid();
    var details = payload.defectDetails || [];
    var first = details[0] || {};
    // 加工日セルがGoogle Sheets側で日付型に自動変換されると、上書き判定・前回内容の事前表示の
    // どちらも文字列比較が一致しなくなる（normalizeDateForCompare_で読み取り側は対応済みだが、
    // そもそも変換させない方が確実なため書き込み列をテキスト形式に固定する。T番号等と同じ対策）。
    if (dateCol !== -1) sheet.getRange(sheet.getLastRow() + 1, dateCol + 1).setNumberFormat('@');
    sheet.appendRow([
      id, new Date(), payload.zuban, payload.seiban || '', payload.hinmei || '', payload.tokuisakiName || payload.tokuisaki || '',
      payload.machineName || '', payload.machineNo || '', payload.material || '',
      formatWorkDateForSheet_(payload.workDate), payload.goodQty || 0, payload.defectQtyTotal || 0,
      payload.dimensionCheckQty || 0,
      first.category || '', first.detail || '', (first.qty === undefined ? '' : first.qty),
      payload.note || '', identity.email, identity.name, identity.realEmail
    ]);
    for (var i = 1; i < details.length; i++) {
      var d = details[i];
      sheet.appendRow([id, '', '', '', '', '', '', '', '', '', '', '', '', d.category, d.detail, d.qty, '', '', '', '']);
    }
    invalidateZubanCache_(payload.zuban); // 保存直後に⑥の「過去の入力履歴」へ反映させるため（2026-11-08）
    invalidateProcessDefectCaches_(); // 不良ダッシュボード・過去の入力履歴の5分キャッシュにも即反映させるため（2026-11-13）
    return { id: id };
  });
}

/**
 * 既存の工程内不良ログの「加工日」列を、日付型に自動変換されてしまった行も含めて
 * yyyy-MM-dd形式のテキストに揃える（既存シート用、初回のみ手動実行。2026-10-25追加）。
 * 上書き保存・前回内容の事前表示がどちらも「加工日が一致しない」として機能していなかった
 * 不具合（normalizeDateForCompare_参照）の修正に伴う、過去データの整合。
 */
function fixProcessDefectDateColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PROCESS_DEFECTS);
  if (!sheet) { Logger.log('「' + SHEET_PROCESS_DEFECTS + '」シートが見つかりません'); return; }
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) { Logger.log('データがありません'); return; }
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var dateCol = header.indexOf('加工日');
  if (dateCol === -1) { Logger.log('「加工日」列が見つかりません'); return; }
  var range = sheet.getRange(2, dateCol + 1, lastRow - 1, 1);
  var values = range.getValues();
  var fixed = 0;
  var newValues = values.map(function (row) {
    var v = row[0];
    if (v instanceof Date) {
      fixed++;
      return [Utilities.formatDate(v, 'Asia/Tokyo', 'yyyy/MM/dd')];
    }
    if (v && String(v).indexOf('-') !== -1) {
      // "2026-10-14"形式（旧保存形式）を他の日付欄と同じ"2026/10/14"に揃える（2026-10-25）
      fixed++;
      return [String(v).replace(/-/g, '/')];
    }
    return [v];
  });
  range.setNumberFormat('@');
  range.setValues(newValues);
  Logger.log('加工日列を"yyyy/MM/dd"のテキスト形式に修正しました（修正した行: ' + fixed + '件）');
}

/**
 * SHEET_PROCESS_DEFECTSに「製造番号」列を追加する（既存シート用、初回のみ手動実行。2026-09-26追加）。
 * 図番の直後に挿入する（品質不具合管理システムの「不良〇月」で得意先名の左に置いたのと同じ考え方、
 * 識別子系の列をまとめる）。
 */
function addProcessDefectMfgNoColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PROCESS_DEFECTS);
  if (!sheet) { Logger.log('「' + SHEET_PROCESS_DEFECTS + '」シートが見つかりません'); return; }
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('製造番号') !== -1) { Logger.log('「製造番号」は追加済みです'); return; }
  var zubanCol = header.indexOf('図番');
  var insertAt = zubanCol !== -1 ? zubanCol + 2 : sheet.getLastColumn() + 1; // 図番の直後
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('製造番号');
  Logger.log('「製造番号」列を追加しました');
}

/**
 * 「進捗状況照会」（I-PRO同期データ）の完了数量を定期的にスナップショットし、自社側の
 * 「加工数スナップショット」シートに蓄積する（Phase 2、2026-09-26追加）。
 * 進捗状況照会は直近数ヶ月分しか保持しないため、そのままでは過去の月に遡って
 * 不良率（工程内不良ログの不良数計÷ここの完了数量）を計算できない。定期的に（毎日想定）
 * 実行し続けることで、I-PROのローリングウィンドウの外に出ても自社側に履歴が残る。
 * 同じ製造番号は工程が進むにつれ完了数量が更新されることがあるため、既存の製造番号は
 * 最新値に上書き、新しい製造番号は追加するupsert方式（図番インデックスのupsertZubanIndex_と
 * 同じ考え方）。完了数量は「値が入っている工程順の中で一番小さい行」を採用する
 * （2026-09-26、ユーザー指示により一番大きい行から変更）。
 * setupDailyProcessQtySnapshotTriggerで毎日自動実行される想定。手動実行して結果を
 * ログで確認することもできる（末尾に_を付けていないのは、GASエディタの「実行」プルダウンで
 * 手動実行できるようにするため）。
 */
/**
 * 【診断用・手動実行・2026-09-27】「進捗状況照会」の完了数量に、実際の完了日時に相当する列が
 * あるかを確認する（書き込みなし）。加工数スナップショットは今のところ「自社が取得した日」しか
 * 記録しておらず、実際の作業終了時刻と無関係なため月別集計に使えないという指摘を受けて追加。
 * 製造番号・完了数量の両方を持つタブについて、ヘッダー全列と先頭3件のデータ行をログ出力する。
 */
function diagnoseProgressSheetColumns() {
  var srcSs = SpreadsheetApp.openById(IPRO_PROGRESS_SPREADSHEET_ID);
  srcSs.getSheets().forEach(function (s) {
    var lastRow = s.getLastRow(), lastCol = s.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return;
    var header = s.getRange(1, 1, 1, lastCol).getValues()[0];
    if (header.indexOf('製造番号') === -1 || header.indexOf('完了数量') === -1) return;
    Logger.log('=== タブ「' + s.getName() + '」ヘッダー（全' + lastCol + '列） ===');
    header.forEach(function (h, i) { Logger.log((i + 1) + ': ' + h); });
    var sampleCount = Math.min(3, lastRow - 1);
    var sample = s.getRange(2, 1, sampleCount, lastCol).getValues();
    sample.forEach(function (row, i) {
      Logger.log('--- サンプル行' + (i + 2) + ' ---');
      header.forEach(function (h, c) { if (row[c] !== '') Logger.log('  ' + h + ': ' + row[c]); });
    });
  });
}

function snapshotProductionQty() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ensureSheet_(ss, SHEET_PROCESS_QTY_SNAPSHOT, [
    '製造番号', '図番', '得意先', '完了数量', '完了日時', '初回取得日', '最終更新日'
  ]);

  var srcSs = SpreadsheetApp.openById(IPRO_PROGRESS_SPREADSHEET_ID);
  var srcSheets = srcSs.getSheets();
  var latestByMfgNo = {}; // 製造番号 -> {order, qty, drawing, customer, completedAt}
  srcSheets.forEach(function (s) {
    var lastRow = s.getLastRow(), lastCol = s.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return;
    var header = s.getRange(1, 1, 1, lastCol).getValues()[0];
    var mfgCol = header.indexOf('製造番号');
    var qtyCol = header.indexOf('完了数量');
    if (mfgCol === -1 || qtyCol === -1) return; // 対象列を持たないタブはスキップ
    var orderCol = header.indexOf('工程順');
    var drawingCol = header.indexOf('品番(図番)');
    if (drawingCol === -1) drawingCol = header.indexOf('品番(図番）');
    var customerCol = header.indexOf('得意先名');
    // 「作業終了時刻」＝その工程の実際の完了日時（月別集計に使う。「予定作業終了時刻」とは別物で、
    // 完了フラグが「完了」になった行にだけ値が入る想定。2026-09-27追加、diagnoseProgressSheetColumns
    // で実際のヘッダーを確認した上で列名を確定した）。
    var completedAtCol = header.indexOf('作業終了時刻');
    var values = s.getRange(1, 1, lastRow, lastCol).getValues();
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      var mfgNo = String(row[mfgCol] || '').trim();
      if (!mfgNo) continue;
      var qty = row[qtyCol];
      if (qty === '' || qty === null) continue;
      var order = orderCol !== -1 ? Number(row[orderCol]) : 0;
      var existing = latestByMfgNo[mfgNo];
      if (!existing || order < existing.order) {
        latestByMfgNo[mfgNo] = {
          order: order,
          qty: Number(qty) || 0,
          drawing: drawingCol !== -1 ? stripZubanPrefix_(row[drawingCol]) : '',
          customer: customerCol !== -1 ? row[customerCol] : '',
          completedAt: completedAtCol !== -1 ? row[completedAtCol] : ''
        };
      }
    }
  });

  var lastRow = sheet.getLastRow();
  var rowByMfgNo = {};
  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, 1).getValues().forEach(function (r, i) {
      if (r[0]) rowByMfgNo[String(r[0])] = i + 2;
    });
  }

  var now = new Date();
  var added = 0, updated = 0;
  Object.keys(latestByMfgNo).forEach(function (mfgNo) {
    var data = latestByMfgNo[mfgNo];
    var rowNum = rowByMfgNo[mfgNo];
    if (rowNum) {
      var currentValues = sheet.getRange(rowNum, 4, 1, 2).getValues()[0]; // [完了数量, 完了日時]
      var qtyChanged = Number(currentValues[0]) !== data.qty;
      // 完了日時列は後から追加したため、既存行は数量が変わっていなくても空欄のままのことがある。
      // その場合も埋められるようにする（2026-09-27）。
      var completedAtMissing = !currentValues[1] && !!data.completedAt;
      if (qtyChanged || completedAtMissing) {
        sheet.getRange(rowNum, 4, 1, 2).setValues([[data.qty, data.completedAt || '']]);
        sheet.getRange(rowNum, 7).setValue(now);
        updated++;
      }
    } else {
      sheet.appendRow([mfgNo, data.drawing, data.customer, data.qty, data.completedAt || '', now, now]);
      added++;
    }
  });
  Logger.log('加工数スナップショット: 新規' + added + '件、更新' + updated + '件（進捗状況照会に完了数量ありの製造番号' + Object.keys(latestByMfgNo).length + '件中）');
}

/**
 * SHEET_PROCESS_QTY_SNAPSHOTに「完了日時」列を追加する（既存シート用、初回のみ手動実行。2026-09-27追加）。
 * 「進捗状況照会」の「作業終了時刻」（実際の完了日時）を記録し、月別集計に使えるようにする
 * （それまでは自社が取得した日しか記録しておらず、いつ実際に完了したかと無関係だった）。
 */
function addProcessQtySnapshotCompletedAtColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PROCESS_QTY_SNAPSHOT);
  if (!sheet) { Logger.log('「' + SHEET_PROCESS_QTY_SNAPSHOT + '」シートが見つかりません'); return; }
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('完了日時') !== -1) { Logger.log('「完了日時」は追加済みです'); return; }
  var qtyCol = header.indexOf('完了数量');
  var insertAt = qtyCol !== -1 ? qtyCol + 2 : sheet.getLastColumn() + 1; // 完了数量の直後
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('完了日時');
  Logger.log('「完了日時」列を追加しました。続けてsnapshotProductionQtyを実行すると、既存行の完了日時が空欄の分もまとめて埋まります');
}

/** 加工数スナップショットを毎日自動実行するトリガーを設定する（初回のみ手動実行）。 */
function setupDailyProcessQtySnapshotTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'snapshotProductionQty') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('snapshotProductionQty').timeBased().everyDays(1).atHour(3).create();
  Logger.log('毎日3時に加工数スナップショットを取得するトリガーを設定しました');
}

/**
 * 工程内不良ログを新しい列構成で作り直す（2026-09-22、実機テストのフィードバックを受けた設計変更）。
 * ①機械名から機番を分離（機械名＝機種のみ、機番＝号機のみの別列に）。
 * ②不良明細（大分類・詳細・個数）をテキストの1セルまとめ書きから独立した3列に変更。
 * 列の意味そのものが変わるため単純な改名では対応できず、既存の行（テスト投稿分）は消去される。
 * GASエディタで1回だけ手動実行すること。
 */
function rebuildProcessDefectSheetV2() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var old = ss.getSheetByName(SHEET_PROCESS_DEFECTS);
  if (old) ss.deleteSheet(old);
  ensureSheet_(ss, SHEET_PROCESS_DEFECTS, [
    '投稿ID', 'タイムスタンプ', '図番', '品名', '得意先', '機械名', '機番', '材種名',
    '加工日', '良品数', '不良数計', '寸法出し数', '大分類', '詳細', '個数', '備考',
    '投稿者メール', '投稿者名'
  ]);
  Logger.log('「' + SHEET_PROCESS_DEFECTS + '」を新しい列構成で作り直しました');
}

/**
 * 投稿ID(「投稿ID」列)で1件を更新／削除する共通処理。
 * 承認フローなし・投稿者本人に限定しない「誰でも編集・削除できる」設計（2026-08-14合意）のため、
 * 呼び出し元での権限チェックは行わない。
 */
function findRowIndexById_(sheet, idCol, id) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2 || idCol === -1) return -1;
  var ids = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2; // シート上の実際の行番号（1始まり）
  }
  return -1;
}

/**
 * URLからDriveファイルIDを取り出し、ゴミ箱に移動する（完全削除ではなく、誤操作時に復元できるように）。
 * ファイルが既に無い等のエラーは無視する（孤立ファイルの掃除が主目的で、失敗しても投稿の更新・削除自体は
 * 妨げたくないため）。
 */
function trashDriveFileByUrl_(url) {
  if (!url) return;
  var m = /\/d\/([^/]+)/.exec(String(url));
  if (!m) return;
  try {
    DriveApp.getFileById(m[1]).setTrashed(true);
  } catch (e) {
    // ファイルが見つからない等は無視
  }
}

/**
 * 共有フラグONの投稿（過去トラ・共有情報に表示される、他部署も見る投稿）は、投稿した本人のみ
 * 編集・削除できる（2026-09-01、ユーザー判断で変更。「誰でも編集・削除できる」だったのを共有投稿に限り制限）。
 * 共有されていない投稿（自部署内のみで見る投稿）は、従来通り誰でも編集・削除できる（変更なし）。
 * 問題なければnullを返す。
 */
function checkSharedOwnership_(sheet, header, rowNum, payload) {
  var sharedCol = header.indexOf('共有フラグ');
  var posterCol = header.indexOf('投稿者メール');
  if (sharedCol === -1 || posterCol === -1) return null;
  var isShared = sheet.getRange(rowNum, sharedCol + 1).getValue() === true;
  if (!isShared) return null;
  var identity = verifyIdToken_(payload.idToken);
  if (identity.error) return identity;
  var posterEmail = String(sheet.getRange(rowNum, posterCol + 1).getValue() || '').toLowerCase();
  if (identity.email.toLowerCase() !== posterEmail) {
    return { error: '共有された投稿の編集・削除は、投稿した本人のみ行えます' };
  }
  return null;
}

function updatePostById_(sheetName, payload, fields) {
  var postId = payload.postId;
  if (!postId) return { error: 'postId is required' };
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var rowNum = findRowIndexById_(sheet, header.indexOf('投稿ID'), postId);
  if (rowNum === -1) return { error: '投稿が見つかりません' };
  var ownershipError = checkSharedOwnership_(sheet, header, rowNum, payload);
  if (ownershipError) return ownershipError;
  var zuban = sheet.getRange(rowNum, header.indexOf('図番') + 1).getValue();

  // 写真が新しいものに差し替えられた場合、Drive上の古い写真ファイルが孤立して残らないようゴミ箱へ移動する。
  if (Object.prototype.hasOwnProperty.call(fields, '写真URL')) {
    var photoCol = header.indexOf('写真URL');
    if (photoCol !== -1) {
      var oldPhotoUrl = sheet.getRange(rowNum, photoCol + 1).getValue();
      if (oldPhotoUrl && oldPhotoUrl !== fields['写真URL']) {
        trashDriveFileByUrl_(oldPhotoUrl);
      }
    }
  }

  Object.keys(fields).forEach(function (key) {
    var col = header.indexOf(key);
    if (col !== -1) sheet.getRange(rowNum, col + 1).setValue(fields[key]);
  });
  invalidateZubanCache_(zuban);
  return { ok: true };
}

function deletePostById_(sheetName, payload) {
  var postId = payload.postId;
  if (!postId) return { error: 'postId is required' };
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var rowNum = findRowIndexById_(sheet, header.indexOf('投稿ID'), postId);
  if (rowNum === -1) return { error: '投稿が見つかりません' };
  var ownershipError = checkSharedOwnership_(sheet, header, rowNum, payload);
  if (ownershipError) return ownershipError;
  var zuban = sheet.getRange(rowNum, header.indexOf('図番') + 1).getValue();

  // 投稿削除時、写真が添付されていればDrive上のファイルもゴミ箱へ移動する（孤立ファイル防止）。
  var photoCol = header.indexOf('写真URL');
  if (photoCol !== -1) {
    var photoUrl = sheet.getRange(rowNum, photoCol + 1).getValue();
    if (photoUrl) trashDriveFileByUrl_(photoUrl);
  }

  sheet.deleteRow(rowNum);
  invalidateZubanCache_(zuban);
  return { ok: true };
}

/** ツール配置メモの更新／削除（③編集画面）。編集すると日付（タイムスタンプ）も編集時点に更新される（2026-09-02、ユーザー判断）。 */
function updateToolMemo_(payload) {
  return updatePostById_(SHEET_TOOL_MEMO, payload, {
    'タイトル': payload.title || '', '内容': payload.content || '', '写真URL': payload.photoUrl || '', '共有フラグ': !!payload.shared,
    'タイムスタンプ': new Date()
  });
}
function deleteToolMemo_(payload) {
  return deletePostById_(SHEET_TOOL_MEMO, payload);
}

/** 品質情報記録の更新／削除（⑤画面）。超音波以降は洗浄専用のみ使う項目（他部署の投稿では常に空文字）。 */
function updateQualityLog_(payload) {
  var fields = {
    '内容': payload.content || '', '外観ランク': payload.rank || '', '写真URL': payload.photoUrl || '', '共有フラグ': !!payload.shared,
    '超音波': payload.ultrasonic || '', 'バレルメディア': payload.barrelMedia || '', 'バレル周波数': payload.barrelFreq || '',
    'バレル時間': payload.barrelTime || '', 'バレルワイヤー': payload.barrelWire || ''
  };
  // 部署が空欄のまま編集されると、共有フラグをOFFにした瞬間に過去トラにも部署別タブにも
  // 出ない「迷子」投稿になってしまう（2026-09-08発覚。旧データ移行時に部署を持たせて
  // いなかった投稿を後から編集した実例で発生）。品証専用/仕上専用/洗浄専用の編集画面から
  // 部署が渡された場合はここで補完する（未指定の呼び出しでは既存の部署をそのまま残す）。
  if (payload.department) fields['部署'] = payload.department;
  return updatePostById_(SHEET_QUALITY_LOG, payload, fields);
}
function deleteQualityLog_(payload) {
  return deletePostById_(SHEET_QUALITY_LOG, payload);
}

/** ツール配置ポジションの保存（③編集画面）。図番の既存行を全削除してから書き直す（上書き）。 */
function saveToolPositions_(payload) {
  return withVerifiedIdentity_(payload, function (identity) {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
    var machineName = payload.machineName || '';
    deleteRowsByZuban_(sheet, payload.zuban, { field: '機械名', value: machineName });
    var positions = payload.positions || [];
    if (positions.length) {
      var now = new Date();
      var startRow = sheet.getLastRow() + 1;
      // Tナンバーが数字のみだとSheets側で自動的に数値型に変換され、頭0("007"等)が失われたり
      // 再読込時に文字列を前提にした画面表示が壊れたりする（図番の頭0落ち不具合と同種の原因）ため、
      // 書き込み前にテキスト形式に固定する。
      sheet.getRange(startRow, 5, positions.length, 1).setNumberFormat('@');
      var rows = positions.map(function (p) {
        return [
          payload.zuban, machineName, p.column, p.order, String(p.tNumber || ''), p.offsetNo || '',
          p.category || '', p.subCategory || '', p.detail || '', p.shift || '', p.maker || '', p.partNumber || '',
          p.spindle || '', p.mount || '', p.mountPosition || '', p.yAxis || '',
          p.cutoffDirection || '', p.cutoffBladeType || '',
          p.coolantType || '', p.mCode || '',
          payload.frontChuck || '', payload.backChuck || '', payload.cycleTime || '',
          payload.toolStorage || '', payload.forwardPosition || '', payload.programNumber || '', payload.programNumberSub || '',
          identity.email, now, identity.realEmail
        ];
      });
      sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
    }
    invalidateZubanCache_(payload.zuban);
    try { CacheService.getScriptCache().remove('toolFieldSuggestions'); } catch (e) {}
    return { ok: true };
  });
}

/**
 * 選択中の機械名を、同じ図番のツール配置ポジション・ツール配置メモまとめて別の名前に変更する
 * （2026-09-07追加、ユーザー要望）。新規追加のみで既存の機械名を直す手段が無かったため。
 * newMachineNameが既存の別の機械と同じ場合、実質的にそちらへ統合される。
 */
function renameToolMachine_(payload) {
  return withVerifiedIdentity_(payload, function () {
    var zuban = payload.zuban, oldName = payload.oldMachineName, newName = payload.newMachineName;
    if (!zuban || !oldName || !newName) return { error: 'zuban, oldMachineName, newMachineName is required' };
    if (oldName === newName) return { ok: true };
    var zubanKey = numericZubanKey_(zuban);
    [SHEET_TOOL_POSITIONS, SHEET_TOOL_MEMO].forEach(function (sheetName) {
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
      if (!sheet || sheet.getLastRow() < 2) return;
      var values = sheet.getDataRange().getValues();
      var header = values[0];
      var zubanCol = header.indexOf('図番');
      var machineCol = header.indexOf('機械名');
      if (zubanCol === -1 || machineCol === -1) return;
      for (var i = 1; i < values.length; i++) {
        if (numericZubanKey_(values[i][zubanCol]) === zubanKey && String(values[i][machineCol] || '') === oldName) {
          sheet.getRange(i + 1, machineCol + 1).setValue(newName);
        }
      }
    });
    invalidateZubanCache_(zuban);
    return { ok: true };
  });
}

/**
 * 選択中の機械のツール配置ポジション・ツール配置メモを丸ごとコピーし、別の機械名で新規作成する
 * （2026-09-07追加、ユーザー要望）。似た構成の機械を追加するときに最初から入力し直さずに済む。
 * newMachineNameが既存の別の機械と同じ場合、実質的にそちらへ統合される（重複が増える）。
 */
function copyToolMachine_(payload) {
  return withVerifiedIdentity_(payload, function (identity) {
    var zuban = payload.zuban, sourceName = payload.sourceMachineName, newName = payload.newMachineName;
    if (!zuban || !sourceName || !newName) return { error: 'zuban, sourceMachineName, newMachineName is required' };
    if (sourceName === newName) return { error: '同じ機械名にはコピーできません' };
    var zubanKey = numericZubanKey_(zuban);
    var now = new Date();
    [SHEET_TOOL_POSITIONS, SHEET_TOOL_MEMO].forEach(function (sheetName) {
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
      if (!sheet || sheet.getLastRow() < 2) return;
      var values = sheet.getDataRange().getValues();
      var header = values[0];
      var zubanCol = header.indexOf('図番');
      var machineCol = header.indexOf('機械名');
      if (zubanCol === -1 || machineCol === -1) return;
      var idCol = header.indexOf('投稿ID'); // ツール配置メモのみ存在
      var tsCol = header.indexOf('タイムスタンプ'); // ツール配置メモのみ存在
      var emailCol = header.indexOf('投稿者メール'); // ツール配置メモのみ存在
      var updatedByCol = header.indexOf('最終更新者メール'); // ツール配置ポジションのみ存在
      var updatedAtCol = header.indexOf('最終更新日時'); // ツール配置ポジションのみ存在

      var newRows = [];
      for (var i = 1; i < values.length; i++) {
        if (numericZubanKey_(values[i][zubanCol]) === zubanKey && String(values[i][machineCol] || '') === sourceName) {
          var newRow = values[i].slice();
          newRow[machineCol] = newName;
          if (idCol !== -1) newRow[idCol] = Utilities.getUuid();
          if (tsCol !== -1) newRow[tsCol] = now;
          if (emailCol !== -1) newRow[emailCol] = identity.email;
          if (updatedByCol !== -1) newRow[updatedByCol] = identity.email;
          if (updatedAtCol !== -1) newRow[updatedAtCol] = now;
          newRows.push(newRow);
        }
      }
      if (newRows.length > 0) {
        var startRow = sheet.getLastRow() + 1;
        sheet.getRange(startRow, 1, newRows.length, newRows[0].length).setValues(newRows);
        // Tナンバー（ツール配置ポジションのみ）は数値化を防ぐためテキスト形式に固定する。
        var tCol = header.indexOf('Tナンバー');
        if (tCol !== -1) sheet.getRange(startRow, tCol + 1, newRows.length, 1).setNumberFormat('@');
      }
    });
    invalidateZubanCache_(zuban);
    try { CacheService.getScriptCache().remove('toolFieldSuggestions'); } catch (e) {}
    return { ok: true };
  });
}

/**
 * 選択中の機械のツール配置ポジション・ツール配置メモを丸ごと削除する（2026-09-07追加、ユーザー要望）。
 * 取り消せない操作のため、確認はフロント側の責任とし、ここでは無条件に削除する。
 */
function deleteToolMachine_(payload) {
  return withVerifiedIdentity_(payload, function () {
    var zuban = payload.zuban, machineName = payload.machineName;
    if (!zuban || !machineName) return { error: 'zuban, machineName is required' };
    [SHEET_TOOL_POSITIONS, SHEET_TOOL_MEMO].forEach(function (sheetName) {
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
      if (!sheet || sheet.getLastRow() < 2) return;
      deleteRowsByZuban_(sheet, zuban, { field: '機械名', value: machineName });
    });
    invalidateZubanCache_(zuban);
    try { CacheService.getScriptCache().remove('toolFieldSuggestions'); } catch (e) {}
    return { ok: true };
  });
}

/** 機械名は、まだ入力履歴が少ない導入初期でも使えるよう、既知の値をあらかじめ種として持たせておく。 */
var TOOL_FIELD_SEED_ = {
  // 実際に社内にある機械（機種＋機番）の一覧（2026-09-07、ユーザー提供）。
  '機械名': [
    'E20 No.8', 'RL No.25', 'RL No.26', 'RL No.27', 'RL No.28', 'M12 No.83',
    'A20 No.88', 'L16 No.29', 'L16 No.30', 'M16 No.87', 'B12 No.80', 'B12 No.81',
    'M32 No.86', 'M32 No.91', 'L25 No.2', 'M20 No.1', 'M12 No.82', 'M12 No.85',
    'L20 No.31', 'M32 No.93', 'M12 No.84', 'A32 No.92', 'C32 No.90', 'A20 No.89',
    'F25 No.3', 'F20 No.6', 'B12 No.21', 'B12 No.22', 'L20 No.32'
  ]
};

/**
 * ツール配置編集画面の「品番・機械名」の入力補完候補を返す。
 * あらかじめ分かっている種（TOOL_FIELD_SEED_）に、実際にこれまで入力された値（重複除去）を足し合わせる。
 * 工具種類（旧・加工種類、2026-09-10改名）は2026-09-08よりチップではなく固定25種類からの選択式
 * （CATEGORY_MAKER_MAP、index.html側）に、メーカーも同日、工具種類に応じた対応表からの選択式
 * （同じくindex.html側）に変更したため、この2つはここでは候補を返さない。
 * マスタデータが無くても、使うほど候補が育っていく（品番は種が無いため入力履歴のみ）。
 *
 * 品番組み合わせ：「工具種類×メーカー」の組み合わせごとに、実際に一緒に使われた品番を学習し、
 * "工具種類|||メーカー" をキーにした一覧として返す（2026-09-08追加）。品番はメーカーのカタログ品番で
 * 無数にあり事前にマスタ表を作るのは非現実的なため、ユーザー提案により入力履歴から育てる方式にした。
 * 該当する組み合わせの実績が無い場合、index.html側は絞り込まず全品番候補を出すフォールバックにする。
 */
function getToolFieldSuggestions_() {
  var cacheKey = 'toolFieldSuggestions';
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  var result = { '品番': [], '機械名': [], '品番組み合わせ': {} };
  var lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
  if (lastRow >= 2) {
    var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var cols = {};
    ['品番', '機械名'].forEach(function (name) { cols[name] = header.indexOf(name); });
    var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    Object.keys(cols).forEach(function (name) {
      var col = cols[name];
      if (col === -1) return;
      var seen = {};
      (TOOL_FIELD_SEED_[name] || []).forEach(function (v) { seen[v] = true; });
      var list = Object.keys(seen);
      rows.forEach(function (r) {
        var v = String(r[col] || '').trim();
        if (v && !seen[v]) { seen[v] = true; list.push(v); }
      });
      result[name] = list;
    });

    var categoryCol = header.indexOf('工具種類');
    var makerCol = header.indexOf('メーカー');
    var partNumCol = header.indexOf('品番');
    if (categoryCol !== -1 && makerCol !== -1 && partNumCol !== -1) {
      var comboMap = {};
      rows.forEach(function (r) {
        var cat = String(r[categoryCol] || '').trim();
        var maker = String(r[makerCol] || '').trim();
        var pn = String(r[partNumCol] || '').trim();
        if (!cat || !maker || !pn) return;
        var key = cat + '|||' + maker;
        if (!comboMap[key]) comboMap[key] = [];
        if (comboMap[key].indexOf(pn) === -1) comboMap[key].push(pn);
      });
      result['品番組み合わせ'] = comboMap;
    }
  } else {
    Object.keys(TOOL_FIELD_SEED_).forEach(function (name) { result[name] = TOOL_FIELD_SEED_[name].slice(); });
  }

  cache.put(cacheKey, JSON.stringify(result), 300);
  return result;
}

/**
 * 洗浄専用（品質情報記録ログ）の「バレルメディア・バレル周波数」の入力補完候補を返す。
 * あらかじめ分かっている種は無いため、これまでの入力履歴（重複除去）のみ。
 */
function getSenjouFieldSuggestions_() {
  var cacheKey = 'senjouFieldSuggestions';
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var result = { 'バレルメディア': [], 'バレル周波数': [] };
  var lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
  if (lastRow >= 2) {
    var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    Object.keys(result).forEach(function (name) {
      var col = header.indexOf(name);
      if (col === -1) return;
      var seen = {}, list = [];
      rows.forEach(function (r) {
        var v = String(r[col] || '').trim();
        if (v && !seen[v]) { seen[v] = true; list.push(v); }
      });
      result[name] = list;
    });
  }

  cache.put(cacheKey, JSON.stringify(result), 300);
  return result;
}

/** 出荷仕様の保存（⑤画面の各セクション）。図番ごとに1行、上書き更新。 */
function saveShippingSpec_(payload) {
  return withVerifiedIdentity_(payload, function (identity) {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SHIPPING_SPEC);
    var rows = sheet.getDataRange().getValues();
    var header = rows[0];
    var zubanCol = header.indexOf('図番');
    var zubanKey = numericZubanKey_(payload.zuban);
    var rowIndex = -1;
    for (var i = 1; i < rows.length; i++) {
      // 数字だけの図番がSheets側で数値型になる問題（2026-09-05発覚）のため、
      // 厳密等価ではなくnumericZubanKey_で正規化して比較する。
      if (numericZubanKey_(rows[i][zubanCol]) === zubanKey) { rowIndex = i; break; }
    }
    var existing = rowIndex >= 0 ? rowToObject_(header, rows[rowIndex]) : { '図番': payload.zuban };
    var merged = Object.assign({}, existing, payload.fields || {});
    merged['最終更新者メール'] = identity.email;
    merged['最終更新日時'] = new Date();
    merged['操作した人のメール'] = identity.realEmail;
    var newRow = header.map(function (h) { return merged[h] !== undefined ? merged[h] : ''; });
    if (rowIndex >= 0) {
      sheet.getRange(rowIndex + 1, 1, 1, header.length).setValues([newRow]);
    } else {
      sheet.appendRow(newRow);
    }
    invalidateZubanCache_(payload.zuban);
    return { ok: true };
  });
}

/** extraMatch（{field, value}）を渡すと、図番に加えその列の値も一致する行だけを対象にする（機械名でのレイアウト分けに使用）。 */
function deleteRowsByZuban_(sheet, zuban, extraMatch) {
  var rows = sheet.getDataRange().getValues();
  var header = rows[0];
  var zubanCol = header.indexOf('図番');
  var extraCol = extraMatch ? header.indexOf(extraMatch.field) : -1;
  // findSharedEntries_・readRowsByZuban_と同じ理由（数字だけの図番がSheets側で数値型になる）で
  // numericZubanKey_を使う。これが無いと数字だけの図番では古い行が消えず、保存のたびに
  // ツール配置が重複していく（2026-09-05発覚）。
  var key = numericZubanKey_(zuban);
  for (var i = rows.length - 1; i >= 1; i--) {
    if (numericZubanKey_(rows[i][zubanCol]) !== key) continue;
    if (extraMatch && extraCol !== -1 && String(rows[i][extraCol] || '') !== extraMatch.value) continue;
    sheet.deleteRow(i + 1);
  }
}

/**
 * ログインユーザーのメールアドレスから、組織図マスタを照合して部署（役割）を判定する。
 * 役割は5種類：seizou（一次・二次加工）／kensa（検査）／seisan（生産管理・出荷担当以外）／
 * shukka（生産管理課・出荷担当）／other（仕上げ・洗浄など、上記以外）。
 * 組織図マスタに見つからない場合はotherを返す（安全側：機能を絞る方向のデフォルト）。
 *
 * action=role はログインのたびに毎回呼ばれる（fetchRole()、2026-11-13の速度調査で判明）ため、
 * 組織図マスタ（別スプレッドシート・複数シート）を毎回全件スキャンしていたのが「読み込みが長い」の
 * 主要因の一つだった。メール→部署・工程のマップをCacheServiceに30分キャッシュする方式に変更。
 */
function getRole_(email) {
  if (!email) return { error: 'email is required' };
  var allAccess = ALL_ACCESS_EMAILS.indexOf(String(email).trim().toLowerCase()) !== -1;
  var found = getOrgMasterMap_()[String(email).trim().toLowerCase()];
  if (found) {
    return {
      found: true,
      name: found.name,
      section: found.section,
      process: found.process,
      role: resolveRole_(found.section, found.process),
      allAccess: allAccess
    };
  }
  return { found: false, role: 'other', allAccess: allAccess };
}

/**
 * 組織図マスタを1回だけ読み、メールアドレス（小文字）→{氏名,課名,工程名}のマップにして30分キャッシュする。
 *
 * 【2026-11-23修正】以前は全シートを総当たりしていたが、組織図マスタには社員名簿「組織図マスタ」の
 * ほかに「プルダウン用」という別シートがあり、そちらは課名・工程名・機械名・加工者名・検査員名・
 * Mail Addressを**行ごとに無関係な選択肢を並べただけ**の表（データ入力規則のプルダウン候補一覧）。
 * たまたま「Mail Address」という同じ見出しの列を持つため、総当たりロジックがこれも社員名簿として
 * 誤読し、後から読んだこちらの値で正しい社員名簿の行を上書きしてしまっていた（実例：森泉直樹の
 * 課名が「プルダウン用」4行目の無関係な組み合わせ「総務・経理課」「仕上げ」になっていた）。
 * 社員名簿は「組織図マスタ」という名前のシート1枚だけのため、名前で直接指定して読む。
 */
function getOrgMasterMap_() {
  var cacheKey = 'orgMasterMap';
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var ss = SpreadsheetApp.openById(ORG_MASTER_SPREADSHEET_ID);
  var sheet = ss.getSheetByName('組織図マスタ');
  if (!sheet) {
    throw new Error('組織図マスタスプレッドシートに「組織図マスタ」という名前のシートが見つかりません。シート名が変わっていないか確認してください。');
  }
  var map = {};
  if (sheet.getLastRow() >= 2) {
    var values = sheet.getDataRange().getValues();
    var header = values[0];
    var mailCol = header.indexOf('Mail Address');
    if (mailCol === -1) mailCol = header.indexOf('メールアドレス');
    var sectionCol = header.indexOf('課名');
    var processCol = header.indexOf('工程名');
    var nameCol = header.indexOf('氏名');
    if (mailCol !== -1) {
      for (var i = 1; i < values.length; i++) {
        var rowMail = String(values[i][mailCol] || '').trim().toLowerCase();
        if (!rowMail) continue;
        map[rowMail] = {
          name: nameCol >= 0 ? values[i][nameCol] : '',
          section: sectionCol >= 0 ? values[i][sectionCol] : '',
          process: processCol >= 0 ? values[i][processCol] : ''
        };
      }
    }
  }
  try { cache.put(cacheKey, JSON.stringify(map), 1800); } catch (e) {} // 30分。サイズ超過等は無視して素通りさせる
  return map;
}

/**
 * 「この人として操作」のドロップダウン用に、組織図マスタの全社員一覧（氏名・メール・部署・工程）を
 * 返す（2026-11-23追加）。誰でも社員一覧を取得できると困るため、idTokenを検証したうえで
 * ALL_ACCESS_EMAILSに含まれる場合のみ返す（withVerifiedIdentity_と同じ安全性）。
 */
function getImpersonationList_(payload) {
  var identity = verifyIdToken_(payload.idToken);
  if (identity.error) return identity;
  if (ALL_ACCESS_EMAILS.indexOf(String(identity.email).trim().toLowerCase()) === -1) {
    return { error: 'この機能は利用できません' };
  }
  var map = getOrgMasterMap_();
  var people = Object.keys(map)
    .map(function (email) { return { email: email, name: map[email].name, section: map[email].section, process: map[email].process }; })
    .filter(function (p) { return p.name; });
  people.sort(function (a, b) {
    return String(a.section).localeCompare(String(b.section), 'ja') || String(a.name).localeCompare(String(b.name), 'ja');
  });
  return { people: people };
}

/** 課名・工程名の文字列から役割キーを判定する。想定外の組み合わせはother（安全側）にフォールバック。 */
function resolveRole_(section, process) {
  section = String(section || '');
  process = String(process || '');
  if (section.indexOf('製造課') !== -1 && (process.indexOf('一次加工') !== -1 || process.indexOf('二次加工') !== -1)) {
    return 'seizou';
  }
  if (section.indexOf('製造課') !== -1 && process.indexOf('洗浄') !== -1) {
    return 'senjou';
  }
  if (section.indexOf('製造課') !== -1 && process.indexOf('仕上げ') !== -1) {
    return 'shiage';
  }
  if (section.indexOf('生産管理課') !== -1 && process.indexOf('出荷') !== -1) {
    return 'shukka';
  }
  if (section.indexOf('生産管理課') !== -1) {
    return 'seisan';
  }
  if (section.indexOf('品質保証課') !== -1 && process.indexOf('検査') !== -1) {
    return 'kensa';
  }
  return 'other';
}

/**
 * タイトルが図番と完全一致するフォルダの候補を全て探す（検査記録／社名／図番／の図番フォルダを想定）。
 * 検索自体はAdvanced Drive Service（driveFilesList_）で行う。
 *
 * 完全一致で0件の場合、containsで拾ってから前後の空白を無視して比較し直す（2026-09-03追加）。
 * 実例（AE48127C01）で、フォルダ名の末尾に人手入力による余分な半角スペースが2つ付いており、
 * 実在するのに完全一致検索だけでは見つからなかったため（共有ドライブの権限等の問題ではなかった）。
 *
 * 同じ名前のフォルダがDrive上に複数実在することがある（実例：「H02-006200B」が「日機装」向けと
 * 別の圧入品系列フォルダの2箇所に存在、2026-09-05ユーザー指摘）。その場合、tokuisakiCode（I-PROの
 * 得意先コード）から得意先名を引き、候補フォルダの親フォルダ階層にその名前が含まれるものを
 * 自動的に選ぶ。決められなければresolvedをnullのまま返し、呼び出し側の判断に委ねる
 * （findZubanFolder_は従来どおりの1件返す用途向けに先頭を採用、検査記録フォルダを開くボタンは
 * 人に選んでもらう）。
 */
function findZubanFolderCandidates_(zuban, tokuisakiCode) {
  var target = String(zuban).trim();
  var nameEsc = target.replace(/'/g, "\\'");
  var files = driveFilesList_(
    "name = '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  if (files.length === 0) {
    var candidates = driveFilesList_(
      "name contains '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    );
    // 完全一致0件時の絞り込みは、前後空白だけでなく数字だけの図番の0落ち差異
    // （実例：フォルダ名「03624100」、アプリ側の図番「3624100」）も吸収できるよう
    // numericZubanKey_で正規化して比較する（2026-09-07発覚）。
    var targetKey = numericZubanKey_(target);
    files = candidates.filter(function (f) { return numericZubanKey_(String(f.name).trim()) === targetKey; });
  }
  if (files.length <= 1) return { files: files, resolved: files[0] || null };

  var tokuisakiName = tokuisakiCode ? lookupTokuisakiName_(tokuisakiCode) : null;
  if (tokuisakiName) {
    for (var i = 0; i < files.length; i++) {
      if (folderAncestorNameContains_(files[i].id, tokuisakiName)) {
        return { files: files, resolved: files[i] };
      }
    }
  }
  return { files: files, resolved: null };
}

/** 指定フォルダの親を数階層まで遡り、名前にnameFragmentを含む祖先があるか調べる。 */
function folderAncestorNameContains_(folderId, nameFragment) {
  try {
    var current = DriveApp.getFolderById(folderId);
    for (var depth = 0; depth < 6; depth++) {
      var parents = current.getParents();
      if (!parents.hasNext()) return false;
      current = parents.next();
      if (String(current.getName()).indexOf(nameFragment) !== -1) return true;
    }
  } catch (e) {
    // 権限等でたどれない場合は不一致扱い
  }
  return false;
}

/**
 * findZubanFolderCandidates_を使い、単一のFolderオブジェクトを返す（既存の呼び出し元向け）。
 * 同名フォルダが複数あり得意先名でも自動判別できない場合は、背景処理（品質情報検索・日次更新等）を
 * 止めないため従来どおり先頭の候補を採用する（人に選ばせたい場合はfindZubanFolderCandidates_を
 * 直接使うこと）。
 */
function findZubanFolder_(zuban, tokuisakiCode) {
  var result = findZubanFolderCandidates_(zuban, tokuisakiCode);
  if (result.resolved) return DriveApp.getFolderById(result.resolved.id);
  if (result.files.length > 0) return DriveApp.getFolderById(result.files[0].id);
  return null;
}

/**
 * findZubanFolder_が見つけられない実例（例：AE48127C01）の原因調査用（2026-09-03、使い捨て）。
 * GASエディタでこの関数を選んで実行し、実行数ログ（表示→実行数）を確認すること。
 */
function diagnoseZubanFolderSearch() {
  var zuban = 'H02-006200B'; // 調査対象。別の図番を調べたい場合はここを書き換えて再実行する
  var nameEsc = String(zuban).replace(/'/g, "\\'");

  Logger.log('=== 完全一致検索（findZubanFolder_と同じクエリ） ===');
  var exact = driveFilesList_(
    "name = '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  Logger.log('件数: ' + exact.length);
  exact.forEach(function (f) {
    var parentNames = [];
    try {
      var folder = DriveApp.getFolderById(f.id);
      var ps = folder.getParents();
      while (ps.hasNext()) parentNames.push(ps.next().getName());
    } catch (e) { parentNames.push('(親フォルダ取得エラー: ' + e + ')'); }
    Logger.log('  id=' + f.id + ' name=[' + f.name + '] len=' + f.name.length + ' 親フォルダ=' + parentNames.join(' / '));
  });

  Logger.log('=== 部分一致検索（contains、trashed問わず） ===');
  var partial = driveFilesList_(
    "name contains '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder'"
  );
  Logger.log('件数: ' + partial.length);
  partial.forEach(function (f) {
    // 見た目では分からない差異（全角/半角・空白・改行等）を検出するため、文字コード列も出す
    var codes = [];
    for (var i = 0; i < f.name.length; i++) codes.push(f.name.charCodeAt(i));
    Logger.log('  id=' + f.id + ' name=[' + f.name + '] len=' + f.name.length + ' codes=' + codes.join(','));
  });

  Logger.log('=== 問い合わせ文字列自体の文字コード（' + zuban + '） ===');
  var qcodes = [];
  for (var j = 0; j < zuban.length; j++) qcodes.push(zuban.charCodeAt(j));
  Logger.log('codes=' + qcodes.join(','));

  // ここまでの結果が両方0件だった場合の追加調査（2026-09-03追加）：
  // corpora:'allDrives'自体が、共有ドライブでも自分のマイドライブでもない
  // 「個別に自分と共有されたフォルダ」を検索対象から漏らしている可能性を切り分ける。
  Logger.log('=== corpora:user（マイドライブ＋自分と共有された項目）での完全一致 ===');
  try {
    var userScoped = Drive.Files.list({
      q: "name = '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
      corpora: 'user',
      fields: 'files(id, name, owners(emailAddress), shared, driveId)'
    });
    var uf = userScoped.files || [];
    Logger.log('件数: ' + uf.length);
    uf.forEach(function (f) {
      Logger.log('  id=' + f.id + ' name=[' + f.name + '] shared=' + f.shared +
        ' owner=' + (f.owners && f.owners[0] ? f.owners[0].emailAddress : '?') + ' driveId=' + f.driveId);
    });
  } catch (e) {
    Logger.log('corpora:userでのエラー: ' + e);
  }

  Logger.log('=== 親フォルダ「日本電産サーボ」経由で子フォルダ一覧を確認 ===');
  try {
    var parents = driveFilesList_(
      "name contains '日本電産サーボ' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    );
    Logger.log('「日本電産サーボ」を含む親候補: ' + parents.length + '件');
    parents.forEach(function (p) {
      Logger.log('  親候補 id=' + p.id + ' name=[' + p.name + ']');
      var children = Drive.Files.list({
        q: "'" + p.id + "' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
        fields: 'files(id, name)'
      });
      (children.files || []).forEach(function (c) { Logger.log('    子: id=' + c.id + ' name=[' + c.name + ']'); });
    });
  } catch (e) {
    Logger.log('親フォルダ経由確認でのエラー: ' + e);
  }
}

/**
 * 指定したフォルダIDの実体（フォルダ名・親階層）を確認し、
 * そのフォルダ名が「図番インデックス」「進捗状況照会（I-PRO）」に存在するかを突き合わせる調査用（2026-09-04、使い捨て）。
 * GASエディタでこの関数を選んで実行し、実行数ログ（表示→実行数）を確認すること。
 */
function diagnoseFolderById() {
  var folderId = '1FK0hIPv43IZfa0ETXzJakheU2QfjKSwA'; // 調査対象。別のフォルダを調べたい場合はここを書き換えて再実行する

  Logger.log('=== フォルダ本体の情報 ===');
  var meta = Drive.Files.get(folderId, { supportsAllDrives: true, fields: 'id, name, mimeType, parents, driveId' });
  Logger.log('name=[' + meta.name + '] mimeType=' + meta.mimeType + ' driveId=' + meta.driveId);

  Logger.log('=== 親フォルダの階層（上に辿れる限り） ===');
  var currentId = folderId;
  var chain = [meta.name];
  for (var depth = 0; depth < 10; depth++) {
    var cur = Drive.Files.get(currentId, { supportsAllDrives: true, fields: 'id, name, parents' });
    if (!cur.parents || cur.parents.length === 0) break;
    var parent = Drive.Files.get(cur.parents[0], { supportsAllDrives: true, fields: 'id, name, parents' });
    chain.unshift(parent.name);
    currentId = parent.id;
  }
  Logger.log('パス: ' + chain.join(' / '));

  var target = String(meta.name).trim();

  Logger.log('=== 「図番インデックス」シートに同名の行があるか ===');
  var idxSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
  var foundInIndex = false;
  if (idxSheet && idxSheet.getLastRow() >= 2) {
    var idxHeader = idxSheet.getRange(1, 1, 1, idxSheet.getLastColumn()).getValues()[0];
    var zubanCol = idxHeader.indexOf('図番');
    var idxRows = idxSheet.getRange(2, 1, idxSheet.getLastRow() - 1, idxSheet.getLastColumn()).getValues();
    for (var i = 0; i < idxRows.length; i++) {
      if (String(idxRows[i][zubanCol] || '').trim() === target) { foundInIndex = true; break; }
    }
  }
  Logger.log('図番インデックスに存在: ' + foundInIndex);

  Logger.log('=== 「進捗状況照会（I-PRO）」に同名の図番があるか（listAllKnownZubans_、numericZubanKey_で照合） ===');
  var known = listAllKnownZubans_();
  var targetKey = numericZubanKey_(target);
  var matchesInIpro = known.filter(function (z) { return numericZubanKey_(z) === targetKey || String(z).trim() === target; });
  Logger.log('I-PROに存在: ' + (matchesInIpro.length > 0) + '（一致件数: ' + matchesInIpro.length + '）');
  matchesInIpro.forEach(function (z) { Logger.log('  一致した図番表記: [' + z + ']'); });

  Logger.log('=== このフォルダ名と完全一致する同名フォルダがDrive全体に何件あるか（findZubanFolder_と同じ完全一致クエリ） ===');
  var nameEsc = target.replace(/'/g, "\\'");
  var sameNameFolders = driveFilesList_(
    "name = '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  Logger.log('件数: ' + sameNameFolders.length);
  sameNameFolders.forEach(function (f) { Logger.log('  id=' + f.id + ' name=[' + f.name + ']' + (f.id === folderId ? ' ← 調査対象そのもの' : '')); });

  Logger.log('=== 「品質情報記録ログ」に、このフォルダ名に近い図番で移行済みの行があるか ===');
  var qlSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  if (qlSheet && qlSheet.getLastRow() >= 2) {
    var qlHeader = qlSheet.getRange(1, 1, 1, qlSheet.getLastColumn()).getValues()[0];
    var qlZubanCol = qlHeader.indexOf('図番');
    var qlSourceCol = qlHeader.indexOf('移行元ファイルID');
    var qlRows = qlSheet.getRange(2, 1, qlSheet.getLastRow() - 1, qlSheet.getLastColumn()).getValues();
    var hits = 0;
    qlRows.forEach(function (r, idx) {
      var z = String(r[qlZubanCol] || '');
      if (z.indexOf('FV-60-001-E') !== -1) {
        hits++;
        Logger.log('  行' + (idx + 2) + ': 図番=[' + z + '] 移行元ファイルID=[' + (qlSourceCol !== -1 ? r[qlSourceCol] : '?') + ']');
      }
    });
    Logger.log('該当行数: ' + hits);
  } else {
    Logger.log('品質情報記録ログが空、またはシートが見つかりません');
  }

  Logger.log('=== このフォルダの直下の子（フォルダ・ファイル）一覧、それぞれI-PROに存在するか ===');
  var children = Drive.Files.list({
    q: "'" + folderId + "' in parents and trashed = false",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    fields: 'files(id, name, mimeType)'
  });
  (children.files || []).forEach(function (c) {
    var cTarget = String(c.name).trim();
    var cKey = numericZubanKey_(cTarget);
    var cMatch = known.filter(function (z) { return numericZubanKey_(z) === cKey || String(z).trim() === cTarget; });
    Logger.log('  [' + c.name + '] (' + (c.mimeType === 'application/vnd.google-apps.folder' ? 'フォルダ' : 'ファイル') + ') I-PROに存在: ' + (cMatch.length > 0));
  });
}

/**
 * 検査記録フォルダの新規作成が「得意先フォルダも見つからない」と判定される実例の調査用
 * （2026-09-07、使い捨て）。GASエディタでこの関数を選んで実行し、実行数ログを確認すること。
 */
function diagnoseInspectionFolderCreate() {
  var zuban = '90007-FD3P-0000'; // 調査対象。別の図番を調べたい場合はここを書き換えて再実行する

  Logger.log('=== scanZubanMaster_（I-PROから品名・得意先コードを引く） ===');
  var master = scanZubanMaster_(zuban);
  Logger.log('hinmei=[' + master.hinmei + '] tokuisaki=[' + master.tokuisaki + ']');

  if (!master.tokuisaki) {
    Logger.log('得意先コードが空のため、ここで判定不能（I-PRO側にこの図番の得意先コードが無い）');
    return;
  }

  Logger.log('=== lookupTokuisakiName_（得意先コード→得意先名） ===');
  var tokuisakiName = lookupTokuisakiName_(master.tokuisaki);
  Logger.log('tokuisakiName=[' + tokuisakiName + ']');

  if (!tokuisakiName) {
    Logger.log('得意先名が空のため、ここで判定不能（進捗状況照会にこの得意先コードの行が無い）');
    return;
  }

  Logger.log('=== findExistingCompanyFolder_と同じクエリで完全一致検索 ===');
  var nameEsc = String(tokuisakiName).replace(/'/g, "\\'");
  var exact = driveFilesList_(
    "name = '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  Logger.log('件数: ' + exact.length);
  exact.forEach(function (f) { Logger.log('  id=' + f.id + ' name=[' + f.name + '] len=' + f.name.length); });

  Logger.log('=== 部分一致検索（contains） ===');
  var partial = driveFilesList_(
    "name contains '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  Logger.log('件数: ' + partial.length);
  partial.forEach(function (f) {
    var codes = [];
    for (var i = 0; i < f.name.length; i++) codes.push(f.name.charCodeAt(i));
    Logger.log('  id=' + f.id + ' name=[' + f.name + '] len=' + f.name.length + ' codes=' + codes.join(','));
  });

  Logger.log('=== findExistingCompanyFolder_の実際の戻り値 ===');
  var result = findExistingCompanyFolder_(tokuisakiName);
  Logger.log(result ? ('見つかった: id=' + result.id + ' name=[' + result.name + ']') : '見つからなかった（null）');
}

/**
 * 図番インデックスの図番セルの末尾が欠けているように見える実例（KSP75-FP-007450(3)-003-）の
 * 調査用（2026-09-07、使い捨て）。表示上の列幅による省略なのか、実データが本当に欠けているのか
 * を文字コード列まで出して確認する。GASエディタでこの関数を選んで実行し、実行数ログを確認すること。
 */
function diagnoseZubanIndexRow() {
  var searchFragment = 'KSP75-FP-007450'; // 調査対象。別の図番を調べたい場合はここを書き換えて再実行する
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var zubanCol = header.indexOf('図番');
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var hits = 0;
  for (var i = 0; i < values.length; i++) {
    var raw = values[i][zubanCol];
    var z = String(raw == null ? '' : raw);
    if (z.indexOf(searchFragment) === -1) continue;
    hits++;
    var codes = [];
    for (var c = 0; c < z.length; c++) codes.push(z.charCodeAt(c));
    Logger.log('=== 行' + (i + 2) + ' ===');
    Logger.log('生の値の型: ' + (typeof raw) + ' 値=[' + z + '] 長さ=' + z.length);
    Logger.log('文字コード=' + codes.join(','));
    Logger.log('改善計画書リンク列の内容=' + JSON.stringify(values[i][header.indexOf('改善計画書リンク')]));
  }
  Logger.log('該当行数: ' + hits);
}

/**
 * 品質情報記録ログのうち、「部署が空欄」かつ「共有フラグがFALSE」の投稿（過去トラにも
 * 部署別タブにも表示されず、アプリのどこからも見えない「迷子」状態）を一覧する（2026-09-08、
 * 使い捨て）。実例：旧データ移行時に部署を持たせず共有フラグtrueで登録された投稿を、後から
 * 編集して共有をOFFにすると、部署が空欄のままこの状態に陥る。GASエディタでこの関数を選んで
 * 実行し、実行数ログを確認すること。書き換えは行わない（対応方針をユーザーと相談してから行う）。
 */
/**
 * 【診断用・手動実行・2026-09-27】投稿者メールはあるのに投稿者名が空欄の行を探す（書き込みなし）。
 * ユーザーから「投稿者が表示されない、DBにはアドレスがあるのに」との報告を受けて追加。
 * postQualityLog_のidentity.nameはverifyIdToken_で`claims.name || claims.email`と必ず
 * 何か入る作りのため、理屈上は空欄になるはずがない。実際のデータを見て真因を切り分ける。
 */
function diagnoseBlankPosterName() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var idCol = header.indexOf('投稿ID');
  var zubanCol = header.indexOf('図番');
  var tsCol = header.indexOf('タイムスタンプ');
  var emailCol = header.indexOf('投稿者メール');
  var nameCol = header.indexOf('投稿者名');
  var contentCol = header.indexOf('内容');
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var hits = 0;
  for (var i = 0; i < values.length; i++) {
    var email = String(values[i][emailCol] || '').trim();
    var name = String(values[i][nameCol] || '').trim();
    if (email && !name) {
      hits++;
      var content = String(values[i][contentCol] || '');
      Logger.log('行' + (i + 2) + ' 投稿ID=' + values[i][idCol] + ' 図番=[' + values[i][zubanCol] + ']' +
        ' タイムスタンプ=' + values[i][tsCol] + ' 投稿者メール=[' + email + ']' +
        ' 内容(先頭40文字)=[' + content.substring(0, 40) + ']');
    }
  }
  Logger.log('該当（投稿者メールはあるが投稿者名が空欄）行数: ' + hits);
}

function diagnoseOrphanedQualityLog() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var idCol = header.indexOf('投稿ID');
  var zubanCol = header.indexOf('図番');
  var deptCol = header.indexOf('部署');
  var shareCol = header.indexOf('共有フラグ');
  var tsCol = header.indexOf('タイムスタンプ');
  var contentCol = header.indexOf('内容');
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var hits = 0;
  for (var i = 0; i < values.length; i++) {
    var dept = String(values[i][deptCol] || '').trim();
    var shared = values[i][shareCol] === true;
    if (dept === '' && !shared) {
      hits++;
      var content = String(values[i][contentCol] || '');
      Logger.log('行' + (i + 2) + ' 投稿ID=' + values[i][idCol] + ' 図番=[' + values[i][zubanCol] + ']' +
        ' タイムスタンプ=' + values[i][tsCol] + ' 内容(先頭40文字)=[' + content.substring(0, 40) + ']');
    }
  }
  Logger.log('該当（迷子）行数: ' + hits);
}

/**
 * 品質情報記録ログの「部署」列の値'検査'を'品証'に一括で書き換える（2026-09-08、使い捨て）。
 * 「検査」と「品質保証課」は同じ部署なのに画面上の呼び方がバラバラで紛らわしいとの指摘を受け、
 * 表示・保存する部署名を「品証」に統一した。この統一に伴い、既に'検査'として保存済みの過去の
 * 投稿もあわせて書き換えないと、②画面の「品証」タブに表示されなくなってしまうため実行する。
 * GASエディタでこの関数を1回実行すること。
 */
function migrateKensaDeptToHinsho() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var deptCol = requireColumnIndex_(header, '部署');
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) { Logger.log('対象データなし'); return; }
  var range = sheet.getRange(2, deptCol + 1, lastRow - 1, 1);
  var values = range.getValues();
  var hits = 0;
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === '検査') {
      values[i][0] = '品証';
      hits++;
    }
  }
  range.setValues(values);
  Logger.log('書き換え件数: ' + hits);
}

/**
 * 図番フォルダが無い場合、得意先名から既存の会社名フォルダを探し、その下に図番フォルダを新規作成する
 * （2026-08-30追加、ユーザー提案）。
 *
 * 会社名の完全一致のみで探す（前方一致は一度実装したが、実データで「松永精密」→
 * 「松永精密工業 KSP75-FP-007479(3)-003-01 マグネットキャッチ 不適合改善計画書」という
 * 別図番の改善計画書フォルダを会社フォルダと誤認識し、無関係な場所に図番フォルダを作ってしまう
 * 事故が発生したため、2026-08-30に完全一致のみに変更した）。
 * 完全一致が見つからない場合は自動作成をあきらめ、エラーを返す（想定外の場所に新しいフォルダを
 * 作って既存の置き場所と混同・分散するより、作成できない方が安全なため）。
 */
/**
 * 全角英数字・記号（Ａ-Ｚ、０-９等）を半角に変換する。
 * I-PROの得意先名が全角英字表記（例：「ＮＥテック」）でも、Driveのフォルダ名は
 * 半角表記（「NEテック」）であることがあり、前後空白のtrimだけでは一致しなかった
 * （2026-09-07実例）。カタカナ・漢字・ひらがなはこの範囲に含まれないため影響しない。
 */
function toHalfWidthAscii_(str) {
  return String(str || '').replace(/[Ａ-Ｚａ-ｚ０-９！-～]/g, function (c) {
    return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
  });
}

function findExistingCompanyFolder_(companyName) {
  var target = String(companyName).trim();
  var targetNorm = toHalfWidthAscii_(target);
  var nameEsc = target.replace(/'/g, "\\'");
  var exact = driveFilesList_(
    "name = '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  if (exact.length === 0) {
    // 完全一致で見つからない場合、前後の余分な空白・全角半角の違いだけを無視して比較し直す
    // （findZubanFolder_と同じ対処。前方一致など緩い一致は事故の実例があるため避ける）。
    var candidates = driveFilesList_(
      "name contains '" + nameEsc + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    );
    exact = candidates.filter(function (f) { return toHalfWidthAscii_(String(f.name).trim()) === targetNorm; });
  }
  return exact.length > 0 ? exact[0] : null;
}

/** 得意先コードから得意先名を引く（「進捗状況照会」に得意先コード・得意先名が同じ行に揃っているため）。 */
function lookupTokuisakiName_(tokuisakiCode) {
  if (!tokuisakiCode) return null;
  var rows = findRowsInSpreadsheet_(IPRO_PROGRESS_SPREADSHEET_ID, '得意先コード', tokuisakiCode, 1);
  return rows.length > 0 ? (rows[0]['得意先名'] || null) : null;
}

/** 図番フォルダが無い場合に、既存の会社名フォルダの下へ新規作成を試みる。作れなければnullを返す。 */
function createZubanFolderIfCompanyKnown_(zuban) {
  var master = scanZubanMaster_(zuban);
  var tokuisakiName = lookupTokuisakiName_(master.tokuisaki);
  if (!tokuisakiName) return null;
  var companyFolderMeta = findExistingCompanyFolder_(tokuisakiName);
  if (!companyFolderMeta) return null;
  var companyFolder = DriveApp.getFolderById(companyFolderMeta.id);
  return companyFolder.createFolder(zuban);
}

/**
 * 図番フォルダ直下の写真サブフォルダを取得する（無ければ新規作成）。
 * 命名規則を「写真」から「{図番} 写真」に変更した（2026-09-08、ユーザー提案：複数の図番の
 * 写真フォルダを横断して見た時にどの図番のものか分かりやすくするため）。既存の旧名「写真」
 * フォルダも引き続き見つけて使う（renameExistingPhotoFoldersToZubanPrefixで一括リネームする
 * までの間、新しい命名のフォルダを重複して作らないように）。
 */
function findOrCreatePhotoFolder_(zubanFolder) {
  var newName = zubanFolder.getName() + ' 写真';
  var found = driveFilesList_(
    "(name = '" + newName.replace(/'/g, "\\'") + "' or name = '写真') and mimeType = 'application/vnd.google-apps.folder' and trashed = false and '" + zubanFolder.getId() + "' in parents"
  );
  if (found.length > 0) return DriveApp.getFolderById(found[0].id);
  return zubanFolder.createFolder(newName);
}

/**
 * 写真アップロード（③ツール配置メモ・⑤品質情報記録の写真添付欄）。
 * 図番フォルダ（検査記録／社名／図番／）配下の「{図番} 写真」サブフォルダに保存する。
 * 図番フォルダがまだ存在しない場合は、既存の会社名フォルダが見つかれば自動作成する
 * （createZubanFolderIfCompanyKnown_）。会社名フォルダ自体が見つからない場合はエラーを返す。
 * mimeType/filenameは呼び出し側の指定をそのまま使う汎用的な作りのため、写真（JPEG）だけでなく
 * PDFの添付にもそのまま対応できる（2026-09-14、index.html側の写真添付欄をPDF対応にした際に確認）。
 */
function uploadPhoto_(payload) {
  if (!payload.zuban || !payload.dataBase64) return { error: 'zuban and dataBase64 are required' };
  var zubanFolder = findZubanFolder_(payload.zuban);
  if (!zubanFolder) {
    zubanFolder = createZubanFolderIfCompanyKnown_(payload.zuban);
  }
  if (!zubanFolder) {
    return { error: 'この図番の検査記録フォルダが見つからず、自動作成もできませんでした（得意先が特定できないか、既存の会社名フォルダが見つかりません）。図番: ' + payload.zuban };
  }
  var photoFolder = findOrCreatePhotoFolder_(zubanFolder);

  var mimeType = payload.mimeType || 'image/jpeg';
  var bytes = Utilities.base64Decode(payload.dataBase64);
  var blob = Utilities.newBlob(bytes, mimeType, payload.filename || (Utilities.getUuid() + '.jpg'));
  var file = photoFolder.createFile(blob);
  return { url: file.getUrl() };
}

/**
 * 品質情報記録ログ（uploadPhoto_でアップロードした写真）の共有設定を一括で
 * 「リンクを知っていれば誰でも閲覧可」に変更する準備として、対象件数だけを確認する
 * （2026-10-31、検査記録ポータル側からサムネイル表示しようとすると「アクセスが拒否されました:
 * DriveApp」になる件への対応。検査記録ポータル側はこの写真の所有者ではないため共有設定を
 * 変更できず、所有者である西軽精機ナレッジ側のGASプロジェクトから実行する必要がある）。
 * 共有設定はまだ一切変更しない（ドライラン）。実行結果はログに出力される。
 */
function previewQualityPhotoSharing() {
  var result = processQualityPhotoSharing_(false);
  Logger.log('【プレビューのみ・共有設定は未変更】対象URL数: ' + result.totalUrls +
    ' / 変更が必要: ' + result.needsFixCount + ' / 既にリンク共有済み: ' + result.alreadyOkCount +
    ' / エラー: ' + result.errorCount);
  if (result.errors.length) Logger.log('エラー詳細:\n' + result.errors.join('\n'));
}

/**
 * 品質情報記録ログの写真URL全件の共有設定を実際に「リンクを知っていれば誰でも閲覧可」に変更する。
 * 共有範囲を広げる変更のため、実行前に必ずユーザーに確認すること。GASエディタで手動実行。
 */
function fixQualityPhotoSharing() {
  var result = processQualityPhotoSharing_(true);
  Logger.log('対象URL数: ' + result.totalUrls + ' / 変更: ' + result.fixedCount +
    ' / 既にリンク共有済み: ' + result.alreadyOkCount + ' / エラー: ' + result.errorCount);
  if (result.errors.length) Logger.log('エラー詳細:\n' + result.errors.join('\n'));
}

function processQualityPhotoSharing_(apply) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var result = { totalUrls: 0, needsFixCount: 0, fixedCount: 0, alreadyOkCount: 0, errorCount: 0, errors: [] };
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return result;

  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var photoCol = header.indexOf('写真URL');
  if (photoCol === -1) { result.errors.push('写真URL列が見つかりません'); result.errorCount++; return result; }

  var values = sheet.getRange(2, photoCol + 1, lastRow - 1, 1).getValues();
  values.forEach(function (row, idx) {
    var cell = row[0];
    if (!cell) return;
    String(cell).split('\n').map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (url) {
      result.totalUrls++;
      var m = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
      var fileId = m ? m[1] : null;
      if (!fileId) { result.errorCount++; result.errors.push('行' + (idx + 2) + ': IDを取り出せません: ' + url); return; }
      try {
        var file = DriveApp.getFileById(fileId);
        var access = file.getSharingAccess();
        if (access === DriveApp.Access.ANYONE_WITH_LINK || access === DriveApp.Access.ANYONE) {
          result.alreadyOkCount++;
        } else if (apply) {
          file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          result.fixedCount++;
        } else {
          result.needsFixCount++;
        }
      } catch (e) {
        result.errorCount++;
        result.errors.push('行' + (idx + 2) + ': ' + fileId + ' - ' + e.message);
      }
    });
  });
  return result;
}

/**
 * ocrToolLayout_のプロンプトで使う閉じた選択肢一覧。index.html側のCATEGORY_LIST／
 * SUBTYPES_BY_CATEGORY／mountのoptionsと完全一致させること（値を変えたら両方直す）。
 * 表記ゆれのままだと、アプリの選択式欄（工具種類・工具種類詳細・取付方式）に自動で
 * プリセットされず、読み取り結果が生かせなくなるため一致させる意味が大きい
 * （2026-09-14、入力項目が増えたのにOCRが対応していなかったため追加）。
 */
var OCR_TOOL_CATEGORY_LIST_ = [
  '突切', '前挽き', '後挽き', '外径溝', '内径溝', '端面溝', '外径ネジ', '内径ネジ', 'スレッドミル', '内径',
  'シェーパー', 'エンドミル', '面取カッター', 'スリ割カッター', 'センタードリル', 'スポットドリル', 'ドリル',
  'タップ', 'リーマー', '特殊工具', '転造ローレット', '切削ローレット', 'バリ取りツール'
];
var OCR_SUBTYPES_BY_CATEGORY_ = {
  '内径': ['内径ボーリング', '内径引き', '内径端面溝'],
  'エンドミル': ['スクエアエンドミル', 'ボールエンドミル', 'ラジアスエンドミル', 'Ｖカットエンドミル', 'ラフィングエンドミル', 'テーパーエンドミル'],
  'ドリル': ['ソリッドドリル', 'チップ交換式ドリル', 'ヘッド交換式ドリル'],
  '特殊工具': ['内径特殊', '外径特殊']
};
var OCR_MOUNT_LIST_ = ['シングル', 'ダブル', 'トリプル', '回転', 'クロス', '傾斜', 'クシ歯', 'B軸'];

/**
 * ④紙の取込確認：ツールレイアウト表（手書き含む）の写真をGemini APIに送り、
 * ③ツール配置画面の編集データと同じ形（正面/背面/サイクルチャック径・工具リスト・変更履歴メモ等）で
 * 読み取り結果を返す（2026-08-31、実データでのパイロットテストを経て導入。2026-09-14、工具種類詳細・
 * 主軸・取付方式・突切の方向/刃形・プログラム番号(サブ)等、後から増えた項目を読み取り対象に追加）。
 * この時点ではDB・図番インデックスへは一切書き込まない。返した内容は必ずアプリ側で人が
 * 原本の写真と1件ずつ照合してから、既存のsaveToolPositions/postToolMemoで保存する。
 * パイロットテストで判明した既知の限界：型番・数値は概ね高精度だが、まれに1桁程度の誤読が
 * 起こりうる（例:"#6713"→"#67B"、"φ1.53"→"φ1.55"）。この確認ステップは省略しないこと。
 */
function ocrToolLayout_(payload) {
  var imageList = payload.imageBase64List || (payload.imageBase64 ? [payload.imageBase64] : []);
  if (!imageList.length) return { error: 'imageBase64List is required' };

  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) return { error: 'GEMINI_API_KEYが設定されていません（GASエディタの「プロジェクトの設定」→「スクリプト プロパティ」で設定してください）' };

  var multiNote = imageList.length > 1
    ? '写真は同じツールレイアウト表の表裏・複数ページの可能性があります。全ての写真の内容を1件の結果に統合し、' +
      'positionsが写真間で重複しないようにしてください（同じTナンバーが別の写真に写っている場合は1件にまとめてください）。\n\n'
    : '';

  var prompt = multiNote +
    'これは工場のNCツールレイアウト表（手書き含む）の写真です。以下の項目をできるだけ正確に読み取り、' +
    '指定したJSON形式のみで出力してください（説明文やコードフェンスは不要です）。読めない・自信がない場合は' +
    '値に"?"を含めてください。数字・型番は特に注意して1文字ずつ確認してください。\n\n' +
    '{\n' +
    '  "zuban": "図番",\n' +
    '  "hinmei": "品名",\n' +
    '  "frontChuck": "正面チャック(GB)径",\n' +
    '  "backChuck": "背面チャック径",\n' +
    '  "cycleTime": "サイクルタイム",\n' +
    '  "toolStorage": "専用ツール保管（有/無など）",\n' +
    '  "forwardPosition": "前進端位置",\n' +
    '  "programNumber": "プログラム番号（メイン）",\n' +
    '  "programNumberSub": "プログラム番号（サブ。複数ある場合は改行区切りで全て書く）",\n' +
    '  "positions": [ {\n' +
    '    "column": "front",\n' +
    '    "tNumber": "Tナンバー",\n' +
    '    "offsetNo": "オフセットNo.（工具補正番号。Tナンバーと同じ数字の場合も、書かれていればそのまま書く）",\n' +
    '    "category": "工具種類（下記一覧から紙面の表記に最も近いものを1つ選ぶ）",\n' +
    '    "subCategory": "工具種類の詳細（下記参照。対象4種類の工具種類の時だけ意味を持つ）",\n' +
    '    "detail": "詳細情報（型番・寸法等、工具種類に当てはまらない補足）",\n' +
    '    "shift": "シフト（工具のオフセット量・ズレ量）",\n' +
    '    "maker": "工具メーカー名",\n' +
    '    "partNumber": "工具の品番",\n' +
    '    "spindle": "主軸（正面/背面のどちらかが紙面に明記されている場合のみ）",\n' +
    '    "mount": "取付方式（下記一覧から紙面の表記に最も近いものを1つ選ぶ）",\n' +
    '    "mountPosition": "取付位置（上側/下側。取付方式がダブルの行でだけ意味を持つ）",\n' +
    '    "yAxis": "Y軸位置（Y-/Y0/Y+。取付方式がダブル・トリプルの行でだけ意味を持つ）",\n' +
    '    "coolantType": "クーラント種別（高圧/中圧のどちらかが紙面に明記されている場合のみ）",\n' +
    '    "mCode": "Mコード（クーラント等のMコード指定。数字のみで書かれていても先頭にMを付けて出力する）",\n' +
    '    "cutoffDirection": "方向（右/左。工具種類が突切の行でだけ意味を持つ）",\n' +
    '    "cutoffBladeType": "刃形（N/勝手付。工具種類が突切の行でだけ意味を持つ）"\n' +
    '  } ],\n' +
    '  "memo": "上部の変更履歴メモを可能な限りそのまま書き起こしたもの"\n' +
    '}\n\n' +
    'positionsのcolumnは、表の3列（正面チャック径の列はfront、背面チャック径の列はback、右端のサイクルタイムの列はcycle）に' +
    '対応させ、上から並んでいる順番のまま出力してください。\n' +
    'category（工具種類）は次の一覧から紙面の表記に最も近いものを1つ選んでください（一覧はアプリ側の選択候補と完全一致させる' +
    '必要があるため、表記ゆれがあっても最も近いものに寄せること）：' + OCR_TOOL_CATEGORY_LIST_.join('/') + '。' +
    '一覧のどれにも当てはまらない場合のみ、紙面の表記をそのまま書いてください。\n' +
    'subCategory（工具種類の詳細）は、categoryの値に応じて次から選んでください（それ以外のcategoryでは空文字）：' +
    Object.keys(OCR_SUBTYPES_BY_CATEGORY_).map(function (c) {
      return 'category=「' + c + '」の場合は[' + OCR_SUBTYPES_BY_CATEGORY_[c].join('/') + ']';
    }).join('、') + '。\n' +
    'mount（取付方式）は次の一覧から選んでください：' + OCR_MOUNT_LIST_.join('/') + '。\n' +
    'category/subCategory/detail/shift/maker/partNumber/spindle/mount/mountPosition/yAxis/coolantType/mCode/' +
    'cutoffDirection/cutoffBladeType/offsetNo/programNumber/programNumberSubは、紙面にその情報が明記されている' +
    '場合のみ埋め、書かれていない・読み取れない・その行の工具種類に当てはまらない項目は空文字にしてください' +
    '（無理に推測しない）。';

  var parts = [{ text: prompt }];
  imageList.forEach(function (base64) {
    parts.push({ inline_data: { mime_type: payload.mimeType || 'image/jpeg', data: base64 } });
  });

  var resp;
  try {
    resp = UrlFetchApp.fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_MODEL + ':generateContent?key=' + apiKey,
      {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({
          contents: [{ parts: parts }]
        }),
        muteHttpExceptions: true
      }
    );
  } catch (e) {
    return { error: 'Gemini APIへの通信に失敗しました: ' + e };
  }

  var code = resp.getResponseCode();
  if (code !== 200) {
    return { error: 'Gemini APIエラー(' + code + '): ' + resp.getContentText().substring(0, 300) };
  }

  var json;
  try {
    json = JSON.parse(resp.getContentText());
  } catch (e) {
    return { error: 'Gemini応答の解析に失敗しました' };
  }

  var text = json.candidates && json.candidates[0] && json.candidates[0].content &&
    json.candidates[0].content.parts && json.candidates[0].content.parts[0] &&
    json.candidates[0].content.parts[0].text;
  if (!text) return { error: 'Gemini応答が空でした（画像が不鮮明・読み取り不能の可能性）' };

  var jsonText = text.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```\s*$/, '').trim();
  var parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (e) {
    return { error: '読み取り結果の解析に失敗しました: ' + e };
  }

  return { ok: true, data: parsed };
}

/**
 * 段取りメモ・手順書のような自由形式の手書き文書を、構造化せずそのままテキストに書き起こす
 * （2026-09-05追加）。ocrToolLayout_はT番ごとの表構造を前提にしたJSON出力だが、
 * 番号付き手順・矢印・注意書きが中心の手書きメモはその構造に当てはまらないため、
 * ツール配置メモの自由入力欄にそのまま入れられるプレーンテキストとして書き起こす専用関数を分けた。
 */
function ocrFreeMemo_(payload) {
  var imageList = payload.imageBase64List || (payload.imageBase64 ? [payload.imageBase64] : []);
  if (!imageList.length) return { error: 'imageBase64List is required' };

  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) return { error: 'GEMINI_API_KEYが設定されていません（GASエディタの「プロジェクトの設定」→「スクリプト プロパティ」で設定してください）' };

  var multiNote = imageList.length > 1
    ? '写真は同じメモの複数枚（続き・別ページ等）の可能性があります。全ての写真の内容を読み取り順につなげて1つの文章として出力してください。\n\n'
    : '';

  var prompt = multiNote +
    'これは工場の加工手順・段取りに関する手書きメモの写真です。表形式に無理に当てはめず、書かれている内容を' +
    'できるだけそのまま文字起こししてください。箇条書き・丸数字（①②③等）・矢印による手順の流れなど、' +
    '元のメモの構造が伝わるように改行やインデントを使って構いません。読めない・自信がない文字は「?」にしてください。' +
    '説明文やコードフェンス、前置きは付けず、書き起こしたテキストのみを出力してください。';

  var parts = [{ text: prompt }];
  imageList.forEach(function (base64) {
    parts.push({ inline_data: { mime_type: payload.mimeType || 'image/jpeg', data: base64 } });
  });

  var resp;
  try {
    resp = UrlFetchApp.fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_MODEL + ':generateContent?key=' + apiKey,
      {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ contents: [{ parts: parts }] }),
        muteHttpExceptions: true
      }
    );
  } catch (e) {
    return { error: 'Gemini APIへの通信に失敗しました: ' + e };
  }

  var code = resp.getResponseCode();
  if (code !== 200) {
    return { error: 'Gemini APIエラー(' + code + '): ' + resp.getContentText().substring(0, 300) };
  }

  var json;
  try {
    json = JSON.parse(resp.getContentText());
  } catch (e) {
    return { error: 'Gemini応答の解析に失敗しました' };
  }

  var text = json.candidates && json.candidates[0] && json.candidates[0].content &&
    json.candidates[0].content.parts && json.candidates[0].content.parts[0] &&
    json.candidates[0].content.parts[0].text;
  if (!text) return { error: 'Gemini応答が空でした（画像が不鮮明・読み取り不能の可能性）' };

  return { ok: true, text: text.trim() };
}

/**
 * 図番インデックスを最新化する（2026-08-30追加）。時間主導トリガーから1日1回呼ばれる想定。
 * 全件スキャンではなく、既にインデックス済みの図番だけを再チェックする
 * （新規に検索されたことのない図番はここでは追加しない。初回スキャン時に自動でインデックスされるため）。
 * 例えば「1回目の検査時点では検査記録フォルダ・品質情報が無かったが、後から作成された」ケースも、
 * この再チェックで拾われて図番インデックスに反映される。
 *
 * GASの実行時間制限（6分）に収まるよう、時間切れなら1分後に自身を再実行して続きから再開する
 * （seedZubanIndexと同じ仕組み）。図番インデックスの件数が多い場合、1日の実行だけでは
 * 全件を再チェックしきれないことがあるが、続きは翌日の実行が同じ再開ロジックで拾う。
 * 完全に再チェックし終えたら、続けてchainSeedZubanIndex_経由でseedZubanIndexを実行する
 * （新規図番の索引化。2つを同時に走らせず、この順で連結することで所要時間を短くしている）。
 * setupDailyIndexTriggerを1回実行してトリガー登録すること。
 */
function refreshZubanIndex() {
  var startTime = Date.now();
  var maxRunMs = 5 * 60 * 1000;
  var props = PropertiesService.getScriptProperties();

  // 前回、時間切れで自分自身を再実行するために予約した一時トリガー（今動いているのでもう不要）だけを消す。
  // 毎日3時台に実行される本来のトリガーはハンドラー名が同じでも別トリガーなので、これでは消えない。
  deleteTriggerById_(props.getProperty('refreshZubanIndexContinuationTriggerId'));
  props.deleteProperty('refreshZubanIndexContinuationTriggerId');

  var zubanSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
  if (!zubanSheet || zubanSheet.getLastRow() < 2) {
    Logger.log('図番インデックスは空のため、更新対象なし');
    chainSeedZubanIndex_();
    return;
  }
  var header = zubanSheet.getRange(1, 1, 1, zubanSheet.getLastColumn()).getValues()[0];
  var zubanCol = requireColumnIndex_(header, '図番');
  var rows = zubanSheet.getDataRange().getValues();

  var cursor = Number(props.getProperty('refreshZubanIndexCursor') || '1');
  if (cursor < 1 || cursor >= rows.length) cursor = 1; // 前回で最後まで終わっていたら最初の行から

  var refreshed = 0;
  var i;
  for (i = cursor; i < rows.length; i++) {
    if (Date.now() - startTime > maxRunMs) break;
    var zuban = rows[i][zubanCol];
    if (!zuban) continue;
    try {
      refreshOneZuban_(zuban);
      refreshed++;
    } catch (e) {
      // Drive APIの一時的なエラー等で1件失敗しても、処理全体を止めず次に進む（2026-08-30）。
      // 失敗した図番はここではスキップされるが、次回の全体再実行時に改めて対象になる。
      Logger.log('図番「' + zuban + '」の更新中にエラー（スキップして続行）: ' + e);
    }
  }

  if (i < rows.length) {
    props.setProperty('refreshZubanIndexCursor', String(i));
    var t = ScriptApp.newTrigger('refreshZubanIndex').timeBased().after(60 * 1000).create();
    props.setProperty('refreshZubanIndexContinuationTriggerId', t.getUniqueId());
    Logger.log('実行時間の上限のため中断（今回' + refreshed + '件更新、' + i + '/' + (rows.length - 1) + '。1分後に自動で続きを実行します）');
    return;
  }

  props.deleteProperty('refreshZubanIndexCursor');
  Logger.log('図番インデックス更新完了: ' + refreshed + '件（全' + (rows.length - 1) + '件）');

  // 続けてseedZubanIndex（新規図番の索引化）を実行する。固定時刻の別トリガーにせず、
  // refreshZubanIndexの完了直後につなげることで、2つが同時に走ってDrive/I-PROへの
  // 負荷が競合するのを避け、全体の所要時間を短くする（ユーザー指摘、2026-08-30）。
  chainSeedZubanIndex_();
}

/** refreshZubanIndexの完了直後にseedZubanIndexを実行する一時トリガーを予約する。 */
function chainSeedZubanIndex_() {
  var props = PropertiesService.getScriptProperties();
  deleteTriggerById_(props.getProperty('seedZubanIndexContinuationTriggerId'));
  var t = ScriptApp.newTrigger('seedZubanIndex').timeBased().after(30 * 1000).create();
  props.setProperty('seedZubanIndexContinuationTriggerId', t.getUniqueId());
}

/** 指定した図番1件分を、インデックスを使わずライブスキャンして図番インデックスを上書きする。 */
function refreshOneZuban_(zuban) {
  var master = scanZubanMaster_(zuban);
  var scanned = scanPastTroubleFiles_(zuban, master.tokuisaki);
  // 同名フォルダが複数あり得意先名でも自動判別できない場合は、先頭を勝手に確定させて誤った
  // URLをキャッシュしてしまわないよう、自動判別できた場合のみURLを書き込む（空欄のままにする）。
  // ※検査記録フォルダURL列自体は「検査記録フォルダを開く」ボタン（2026-11-14削除）が参照していた
  // もので、現在はこの列を読む機能が無い。シート互換性のため列・書き込みはそのまま残してある。
  var folderResult = findZubanFolderCandidates_(zuban, master.tokuisaki);
  var folderUrl = folderResult.resolved ? DriveApp.getFolderById(folderResult.resolved.id).getUrl() : '';
  upsertZubanIndex_(zuban, {
    '品名': master.hinmei || '',
    '得意先コード': master.tokuisaki || '',
    '検査記録フォルダURL': folderUrl,
    '品質情報リンク': JSON.stringify(scanned.qi),
    '改善計画書リンク': JSON.stringify(scanned.fk),
    '親フォルダ名': scanned.parentName || ''
  });
  invalidateZubanCache_(zuban); // zubanInfoの5分キャッシュも合わせて破棄し、更新をすぐ反映させる
}

/** 図番インデックスの毎日自動更新トリガーを登録する。GASエディタで1回だけ手動実行すること。 */
function setupDailyIndexTrigger() {
  // refreshZubanIndexだけを固定時刻（深夜0時台）で毎日実行する。完了したらrefreshZubanIndex自身が
  // 続けてseedZubanIndexを実行する（chainSeedZubanIndex_）ため、seedZubanIndex用の固定時刻トリガーは
  // 別途登録しない（2つを同時に走らせて所要時間が伸びるのを防ぐため、2026-08-30変更）。
  // 開始を深夜0時に早めたのも、勤務開始時間までに確実に終わらせるため（ユーザー指摘、2026-08-30）。
  deleteTriggersByHandler_('refreshZubanIndex');
  deleteTriggersByHandler_('seedZubanIndex');
  ScriptApp.newTrigger('refreshZubanIndex')
    .timeBased()
    .everyDays(1)
    .atHour(0)
    .create();

  Logger.log('毎日0時台にrefreshZubanIndexを実行するトリガーを登録しました（完了後、自動でseedZubanIndexが続けて実行されます）');
}

/**
 * 図番インデックスを事前に一括で埋める（2026-08-30追加、ユーザー提案）。
 * 「進捗状況照会」に載っている図番（＝I-PROに実在する図番の全量）のうち、まだ図番インデックスに
 * 無いものを順番に検索し、検査記録フォルダ・品質情報・改善計画書が実在するかを調べて記録する。
 * これにより、初めてスキャンされる図番でも即座に結果を返せるようになる。
 *
 * GASの実行時間制限（6分）があるため、件数が多いと1回では終わらないことがある。
 * その場合は1分後に自分自身を再実行するトリガーを自動登録するので、GASエディタで1回実行すれば、
 * あとは放置で完了する。完了すると実行ログに「事前作成が完了しました」と出る。
 * 通常はrefreshZubanIndexの完了直後にchainSeedZubanIndex_経由で自動的に呼ばれる
 * （setupDailyIndexTriggerで登録される固定時刻トリガーはrefreshZubanIndexのみ）。
 */
function seedZubanIndex() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('seedZubanIndexPaused') === 'true') {
    Logger.log('seedZubanIndexPaused中のため何もせず終了します（resumeSeedZubanIndex()で再開）');
    return;
  }

  var startTime = Date.now();
  var maxRunMs = 5 * 60 * 1000;

  // 前回、時間切れで自分自身を再実行するために予約した一時トリガー（今動いているのでもう不要）だけを消す。
  // 毎日4時台に実行される本来のトリガーはハンドラー名が同じでも別トリガーなので、これでは消えない。
  deleteTriggerById_(props.getProperty('seedZubanIndexContinuationTriggerId'));
  props.deleteProperty('seedZubanIndexContinuationTriggerId');

  var allZubans = listAllKnownZubans_();
  var already = loadIndexedZubanSet_(); // 図番インデックスを1回だけ読み込んでSetにする（毎回全件チェックしても軽い）

  var processed = 0;
  var skipped = 0;
  var remaining = 0;
  var errored = 0;
  for (var i = 0; i < allZubans.length; i++) {
    var zuban = allZubans[i];
    var key = numericZubanKey_(zuban);
    if (already[key]) { skipped++; continue; }
    if (Date.now() - startTime > maxRunMs) { remaining++; continue; } // 時間切れ後は件数だけ数える
    try {
      refreshOneZuban_(zuban);
      already[key] = true;
      processed++;
    } catch (e) {
      // Drive APIの一時的なエラー（"Empty response"等）で処理全体が止まり、次の自動継続の
      // 予約すらされなくなる不具合があったため（2026-08-30）、1件のエラーで全体を巻き込まない
      // ようにする。already[key]は立てないので、次回の実行で自動的に再試行される。
      errored++;
      Logger.log('図番「' + zuban + '」の処理中にエラー（次回再試行します）: ' + e);
    }
  }

  if (remaining > 0) {
    var t = ScriptApp.newTrigger('seedZubanIndex').timeBased().after(60 * 1000).create();
    props.setProperty('seedZubanIndexContinuationTriggerId', t.getUniqueId());
    Logger.log('実行時間の上限のため中断（今回' + processed + '件処理、エラー' + errored + '件、残り約' + remaining + '件。1分後に自動で続きを実行します）');
    return;
  }

  if (errored > 0) {
    var t2 = ScriptApp.newTrigger('seedZubanIndex').timeBased().after(60 * 1000).create();
    props.setProperty('seedZubanIndexContinuationTriggerId', t2.getUniqueId());
    Logger.log('今回新規' + processed + '件、エラー' + errored + '件（1分後に再試行します）、既存スキップ' + skipped + '件、全' + allZubans.length + '件');
    return;
  }

  Logger.log('図番インデックスの事前作成が完了しました（今回新規' + processed + '件、既存スキップ' + skipped + '件、全' + allZubans.length + '件）');
}

/**
 * seedZubanIndexを一時停止する（2026-08-30、重複行の急増に対する応急処置）。
 * 予約済みの継続トリガーを削除し、以後seedZubanIndexが呼ばれても即座に終了するフラグを立てる。
 * GASエディタで手動実行。再開はresumeSeedZubanIndex()。
 */
function pauseSeedZubanIndex() {
  var props = PropertiesService.getScriptProperties();
  props.setProperty('seedZubanIndexPaused', 'true');
  deleteTriggerById_(props.getProperty('seedZubanIndexContinuationTriggerId'));
  props.deleteProperty('seedZubanIndexContinuationTriggerId');
  deleteTriggersByHandler_('seedZubanIndex'); // seedZubanIndex専用の固定時刻トリガーは存在しないため、これで全て消して問題ない
  Logger.log('seedZubanIndexを一時停止しました。再開はresumeSeedZubanIndex()を実行してください。');
}

/** pauseSeedZubanIndex()で立てた一時停止フラグを解除する。GASエディタで手動実行。 */
function resumeSeedZubanIndex() {
  PropertiesService.getScriptProperties().deleteProperty('seedZubanIndexPaused');
  Logger.log('一時停止を解除しました。次はrefreshZubanIndexの完了時か、seedZubanIndexを手動実行した時に動きます。');
}

/**
 * 図番インデックスの重複行を整理する（2026-08-30、進捗状況照会の10分更新による0落ち混在で
 * 発生した大量重複行への対処）。numericZubanKey_で数字だけの図番の0落ちを吸収した上で
 * グループ化し、同じ図番のグループは一番更新日時が新しい行だけを残して他を削除する。
 * GASエディタで手動実行。完了後にresumeSeedZubanIndex()で再開すること。
 */
function dedupeZubanIndex() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
  var values = sheet.getDataRange().getValues();
  var header = values[0];
  var col = header.indexOf('図番');
  var updatedCol = header.indexOf('更新日時');

  // ヘッダー行が壊れている（A1が「図番」ではない等）と、後続の処理が「0件」で静かに
  // 終わってしまい原因が分かりにくいため、先に明示的にエラーを出す（2026-09-05、実際にA1セルの
  // 内容が誤って「F」になっており、この関数もupsertZubanIndex_等の既存行検索も軒並み機能せず、
  // 毎回新規行が追加され続けて32時間で3800行超に急増する事故が発生したことを受けて追加）。
  if (col === -1 || updatedCol === -1) {
    Logger.log('エラー: ヘッダー行に「図番」または「更新日時」列が見つかりません。A1セル等が書き換わっていないか確認してください。header=' + JSON.stringify(header));
    return;
  }

  var groups = {}; // numericZubanKey_ -> values配列上のindexのリスト
  var order = []; // 初出順（groups.keys()の順序をそのまま使うと処理系依存になるため明示的に保持）
  for (var i = 1; i < values.length; i++) {
    var raw = values[i][col];
    if (!raw) continue;
    var key = numericZubanKey_(raw);
    if (!groups[key]) { groups[key] = []; order.push(key); }
    groups[key].push(i);
  }

  // 1行ずつdeleteRowするとGASの実行時間制限（6分）に収まらない規模になり得るため
  // （実際に今回3800行超の重複が発生した）、生き残る行だけをまとめて書き戻し、
  // 末尾の余った行を1回のdeleteRowsでまとめて削除する方式に変更（2026-09-05）。
  var removedCount = 0;
  var survivorRows = order.map(function (key) {
    var idxList = groups[key];
    if (idxList.length > 1) {
      idxList.sort(function (a, b) {
        var da = values[a][updatedCol] ? new Date(values[a][updatedCol]).getTime() : 0;
        var db = values[b][updatedCol] ? new Date(values[b][updatedCol]).getTime() : 0;
        return db - da; // 新しい順を先頭に
      });
      removedCount += idxList.length - 1;
    }
    return values[idxList[0]];
  });

  if (survivorRows.length > 0) {
    sheet.getRange(2, 1, survivorRows.length, header.length).setValues(survivorRows);
  }
  var excessStart = survivorRows.length + 2;
  var lastRow = sheet.getLastRow();
  if (lastRow >= excessStart) {
    sheet.deleteRows(excessStart, lastRow - excessStart + 1);
  }

  Logger.log('図番インデックスの重複整理が完了しました。削除' + removedCount + '行（統合後の図番数: ' + order.length + '）');
}

/**
 * 「進捗状況照会」の全タブから、数字だけの図番のうち0埋め（先頭に0が付く）表記を集めて、
 * numericZubanKey_ → 正しい0埋め表記、の対応表を作る（2026-09-07追加）。
 * I-PRO側の同期処理（sync.py）の書き込みモード修正（RAW化）後に同期された行は0埋めが
 * テキストとして保持されているため、これを「正しい図番」の拠り所として使う。
 * 桁数が長い（＝0埋めされている）表記だけを採用し、0落ちした表記は無視する。
 */
function buildZubanPaddingMap_() {
  var ss = SpreadsheetApp.openById(IPRO_PROGRESS_SPREADSHEET_ID);
  var map = {};
  ss.getSheets().forEach(function (sheet) {
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return;
    var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var col = header.indexOf('品番(図番)');
    if (col === -1) col = header.indexOf('品番(図番）');
    if (col === -1) return;
    var values = sheet.getRange(2, col + 1, lastRow - 1, 1).getValues();
    values.forEach(function (row) {
      var z = stripZubanPrefix_(row[0]);
      if (!z) return;
      var key = numericZubanKey_(z);
      if (!/^\d+$/.test(key)) return; // 数字だけの図番のみ対象（ハイフン等を含む図番は0落ちの心配が無い）
      if (z.length > key.length && (!map[key] || z.length > map[key].length)) {
        map[key] = z; // 先頭0付きの表記だけを正解として採用する
      }
    });
  });
  return map;
}

/**
 * 図番の0落ち（数字だけの図番で先頭の0が消えた表記）を一括修正するための下調べ（2026-09-07追加）。
 * 対象：図番インデックス・製番インデックス・品質情報記録ログ・ツール配置メモ・
 * ツール配置ポジション・出荷仕様の「図番」列。実際の書き換えは行わず、
 * 「図番0埋め修正プレビュー」タブに変更予定の一覧を出すだけ。内容を確認したら
 * applyZubanPaddingRepair()を実行して実際に反映すること。
 */
function previewZubanPaddingRepair() {
  var map = buildZubanPaddingMap_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var previewSheet = ss.getSheetByName('図番0埋め修正プレビュー');
  if (!previewSheet) previewSheet = ss.insertSheet('図番0埋め修正プレビュー');
  previewSheet.clear();
  // C列・D列（現在の図番・修正後の図番）をテキスト形式に固定してから書き込む。
  // これをしないと、このプレビューシート自体への書き込み時にSheetsが数字だけの図番を
  // 数値と解釈し直し、0埋めがまた消えてしまう（まさに今回直そうとしている現象と同じ、
  // 2026-09-07にユーザー確認のプレビューで実際に発生・発覚）。
  previewSheet.getRange(1, 3, previewSheet.getMaxRows(), 2).setNumberFormat('@');
  previewSheet.getRange(1, 1, 1, 4).setValues([['シート名', '行番号', '現在の図番', '修正後の図番']]);

  var targets = [SHEET_ZUBAN_INDEX, SHEET_SEIBAN_INDEX, SHEET_QUALITY_LOG, SHEET_TOOL_MEMO, SHEET_TOOL_POSITIONS, SHEET_SHIPPING_SPEC];
  var outRows = [];
  targets.forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet || sheet.getLastRow() < 2) return;
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var col = header.indexOf('図番');
    if (col === -1) return;
    var values = sheet.getRange(2, col + 1, sheet.getLastRow() - 1, 1).getValues();
    values.forEach(function (row, idx) {
      var current = String(row[0] || '');
      if (!current || !/^\d+$/.test(current)) return; // 0落ちの可能性があるのは数字だけの図番のみ
      var corrected = map[current];
      if (corrected && corrected !== current) {
        outRows.push([sheetName, idx + 2, current, corrected]);
      }
    });
  });

  if (outRows.length > 0) previewSheet.getRange(2, 1, outRows.length, 4).setValues(outRows);
  Logger.log('プレビュー作成完了: ' + outRows.length + '件。「図番0埋め修正プレビュー」タブを確認し、' +
    '問題なければapplyZubanPaddingRepair()を実行してください。');
}

/**
 * previewZubanPaddingRepair()で作成したプレビューをもとに、実際に図番列を書き換える（2026-09-07追加）。
 * 書き換え後は今後また数値化されないよう該当列をテキスト形式（@）に固定する。
 * 図番インデックスは書き換えにより同じ図番の行が複数できる可能性があるため、
 * 続けて既存のdedupeZubanIndex()で統合する。
 */
function applyZubanPaddingRepair() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var previewSheet = ss.getSheetByName('図番0埋め修正プレビュー');
  if (!previewSheet || previewSheet.getLastRow() < 2) {
    Logger.log('プレビューが無いか空です。先にpreviewZubanPaddingRepair()を実行してください。');
    return;
  }
  var rows = previewSheet.getRange(2, 1, previewSheet.getLastRow() - 1, 4).getValues();
  var bySheet = {};
  rows.forEach(function (r) {
    var sheetName = r[0], rowNum = r[1], corrected = r[3];
    if (!sheetName) return;
    if (!bySheet[sheetName]) bySheet[sheetName] = [];
    bySheet[sheetName].push({ rowNum: rowNum, corrected: String(corrected) });
  });

  var updated = 0;
  Object.keys(bySheet).forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var col = header.indexOf('図番');
    if (col === -1) return;
    sheet.getRange(2, col + 1, sheet.getLastRow() - 1, 1).setNumberFormat('@');
    bySheet[sheetName].forEach(function (item) {
      sheet.getRange(item.rowNum, col + 1).setValue(item.corrected);
      updated++;
    });
  });

  Logger.log('図番の0埋め修正が完了しました: ' + updated + '件');
  Logger.log('図番インデックスの重複整理を実行します（同じ図番が複数行になっている場合に統合）...');
  dedupeZubanIndex();
}

/**
 * 図番インデックスに既にある図番を、Setとして1回で読み込む（seedZubanIndexの高速化用）。
 * numericZubanKey_で正規化したキーを使うことで、数字だけの図番の0落ち表記ゆれがあっても
 * 「既にインデックス済み」と正しく判定できるようにしている（2026-08-30）。
 */
function loadIndexedZubanSet_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
  var set = {};
  if (!sheet || sheet.getLastRow() < 2) return set;
  var values = sheet.getDataRange().getValues();
  var header = values[0];
  var col = requireColumnIndex_(header, '図番');
  for (var i = 1; i < values.length; i++) {
    if (values[i][col]) set[numericZubanKey_(values[i][col])] = true;
  }
  return set;
}

/** ハンドラー名が一致するトリガーを全部削除する。setupDailyIndexTriggerでの再登録（意図的な全消し）専用。 */
function deleteTriggersByHandler_(handlerName) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === handlerName) ScriptApp.deleteTrigger(t);
  });
}

/**
 * 特定の1つのトリガーだけをユニークIDで削除する。seedZubanIndex/refreshZubanIndexの自己再実行用の
 * 一時トリガーを消す際に使う（deleteTriggersByHandler_だとハンドラー名が同じ毎日実行トリガーまで
 * 巻き込んで消してしまうため、こちらを使う必要がある）。
 */
function deleteTriggerById_(id) {
  if (!id) return;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getUniqueId() === id) ScriptApp.deleteTrigger(t);
  });
}

/**
 * 「進捗状況照会」の全タブから「品番(図番)」列の値を重複なく集める（＝実在する図番の一覧）。
 * numericZubanKey_でのdedupにより、数字だけの図番が0落ち表記で複数回現れても1件に収まる。
 */
function listAllKnownZubans_() {
  var ss = SpreadsheetApp.openById(IPRO_PROGRESS_SPREADSHEET_ID);
  var seen = {};
  var out = [];
  ss.getSheets().forEach(function (sheet) {
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return;
    var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var col = header.indexOf('品番(図番)');
    if (col === -1) col = header.indexOf('品番(図番）');
    if (col === -1) return;
    var values = sheet.getRange(2, col + 1, lastRow - 1, 1).getValues();
    values.forEach(function (row) {
      var z = stripZubanPrefix_(row[0]);
      var key = numericZubanKey_(z);
      if (z && !seen[key]) { seen[key] = true; out.push(z); }
    });
  });
  return out;
}

/**
 * 既存「{図番} 品質情報」スプレッドシートの品質情報記録ログへの一括移行（2026-08-30）。
 *
 * 対象ファイルの構造（実データ十数件で確認済み）：
 *   1シート目に「得意先／図番／品名」のラベル付きヘッダーと、その下に自由記述の本文が続く。
 *   本文は1件のみのシートもあれば、複数の日付の記録が同じ領域に蓄積されているシートもあり、
 *   日付書式も統一されていない（"2026/08/27" "2026.8.21" "'25.04.04" など）。
 *   → 日付らしき文字列で始まるセルが見つかった場合のみ、そこを区切りとして複数エントリーに
 *     分割する（QUALITY_INFO_DATE_RE_）。見つからなければ全体を1件として扱う（ユーザー合意、2026-08-30）。
 *   写真はセル上配置の画像（OverGridImage）としてtypically 1〜4枚埋め込まれているが、
 *   Apps ScriptのOverGridImageにはgetBlob()が無くバイトを直接取得できないため、
 *   スプレッドシートをxlsx形式でエクスポートし、Utilities.unzip()でxl/media/配下から
 *   画像ファイルそのものを取り出す方式を採る（実データで動作確認済み）。
 *   日付エントリーごとの写真の対応付けはできないため、抽出した写真は全て最後（最新）の
 *   エントリーにのみ紐づける（ユーザー合意）。
 *
 * 実行順序：
 *   1. addMigrationSourceColumn() を1回手動実行（「移行元ファイルID」列を追加）
 *   2. previewMigrateQualityInfo() を実行 → 「移行プレビュー」タブで図番・ランク・本文・写真枚数を確認
 *   3. 問題なければ runMigrateQualityInfo() を実行 → 品質情報記録ログへ実際に登録（共有フラグtrue）
 * いずれもGASの6分制限に収まらない場合は1分後に自動で自分自身を再実行し、続きから再開する
 * （refreshZubanIndex/seedZubanIndexと同じ自己再実行の仕組み）。runMigrateQualityInfoは
 * 「移行元ファイルID」列で処理済みファイルを判定するため、再実行しても重複登録されない。
 */
var QUALITY_INFO_LABEL_TOKENS_ = ['品質情報', '外観ランク', '得意先', '図番', '品名'];
var QUALITY_INFO_RANK_VALUES_ = ['A', 'B', 'C', 'D', 'E'];
var QUALITY_INFO_DATE_RE_ = /^[\s　・\-◆●○□■]*'?(\d{2,4})[.\/](\d{1,2})[.\/](\d{1,2})/;

/**
 * SHEET_ZUBAN_INDEXに「親フォルダ名」列を追加する（既存シート用、初回のみ手動実行）。
 * シリーズフォルダ配下に個別図番フォルダが分かれているケースへの対応（2026-09-04）で追加。
 */
function addZubanIndexParentColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
  var lastCol = sheet.getLastColumn();
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  if (header.indexOf('親フォルダ名') !== -1) {
    Logger.log('既に追加済みです');
    return;
  }
  var kaizenCol = header.indexOf('改善計画書リンク');
  var insertAt = kaizenCol !== -1 ? kaizenCol + 2 : lastCol + 1; // 改善計画書リンクの直後（1始まり列番号）
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('親フォルダ名');
  Logger.log('「親フォルダ名」列を追加しました');
}

/** SHEET_QUALITY_LOGに「移行元ファイルID」列を追加する（既存シート用、初回のみ手動実行）。 */
function addMigrationSourceColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var lastCol = sheet.getLastColumn();
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  if (header.indexOf('移行元ファイルID') !== -1) {
    Logger.log('既に追加済みです');
    return;
  }
  sheet.getRange(1, lastCol + 1).setValue('移行元ファイルID');
  Logger.log('「移行元ファイルID」列を追加しました');
}

/** SHEET_SHIPPING_SPECに「キーエンス測定」列を追加する（既存シート用、初回のみ手動実行）。 */
function addKeyenceColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SHIPPING_SPEC);
  var lastCol = sheet.getLastColumn();
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  if (header.indexOf('キーエンス測定') !== -1) {
    Logger.log('既に追加済みです');
    return;
  }
  var ngCol = header.indexOf('NG限度見本');
  var insertAt = ngCol !== -1 ? ngCol + 2 : lastCol + 1; // NG限度見本の直後（1始まり列番号）
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('キーエンス測定');
  Logger.log('「キーエンス測定」列を追加しました');
}

/** SHEET_SHIPPING_SPECに「キーエンスプログラム名」列を追加する（既存シート用、初回のみ手動実行）。 */
function addKeyenceProgramColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SHIPPING_SPEC);
  var lastCol = sheet.getLastColumn();
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  if (header.indexOf('キーエンスプログラム名') !== -1) {
    Logger.log('既に追加済みです');
    return;
  }
  var keyenceCol = header.indexOf('キーエンス測定');
  var insertAt = keyenceCol !== -1 ? keyenceCol + 2 : lastCol + 1; // キーエンス測定の直後（1始まり列番号）
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('キーエンスプログラム名');
  Logger.log('「キーエンスプログラム名」列を追加しました');
}

/**
 * SHEET_TOOL_POSITIONSを「Tナンバー・工具説明」の2項目から
 * 「Tナンバー・加工種類・詳細情報・シフト・メーカー・品番」の6項目へ拡張する（既存シート用、初回のみ手動実行）。
 * 既存の「工具説明」列は中身を消さずに見出しだけ「詳細情報」へ変更し、新設4列は空欄から始める。
 */
function migrateToolPositionFields() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  var lastCol = sheet.getLastColumn();
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  var oldDescCol = header.indexOf('工具説明');
  if (oldDescCol !== -1 && header.indexOf('詳細情報') === -1) {
    sheet.getRange(1, oldDescCol + 1).setValue('詳細情報');
    Logger.log('「工具説明」を「詳細情報」に改名しました');
    header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  }

  [
    ['加工種類', 'Tナンバー'],
    ['シフト', '詳細情報'],
    ['メーカー', 'シフト'],
    ['品番', 'メーカー']
  ].forEach(function (pair) {
    var name = pair[0], afterName = pair[1];
    if (header.indexOf(name) !== -1) { Logger.log('「' + name + '」は追加済みです'); return; }
    var afterCol = header.indexOf(afterName);
    var insertAt = afterCol !== -1 ? afterCol + 2 : sheet.getLastColumn() + 1;
    sheet.insertColumnAfter(insertAt - 1);
    sheet.getRange(1, insertAt).setValue(name);
    Logger.log('「' + name + '」列を追加しました');
    header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  });
}

/**
 * SHEET_TOOL_POSITIONSに「機械名」列を追加する（既存シート用、初回のみ手動実行）。
 * 同じ図番でも加工する機械（NC旋盤）が違うとツールレイアウトが2〜3種類あることがあるため、
 * 図番だけでなく機械名も含めて1つのレイアウトとして扱えるようにする（2026-09-01）。
 * 既存行の機械名は空欄のまま（旧データがどの機械のものか記録が無いため）。
 */
function addToolMachineColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('機械名') !== -1) { Logger.log('「機械名」は追加済みです'); return; }
  var zubanCol = header.indexOf('図番');
  var insertAt = zubanCol !== -1 ? zubanCol + 2 : sheet.getLastColumn() + 1;
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('機械名');
  Logger.log('「機械名」列を追加しました');
}

/**
 * SHEET_TOOL_POSITIONSに「主軸」「取付方式」「Y軸位置」列を追加する（既存シート用、初回のみ手動実行）。
 * ツールレイアウトの入力項目にチップ選択形式の3項目を追加するため（2026-09-05、ユーザー提案の
 * レイアウト案より）。主軸＝正面/背面、取付方式＝シングル/ダブル/トリプル/回転/クロス/傾斜/クシ歯/B軸、
 * Y軸位置＝Y-/Y0/Y+。既存行はいずれも空欄のまま（旧データに記録が無いため）。
 */
function addToolSpindleMountYAxisColumns() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('主軸') !== -1) { Logger.log('「主軸」等は追加済みです'); return; }
  var partNumCol = header.indexOf('品番');
  var insertAt = partNumCol !== -1 ? partNumCol + 2 : sheet.getLastColumn() + 1; // 品番の直後（1始まり列番号）
  sheet.insertColumnsAfter(insertAt - 1, 3);
  sheet.getRange(1, insertAt, 1, 3).setValues([['主軸', '取付方式', 'Y軸位置']]);
  Logger.log('「主軸」「取付方式」「Y軸位置」列を追加しました');
}

/**
 * SHEET_TOOL_POSITIONSに「オフセットNo.」「取付位置」「クーラント種別」「Mコード」列を追加する
 * （既存シート用、初回のみ手動実行）。2026-09-08、ユーザー要望：
 * ・オフセットNo.＝Tナンバーの隣（1つのツールで複数番号を使うこともあるため自由入力、全機械共通）
 * ・取付位置（上側/下側）＝M12/M16/M20で取付方式「ダブル」の時だけ使う項目
 * ・Y軸位置は既存のまま（M32で取付方式「ダブル」「トリプル」の時だけ使う扱いに変更、列自体は追加不要）
 * ・クーラント種別（高圧/中圧）・Mコード＝全機械共通
 * 既存行はいずれも空欄のまま（旧データに記録が無いため）。
 */
function addToolOffsetMountPositionCoolantColumns() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  function insertAfter(afterColName, newColName) {
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    if (header.indexOf(newColName) !== -1) { Logger.log('「' + newColName + '」は追加済みです'); return; }
    var afterCol = header.indexOf(afterColName);
    var insertAt = afterCol !== -1 ? afterCol + 2 : sheet.getLastColumn() + 1;
    sheet.insertColumnAfter(insertAt - 1);
    sheet.getRange(1, insertAt).setValue(newColName);
    Logger.log('「' + newColName + '」列を追加しました');
  }
  insertAfter('Tナンバー', 'オフセットNo.');
  insertAfter('取付方式', '取付位置');
  insertAfter('Y軸位置', 'クーラント種別');
  insertAfter('クーラント種別', 'Mコード');
}

/**
 * SHEET_TOOL_POSITIONSに「プログラム番号」列を追加する（既存シート用、初回のみ手動実行）。
 * 専用ツール保管・前進端位置と同じく機械レイアウト単位の1項目として追加（2026-09-05）。
 */
function addToolProgramNumberColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('プログラム番号') !== -1) { Logger.log('「プログラム番号」は追加済みです'); return; }
  var forwardCol = header.indexOf('前進端位置');
  var insertAt = forwardCol !== -1 ? forwardCol + 2 : sheet.getLastColumn() + 1; // 前進端位置の直後（1始まり列番号）
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('プログラム番号');
  Logger.log('「プログラム番号」列を追加しました');
}

/**
 * SHEET_TOOL_POSITIONSの「プログラム番号」列を「プログラム番号（メイン）」に改名し、
 * その直後に「プログラム番号（サブ）」列を追加する（既存シート用、初回のみ手動実行）。
 * ユーザー要望（2026-09-12）：メインと同じ場所にサブのプログラム番号も入力したい。
 */
function renameAndAddProgramNumberSubColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var oldCol = header.indexOf('プログラム番号');
  if (oldCol !== -1) {
    sheet.getRange(1, oldCol + 1).setValue('プログラム番号（メイン）');
    Logger.log('「プログラム番号」を「プログラム番号（メイン）」に改名しました');
    header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  } else if (header.indexOf('プログラム番号（メイン）') === -1) {
    Logger.log('「プログラム番号」列が見つかりません');
    return;
  }
  if (header.indexOf('プログラム番号（サブ）') !== -1) { Logger.log('「プログラム番号（サブ）」は追加済みです'); return; }
  var mainCol = header.indexOf('プログラム番号（メイン）');
  var insertAt = mainCol + 2; // メインの直後（1始まり列番号）
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('プログラム番号（サブ）');
  Logger.log('「プログラム番号（サブ）」列を追加しました');
}

/**
 * SHEET_TOOL_MEMOに「機械名」列を追加する（既存シート用、初回のみ手動実行）。
 * ツール配置ポジションと同じく、機械（NC旋盤）ごとに別々のメモとして扱えるようにする
 * （2026-09-07、ユーザー指摘：機械タブを切り替えても同じメモが表示されてしまう不具合への対応）。
 * 既存行の機械名は空欄のまま（旧データがどの機械のものか記録が無いため）。
 */
function addToolMemoMachineColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_MEMO);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('機械名') !== -1) { Logger.log('「機械名」は追加済みです'); return; }
  var zubanCol = header.indexOf('図番');
  var insertAt = zubanCol !== -1 ? zubanCol + 2 : sheet.getLastColumn() + 1;
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('機械名');
  Logger.log('「機械名」列を追加しました');
}

/** SHEET_TOOL_MEMOに「タイトル」列を追加する（既存シート用、初回のみ手動実行）。 */
/**
 * SHEET_SHIPPING_SPECに「梱包写真URL」列を追加する（既存シート用、初回のみ手動実行）。
 * 出荷｜梱包・その他にも他のセクションと同じく写真・PDFを添付できるようにした（2026-09-22追加）。
 */
function addShukkaPhotoColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SHIPPING_SPEC);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('梱包写真URL') !== -1) { Logger.log('「梱包写真URL」は追加済みです'); return; }
  var otherCol = header.indexOf('その他必要事項');
  var insertAt = otherCol !== -1 ? otherCol + 2 : sheet.getLastColumn() + 1; // その他必要事項の直後
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('梱包写真URL');
  Logger.log('「梱包写真URL」列を追加しました');
}

function addToolMemoTitleColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_MEMO);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('タイトル') !== -1) { Logger.log('「タイトル」は追加済みです'); return; }
  var nameCol = header.indexOf('投稿者名');
  var insertAt = nameCol !== -1 ? nameCol + 2 : sheet.getLastColumn() + 1;
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('タイトル');
  Logger.log('「タイトル」列を追加しました');
}

/**
 * 【2026-09-01訂正】品質情報記録の仕上専用・洗浄専用を、SHEET_SHIPPING_SPEC（図番ごと1件・上書き）ではなく
 * SHEET_QUALITY_LOG（品証と同じ、複数件記録できるログ）に変更したため、この関数はもう使わない。
 * 既に実行済みでSHEET_SHIPPING_SPECに追加された6列（仕上専用メモ・超音波・バレル*）は空のまま残っているが、
 * コード側はもう参照しないため実害はない（手動で削除しても構わない）。
 * 新しい洗浄専用の列はSHEET_QUALITY_LOG側に追加する必要があり、そちらはaddSenjouLogColumns()を実行すること。
 */
function addShiageSenjouColumns() {
  Logger.log('この関数は廃止されました。addSenjouLogColumns()を実行してください。');
}

/** SHEET_QUALITY_LOGに洗浄専用（真空洗浄機・バレル情報）の列を追加する（既存シート用、初回のみ手動実行）。 */
function addSenjouLogColumns() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var afterName = '共有フラグ';
  ['超音波', 'バレルメディア', 'バレル周波数', 'バレル時間', 'バレルワイヤー'].forEach(function (name) {
    header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    if (header.indexOf(name) !== -1) { Logger.log('「' + name + '」は追加済みです'); afterName = name; return; }
    var afterCol = header.indexOf(afterName);
    var insertAt = afterCol !== -1 ? afterCol + 2 : sheet.getLastColumn() + 1;
    sheet.insertColumnAfter(insertAt - 1);
    sheet.getRange(1, insertAt).setValue(name);
    Logger.log('「' + name + '」列を追加しました');
    afterName = name;
  });
}

function ensureMigrationPreviewSheet_() {
  return ensureSheet_(SpreadsheetApp.getActiveSpreadsheet(), '移行プレビュー', [
    '元ファイル名', '元URL', '図番', '外観ランク', '分割件数', '内容プレビュー', '写真枚数', '状態'
  ]);
}

/** Drive全体（共有ドライブ含む）から「{図番} 品質情報」候補ファイルを全件（ページング対応）取得する。 */
function listQualityInfoCandidateFiles_() {
  var out = [];
  var pageToken = null;
  do {
    var res = Drive.Files.list({
      q: "name contains '品質情報' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      corpora: 'allDrives',
      pageSize: 1000,
      pageToken: pageToken,
      fields: 'nextPageToken, files(id, name, webViewLink, modifiedTime)'
    });
    (res.files || []).forEach(function (f) { out.push(f); });
    pageToken = res.nextPageToken || null;
  } while (pageToken);
  return out;
}

function extractZubanFromQualityInfoTitle_(title) {
  var t = String(title);
  if (t.trim() === '品質情報テンプレート') return null; // 未使用の雛形そのもの
  t = t.replace(/\s*品質情報テンプレート\s*$/, '');
  t = t.replace(/\s*品質情報\s*$/, '');
  t = t.trim();
  return t || null;
}

function parseQualityInfoDate_(text) {
  var m = QUALITY_INFO_DATE_RE_.exec(String(text).trim());
  if (!m) return null;
  var y = Number(m[1]);
  if (y < 100) y += 2000;
  var date = new Date(y, Number(m[2]) - 1, Number(m[3]));
  return isNaN(date.getTime()) ? null : date;
}

/**
 * 「{図番} 品質情報」スプレッドシート1件を解析する。
 * ラベル・見出し・図番/品名/外観ランクの値そのものを除いた残りのセル文字列を本文候補として集め、
 * 日付らしきセルを区切りにエントリーへ分割する（見つからなければ1件にまとめる）。
 * 戻り値: { error } または { zuban, rank, hinmei, entries: [{ timestamp, content }] }
 *         entries が空配列＝未使用の空テンプレート（本文なし）。
 */
function normalizeQualityInfoToken_(s) {
  return String(s).replace(/[\s　]+/g, '');
}

/**
 * セルの値を比較・格納用の文字列に変換する。日付型セル（Sheets側で日付として認識された値）は
 * Dateオブジェクトで返ってくるため、そのままString()するとDate.toString()の英語表記
 * （"Mon Jul 27 2026 16:00:00 GMT+0900..."）になってしまい、日付らしき行の検出に失敗する。
 * 必ずyyyy/MM/dd形式の文字列に揃える。
 */
function qualityInfoCellToText_(raw) {
  if (raw instanceof Date) return Utilities.formatDate(raw, 'Asia/Tokyo', 'yyyy/MM/dd');
  return String(raw).trim();
}

function parseQualityInfoSpreadsheet_(file, lastUpdatedDate) {
  var zuban = extractZubanFromQualityInfoTitle_(file.name);
  if (!zuban) return { error: '図番をファイル名から特定できません' };

  var ss;
  try {
    ss = SpreadsheetApp.openById(file.id);
  } catch (e) {
    return { error: '開けませんでした: ' + e };
  }
  var sheet = ss.getSheets()[0];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return { zuban: zuban, rank: '', hinmei: '', entries: [] };
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();

  var excludeTokens = {};
  QUALITY_INFO_LABEL_TOKENS_.forEach(function (t) { excludeTokens[normalizeQualityInfoToken_(t)] = true; });
  excludeTokens[normalizeQualityInfoToken_(zuban)] = true;

  var rank = '';
  var hinmei = '';
  var labelRows = {}; // 「図番」「得意先」「品名」ラベルが実際に存在する行番号（この行は丸ごと除外する）
  for (var r = 0; r < values.length; r++) {
    for (var c = 0; c < values[r].length; c++) {
      var raw = values[r][c];
      if (raw === '' || raw === null) continue;
      var v = qualityInfoCellToText_(raw);
      if (v === '図番' || v === '得意先' || v === '品名') labelRows[r] = true;
      if (v === '図番' && c + 1 < values[r].length) excludeTokens[normalizeQualityInfoToken_(values[r][c + 1])] = true;
      if (v === '品名' && c + 1 < values[r].length) {
        hinmei = qualityInfoCellToText_(values[r][c + 1]);
        excludeTokens[normalizeQualityInfoToken_(hinmei)] = true;
      }
      if (!rank && r < 6 && QUALITY_INFO_RANK_VALUES_.indexOf(v) !== -1) rank = v;
    }
  }
  if (rank) excludeTokens[normalizeQualityInfoToken_(rank)] = true;

  // 得意先名（会社名）は「図番」「得意先」ラベルの行にまたがってマージされているため、
  // どちらかのラベルが存在する行は、ラベル自体・品名の値以外の文字列をまとめて除外する。
  Object.keys(labelRows).forEach(function (rowIndexStr) {
    var row = values[Number(rowIndexStr)];
    row.forEach(function (x) {
      if (x === '' || x === null) return;
      var v2 = qualityInfoCellToText_(x);
      if (v2 && v2 !== '図番' && v2 !== '得意先' && v2 !== '品名' && v2 !== hinmei) {
        excludeTokens[normalizeQualityInfoToken_(v2)] = true;
      }
    });
  });

  var cells = [];
  for (var r3 = 0; r3 < values.length; r3++) {
    for (var c3 = 0; c3 < values[r3].length; c3++) {
      var raw3 = values[r3][c3];
      if (raw3 === '' || raw3 === null || raw3 === undefined) continue;
      var v3 = qualityInfoCellToText_(raw3);
      if (!v3 || excludeTokens[normalizeQualityInfoToken_(v3)]) continue;
      cells.push(v3);
    }
  }

  if (cells.length === 0) return { zuban: zuban, rank: rank, hinmei: hinmei, entries: [] };

  var entries = [];
  var current = null;
  cells.forEach(function (text) {
    var d = parseQualityInfoDate_(text);
    if (d) {
      current = { timestamp: d, lines: [text] };
      entries.push(current);
    } else if (current) {
      current.lines.push(text);
    } else {
      current = { timestamp: null, lines: [text] };
      entries.push(current);
    }
  });
  entries.forEach(function (e) {
    e.content = e.lines.join('\n');
    if (!e.timestamp) e.timestamp = lastUpdatedDate;
    delete e.lines;
  });

  return { zuban: zuban, rank: rank, hinmei: hinmei, entries: entries };
}

/** xlsxエクスポート+unzipで、埋め込み画像のBlob配列を取得する。 */
function extractQualityInfoPhotoBlobs_(fileId) {
  var url = 'https://docs.google.com/spreadsheets/d/' + fileId + '/export?format=xlsx';
  var resp = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  var xlsxBlob = resp.getBlob().setContentType('application/zip');
  return Utilities.unzip(xlsxBlob).filter(function (e) { return e.getName().indexOf('xl/media/') === 0; });
}

/** 抽出した写真Blobを、通常のアップロード先（図番フォルダ配下の「{図番} 写真」サブフォルダ）へ保存しURLを返す。 */
function uploadMigratedPhotos_(zuban, blobs) {
  if (blobs.length === 0) return [];
  var zubanFolder = findZubanFolder_(zuban) || createZubanFolderIfCompanyKnown_(zuban);
  if (!zubanFolder) return [];
  var photoFolder = findOrCreatePhotoFolder_(zubanFolder);
  return blobs.map(function (blob) { return photoFolder.createFile(blob).getUrl(); });
}

/**
 * 移行対象の一覧をドライラン解析し、「移行プレビュー」タブに結果を書き出す（品質情報記録ログには一切書き込まない）。
 * 写真は枚数のみ確認し、この時点ではアップロードしない。GASエディタで手動実行。
 */
function previewMigrateQualityInfo() {
  var startTime = Date.now();
  var maxRunMs = 5 * 60 * 1000;
  var props = PropertiesService.getScriptProperties();

  deleteTriggerById_(props.getProperty('migratePreviewContinuationTriggerId'));
  props.deleteProperty('migratePreviewContinuationTriggerId');

  var sheet = ensureMigrationPreviewSheet_();
  var listJson = props.getProperty('migratePreviewFileList');
  var files;
  if (listJson) {
    files = JSON.parse(listJson);
  } else {
    files = listQualityInfoCandidateFiles_();
    props.setProperty('migratePreviewFileList', JSON.stringify(files));
    if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).clearContent();
    Logger.log('対象候補: ' + files.length + '件');
  }

  var cursor = Number(props.getProperty('migratePreviewCursor') || '0');
  var rowsToAppend = [];
  var i;
  for (i = cursor; i < files.length; i++) {
    if (Date.now() - startTime > maxRunMs) break;
    var f = files[i];
    if (f.name.trim() === '品質情報テンプレート') continue;

    var parsed = parseQualityInfoSpreadsheet_(f, new Date(f.modifiedTime));
    if (parsed.error) {
      rowsToAppend.push([f.name, f.webViewLink, '', '', 0, '', 0, 'スキップ: ' + parsed.error]);
      continue;
    }
    if (parsed.entries.length === 0) {
      rowsToAppend.push([f.name, f.webViewLink, parsed.zuban, parsed.rank, 0, '', 0, 'スキップ: 本文なし（未使用テンプレート）']);
      continue;
    }
    var photoCount = 0;
    try {
      photoCount = extractQualityInfoPhotoBlobs_(f.id).length;
    } catch (e) {
      photoCount = -1;
    }
    var summary = parsed.entries.map(function (e) {
      var d = e.timestamp ? Utilities.formatDate(e.timestamp, 'Asia/Tokyo', 'yyyy/MM/dd') : '(日付不明)';
      return d + ': ' + e.content.replace(/\n/g, ' ').substring(0, 60);
    }).join(' / ');
    rowsToAppend.push([f.name, f.webViewLink, parsed.zuban, parsed.rank, parsed.entries.length, summary, photoCount, 'OK']);
  }

  if (rowsToAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, 8).setValues(rowsToAppend);
  }

  if (i < files.length) {
    props.setProperty('migratePreviewCursor', String(i));
    var t = ScriptApp.newTrigger('previewMigrateQualityInfo').timeBased().after(60 * 1000).create();
    props.setProperty('migratePreviewContinuationTriggerId', t.getUniqueId());
    Logger.log('実行時間の上限のため中断（' + i + '/' + files.length + '。1分後に自動で続きを実行します）');
    return;
  }

  props.deleteProperty('migratePreviewCursor');
  props.deleteProperty('migratePreviewFileList');
  Logger.log('プレビュー作成完了。「移行プレビュー」タブを確認してください（全' + files.length + '件）');
}

/**
 * previewMigrateQualityInfoで内容を確認した後、実際に品質情報記録ログへ登録する（共有フラグtrue）。
 * 「移行元ファイルID」列で処理済みファイルを判定するため、途中で中断されても再実行すれば
 * 未処理分だけ続きから処理する（addMigrationSourceColumn()を先に1回実行しておくこと）。
 */
function runMigrateQualityInfo() {
  var startTime = Date.now();
  var maxRunMs = 5 * 60 * 1000;
  var props = PropertiesService.getScriptProperties();

  deleteTriggerById_(props.getProperty('migrateRunContinuationTriggerId'));
  props.deleteProperty('migrateRunContinuationTriggerId');

  var qlSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var header = qlSheet.getRange(1, 1, 1, qlSheet.getLastColumn()).getValues()[0];
  var sourceCol = header.indexOf('移行元ファイルID');
  if (sourceCol === -1) {
    Logger.log('「移行元ファイルID」列がありません。先にaddMigrationSourceColumn()を実行してください。');
    return;
  }

  var listJson = props.getProperty('migrateRunFileList');
  var files;
  if (listJson) {
    files = JSON.parse(listJson);
  } else {
    files = listQualityInfoCandidateFiles_();
    props.setProperty('migrateRunFileList', JSON.stringify(files));
    Logger.log('対象候補: ' + files.length + '件');
  }

  var alreadyDone = {};
  if (qlSheet.getLastRow() >= 2) {
    qlSheet.getRange(2, sourceCol + 1, qlSheet.getLastRow() - 1, 1).getValues().forEach(function (row) {
      if (row[0]) alreadyDone[row[0]] = true;
    });
  }

  var cursor = Number(props.getProperty('migrateRunCursor') || '0');
  var rowsToAppend = [];
  var inserted = 0, skipped = 0;
  var i;
  for (i = cursor; i < files.length; i++) {
    if (Date.now() - startTime > maxRunMs) break;
    var f = files[i];
    if (f.name.trim() === '品質情報テンプレート') continue;
    if (alreadyDone[f.id]) { skipped++; continue; }

    var parsed = parseQualityInfoSpreadsheet_(f, new Date(f.modifiedTime));
    if (parsed.error || parsed.entries.length === 0) { skipped++; continue; }

    var photoUrls = [];
    try {
      photoUrls = uploadMigratedPhotos_(parsed.zuban, extractQualityInfoPhotoBlobs_(f.id));
    } catch (e) {
      Logger.log('写真取得エラー(' + f.name + '): ' + e);
    }

    parsed.entries.forEach(function (entry, idx) {
      var isLast = idx === parsed.entries.length - 1;
      rowsToAppend.push([
        Utilities.getUuid(), entry.timestamp, parsed.zuban, '',
        '', '(移行データ)', parsed.rank, entry.content,
        isLast ? photoUrls.join('\n') : '', true, f.id
      ]);
    });
    invalidateZubanCache_(parsed.zuban);
    inserted++;
  }

  if (rowsToAppend.length > 0) {
    qlSheet.getRange(qlSheet.getLastRow() + 1, 1, rowsToAppend.length, 11).setValues(rowsToAppend);
  }

  if (i < files.length) {
    props.setProperty('migrateRunCursor', String(i));
    var t = ScriptApp.newTrigger('runMigrateQualityInfo').timeBased().after(60 * 1000).create();
    props.setProperty('migrateRunContinuationTriggerId', t.getUniqueId());
    Logger.log('実行時間の上限のため中断（' + i + '/' + files.length + '件処理、今回' + inserted + '件登録。1分後に自動で続きを実行します）');
    return;
  }

  props.deleteProperty('migrateRunCursor');
  props.deleteProperty('migrateRunFileList');
  Logger.log('移行完了。新規登録' + inserted + 'ファイル分、スキップ' + skipped + '件（全' + files.length + '件）');
}

/**
 * AE48690A01の「品質情報」ファイルを個別に品質情報記録ログへ登録する（2026-09-08、使い捨て）。
 * このファイルは日付付きの文字ログではなく、外観OK/NG判定基準を写真で示した資料のため、
 * parseQualityInfoSpreadsheet_の日付検出では本文なし（未使用テンプレート）と判定されて
 * 通常の移行処理（runMigrateQualityInfo）からスキップされていた（バグではなく、この種類の
 * ファイルを自動で文章化する仕組みが無いため）。写真は元ファイルから抽出してアップロードし、
 * 内容は写真の注釈を人手で要約したテキストを1件の投稿として登録する。
 * 部署は空欄のままにすると「迷子」投稿（過去トラにも部署別タブにも出ない）になるため、
 * '品証'を明示する。GASエディタで1回だけ実行すること。
 */
function registerAE48690A01QualityInfoPhoto() {
  var fileId = '1MBF_vOAAWp6EO3fymzPTsAbH5jVPSckPYBnterrVdoA';
  var zuban = 'AE48690A01';
  var content =
    '外観判定基準（写真参考資料）\n' +
    '・φ12部 溶着：NG\n' +
    '・圧痕：OK（大きめでも打痕でへこんでいればOK、小さめでも打痕から外れていればNG）\n' +
    '・φ7端面 溶着のひどいもの・キズが深いもの：NG\n' +
    '・ローレット部圧痕による山の潰れ：NG\n' +
    '・φ8 -0.006/-0.015部：キズ不可（薄いスリキズはOK）\n' +
    '・φ8 -0.01/-0.05部：溶着不可\n' +
    '・黒ずみ：OK\n' +
    '・細かい粒子状の溶着：OK\n' +
    '・外径大きく膨らんでいる溶着：NG\n' +
    '・キズ：この程度はOK（限度見本・NG見本あり）\n' +
    '・ローレット側の端面：ある程度のキズはOK\n' +
    '\n' +
    '抜取りn=5（加工数関係なく）。全検箇所：φ8js5±0.003(2ヶ所) φ8-0.006/-0.015 φ7h6 0/-0.009 ' +
    'φ8-0.01/-0.05（三次元測定室のキーエンスTM-040にて全検）、6.2±0.05マイクロメータにて全検。';

  var photoUrls = [];
  try {
    photoUrls = uploadMigratedPhotos_(zuban, extractQualityInfoPhotoBlobs_(fileId));
  } catch (e) {
    Logger.log('写真取得エラー: ' + e);
  }

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  // 列位置の数え間違いを避けるため、列名で埋める（無い列は空欄のまま）。
  var fields = {
    '投稿ID': Utilities.getUuid(), 'タイムスタンプ': new Date(), '図番': zuban, '部署': '品証',
    '投稿者メール': '', '投稿者名': '(移行データ)', '外観ランク': 'A', '内容': content,
    '写真URL': photoUrls.join('\n'), '共有フラグ': true, '移行元ファイルID': fileId
  };
  var row = header.map(function (name) { return fields.hasOwnProperty(name) ? fields[name] : ''; });
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setValues([row]);
  invalidateZubanCache_(zuban);
  Logger.log('登録完了。写真' + photoUrls.length + '枚アップロードしました。');
}

/**
 * 既存の「写真」フォルダを新しい命名規則「{図番} 写真」に一括リネームする（2026-09-08、
 * ユーザー提案。今後の新規アップロード分はuploadPhoto_/uploadMigratedPhotos_側で対応済み）。
 * 「写真」という名前のフォルダをDrive全体から検索するとこのアプリと無関係なフォルダまで
 * 誤って対象にしてしまう恐れがあるため、図番インデックスに載っている図番のフォルダ
 * （findZubanFolder_で確実に特定できたものだけ）に絞って処理する。GASエディタで実行、
 * 6分を超える場合は1分後に自動で続きを実行する（refreshZubanIndex等と同じ方式）。
 */
function renameExistingPhotoFoldersToZubanPrefix() {
  var startTime = Date.now();
  var maxRunMs = 5 * 60 * 1000;
  var props = PropertiesService.getScriptProperties();

  deleteTriggerById_(props.getProperty('renamePhotoFoldersContinuationTriggerId'));
  props.deleteProperty('renamePhotoFoldersContinuationTriggerId');

  var zubanSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ZUBAN_INDEX);
  var header = zubanSheet.getRange(1, 1, 1, zubanSheet.getLastColumn()).getValues()[0];
  var zubanCol = requireColumnIndex_(header, '図番');
  var rows = zubanSheet.getDataRange().getValues();

  var cursor = Number(props.getProperty('renamePhotoFoldersCursor') || '1');
  if (cursor < 1 || cursor >= rows.length) cursor = 1;

  var renamed = 0, skipped = 0, notFound = 0;
  var i;
  for (i = cursor; i < rows.length; i++) {
    if (Date.now() - startTime > maxRunMs) break;
    var zuban = rows[i][zubanCol];
    if (!zuban) continue;
    try {
      var zubanFolder = findZubanFolder_(zuban);
      if (!zubanFolder) { notFound++; continue; }
      var photoFolders = driveFilesList_(
        "name = '写真' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and '" + zubanFolder.getId() + "' in parents"
      );
      if (photoFolders.length === 0) { skipped++; continue; }
      var newName = zubanFolder.getName() + ' 写真';
      photoFolders.forEach(function (pf) { DriveApp.getFolderById(pf.id).setName(newName); });
      renamed++;
    } catch (e) {
      Logger.log('図番「' + zuban + '」の写真フォルダのリネーム中にエラー（スキップして続行）: ' + e);
      skipped++;
    }
  }

  if (i < rows.length) {
    props.setProperty('renamePhotoFoldersCursor', String(i));
    var t = ScriptApp.newTrigger('renameExistingPhotoFoldersToZubanPrefix').timeBased().after(60 * 1000).create();
    props.setProperty('renamePhotoFoldersContinuationTriggerId', t.getUniqueId());
    Logger.log('実行時間の上限のため中断（今回' + renamed + '件リネーム、' + i + '/' + (rows.length - 1) + '。1分後に自動で続きを実行します）');
    return;
  }

  props.deleteProperty('renamePhotoFoldersCursor');
  Logger.log('リネーム完了: ' + renamed + '件（写真フォルダ無し' + skipped + '件、図番フォルダ見つからず' + notFound + '件、全' + (rows.length - 1) + '図番）');
}

/**
 * 「移行プレビュー」タブで「本文なし（未使用テンプレート）」とされた全ファイルについて、
 * 実際に埋め込み写真があるかどうかを確認する（2026-09-08、使い捨て）。
 * 「本文なし」判定時は写真枚数の確認をせず一律0にしていたため、AE48690A01のように写真だけの
 * OK/NG判定基準資料が紛れていないか洗い出す。写真が1枚もあるファイルだけログに一覧を出す
 * （0枚のものは本当に空のテンプレートとみなし、ログには出さない）。
 */
function diagnoseEmptyTemplateSkips() {
  var startTime = Date.now();
  var maxRunMs = 5 * 60 * 1000;
  var props = PropertiesService.getScriptProperties();

  deleteTriggerById_(props.getProperty('diagnoseEmptySkipsContinuationTriggerId'));
  props.deleteProperty('diagnoseEmptySkipsContinuationTriggerId');

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('移行プレビュー');
  if (!sheet || sheet.getLastRow() < 2) { Logger.log('移行プレビューが空です'); return; }
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var nameCol = header.indexOf('元ファイル名');
  var urlCol = header.indexOf('元URL');
  var zubanCol = header.indexOf('図番');
  var stateCol = header.indexOf('状態');

  var listJson = props.getProperty('diagnoseEmptySkipsTargets');
  var targets;
  if (listJson) {
    targets = JSON.parse(listJson);
  } else {
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    targets = rows
      .filter(function (r) { return String(r[stateCol] || '').indexOf('本文なし') !== -1; })
      .map(function (r) { return { name: r[nameCol], zuban: r[zubanCol], url: r[urlCol] }; });
    props.setProperty('diagnoseEmptySkipsTargets', JSON.stringify(targets));
    Logger.log('「本文なし（未使用テンプレート）」件数: ' + targets.length);
  }

  var cursor = Number(props.getProperty('diagnoseEmptySkipsCursor') || '0');
  var withPhotosJson = props.getProperty('diagnoseEmptySkipsWithPhotos');
  var withPhotos = withPhotosJson ? JSON.parse(withPhotosJson) : [];
  var i;
  for (i = cursor; i < targets.length; i++) {
    if (Date.now() - startTime > maxRunMs) break;
    var t = targets[i];
    var m = /\/d\/([^/]+)/.exec(t.url || '');
    if (!m) continue;
    try {
      var count = extractQualityInfoPhotoBlobs_(m[1]).length;
      if (count > 0) withPhotos.push({ name: t.name, zuban: t.zuban, url: t.url, count: count });
    } catch (e) {
      Logger.log('確認失敗(' + t.name + '): ' + e);
    }
  }

  if (i < targets.length) {
    props.setProperty('diagnoseEmptySkipsCursor', String(i));
    props.setProperty('diagnoseEmptySkipsWithPhotos', JSON.stringify(withPhotos));
    var trigger = ScriptApp.newTrigger('diagnoseEmptyTemplateSkips').timeBased().after(60 * 1000).create();
    props.setProperty('diagnoseEmptySkipsContinuationTriggerId', trigger.getUniqueId());
    Logger.log('実行時間の上限のため中断（' + i + '/' + targets.length + '確認済み。1分後に自動で続きを実行します）');
    return;
  }

  props.deleteProperty('diagnoseEmptySkipsCursor');
  props.deleteProperty('diagnoseEmptySkipsTargets');
  props.deleteProperty('diagnoseEmptySkipsWithPhotos');
  Logger.log('確認完了（対象' + targets.length + '件）。うち写真が埋め込まれているもの: ' + withPhotos.length + '件');
  withPhotos.forEach(function (w) {
    Logger.log('図番=' + w.zuban + ' 写真' + w.count + '枚 ' + w.name + ' ' + w.url);
  });
}

/**
 * diagnoseEmptyTemplateSkipsで見つかった写真ベースの品質情報候補（AE48690A01を除く9件）の
 * 写真だけを先にDriveへアップロードする（2026-09-08、使い捨て）。品質情報記録ログへの登録は
 * まだ行わない。スプレッドシートに埋め込まれたままの画像は各種読み取りツールで内容を確認
 * できないため（2026-09-08判明）、単体の画像ファイルとして取り出した上でClaude側から中身を
 * 確認し、内容を人手で要約してから別途登録する。
 */
function uploadEmptyTemplateSkipPhotos() {
  var targets = [
    { zuban: '100524', fileId: '1Vb88btFRjmTc8QZEBxdqVjEZQLXuiBunPhLtyQSAg6M' },
    { zuban: '09940-34531-A', fileId: '1U_USjXP45ZJZqz8ZbL5rfn6e1LatQ0eLpgETul8SuKU' },
    { zuban: 'H02-000100A', fileId: '1fTLyeDM-fusXYwzoWtuGrJl84n8SG8Ce3lowmXWShCc' },
    { zuban: '4-33608-03-0', fileId: '1OtLFdW4n-DrDAQ0cLUli2atyxqk2bCNps7m-HW0B154' },
    { zuban: '100120898-1', fileId: '16jUpfy8CPEVcVU5yZUQhtq1Lxl98Tm3-c0sAPi_bnqg' },
    { zuban: 'P42181791', fileId: '1ZJdvfQXx4jGNcaF4JQ3FM-ZM2AQIm1UhJ6uu8ndJw5I' },
    { zuban: 'R7363-02-65760', fileId: '1puWk4cP--wvOBthhCRlYMj5NP7xK9Htri2LC9xI5fks' },
    { zuban: 'SBE474793', fileId: '1B7EUdJR0IRkvP9viFlRMpRBJI48MNy5Y1MvAimWe-GU' },
    { zuban: '24734-MJM-D000', fileId: '1UKOlXXwvDmo0fdIsSsz9PhRmhI73_6H3N-TMZAYEbqI' }
  ];
  targets.forEach(function (t) {
    try {
      var urls = uploadMigratedPhotos_(t.zuban, extractQualityInfoPhotoBlobs_(t.fileId));
      Logger.log('図番=' + t.zuban + ' ' + urls.length + '枚アップロード: ' + urls.join(' , '));
    } catch (e) {
      Logger.log('図番=' + t.zuban + ' 失敗: ' + e);
    }
  });
}

/**
 * uploadEmptyTemplateSkipPhotosでアップロードした9図番分の写真ベース品質情報を、内容を人手で
 * 要約したテキストとともに品質情報記録ログへ登録する（2026-09-08、使い捨て）。
 * 1枚の用紙に複数の日付の記入がある場合は、日付ごとに別の投稿として分ける
 * （文字テキストの移行処理と同じ粒度に揃えるため）。写真は代表となる投稿（最も古い日付、または
 * 複数枚ある場合はその投稿）にだけ添付する。GASエディタで1回実行すること。
 */
function registerEmptyTemplateSkipPhotos() {
  var entries = [
    {
      zuban: '100524', date: '2024/3/21', sourceFileId: '1Vb88btFRjmTc8QZEBxdqVjEZQLXuiBunPhLtyQSAg6M',
      content: '「指示無キ角C0.5」に対しφ6側内側面取りC0.5±0.05の規格に入ってないが（小さい0.427）、' +
        'φ6に対しφ7の外径の為、ここは糸面でOK。他の面取は規格内であること。',
      photoUrls: ['https://drive.google.com/file/d/1GQVjkS65uxD53LsngmsGxxguemVmBof1/view?usp=drivesdk']
    },
    {
      zuban: '09940-34531-A', date: '2024/4/10', sourceFileId: '1U_USjXP45ZJZqz8ZbL5rfn6e1LatQ0eLpgETul8SuKU',
      content: 'φ9.5+0.3/+0.13止まり、ブロックゲージ9.82が口元少し入ってしまう（9.83では止まる）。' +
        '在庫も9.82入ってしまう物有り。処理があるので大き目はOKとの事で出荷する（社長）。\n' +
        '外径φ20±0.2チャック痕有り、全数修正してもらう（挽き目～(並)だが在庫きれいなので修正してもらう）。\n' +
        '11.5±0.2深さ、深い物有り(11.734)、在庫も深いのでOK(11.745)。',
      photoUrls: ['https://drive.google.com/file/d/1L4h0kRON0Qd3YcIM5HJBjM_dGFnZJCb6/view?usp=drivesdk']
    },
    {
      zuban: 'H02-000100A', date: '2023/11/22', sourceFileId: '1fTLyeDM-fusXYwzoWtuGrJl84n8SG8Ce3lowmXWShCc',
      content: 'φ4.2±0.1 口元段差注意\nφ6+0.1/0 奥通り注意',
      photoUrls: ['https://drive.google.com/file/d/191cNnS24jIGL3VGTOCxqSeHgBElgrlXe/view?usp=drivesdk']
    },
    {
      zuban: '4-33608-03-0', date: '2023/1/5', sourceFileId: '1OtLFdW4n-DrDAQ0cLUli2atyxqk2bCNps7m-HW0B154',
      content: '（φ0.5ピンゲージ全検・顕微鏡全検の指示あり）\n' +
        '六角深さ3の所、切粉が底の所に付着（前回より深さが深い為）。取れないので良いが作業者に報告。社長OK。\n' +
        'バリ・ザリ？有、社長OK（M6×1.0リングゲージOK）',
      photoUrls: ['https://drive.google.com/file/d/1-FEYICFjcu1bKs1Ni_N0kL5_Tp6MeeXJ/view?usp=drivesdk']
    },
    {
      zuban: '4-33608-03-0', date: '2023/6/26', sourceFileId: '1OtLFdW4n-DrDAQ0cLUli2atyxqk2bCNps7m-HW0B154',
      content: '対辺=3±0.1 通3.10止3.11だが、大がそのまま合格とした。\n→(2025/7/15追記)止3.13が出たがOKとした',
      photoUrls: ['https://drive.google.com/file/d/1-FEYICFjcu1bKs1Ni_N0kL5_Tp6MeeXJ/view?usp=drivesdk']
    },
    {
      zuban: '100120898-1', date: '2022/12/6', sourceFileId: '16jUpfy8CPEVcVU5yZUQhtq1Lxl98Tm3-c0sAPi_bnqg',
      content: '（φ29.5とφ17端面挽き目あらい、規格12S→Ry8.828で規格内OK。' +
        '4-M3.5の面取が無い物がある、以前クレームになった事もあるので要注意）\n' +
        '6.6+0.1/0→実測6.585で下限値規格外れ有り。0.010→0.020有（φ29.5）平行ではない、全検してもらう。',
      photoUrls: ['https://drive.google.com/file/d/1KfSB0Vn3Jizm40A36mHq1AJwyzlDEN1p/view?usp=drivesdk']
    },
    {
      zuban: '100120898-1', date: '2022/12/7', sourceFileId: '16jUpfy8CPEVcVU5yZUQhtq1Lxl98Tm3-c0sAPi_bnqg',
      content: 'φ26h9 0/-0.052、垂れてるものNG', photoUrls: []
    },
    {
      zuban: '100120898-1', date: '2025/4/21', sourceFileId: '16jUpfy8CPEVcVU5yZUQhtq1Lxl98Tm3-c0sAPi_bnqg',
      content: 'φ26h9 0/-0.052の面取がC0.2(端)より大きめだが、在庫も同様だったのでOKとした。' +
        '次回もう少し小さめになるよう注意してもらう。',
      photoUrls: []
    },
    {
      zuban: 'P42181791', date: '2025/2/13', sourceFileId: '1ZJdvfQXx4jGNcaF4JQ3FM-ZM2AQIm1UhJ6uu8ndJw5I',
      content: '（M24×0.5通りきつい場合は修正(キズ大きい)、油つけてネジ全部通してもらう）\n' +
        'φ15通り実測14.77、カット品を見ると粗い＋ゆがんでいる？そのため通りが小さめになってしまった？' +
        '（うまく入らない）今回OKとしたが次回加工する際注意してもらう。',
      photoUrls: ['https://drive.google.com/file/d/1PoKNZdqFmsIVoboLxa0osZd7yoevqFS_/view?usp=drivesdk']
    },
    {
      zuban: 'P42181791', date: '2025/4/3', sourceFileId: '1ZJdvfQXx4jGNcaF4JQ3FM-ZM2AQIm1UhJ6uu8ndJw5I',
      content: '深さ81.4±0.1、81.30～81.32で下限値ギリギリ。寸法内なのでOKだが加工者へ連絡済。',
      photoUrls: []
    },
    {
      zuban: 'R7363-02-65760', date: '2024/7/1', sourceFileId: '1puWk4cP--wvOBthhCRlYMj5NP7xK9Htri2LC9xI5fks',
      content: 'φ8 0/-0.1端面キズ不良（外径側にふくらみ）。サンプルなし（客先で修正済）。' +
        'M12×1側は二次加工の為キズなし。次回加工より回収器、流動時トレイ使用（洗浄ネコよけ使用）する。' +
        '（キズサンプル1個送り確認中2024/7/5→良品限度サンプル1個と良品サンプル4個有り2024/7/26）',
      photoUrls: [
        'https://drive.google.com/file/d/11bRy1QCBBEuOpSiywlDmVhQQ_PSPV8X5/view?usp=drivesdk',
        'https://drive.google.com/file/d/1VvOHSqvHMGDHRDBus3Yw-zN7Ekvvn6ER/view?usp=drivesdk',
        'https://drive.google.com/file/d/1IT7hQgn8w15r0EnWsjnEdm-Hj48fEnLO/view?usp=drivesdk'
      ]
    },
    {
      zuban: 'SBE474793', date: '2023/12/27', sourceFileId: '1B7EUdJR0IRkvP9viFlRMpRBJI48MNy5Y1MvAimWe-GU',
      content: '（φ6 R.G.全検の指示あり）\n' +
        'φ6h7(0/-0.012)外径（素材径）全体的に小さ目で1～2mm小さい物はOKとする。\n' +
        'M3側端面（面取部）バリ返り有り。前回そのまま出したが、その後協和精工との「外観検査個別基準書」で' +
        '綿手袋にひっかからない事となり、少しひっかかるが今回は社長OKで出荷する。',
      photoUrls: ['https://drive.google.com/file/d/1S7bpOwqa_hmvQ-lx1QMUggIoMHsJCXyP/view?usp=drivesdk']
    },
    {
      zuban: 'SBE474793', date: '2024/2/6', sourceFileId: '1B7EUdJR0IRkvP9viFlRMpRBJI48MNy5Y1MvAimWe-GU',
      content: 'M3ネジ穴切粉有り、1/104個クレーム有り。在庫782個確認し1個発生。' +
        '→(2024/8/22再発)1/104個有りクレーム有り、在庫65個エアー実施→M3奥つつき、切粉なし。',
      photoUrls: []
    },
    {
      zuban: '24734-MJM-D000', date: '2023/6/15', sourceFileId: '1UKOlXXwvDmo0fdIsSsz9PhRmhI73_6H3N-TMZAYEbqI',
      content: '六角R0.3段差有り（OK例：R0.3付き／NG例：Rになってない段になってる）。' +
        '出荷に足りない為→285/369個出荷した。社長OK。他84個廃棄。（369個/1004個中）',
      photoUrls: ['https://drive.google.com/file/d/1YMBCrYwXyhMBVoU6MvLjTfRGs0nThYYf/view?usp=drivesdk']
    },
    {
      zuban: '24734-MJM-D000', date: '2023/12/15', sourceFileId: '1UKOlXXwvDmo0fdIsSsz9PhRmhI73_6H3N-TMZAYEbqI',
      content: 'φ10内径挽き目▽Rz3.2→実測Rz16.853。客先よりクレームないのでOKとする。',
      photoUrls: []
    }
  ];

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_QUALITY_LOG);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var rows = entries.map(function (e) {
    var fields = {
      '投稿ID': Utilities.getUuid(), 'タイムスタンプ': new Date(e.date), '図番': e.zuban, '部署': '品証',
      '投稿者メール': '', '投稿者名': '(移行データ)', '外観ランク': 'A', '内容': e.content,
      '写真URL': e.photoUrls.join('\n'), '共有フラグ': true, '移行元ファイルID': e.sourceFileId
    };
    return header.map(function (name) { return fields.hasOwnProperty(name) ? fields[name] : ''; });
  });
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, header.length).setValues(rows);

  var zubans = {};
  entries.forEach(function (e) { zubans[e.zuban] = true; });
  Object.keys(zubans).forEach(function (z) { invalidateZubanCache_(z); });

  Logger.log('登録完了: ' + rows.length + '件（' + Object.keys(zubans).length + '図番分）');
}

/**
 * SHEET_TOOL_POSITIONSの「加工種類」列の見出しを「工具種類」に改名する（既存シート用、初回のみ
 * 手動実行）。ユーザー要望（2026-09-10）：ツールレイアウトで扱っているのは工具の種類（突切・
 * ドリル等）であり「加工種類」より「工具種類」の方が実態に合うため。列の位置・中身のデータは
 * 変更しない、見出しの文字列だけ書き換える。
 */
function renameToolCategoryColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var col = header.indexOf('加工種類');
  if (col === -1) {
    Logger.log(header.indexOf('工具種類') !== -1 ? '既に「工具種類」に改名済みです' : '「加工種類」列が見つかりません');
    return;
  }
  sheet.getRange(1, col + 1).setValue('工具種類');
  try { CacheService.getScriptCache().remove('toolFieldSuggestions'); } catch (e) {}
  Logger.log('「加工種類」を「工具種類」に改名しました');
}

/**
 * SHEET_TOOL_POSITIONSに「工具種類詳細」列を追加する（既存シート用、初回のみ手動実行）。
 * 「工具種類×メーカー表」シートが改訂され、内径・エンドミル・ドリル・特殊工具の4種類は
 * さらに詳細な工具種類（内径ボーリング／スクエアエンドミル等）を選べるようになったため
 * （2026-09-11、ユーザー提案）。「工具種類」列の直後に追加、既存行は空欄のまま。
 */
function addToolSubCategoryColumn() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('工具種類詳細') !== -1) { Logger.log('「工具種類詳細」は追加済みです'); return; }
  var afterCol = header.indexOf('工具種類');
  var insertAt = afterCol !== -1 ? afterCol + 2 : sheet.getLastColumn() + 1;
  sheet.insertColumnAfter(insertAt - 1);
  sheet.getRange(1, insertAt).setValue('工具種類詳細');
  try { CacheService.getScriptCache().remove('toolFieldSuggestions'); } catch (e) {}
  Logger.log('「工具種類詳細」列を追加しました');
}

/**
 * SHEET_TOOL_POSITIONSに「突切方向」「突切刃形」列を追加する（既存シート用、初回のみ手動実行）。
 * 工具種類が「突切」の時だけ選ぶ2項目（方向＝右/左、刃形＝N/勝手付）を追加するため
 * （2026-09-12、ユーザー要望）。「Y軸位置」列の直後に追加、既存行は空欄のまま。
 */
function addToolCutoffFieldsColumns() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TOOL_POSITIONS);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (header.indexOf('突切方向') !== -1) { Logger.log('「突切方向」等は追加済みです'); return; }
  var afterCol = header.indexOf('Y軸位置');
  var insertAt = afterCol !== -1 ? afterCol + 2 : sheet.getLastColumn() + 1;
  sheet.insertColumnsAfter(insertAt - 1, 2);
  sheet.getRange(1, insertAt, 1, 2).setValues([['突切方向', '突切刃形']]);
  Logger.log('「突切方向」「突切刃形」列を追加しました');
}



/**
 * 【速度改善・2027-01-02】既存の索引シートに新しい列を追加する。GASエディタで1回だけ実行すること。
 * 製番インデックス：機械名・機番・材種名・得意先名／図番インデックス：得意先名
 */
function addIndexSpeedupColumns() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  function addCols(sheetName, cols) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) throw new Error(sheetName + 'シートが見つかりません');
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    cols.forEach(function (c) {
      if (header.indexOf(c) === -1) {
        sheet.getRange(1, header.length + 1).setValue(c);
        header.push(c);
        Logger.log(sheetName + 'に「' + c + '」列を追加しました');
      }
    });
  }
  addCols(SHEET_SEIBAN_INDEX, ['機械名', '機番', '材種名', '得意先名']);
  addCols(SHEET_ZUBAN_INDEX, ['得意先名']);
  Logger.log('完了しました');
}

/** 製番インデックスの定期更新トリガー（15分ごと）を登録する。GASエディタで1回だけ実行すること。 */
function setupSeibanSyncTrigger() {
  deleteTriggersByHandler_('syncSeibanIndexRecent');
  ScriptApp.newTrigger('syncSeibanIndexRecent').timeBased().everyMinutes(15).create();
  Logger.log('15分ごとにsyncSeibanIndexRecentを実行するトリガーを登録しました');
}

/**
 * 進捗状況照会の末尾（新しいロットが追加される側）の6000行を読み、製造番号ごとの図番・品名・得意先・
 * 機械名・機番・材種名・得意先名を製番インデックスへ先回りで保存・更新する。QR読み取り時に
 * 進捗状況照会を検索しなくて済むようにするための定期処理（2027-01-02）。
 * 図番が複数ある製番、工程順=1の行が末尾範囲に無い製番は対象外（読み取り時に従来通り検索する）。
 */
function syncSeibanIndexRecent() {
  var t0 = Date.now();
  var src = SpreadsheetApp.openById(IPRO_PROGRESS_SPREADSHEET_ID).getSheetByName('進捗状況照会');
  if (!src) { Logger.log('進捗状況照会タブが見つかりません'); return; }
  var lastRow = src.getLastRow(), lastCol = src.getLastColumn();
  var header = src.getRange(1, 1, 1, lastCol).getValues()[0];
  var startRow = Math.max(2, lastRow - 6000 + 1);
  var data = src.getRange(startRow, 1, lastRow - startRow + 1, lastCol).getValues();
  var seibanCol = header.indexOf('製造番号');
  if (seibanCol === -1) { Logger.log('製造番号列が見つかりません'); return; }

  var groups = {};
  var order = [];
  data.forEach(function (r) {
    var sb = String(r[seibanCol] || '').trim();
    if (!sb) return;
    if (!groups[sb]) { groups[sb] = []; order.push(sb); }
    groups[sb].push(rowToObject_(header, r));
  });

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SEIBAN_INDEX);
    var values = sheet.getDataRange().getValues();
    var ih = values[0];
    ['機械名', '機番', '材種名', '得意先名'].forEach(function (c) { requireColumnIndex_(ih, c); });
    var sbCol = ih.indexOf('製造番号');
    var existing = {};
    for (var i = 1; i < values.length; i++) existing[String(values[i][sbCol])] = i;

    var textCols = ['製造番号', '図番', '得意先コード', '機番'];
    var keyCols = ['図番', '品名', '得意先コード', '機械名', '機番', '材種名', '得意先名'];
    var newRows = [], updated = 0, skipped = 0;
    order.forEach(function (sb) {
      var rows = groups[sb];
      var zubans = {};
      rows.forEach(function (r) {
        var z = stripZubanPrefix_(r['品番(図番）'] || r['品番(図番)']);
        if (z) zubans[z] = true;
      });
      var zl = Object.keys(zubans);
      var hasFirst = rows.some(function (r) { return Number(r['工程順']) === 1; });
      if (zl.length !== 1 || !hasFirst) { skipped++; return; }
      var af = extractProcessAutofillFromIproRows_(rows);
      var fields = {
        '製造番号': sb, '図番': zl[0], '品名': rows[0]['品名'] || '', '得意先コード': rows[0]['得意先コード'] || '',
        '機械名': af.machine, '機番': af.machineNo, '材種名': af.material, '得意先名': af.customer, '更新日時': new Date()
      };
      if (existing[sb] !== undefined) {
        var cur = rowToObject_(ih, values[existing[sb]]);
        var same = keyCols.every(function (k) { return numericZubanKey_(cur[k]) === numericZubanKey_(fields[k]); });
        if (same) return;
        var merged = Object.assign({}, cur, fields);
        var rowArr = ih.map(function (h) { return merged[h] !== undefined ? merged[h] : ''; });
        setTextFormatForIndexColumns_(sheet, existing[sb] + 1, ih, textCols);
        sheet.getRange(existing[sb] + 1, 1, 1, ih.length).setValues([rowArr]);
        updated++;
      } else {
        newRows.push(ih.map(function (h) { return fields[h] !== undefined ? fields[h] : ''; }));
      }
    });
    if (newRows.length) {
      var startIdx = sheet.getLastRow() + 1;
      textCols.forEach(function (c) {
        var ci = ih.indexOf(c);
        if (ci !== -1) sheet.getRange(startIdx, ci + 1, newRows.length, 1).setNumberFormat('@');
      });
      sheet.getRange(startIdx, 1, newRows.length, ih.length).setValues(newRows);
    }
    Logger.log('製番インデックス同期: 対象' + order.length + '件／新規' + newRows.length + '件／更新' + updated + '件／対象外' + skipped + '件／' + (Date.now() - t0) + 'ms');
  } finally {
    lock.releaseLock();
  }
}
