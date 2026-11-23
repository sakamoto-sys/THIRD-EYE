
function testThirdEyeV25Step1() {
  const timezone = 'Asia/Tokyo';

  // 検証日。実運用時は当日の日付に切り替える
  const predictionDate = new Date(2026, 11, 13);

  const saturday = new Date(predictionDate);
  saturday.setDate(saturday.getDate() - 1);

  const sundayText = Utilities.formatDate(
    predictionDate, timezone, 'yyyyMMdd'
  );
  const saturdayText = Utilities.formatDate(
    saturday, timezone, 'yyyyMMdd'
  );

  Logger.log('===== THIRD EYE v2.5 STEP 1 =====');
  Logger.log('予想日（日曜日）: ' + sundayText);
  Logger.log('集計開始日（土曜日）: ' + saturdayText);

  if (predictionDate.getDay() !== 0) {
    throw new Error('予想日が日曜日ではありません');
  }

  Logger.log('日付計算テスト成功');
}

function testThirdEyeV25Step2() {
  const targetDate = '20261213';

  const year = targetDate.slice(0, 4);
  const month = targetDate.slice(4, 6);
  const mmdd = targetDate.slice(4, 8);

  const url =
    'https://www.jra.go.jp/keiba/calendar' +
    year + '/' + year + '/' +
    month + '/' + mmdd + '.html';

  Logger.log('===== THIRD EYE v2.5 STEP 2 =====');
  Logger.log('対象日: ' + targetDate);

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  Logger.log('HTTP: ' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    throw new Error('JRAページ取得失敗');
  }

  Logger.log('ページ取得成功');
  Logger.log('===== STEP 2 終了 =====');
}


function testThirdEyeV25Step3() {
  const targetDate = '20261213';

  const year = targetDate.slice(0, 4);
  const month = targetDate.slice(4, 6);
  const mmdd = targetDate.slice(4, 8);

  const url = 'https://www.jra.go.jp/keiba/calendar' +
    year + '/' + year + '/' + month + '/' + mmdd + '.html';

  const response = UrlFetchApp.fetch(url);
const html = response.getContentText('Shift_JIS');

  const venues = {
    '05': '東京',
    '06': '中山',
    '08': '京都',
    '09': '阪神'
  };

  const expected = {
    '05': false,
    '06': true,
    '08': false,
    '09': true
  };

  Logger.log('===== THIRD EYE v2.5 STEP 3 =====');

  for (const [code, name] of Object.entries(venues)) {
    const found = html.includes(name);
    Logger.log(
      name + ': ' +
      (found ? 'ページ内に名称あり' : '名称なし') +
      ' / 期待する開催判定: ' +
      (expected[code] ? '開催あり' : '開催なし')
    );
  }

  Logger.log('===== STEP 3 終了 =====');
}
function testThirdEyeV25Step4() {

  const targetDate = '20261213';

  const venues = {
    '東京': '05',
    '中山': '06',
    '京都': '08',
    '阪神': '09'
  };

  const year = targetDate.slice(0, 4);
  const month = targetDate.slice(4, 6);
  const mmdd = targetDate.slice(4, 8);

  const url =
    'https://www.jra.go.jp/keiba/calendar' + year +
    '/' + year + '/' + month + '/' + mmdd + '.html';

  Logger.log('===== THIRD EYE v2.5 STEP 4 =====');
  Logger.log('対象日: ' + targetDate);

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  const status = response.getResponseCode();
  Logger.log('HTTP: ' + status);

  if (status !== 200) {
    Logger.log('判定不能: ページ取得失敗');
    return;
  }

  const html = response.getContentText('Shift_JIS');

  const body = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/\s+/g, ' ');

  const heading =
    Number(month) + '月' +
    Number(targetDate.slice(6, 8)) + '日';

  if (!body.includes(heading)) {
    Logger.log('判定不能: 対象日を確認できません');
    return;
  }

  const found = [];

  Object.entries(venues).forEach(([name, code]) => {

    const pattern = new RegExp(
      '[1-9][0-9]*回\\s*' + name + '\\s*[1-9][0-9]*日'
    );

    if (pattern.test(body)) {
      found.push({ name, code });
      Logger.log(name + ': 開催あり / ' + code);
    } else {
      Logger.log(name + ': 開催記載なし');
    }

  });

  Logger.log('対象開催場数: ' + found.length);
  Logger.log(
    '対象開催場: ' + found.map(v => v.name).join('、')
  );

  const expected = ['06', '09'];
  const actual = found.map(v => v.code).sort();

  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    Logger.log('★★★ STEP 4 検証成功 ★★★');
  } else {
    Logger.log('要確認: 想定した開催場と一致しません');
  }

  Logger.log('===== STEP 4 終了 =====');
}

function testThirdEyeV25Step5() {
  const targetDate = '20261213';

  // STEP 4で確認済みの開催競馬場
  const venues = [
    { code: '06', name: '中山' },
    { code: '09', name: '阪神' }
  ];

  Logger.log('===== THIRD EYE v2.5 STEP 5 =====');
  Logger.log('対象日: ' + targetDate);

  const raceUrls = [];

  for (const venue of venues) {
    for (let race = 1; race <= 12; race++) {
      const raceNo = String(race).padStart(2, '0');

      raceUrls.push({
        date: targetDate,
        venue: venue.name,
        venueCode: venue.code,
        race: race,
        raceNo: raceNo
      });
    }

    Logger.log(venue.name + ': 12レース分生成');
  }

  Logger.log('生成レース数: ' + raceUrls.length);

  if (raceUrls.length === 24) {
    Logger.log('★★★ STEP 5 第1段階成功 ★★★');
  } else {
    Logger.log('要確認: レース数が一致しません');
  }

  Logger.log('===== STEP 5 終了 =====');
}

function testThirdEyeV25Step6() {
  const targetDate = '20261213';

  const venues = {
    '東京': '05',
    '中山': '06',
    '京都': '08',
    '阪神': '09'
  };

  const year = targetDate.slice(0, 4);
  const month = targetDate.slice(4, 6);
  const mmdd = targetDate.slice(4, 8);

  const url =
    'https://www.jra.go.jp/keiba/calendar' +
    year + '/' + year + '/' + month + '/' +
    mmdd + '.html';

  Logger.log('===== THIRD EYE v2.5 STEP 6 =====');
  Logger.log('対象日: ' + targetDate);

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  const status = response.getResponseCode();
  Logger.log('HTTP: ' + status);

  if (status !== 200) {
    throw new Error('開催ページの取得に失敗');
  }

  const html = response.getContentText('Shift_JIS');

  const body = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/\s+/g, ' ');

  const heading =
    Number(month) + '月' +
    Number(targetDate.slice(6, 8)) + '日';

  if (!body.includes(heading)) {
    throw new Error('対象日を確認できません');
  }

  const activeVenues = [];

  for (const [name, code] of Object.entries(venues)) {
    const pattern = new RegExp(
      '[1-9][0-9]*回\\s*' + name +
      '\\s*[1-9][0-9]*日'
    );

    if (pattern.test(body)) {
      activeVenues.push({ name, code });
      Logger.log(name + ': 開催あり');
    } else {
      Logger.log(name + ': 開催記載なし');
    }
  }

  if (activeVenues.length === 0) {
    throw new Error('対象開催場が検出されませんでした');
  }

  const races = [];

  for (const venue of activeVenues) {
    for (let race = 1; race <= 12; race++) {
      races.push({
        date: targetDate,
        venueCode: venue.code,
        venueName: venue.name,
        raceNumber: race
      });
    }
  }

  Logger.log('対象開催場数: ' + activeVenues.length);
  Logger.log(
    '対象開催場: ' +
    activeVenues.map(v => v.name).join('、')
  );
  Logger.log('生成レース識別情報数: ' + races.length);

  if (
    targetDate === '20261213' &&
    activeVenues.map(v => v.code).sort().join(',') === '06,09' &&
    races.length === 24
  ) {
    Logger.log('★★★ STEP 6 連動テスト成功 ★★★');
  } else {
    Logger.log('要確認: テスト期待値と一致しません');
  }

  Logger.log('===== STEP 6 終了 =====');
}

function testThirdEyeV25Step7() {
  Logger.log('===== THIRD EYE v2.5 STEP 7 =====');

  // 過去に取得成功したJRAページを調査
  const seeds = [
    'pw01sde105202605030120261114/87',
    'pw01sde108202605030120261114/65'
  ];

  const base =
    'https://www.jra.go.jp/JRADB/accessS.html?CNAME=';

  const found = new Set();

  for (const seed of seeds) {
    const url = base + encodeURIComponent(seed);

    try {
      const response = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true
      });

      Logger.log('HTTP: ' + response.getResponseCode());

      if (response.getResponseCode() !== 200) {
        continue;
      }

      const html = response.getContentText('Shift_JIS');

      // HTML中のJRAレースリンクを調査
      const regex =
        /pw01sde\d+\/[A-Za-z0-9]+/gi;

      const matches = html.match(regex) || [];

      Logger.log('検出候補数: ' + matches.length);

      for (const match of matches) {
        found.add(match);
      }

    } catch (error) {
      Logger.log('取得エラー: ' + String(error));
    }
  }

  Logger.log('重複除外後の候補数: ' + found.size);

  [...found].slice(0, 10).forEach((cname, i) => {
    Logger.log((i + 1) + ': ' + cname);
  });

  if (found.size === 0) {
    Logger.log(
      'リンク未検出。別の取得元を調査する必要があります'
    );
  } else {
    Logger.log(
      'リンク候補を検出。日付・競馬場・R番号の検証が必要です'
    );
  }

  Logger.log('===== STEP 7 終了 =====');
}

function testThirdEyeV25Step71() {
  Logger.log('===== THIRD EYE v2.5 STEP 7.1 =====');

  const base =
    'https://www.jra.go.jp/JRADB/accessS.html?CNAME=';

  const seed = 'pw01sde105202605030120261114/87';

  const response = UrlFetchApp.fetch(
    base + encodeURIComponent(seed),
    { muteHttpExceptions: true }
  );

  Logger.log('HTTP: ' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    throw new Error('ページ取得失敗');
  }

  const html = response.getContentText('Shift_JIS');

  Logger.log('HTML文字数: ' + html.length);

  // CNAMEを含む記述を抽出
  const matches = html.match(
    /.{0,80}CNAME.{0,120}/gi
  ) || [];

  Logger.log('CNAMEを含む行の候補数: ' + matches.length);

  matches.slice(0, 10).forEach((line, i) => {
    Logger.log((i + 1) + ': ' + line);
  });

  Logger.log('===== STEP 7.1 終了 =====');
}

function testThirdEyeV25Step72() {
  const url = 'https://www.jra.go.jp/JRADB/accessS.html';

  Logger.log('===== THIRD EYE v2.5 STEP 7.2 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  Logger.log('HTTP: ' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    Logger.log('ページ取得失敗');
    return;
  }

  const html = response.getContentText('Shift_JIS');

  const links = [...html.matchAll(
    /<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi
  )].map(m => m[1]);

  const unique = [...new Set(links)];

  Logger.log('リンク総数: ' + links.length);
  Logger.log('重複除外後: ' + unique.length);

  unique.slice(0, 40).forEach((link, i) => {
    Logger.log((i + 1) + ': ' + link);
  });

  Logger.log('===== STEP 7.2 終了 =====');
}


function testThirdEyeV25Step73() {
  const pages = [
    {
      name: '今週の競馬',
      url: 'https://www.jra.go.jp/keiba/thisweek/'
    },
    {
      name: '競走成績',
      url: 'https://www.jra.go.jp/datafile/seiseki/'
    }
  ];

  Logger.log('===== THIRD EYE v2.5 STEP 7.3 =====');

  for (const page of pages) {
    Logger.log('調査対象: ' + page.name);

    try {
      const response = UrlFetchApp.fetch(page.url, {
        muteHttpExceptions: true
      });

      Logger.log('HTTP: ' + response.getResponseCode());

      if (response.getResponseCode() !== 200) {
        Logger.log('取得できませんでした');
        continue;
      }

      const html = response.getContentText('Shift_JIS');

      const links = [...html.matchAll(
        /href\s*=\s*["']([^"']+)["']/gi
      )].map(m => m[1]);

      const unique = [...new Set(links)];

      const candidates = unique.filter(link =>
        /race|result|seiseki|syutuba|shutuba|access|calendar|2026/i
          .test(link)
      );

      Logger.log('全リンク数: ' + unique.length);
      Logger.log('関連リンク候補数: ' + candidates.length);

      candidates.slice(0, 30).forEach((link, i) => {
        Logger.log((i + 1) + ': ' + link);
      });

    } catch (e) {
      Logger.log('取得エラー: ' + String(e));
    }
  }

  Logger.log('===== STEP 7.3 終了 =====');
}


function testThirdEyeV25Step74() {
  const urls = [
    {
      name: 'JRAデータベース',
      url: 'https://www.jra.go.jp/JRADB/accessD.html?CNAME=pw01dde0103202603051120261121/51'
    },
    {
      name: '2026年競走成績',
      url: 'https://www.jra.go.jp/datafile/seiseki/report/2026.html'
    }
  ];

  Logger.log('===== THIRD EYE v2.5 STEP 7.4 =====');

  for (const item of urls) {
    Logger.log('調査対象: ' + item.name);

    try {
      const response = UrlFetchApp.fetch(item.url, {
        muteHttpExceptions: true,
        followRedirects: true
      });

      const status = response.getResponseCode();
      Logger.log('HTTP: ' + status);

      if (status !== 200) {
        Logger.log('取得不可');
        continue;
      }

      const html = response.getContentText('Shift_JIS');

      Logger.log('HTML文字数: ' + html.length);

      const checks = {
        '騎手': html.includes('騎手'),
        '着順': html.includes('着順'),
        'レース': html.includes('レース'),
        'CNAME': html.includes('CNAME')
      };

      Object.entries(checks).forEach(([key, value]) => {
        Logger.log(key + ': ' + (value ? 'あり' : 'なし'));
      });

      const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      Logger.log(
        'ページタイトル: ' +
        (title ? title[1].trim() : '取得できず')
      );

    } catch (e) {
      Logger.log('エラー: ' + String(e));
    }
  }

  Logger.log('===== STEP 7.4 終了 =====');
}


function testThirdEyeV25Step75() {
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  Logger.log('===== THIRD EYE v2.5 STEP 7.5 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  Logger.log('HTTP: ' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    Logger.log('ページ取得失敗');
    return;
  }

  const html = response.getContentText('Shift_JIS');

  const title = html.match(
    /<title[^>]*>([\s\S]*?)<\/title>/i
  );

  Logger.log(
    'タイトル: ' +
    (title ? title[1].trim() : '取得不可')
  );

  const keywords = ['騎手', '馬名', '着順'];

  for (const keyword of keywords) {
    Logger.log('--- 調査: ' + keyword + ' ---');

    let position = 0;
    let count = 0;

    while (
      (position = html.indexOf(keyword, position)) !== -1 &&
      count < 3
    ) {
      const start = Math.max(0, position - 150);
      const end = Math.min(
        html.length,
        position + keyword.length + 250
      );

      Logger.log(
        html.substring(start, end)
          .replace(/\s+/g, ' ')
      );

      position += keyword.length;
      count++;
    }

    Logger.log('表示件数: ' + count);
  }

  Logger.log('===== STEP 7.5 終了 =====');
}


function testThirdEyeV25Step76() {
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  Logger.log('===== THIRD EYE v2.5 STEP 7.6 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  Logger.log('HTTP: ' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    throw new Error('出馬表の取得に失敗');
  }

  const html = response.getContentText('Shift_JIS');

  // jockeyクラスを持つtd要素を抽出
  const cells = html.match(
    /<td\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>[\s\S]*?<\/td>/gi
  ) || [];

  Logger.log('騎手セル数: ' + cells.length);

  cells.slice(0, 20).forEach((cell, i) => {
    const text = cell
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    Logger.log((i + 1) + ': ' + text);
  });

  Logger.log('===== STEP 7.6 終了 =====');
}

function testThirdEyeV25Step76() {
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  Logger.log('===== THIRD EYE v2.5 STEP 7.6 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  Logger.log('HTTP: ' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    throw new Error('出馬表の取得に失敗');
  }

  const html = response.getContentText('Shift_JIS');

  // jockeyクラスを持つtd要素を抽出
  const cells = html.match(
    /<td\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>[\s\S]*?<\/td>/gi
  ) || [];

  Logger.log('騎手セル数: ' + cells.length);

  cells.slice(0, 20).forEach((cell, i) => {
    const text = cell
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    Logger.log((i + 1) + ': ' + text);
  });

  Logger.log('===== STEP 7.6 終了 =====');
}


function testThirdEyeV25Step77() {
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  Logger.log('===== THIRD EYE v2.5 STEP 7.7 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error('HTTP: ' + response.getResponseCode());
  }

  const html = response.getContentText('Shift_JIS');

  // 騎手セルが含まれる行を抽出
  const rows = html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];

  const clean = value => value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();

  const results = [];

  rows.forEach(row => {
    const cells = [...row.matchAll(
      /<td\b([^>]*)>([\s\S]*?)<\/td>/gi
    )];

    const getCell = className => {
      const cell = cells.find(m => {
        const classMatch = m[1].match(
          /class=["']([^"']+)["']/i
        );

        return classMatch &&
          classMatch[1].split(/\s+/).includes(className);
      });

      return cell ? clean(cell[2]) : '';
    };

    const number = getCell('num');
    const horse = getCell('horse');
    const jockey = getCell('jockey');

    // 出走馬の行に限定
    if (
      /^\d{1,2}$/.test(number) &&
      horse &&
      jockey
    ) {
      results.push({
        number: number,
        horse: horse,
        jockey: jockey
      });
    }
  });

  Logger.log('抽出された出走馬数: ' + results.length);

  results.forEach((item, i) => {
    Logger.log(
      (i + 1) +
      ' | 馬番: ' + item.number +
      ' | 馬名欄: ' + item.horse.substring(0, 70) +
      ' | 騎手欄: ' + item.jockey
    );
  });

  if (results.length === 0) {
    Logger.log('出走馬を抽出できませんでした。HTML構造の再確認が必要です。');
  }

  Logger.log('===== STEP 7.7 終了 =====');
}


function testThirdEyeV25Step78() {
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  Logger.log('===== THIRD EYE v2.5 STEP 7.8 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error('HTTP: ' + response.getResponseCode());
  }

  const html = response.getContentText('Shift_JIS');

  const rows = html.match(
    /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
  ) || [];

  const clean = value => value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let count = 0;

  rows.forEach((row, index) => {
    if (
      row.includes('嶋田') ||
      row.includes('純次')
    ) {
      count++;

      Logger.log('該当行番号: ' + index);
      Logger.log('行のテキスト: ' + clean(row).substring(0, 600));
      Logger.log('行のHTML: ' + row.substring(0, 1500));
    }
  });

  Logger.log('該当行数: ' + count);
  Logger.log('===== STEP 7.8 終了 =====');
}


function testThirdEyeV25Step79() {
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  Logger.log('===== THIRD EYE v2.5 STEP 7.9 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error('HTTP: ' + response.getResponseCode());
  }

  const html = response.getContentText('Shift_JIS');

  const rows = html.match(
    /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
  ) || [];

  const clean = value => value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const horses = [];

  rows.forEach(row => {
    const cells = [...row.matchAll(
      /<td\b([^>]*)>([\s\S]*?)<\/td>/gi
    )];

    const getCell = className => {
      const found = cells.find(m => {
        const match = m[1].match(
          /class=["']([^"']+)["']/i
        );

        return match &&
          match[1].split(/\s+/).includes(className);
      });

      return found ? clean(found[2]) : '';
    };

    const number = getCell('num');
    const horse = getCell('horse');
    const jockey = getCell('jockey');

    if (!horse || !jockey) return;

    let status = '';

    if (/^\d{1,2}$/.test(number)) {
      status = '出走';
    } else if (number.includes('取消')) {
      status = '取消';
    } else if (number.includes('除外')) {
      status = '除外';
    } else {
      return;
    }

    const nameMatch = row.match(
      /<div class="name">\s*(?:<a[^>]*>)?([^<]+)/
    );

    const name = nameMatch
      ? nameMatch[1].trim()
      : horse.substring(0, 20);

    horses.push({
      number: number,
      name: name,
      jockey: jockey,
      status: status
    });
  });

  horses.forEach((h, i) => {
    Logger.log(
      (i + 1) +
      ' | 馬番欄: ' + h.number +
      ' | 馬名: ' + h.name +
      ' | 状態: ' + h.status +
      ' | 騎手欄: ' + h.jockey
    );
  });

  const running = horses.filter(
    h => h.status === '出走'
  );

  const cancelled = horses.filter(
    h => h.status === '取消'
  );

  const excluded = horses.filter(
    h => h.status === '除外'
  );

  Logger.log('----------------------');
  Logger.log('掲載馬数: ' + horses.length);
  Logger.log('出走馬数: ' + running.length);
  Logger.log('取消馬数: ' + cancelled.length);
  Logger.log('除外馬数: ' + excluded.length);

  Logger.log('===== STEP 7.9 終了 =====');
}


function testThirdEyeV25Step81() {
  const url =
    'https://www.jra.go.jp/JRADB/accessS.html?' +
    'CNAME=pw01sde105202605030120261114/87';

  Logger.log('===== THIRD EYE v2.5 STEP 8.1 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  Logger.log('HTTP: ' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    throw new Error('結果ページ取得失敗');
  }

  const html = response.getContentText('Shift_JIS');

  const title = html.match(
    /<title[^>]*>([\s\S]*?)<\/title>/i
  );

  Logger.log(
    'タイトル: ' +
    (title ? title[1].trim() : '取得不可')
  );

  Logger.log('HTML文字数: ' + html.length);

  const keywords = [
    '着順',
    '騎手',
    '払戻',
    '単勝',
    '競走成績'
  ];

  keywords.forEach(keyword => {
    Logger.log(
      keyword + ': ' +
      (html.includes(keyword) ? 'あり' : 'なし')
    );
  });

  const rows = html.match(
    /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
  ) || [];

  Logger.log('HTML表の行数: ' + rows.length);

  const clean = value => value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  rows.slice(0, 12).forEach((row, i) => {
    Logger.log(
      '行' + (i + 1) + ': ' +
      clean(row).substring(0, 200)
    );
  });

  Logger.log('===== STEP 8.1 終了 =====');
}


