
function testThirdEyeV24() {
  const targetDate = '20261115';

  Logger.log('===== THIRD EYE v2.4 接続テスト =====');
  Logger.log('対象日: ' + targetDate);

  const urls = [
    'https://www.jra.go.jp/',
    'https://www.jra.go.jp/JRADB/accessS.html'
  ];

  urls.forEach(url => {
    try {
      const response = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true,
        followRedirects: true
      });

      Logger.log('URL: ' + url);
      Logger.log('HTTP: ' + response.getResponseCode());
      Logger.log('取得文字数: ' + response.getContentText().length);
    } catch (e) {
      Logger.log('取得エラー: ' + String(e));
    }
  });

  Logger.log('===== v2.4 接続テスト終了 =====');
}

function testThirdEyeV24Links() {
  const url = 'https://www.jra.go.jp/';
  const response = UrlFetchApp.fetch(url);
  const html = response.getContentText('UTF-8');

  Logger.log('===== THIRD EYE v2.4 リンク調査 =====');

  const regex = /href\s*=\s*["']([^"']+)["']/gi;
  const links = new Set();
  let match;

  while ((match = regex.exec(html)) !== null) {
    const link = match[1];

    if (/kaisai|calendar|schedule|race|JRADB/i.test(link)) {
      links.add(link);
    }
  }

  Logger.log('関連リンク数: ' + links.size);

  [...links].slice(0, 30).forEach((link, i) => {
    Logger.log((i + 1) + ': ' + link);
  });

  Logger.log('===== リンク調査終了 =====');
}

function testThirdEyeV24Schedule() {
  const url = 'https://www.jra.go.jp/ticket/schedule/schedule.html';

  Logger.log('===== THIRD EYE v2.4 日程ページ調査 =====');

  try {
    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true,
      followRedirects: true
    });

    const status = response.getResponseCode();
const html = response.getContentText('Shift_JIS');

    Logger.log('HTTP: ' + status);
    Logger.log('取得文字数: ' + html.length);

    const keywords = [
      '2026',
      '11月',
      '東京',
      '中山',
      '京都',
      '阪神',
      '開催'
    ];

    keywords.forEach(word => {
      Logger.log(
        word + ': ' +
        (html.includes(word) ? 'あり' : 'なし')
      );
    });

    Logger.log(
      'ページタイトル: ' +
      ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [,'不明'])[1])
    );

  } catch (e) {
    Logger.log('エラー: ' + String(e));
  }

  Logger.log('===== 調査終了 =====');
}

function testThirdEyeV24Venues() {
  // ★ここを変更すれば別の日もテスト可能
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

  Logger.log('===== THIRD EYE v2.4 開催判定 =====');
  Logger.log('対象日: ' + targetDate);
  Logger.log('URL: ' + url);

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

  // HTMLタグを取り除いて本文を抽出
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
  Logger.log('対象開催場: ' +
    found.map(v => v.name).join(', '));

  Logger.log('===== v2.4 判定テスト終了 =====');
}
