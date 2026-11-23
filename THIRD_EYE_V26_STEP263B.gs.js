
/**
 * THIRD EYE v2.6 STEP26.3-B
 * JRA公式ページによるZERO_HISTORY判定
 *
 * Dependencies:
 * THIRD_EYE_INTEGRATION.gs
 * THIRD_EYE_V26_STEP24.gs
 *
 * Read-only.
 * No storage, scoring, LINE, tickets or triggers.
 */

// HTMLからJRA成績テーブルを抽出
function teV26S263B2GetTables(body) {

  if (typeof body !== 'string' || !body.length) {
    throw new Error('JRAページHTMLがありません');
  }

  return [
    ...body.matchAll(
      /<table\b[^>]*>[\s\S]*?<\/table>/gi
    )
  ].map(x => teiClean(x[0]).replace(/\s+/g, ' '));
}


// 平地・障害の出走回数が0か確認
function teV26S263B2ZeroTotal(tables, label) {

  const table = tables.find(t => t.includes(label));

  if (!table) return false;

  const p = table.indexOf(label);
  const section = table.substring(p + label.length);

  const header =
    /1着\s*2着\s*3着\s*4着\s*以下\s*出走\s*回数/;

  const m = section.match(header);

  if (!m) return false;

  const after = section.substring(m.index + m[0].length);

  const values = after
    .replace(/勝率|連対率|3着内率/g, '')
    .match(/\d+/g);

  if (!values || values.length < 5) return false;

  return values.slice(0, 5).every(
    v => Number(v) === 0
  );
}


// JRA公式ページから未出走を判定
function teV26S263B2Classify(body) {

  const tables = teV26S263B2GetTables(body);

  const noResults = tables.some(t =>
    /出走レース\s*該当するデータがありません/.test(t)
  );

  if (!noResults) {
    return {
      status: 'UNKNOWN',
      verified: false
    };
  }

  const flat = teV26S263B2ZeroTotal(
    tables,
    '平地レース合計'
  );

  const obstacle = teV26S263B2ZeroTotal(
    tables,
    '障害レース合計'
  );

  if (!flat || !obstacle) {
    return {
      status: 'UNKNOWN',
      verified: false
    };
  }

  return {
    status: 'ZERO_HISTORY',
    source: 'JRA公式競走馬ページ',
    verified: true,
    runs: 0
  };
}


// 単体テスト：実際のキラーループ
function testThirdEyeV26S263B2ZeroHistory() {

  Logger.log('===== STEP26.3-B2 ZERO_HISTORY TEST =====');

  const venue = TEI.venues.find(
    v => v.name === '東京'
  );

  if (!venue) throw new Error('東京の開催設定なし');

  const links = teiLinks(venue);
  const html = teiFetchEntry(
    links.entries.get(4)
  );

  const horses = teV26S24HorseLinks(html);
  const horse = horses.find(
    h => h.name === 'キラーループ'
  );

  if (!horse || !horse.horseCname) {
    throw new Error('キラーループのCNAME取得失敗');
  }

  const url =
    'https://www.jra.go.jp/JRADB/accessU.html?CNAME=' +
    encodeURIComponent(horse.horseCname);

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error(
      'JRA HTTPエラー: ' + response.getResponseCode()
    );
  }

  const body = response.getContentText('Shift_JIS');

  if (!teiClean(body).includes(teiClean(horse.name))) {
    throw new Error('馬名照合失敗');
  }

  const result = teV26S263B2Classify(body);

  Logger.log('対象=' + horse.name);
  Logger.log('判定=' + JSON.stringify(result));

  if (result.status !== 'ZERO_HISTORY' ||
      result.verified !== true ||
      result.runs !== 0) {
    throw new Error('ZERO_HISTORY判定FAIL');
  }

  Logger.log('PASS: JRA公式ページによる未出走確認');
  Logger.log('保存・採点・LINE・買い目・トリガー変更なし');
}