function testThirdEyeV25Step82() {
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  Logger.log('===== THIRD EYE v2.5 STEP 8.2 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error('HTTP: ' + response.getResponseCode());
  }

  const html = response.getContentText('Shift_JIS');

  // 通常リンクとJavaScript内のリンクを調査
  const patterns = [
    /href\s*=\s*["']([^"']+)["']/gi,
    /doAction\s*\(\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']/gi
  ];

  const candidates = [];

  patterns.forEach((pattern, type) => {
    for (const match of html.matchAll(pattern)) {
      const value = type === 0
        ? match[1]
        : match[1] + '?CNAME=' + match[2];

      if (
        /JRADB|accessS|accessD|result|seiseki/i.test(value)
      ) {
        candidates.push(value);
      }
    }
  });

  const unique = [...new Set(candidates)];

  Logger.log('関連リンク数: ' + unique.length);

  unique.slice(0, 50).forEach((link, i) => {
    Logger.log((i + 1) + ': ' + link);
  });

  // 結果ページへの案内文を確認
  const keywords = ['レース結果', '競走成績', '払戻金'];

  keywords.forEach(keyword => {
    const pos = html.indexOf(keyword);

    Logger.log('--- ' + keyword + ' ---');

    if (pos < 0) {
      Logger.log('該当なし');
    } else {
      Logger.log(
        html.substring(
          Math.max(0, pos - 200),
          Math.min(html.length, pos + 300)
        ).replace(/\s+/g, ' ')
      );
    }
  });

  Logger.log('===== STEP 8.2 終了 =====');
}


function testThirdEyeV25Step83() {
  const url =
    'https://www.jra.go.jp/JRADB/accessS.html?' +
    'CNAME=pw01sde1003202603051120261121/EC';

  Logger.log('===== THIRD EYE v2.5 STEP 8.3 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  const status = response.getResponseCode();
  Logger.log('HTTP: ' + status);

  if (status !== 200) {
    throw new Error('HTTPエラー: ' + status);
  }

  const html = response.getContentText('Shift_JIS');

  const titleMatch = html.match(
    /<title[^>]*>([\s\S]*?)<\/title>/i
  );

  const title = titleMatch
    ? titleMatch[1].trim()
    : '取得不可';

  Logger.log('ページタイトル: ' + title);
  Logger.log('HTML文字数: ' + html.length);

  if (/パラメータエラー/.test(title)) {
    Logger.log('判定: パラメータエラー');
    return;
  }

  const rows = html.match(
    /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
  ) || [];

  Logger.log('表の行数: ' + rows.length);

  const clean = value => value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  rows.slice(0, 20).forEach((row, i) => {
    Logger.log(
      '行' + (i + 1) + ': ' +
      clean(row).substring(0, 180)
    );
  });

  Logger.log('===== STEP 8.3 終了 =====');
}


function testThirdEyeV25Step84() {
  const url =
    'https://www.jra.go.jp/JRADB/accessS.html?' +
    'CNAME=pw01sde1003202603051120261121/EC';

  Logger.log('===== THIRD EYE v2.5 STEP 8.4 =====');

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error('HTTP: ' + response.getResponseCode());
  }

  const html = response.getContentText('Shift_JIS');

  const title = (html.match(
    /<title[^>]*>([\s\S]*?)<\/title>/i
  ) || [,''])[1];

  if (!title.includes('レース結果')) {
    throw new Error('結果ページではありません: ' + title);
  }

  const clean = value => value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();

  const rows = html.match(
    /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
  ) || [];

  const results = [];
  const skipped = [];

  rows.forEach(row => {
    const cells = [...row.matchAll(
      /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
    )].map(m => clean(m[1]));

    if (cells.length < 7) return;

    const rank = cells[0];

    if (!/^\d+$/.test(rank)) {
      if (/取消|除外|中止/.test(rank)) {
        skipped.push({
          status: rank,
          cells: cells.slice(0, 7)
        });
      }
      return;
    }

    // 想定する列順:
    // 着順・枠・馬番・馬名・性齢・負担重量・騎手名
    const number = cells[2];
    const horse = cells[3];
    const jockey = cells[6];

    if (
      !/^\d{1,2}$/.test(number) ||
      !horse ||
      !jockey
    ) {
      Logger.log('列構造要確認: ' + JSON.stringify(
        cells.slice(0, 8)
      ));
      return;
    }

    results.push({
      rank: Number(rank),
      number: Number(number),
      horse: horse,
      jockey: jockey,
      top3: Number(rank) <= 3
    });
  });

  results.forEach(r => {
    Logger.log(
      r.rank + '着 | ' +
      r.number + '番 | ' +
      r.horse + ' | ' +
      r.jockey +
      (r.top3 ? ' ★3着以内' : '')
    );
  });

  Logger.log('----------------------');
  Logger.log('着順抽出数: ' + results.length);
  Logger.log(
    '3着以内: ' +
    results.filter(r => r.top3).length
  );
  Logger.log('特殊状態行: ' + skipped.length);

  skipped.forEach(s => {
    Logger.log('特殊状態: ' + JSON.stringify(s));
  });

  if (results.length !== 15) {
    Logger.log('警告: 想定15頭と一致しません');
  }

  Logger.log('===== STEP 8.4 終了 =====');
}


function testThirdEyeV25Step85() {
  Logger.log('===== THIRD EYE v2.5 STEP 8.5 =====');

  // 実際に取得できたJRA公式結果ページのみ登録
  const raceUrls = [
    'https://www.jra.go.jp/JRADB/accessS.html?CNAME=pw01sde1003202603051120261121/EC'
  ];

  const jockeyStats = {};
  const processed = new Set();
  let completedRaces = 0;

  const clean = value => value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();

  for (const url of raceUrls) {
    if (processed.has(url)) {
      Logger.log('重複URLを除外: ' + url);
      continue;
    }
    processed.add(url);

    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error('HTTP取得失敗: ' + url);
    }

    const html = response.getContentText('Shift_JIS');

    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch ? clean(titleMatch[1]) : '';

    if (!title.includes('レース結果')) {
      throw new Error('結果ページではありません: ' + title);
    }

    const rows = html.match(
      /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
    ) || [];

    const raceResults = [];
    let cancellations = 0;

    rows.forEach(row => {
      const cells = [...row.matchAll(
        /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      )].map(m => clean(m[1]));

      if (cells.length < 7) return;

      const rankText = cells[0];

      if (/取消|除外/.test(rankText)) {
        cancellations++;
        return;
      }

      // 競走中止は実際に騎乗したため分母に含める
      const isFinished = /^\d+$/.test(rankText);
      const isStopped = /中止/.test(rankText);

      if (!isFinished && !isStopped) return;

      const number = cells[2];
      const horse = cells[3];
      const jockey = cells[6];

      if (!/^\d{1,2}$/.test(number) || !horse || !jockey) {
        throw new Error('結果表の列構造が想定外です');
      }

      raceResults.push({
        jockey: jockey,
        top3: isFinished && Number(rankText) <= 3
      });
    });

    // 不完全な結果表を集計しない
    if (
      raceResults.length === 0 ||
      raceResults.filter(r => r.top3).length !== 3
    ) {
      throw new Error('着順データの検証に失敗: ' + url);
    }

    raceResults.forEach(r => {
      if (!jockeyStats[r.jockey]) {
        jockeyStats[r.jockey] = {
          rides: 0,
          top3: 0
        };
      }

      jockeyStats[r.jockey].rides++;

      if (r.top3) {
        jockeyStats[r.jockey].top3++;
      }
    });

    completedRaces++;

    Logger.log(
      'レース取得成功: ' +
      raceResults.length + '騎乗 / ' +
      cancellations + '取消・除外'
    );
  }

  const ranking = Object.entries(jockeyStats)
    .map(([name, stat]) => ({
      name: name,
      rides: stat.rides,
      top3: stat.top3,
      rate: stat.top3 / stat.rides * 100
    }))
    .sort((a, b) =>
      b.rate - a.rate ||
      b.rides - a.rides ||
      a.name.localeCompare(b.name, 'ja')
    );

  Logger.log('----- 騎手別複勝率 -----');

  ranking.forEach((r, i) => {
    Logger.log(
      (i + 1) + '位 | ' +
      r.name +
      ' | 騎乗数: ' + r.rides +
      ' | 3着以内: ' + r.top3 +
      ' | 複勝率: ' + r.rate.toFixed(1) + '%'
    );
  });

  Logger.log('----------------------');
  Logger.log('集計レース数: ' + completedRaces);
  Logger.log('集計騎手数: ' + ranking.length);
  Logger.log('===== STEP 8.5 終了 =====');
}


function testThirdEyeV25Step86() {
  Logger.log('===== THIRD EYE v2.5 STEP 8.6 =====');

  const sourceUrl =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  const targetDate = '20261121';

  const response = UrlFetchApp.fetch(sourceUrl, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error('出馬表取得失敗: HTTP ' +
      response.getResponseCode());
  }

  const html = response.getContentText('Shift_JIS');

  // HTML内の実在する結果ページリンクだけを抽出
  const matches = [...html.matchAll(
    /\/JRADB\/accessS\.html\?CNAME=(pw01sde[0-9A-Za-z/]+)/gi
  )];

  const allLinks = [...new Set(
    matches.map(m => m[0])
  )];

  Logger.log('結果リンク総数: ' + allLinks.length);

  // 対象開催日の結果リンクに限定
  const targetLinks = allLinks.filter(link =>
    link.includes(targetDate)
  );

  Logger.log(
    '対象日 ' + targetDate +
    ' のリンク数: ' + targetLinks.length
  );

  targetLinks.forEach((link, i) => {
    Logger.log((i + 1) + ': ' + link);
  });

  // 最大3件を実際に開いて検証
  const testLinks = targetLinks.slice(0, 3);

  for (const link of testLinks) {
    const url = 'https://www.jra.go.jp' + link;

    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    const page = res.getContentText('Shift_JIS');

    const titleMatch = page.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? titleMatch[1].trim()
      : '取得不可';

    const rows = page.match(
      /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
    ) || [];

    Logger.log('--- URL検証 ---');
    Logger.log('URL: ' + link);
    Logger.log('HTTP: ' + res.getResponseCode());
    Logger.log('タイトル: ' + title);
    Logger.log('表の行数: ' + rows.length);
  }

  Logger.log('===== STEP 8.6 終了 =====');
}


function testThirdEyeV25Step87() {
  Logger.log('===== THIRD EYE v2.5 STEP 8.7 =====');

  const sourceUrl =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  const targetDate = '20261121';

  const response = UrlFetchApp.fetch(sourceUrl, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error('起点ページ取得失敗');
  }

  const html = response.getContentText('Shift_JIS');

  // HTMLに実在する出馬表リンクを抽出
  const matches = [...html.matchAll(
    /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi
  )];

  const links = [...new Set(
    matches.map(m => m[0])
  )];

  // 対象日で、同じ開催場を示す候補に限定
  const candidates = links.filter(link => {
    const cname = link.split('CNAME=')[1];

    return cname.startsWith('pw01dde1003') &&
      cname.includes(targetDate);
  });

  Logger.log('候補URL数: ' + candidates.length);

  candidates.forEach((link, i) => {
    Logger.log((i + 1) + ': ' + link);
  });

  // まず3件だけ実際に検証
  for (const link of candidates.slice(0, 3)) {
    const url = 'https://www.jra.go.jp' + link;

    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    const page = res.getContentText('Shift_JIS');

    const titleMatch = page.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? titleMatch[1].trim()
      : '取得不可';

    const jockeyCells = page.match(
      /<td\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>/gi
    ) || [];

    Logger.log('--- ページ検証 ---');
    Logger.log('URL: ' + link);
    Logger.log('HTTP: ' + res.getResponseCode());
    Logger.log('タイトル: ' + title);
    Logger.log('騎手セル数: ' + jockeyCells.length);
  }

  Logger.log('===== STEP 8.7 終了 =====');
}


function testThirdEyeV25Step88() {
  Logger.log('===== THIRD EYE v2.5 STEP 8.8 =====');

  const base = 'https://www.jra.go.jp';

  const sourceUrl = base +
    '/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  const targetDate = '20261121';
  const venuePrefix = 'pw01dde1003';

  function fetchHtml(url) {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + res.getResponseCode() + ': ' + url
      );
    }

    return res.getContentText('Shift_JIS');
  }

  function getTitle(html) {
    const m = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );
    return m ? m[1].trim() : '';
  }

  function extractLinks(html, pageType) {
    const pattern = pageType === 'entry'
      ? /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi
      : /\/JRADB\/accessS\.html\?CNAME=(pw01sde[0-9A-Za-z/]+)/gi;

    return [...new Set(
      [...html.matchAll(pattern)].map(m => m[0])
    )];
  }

  const sourceHtml = fetchHtml(sourceUrl);

  const entryLinks = extractLinks(
    sourceHtml, 'entry'
  ).filter(link => {
    const cname = link.split('CNAME=')[1];
    return cname.startsWith(venuePrefix) &&
      cname.includes(targetDate);
  });

  Logger.log('出馬表URL候補: ' + entryLinks.length);

  const raceNumbers = new Set();
  let entrySuccess = 0;
  let resultSuccess = 0;
  let missingResults = 0;
  let failures = 0;

  for (const entryLink of entryLinks) {
    try {
      const cname = entryLink.split('CNAME=')[1];

      // URL内の開催回・開催日・R番号の構造を確認
      const match = cname.match(
        /^pw01dde1\d{2}\d{4}\d{2}(\d{2})\d{8}\//
      );

      const raceNumber = match
        ? Number(match[1])
        : null;

      if (raceNumber !== null) {
        raceNumbers.add(raceNumber);
      }

      const entryHtml = fetchHtml(base + entryLink);
      const entryTitle = getTitle(entryHtml);

      if (!entryTitle.includes('出馬表')) {
        throw new Error('出馬表ではない: ' + entryTitle);
      }

      entrySuccess++;

      const resultLinks = extractLinks(
        entryHtml, 'result'
      ).filter(link => link.includes(targetDate));

      if (resultLinks.length !== 1) {
        missingResults++;
        Logger.log(
          'R=' + raceNumber +
          ' | 結果リンク数=' + resultLinks.length +
          ' | 要確認'
        );
        continue;
      }

      const resultLink = resultLinks[0];
      const resultHtml = fetchHtml(base + resultLink);
      const resultTitle = getTitle(resultHtml);

      if (!resultTitle.includes('レース結果')) {
        throw new Error(
          '結果ページではない: ' + resultTitle
        );
      }

      const rows = resultHtml.match(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
      ) || [];

      if (rows.length === 0) {
        throw new Error('結果表がありません');
      }

      resultSuccess++;

      Logger.log(
        'R=' + raceNumber +
        ' | 出馬表OK' +
        ' | 結果OK' +
        ' | 表行数=' + rows.length
      );

      Logger.log('結果URL: ' + resultLink);

    } catch (error) {
      failures++;
      Logger.log(
        '取得失敗: ' + entryLink +
        ' | ' + error.message
      );
    }
  }

  Logger.log('----------------------');
  Logger.log('出馬表候補: ' + entryLinks.length);
  Logger.log('出馬表取得成功: ' + entrySuccess);
  Logger.log('結果取得成功: ' + resultSuccess);
  Logger.log('結果リンク要確認: ' + missingResults);
  Logger.log('取得失敗: ' + failures);
  Logger.log(
    '確認したレース番号: ' +
    [...raceNumbers].sort((a, b) => a - b).join(',')
  );

  Logger.log('===== STEP 8.8 終了 =====');
}


function testThirdEyeV25Step89() {
  Logger.log('===== THIRD EYE v2.5 STEP 8.9 =====');

  const base = 'https://www.jra.go.jp';
  const date = '20261121';
  const venue = '03';

  const sourceUrl = base +
    '/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  function fetchHtml(url) {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');

    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch ? titleMatch[1].trim() : '';

    if (/パラメータエラー/.test(title)) {
      throw new Error('パラメータエラー');
    }

    return { html: html, title: title };
  }

  function clean(value) {
    return value
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getRaceInfo(link, type) {
    const cname = link.split('CNAME=')[1] || '';

    const pattern = type === 'entry'
      ? /^pw01dde1(\d{2})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i
      : /^pw01sde1(\d{2})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i;

    const m = cname.match(pattern);

    if (!m) return null;

    return {
      venue: m[1],
      year: m[2],
      meeting: m[3],
      day: m[4],
      race: Number(m[5]),
      date: m[6],
      identity: m.slice(1, 7).join('-')
    };
  }

  const source = fetchHtml(sourceUrl);

  if (!source.title.includes('出馬表')) {
    throw new Error('起点が出馬表ではありません');
  }

  const entryLinks = [...new Set(
    [...source.html.matchAll(
      /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi
    )].map(m => m[0])
  )];

  const entries = entryLinks
    .map(link => ({
      link: link,
      info: getRaceInfo(link, 'entry')
    }))
    .filter(item =>
      item.info &&
      item.info.venue === venue &&
      item.info.date === date
    )
    .sort((a, b) => a.info.race - b.info.race);

  const numbers = entries.map(e => e.info.race);

  Logger.log('出馬表候補数: ' + entries.length);
  Logger.log('レース番号: ' + numbers.join(','));

  const expected = Array.from(
    { length: 12 },
    (_, i) => i + 1
  );

  if (numbers.join(',') !== expected.join(',')) {
    throw new Error('レース番号の重複・欠番を検出');
  }

  const stats = {};
  let completed = 0;
  let totalRides = 0;
  let totalTop3 = 0;
  let totalCancelled = 0;
  const errors = [];

  for (const entry of entries) {
    const race = entry.info.race;

    try {
      const page = fetchHtml(base + entry.link);

      if (!page.title.includes('出馬表')) {
        throw new Error('出馬表ではありません');
      }

      const resultLinks = [...new Set(
        [...page.html.matchAll(
          /\/JRADB\/accessS\.html\?CNAME=(pw01sde[0-9A-Za-z/]+)/gi
        )].map(m => m[0])
      )];

      const matching = resultLinks.filter(link => {
        const info = getRaceInfo(link, 'result');
        return info &&
          info.identity === entry.info.identity;
      });

      if (matching.length !== 1) {
        throw new Error(
          '一致する結果URL数: ' + matching.length
        );
      }

      const result = fetchHtml(base + matching[0]);

      if (!result.title.includes('レース結果')) {
        throw new Error('結果ページではありません');
      }

      const rows = result.html.match(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
      ) || [];

      const rides = [];
      let cancelled = 0;

      rows.forEach(row => {
        const cells = [...row.matchAll(
          /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
        )].map(m => clean(m[1]));

        if (cells.length < 7) return;

        const rank = cells[0];
        const number = cells[2];
        const horse = cells[3];
        const jockey = cells[6];

        if (!/^\d{1,2}$/.test(number)) return;

        if (/取消|除外/.test(rank)) {
          cancelled++;
          return;
        }

        const finished = /^\d+$/.test(rank);
        const stopped = /中止/.test(rank);

        if (!finished && !stopped) {
          throw new Error('未対応の着順: ' + rank);
        }

        if (!horse || !jockey) {
          throw new Error('馬名または騎手名が空欄');
        }

        rides.push({
          jockey: jockey,
          top3: finished && Number(rank) <= 3
        });
      });

      if (
        rides.length === 0 ||
        rides.filter(r => r.top3).length !== 3
      ) {
        throw new Error('着順の整合性エラー');
      }

      // 検証完了後にだけ集計へ反映
      rides.forEach(r => {
        if (!stats[r.jockey]) {
          stats[r.jockey] = {
            rides: 0,
            top3: 0
          };
        }

        stats[r.jockey].rides++;

        if (r.top3) {
          stats[r.jockey].top3++;
        }
      });

      completed++;
      totalRides += rides.length;
      totalTop3 += 3;
      totalCancelled += cancelled;

      Logger.log(
        race + 'R | OK | 騎乗=' + rides.length +
        ' | 3着以内=3 | 取消・除外=' + cancelled
      );

    } catch (error) {
      errors.push(race + 'R: ' + error.message);
      Logger.log(
        race + 'R | ERROR | ' + error.message
      );
    }
  }

  Logger.log('===== 集計結果 =====');
  Logger.log('正常取得レース: ' + completed + '/12');
  Logger.log('総騎乗数: ' + totalRides);
  Logger.log('3着以内合計: ' + totalTop3);
  Logger.log('取消・除外: ' + totalCancelled);
  Logger.log('エラー数: ' + errors.length);

  if (completed !== 12 || errors.length > 0) {
    Logger.log('判定: 不完全・ランキング確定不可');
    errors.forEach(e => Logger.log(e));
    return;
  }

  const ranking = Object.entries(stats)
    .map(([name, s]) => ({
      name: name,
      rides: s.rides,
      top3: s.top3,
      rate: s.top3 / s.rides
    }))
    .sort((a, b) =>
      b.rate - a.rate ||
      b.rides - a.rides ||
      a.name.localeCompare(b.name, 'ja')
    );

  Logger.log('===== 騎手別複勝率 TOP 20 =====');

  ranking.slice(0, 20).forEach((r, i) => {
    Logger.log(
      (i + 1) + '位 | ' +
      r.name +
      ' | ' + r.rides + '騎乗' +
      ' | 3着以内=' + r.top3 +
      ' | 複勝率=' +
      (r.rate * 100).toFixed(1) + '%'
    );
  });

  Logger.log('集計騎手数: ' + ranking.length);
  Logger.log('判定: 12レース集計完了');
  Logger.log('===== STEP 8.9 終了 =====');
}


function testThirdEyeV25Step891() {
  Logger.log('===== THIRD EYE v2.5 STEP 8.9.1 =====');

  const base = 'https://www.jra.go.jp';
  const targetDate = '20261121';
  const targetVenue = '03';

  const sourceUrl = base +
    '/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  function fetchPage(url) {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');

    const m = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = m ? m[1].trim() : '';

    if (/パラメータエラー/.test(title)) {
      throw new Error('パラメータエラー');
    }

    return { html: html, title: title };
  }

  function clean(value) {
    return value
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // JRA CNAME構造を正しく解析
  function parseCname(link, type) {
    const cname = link.split('CNAME=')[1] || '';

    const prefix = type === 'entry'
      ? 'pw01dde1'
      : 'pw01sde1';

    if (!cname.startsWith(prefix)) return null;

    const body = cname.substring(prefix.length);

    const m = body.match(
      /^(\d{2})(\d{4})(\d{2})(\d{2})(\d{8})\/([0-9A-F]+)$/i
    );

    if (!m) return null;

    return {
      venue: m[1],
      year: m[2],
      meeting: m[3],
      day: m[4],
      race: Number(m[5]),
      date: m[6],
      identity: m.slice(1, 7).join('-')
    };
  }

  function extractLinks(html, type) {
    const regex = type === 'entry'
      ? /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
      : /\/JRADB\/accessS\.html\?CNAME=pw01sde[0-9A-Za-z/]+/gi;

    return [...new Set(
      [...html.matchAll(regex)].map(m => m[0])
    )];
  }

  const source = fetchPage(sourceUrl);

  if (!source.title.includes('出馬表')) {
    throw new Error('起点ページが出馬表ではありません');
  }

  const entries = extractLinks(source.html, 'entry')
    .map(link => ({
      link: link,
      info: parseCname(link, 'entry')
    }))
    .filter(e =>
      e.info &&
      e.info.venue === targetVenue &&
      e.info.date === targetDate
    )
    .sort((a, b) => a.info.race - b.info.race);

  const numbers = entries.map(e => e.info.race);

  Logger.log('出馬表候補数: ' + entries.length);
  Logger.log('レース番号: ' + numbers.join(','));

  const expected = Array.from(
    { length: 12 },
    (_, i) => i + 1
  );

  if (numbers.join(',') !== expected.join(',')) {
    throw new Error('レース番号の重複・欠番を検出');
  }

  const stats = {};
  let completed = 0;
  let totalRides = 0;
  let totalTop3 = 0;
  let totalCancelled = 0;
  const errors = [];

  for (const entry of entries) {
    const race = entry.info.race;

    try {
      const page = fetchPage(base + entry.link);

      if (!page.title.includes('出馬表')) {
        throw new Error('出馬表ではありません');
      }

      const resultLinks = extractLinks(
        page.html, 'result'
      );

      const matching = resultLinks.filter(link => {
        const info = parseCname(link, 'result');

        return info &&
          info.identity === entry.info.identity;
      });

      if (matching.length !== 1) {
        throw new Error(
          '結果URL一致数: ' + matching.length
        );
      }

      const result = fetchPage(base + matching[0]);

      if (!result.title.includes('レース結果')) {
        throw new Error('結果ページではありません');
      }

      const rows = result.html.match(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
      ) || [];

      const rides = [];
      let cancelled = 0;

      rows.forEach(row => {
        const cells = [...row.matchAll(
          /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
        )].map(m => clean(m[1]));

        if (cells.length < 7) return;

        const rank = cells[0];
        const number = cells[2];
        const horse = cells[3];
        const jockey = cells[6];

        if (!/^\d{1,2}$/.test(number)) return;

        if (/取消|除外/.test(rank)) {
          cancelled++;
          return;
        }

        const finished = /^\d+$/.test(rank);
        const stopped = /中止/.test(rank);

        if (!finished && !stopped) {
          throw new Error('未対応の着順: ' + rank);
        }

        if (!horse || !jockey) {
          throw new Error('騎手名または馬名が空欄');
        }

        rides.push({
          jockey: jockey,
          top3: finished && Number(rank) <= 3
        });
      });

      if (
        rides.length === 0 ||
        rides.filter(r => r.top3).length !== 3
      ) {
        throw new Error('着順データ整合性エラー');
      }

      // レース単位の検証完了後に集計
      rides.forEach(r => {
        if (!stats[r.jockey]) {
          stats[r.jockey] = {
            rides: 0,
            top3: 0
          };
        }

        stats[r.jockey].rides++;

        if (r.top3) {
          stats[r.jockey].top3++;
        }
      });

      completed++;
      totalRides += rides.length;
      totalTop3 += 3;
      totalCancelled += cancelled;

      Logger.log(
        race + 'R | OK | 騎乗=' + rides.length +
        ' | 3着以内=3 | 取消・除外=' + cancelled
      );

    } catch (error) {
      errors.push(race + 'R: ' + error.message);

      Logger.log(
        race + 'R | ERROR | ' + error.message
      );
    }
  }

  Logger.log('===== 集計結果 =====');
  Logger.log('正常取得レース: ' + completed + '/12');
  Logger.log('総騎乗数: ' + totalRides);
  Logger.log('3着以内合計: ' + totalTop3);
  Logger.log('取消・除外: ' + totalCancelled);
  Logger.log('エラー数: ' + errors.length);

  if (completed !== 12 || errors.length > 0) {
    Logger.log('判定: 不完全・ランキング確定不可');
    errors.forEach(e => Logger.log(e));
    return;
  }

  const ranking = Object.entries(stats)
    .map(([name, s]) => ({
      name: name,
      rides: s.rides,
      top3: s.top3,
      rate: s.top3 / s.rides
    }))
    .sort((a, b) =>
      b.rate - a.rate ||
      b.rides - a.rides ||
      a.name.localeCompare(b.name, 'ja')
    );

  Logger.log('===== 騎手別複勝率 TOP 20 =====');

  ranking.slice(0, 20).forEach((r, i) => {
    Logger.log(
      (i + 1) + '位 | ' +
      r.name +
      ' | ' + r.rides + '騎乗' +
      ' | 3着以内=' + r.top3 +
      ' | 複勝率=' +
      (r.rate * 100).toFixed(1) + '%'
    );
  });

  Logger.log('集計騎手数: ' + ranking.length);
  Logger.log('判定: 12レース集計完了');
  Logger.log('===== STEP 8.9.1 終了 =====');
}


function testThirdEyeV25Step892() {
  Logger.log('===== THIRD EYE v2.5 STEP 8.9.2 =====');

  const samples = [
    'pw01dde1003202603051120261121/30',
    'pw01dde1003202603050120261121/DE',
    'pw01dde1003202603051220261121/E5',
    'pw01sde1003202603051120261121/EC'
  ];

  function parseCname(cname) {
    const match = cname.match(
      /^pw01(?:dde|sde)1(\d{3})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/([0-9A-F]+)$/i
    );

    if (!match) return null;

    return {
      venue: match[1],
      year: match[2],
      meeting: match[3],
      day: match[4],
      race: Number(match[5]),
      date: match[6],
      checksum: match[7]
    };
  }

  samples.forEach((cname, i) => {
    const info = parseCname(cname);

    Logger.log('--- サンプル ' + (i + 1) + ' ---');
    Logger.log('CNAME: ' + cname);
    Logger.log('解析結果: ' + JSON.stringify(info));
  });

  Logger.log('===== STEP 8.9.2 終了 =====');
}


function testThirdEyeV25Step893() {
  Logger.log('===== THIRD EYE v2.5 STEP 8.9.3 =====');

  const base = 'https://www.jra.go.jp';
  const targetDate = '20261121';
  const targetVenue = '003';

  const sourceUrl = base +
    '/JRADB/accessD.html?CNAME=' +
    'pw01dde0103202603051120261121/51';

  function clean(s) {
    return s
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchPage(url, expectedTitle) {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');
    const m = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );
    const title = m ? clean(m[1]) : '';

    if (!title.includes(expectedTitle)) {
      throw new Error('ページ種別不一致: ' + title);
    }

    return html;
  }

  function parseLink(link) {
    const cname = (link.split('CNAME=')[1] || '');

    const m = cname.match(
      /^pw01(?:dde|sde)1(\d{3})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/([0-9A-F]+)$/i
    );

    if (!m) return null;

    return {
      venue: m[1],
      year: m[2],
      meeting: m[3],
      day: m[4],
      race: Number(m[5]),
      date: m[6],
      identity: m.slice(1, 7).join('-')
    };
  }

  function extractLinks(html, type) {
    const pattern = type === 'entry'
      ? /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
      : /\/JRADB\/accessS\.html\?CNAME=pw01sde[0-9A-Za-z/]+/gi;

    return [...new Set(
      [...html.matchAll(pattern)].map(m => m[0])
    )];
  }

  const sourceHtml = fetchPage(
    sourceUrl, '出馬表'
  );

  const entries = extractLinks(sourceHtml, 'entry')
    .map(link => ({
      link: link,
      info: parseLink(link)
    }))
    .filter(e =>
      e.info &&
      e.info.venue === targetVenue &&
      e.info.date === targetDate
    )
    .sort((a, b) => a.info.race - b.info.race);

  const numbers = entries.map(e => e.info.race);

  Logger.log('出馬表候補数: ' + entries.length);
  Logger.log('レース番号: ' + numbers.join(','));

  const expected = Array.from(
    { length: 12 },
    (_, i) => i + 1
  );

  if (numbers.join(',') !== expected.join(',')) {
    throw new Error('レース番号の重複・欠番');
  }

  const stats = {};
  const errors = [];

  let completed = 0;
  let totalRides = 0;
  let totalTop3 = 0;
  let totalCancelled = 0;

  for (const entry of entries) {
    const race = entry.info.race;

    try {
      const entryHtml = fetchPage(
        base + entry.link, '出馬表'
      );

      const matches = extractLinks(
        entryHtml, 'result'
      ).filter(link => {
        const info = parseLink(link);
        return info &&
          info.identity === entry.info.identity;
      });

      if (matches.length !== 1) {
        throw new Error(
          '結果URL一致数=' + matches.length
        );
      }

      const resultHtml = fetchPage(
        base + matches[0], 'レース結果'
      );

      const rows = resultHtml.match(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
      ) || [];

      const rides = [];
      let cancelled = 0;

      rows.forEach(row => {
        const cells = [...row.matchAll(
          /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
        )].map(m => clean(m[1]));

        if (cells.length < 7) return;

        const rank = cells[0];
        const number = cells[2];
        const horse = cells[3];
        const jockey = cells[6];

        // 結果表以外の行は除外
        if (!/^\d{1,2}$/.test(number)) return;

        if (/取消|除外/.test(rank)) {
          cancelled++;
          return;
        }

        const finished = /^\d+$/.test(rank);
        const stopped = /中止/.test(rank);

        if (!finished && !stopped) {
          throw new Error('未対応の着順: ' + rank);
        }

        if (!horse || !jockey) {
          throw new Error('馬名・騎手名の欠落');
        }

        rides.push({
          jockey: jockey,
          top3: finished && Number(rank) <= 3
        });
      });

      const top3Count = rides.filter(
        r => r.top3
      ).length;

      if (rides.length === 0 || top3Count !== 3) {
        throw new Error(
          '着順整合性エラー: 騎乗=' +
          rides.length + ', 3着以内=' + top3Count
        );
      }

      // 1レースの検証が完了してから集計
      rides.forEach(r => {
        if (!stats[r.jockey]) {
          stats[r.jockey] = {
            rides: 0,
            top3: 0
          };
        }

        stats[r.jockey].rides++;

        if (r.top3) {
          stats[r.jockey].top3++;
        }
      });

      completed++;
      totalRides += rides.length;
      totalTop3 += top3Count;
      totalCancelled += cancelled;

      Logger.log(
        race + 'R | OK' +
        ' | 騎乗=' + rides.length +
        ' | 3着以内=' + top3Count +
        ' | 取消・除外=' + cancelled
      );

    } catch (error) {
      errors.push(race + 'R: ' + error.message);
      Logger.log(
        race + 'R | ERROR | ' + error.message
      );
    }
  }

  Logger.log('===== 集計サマリー =====');
  Logger.log('正常取得: ' + completed + '/12');
  Logger.log('総騎乗数: ' + totalRides);
  Logger.log('3着以内合計: ' + totalTop3);
  Logger.log('取消・除外: ' + totalCancelled);
  Logger.log('エラー数: ' + errors.length);

  if (completed !== 12 || errors.length > 0) {
    Logger.log('判定: 不完全・ランキング確定不可');
    errors.forEach(e => Logger.log(e));
    return;
  }

  const ranking = Object.entries(stats)
    .map(([name, s]) => ({
      name: name,
      rides: s.rides,
      top3: s.top3,
      rate: s.top3 / s.rides
    }))
    .sort((a, b) =>
      b.rate - a.rate ||
      b.rides - a.rides ||
      a.name.localeCompare(b.name, 'ja')
    );

  Logger.log('===== 騎手別複勝率 TOP 20 =====');

  ranking.slice(0, 20).forEach((r, i) => {
    Logger.log(
      (i + 1) + '位 | ' +
      r.name +
      ' | ' + r.rides + '騎乗' +
      ' | 3着以内=' + r.top3 +
      ' | 複勝率=' +
      (r.rate * 100).toFixed(1) + '%'
    );
  });

  Logger.log('集計騎手数: ' + ranking.length);
  Logger.log('判定: 12レース集計完了');
  Logger.log('===== STEP 8.9.3 終了 =====');
}


function testThirdEyeV25Step91() {
  Logger.log('===== THIRD EYE v2.5 STEP 9.1 =====');

  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  const targetDate = '20261121';

  // JRA DB内の3桁競馬場コード
  const targetVenues = {
    '003': '東京',
    '005': '中山',
    '008': '京都',
    '009': '阪神'
  };

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error(
      'HTTPエラー: ' + response.getResponseCode()
    );
  }

  const html = response.getContentText('Shift_JIS');

  const links = [...new Set(
    [...html.matchAll(
      /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
    )].map(m => m[0])
  )];

  const grouped = {};

  Object.keys(targetVenues).forEach(code => {
    grouped[code] = new Set();
  });

  for (const link of links) {
    const cname = link.split('CNAME=')[1] || '';

    const m = cname.match(
      /^pw01dde1(\d{3})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i
    );

    if (!m) continue;

    const venue = m[1];
    const race = Number(m[5]);
    const date = m[6];

    if (
      date !== targetDate ||
      !Object.prototype.hasOwnProperty.call(
        grouped, venue
      )
    ) {
      continue;
    }

    grouped[venue].add(race);
  }

  Logger.log('対象日: ' + targetDate);

  Object.keys(targetVenues).forEach(code => {
    const races = [...grouped[code]]
      .sort((a, b) => a - b);

    Logger.log(
      targetVenues[code] +
      ' (' + code + ')' +
      ' | 発見レース数=' + races.length +
      ' | R=' + (races.join(',') || 'なし')
    );
  });

  Logger.log(
    '注意: リンク未発見は非開催の証明ではありません'
  );

  Logger.log('===== STEP 9.1 終了 =====');
}


function testThirdEyeV25Step92() {
  Logger.log('===== THIRD EYE v2.5 STEP 9.2 =====');

  const base = 'https://www.jra.go.jp';
  const targetDate = '20261121';
  const targetVenue = '008';

  const sourceUrl = base +
    '/JRADB/accessD.html?CNAME=' +
    'pw01dde0103202603051120261121/51';

  function fetchPage(url) {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + res.getResponseCode() + ': ' + url
      );
    }

    const html = res.getContentText('Shift_JIS');

    const m = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = m ? m[1].trim() : '';

    if (!title.includes('出馬表')) {
      throw new Error('出馬表ではありません: ' + title);
    }

    return html;
  }

  function extractEntries(html) {
    const links = [...new Set(
      [...html.matchAll(
        /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
      )].map(m => m[0])
    )];

    return links.map(link => {
      const cname = link.split('CNAME=')[1] || '';

      const m = cname.match(
        /^pw01dde1(\d{3})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i
      );

      if (!m) return null;

      return {
        link: link,
        venue: m[1],
        race: Number(m[5]),
        date: m[6]
      };
    }).filter(x => x !== null);
  }

  // STEP 1: 東京ページから京都11Rを発見
  const sourceHtml = fetchPage(sourceUrl);

  const kyotoLinks = extractEntries(sourceHtml)
    .filter(x =>
      x.venue === targetVenue &&
      x.date === targetDate
    );

  Logger.log(
    '東京ページ内の京都リンク: ' +
    kyotoLinks.length
  );

  kyotoLinks.forEach(x => {
    Logger.log(
      '発見: 京都' + x.race + 'R | ' + x.link
    );
  });

  const seed = kyotoLinks.find(x => x.race === 11);

  if (!seed) {
    throw new Error('京都11Rの起点URLが見つかりません');
  }

  // STEP 2: 京都11Rページから同場全Rを探索
  const kyotoHtml = fetchPage(base + seed.link);

  const allKyoto = extractEntries(kyotoHtml)
    .filter(x =>
      x.venue === targetVenue &&
      x.date === targetDate
    )
    .sort((a, b) => a.race - b.race);

  const numbers = [...new Set(
    allKyoto.map(x => x.race)
  )];

  Logger.log('===== 京都レース一覧 =====');
  Logger.log('発見URL数: ' + allKyoto.length);
  Logger.log('発見R数: ' + numbers.length);
  Logger.log('レース番号: ' + numbers.join(','));

  allKyoto.forEach(x => {
    Logger.log(
      x.race + 'R | ' + x.link
    );
  });

  const expected = Array.from(
    { length: 12 },
    (_, i) => i + 1
  );

  if (numbers.join(',') === expected.join(',')) {
    Logger.log('判定: 京都1〜12Rリンク発見成功');
  } else {
    Logger.log('判定: 一部未発見・追加調査が必要');
  }

  Logger.log('===== STEP 9.2 終了 =====');
}


function testThirdEyeV25Step93() {
  Logger.log('===== THIRD EYE v2.5 STEP 9.3 =====');

  const base = 'https://www.jra.go.jp';
  const targetDate = '20261121';
  const targetVenue = '008';

  // STEP 9.2で実在を確認した京都11R
  const seedUrl = base +
    '/JRADB/accessD.html?CNAME=' +
    'pw01dde1008202605051120261121/04';

  function clean(value) {
    return value
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeJockey(name) {
    return clean(name)
      .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
      .replace(/\s+/g, '');
  }

  function fetchPage(url, expectedTitle) {
    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + response.getResponseCode()
      );
    }

    const html = response.getContentText('Shift_JIS');

    const match = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = match ? clean(match[1]) : '';

    if (!title.includes(expectedTitle)) {
      throw new Error(
        'ページ種別不一致: ' + title
      );
    }

    return html;
  }

  function parseLink(link) {
    const cname = link.split('CNAME=')[1] || '';

    const match = cname.match(
      /^pw01(?:dde|sde)1(\d{3})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/([0-9A-F]+)$/i
    );

    if (!match) return null;

    return {
      venue: match[1],
      year: match[2],
      meeting: match[3],
      day: match[4],
      race: Number(match[5]),
      date: match[6],
      identity: match.slice(1, 7).join('-')
    };
  }

  function extractLinks(html, type) {
    const regex = type === 'entry'
      ? /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
      : /\/JRADB\/accessS\.html\?CNAME=pw01sde[0-9A-Za-z/]+/gi;

    return [...new Set(
      [...html.matchAll(regex)].map(m => m[0])
    )];
  }

  // 京都11Rから京都全12Rを発見
  const seedHtml = fetchPage(seedUrl, '出馬表');

  const entries = extractLinks(seedHtml, 'entry')
    .map(link => ({
      link: link,
      info: parseLink(link)
    }))
    .filter(item =>
      item.info &&
      item.info.venue === targetVenue &&
      item.info.date === targetDate
    )
    .sort((a, b) => a.info.race - b.info.race);

  const raceNumbers = entries.map(
    item => item.info.race
  );

  Logger.log('出馬表候補数: ' + entries.length);
  Logger.log('レース番号: ' + raceNumbers.join(','));

  const expected = Array.from(
    { length: 12 },
    (_, i) => i + 1
  );

  if (raceNumbers.join(',') !== expected.join(',')) {
    throw new Error('京都のレース番号に欠番・重複');
  }

  const stats = {};
  const errors = [];

  let completed = 0;
  let totalRides = 0;
  let totalTop3 = 0;
  let totalCancelled = 0;

  for (const entry of entries) {
    const race = entry.info.race;

    try {
      const entryHtml = fetchPage(
        base + entry.link,
        '出馬表'
      );

      const resultLinks = extractLinks(
        entryHtml, 'result'
      ).filter(link => {
        const info = parseLink(link);

        return info &&
          info.identity === entry.info.identity;
      });

      if (resultLinks.length !== 1) {
        throw new Error(
          '結果URL一致数=' + resultLinks.length
        );
      }

      const resultHtml = fetchPage(
        base + resultLinks[0],
        'レース結果'
      );

      const rows = resultHtml.match(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
      ) || [];

      const rides = [];
      let cancelled = 0;
      const horseNumbers = new Set();

      rows.forEach(row => {
        const cells = [...row.matchAll(
          /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
        )].map(m => clean(m[1]));

        if (cells.length < 7) return;

        const rank = cells[0];
        const number = cells[2];
        const horse = cells[3];
        const jockey = normalizeJockey(cells[6]);

        if (!/^\d{1,2}$/.test(number)) return;

        // 結果表の着順行だけを対象にする
        if (!/^\d+$|取消|除外|中止/.test(rank)) {
          return;
        }

        if (horseNumbers.has(number)) {
          throw new Error(
            '馬番重複: ' + number
          );
        }

        horseNumbers.add(number);

        if (/取消|除外/.test(rank)) {
          cancelled++;
          return;
        }

        const finished = /^\d+$/.test(rank);
        const stopped = /中止/.test(rank);

        if (!finished && !stopped) {
          throw new Error('未対応の着順: ' + rank);
        }

        if (!horse || !jockey) {
          throw new Error('馬名・騎手名の欠落');
        }

        rides.push({
          jockey: jockey,
          top3: finished && Number(rank) <= 3
        });
      });

      const top3Count = rides.filter(
        r => r.top3
      ).length;

      if (rides.length === 0 || top3Count !== 3) {
        throw new Error(
          '着順整合性エラー: 騎乗=' +
          rides.length +
          ', 3着以内=' + top3Count
        );
      }

      // レースの検証が通った場合のみ集計
      rides.forEach(r => {
        if (!stats[r.jockey]) {
          stats[r.jockey] = {
            rides: 0,
            top3: 0
          };
        }

        stats[r.jockey].rides++;

        if (r.top3) {
          stats[r.jockey].top3++;
        }
      });

      completed++;
      totalRides += rides.length;
      totalTop3 += top3Count;
      totalCancelled += cancelled;

      Logger.log(
        '京都' + race + 'R | OK' +
        ' | 騎乗=' + rides.length +
        ' | 3着以内=' + top3Count +
        ' | 取消・除外=' + cancelled
      );

    } catch (error) {
      errors.push(
        '京都' + race + 'R: ' + error.message
      );

      Logger.log(
        '京都' + race + 'R | ERROR | ' +
        error.message
      );
    }
  }

  Logger.log('===== 京都 集計サマリー =====');
  Logger.log('正常取得: ' + completed + '/12');
  Logger.log('総騎乗数: ' + totalRides);
  Logger.log('3着以内合計: ' + totalTop3);
  Logger.log('取消・除外: ' + totalCancelled);
  Logger.log('エラー数: ' + errors.length);

  if (completed !== 12 || errors.length > 0) {
    Logger.log('判定: 不完全・ランキング確定不可');

    errors.forEach(error => {
      Logger.log(error);
    });

    return;
  }

  const ranking = Object.entries(stats)
    .map(([name, data]) => ({
      name: name,
      rides: data.rides,
      top3: data.top3,
      rate: data.top3 / data.rides
    }))
    .sort((a, b) =>
      b.rate - a.rate ||
      b.rides - a.rides ||
      a.name.localeCompare(b.name, 'ja')
    );

  Logger.log('===== 京都 騎手複勝率 TOP 20 =====');

  ranking.slice(0, 20).forEach((r, i) => {
    Logger.log(
      (i + 1) + '位 | ' +
      r.name +
      ' | ' + r.rides + '騎乗' +
      ' | 3着以内=' + r.top3 +
      ' | 複勝率=' +
      (r.rate * 100).toFixed(1) + '%'
    );
  });

  Logger.log('集計騎手数: ' + ranking.length);
  Logger.log('判定: 京都12レース集計完了');
  Logger.log('===== STEP 9.3 終了 =====');
}


function testThirdEyeV25Step94() {
  Logger.log('===== THIRD EYE v2.5 STEP 9.4 =====');

  const base = 'https://www.jra.go.jp';
  const targetDate = '20261121';

  const venues = [
    {
      name: '東京',
      code: '003',
      seed: 'pw01dde0103202603051120261121/51',
      expectedRides: 182
    },
    {
      name: '京都',
      code: '008',
      seed: 'pw01dde1008202605051120261121/04',
      expectedRides: 161
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeJockey(s) {
    return clean(s)
      .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
      .replace(/\s+/g, '');
  }

  function fetchPage(url, expectedTitle) {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');

    const m = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = m ? clean(m[1]) : '';

    if (!title.includes(expectedTitle)) {
      throw new Error('ページ種別不一致: ' + title);
    }

    return html;
  }

  function parseLink(link) {
    const cname = link.split('CNAME=')[1] || '';

    const m = cname.match(
      /^pw01(?:dde|sde)1(\d{3})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i
    );

    if (!m) return null;

    return {
      venue: m[1],
      race: Number(m[5]),
      date: m[6],
      identity: m.slice(1, 7).join('-')
    };
  }

  function links(html, type) {
    const pattern = type === 'entry'
      ? /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
      : /\/JRADB\/accessS\.html\?CNAME=pw01sde[0-9A-Za-z/]+/gi;

    return [...new Set(
      [...html.matchAll(pattern)].map(m => m[0])
    )];
  }

  const allStats = {};
  let totalRaces = 0;
  let totalRides = 0;
  let totalTop3 = 0;
  const errors = [];

  for (const venue of venues) {
    Logger.log('===== ' + venue.name + ' =====');

    const seedHtml = fetchPage(
      base + '/JRADB/accessD.html?CNAME=' + venue.seed,
      '出馬表'
    );

    const entries = links(seedHtml, 'entry')
      .map(link => ({
        link: link,
        info: parseLink(link)
      }))
      .filter(x =>
        x.info &&
        x.info.venue === venue.code &&
        x.info.date === targetDate
      )
      .sort((a, b) => a.info.race - b.info.race);

    const numbers = entries.map(x => x.info.race);

    if (
      numbers.join(',') !==
      Array.from({ length: 12 }, (_, i) => i + 1).join(',')
    ) {
      throw new Error(
        venue.name + 'のレース番号に欠番・重複'
      );
    }

    let venueRaces = 0;
    let venueRides = 0;
    let venueTop3 = 0;

    for (const entry of entries) {
      try {
        const entryHtml = fetchPage(
          base + entry.link, '出馬表'
        );

        const results = links(entryHtml, 'result')
          .filter(link => {
            const info = parseLink(link);
            return info &&
              info.identity === entry.info.identity;
          });

        if (results.length !== 1) {
          throw new Error(
            '結果URL一致数=' + results.length
          );
        }

        const html = fetchPage(
          base + results[0], 'レース結果'
        );

        const rows = html.match(
          /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
        ) || [];

        const rides = [];
        const horseNumbers = new Set();

        rows.forEach(row => {
          const cells = [...row.matchAll(
            /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
          )].map(m => clean(m[1]));

          if (cells.length < 7) return;

          const rank = cells[0];
          const number = cells[2];
          const horse = cells[3];

          if (!/^\d{1,2}$/.test(number)) return;

          if (!/^\d+$|取消|除外|中止/.test(rank)) {
            return;
          }

          if (horseNumbers.has(number)) {
            throw new Error('馬番重複: ' + number);
          }
          horseNumbers.add(number);

          if (/取消|除外/.test(rank)) return;

          const finished = /^\d+$/.test(rank);
          const stopped = /中止/.test(rank);

          if (!finished && !stopped) {
            throw new Error('未対応着順: ' + rank);
          }

          const jockey = normalizeJockey(cells[6]);

          if (!horse || !jockey) {
            throw new Error('馬名・騎手名欠落');
          }

          rides.push({
            jockey: jockey,
            top3: finished && Number(rank) <= 3
          });
        });

        const top3 = rides.filter(x => x.top3).length;

        if (!rides.length || top3 !== 3) {
          throw new Error(
            '着順整合性エラー: 騎乗=' +
            rides.length + ', 3着以内=' + top3
          );
        }

        // レースの検証完了後に統合集計
        rides.forEach(r => {
          if (!allStats[r.jockey]) {
            allStats[r.jockey] = {
              rides: 0,
              top3: 0
            };
          }

          allStats[r.jockey].rides++;
          if (r.top3) allStats[r.jockey].top3++;
        });

        venueRaces++;
        venueRides += rides.length;
        venueTop3 += top3;

        Logger.log(
          venue.name + entry.info.race + 'R | OK' +
          ' | 騎乗=' + rides.length
        );

      } catch (e) {
        const message =
          venue.name + entry.info.race + 'R: ' + e.message;

        errors.push(message);
        Logger.log('ERROR | ' + message);
      }
    }

    Logger.log(
      venue.name + ' | ' +
      venueRaces + '/12レース' +
      ' | 騎乗=' + venueRides +
      ' | 3着以内=' + venueTop3
    );

    if (venueRides !== venue.expectedRides) {
      errors.push(
        venue.name + 'の騎乗数が前回集計と不一致: ' +
        venueRides + ' vs ' + venue.expectedRides
      );
    }

    totalRaces += venueRaces;
    totalRides += venueRides;
    totalTop3 += venueTop3;
  }

  Logger.log('===== 統合検証 =====');
  Logger.log('取得レース: ' + totalRaces + '/24');
  Logger.log('総騎乗数: ' + totalRides);
  Logger.log('3着以内合計: ' + totalTop3);
  Logger.log('エラー数: ' + errors.length);

  if (
    totalRaces !== 24 ||
    totalRides !== 343 ||
    totalTop3 !== 72 ||
    errors.length > 0
  ) {
    Logger.log('判定: 統合ランキング確定不可');
    errors.forEach(e => Logger.log(e));
    return;
  }

  const ranking = Object.entries(allStats)
    .map(([name, s]) => ({
      name: name,
      rides: s.rides,
      top3: s.top3,
      rate: s.top3 / s.rides
    }))
    .sort((a, b) =>
      b.rate - a.rate ||
      b.rides - a.rides ||
      a.name.localeCompare(b.name, 'ja')
    );

  Logger.log('===== 東京＋京都 統合TOP30 =====');

  ranking.slice(0, 30).forEach((r, i) => {
    Logger.log(
      (i + 1) + '位 | ' +
      r.name +
      ' | ' + r.rides + '騎乗' +
      ' | 3着以内=' + r.top3 +
      ' | 複勝率=' +
      (r.rate * 100).toFixed(1) + '%'
    );
  });

  Logger.log('統合騎手数: ' + ranking.length);
  Logger.log('判定: 統合ランキング算出成功');
  Logger.log('===== STEP 9.4 終了 =====');
}


function testThirdEyeV25Step95() {
  Logger.log('===== THIRD EYE v2.5 STEP 9.5 =====');

  // STEP 9.4の実行ログで確認した成績
  const sampleStats = [
    { name: '五十嵐雄祐', rides: 2, top3: 2 },
    { name: '古川奈穂', rides: 1, top3: 1 },
    { name: '戸崎圭太', rides: 5, top3: 4 },
    { name: 'C.デムーロ', rides: 9, top3: 6 },
    { name: 'T.マーカンド', rides: 6, top3: 4 },
    { name: '横山武史', rides: 5, top3: 3 },
    { name: '岩田望来', rides: 8, top3: 4 },
    { name: 'C.ルメール', rides: 7, top3: 3 },
    { name: '松山弘平', rides: 7, top3: 3 },
    { name: '川田将雅', rides: 3, top3: 1 }
  ];

  function normalizeJockey(name) {
    return String(name)
      .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
      .replace(/\s+/g, '');
  }

  // 検証用の仮想出走騎手
  // 実際のレース出馬表ではない
  const targetJockeys = [
    '戸崎 圭太',
    'C.デムーロ',
    'T.マーカンド',
    '横山 武史',
    '岩田 望来',
    'C.ルメール',
    '松山 弘平',
    '川田 将雅'
  ];

  const stats = {};

  sampleStats.forEach(s => {
    stats[normalizeJockey(s.name)] = s;
  });

  const ranking = targetJockeys.map(name => {
    const key = normalizeJockey(name);
    const s = stats[key];

    return {
      name: key,
      rides: s ? s.rides : 0,
      top3: s ? s.top3 : 0,
      rate: s && s.rides > 0
        ? s.top3 / s.rides
        : 0
    };
  }).sort((a, b) =>
    b.rate - a.rate ||
    b.rides - a.rides ||
    a.name.localeCompare(b.name, 'ja')
  );

  Logger.log('===== 対象騎手ランキング =====');

  ranking.forEach((r, i) => {
    const boost = i === 0 ? 3 :
                  i === 1 ? 2 :
                  i === 2 ? 1 : 0;

    Logger.log(
      (i + 1) + '位 | ' +
      r.name +
      ' | ' + r.rides + '騎乗' +
      ' | 3着以内=' + r.top3 +
      ' | 複勝率=' +
      (r.rate * 100).toFixed(1) + '%' +
      ' | BOOST +' + boost
    );
  });

  const boosted = ranking
    .slice(0, 3)
    .map(r => r.name);

  const expected = [
    '戸崎圭太',
    'C.デムーロ',
    'T.マーカンド'
  ];

  if (boosted.join(',') !== expected.join(',')) {
    throw new Error(
      'BOOST順位不一致: ' + boosted.join(',')
    );
  }

  Logger.log('判定: 騎手ブースト順位付け成功');
  Logger.log('===== STEP 9.5 終了 =====');
}


function testThirdEyeV25Step96() {
  Logger.log('===== THIRD EYE v2.5 STEP 9.6 =====');

  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error(
      'HTTPエラー: ' + response.getResponseCode()
    );
  }

  const html = response.getContentText('Shift_JIS');

  function clean(value) {
    return String(value)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const titleMatch = html.match(
    /<title[^>]*>([\s\S]*?)<\/title>/i
  );

  const title = titleMatch
    ? clean(titleMatch[1])
    : '';

  Logger.log('ページタイトル: ' + title);

  if (!title.includes('出馬表')) {
    throw new Error('出馬表ページではありません');
  }

  const rows = html.match(
    /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
  ) || [];

  Logger.log('HTML全体のtr数: ' + rows.length);

  let displayed = 0;

  for (const row of rows) {
    const cells = [...row.matchAll(
      /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
    )].map(m => clean(m[1]));

    // 出馬表らしい行を広めに抽出する
    if (cells.length < 7 || cells.length > 25) {
      continue;
    }

    // 空白行や装飾行を除外
    const meaningful = cells.filter(
      value => value.length > 0
    );

    if (meaningful.length < 6) {
      continue;
    }

    displayed++;

    Logger.log(
      '===== 候補行 ' + displayed + ' ====='
    );

    cells.forEach((value, index) => {
      Logger.log(
        '列[' + index + '] = ' +
        value.substring(0, 100)
      );
    });

    if (displayed >= 5) {
      break;
    }
  }

  Logger.log('表示した候補行数: ' + displayed);

  if (displayed === 0) {
    Logger.log(
      '判定: 表構造の追加調査が必要'
    );
  } else {
    Logger.log(
      '判定: 出馬表の列構造を取得'
    );
  }

  Logger.log('===== STEP 9.6 終了 =====');
}


function testThirdEyeV25Step97() {
  Logger.log('===== THIRD EYE v2.5 STEP 9.7 =====');

  const base = 'https://www.jra.go.jp';
  const entryCname =
    'pw01dde0103202603051120261121/51';
  const resultCname =
    'pw01sde1003202603051120261121/EC';

  function clean(value) {
    return String(value)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeJockey(value) {
    return clean(value)
      .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
      .replace(/\s+/g, '');
  }

  function fetchPage(type, cname, titleExpected) {
    const url = base + '/JRADB/' + type +
      '.html?CNAME=' + cname;

    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        'HTTPエラー: ' + response.getResponseCode()
      );
    }

    const html = response.getContentText('Shift_JIS');
    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    if (!title.includes(titleExpected)) {
      throw new Error('ページ種別不一致: ' + title);
    }

    return html;
  }

  function getRows(html) {
    return html.match(
      /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
    ) || [];
  }

  function getCells(row) {
    return [...row.matchAll(
      /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
    )].map(match => clean(match[1]));
  }

  const entryHtml = fetchPage(
    'accessD', entryCname, '出馬表'
  );

  const resultHtml = fetchPage(
    'accessS', resultCname, 'レース結果'
  );

  const entries = new Map();

  for (const row of getRows(entryHtml)) {
    const cells = getCells(row);

    if (cells.length < 4) continue;

    const number = cells[1];

    if (!/^\d{1,2}$/.test(number)) continue;

    const detail = cells[3];

    // 性齢・負担重量・騎手名
    const match = detail.match(
      /(?:\d+(?:\.\d+)?)\s*kg\s*(.+)$/i
    );

    if (!match) {
      throw new Error(
        '騎手名を抽出できません: 馬番' +
        number + ' | ' + detail
      );
    }

    const jockey = normalizeJockey(match[1]);

    if (!jockey) {
      throw new Error('騎手名が空欄: 馬番' + number);
    }

    if (entries.has(number)) {
      throw new Error('出馬表の馬番重複: ' + number);
    }

    entries.set(number, {
      number: number,
      jockey: jockey
    });
  }

  Logger.log('出馬表の登録馬数: ' + entries.size);

  const results = new Map();

  for (const row of getRows(resultHtml)) {
    const cells = getCells(row);

    if (cells.length < 7) continue;

    const rank = cells[0];
    const number = cells[2];

    if (!/^\d{1,2}$/.test(number)) continue;

    if (!/^\d+$|取消|除外|中止/.test(rank)) {
      continue;
    }

    if (results.has(number)) {
      throw new Error('結果表の馬番重複: ' + number);
    }

    results.set(number, {
      number: number,
      rank: rank,
      jockey: normalizeJockey(cells[6]),
      cancelled: /取消|除外/.test(rank)
    });
  }

  Logger.log('結果表の登録馬数: ' + results.size);

  let starters = 0;
  let cancelled = 0;
  let matched = 0;
  const errors = [];

  [...entries.values()]
    .sort((a, b) => Number(a.number) - Number(b.number))
    .forEach(entry => {
      const result = results.get(entry.number);

      if (!result) {
        errors.push(
          '馬番' + entry.number + ': 結果表に存在しない'
        );
        return;
      }

      if (result.cancelled) {
        cancelled++;

        Logger.log(
          '馬番' + entry.number +
          ' | 取消・除外' +
          ' | 騎手=' + entry.jockey
        );

        return;
      }

      starters++;

      if (entry.jockey !== result.jockey) {
        errors.push(
          '馬番' + entry.number +
          ': 出馬表=' + entry.jockey +
          ', 結果表=' + result.jockey
        );

        Logger.log(
          '馬番' + entry.number +
          ' | 騎手不一致'
        );

        return;
      }

      matched++;

      Logger.log(
        '馬番' + entry.number +
        ' | 騎手=' + entry.jockey +
        ' | 着順=' + result.rank +
        ' | 一致'
      );
    });

  for (const number of results.keys()) {
    if (!entries.has(number)) {
      errors.push(
        '結果表だけに存在する馬番: ' + number
      );
    }
  }

  Logger.log('===== 照合結果 =====');
  Logger.log('出馬表登録馬数: ' + entries.size);
  Logger.log('実出走馬数: ' + starters);
  Logger.log('取消・除外: ' + cancelled);
  Logger.log('騎手名一致: ' + matched);
  Logger.log('不一致・欠落: ' + errors.length);

  if (
    entries.size === results.size &&
    matched === starters &&
    errors.length === 0
  ) {
    Logger.log('判定: 出馬表・結果表の照合成功');
  } else {
    Logger.log('判定: 照合未完了');
    errors.forEach(error => Logger.log(error));
  }

  Logger.log('===== STEP 9.7 終了 =====');
}


function testThirdEyeV25Step98() {
  Logger.log('===== THIRD EYE v2.5 STEP 9.8 =====');

  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?' +
    'CNAME=pw01dde0103202603051120261121/51';

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error(
      'HTTPエラー: ' + response.getResponseCode()
    );
  }

  const html = response.getContentText('Shift_JIS');

  function clean(value) {
    return String(value)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const rows = html.match(
    /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
  ) || [];

  Logger.log('HTML全体の行数: ' + rows.length);

  let found = false;

  rows.forEach((row, rowIndex) => {
    const cells = [...row.matchAll(
      /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
    )].map(m => clean(m[1]));

    // 馬番5または取消関連の行を調査
    const isNumber5 =
      cells.some(value => value === '5');

    const isCancelled =
      /出走取消|取消|競走除外/.test(clean(row));

    if (!isNumber5 && !isCancelled) return;

    found = true;

    Logger.log(
      '===== 該当行 index=' + rowIndex + ' ====='
    );

    cells.forEach((value, index) => {
      Logger.log(
        '列[' + index + '] = ' +
        value.substring(0, 300)
      );
    });

    Logger.log(
      'HTML抜粋: ' + row.substring(0, 1500)
    );
  });

  if (!found) {
    Logger.log(
      '該当行なし。別のHTML構造を調査する必要あり'
    );
  }

  Logger.log('===== STEP 9.8 終了 =====');
}


function testThirdEyeV25Step99() {
  Logger.log('===== THIRD EYE v2.5 STEP 9.9 =====');

  const base = 'https://www.jra.go.jp/JRADB/';
  const entryUrl = base +
    'accessD.html?CNAME=pw01dde0103202603051120261121/51';
  const resultUrl = base +
    'accessS.html?CNAME=pw01sde1003202603051120261121/EC';

  function clean(value) {
    return String(value)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalize(value) {
    return clean(value)
      .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
      .replace(/\s+/g, '');
  }

  function fetchPage(url, expectedTitle) {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');
    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    if (!title.includes(expectedTitle)) {
      throw new Error('ページ種別不一致: ' + title);
    }

    return html;
  }

  function getRows(html) {
    return html.match(
      /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
    ) || [];
  }

  function getCells(row) {
    return [...row.matchAll(
      /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
    )].map(m => clean(m[1]));
  }

  const entryHtml = fetchPage(entryUrl, '出馬表');
  const resultHtml = fetchPage(resultUrl, 'レース結果');

  const entries = [];
  const entryNumbers = new Set();

  for (const row of getRows(entryHtml)) {
    const cells = getCells(row);

    if (cells.length < 4) continue;

    const numberText = cells[1];

    const isNormal = /^\d{1,2}$/.test(numberText);
    const isCancelled = /取消|除外/.test(numberText);

    if (!isNormal && !isCancelled) continue;

    // 馬名欄の<div class="name">から馬名を取得
    const horseMatch = row.match(
      /<div\s+class=["']name["'][^>]*>([\s\S]*?)<\/div>/i
    );

    if (!horseMatch) {
      throw new Error(
        '馬名HTMLが見つかりません: ' + numberText
      );
    }

    const horse = normalize(horseMatch[1]);

    const jockeyMatch = cells[3].match(
      /\d+(?:\.\d+)?\s*kg\s*(.+)$/i
    );

    if (!jockeyMatch) {
      throw new Error(
        '騎手名を抽出できません: ' + horse
      );
    }

    const jockey = normalize(jockeyMatch[1]);

    if (!horse || !jockey) {
      throw new Error('馬名・騎手名が空欄');
    }

    if (isNormal) {
      if (entryNumbers.has(numberText)) {
        throw new Error('馬番重複: ' + numberText);
      }
      entryNumbers.add(numberText);
    }

    entries.push({
      number: isNormal ? numberText : null,
      horse: horse,
      jockey: jockey,
      cancelled: isCancelled
    });
  }

  const results = [];

  for (const row of getRows(resultHtml)) {
    const cells = getCells(row);

    if (cells.length < 7) continue;

    const rank = cells[0];
    const number = cells[2];

    if (!/^\d{1,2}$/.test(number)) continue;

    if (!/^\d+$|取消|除外|中止/.test(rank)) {
      continue;
    }

    results.push({
      number: number,
      horse: normalize(cells[3]),
      jockey: normalize(cells[6]),
      cancelled: /取消|除外/.test(rank),
      rank: rank
    });
  }

  const usedResults = new Set();
  const errors = [];

  let starters = 0;
  let cancelled = 0;
  let matched = 0;

  for (const entry of entries) {
    let resultIndex = -1;

    if (entry.cancelled) {
      // 取消馬は馬番が消えるため馬名で照合
      resultIndex = results.findIndex(r =>
        r.cancelled && r.horse === entry.horse
      );
    } else {
      resultIndex = results.findIndex(r =>
        r.number === entry.number
      );
    }

    if (resultIndex < 0) {
      errors.push(
        '結果表に対応なし: ' + entry.horse
      );
      continue;
    }

    if (usedResults.has(resultIndex)) {
      errors.push(
        '結果表の重複照合: ' + entry.horse
      );
      continue;
    }

    usedResults.add(resultIndex);

    const result = results[resultIndex];

    if (entry.horse !== result.horse) {
      errors.push(
        '馬名不一致: ' + entry.horse +
        ' / ' + result.horse
      );
      continue;
    }

    if (entry.cancelled !== result.cancelled) {
      errors.push(
        '取消状態不一致: ' + entry.horse
      );
      continue;
    }

    if (entry.cancelled) {
      cancelled++;

      Logger.log(
        '取消・除外 | ' + entry.horse +
        ' | 結果表馬番=' + result.number +
        ' | 騎乗数に含めない'
      );

      continue;
    }

    starters++;

    if (entry.jockey !== result.jockey) {
      errors.push(
        '騎手不一致: ' + entry.horse +
        ' | 出馬表=' + entry.jockey +
        ' | 結果表=' + result.jockey
      );
      continue;
    }

    matched++;

    Logger.log(
      '馬番' + entry.number +
      ' | ' + entry.horse +
      ' | 騎手=' + entry.jockey +
      ' | 一致'
    );
  }

  if (usedResults.size !== results.length) {
    errors.push(
      '未照合の結果表行数=' +
      (results.length - usedResults.size)
    );
  }

  Logger.log('===== 完全照合サマリー =====');
  Logger.log('出馬表登録馬数: ' + entries.length);
  Logger.log('結果表登録馬数: ' + results.length);
  Logger.log('実出走馬数: ' + starters);
  Logger.log('取消・除外: ' + cancelled);
  Logger.log('騎手一致: ' + matched);
  Logger.log('不一致・欠落: ' + errors.length);

  const success =
    entries.length === 16 &&
    results.length === 16 &&
    starters === 15 &&
    cancelled === 1 &&
    matched === 15 &&
    errors.length === 0;

  if (success) {
    Logger.log('判定: 取消馬を含む完全照合成功');
  } else {
    Logger.log('判定: 完全照合未達成');
    errors.forEach(e => Logger.log(e));
  }

  Logger.log('===== STEP 9.9 終了 =====');
}


function testThirdEyeV25Step100() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.0 =====');

  const base = 'https://www.jra.go.jp';
  const seed = '/JRADB/accessD.html?CNAME=' +
    'pw01dde0103202603051120261121/51';

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function norm(s) {
    return clean(s)
      .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
      .replace(/\s+/g, '');
  }

  function fetchHtml(path, expectedTitle) {
    const res = UrlFetchApp.fetch(base + path, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');
    const m = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    if (!m || !clean(m[1]).includes(expectedTitle)) {
      throw new Error('ページ種別不一致: ' + path);
    }

    return html;
  }

  function rows(html) {
    return html.match(
      /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
    ) || [];
  }

  function cells(row) {
    return [...row.matchAll(
      /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
    )].map(m => clean(m[1]));
  }

  function getLinks(html, type) {
    const pattern = type === 'D'
      ? /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
      : /\/JRADB\/accessS\.html\?CNAME=pw01sde[0-9A-Za-z/]+/gi;

    return [...new Set(
      [...html.matchAll(pattern)].map(m => m[0])
    )];
  }

  function parseLink(link) {
    const cname = link.split('CNAME=')[1] || '';
    const m = cname.match(
      /^pw01(?:dde|sde)1(\d{3})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i
    );

    if (!m) return null;

    return {
      venue: m[1],
      race: Number(m[5]),
      date: m[6],
      identity: m.slice(1, 7).join('-')
    };
  }

  const seedHtml = fetchHtml(seed, '出馬表');

  // 実際の東京11R出馬表から出走騎手を抽出
  const target = [];
  const targetNumbers = new Set();

  for (const row of rows(seedHtml)) {
    const c = cells(row);
    if (c.length < 4) continue;

    const number = c[1];

    // 取消・除外は対象に含めない
    if (/取消|除外/.test(number)) continue;
    if (!/^\d{1,2}$/.test(number)) continue;

    const horseMatch = row.match(
      /<div\s+class=["']name["'][^>]*>([\s\S]*?)<\/div>/i
    );
    const jockeyMatch = c[3].match(
      /\d+(?:\.\d+)?\s*kg\s*(.+)$/i
    );

    if (!horseMatch || !jockeyMatch) {
      throw new Error('出馬表解析失敗: 馬番' + number);
    }

    if (targetNumbers.has(number)) {
      throw new Error('馬番重複: ' + number);
    }

    targetNumbers.add(number);

    target.push({
      number: Number(number),
      horse: norm(horseMatch[1]),
      jockey: norm(jockeyMatch[1])
    });
  }

  if (target.length !== 15) {
    throw new Error(
      '対象出走馬数不一致: ' + target.length
    );
  }

  Logger.log('東京11R出走馬: ' + target.length);
  Logger.log('東京11R自身の結果: 使用しない');

  // 東京1〜10Rの実在リンクを発見
  const entries = getLinks(seedHtml, 'D')
    .map(link => ({
      link: link,
      info: parseLink(link)
    }))
    .filter(x =>
      x.info &&
      x.info.venue === '003' &&
      x.info.date === '20261121' &&
      x.info.race >= 1 &&
      x.info.race <= 10
    )
    .sort((a, b) => a.info.race - b.info.race);

  const expected = Array.from(
    { length: 10 }, (_, i) => i + 1
  );

  if (
    entries.map(x => x.info.race).join(',') !==
    expected.join(',')
  ) {
    throw new Error('東京1〜10Rリンク不足');
  }

  const stats = {};
  let totalRides = 0;
  let totalTop3 = 0;
  let completed = 0;

  for (const entry of entries) {
    const entryHtml = fetchHtml(
      entry.link, '出馬表'
    );

    const resultLinks = getLinks(entryHtml, 'S')
      .filter(link => {
        const info = parseLink(link);
        return info &&
          info.identity === entry.info.identity;
      });

    if (resultLinks.length !== 1) {
      throw new Error(
        entry.info.race + 'R 結果URL不一致'
      );
    }

    const resultHtml = fetchHtml(
      resultLinks[0], 'レース結果'
    );

    const rides = [];
    const horseNumbers = new Set();

    for (const row of rows(resultHtml)) {
      const c = cells(row);
      if (c.length < 7) continue;

      const rank = c[0];
      const number = c[2];

      if (!/^\d{1,2}$/.test(number)) continue;
      if (!/^\d+$|取消|除外|中止/.test(rank)) continue;

      if (horseNumbers.has(number)) {
        throw new Error(
          entry.info.race + 'R 馬番重複'
        );
      }

      horseNumbers.add(number);

      if (/取消|除外/.test(rank)) continue;

      const jockey = norm(c[6]);
      if (!jockey) {
        throw new Error(
          entry.info.race + 'R 騎手名欠落'
        );
      }

      rides.push({
        jockey: jockey,
        top3: /^\d+$/.test(rank) &&
          Number(rank) <= 3
      });
    }

    const top3 = rides.filter(x => x.top3).length;

    if (!rides.length || top3 !== 3) {
      throw new Error(
        entry.info.race +
        'R 着順整合性エラー'
      );
    }

    // 1レース単位の検証後に成績反映
    rides.forEach(r => {
      if (!stats[r.jockey]) {
        stats[r.jockey] = {
          rides: 0,
          top3: 0
        };
      }

      stats[r.jockey].rides++;
      if (r.top3) stats[r.jockey].top3++;
    });

    totalRides += rides.length;
    totalTop3 += top3;
    completed++;

    Logger.log(
      '東京' + entry.info.race + 'R | OK' +
      ' | 騎乗=' + rides.length
    );
  }

  if (completed !== 10 || totalTop3 !== 30) {
    throw new Error('前半10レース集計不完全');
  }

  // 対象レースの出走騎手に限定
  const ranking = target.map(t => {
    const s = stats[t.jockey] || {
      rides: 0,
      top3: 0
    };

    return {
      number: t.number,
      horse: t.horse,
      jockey: t.jockey,
      rides: s.rides,
      top3: s.top3,
      rate: s.rides > 0
        ? s.top3 / s.rides
        : null
    };
  });

  // 未騎乗者は最下位。同率は騎乗数で判定
  ranking.sort((a, b) => {
    if (a.rate === null && b.rate !== null) return 1;
    if (b.rate === null && a.rate !== null) return -1;

    return (b.rate ?? -1) - (a.rate ?? -1) ||
      b.rides - a.rides ||
      a.number - b.number;
  });

  Logger.log('===== 東京11R 騎手BOOST =====');

  ranking.forEach((r, i) => {
    // 未騎乗者にはブーストしない
    const boost = r.rate === null ? 0 :
      i === 0 ? 3 :
      i === 1 ? 2 :
      i === 2 ? 1 : 0;

    Logger.log(
      (i + 1) + '位' +
      ' | 馬番' + r.number +
      ' | ' + r.horse +
      ' | ' + r.jockey +
      ' | ' + r.rides + '騎乗' +
      ' | 3着以内=' + r.top3 +
      ' | 複勝率=' +
      (r.rate === null
        ? 'データなし'
        : (r.rate * 100).toFixed(1) + '%') +
      ' | BOOST +' + boost
    );
  });

  Logger.log('===== 集計サマリー =====');
  Logger.log('使用結果: 東京1〜10Rのみ');
  Logger.log('集計レース: ' + completed + '/10');
  Logger.log('総騎乗数: ' + totalRides);
  Logger.log('3着以内: ' + totalTop3);
  Logger.log('対象出走馬: ' + target.length);
  Logger.log('判定: 実出走騎手BOOST算出成功');
  Logger.log('===== STEP 10.0 終了 =====');
}


function testThirdEyeV25Step101() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.1 =====');

  const base = 'https://www.jra.go.jp/JRADB/accessD.html?CNAME=';

  const targets = [
    {
      name: '東京11R',
      cname: 'pw01dde0103202603051120261121/51'
    },
    {
      name: '京都11R',
      cname: 'pw01dde1008202605051120261121/04'
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  for (const target of targets) {
    Logger.log('===== ' + target.name + ' =====');

    const res = UrlFetchApp.fetch(base + target.cname, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error(
        target.name + ': HTTP ' + res.getResponseCode()
      );
    }

    const html = res.getContentText('Shift_JIS');

    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    if (!title.includes('出馬表')) {
      throw new Error(
        target.name + ': 出馬表ではありません'
      );
    }

    Logger.log('タイトル: ' + title);

    // レース情報が記載されやすい上部領域を調査
    const upperHtml = html.substring(0, 30000);

    const patterns = [
      /発走/g,
      /発走時刻/g,
      /\b(?:0?[9]|1[0-9]|2[0-3]):[0-5]\d\b/g,
      /(?:午前|午後)\s*\d{1,2}時/g
    ];

    const found = new Set();

    for (const pattern of patterns) {
      for (const match of upperHtml.matchAll(pattern)) {
        const start = Math.max(0, match.index - 180);
        const end = Math.min(
          upperHtml.length,
          match.index + 180
        );

        const snippet = clean(
          upperHtml.substring(start, end)
        );

        if (snippet) found.add(snippet);
      }
    }

    Logger.log('時刻関連候補数: ' + found.size);

    [...found].slice(0, 12).forEach((s, i) => {
      Logger.log(
        '候補' + (i + 1) + ': ' + s.substring(0, 300)
      );
    });

    if (found.size === 0) {
      Logger.log(
        '上部HTMLに時刻候補なし。別領域の調査が必要'
      );
    }
  }

  Logger.log('===== STEP 10.1 終了 =====');
}

function testThirdEyeV25Step102() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.2 =====');

  const targets = [
    {
      name: '東京11R',
      cname: 'pw01dde0103202603051120261121/51'
    },
    {
      name: '京都11R',
      cname: 'pw01dde1008202605051120261121/04'
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  for (const target of targets) {
    Logger.log('===== ' + target.name + ' =====');

    const url =
      'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
      target.cname;

    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error(
        target.name + ' HTTP ' + res.getResponseCode()
      );
    }

    const html = res.getContentText('Shift_JIS');

    Logger.log('HTML文字数: ' + html.length);

    const patterns = [
      {
        label: '発走関連',
        regex: /発走|時刻|startTime|postTime/gi
      },
      {
        label: '時分表記',
        regex: /(?:[01]?\d|2[0-3])\s*時\s*[0-5]?\d\s*分/g
      },
      {
        label: 'コロン表記',
        regex: /\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g
      }
    ];

    let total = 0;

    for (const pattern of patterns) {
      const matches = [...html.matchAll(pattern.regex)];

      Logger.log(
        pattern.label + '：' + matches.length + '件'
      );

      matches.slice(0, 8).forEach((m, i) => {
        const start = Math.max(0, m.index - 150);
        const end = Math.min(
          html.length, m.index + 150
        );

        Logger.log(
          pattern.label + ' 候補' + (i + 1) +
          ': ' + clean(html.substring(start, end))
        );
      });

      total += matches.length;
    }

    if (total === 0) {
      Logger.log(
        'HTML全体に時刻候補なし。' +
        '別の公式ページから取得する方式を検討'
      );
    }
  }

  Logger.log('===== STEP 10.2 終了 =====');
}

function testThirdEyeV25Step103() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.3 =====');

  const targets = [
    {
      label: '東京11Rとして使用していたURL',
      expectedVenue: '東京',
      expectedRace: 11,
      cname: 'pw01dde0103202603051120261121/51'
    },
    {
      label: '京都11R',
      expectedVenue: '京都',
      expectedRace: 11,
      cname: 'pw01dde1008202605051120261121/04'
    }
  ];

  const allowedVenues = [
    '東京', '中山', '京都', '阪神'
  ];

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  for (const target of targets) {
    Logger.log('===== ' + target.label + ' =====');

    const url =
      'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
      target.cname;

    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + response.getResponseCode()
      );
    }

    const html = response.getContentText('Shift_JIS');

    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    if (!title.includes('出馬表')) {
      throw new Error('出馬表ではありません: ' + title);
    }

    // 開催日・開催場・発走時刻を同じ領域から取得
    const dateLineMatch = html.match(
      /<[^>]*class=["'][^"']*\bdate_line\b[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i
    );

    const dateLine = dateLineMatch
      ? clean(dateLineMatch[1])
      : '';

    Logger.log('開催情報: ' + dateLine);

    const venueMatch = dateLine.match(
      /\d+回(東京|中山|京都|阪神|福島|新潟|中京|小倉|札幌|函館)\d+日/
    );

    const timeMatch = dateLine.match(
      /発走時刻[：:]\s*(\d{1,2})時(\d{1,2})分/
    );

    const venue = venueMatch ? venueMatch[1] : null;

    const startTime = timeMatch
      ? String(timeMatch[1]).padStart(2, '0') +
        ':' +
        String(timeMatch[2]).padStart(2, '0')
      : null;

    // レース番号はURLのCNAMEとページ内の表示を別々に調査
    const cnameRaceMatch = target.cname.match(
      /^pw01dde1\d{3}\d{4}\d{2}\d{2}(\d{2})\d{8}\//
    );

    const cnameRace = cnameRaceMatch
      ? Number(cnameRaceMatch[1])
      : null;

    const text = clean(
      html.substring(0, 45000)
    );

    const raceCandidates = [
      ...text.matchAll(
        /(?:^|\s)(\d{1,2})\s*R(?:\s|$)/g
      )
    ].map(m => Number(m[1]));

    Logger.log('URL CNAME: ' + target.cname);
    Logger.log('開催場: ' + (venue || '取得失敗'));
    Logger.log('発走時刻: ' + (startTime || '取得失敗'));
    Logger.log('CNAMEレース番号候補: ' + cnameRace);
    Logger.log(
      'ページ内レース番号候補: ' +
      (raceCandidates.join(',') || 'なし')
    );

    const venueOK = venue === target.expectedVenue;
    const raceOK = cnameRace === target.expectedRace;
    const timeOK = startTime !== null;
    const allowed = allowedVenues.includes(venue);

    Logger.log(
      '開催場一致: ' + (venueOK ? 'OK' : 'NG')
    );
    Logger.log(
      'CNAMEレース番号一致: ' + (raceOK ? 'OK' : 'NG')
    );
    Logger.log(
      '発走時刻取得: ' + (timeOK ? 'OK' : 'NG')
    );
    Logger.log(
      '対象4場判定: ' + (allowed ? '対象' : '対象外')
    );

    if (!venueOK || !raceOK || !timeOK || !allowed) {
      Logger.log(
        '判定: 要調査（本番データとして採用禁止）'
      );
    } else {
      Logger.log(
        '判定: 開催場・レース番号・時刻の基本検証OK'
      );
    }
  }

  Logger.log('===== STEP 10.3 終了 =====');
}


function testThirdEyeV25Step104() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.4 =====');

  const targets = [
    {
      label: '旧・東京11R URL',
      cname: 'pw01dde0103202603051120261121/51',
      expectedVenue: '東京'
    },
    {
      label: '京都11R URL',
      cname: 'pw01dde1008202605051120261121/04',
      expectedVenue: '京都'
    }
  ];

  const allowed = ['東京', '中山', '京都', '阪神'];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  for (const target of targets) {
    Logger.log('===== ' + target.label + ' =====');

    const url =
      'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
      target.cname;

    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + res.getResponseCode()
      );
    }

    const html = res.getContentText('Shift_JIS');

    // date_lineの開始位置から周辺を取得
    const dateIndex = html.search(
      /class=["'][^"']*\bdate_line\b/i
    );

    if (dateIndex < 0) {
      throw new Error('date_lineが見つかりません');
    }

    const dateArea = clean(
      html.substring(dateIndex, dateIndex + 1200)
    );

    Logger.log('開催情報抜粋: ' + dateArea.substring(0, 200));

    const venueMatch = dateArea.match(
      /\d+回(東京|中山|京都|阪神|福島|新潟|中京|小倉|札幌|函館)\d+日/
    );

    const timeMatch = dateArea.match(
      /発走時刻[：:]\s*(\d{1,2})時\s*(\d{1,2})分/
    );

    const venue = venueMatch ? venueMatch[1] : null;

    const startTime = timeMatch
      ? String(timeMatch[1]).padStart(2, '0') +
        ':' +
        String(timeMatch[2]).padStart(2, '0')
      : null;

    // CNAMEの先頭識別子は可変長のため、
    // 固定位置ではなく末尾からレース番号を解析
    const cnameMatch = target.cname.match(
      /^pw01dde(\d{4})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/([0-9A-F]+)$/i
    );

    let race = null;
    let courseCode = null;
    let date = null;

    if (cnameMatch) {
      courseCode = cnameMatch[1];
      race = Number(cnameMatch[5]);
      date = cnameMatch[6];
    }

    Logger.log('開催場: ' + (venue || '不明'));
    Logger.log('発走時刻: ' + (startTime || '不明'));
    Logger.log('CNAME先頭コード: ' + courseCode);
    Logger.log('CNAMEレース番号: ' + race);
    Logger.log('CNAME日付: ' + date);

    const venueOK = venue === target.expectedVenue;
    const raceOK = race === 11;
    const timeOK = startTime !== null;
    const allowedOK = allowed.includes(venue);

    Logger.log('開催場一致: ' + (venueOK ? 'OK' : 'NG'));
    Logger.log('レース番号一致: ' + (raceOK ? 'OK' : 'NG'));
    Logger.log('発走時刻取得: ' + (timeOK ? 'OK' : 'NG'));
    Logger.log('対象4場: ' + (allowedOK ? 'YES' : 'NO'));

    Logger.log(
      '判定: ' +
      (venueOK && raceOK && timeOK && allowedOK
        ? '基本検証成功'
        : '本番採用禁止')
    );
  }

  Logger.log('===== STEP 10.4 終了 =====');
}


function testThirdEyeV25Step105() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.5 =====');

  const base = 'https://www.jra.go.jp';
  const seed = '/JRADB/accessD.html?CNAME=' +
    'pw01dde1008202605051120261121/04';

  const allowed = ['東京', '中山', '京都', '阪神'];
  const targetDate = '20261121';

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchHtml(path) {
    const res = UrlFetchApp.fetch(base + path, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + res.getResponseCode() +
        ' | ' + path
      );
    }

    return res.getContentText('Shift_JIS');
  }

  function parseCname(path) {
    const m = path.match(
      /CNAME=(pw01dde\d{4}\d{4}\d{2}\d{2}(\d{2})(\d{8})\/[0-9A-F]+)/i
    );

    if (!m) return null;

    return {
      cname: m[1],
      race: Number(m[2]),
      date: m[3]
    };
  }

  function getInfo(html) {
    const index = html.search(
      /class=["'][^"']*\bdate_line\b/i
    );

    if (index < 0) return null;

    const area = clean(
      html.substring(index, index + 1500)
    );

    const venueMatch = area.match(
      /\d+回(東京|中山|京都|阪神|福島|新潟|中京|小倉|札幌|函館)\d+日/
    );

    const timeMatch = area.match(
      /発走時刻[：:]\s*(\d{1,2})時\s*(\d{1,2})分/
    );

    return {
      venue: venueMatch ? venueMatch[1] : null,
      time: timeMatch
        ? String(timeMatch[1]).padStart(2, '0') +
          ':' +
          String(timeMatch[2]).padStart(2, '0')
        : null
    };
  }

  const html = fetchHtml(seed);

  // 京都11Rページから同日11Rへのリンクを探索
  const links = [...new Set(
    [...html.matchAll(
      /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
    )].map(m => m[0])
  )];

  const candidates = links
    .map(path => ({
      path: path,
      parsed: parseCname(path)
    }))
    .filter(x =>
      x.parsed &&
      x.parsed.date === targetDate &&
      x.parsed.race === 11
    );

  // 起点の京都11Rも含める
  const all = new Map();

  [seed, ...candidates.map(x => x.path)]
    .forEach(path => {
      const parsed = parseCname(path);
      if (parsed) all.set(parsed.cname, path);
    });

  Logger.log(
    '同日11Rの候補URL数: ' + all.size
  );

  const venues = new Set();

  for (const path of all.values()) {
    const parsed = parseCname(path);
    const page = fetchHtml(path);
    const info = getInfo(page);

    if (!info || !info.venue || !info.time) {
      Logger.log(
        '解析未完了: ' + path
      );
      continue;
    }

    venues.add(info.venue);

    Logger.log(
      info.venue + '11R' +
      ' | 発走=' + info.time +
      ' | ' +
      (allowed.includes(info.venue)
        ? 'BOOST集計対象'
        : '対象外')
    );

    Logger.log('CNAME=' + parsed.cname);
  }

  Logger.log('===== 開催場サマリー =====');
  Logger.log(
    '確認できた開催場: ' +
    [...venues].join('、')
  );

  Logger.log(
    '対象4場のうち確認できた開催場: ' +
    [...venues]
      .filter(v => allowed.includes(v))
      .join('、')
  );

  Logger.log(
    '注意: リンクに存在しない開催場は' +
    'このテストだけでは非開催と断定しない'
  );

  Logger.log('===== STEP 10.5 終了 =====');
}


function testThirdEyeV25Step105() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.5 =====');

  const base = 'https://www.jra.go.jp';
  const seed = '/JRADB/accessD.html?CNAME=' +
    'pw01dde1008202605051120261121/04';

  const allowed = ['東京', '中山', '京都', '阪神'];
  const targetDate = '20261121';

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchHtml(path) {
    const res = UrlFetchApp.fetch(base + path, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + res.getResponseCode() +
        ' | ' + path
      );
    }

    return res.getContentText('Shift_JIS');
  }

  function parseCname(path) {
    const m = path.match(
      /CNAME=(pw01dde\d{4}\d{4}\d{2}\d{2}(\d{2})(\d{8})\/[0-9A-F]+)/i
    );

    if (!m) return null;

    return {
      cname: m[1],
      race: Number(m[2]),
      date: m[3]
    };
  }

  function getInfo(html) {
    const index = html.search(
      /class=["'][^"']*\bdate_line\b/i
    );

    if (index < 0) return null;

    const area = clean(
      html.substring(index, index + 1500)
    );

    const venueMatch = area.match(
      /\d+回(東京|中山|京都|阪神|福島|新潟|中京|小倉|札幌|函館)\d+日/
    );

    const timeMatch = area.match(
      /発走時刻[：:]\s*(\d{1,2})時\s*(\d{1,2})分/
    );

    return {
      venue: venueMatch ? venueMatch[1] : null,
      time: timeMatch
        ? String(timeMatch[1]).padStart(2, '0') +
          ':' +
          String(timeMatch[2]).padStart(2, '0')
        : null
    };
  }

  const html = fetchHtml(seed);

  // 京都11Rページから同日11Rへのリンクを探索
  const links = [...new Set(
    [...html.matchAll(
      /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
    )].map(m => m[0])
  )];

  const candidates = links
    .map(path => ({
      path: path,
      parsed: parseCname(path)
    }))
    .filter(x =>
      x.parsed &&
      x.parsed.date === targetDate &&
      x.parsed.race === 11
    );

  // 起点の京都11Rも含める
  const all = new Map();

  [seed, ...candidates.map(x => x.path)]
    .forEach(path => {
      const parsed = parseCname(path);
      if (parsed) all.set(parsed.cname, path);
    });

  Logger.log(
    '同日11Rの候補URL数: ' + all.size
  );

  const venues = new Set();

  for (const path of all.values()) {
    const parsed = parseCname(path);
    const page = fetchHtml(path);
    const info = getInfo(page);

    if (!info || !info.venue || !info.time) {
      Logger.log(
        '解析未完了: ' + path
      );
      continue;
    }

    venues.add(info.venue);

    Logger.log(
      info.venue + '11R' +
      ' | 発走=' + info.time +
      ' | ' +
      (allowed.includes(info.venue)
        ? 'BOOST集計対象'
        : '対象外')
    );

    Logger.log('CNAME=' + parsed.cname);
  }

  Logger.log('===== 開催場サマリー =====');
  Logger.log(
    '確認できた開催場: ' +
    [...venues].join('、')
  );

  Logger.log(
    '対象4場のうち確認できた開催場: ' +
    [...venues]
      .filter(v => allowed.includes(v))
      .join('、')
  );

  Logger.log(
    '注意: リンクに存在しない開催場は' +
    'このテストだけでは非開催と断定しない'
  );

  Logger.log('===== STEP 10.5 終了 =====');
}


function testThirdEyeV25Step106() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.6 =====');

  const cname = 'pw01dde1008202605051120261121/04';
  const url = 'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' + cname;

  const res = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (res.getResponseCode() !== 200) {
    throw new Error('HTTP ' + res.getResponseCode());
  }

  const html = res.getContentText('Shift_JIS');

  const links = [...new Set(
    [...html.matchAll(
      /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
    )].map(m => m[0])
  )];

  Logger.log('出馬表リンク総数: ' + links.length);

  const groups = {};

  for (const link of links) {
    const m = link.match(
      /CNAME=(pw01dde\d{4}\d{4}\d{2}\d{2}(\d{2})(\d{8})\/[0-9A-F]+)/i
    );

    if (!m || m[3] !== '20261121') continue;

    const race = Number(m[2]);
    const prefix = m[1].substring(0, 11);

    if (!groups[prefix]) {
      groups[prefix] = [];
    }

    groups[prefix].push({
      race: race,
      link: link
    });
  }

  const keys = Object.keys(groups).sort();

  Logger.log('同日CNAMEグループ数: ' + keys.length);

  for (const key of keys) {
    const group = groups[key].sort(
      (a, b) => a.race - b.race
    );

    Logger.log('===== グループ ' + key + ' =====');
    Logger.log(
      'レース番号: ' +
      group.map(x => x.race).join(',')
    );
    Logger.log('リンク数: ' + group.length);
    Logger.log('代表URL: ' + group[0].link);
  }

  Logger.log(
    '注意: CNAMEグループは開催場名を意味しない。' +
    '開催場はページ本文で検証する'
  );

  Logger.log('===== STEP 10.6 終了 =====');
}


function testThirdEyeV25Step107() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.7 =====');

  const cname = 'pw01dde1008202605051120261121/04';
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
    cname;

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error(
      'HTTPエラー: ' + response.getResponseCode()
    );
  }

  const html = response.getContentText('Shift_JIS');

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // 出馬表リンクをCNAMEごとにまとめる
  const regex =
    /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi;

  const links = new Map();

  for (const match of html.matchAll(regex)) {
    const key = match[1];

    if (!links.has(key)) {
      links.set(key, {
        cname: key,
        index: match.index
      });
    }
  }

  Logger.log('出馬表リンク数: ' + links.size);

  let sameDate = 0;
  let otherDate = 0;

  for (const item of links.values()) {
    const dateMatch = item.cname.match(
      /(\d{8})\/[0-9A-F]+$/i
    );

    const date = dateMatch ? dateMatch[1] : '不明';

    const start = Math.max(0, item.index - 350);
    const end = Math.min(
      html.length, item.index + 450
    );

    const context = clean(
      html.substring(start, end)
    );

    const isSameDate = date === '20261121';

    if (isSameDate) {
      sameDate++;
    } else {
      otherDate++;
    }

    Logger.log('-------------------------');
    Logger.log(
      '分類: ' +
      (isSameDate ? '同日' : '別日・不明')
    );
    Logger.log('日付: ' + date);
    Logger.log('CNAME: ' + item.cname);
    Logger.log(
      '周辺表示: ' + context.substring(0, 500)
    );
  }

  Logger.log('===== 集計 =====');
  Logger.log('同日リンク: ' + sameDate);
  Logger.log('別日・不明リンク: ' + otherDate);

  // 開催場名の周辺にあるナビゲーションも調査
  const venuePattern =
    /東京|中山|京都|阪神|福島|新潟|中京|小倉|札幌|函館/g;

  const venueContexts = new Set();

  for (const match of html.matchAll(venuePattern)) {
    const start = Math.max(0, match.index - 120);
    const end = Math.min(
      html.length, match.index + 180
    );

    const snippet = clean(
      html.substring(start, end)
    );

    // 過去走の記録を大量に表示しないため、
    // 先頭50,000文字のナビゲーション候補に限定
    if (match.index < 50000) {
      venueContexts.add(snippet);
    }
  }

  Logger.log(
    '開催場名を含む周辺候補: ' +
    venueContexts.size
  );

  [...venueContexts].slice(0, 12).forEach((s, i) => {
    Logger.log(
      '開催場候補' + (i + 1) +
      ': ' + s.substring(0, 300)
    );
  });

  Logger.log('===== STEP 10.7 終了 =====');
}


function testThirdEyeV25Step108() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.8 =====');

  const targets = [
    {
      expectedVenue: '東京',
      expectedDate: '20261122',
      expectedRace: 11,
      cname: 'pw01dde0105202605051120261122/04'
    },
    {
      expectedVenue: '京都',
      expectedDate: '20261122',
      expectedRace: 11,
      cname: 'pw01dde0108202605061120261122/55'
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalize(s) {
    return clean(s)
      .replace(/^[☆★△▲◇◆▽▼◎○]+/, '')
      .replace(/\s+/g, '');
  }

  for (const target of targets) {
    Logger.log(
      '===== ' + target.expectedVenue + '11R ====='
    );

    const url =
      'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
      target.cname;

    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        target.expectedVenue +
        ' HTTP ' + response.getResponseCode()
      );
    }

    const html = response.getContentText('Shift_JIS');

    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    if (!title.includes('出馬表')) {
      throw new Error(
        '出馬表ではありません: ' + title
      );
    }

    const dateIndex = html.search(
      /class=["'][^"']*\bdate_line\b/i
    );

    if (dateIndex < 0) {
      throw new Error('date_lineがありません');
    }

    const dateArea = clean(
      html.substring(dateIndex, dateIndex + 1800)
    );

    const venueMatch = dateArea.match(
      /\d+回(東京|中山|京都|阪神|福島|新潟|中京|小倉|札幌|函館)\d+日/
    );

    const dateMatch = dateArea.match(
      /(\d{4})年(\d{1,2})月(\d{1,2})日/
    );

    const timeMatch = dateArea.match(
      /発走時刻[：:]\s*(\d{1,2})時\s*(\d{1,2})分/
    );

    const venue = venueMatch ? venueMatch[1] : null;

    const date = dateMatch
      ? dateMatch[1] +
        dateMatch[2].padStart(2, '0') +
        dateMatch[3].padStart(2, '0')
      : null;

    const startTime = timeMatch
      ? timeMatch[1].padStart(2, '0') +
        ':' +
        timeMatch[2].padStart(2, '0')
      : null;

    const cnameMatch = target.cname.match(
      /^pw01dde\d{4}\d{4}\d{2}\d{2}(\d{2})(\d{8})\/[0-9A-F]+$/i
    );

    const race = cnameMatch
      ? Number(cnameMatch[1])
      : null;

    const cnameDate = cnameMatch
      ? cnameMatch[2]
      : null;

    Logger.log('開催場: ' + venue);
    Logger.log('日付: ' + date);
    Logger.log('レース番号: ' + race);
    Logger.log('発走時刻: ' + startTime);
    Logger.log('CNAME日付: ' + cnameDate);

    const rows = html.match(
      /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
    ) || [];

    const horses = [];
    let cancelled = 0;

    for (const row of rows) {
      const cells = [...row.matchAll(
        /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      )].map(m => clean(m[1]));

      if (cells.length < 4) continue;

      const number = cells[1];
      const isCancelled = /取消|除外/.test(number);

      if (!/^\d{1,2}$/.test(number) && !isCancelled) {
        continue;
      }

      const horseMatch = row.match(
        /<div\s+class=["']name["'][^>]*>([\s\S]*?)<\/div>/i
      );

      const jockeyMatch = cells[3].match(
        /\d+(?:\.\d+)?\s*kg\s*(.+)$/i
      );

      if (!horseMatch || !jockeyMatch) {
        throw new Error(
          '出走馬解析失敗: ' + number
        );
      }

      const horse = normalize(horseMatch[1]);
      const jockey = normalize(jockeyMatch[1]);

      horses.push({
        number: number,
        horse: horse,
        jockey: jockey,
        cancelled: isCancelled
      });

      if (isCancelled) cancelled++;
    }

    Logger.log('登録馬数: ' + horses.length);
    Logger.log('取消・除外: ' + cancelled);
    Logger.log(
      '出走予定馬数: ' + (horses.length - cancelled)
    );

    horses.forEach(h => {
      Logger.log(
        '馬番=' + h.number +
        ' | ' + h.horse +
        ' | ' + h.jockey +
        (h.cancelled ? ' | 取消・除外' : '')
      );
    });

    const valid =
      venue === target.expectedVenue &&
      date === target.expectedDate &&
      cnameDate === target.expectedDate &&
      race === target.expectedRace &&
      startTime !== null &&
      horses.length > 0;

    Logger.log(
      '判定: ' +
      (valid
        ? '出馬表の基本検証成功'
        : '検証未達成・本番採用禁止')
    );
  }

  Logger.log('===== STEP 10.8 終了 =====');
}


function testThirdEyeV25Step109() {
  Logger.log('===== THIRD EYE v2.5 STEP 10.9 =====');

  const cname = 'pw01dde0108202605061120261122/55';
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
    cname;

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error(
      'HTTPエラー: ' + response.getResponseCode()
    );
  }

  const html = response.getContentText('Shift_JIS');

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const rows = html.match(
    /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
  ) || [];

  let count = 0;

  for (const row of rows) {
    const cells = [...row.matchAll(
      /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
    )].map(m => ({
      raw: m[1],
      text: clean(m[1])
    }));

    if (cells.length < 4) continue;

    const number = cells[1].text;

    if (
      !/^\d{1,2}$/.test(number) &&
      !/取消|除外/.test(number)
    ) {
      continue;
    }

    const weightMatch = cells[3].text.match(
      /\d+(?:\.\d+)?\s*kg\s*(.+)$/i
    );

    if (!weightMatch) continue;

    const extracted = weightMatch[1].trim();

    // 現状の取得値から、末尾の数字＋記号を
    // 仮に取り除いた比較候補を作る
    const candidate = extracted.replace(
      /\d{2,3}[A-Z](?:,[A-Z])?$/i,
      ''
    ).trim();

    Logger.log('-------------------------');
    Logger.log('馬番: ' + number);
    Logger.log('現在の取得値: ' + extracted);
    Logger.log('修正候補: ' + candidate);
    Logger.log(
      '末尾除去: ' +
      (candidate !== extracted ? 'YES' : 'NO')
    );
    Logger.log(
      'HTML原文: ' +
      cells[3].raw.substring(0, 650)
    );

    count++;
  }

  Logger.log('===== 集計 =====');
  Logger.log('調査した馬数: ' + count);
  Logger.log('===== STEP 10.9 終了 =====');
}


function testThirdEyeV25Step110() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.0 =====');

  const targets = [
    {
      venue: '東京',
      cname: 'pw01dde0105202605051120261122/04',
      expected: 16
    },
    {
      venue: '京都',
      cname: 'pw01dde0108202605061120261122/55',
      expected: 18
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalize(s) {
    return clean(s)
      .replace(/^[☆★△▲◇◆▽▼◎○]+/, '')
      .replace(/\s+/g, '');
  }

  let total = 0;
  let errors = 0;

  for (const target of targets) {
    Logger.log('===== ' + target.venue + '11R =====');

    const url =
      'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
      target.cname;

    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        target.venue + ' HTTP ' +
        response.getResponseCode()
      );
    }

    const html = response.getContentText('Shift_JIS');

    const rows = html.match(
      /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
    ) || [];

    const horses = [];
    let localErrors = 0;

    for (const row of rows) {
      const cells = [...row.matchAll(
        /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      )].map(m => ({
        raw: m[1],
        text: clean(m[1])
      }));

      if (cells.length < 4) continue;

      const number = cells[1].text;
      const cancelled = /取消|除外/.test(number);

      if (
        !/^\d{1,2}$/.test(number) &&
        !cancelled
      ) {
        continue;
      }

      const horseMatch = row.match(
        /<div\b[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
      );

      const jockeyMatch = cells[3].raw.match(
        /<p\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
      );

      const horse = horseMatch
        ? normalize(horseMatch[1])
        : '';

      const jockey = jockeyMatch
        ? normalize(jockeyMatch[1])
        : '';

      if (!horse || !jockey) {
        localErrors++;
        Logger.log(
          '解析失敗: 馬番=' + number +
          ' 馬名=' + horse +
          ' 騎手=' + jockey
        );
        continue;
      }

      // 評価数字などが混入していないか検査
      if (/\d{2,3}[MIL](?:,[MIL])?$/.test(jockey)) {
        localErrors++;
        Logger.log(
          '騎手名異常: ' + jockey
        );
      }

      horses.push({
        number: number,
        horse: horse,
        jockey: jockey,
        cancelled: cancelled
      });
    }

    for (const h of horses) {
      Logger.log(
        h.number + '番 ' +
        h.horse + ' / ' +
        h.jockey +
        (h.cancelled ? '【取消・除外】' : '')
      );
    }

    total += horses.length;
    errors += localErrors;

    Logger.log('取得頭数: ' + horses.length);
    Logger.log('期待頭数: ' + target.expected);
    Logger.log('解析エラー: ' + localErrors);

    const passed =
      horses.length === target.expected &&
      localErrors === 0;

    Logger.log(
      '判定: ' +
      (passed ? 'PASS' : 'FAIL')
    );

    if (!passed) {
      errors++;
    }
  }

  Logger.log('===== 全体集計 =====');
  Logger.log('合計取得頭数: ' + total);
  Logger.log('エラー数: ' + errors);

  Logger.log(
    '総合判定: ' +
    (total === 34 && errors === 0
      ? 'PASS'
      : 'FAIL')
  );

  Logger.log('===== STEP 11.0 終了 =====');
}


function testThirdEyeV25Step111() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.1 =====');

  const base = 'https://www.jra.go.jp';
  const seedCname = 'pw01dde1008202605051120261121/04';
  const date = '20261121';
  const allowed = ['東京', '中山', '京都', '阪神'];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchPage(cname) {
    const url =
      base + '/JRADB/accessD.html?CNAME=' + cname;

    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + res.getResponseCode() + ' ' + cname
      );
    }

    return res.getContentText('Shift_JIS');
  }

  function parseCname(cname) {
    const m = cname.match(
      /^pw01dde(\d{4})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/([0-9A-F]+)$/i
    );

    if (!m) return null;

    return {
      race: Number(m[5]),
      date: m[6]
    };
  }

  function parsePage(html) {
    const index = html.search(
      /class=["'][^"']*\bdate_line\b/i
    );

    if (index < 0) return null;

    const area = clean(
      html.substring(index, index + 1800)
    );

    const venue = area.match(
      /\d+回(東京|中山|京都|阪神|福島|新潟|中京|小倉|札幌|函館)\d+日/
    );

    const day = area.match(
      /(\d{4})年(\d{1,2})月(\d{1,2})日/
    );

    const time = area.match(
      /発走時刻[：:]\s*(\d{1,2})時\s*(\d{1,2})分/
    );

    return {
      venue: venue ? venue[1] : null,
      date: day
        ? day[1] +
          day[2].padStart(2, '0') +
          day[3].padStart(2, '0')
        : null,
      time: time
        ? time[1].padStart(2, '0') +
          ':' + time[2].padStart(2, '0')
        : null
    };
  }

  const seedHtml = fetchPage(seedCname);

  const candidates = new Set([seedCname]);

  const pattern =
    /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi;

  for (const match of seedHtml.matchAll(pattern)) {
    const cname = match[1];
    const parsed = parseCname(cname);

    if (
      parsed &&
      parsed.date === date &&
      parsed.race >= 1 &&
      parsed.race <= 12 &&
      cname.substring(0, 11) ===
        seedCname.substring(0, 11)
    ) {
      candidates.add(cname);
    }
  }

  const found = new Set();
  let errors = 0;

  Logger.log('京都候補URL数: ' + candidates.size);

  for (const cname of candidates) {
    const parsed = parseCname(cname);

    try {
      const html = fetchPage(cname);
      const page = parsePage(html);

      const valid =
        page &&
        page.venue === '京都' &&
        page.date === date &&
        parsed.date === date &&
        page.time !== null &&
        allowed.includes(page.venue);

      if (!valid) {
        errors++;
        Logger.log(
          'NG: ' + cname +
          ' | 開催場=' + (page ? page.venue : '不明') +
          ' | 日付=' + (page ? page.date : '不明')
        );
        continue;
      }

      if (found.has(parsed.race)) {
        errors++;
        Logger.log('重複レース: ' + parsed.race);
        continue;
      }

      found.add(parsed.race);

      Logger.log(
        '京都' + parsed.race + 'R' +
        ' | 発走=' + page.time +
        ' | 検証=OK'
      );

    } catch (e) {
      errors++;
      Logger.log(
        '取得エラー: ' + cname + ' | ' + e.message
      );
    }
  }

  const missing = [];

  for (let race = 1; race <= 12; race++) {
    if (!found.has(race)) missing.push(race);
  }

  Logger.log('===== 集計 =====');
  Logger.log('検証成功: ' + found.size + '/12R');
  Logger.log('欠落レース: ' + (
    missing.length ? missing.join(',') : 'なし'
  ));
  Logger.log('エラー数: ' + errors);
  Logger.log('福島データ集計: なし');

  const passed =
    found.size === 12 &&
    missing.length === 0 &&
    errors === 0;

  Logger.log(
    '総合判定: ' + (passed ? 'PASS' : 'FAIL')
  );

  Logger.log(
    '注意: 今回は出馬表URLの検証のみ。' +
    '騎手成績の集計および他場の開催確認は未実施'
  );


  Logger.log('===== STEP 11.1 終了 =====');
}


function testThirdEyeV25Step112() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.2 =====');

  const base = 'https://www.jra.go.jp/JRADB/accessD.html?CNAME=';
  const seed = 'pw01dde0105202605051120261122/04';
  const targetDate = '20261121';
  const allowed = ['東京', '中山', '京都', '阪神'];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchPage(cname) {
    const response = UrlFetchApp.fetch(base + cname, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + response.getResponseCode() +
        ': ' + cname
      );
    }

    return response.getContentText('Shift_JIS');
  }

  const html = fetchPage(seed);

  const candidates = new Set();

  const pattern =
    /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi;

  for (const match of html.matchAll(pattern)) {
    const cname = match[1];
    const dateMatch = cname.match(
      /(\d{8})\/[0-9A-F]+$/i
    );

    if (dateMatch && dateMatch[1] === targetDate) {
      candidates.add(cname);
    }
  }

  Logger.log(
    '東京11Rページから発見した前日リンク: ' +
    candidates.size
  );

  const venues = new Set();
  let errors = 0;

  for (const cname of candidates) {
    try {
      const page = fetchPage(cname);

      const index = page.search(
        /class=["'][^"']*\bdate_line\b/i
      );

      if (index < 0) {
        throw new Error('date_lineなし');
      }

      const area = clean(
        page.substring(index, index + 1800)
      );

      const venueMatch = area.match(
        /\d+回(東京|中山|京都|阪神|福島|新潟|中京|小倉|札幌|函館)\d+日/
      );

      const dateMatch = area.match(
        /(\d{4})年(\d{1,2})月(\d{1,2})日/
      );

      const actualDate = dateMatch
        ? dateMatch[1] +
          dateMatch[2].padStart(2, '0') +
          dateMatch[3].padStart(2, '0')
        : null;

      const venue = venueMatch
        ? venueMatch[1]
        : null;

      if (!venue || actualDate !== targetDate) {
        throw new Error(
          '開催場・日付の検証失敗'
        );
      }

      venues.add(venue);

      Logger.log(
        venue +
        ' | ' + actualDate +
        ' | ' +
        (allowed.includes(venue)
          ? 'BOOST対象'
          : '対象外')
      );

      Logger.log('CNAME=' + cname);

    } catch (e) {
      errors++;
      Logger.log(
        '検証エラー: ' + cname +
        ' | ' + e.message
      );
    }
  }

  Logger.log('===== クロスチェック結果 =====');
  Logger.log(
    '今回確認できた開催場: ' +
    ([...venues].join('、') || 'なし')
  );

  Logger.log(
    '対象4場のうち確認できた開催場: ' +
    ([...venues]
      .filter(v => allowed.includes(v))
      .join('、') || 'なし')
  );

  Logger.log('検証エラー: ' + errors);

  Logger.log(
    '注意: このテストで見つからない開催場も' +
    '非開催とは断定しない'
  );

  Logger.log('===== STEP 11.2 終了 =====');
}


function testThirdEyeV25Step113() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.3 =====');

  const cname = 'pw01dde1008202605051120261121/04';
  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
    cname;

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error(
      'HTTPエラー: ' + response.getResponseCode()
    );
  }

  const html = response.getContentText('Shift_JIS');

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  Logger.log('HTML文字数: ' + html.length);

  // 結果に関係しそうなリンクとフォームを調査
  const patterns = [
    {
      name: 'access系URL',
      regex: /(?:\/JRADB\/)?access[A-Z]\.html[^"'<> ]{0,180}/gi
    },
    {
      name: 'CNAME指定',
      regex: /CNAME=[a-z0-9/]+/gi
    },
    {
      name: '結果関連テキスト',
      regex: /レース結果|競走成績|確定着順|払戻金/gi
    },
    {
      name: '結果関連onclick',
      regex: /onclick=["'][^"']{0,250}(?:result|accessR|accessS|成績)[^"']*["']/gi
    }
  ];

  for (const item of patterns) {
    Logger.log('===== ' + item.name + ' =====');

    const matches = [
      ...html.matchAll(item.regex)
    ];

    Logger.log('出現数: ' + matches.length);

    const unique = new Set();

    for (const match of matches) {
      const value = match[0];

      if (unique.has(value)) continue;
      unique.add(value);

      if (unique.size > 12) break;

      const start = Math.max(0, match.index - 150);
      const end = Math.min(
        html.length,
        match.index + value.length + 180
      );

      Logger.log(
        '候補: ' + value.substring(0, 220)
      );

      Logger.log(
        '周辺: ' +
        clean(html.substring(start, end))
          .substring(0, 240)
      );
    }
  }

  Logger.log('===== STEP 11.3 終了 =====');
}


function testThirdEyeV25Step114() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.4 =====');

  const url =
    'https://www.jra.go.jp/JRADB/accessS.html' +
    '?CNAME=pw01sli00/AF';

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true
  });

  Logger.log(
    'HTTPステータス: ' + response.getResponseCode()
  );

  if (response.getResponseCode() !== 200) {
    throw new Error('結果一覧の取得に失敗');
  }

  const html = response.getContentText('Shift_JIS');

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  Logger.log('HTML文字数: ' + html.length);

  const title = html.match(
    /<title[^>]*>([\s\S]*?)<\/title>/i
  );

  Logger.log(
    'ページタイトル: ' +
    (title ? clean(title[1]) : '取得不可')
  );

  const patterns = [
    {
      label: '結果ページCNAME',
      regex: /pw01s[a-z0-9]+\/[0-9A-F]+/gi
    },
    {
      label: 'accessSリンク',
      regex: /\/JRADB\/accessS\.html[^"'<> ]{0,160}/gi
    },
    {
      label: '2026年11月の開催情報',
      regex: /2026年11月|11月21日|11月22日|京都|東京|福島/gi
    }
  ];

  for (const item of patterns) {
    Logger.log('===== ' + item.label + ' =====');

    const matches = [...html.matchAll(item.regex)];
    Logger.log('出現数: ' + matches.length);

    const seen = new Set();
    let shown = 0;

    for (const match of matches) {
      if (seen.has(match[0])) continue;
      seen.add(match[0]);

      const start = Math.max(0, match.index - 180);
      const end = Math.min(
        html.length,
        match.index + match[0].length + 220
      );

      Logger.log('値: ' + match[0]);
      Logger.log(
        '周辺: ' +
        clean(html.substring(start, end))
          .substring(0, 300)
      );

      shown++;
      if (shown >= 15) break;
    }
  }

  // accessSを呼び出すJavaScriptを調査
  Logger.log('===== accessSの呼び出し =====');

  const actionPattern =
    /doAction\(\s*['"]([^'"]*accessS\.html)['"]\s*,\s*['"]([^'"]+)['"]/gi;

  const actions = [
    ...html.matchAll(actionPattern)
  ];

  Logger.log('呼び出し数: ' + actions.length);

  const uniqueActions = new Set();

  for (const match of actions) {
    const key = match[1] + '|' + match[2];

    if (uniqueActions.has(key)) continue;
    uniqueActions.add(key);

    Logger.log(
      'パス: ' + match[1] +
      ' | CNAME: ' + match[2]
    );

    if (uniqueActions.size >= 20) break;
  }

  Logger.log('===== STEP 11.4 終了 =====');
}


function testThirdEyeV25Step115() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.5 =====');

  const base =
    'https://www.jra.go.jp/JRADB/accessD.html?CNAME=';

  const targets = [
    {
      venue: '東京',
      cname: 'pw01dde0105202605051120261122/04',
      cutoff: '15:20'
    },
    {
      venue: '京都',
      cname: 'pw01dde0108202605061120261122/55',
      cutoff: '15:40'
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchPage(cname) {
    const res = UrlFetchApp.fetch(base + cname, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');
    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    if (!title.includes('出馬表') ||
        title.includes('パラメータエラー')) {
      throw new Error('ページ種別不一致: ' + title);
    }

    return html;
  }

  function parseCname(cname) {
    const m = cname.match(
      /^pw01dde(\d{4})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i
    );

    return m ? {
      race: Number(m[5]),
      date: m[6]
    } : null;
  }

  function pageInfo(html) {
    const index = html.search(
      /class=["'][^"']*\bdate_line\b/i
    );

    if (index < 0) return null;

    const area = clean(
      html.substring(index, index + 1800)
    );

    const venue = area.match(
      /\d+回(東京|中山|京都|阪神|福島|新潟|中京|小倉|札幌|函館)\d+日/
    );

    const date = area.match(
      /(\d{4})年(\d{1,2})月(\d{1,2})日/
    );

    const time = area.match(
      /発走時刻[：:]\s*(\d{1,2})時\s*(\d{1,2})分/
    );

    return {
      venue: venue ? venue[1] : '',
      date: date
        ? date[1] +
          date[2].padStart(2, '0') +
          date[3].padStart(2, '0')
        : '',
      time: time
        ? time[1].padStart(2, '0') +
          ':' + time[2].padStart(2, '0')
        : ''
    };
  }

  let overallPass = true;

  for (const target of targets) {
    Logger.log('===== ' + target.venue + ' =====');

    try {
      const seedHtml = fetchPage(target.cname);
      const seedInfo = pageInfo(seedHtml);

      if (!seedInfo ||
          seedInfo.venue !== target.venue ||
          seedInfo.date !== '20261122' ||
          seedInfo.time !== target.cutoff) {
        throw new Error('対象11Rの検証失敗');
      }

      const candidates = new Map();
      const pattern =
        /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi;

      for (const match of seedHtml.matchAll(pattern)) {
        const cname = match[1];
        const info = parseCname(cname);

        if (!info ||
            info.date !== '20261122' ||
            info.race < 1 ||
            info.race > 10) {
          continue;
        }

        // CNAMEの開催識別部分は候補の絞り込みにのみ使用
        if (cname.substring(0, 17) !==
            target.cname.substring(0, 17)) {
          continue;
        }

        if (!candidates.has(info.race)) {
          candidates.set(info.race, cname);
        }
      }

      let passed = 0;
      let errors = 0;

      for (let race = 1; race <= 10; race++) {
        const cname = candidates.get(race);

        if (!cname) {
          errors++;
          Logger.log(race + 'R | URL未発見');
          continue;
        }

        try {
          const html = fetchPage(cname);
          const info = pageInfo(html);

          const valid =
            info &&
            info.venue === target.venue &&
            info.date === '20261122' &&
            info.time &&
            info.time < target.cutoff;

          if (!valid) {
            errors++;
            Logger.log(race + 'R | 検証NG');
            continue;
          }

          passed++;

          Logger.log(
            race + 'R | 発走=' +
            info.time + ' | OK'
          );

        } catch (e) {
          errors++;
          Logger.log(
            race + 'R | ERROR: ' + e.message
          );
        }
      }

      const venuePass = passed === 10 && errors === 0;
      if (!venuePass) overallPass = false;

      Logger.log(
        target.venue +
        ' | 検証=' + passed + '/10R' +
        ' | エラー=' + errors +
        ' | 判定=' + (venuePass ? 'PASS' : 'FAIL')
      );

    } catch (e) {
      overallPass = false;
      Logger.log(
        target.venue + ' | ERROR: ' + e.message
      );
    }
  }

  Logger.log(
    '総合判定: ' + (overallPass ? 'PASS' : 'FAIL')
  );

  Logger.log(
    '注意: 発走時刻の検証のみ。' +
    '結果確定の確認・騎手成績集計は未実施'
  );

  Logger.log('===== STEP 11.5 終了 =====');
}


function testThirdEyeV25Step116() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.6 =====');

  const base = 'https://www.jra.go.jp';
  const targets = [
    {
      venue: '東京',
      seed: 'pw01dde0105202605051120261122/04'
    },
    {
      venue: '京都',
      seed: 'pw01dde0108202605061120261122/55'
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchPage(path, expectedTitle) {
    const res = UrlFetchApp.fetch(base + path, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');
    const m = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );
    const title = m ? clean(m[1]) : '';

    if (title.includes('パラメータエラー') ||
        !title.includes(expectedTitle)) {
      throw new Error('ページ種別不一致: ' + title);
    }

    return html;
  }

  function identity(cname) {
    const m = cname.match(
      /^pw01(?:dde|sde)(\d{4})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i
    );

    if (!m) return null;

    return {
      key: m.slice(1, 7).join('-'),
      race: Number(m[5]),
      date: m[6]
    };
  }

  function links(html, type) {
    const pattern = type === 'entry'
      ? /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi
      : /\/JRADB\/accessS\.html\?CNAME=(pw01sde[0-9A-Za-z/]+)/gi;

    return [...new Set(
      [...html.matchAll(pattern)].map(m => ({
        path: m[0],
        cname: m[1]
      }))
    )].filter((x, i, a) =>
      a.findIndex(y => y.cname === x.cname) === i
    );
  }

  let passed = 0;

  for (const target of targets) {
    Logger.log('===== ' + target.venue + '1R =====');

    try {
      const seedInfo = identity(target.seed);
      const seedHtml = fetchPage(
        '/JRADB/accessD.html?CNAME=' + target.seed,
        '出馬表'
      );

      const entries = links(seedHtml, 'entry')
        .filter(x => {
          const info = identity(x.cname);
          return info &&
            info.date === '20261122' &&
            info.race === 1 &&
            x.cname.substring(0, 17) ===
              target.seed.substring(0, 17);
        });

      if (entries.length !== 1) {
        throw new Error(
          '1R出馬表URL一致数=' + entries.length
        );
      }

      const entry = entries[0];
      const entryInfo = identity(entry.cname);

      const entryHtml = fetchPage(entry.path, '出馬表');

      const results = links(entryHtml, 'result')
        .filter(x => {
          const info = identity(x.cname);
          return info && info.key === entryInfo.key;
        });

      Logger.log(
        '個別結果URL候補数: ' + results.length
      );

      if (results.length !== 1) {
        throw new Error('結果URLが一意に特定できない');
      }

      const resultHtml = fetchPage(
        results[0].path,
        'レース結果'
      );

      const rows = resultHtml.match(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
      ) || [];

      let rides = 0;
      let top3 = 0;
      let cancelled = 0;
      const numbers = new Set();

      for (const row of rows) {
        const cells = [...row.matchAll(
          /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
        )].map(m => clean(m[1]));

        if (cells.length < 7) continue;

        const rank = cells[0];
        const number = cells[2];
        const horse = cells[3];
        const jockey = cells[6];

        if (!/^\d{1,2}$/.test(number)) continue;
        if (!/^(\d+|取消|除外|中止)$/.test(rank)) {
          continue;
        }

        if (numbers.has(number)) {
          throw new Error('馬番重複: ' + number);
        }
        numbers.add(number);

        if (/取消|除外/.test(rank)) {
          cancelled++;
          continue;
        }

        if (!horse || !jockey) {
          throw new Error('馬名・騎手名欠落');
        }

        rides++;

        if (/^\d+$/.test(rank) &&
            Number(rank) <= 3) {
          top3++;
        }
      }

      Logger.log('実騎乗数: ' + rides);
      Logger.log('3着以内数: ' + top3);
      Logger.log('取消・除外: ' + cancelled);

      if (rides === 0 || top3 !== 3) {
        throw new Error('結果表の整合性NG');
      }

      passed++;
      Logger.log('判定: PASS');

    } catch (e) {
      Logger.log('判定: FAIL | ' + e.message);
    }
  }

  Logger.log('===== 集計 =====');
  Logger.log('正常取得: ' + passed + '/2R');
  Logger.log(
    '総合判定: ' + (passed === 2 ? 'PASS' : 'FAIL')
  );
  Logger.log(
    '注意: 過去の結果ページの取得検証のみ。' +
    '予想時点での確定状態は未検証'
  );
  Logger.log('===== STEP 11.6 終了 =====');
}


function testThirdEyeV25Step117() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.7 =====');

  const targets = [
    {
      venue: '東京',
      cname: 'pw01dde0105202605051120261122/04'
    },
    {
      venue: '京都',
      cname: 'pw01dde0108202605061120261122/55'
    }
  ];

  const base = 'https://www.jra.go.jp';

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchHtml(cname) {
    const url = base +
      '/JRADB/accessD.html?CNAME=' + cname;

    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');
    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );
    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    if (!title.includes('出馬表') ||
        title.includes('パラメータエラー')) {
      throw new Error('ページ種別NG: ' + title);
    }

    return html;
  }

  function parse(cname) {
    const m = cname.match(
      /^pw01(?:dde|sde)(\d{4})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i
    );

    return m ? {
      identity: m.slice(1, 7).join('-'),
      race: Number(m[5]),
      date: m[6]
    } : null;
  }

  for (const target of targets) {
    Logger.log('===== ' + target.venue + ' =====');

    try {
      const seedHtml = fetchHtml(target.cname);

      const entryLinks = [
        ...seedHtml.matchAll(
          /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi
        )
      ];

      const entry1 = entryLinks
        .map(m => m[1])
        .filter(cname => {
          const p = parse(cname);
          return p &&
            p.date === '20261122' &&
            p.race === 1 &&
            cname.substring(0, 17) ===
              target.cname.substring(0, 17);
        });

      const uniqueEntries = [...new Set(entry1)];

      Logger.log(
        '1R出馬表候補: ' + uniqueEntries.length
      );

      if (uniqueEntries.length !== 1) {
        throw new Error('1Rを一意に特定できない');
      }

      const entryCname = uniqueEntries[0];
      const entryHtml = fetchHtml(entryCname);
      const entryInfo = parse(entryCname);

      Logger.log('出馬表CNAME: ' + entryCname);
      Logger.log('出馬表identity: ' + entryInfo.identity);

      const resultMatches = [
        ...entryHtml.matchAll(
          /\/JRADB\/accessS\.html\?CNAME=(pw01sde[0-9A-Za-z/]+)/gi
        )
      ];

      const resultCnames = [
        ...new Set(resultMatches.map(m => m[1]))
      ];

      Logger.log(
        '結果リンク総数: ' + resultCnames.length
      );

      let exact = 0;

      for (const cname of resultCnames) {
        const p = parse(cname);
        if (!p) continue;

        if (p.date === '20261122' &&
            p.race === 1) {
          Logger.log('同日1R候補: ' + cname);
          Logger.log('結果identity: ' + p.identity);
        }

        if (p.identity === entryInfo.identity) {
          exact++;
          Logger.log('完全一致: ' + cname);
        }
      }

      Logger.log('完全一致数: ' + exact);

      if (resultCnames.length === 0) {
        Logger.log(
          '診断: 出馬表HTMLに個別結果リンクが存在しない'
        );
      } else if (exact === 0) {
        Logger.log(
          '診断: 結果リンクは存在するが照合条件が不一致'
        );
      } else {
        Logger.log(
          '診断: 結果リンクの抽出・照合に成功'
        );
      }

    } catch (e) {
      Logger.log('ERROR: ' + e.message);
    }
  }

  Logger.log('===== STEP 11.7 終了 =====');
}


function testThirdEyeV25Step118() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.8 =====');

  const targets = [
    {
      venue: '東京',
      cname: 'pw01dde0105202605050120261122/B2'
    },
    {
      venue: '京都',
      cname: 'pw01dde0108202605060120261122/03'
    }
  ];

  function parseCname(cname) {
    const m = cname.match(
      /^pw01(?:dde|sde)(\d{4})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/([0-9A-F]+)$/i
    );

    if (!m) return null;

    return {
      code: m[1],
      year: m[2],
      meeting: m[3],
      day: m[4],
      race: Number(m[5]),
      date: m[6],
      suffix: m[7],
      identity: m.slice(1, 7).join('-')
    };
  }

  for (const target of targets) {
    Logger.log('===== ' + target.venue + '1R =====');

    try {
      const url =
        'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
        target.cname;

      const res = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true
      });

      if (res.getResponseCode() !== 200) {
        throw new Error('HTTP ' + res.getResponseCode());
      }

      const html = res.getContentText('Shift_JIS');

      const titleMatch = html.match(
        /<title[^>]*>([\s\S]*?)<\/title>/i
      );

      const title = titleMatch
        ? titleMatch[1].replace(/<[^>]*>/g, '').trim()
        : '';

      if (!title.includes('出馬表') ||
          title.includes('パラメータエラー')) {
        throw new Error('ページ種別不一致: ' + title);
      }

      const targetInfo = parseCname(target.cname);

      const matches = [
        ...html.matchAll(
          /\/JRADB\/accessS\.html\?CNAME=(pw01sde[0-9A-Za-z/]+)/gi
        )
      ];

      const cnames = [
        ...new Set(matches.map(m => m[1]))
      ];

      Logger.log('結果リンク総数: ' + cnames.length);

      const groups = {};
      let parsed = 0;
      let sameDate = 0;
      let sameRace = 0;
      let exact = 0;

      for (const cname of cnames) {
        const info = parseCname(cname);

        if (!info) {
          Logger.log('解析不能: ' + cname);
          continue;
        }

        parsed++;

        const key = info.date + ' | ' + info.code;

        if (!groups[key]) groups[key] = [];
        groups[key].push(info.race);

        if (info.date === targetInfo.date) {
          sameDate++;

          if (info.race === targetInfo.race) {
            sameRace++;

            Logger.log(
              '同日同R候補: ' + cname
            );

            Logger.log(
              '候補identity: ' + info.identity
            );
          }
        }

        if (info.identity === targetInfo.identity) {
          exact++;
        }
      }

      Logger.log('===== リンク分類 =====');

      Object.keys(groups).sort().forEach(key => {
        Logger.log(
          key + ' | R=' +
          groups[key].sort((a, b) => a - b).join(',')
        );
      });

      Logger.log('===== 照合結果 =====');
      Logger.log('解析成功: ' + parsed);
      Logger.log('同日リンク: ' + sameDate);
      Logger.log('同日同Rリンク: ' + sameRace);
      Logger.log('完全一致: ' + exact);

      Logger.log('===== 結果リンク先頭5件 =====');

      cnames.slice(0, 5).forEach((cname, i) => {
        Logger.log((i + 1) + ': ' + cname);
      });

    } catch (e) {
      Logger.log('ERROR: ' + e.message);
    }
  }

  Logger.log('===== STEP 11.8 終了 =====');
}


function testThirdEyeV25Step119() {
  Logger.log('===== THIRD EYE v2.5 STEP 11.9 =====');

  const pages = [
    {
      label: '土曜・京都1R',
      seed: 'pw01dde1008202605051120261121/04',
      date: '20261121'
    },
    {
      label: '日曜・京都1R',
      cname: 'pw01dde0108202605060120261122/03',
      date: '20261122'
    }
  ];

  const base = 'https://www.jra.go.jp';

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchHtml(cname) {
    const res = UrlFetchApp.fetch(
      base + '/JRADB/accessD.html?CNAME=' + cname,
      { muteHttpExceptions: true }
    );

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');

    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    if (!title.includes('出馬表') ||
        title.includes('パラメータエラー')) {
      throw new Error('ページ種別NG: ' + title);
    }

    return html;
  }

  function identity(cname) {
    const m = cname.match(
      /^pw01(?:dde|sde)(\d{4})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/[0-9A-F]+$/i
    );

    return m ? m.slice(1, 7).join('-') : null;
  }

  for (const page of pages) {
    Logger.log('===== ' + page.label + ' =====');

    try {
      let cname = page.cname;

      if (!cname) {
        const seedHtml = fetchHtml(page.seed);

        const links = [
          ...seedHtml.matchAll(
            /\/JRADB\/accessD\.html\?CNAME=(pw01dde[0-9A-Za-z/]+)/gi
          )
        ].map(m => m[1]);

        const unique = [...new Set(links)];

        const matches = unique.filter(x =>
          x.includes(page.date) &&
          /^pw01dde1008/.test(x) &&
          identity(x) &&
          Number(x.match(
            /^pw01dde\d{4}\d{4}\d{2}\d{2}(\d{2})/
          )?.[1]) === 1
        );

        Logger.log('土曜1R候補数: ' + matches.length);

        if (matches.length !== 1) {
          throw new Error('土曜1Rを特定できない');
        }

        cname = matches[0];
      }

      Logger.log('出馬表CNAME: ' + cname);

      const html = fetchHtml(cname);
      const targetId = identity(cname);

      const resultLinks = [
        ...new Set(
          [...html.matchAll(
            /\/JRADB\/accessS\.html\?CNAME=(pw01sde[0-9A-Za-z/]+)/gi
          )].map(m => m[1])
        )
      ];

      const selfLinks = resultLinks.filter(x =>
        identity(x) === targetId
      );

      Logger.log('全結果リンク数: ' + resultLinks.length);
      Logger.log('同一レース結果リンク数: ' + selfLinks.length);

      selfLinks.forEach(x =>
        Logger.log('同一レース結果: ' + x)
      );

      // 「レース結果」という文字の周辺構造を確認
      const keyword = 'レース結果';
      let pos = -1;
      let count = 0;

      while (
        (pos = html.indexOf(keyword, pos + 1)) >= 0 &&
        count < 5
      ) {
        count++;

        const snippet = html.substring(
          Math.max(0, pos - 350),
          Math.min(html.length, pos + 200)
        );

        Logger.log(
          '結果ボタン周辺' + count + ': ' +
          clean(snippet).substring(0, 550)
        );
      }

      Logger.log('結果ボタン文字列数（最大5件表示）: ' + count);

      // 結果リンクを持つナビゲーションの有無
      const nav = html.match(
        /(?:accessS\.html|pw01sde)[\s\S]{0,120}/gi
      ) || [];

      Logger.log('結果URL周辺サンプル:');
      nav.slice(0, 3).forEach((s, i) =>
        Logger.log((i + 1) + ': ' + clean(s))
      );

    } catch (e) {
      Logger.log('ERROR: ' + e.message);
    }
  }

  Logger.log('===== STEP 11.9 終了 =====');
}


function testThirdEyeV25Step120() {
  Logger.log('===== THIRD EYE v2.5 STEP 12.0 =====');

  const targets = [
    {
      venue: '東京1R',
      cname: 'pw01dde0105202605050120261122/B2'
    },
    {
      venue: '京都1R',
      cname: 'pw01dde0108202605060120261122/03'
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  for (const target of targets) {
    Logger.log('===== ' + target.venue + ' =====');

    try {
      const url =
        'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
        target.cname;

      const res = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true
      });

      if (res.getResponseCode() !== 200) {
        throw new Error('HTTP ' + res.getResponseCode());
      }

      const html = res.getContentText('Shift_JIS');

      const titleMatch = html.match(
        /<title[^>]*>([\s\S]*?)<\/title>/i
      );

      const title = titleMatch
        ? clean(titleMatch[1])
        : '';

      Logger.log('ページタイトル: ' + title);

      if (!title.includes('出馬表') ||
          title.includes('パラメータエラー')) {
        throw new Error('出馬表ページではない');
      }

      const keywords = [
        '確定',
        '審議',
        '払戻金',
        '着順',
        'レース結果',
        '競走中止'
      ];

      for (const word of keywords) {
        const positions = [];
        let pos = -1;

        while ((pos = html.indexOf(word, pos + 1)) >= 0) {
          positions.push(pos);
        }

        Logger.log(
          word + ' | 出現回数=' + positions.length
        );

        // 最初の2件だけ、前後の文脈を表示
        positions.slice(0, 2).forEach((p, i) => {
          const context = clean(
            html.substring(
              Math.max(0, p - 180),
              Math.min(html.length, p + 180)
            )
          );

          Logger.log(
            '  文脈' + (i + 1) + ': ' +
            context.substring(0, 260)
          );
        });
      }

      // 同日結果リンクを全形式で探す
      const sameDayResultLinks = [
        ...html.matchAll(
          /\/JRADB\/accessS\.html\?CNAME=([^"'&\s<>]+)/gi
        )
      ]
        .map(m => m[1])
        .filter(cname => cname.includes('20261122'));

      const uniqueLinks = [
        ...new Set(sameDayResultLinks)
      ];

      Logger.log(
        '同日accessSリンク数: ' + uniqueLinks.length
      );

      uniqueLinks.slice(0, 10).forEach(cname => {
        Logger.log('同日リンク: ' + cname);
      });

      Logger.log(
        '診断: HTML内の表示とリンクを収集完了'
      );

    } catch (e) {
      Logger.log('ERROR: ' + e.message);
    }
  }

  Logger.log(
    '注意: キーワードの存在だけでは結果確定を証明しない'
  );
  Logger.log('===== STEP 12.0 終了 =====');
}


function testThirdEyeV25Step121() {
  Logger.log('===== THIRD EYE v2.5 STEP 12.1 =====');

  const base = 'https://www.jra.go.jp';
  const knownResult =
    'pw01sde1008202605050120261121/6E';

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parse(cname) {
    const m = cname.match(
      /^pw01sde(\d{4})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/([0-9A-F]+)$/i
    );

    if (!m) return null;

    return {
      code: m[1],
      race: Number(m[5]),
      date: m[6]
    };
  }

  try {
    const url = base +
      '/JRADB/accessS.html?CNAME=' + knownResult;

    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    Logger.log('HTTP: ' + res.getResponseCode());

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTPエラー');
    }

    const html = res.getContentText('Shift_JIS');

    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    Logger.log('タイトル: ' + title);

    if (!title.includes('レース結果') ||
        title.includes('パラメータエラー')) {
      throw new Error('結果ページではない');
    }

    const links = [
      ...new Set(
        [...html.matchAll(
          /\/JRADB\/accessS\.html\?CNAME=(pw01sde[0-9A-Za-z/]+)/gi
        )].map(m => m[1])
      )
    ];

    Logger.log('結果リンク総数: ' + links.length);

    const groups = {};
    const sunday = [];

    for (const cname of links) {
      const info = parse(cname);
      if (!info) continue;

      const key = info.date + ' | ' + info.code;

      if (!groups[key]) groups[key] = [];
      groups[key].push(info.race);

      if (info.date === '20261122') {
        sunday.push({ cname, info });
      }
    }

    Logger.log('===== 日付・開催コード別 =====');

    Object.keys(groups).sort().forEach(key => {
      Logger.log(
        key + ' | R=' +
        [...new Set(groups[key])]
          .sort((a, b) => a - b)
          .join(',')
      );
    });

    Logger.log('===== 日曜日の結果候補 =====');
    Logger.log('候補数: ' + sunday.length);

    sunday.forEach(x => {
      Logger.log(
        x.info.code + ' | ' +
        x.info.race + 'R | ' + x.cname
      );
    });

    Logger.log('===== 結果ページ内のナビゲーション =====');

    const keywords = [
      '11月22日',
      '2026年11月22日',
      '開催日',
      '次のレース',
      'レース結果'
    ];

    keywords.forEach(word => {
      const pos = html.indexOf(word);

      Logger.log(
        word + ': ' +
        (pos >= 0 ? '検出' : 'なし')
      );

      if (pos >= 0) {
        Logger.log(
          '文脈: ' + clean(
            html.substring(
              Math.max(0, pos - 150),
              Math.min(html.length, pos + 250)
            )
          ).substring(0, 300)
        );
      }
    });

    Logger.log('判定: 診断完了');

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 12.1 終了 =====');
}


function testThirdEyeV25Step122() {
  Logger.log('===== THIRD EYE v2.5 STEP 12.2 =====');

  const url =
    'https://www.jra.go.jp/JRADB/accessS.html?CNAME=' +
    'pw01sde1008202605050120261121/6E';

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  try {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');

    const title = (
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) ||
      ['', '']
    )[1];

    if (!clean(title).includes('レース結果')) {
      throw new Error('結果ページではない');
    }

    Logger.log('ページ取得: OK');
    Logger.log('HTML文字数: ' + html.length);

    // レース結果検索・日付切替に関連するリンクを抽出
    const actions = [
      ...html.matchAll(
        /doAction\s*\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/gi
      )
    ].map(m => ({
      path: m[1],
      cname: m[2]
    }));

    const unique = [
      ...new Map(
        actions.map(x => [x.path + '|' + x.cname, x])
      ).values()
    ];

    const relevant = unique.filter(x =>
      /\/JRADB\/access(?:S|SS|D|H|R)\.html/i.test(x.path)
    );

    Logger.log('===== JRA画面遷移 =====');
    Logger.log('doAction総数: ' + unique.length);
    Logger.log('関連画面遷移数: ' + relevant.length);

    relevant.slice(0, 35).forEach((x, i) => {
      Logger.log(
        (i + 1) + ' | ' + x.path +
        ' | ' + x.cname
      );
    });

    Logger.log('===== 日付選択関連 =====');

    const keywords = [
      '開催日選択',
      '開催日',
      '開催年月日',
      '日付',
      '20261122',
      '2026年11月22日',
      '11月22日',
      '過去のレース結果'
    ];

    for (const word of keywords) {
      const positions = [];
      let pos = -1;

      while (
        (pos = html.indexOf(word, pos + 1)) >= 0 &&
        positions.length < 3
      ) {
        positions.push(pos);
      }

      Logger.log(
        word + ' | 検出=' + positions.length
      );

      positions.forEach((p, i) => {
        Logger.log(
          '文脈' + (i + 1) + ': ' +
          clean(
            html.substring(
              Math.max(0, p - 250),
              Math.min(html.length, p + 300)
            )
          ).substring(0, 400)
        );
      });
    }

    Logger.log('===== HTMLフォーム =====');

    const forms = html.match(
      /<form\b[^>]*>/gi
    ) || [];

    Logger.log('フォーム数: ' + forms.length);

    forms.slice(0, 10).forEach((f, i) => {
      Logger.log(
        'FORM ' + (i + 1) + ': ' +
        clean(f).substring(0, 250)
      );
    });

    Logger.log('判定: 診断完了');

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 12.2 終了 =====');
}


function testThirdEyeV25Step123() {
  Logger.log('===== THIRD EYE v2.5 STEP 12.3 =====');

  const cname = 'pw01srl10082026050520261121/DD';
  const url = 'https://www.jra.go.jp/JRADB/accessS.html?CNAME=' + cname;

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  try {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    Logger.log('HTTP: ' + res.getResponseCode());

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTPエラー');
    }

    const html = res.getContentText('Shift_JIS');
    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch ? clean(titleMatch[1]) : '';

    Logger.log('タイトル: ' + title);
    Logger.log('HTML文字数: ' + html.length);

    if (title.includes('パラメータエラー')) {
      throw new Error('パラメータエラー');
    }

    const keywords = [
      '2026年11月21日',
      '2026年11月22日',
      '11月21日',
      '11月22日',
      '京都',
      '東京',
      'レース結果',
      '着順'
    ];

    Logger.log('===== ページ内容 =====');

    for (const word of keywords) {
      const pos = html.indexOf(word);

      Logger.log(
        word + ': ' + (pos >= 0 ? 'あり' : 'なし')
      );

      if (pos >= 0) {
        Logger.log(
          '文脈: ' +
          clean(
            html.substring(
              Math.max(0, pos - 160),
              Math.min(html.length, pos + 240)
            )
          ).substring(0, 300)
        );
      }
    }

    const matches = [
      ...html.matchAll(
        /\/JRADB\/accessS\.html\?CNAME=(pw01(?:sde|srl)[0-9A-Za-z/]+)/gi
      )
    ];

    const links = [
      ...new Set(matches.map(m => m[1]))
    ];

    Logger.log('===== 結果リンク =====');
    Logger.log('リンク総数: ' + links.length);

    links.slice(0, 30).forEach((link, i) => {
      Logger.log((i + 1) + ' | ' + link);
    });

    const sundayLinks = links.filter(x =>
      x.includes('20261122')
    );

    Logger.log('11月22日リンク数: ' + sundayLinks.length);

    sundayLinks.forEach(x =>
      Logger.log('日曜候補: ' + x)
    );

    const actions = [
      ...html.matchAll(
        /doAction\s*\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/gi
      )
    ];

    const related = [
      ...new Set(
        actions
          .filter(m => /accessS\.html/i.test(m[1]))
          .map(m => m[1] + ' | ' + m[2])
      )
    ];

    Logger.log('===== 画面遷移 =====');

    related.slice(0, 20).forEach((x, i) => {
      Logger.log((i + 1) + ' | ' + x);
    });

    Logger.log('判定: 診断完了');

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 12.3 終了 =====');
}


function testThirdEyeV25Step124() {
  Logger.log('===== THIRD EYE v2.5 STEP 12.4 =====');

  const url =
    'https://www.jra.go.jp/JRADB/accessS.html?CNAME=' +
    'pw01sde1008202605050120261121/6E';

  function compact(s) {
    return String(s)
      .replace(/\s+/g, ' ')
      .trim();
  }

  try {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTP ' + res.getResponseCode());
    }

    const html = res.getContentText('Shift_JIS');

    Logger.log('HTML取得: OK');

    // doAction関数の定義を探す
    Logger.log('===== doAction定義 =====');

    const patterns = [
      /function\s+doAction\s*\([^)]*\)\s*\{/gi,
      /doAction\s*=\s*function\s*\([^)]*\)\s*\{/gi,
      /(?:const|let|var)\s+doAction\s*=/gi
    ];

    let found = 0;

    patterns.forEach(pattern => {
      for (const match of html.matchAll(pattern)) {
        found++;

        Logger.log(
          '定義候補: ' +
          compact(
            html.substring(
              match.index,
              Math.min(html.length, match.index + 1800)
            )
          ).substring(0, 1500)
        );
      }
    });

    Logger.log('定義候補数: ' + found);

    // 外部JavaScriptファイルを確認
    Logger.log('===== 外部JS =====');

    const scripts = [
      ...html.matchAll(
        /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi
      )
    ].map(m => m[1]);

    Logger.log('外部JS数: ' + scripts.length);

    scripts
      .filter(x => /jra|db|common|main|action/i.test(x))
      .slice(0, 20)
      .forEach(x => Logger.log('JS: ' + x));

    // formの開始タグとinputを調査
    Logger.log('===== フォーム =====');

    const forms = [
      ...html.matchAll(
        /<form\b[^>]*>[\s\S]*?<\/form>/gi
      )
    ];

    Logger.log('フォーム数: ' + forms.length);

    forms.slice(0, 6).forEach((m, i) => {
      const form = m[0];

      const opening = (
        form.match(/<form\b[^>]*>/i) || ['']
      )[0];

      Logger.log(
        'FORM ' + (i + 1) +
        ' | ' + compact(opening).substring(0, 350)
      );

      const inputs = [
        ...form.matchAll(/<input\b[^>]*>/gi)
      ].map(x => x[0]);

      Logger.log('input数: ' + inputs.length);

      inputs.slice(0, 12).forEach(input => {
        Logger.log(
          'INPUT: ' + compact(input).substring(0, 300)
        );
      });
    });

    // 問題の画面遷移周辺
    Logger.log('===== pw01srl 周辺 =====');

    const key = 'pw01srl10082026050520261121/DD';
    const pos = html.indexOf(key);

    if (pos >= 0) {
      Logger.log(
        compact(
          html.substring(
            Math.max(0, pos - 500),
            Math.min(html.length, pos + 350)
          )
        ).substring(0, 800)
      );
    } else {
      Logger.log('対象パラメータなし');
    }

    Logger.log('判定: 診断完了');

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 12.4 終了 =====');
}


function testThirdEyeV25Step125() {
  Logger.log('===== THIRD EYE v2.5 STEP 12.5 =====');

  const url = 'https://www.jra.go.jp/JRADB/js/common2.js';

  try {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    Logger.log('HTTP: ' + res.getResponseCode());

    if (res.getResponseCode() !== 200) {
      throw new Error('JavaScript取得失敗');
    }

    const js = res.getContentText('Shift_JIS');

    Logger.log('JS文字数: ' + js.length);

    const patterns = [
      /function\s+doAction\s*\([^)]*\)\s*\{/gi,
      /doAction\s*=\s*function\s*\([^)]*\)\s*\{/gi,
      /(?:var|let|const)\s+doAction\s*=/gi
    ];

    let found = 0;

    for (const pattern of patterns) {
      for (const match of js.matchAll(pattern)) {
        found++;

        const start = match.index;
        const snippet = js.substring(
          start,
          Math.min(js.length, start + 2500)
        );

        Logger.log(
          '===== doAction定義候補 ' + found + ' ====='
        );
        Logger.log(snippet);
      }
    }

    Logger.log('doAction定義候補数: ' + found);

    const keywords = [
      'commForm01',
      'commFormMulti',
      'cname',
      '.submit()',
      '.action',
      'POST'
    ];

    Logger.log('===== 関連処理 =====');

    for (const word of keywords) {
      const pos = js.indexOf(word);

      Logger.log(
        word + ': ' + (pos >= 0 ? '検出' : 'なし')
      );

      if (pos >= 0) {
        Logger.log(
          js.substring(
            Math.max(0, pos - 300),
            Math.min(js.length, pos + 500)
          ).replace(/\s+/g, ' ').substring(0, 750)
        );
      }
    }

    Logger.log('判定: 診断完了');

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 12.5 終了 =====');
}


function testThirdEyeV25Step126() {
  Logger.log('===== THIRD EYE v2.5 STEP 12.6 =====');

  const base = 'https://www.jra.go.jp';

  const tests = [
    {
      label: '京都・レース選択',
      path: '/JRADB/accessS.html',
      cname: 'pw01srl10082026050520261121/DD'
    },
    {
      label: 'レース結果・開催選択',
      path: '/JRADB/accessS.html',
      cname: 'pw01sli00/AF'
    },
    {
      label: '京都1R・既知の結果',
      path: '/JRADB/accessS.html',
      cname: 'pw01sde1008202605050120261121/6E'
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function inspect(test, method) {
    const url = base + test.path;

    const options = {
      method: method,
      muteHttpExceptions: true,
      followRedirects: true
    };

    let requestUrl = url;

    if (method === 'post') {
      options.contentType =
        'application/x-www-form-urlencoded';
      options.payload = {
        cname: test.cname
      };
    } else {
      requestUrl += '?CNAME=' +
        encodeURIComponent(test.cname);
    }

    const response = UrlFetchApp.fetch(
      requestUrl,
      options
    );

    const html = response.getContentText('Shift_JIS');

    const titleMatch = html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    );

    const title = titleMatch
      ? clean(titleMatch[1])
      : '';

    const parameterError =
      title.includes('パラメータエラー');

    const valid =
      response.getResponseCode() === 200 &&
      !parameterError &&
      (
        title.includes('レース結果') ||
        title.includes('開催選択') ||
        title.includes('レース選択')
      );

    Logger.log(
      method.toUpperCase() +
      ' | HTTP=' + response.getResponseCode() +
      ' | TITLE=' + title +
      ' | 判定=' + (valid ? 'OK' : 'NG')
    );

    if (valid) {
      const text = clean(html);

      const dateLine = html.search(
        /class=["'][^"']*\bdate_line\b/i
      );

      if (dateLine >= 0) {
        Logger.log(
          '開催情報: ' +
          clean(
            html.substring(dateLine, dateLine + 900)
          ).substring(0, 180)
        );
      }

      const links = [
        ...new Set(
          [...html.matchAll(
            /\/JRADB\/accessS\.html\?CNAME=(pw01sde[0-9A-Za-z/]+)/gi
          )].map(m => m[1])
        )
      ];

      Logger.log(
        '個別結果リンク数: ' + links.length
      );

      const sunday = links.filter(x =>
        x.includes('20261122')
      );

      Logger.log(
        '11月22日結果リンク数: ' + sunday.length
      );

      sunday.slice(0, 10).forEach(x =>
        Logger.log('日曜結果候補: ' + x)
      );

      Logger.log(
        '本文先頭: ' + text.substring(0, 150)
      );
    }

    return valid;
  }

  let postSuccess = 0;

  for (const test of tests) {
    Logger.log('===== ' + test.label + ' =====');

    for (const method of ['get', 'post']) {
      try {
        const valid = inspect(test, method);

        if (method === 'post' && valid) {
          postSuccess++;
        }
      } catch (e) {
        Logger.log(
          method.toUpperCase() +
          ' | ERROR=' + e.message
        );
      }
    }
  }

  Logger.log('===== 集計 =====');
  Logger.log(
    'POST正常表示: ' + postSuccess +
    '/' + tests.length
  );

  Logger.log(
    '判定: ' +
    (postSuccess === tests.length
      ? 'POST方式の基本検証PASS'
      : '一部未成功・追加調査が必要')
  );

  Logger.log(
    '注意: 日曜日の結果確定・取得は未検証'
  );

  Logger.log('===== STEP 12.6 終了 =====');
}


function testThirdEyeV25Step127() {
  Logger.log('===== THIRD EYE v2.5 STEP 12.7 =====');

  const url = 'https://www.jra.go.jp/JRADB/accessS.html';
  const cname = 'pw01sli00/AF';

  function clean(s) {
    return String(s)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  try {
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/x-www-form-urlencoded',
      payload: { cname: cname },
      muteHttpExceptions: true
    });

    Logger.log('HTTP: ' + res.getResponseCode());

    if (res.getResponseCode() !== 200) {
      throw new Error('HTTPエラー');
    }

    const html = res.getContentText('Shift_JIS');

    const title = clean((
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      || ['', '']
    )[1]);

    Logger.log('タイトル: ' + title);
    Logger.log('HTML文字数: ' + html.length);

    if (!title.includes('レース結果 開催選択') ||
        title.includes('パラメータエラー')) {
      throw new Error('開催選択ページではない');
    }

    // POST画面遷移のパラメータを抽出
    const actions = [
      ...html.matchAll(
        /doAction\s*\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/gi
      )
    ].map(m => ({
      path: m[1],
      cname: m[2],
      position: m.index
    }));

    const unique = [
      ...new Map(
        actions.map(x => [
          x.path + '|' + x.cname, x
        ])
      ).values()
    ];

    Logger.log('===== 結果関連の画面遷移 =====');

    const resultActions = unique.filter(x =>
      /\/JRADB\/accessS\.html/i.test(x.path)
    );

    Logger.log('結果関連リンク数: ' + resultActions.length);

    resultActions.forEach((x, i) => {
      const context = clean(
        html.substring(
          Math.max(0, x.position - 160),
          Math.min(html.length, x.position + 300)
        )
      );

      Logger.log(
        (i + 1) + ' | ' + x.cname
      );
      Logger.log(
        '  文脈: ' + context.substring(0, 240)
      );
    });

    Logger.log('===== 11月22日の候補 =====');

    const sunday = resultActions.filter(x => {
      const context = clean(
        html.substring(
          Math.max(0, x.position - 300),
          Math.min(html.length, x.position + 350)
        )
      );

      return x.cname.includes('20261122') ||
        context.includes('11月22日') ||
        context.includes('11/22');
    });

    Logger.log('候補数: ' + sunday.length);

    sunday.forEach(x => {
      Logger.log(
        '候補: ' + x.path + ' | ' + x.cname
      );
    });

    Logger.log('===== 日付の表示確認 =====');

    const words = [
      '2026年11月22日',
      '11月22日',
      '11/22',
      '20261122',
      '11月21日',
      '11月23日'
    ];

    words.forEach(word => {
      const pos = html.indexOf(word);

      Logger.log(
        word + ': ' +
        (pos >= 0 ? 'あり' : 'なし')
      );

      if (pos >= 0) {
        Logger.log(
          '文脈: ' +
          clean(
            html.substring(
              Math.max(0, pos - 180),
              Math.min(html.length, pos + 260)
            )
          ).substring(0, 320)
        );
      }
    });

    Logger.log('判定: 診断完了');

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 12.7 終了 =====');
}


function testThirdEyeV25Step130() {
  Logger.log('===== THIRD EYE v2.5 STEP 13.0 =====');

  const BASE = 'https://www.jra.go.jp';
  const DATE = '20261121';
  const VENUE = '京都';
  const PROPERTY_KEY = 'THIRD_EYE_V25_SAT_20261121';

  const seedCname =
    'pw01dde1008202605051120261121/04';

  function clean(value) {
    return String(value)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeJockey(value) {
    return clean(value)
      .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
      .replace(/\s+/g, '');
  }

  function fetchPage(path, expectedTitle) {
    const url = path.startsWith('http')
      ? path
      : BASE + path;

    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + response.getResponseCode()
      );
    }

    const html = response.getContentText('Shift_JIS');

    const title = clean((
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      || ['', '']
    )[1]);

    if (!title.includes(expectedTitle)) {
      throw new Error('ページ種別不一致: ' + title);
    }

    return html;
  }

  function parseLink(link) {
    const cname = link.split('CNAME=')[1] || '';

    const match = cname.match(
      /^pw01(?:dde|sde)1(\d{3})(\d{4})(\d{2})(\d{2})(\d{2})(\d{8})\/([0-9A-F]+)$/i
    );

    if (!match) return null;

    return {
      venueCode: match[1],
      date: match[6],
      race: Number(match[5]),
      identity: match.slice(1, 7).join('-')
    };
  }

  function extractLinks(html, type) {
    const regex = type === 'entry'
      ? /\/JRADB\/accessD\.html\?CNAME=pw01dde[0-9A-Za-z/]+/gi
      : /\/JRADB\/accessS\.html\?CNAME=pw01sde[0-9A-Za-z/]+/gi;

    return [
      ...new Set(
        [...html.matchAll(regex)].map(m => m[0])
      )
    ];
  }

  try {
    const seedHtml = fetchPage(
      '/JRADB/accessD.html?CNAME=' + seedCname,
      '出馬表'
    );

    const entries = extractLinks(seedHtml, 'entry')
      .map(link => ({
        link: link,
        info: parseLink(link)
      }))
      .filter(x =>
        x.info &&
        x.info.venueCode === '008' &&
        x.info.date === DATE
      )
      .sort((a, b) => a.info.race - b.info.race);

    const raceNumbers = entries.map(x => x.info.race);

    const expected = Array.from(
      { length: 12 },
      (_, i) => i + 1
    );

    if (
      JSON.stringify(raceNumbers) !==
      JSON.stringify(expected)
    ) {
      throw new Error(
        '京都12RのURLに欠番・重複'
      );
    }

    const stats = {};
    const raceRecords = [];

    let totalRides = 0;
    let totalTop3 = 0;
    let totalCancelled = 0;

    for (const entry of entries) {
      const race = entry.info.race;

      const entryHtml = fetchPage(
        entry.link,
        '出馬表'
      );

      const resultLinks = extractLinks(
        entryHtml,
        'result'
      ).filter(link => {
        const info = parseLink(link);
        return info &&
          info.identity === entry.info.identity;
      });

      if (resultLinks.length !== 1) {
        throw new Error(
          '京都' + race + 'R 結果URL一致数=' +
          resultLinks.length
        );
      }

      const resultHtml = fetchPage(
        resultLinks[0],
        'レース結果'
      );

      // 開催場・日付・レース番号を再検証
      const dateIndex = resultHtml.search(
        /class=["'][^"']*\bdate_line\b/i
      );

      if (dateIndex < 0) {
        throw new Error(
          '京都' + race + 'R 開催情報なし'
        );
      }

      const dateArea = clean(
        resultHtml.substring(
          dateIndex,
          dateIndex + 1200
        )
      );

      if (
        !dateArea.includes('2026年11月21日') ||
        !/\d+回京都\d+日/.test(dateArea)
      ) {
        throw new Error(
          '京都' + race + 'R 開催情報不一致'
        );
      }

      const rows = resultHtml.match(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
      ) || [];

      const rides = [];
      const horseNumbers = new Set();

      let cancelled = 0;

      for (const row of rows) {
        const cells = [
          ...row.matchAll(
            /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
          )
        ].map(m => clean(m[1]));

        if (cells.length < 7) continue;

        const rank = cells[0];
        const number = cells[2];
        const horse = cells[3];
        const jockey = normalizeJockey(cells[6]);

        if (!/^\d{1,2}$/.test(number)) continue;

        if (!/^\d+$|取消|除外|中止/.test(rank)) {
          continue;
        }

        if (horseNumbers.has(number)) {
          throw new Error(
            '京都' + race + 'R 馬番重複: ' + number
          );
        }

        horseNumbers.add(number);

        if (/取消|除外/.test(rank)) {
          cancelled++;
          continue;
        }

        const finished = /^\d+$/.test(rank);
        const stopped = /中止/.test(rank);

        if (!finished && !stopped) {
          throw new Error(
            '京都' + race + 'R 未対応着順: ' + rank
          );
        }

        if (!horse || !jockey) {
          throw new Error(
            '京都' + race + 'R 馬名・騎手名欠落'
          );
        }

        rides.push({
          jockey: jockey,
          top3: finished && Number(rank) <= 3
        });
      }

      const top3Count = rides.filter(
        x => x.top3
      ).length;

      if (
        rides.length === 0 ||
        top3Count !== 3
      ) {
        throw new Error(
          '京都' + race + 'R 着順整合性エラー'
        );
      }

      for (const ride of rides) {
        if (!stats[ride.jockey]) {
          stats[ride.jockey] = {
            rides: 0,
            top3: 0
          };
        }

        stats[ride.jockey].rides++;

        if (ride.top3) {
          stats[ride.jockey].top3++;
        }
      }

      totalRides += rides.length;
      totalTop3 += top3Count;
      totalCancelled += cancelled;

      raceRecords.push({
        race: race,
        rides: rides.length,
        top3: top3Count,
        cancelled: cancelled
      });

      Logger.log(
        '京都' + race + 'R | OK' +
        ' | 騎乗=' + rides.length +
        ' | 3着以内=' + top3Count +
        ' | 取消除外=' + cancelled
      );
    }

    if (
      raceRecords.length !== 12 ||
      totalTop3 !== 36
    ) {
      throw new Error(
        '全12Rの集計整合性エラー'
      );
    }

    // STEP 9.3で確認済みの基準値と照合
    if (
      totalRides !== 161 ||
      totalCancelled !== 3
    ) {
      throw new Error(
        '基準値不一致: 騎乗=' + totalRides +
        ' 取消除外=' + totalCancelled
      );
    }

    const ranking = Object.entries(stats)
      .map(([name, data]) => ({
        name: name,
        rides: data.rides,
        top3: data.top3,
        rate: data.top3 / data.rides
      }))
      .sort((a, b) =>
        b.rate - a.rate ||
        b.rides - a.rides ||
        a.name.localeCompare(b.name, 'ja')
      );

    const snapshot = {
      version: '2.5',
      type: 'SATURDAY_CONFIRMED',
      date: DATE,
      venues: [VENUE],
      collectedAt: new Date().toISOString(),
      completedRaces: 12,
      totalRides: totalRides,
      totalTop3: totalTop3,
      totalCancelled: totalCancelled,
      jockeyCount: ranking.length,
      races: raceRecords,
      jockeys: stats
    };

    // 全検証成功後にのみ保存
    PropertiesService
      .getScriptProperties()
      .setProperty(
        PROPERTY_KEY,
        JSON.stringify(snapshot)
      );

    // 保存内容を読み戻して確認
    const saved = JSON.parse(
      PropertiesService
        .getScriptProperties()
        .getProperty(PROPERTY_KEY)
    );

    if (
      saved.completedRaces !== 12 ||
      saved.totalRides !== 161 ||
      saved.totalTop3 !== 36 ||
      saved.totalCancelled !== 3
    ) {
      throw new Error('保存データの検証失敗');
    }

    Logger.log('===== 保存結果 =====');
    Logger.log('保存キー: ' + PROPERTY_KEY);
    Logger.log('保存日時: ' + saved.collectedAt);
    Logger.log('開催場: ' + saved.venues.join(','));
    Logger.log('取得レース: ' + saved.completedRaces);
    Logger.log('総騎乗数: ' + saved.totalRides);
    Logger.log('3着以内: ' + saved.totalTop3);
    Logger.log('取消・除外: ' + saved.totalCancelled);
    Logger.log('集計騎手数: ' + saved.jockeyCount);

    Logger.log('===== 騎手ランキング TOP 10 =====');

    ranking.slice(0, 10).forEach((x, i) => {
      Logger.log(
        (i + 1) + '位 | ' +
        x.name +
        ' | ' + x.rides + '騎乗' +
        ' | 3着以内=' + x.top3 +
        ' | 複勝率=' +
        (x.rate * 100).toFixed(1) + '%'
      );
    });

    Logger.log('判定: PASS・保存完了');

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL・今回の保存処理は未実施または未完了');
  }

  Logger.log('===== STEP 13.0 終了 =====');
}


function testThirdEyeV25Step131() {
  Logger.log('===== THIRD EYE v2.5 STEP 13.1 =====');

  const KEY = 'THIRD_EYE_V25_SAT_20261121';
  const BASE = 'https://www.jra.go.jp/JRADB/accessD.html?CNAME=';

  const targets = [
    {
      venue: '東京',
      race: 11,
      cname: 'pw01dde0105202605051120261122/04',
      expected: 16
    },
    {
      venue: '京都',
      race: 11,
      cname: 'pw01dde0108202605061120261122/55',
      expected: 18
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalize(s) {
    return clean(s)
      .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
      .replace(/\s+/g, '');
  }

  try {
    const raw = PropertiesService
      .getScriptProperties()
      .getProperty(KEY);

    if (!raw) {
      throw new Error('土曜保存データが存在しない');
    }

    const saved = JSON.parse(raw);

    if (
      saved.date !== '20261121' ||
      saved.completedRaces !== 12 ||
      saved.totalRides !== 161 ||
      saved.totalTop3 !== 36 ||
      saved.totalCancelled !== 3 ||
      !saved.jockeys ||
      JSON.stringify(saved.venues) !==
        JSON.stringify(['京都'])
    ) {
      throw new Error('保存データの整合性エラー');
    }

    Logger.log('土曜データ読込: PASS');
    Logger.log('保存日時: ' + saved.collectedAt);
    Logger.log('集計騎手数: ' + saved.jockeyCount);

    for (const target of targets) {
      Logger.log(
        '===== ' + target.venue + target.race + 'R ====='
      );

      const response = UrlFetchApp.fetch(
        BASE + target.cname,
        { muteHttpExceptions: true }
      );

      if (response.getResponseCode() !== 200) {
        throw new Error(
          target.venue + ' HTTP=' +
          response.getResponseCode()
        );
      }

      const html = response.getContentText('Shift_JIS');

      const title = clean((
        html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
        || ['', '']
      )[1]);

      if (!title.includes('出馬表')) {
        throw new Error(
          target.venue + ' ページ種別不一致'
        );
      }

      const dateIndex = html.search(
        /class=["'][^"']*\bdate_line\b/i
      );

      if (dateIndex < 0) {
        throw new Error('開催情報なし');
      }

      const dateArea = clean(
        html.substring(dateIndex, dateIndex + 1200)
      );

      if (
        !dateArea.includes('2026年11月22日') ||
        !new RegExp(
          '\\d+回' + target.venue + '\\d+日'
        ).test(dateArea)
      ) {
        throw new Error('開催日・開催場不一致');
      }

      const rows = html.match(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
      ) || [];

      const entrants = [];
      const seenNumbers = new Set();

      for (const row of rows) {
        const cells = [
          ...row.matchAll(
            /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
          )
        ].map(m => ({
          raw: m[1],
          text: clean(m[1])
        }));

        if (cells.length < 8) continue;

        const number = cells[1].text;
        if (!/^\d{1,2}$/.test(number)) continue;

        const jockeyMatch = cells[3].raw.match(
          /<p\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
        );

        if (!jockeyMatch) {
          throw new Error(
            target.venue + ' 馬番' + number +
            ' 騎手要素なし'
          );
        }

        const jockey = normalize(jockeyMatch[1]);

        const nameMatch = cells[2].raw.match(
          /<[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i
        );

        const horse = nameMatch
          ? clean(nameMatch[1])
          : clean(cells[2].raw).split(' ')[0];

        if (!jockey || !horse) {
          throw new Error('馬名・騎手名欠落');
        }

        if (seenNumbers.has(number)) {
          throw new Error('馬番重複: ' + number);
        }

        seenNumbers.add(number);

        const record = saved.jockeys[jockey] || {
          rides: 0,
          top3: 0
        };

        entrants.push({
          number: Number(number),
          horse: horse,
          jockey: jockey,
          rides: record.rides,
          top3: record.top3,
          rate: record.rides > 0
            ? record.top3 / record.rides
            : null
        });
      }

      if (entrants.length !== target.expected) {
        throw new Error(
          target.venue +
          ' 出走馬数不一致: ' +
          entrants.length +
          '/' + target.expected
        );
      }

      // 土曜騎乗実績がある騎手のみ順位付け
      const ranked = entrants
        .filter(x => x.rides > 0)
        .sort((a, b) =>
          b.rate - a.rate ||
          b.rides - a.rides ||
          a.jockey.localeCompare(b.jockey, 'ja')
        );

      const noData = entrants.filter(x =>
        x.rides === 0
      );

      Logger.log(
        '出走馬数: ' + entrants.length
      );
      Logger.log(
        '土曜実績あり: ' + ranked.length
      );
      Logger.log(
        '土曜実績なし: ' + noData.length
      );

      Logger.log('===== 暫定BOOST TOP 3 =====');

      ranked.slice(0, 3).forEach((x, i) => {
        Logger.log(
          '+' + (3 - i) + '点' +
          ' | 馬番' + x.number +
          ' | ' + x.horse +
          ' | ' + x.jockey +
          ' | ' + x.top3 + '/' + x.rides +
          ' | ' + (x.rate * 100).toFixed(1) + '%'
        );
      });

      Logger.log('===== 土曜実績なし =====');

      noData.forEach(x => {
        Logger.log(
          '馬番' + x.number +
          ' | ' + x.horse +
          ' | ' + x.jockey +
          ' | 未評価'
        );
      });

      Logger.log(
        target.venue + ' 判定: 暫定計算PASS'
      );
    }

    Logger.log('===== 総合判定 =====');
    Logger.log('PASS・土曜データによる暫定BOOST計算完了');
    Logger.log('注意: 本番BOOST未確定');
    Logger.log('注意: 日曜確定結果は未反映');
    Logger.log('注意: スクリプトプロパティ変更なし');

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 13.1 終了 =====');
}


function testThirdEyeV25Step1311() {
  Logger.log('===== THIRD EYE v2.5 STEP 13.1.1 =====');

  const url =
    'https://www.jra.go.jp/JRADB/accessD.html?CNAME=' +
    'pw01dde0105202605051120261122/04';

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  try {
    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + response.getResponseCode()
      );
    }

    const html = response.getContentText('Shift_JIS');

    const rows = html.match(
      /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
    ) || [];

    let count = 0;
    let missingHorse = 0;
    let missingJockey = 0;

    for (const row of rows) {
      const cells = [
        ...row.matchAll(
          /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
        )
      ].map(m => ({
        raw: m[1],
        text: clean(m[1])
      }));

      if (cells.length < 8) continue;

      const number = cells[1].text;

      if (!/^\d{1,2}$/.test(number)) continue;

      count++;

      const horseHtml = cells[2].raw;
      const jockeyHtml = cells[3].raw;

      const nameMatch = horseHtml.match(
        /<[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i
      );

      const jockeyMatch = jockeyHtml.match(
        /<p\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
      );

      const horse = nameMatch
        ? clean(nameMatch[1])
        : '';

      const jockey = jockeyMatch
        ? clean(jockeyMatch[1])
        : '';

      if (!horse) missingHorse++;
      if (!jockey) missingJockey++;

      Logger.log(
        '馬番' + number +
        ' | 馬名=' + (horse || '取得失敗') +
        ' | 騎手=' + (jockey || '取得失敗')
      );

      if (!horse || !jockey) {
        Logger.log(
          '馬名セル構造: ' +
          horseHtml
            .replace(/<img\b[^>]*>/gi, '[IMG]')
            .replace(/\s+/g, ' ')
            .substring(0, 500)
        );

        Logger.log(
          '騎手セル構造: ' +
          jockeyHtml
            .replace(/<img\b[^>]*>/gi, '[IMG]')
            .replace(/\s+/g, ' ')
            .substring(0, 350)
        );
      }
    }

    Logger.log('===== 集計 =====');
    Logger.log('検出頭数: ' + count);
    Logger.log('馬名取得失敗: ' + missingHorse);
    Logger.log('騎手取得失敗: ' + missingJockey);

    Logger.log(
      '判定: ' +
      (count === 16 &&
       missingHorse === 0 &&
       missingJockey === 0
        ? 'PASS'
        : '抽出処理の修正が必要')
    );

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 13.1.1 終了 =====');
}


function testThirdEyeV25Step1312() {
  Logger.log('===== THIRD EYE v2.5 STEP 13.1.2 =====');

  const KEY = 'THIRD_EYE_V25_SAT_20261121';
  const BASE = 'https://www.jra.go.jp/JRADB/accessD.html?CNAME=';

  const targets = [
    {
      venue: '東京',
      cname: 'pw01dde0105202605051120261122/04',
      expected: 16
    },
    {
      venue: '京都',
      cname: 'pw01dde0108202605061120261122/55',
      expected: 18
    }
  ];

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalize(s) {
    return clean(s)
      .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
      .replace(/\s+/g, '');
  }

  try {
    const raw = PropertiesService
      .getScriptProperties()
      .getProperty(KEY);

    if (!raw) {
      throw new Error('土曜保存データなし');
    }

    const saved = JSON.parse(raw);

    if (
      saved.date !== '20261121' ||
      saved.completedRaces !== 12 ||
      saved.totalRides !== 161 ||
      saved.totalTop3 !== 36 ||
      saved.totalCancelled !== 3 ||
      JSON.stringify(saved.venues) !==
        JSON.stringify(['京都']) ||
      !saved.jockeys
    ) {
      throw new Error('土曜保存データの整合性エラー');
    }

    Logger.log('土曜保存データ: PASS');

    let completed = 0;

    for (const target of targets) {
      Logger.log('===== ' + target.venue + '11R =====');

      const response = UrlFetchApp.fetch(
        BASE + target.cname,
        { muteHttpExceptions: true }
      );

      if (response.getResponseCode() !== 200) {
        throw new Error(
          target.venue + ' HTTPエラー'
        );
      }

      const html = response.getContentText('Shift_JIS');

      const title = clean((
        html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
        || ['', '']
      )[1]);

      if (!title.includes('出馬表')) {
        throw new Error('ページ種別不一致: ' + title);
      }

      const dateIndex = html.search(
        /class=["'][^"']*\bdate_line\b/i
      );

      if (dateIndex < 0) {
        throw new Error('開催情報なし');
      }

      const dateArea = clean(
        html.substring(dateIndex, dateIndex + 1200)
      );

      if (
        !dateArea.includes('2026年11月22日') ||
        !new RegExp(
          '\\d+回' + target.venue + '\\d+日'
        ).test(dateArea)
      ) {
        throw new Error(
          target.venue + ' 開催日・開催場不一致'
        );
      }

      const rows = html.match(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
      ) || [];

      const entrants = [];
      const seen = new Set();

      for (const row of rows) {
        const cells = [
          ...row.matchAll(
            /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
          )
        ].map(m => ({
          raw: m[1],
          text: clean(m[1])
        }));

        if (cells.length < 8) continue;

        const number = cells[1].text;

        if (!/^\d{1,2}$/.test(number)) continue;

        const horseCell = cells[2].raw;
        const jockeyCell = cells[3].raw;

        // 修正点：馬名リンクを直接抽出する
        const nameMatch = horseCell.match(
          /<div\b[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i
        );

        const jockeyMatch = jockeyCell.match(
          /<p\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
        );

        const horse = nameMatch
          ? clean(nameMatch[1])
          : '';

        const jockey = jockeyMatch
          ? normalize(jockeyMatch[1])
          : '';

        if (!horse || !jockey) {
          throw new Error(
            target.venue +
            ' 馬番' + number +
            ' | 馬名=' + (horse || '欠落') +
            ' | 騎手=' + (jockey || '欠落')
          );
        }

        if (seen.has(number)) {
          throw new Error(
            target.venue + ' 馬番重複: ' + number
          );
        }

        seen.add(number);

        const stat = saved.jockeys[jockey] || {
          rides: 0,
          top3: 0
        };

        entrants.push({
          number: Number(number),
          horse: horse,
          jockey: jockey,
          rides: stat.rides,
          top3: stat.top3,
          rate: stat.rides > 0
            ? stat.top3 / stat.rides
            : null
        });
      }

      if (entrants.length !== target.expected) {
        throw new Error(
          target.venue + ' 頭数不一致: ' +
          entrants.length + '/' + target.expected
        );
      }

      const ranked = entrants
        .filter(x => x.rides > 0)
        .sort((a, b) =>
          b.rate - a.rate ||
          b.rides - a.rides ||
          a.jockey.localeCompare(b.jockey, 'ja')
        );

      const noData = entrants.filter(
        x => x.rides === 0
      );

      Logger.log('出走馬数: ' + entrants.length);
      Logger.log('土曜実績あり: ' + ranked.length);
      Logger.log('土曜実績なし: ' + noData.length);

      Logger.log('===== 暫定BOOST TOP 3 =====');

      ranked.slice(0, 3).forEach((x, i) => {
        Logger.log(
          '+' + (3 - i) + '点' +
          ' | 馬番' + x.number +
          ' | ' + x.horse +
          ' | ' + x.jockey +
          ' | ' + x.top3 + '/' + x.rides +
          ' | ' + (x.rate * 100).toFixed(1) + '%'
        );
      });

      Logger.log('===== 土曜実績なし =====');

      noData.forEach(x => {
        Logger.log(
          '馬番' + x.number +
          ' | ' + x.horse +
          ' | ' + x.jockey +
          ' | 未評価'
        );
      });

      completed++;

      Logger.log(
        target.venue + '11R: 暫定計算PASS'
      );
    }

    Logger.log('===== 総合判定 =====');

    Logger.log(
      '対象レース成功: ' + completed + '/2'
    );

    Logger.log(
      '判定: ' +
      (completed === 2
        ? 'PASS'
        : 'FAIL')
    );

    Logger.log(
      '注意: 土曜日のみの暫定BOOST'
    );

    Logger.log(
      '注意: 日曜日の結果は未反映'
    );

    Logger.log(
      '注意: 保存データ変更なし'
    );

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 13.1.2 終了 =====');
}


function testThirdEyeV25Step132() {
  Logger.log('===== THIRD EYE v2.5 STEP 13.2 =====');

  const TZ = 'Asia/Tokyo';
  const now = new Date();
  const today = Utilities.formatDate(now, TZ, 'yyyyMMdd');
  const time = Utilities.formatDate(now, TZ, 'HH:mm:ss');

  Logger.log('日本時間: ' + today + ' ' + time);

  const targets = [
    { venue: '東京', firstRace: '09:50', mainRace: '15:20' },
    { venue: '京都', firstRace: '10:05', mainRace: '15:40' }
  ];

  if (today !== '20261122') {
    Logger.log('対象日外: 2026年11月22日専用テスト');
    Logger.log('===== STEP 13.2 終了 =====');
    return;
  }

  const minutes = Number(time.slice(0, 2)) * 60 +
                  Number(time.slice(3, 5));

  targets.forEach(t => {
    const first = Number(t.firstRace.slice(0, 2)) * 60 +
                  Number(t.firstRace.slice(3, 5));

    const main = Number(t.mainRace.slice(0, 2)) * 60 +
                 Number(t.mainRace.slice(3, 5));

    Logger.log('===== ' + t.venue + ' =====');

    if (minutes < first) {
      Logger.log('状態: 第1レース発走前');
      Logger.log('日曜結果取得: 待機');
    } else if (minutes >= main) {
      Logger.log('状態: メインレース発走予定時刻以降');
      Logger.log('注意: 確定済み結果のみ使用可能');
    } else {
      Logger.log('状態: 開催時間帯');
      Logger.log('結果取得候補: メイン以前のレース');
      Logger.log('注意: 発走済みでも結果確定とは限らない');
    }
  });

  Logger.log('土曜保存データ: 変更なし');
  Logger.log('日曜結果データ: 変更なし');
  Logger.log('判定: 時刻ゲート診断完了');
  Logger.log('===== STEP 13.2 終了 =====');
}


function testThirdEyeV25Step133() {
  Logger.log('===== THIRD EYE v2.5 STEP 13.3 =====');

  const TZ = 'Asia/Tokyo';
  const now = new Date();
  const date = Utilities.formatDate(now, TZ, 'yyyyMMdd');
  const time = Utilities.formatDate(now, TZ, 'HH:mm:ss');
  const currentMinutes =
    Number(time.slice(0, 2)) * 60 +
    Number(time.slice(3, 5));

  const targets = [
    { name: '東京', code: '005', start: '09:50' },
    { name: '京都', code: '008', start: '10:05' }
  ];

  Logger.log('日本時間: ' + date + ' ' + time);

  if (date !== '20261122') {
    Logger.log('対象日外・通信なし');
    Logger.log('===== STEP 13.3 終了 =====');
    return;
  }

  const eligible = targets.filter(t => {
    const startMinutes =
      Number(t.start.slice(0, 2)) * 60 +
      Number(t.start.slice(3, 5));

    return currentMinutes >= startMinutes;
  });

  if (eligible.length === 0) {
    Logger.log('東京・京都とも第1レース発走前');
    Logger.log('JRA結果ページへの通信: 実施しない');
    Logger.log('判定: WAIT');
    Logger.log('===== STEP 13.3 終了 =====');
    return;
  }

  function clean(s) {
    return String(s)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  try {
    const response = UrlFetchApp.fetch(
      'https://www.jra.go.jp/JRADB/accessS.html',
      {
        method: 'post',
        contentType: 'application/x-www-form-urlencoded',
        payload: { cname: 'pw01sli00/AF' },
        muteHttpExceptions: true
      }
    );

    if (response.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + response.getResponseCode()
      );
    }

    const html = response.getContentText('Shift_JIS');

    const title = clean((
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      || ['', '']
    )[1]);

    if (!title.includes('レース結果 開催選択')) {
      throw new Error('ページ種別不一致: ' + title);
    }

    const actions = [
      ...html.matchAll(
        /doAction\s*\(\s*['"]\/JRADB\/accessS\.html['"]\s*,\s*['"]([^'"]+)['"]/gi
      )
    ].map(m => m[1]);

    const unique = [...new Set(actions)];

    Logger.log('結果開催選択ページ: OK');

    for (const target of eligible) {
      const matches = unique.filter(cname => {
        const m = cname.match(
          /^pw01srl1(\d{3})\d{4}\d{2}\d{2}(\d{8})\/[0-9A-F]+$/i
        );

        return m &&
          m[1] === target.code &&
          m[2] === '20261122';
      });

      Logger.log('===== ' + target.name + ' =====');
      Logger.log(
        '11月22日開催リンク数: ' + matches.length
      );

      if (matches.length === 1) {
        Logger.log('状態: 結果開催ページ掲載あり');
        Logger.log('CNAME: ' + matches[0]);
        Logger.log('注意: 個別レースの確定は未確認');
      } else if (matches.length === 0) {
        Logger.log('状態: 結果開催ページ未掲載');
        Logger.log('判定: WAIT');
      } else {
        Logger.log('状態: 開催リンク重複');
        Logger.log('判定: ERROR');
      }
    }

    Logger.log('保存済み土曜データ: 変更なし');
    Logger.log('日曜結果データ: 変更なし');
    Logger.log('判定: 掲載状況の確認完了');

  } catch (e) {
    Logger.log('ERROR: ' + e.message);
    Logger.log('判定: FAIL');
  }

  Logger.log('===== STEP 13.3 終了 =====');
}
