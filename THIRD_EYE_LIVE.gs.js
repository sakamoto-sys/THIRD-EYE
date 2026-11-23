
/**
 * THIRD EYE LIVE - scoring and ticket engine
 * 既存の関数・保存データを変更しない独立テスト
 */

function thirdEyeLiveOddsPoints(odds) {
  if (!Number.isFinite(odds) || odds < 1) {
    throw new Error('単勝オッズが不正です');
  }
  if (odds < 3) return 7;
  if (odds < 5) return 6;
  if (odds < 8) return 5;
  if (odds < 12) return 4;
  if (odds < 20) return 3;
  if (odds < 50) return 1.5;
  return 0.5;
}


function thirdEyeLiveScore(horse) {
  if (!horse || typeof horse !== 'object') {
    throw new Error('馬データが不正');
  }

  const required = [
    'odds',
    'popularity',
    'biasPoints',
    'riderPoints',
    'jockeyBoost'
  ];

  required.forEach(function(key) {
    if (!Number.isFinite(horse[key])) {
      throw new Error(
        (horse.name || '馬') + ': ' + key + ' が未確定'
      );
    }
  });

  if (horse.odds < 1) {
    throw new Error('単勝オッズが不正');
  }

  if (!Number.isInteger(horse.popularity) ||
      horse.popularity < 1) {
    throw new Error('人気順位が不正');
  }

  if (horse.biasPoints < 0.5 ||
      horse.biasPoints > 2) {
    throw new Error('馬場適性点が範囲外');
  }

  if (horse.riderPoints < 0 ||
      horse.riderPoints > 2) {
    throw new Error('騎手基礎点が範囲外');
  }

  if (![0, 2, 3, 5].includes(horse.jockeyBoost)) {
    throw new Error('騎手BOOSTが不正');
  }

  const oddsPoints =
    thirdEyeLiveOddsPoints(horse.odds);

  const excessPenalty =
    horse.popularity <= 3 ? 0.5 : 0;

  return {
    ...horse,
    oddsPoints,
    excessPenalty,
    score:
      oddsPoints +
      horse.biasPoints +
      horse.riderPoints +
      horse.jockeyBoost -
      excessPenalty
  };
}


function thirdEyeLiveTickets(axis, second, third) {
  const tickets = new Map();

  second.forEach(a => {
    third.forEach(b => {
      const numbers = [axis, a, b];

      if (new Set(numbers).size !== 3) return;

      const sorted = numbers.slice().sort((x, y) => x - y);
      tickets.set(sorted.join('-'), sorted);
    });
  });

  return [...tickets.values()].sort((a, b) =>
    a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
  );
}

function testThirdEyeLiveEngine() {
  Logger.log('===== THIRD EYE LIVE ENGINE TEST =====');

  // 計算検証用の架空データ。本番予想ではない。
  const sample = {
    name: 'テスト馬',
    odds: 6.5,
    popularity: 3,
    biasPoints: 1.5,
    riderPoints: 2,
    jockeyBoost: 3
  };

  const scored = thirdEyeLiveScore(sample);

  Logger.log('オッズ点: ' + scored.oddsPoints);
  Logger.log('総合点: ' + scored.score);

  const tickets = thirdEyeLiveTickets(
    7,
    [9, 11, 16],
    [1, 6, 9, 10, 11, 12, 13, 14, 15, 16, 18]
  );

  Logger.log('買い目数: ' + tickets.length);
  Logger.log('投資額: ' + tickets.length * 500 + '円');
  Logger.log('買い目: ' + tickets.map(
    t => t.join('-')
  ).join(', '));

  if (scored.score !== 11) {
    throw new Error('スコア計算不一致');
  }

  if (tickets.length !== 27) {
    throw new Error('買い目数不一致');
  }

  Logger.log('判定: PASS');
}


function testThirdEyeLiveLineConnection() {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('LINE_CHANNEL_ACCESS_TOKEN');
  const userId = props.getProperty('LINE_USER_ID');

  if (!token || !userId) {
    throw new Error('LINE認証情報が未設定です');
  }

  const response = UrlFetchApp.fetch(
    'https://api.line.me/v2/bot/message/push',
    {
      method: 'post',
      contentType: 'application/json',
      headers: {
        Authorization: 'Bearer ' + token
      },
      payload: JSON.stringify({
        to: userId,
        messages: [{
          type: 'text',
          text: '🏇 THIRD EYE LIVE\nLINE接続テスト成功！'
        }]
      }),
      muteHttpExceptions: true
    }
  );

  Logger.log('LINE HTTP: ' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    Logger.log(response.getContentText());
    throw new Error('LINE送信失敗');
  }

  Logger.log('判定: PASS');
}


function testThirdEyeLiveRealEntries() {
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

  const base = 'https://www.jra.go.jp/JRADB/accessD.html?CNAME=';

  function clean(value) {
    return String(value)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  Logger.log('===== THIRD EYE LIVE 実データ接続 =====');

  let total = 0;

  targets.forEach(target => {
    const response = UrlFetchApp.fetch(
      base + target.cname,
      { muteHttpExceptions: true }
    );

    if (response.getResponseCode() !== 200) {
      throw new Error(target.venue + ': HTTP取得失敗');
    }

    const html = response.getContentText('Shift_JIS');
    const title = clean(
      (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
        || ['', ''])[1]
    );

    if (!title.includes('出馬表')) {
      throw new Error(target.venue + ': 出馬表ではありません');
    }

    const dateIndex = html.search(
      /class=["'][^"']*\bdate_line\b/i
    );

    if (dateIndex < 0) {
      throw new Error(target.venue + ': 開催情報なし');
    }

    const dateArea = clean(
      html.substring(dateIndex, dateIndex + 1200)
    );

    if (
      !dateArea.includes('2026年11月22日') ||
      !new RegExp('\\d+回' + target.venue + '\\d+日')
        .test(dateArea)
    ) {
      throw new Error(target.venue + ': 開催情報不一致');
    }

    const rows = html.match(
      /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
    ) || [];

    const entries = [];
    const seen = new Set();

    rows.forEach(row => {
      const cells = [...row.matchAll(
        /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      )].map(m => ({
        raw: m[1],
        text: clean(m[1])
      }));

      if (cells.length < 8) return;

      const number = cells[1].text;
      if (!/^\d{1,2}$/.test(number)) return;

      const nameMatch = cells[2].raw.match(
        /<div\b[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i
      );

      const jockeyMatch = cells[3].raw.match(
        /<p\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
      );

      const horse = nameMatch ? clean(nameMatch[1]) : '';
      const jockey = jockeyMatch
        ? clean(jockeyMatch[1])
            .replace(/^[☆★△▲◇◆▽▼◎○]+\s*/, '')
            .replace(/\s+/g, '')
        : '';

      if (!horse || !jockey) {
        throw new Error(
          target.venue + ' 馬番' + number + ': データ欠落'
        );
      }

      if (seen.has(number)) {
        throw new Error(
          target.venue + ': 馬番重複 ' + number
        );
      }

      seen.add(number);
      entries.push({
        number: Number(number),
        horse: horse,
        jockey: jockey
      });
    });

    if (entries.length !== target.expected) {
      throw new Error(
        target.venue + ': 頭数不一致 ' +
        entries.length + '/' + target.expected
      );
    }

    entries.sort((a, b) => a.number - b.number);

    Logger.log(
      '【' + target.venue + '11R】' +
      entries.length + '頭 PASS'
    );

    entries.forEach(e => {
      Logger.log(
        e.number + '番 ' + e.horse + ' / ' + e.jockey
      );
    });

    total += entries.length;
  });

  if (total !== 34) {
    throw new Error('合計頭数不一致');
  }

  Logger.log('合計: 34頭');
  Logger.log('判定: PASS');
}


function testThirdEyeLiveSaturdayBoost() {
  const key = 'THIRD_EYE_V25_SAT_20261121';
  const raw = PropertiesService
    .getScriptProperties()
    .getProperty(key);

  Logger.log('===== THIRD EYE LIVE 土曜BOOST接続 =====');

  if (!raw) {
    throw new Error('土曜日の保存データが見つかりません');
  }

  const data = JSON.parse(raw);

  if (data.date !== '20261121') {
    throw new Error('保存データの日付が一致しません');
  }

  if (!data.jockeys || typeof data.jockeys !== 'object') {
    throw new Error('騎手成績がありません');
  }

  const jockeys = Object.entries(data.jockeys);

  Logger.log('対象日: ' + data.date);
  Logger.log('開催場: ' + (data.venues || []).join(', '));
  Logger.log('取得レース: ' + data.completedRaces);
  Logger.log('騎手数: ' + jockeys.length);

  const checks = [
    {
      venue: '京都11R',
      jockey: 'C.デムーロ',
      horseNumber: 12
    },
    {
      venue: '京都11R',
      jockey: '岩田望来',
      horseNumber: 17
    },
    {
      venue: '京都11R',
      jockey: 'C.ルメール',
      horseNumber: 2
    },
    {
      venue: '東京11R',
      jockey: '岩田康誠',
      horseNumber: 8
    }
  ];

  function normalize(name) {
    return String(name)
      .replace(/\s+/g, '')
      .replace(/[☆★△▲◇◆▽▼]/g, '');
  }

  checks.forEach(item => {
    const found = jockeys.find(
      ([name]) => normalize(name) === normalize(item.jockey)
    );

    if (!found) {
      Logger.log(
        item.venue + ' ' + item.horseNumber +
        '番 ' + item.jockey + ': 土曜データなし'
      );
      return;
    }

    const stats = found[1];
    const rides = Number(stats.rides);
    const top3 = Number(stats.top3);

    if (!Number.isInteger(rides) ||
        !Number.isInteger(top3) ||
        rides <= 0 ||
        top3 < 0 ||
        top3 > rides) {
      throw new Error(item.jockey + ': 成績データ不正');
    }

    const rate = (top3 / rides * 100).toFixed(1);

    Logger.log(
      item.venue + ' ' + item.horseNumber +
      '番 ' + item.jockey +
      ': ' + top3 + '/' + rides +
      ' 複勝率' + rate + '%'
    );
  });

  Logger.log('判定: PASS（土曜保存データ接続）');
  Logger.log(
    '注意: 日曜確定結果を含まないため、最終BOOSTではありません'
  );
}


function testThirdEyeLiveSundayDataStatus() {
  Logger.log('===== THIRD EYE 日曜データ確認 =====');

  const props = PropertiesService.getScriptProperties()
    .getProperties();

  const keys = Object.keys(props).filter(key =>
    /THIRD_EYE/i.test(key) &&
    /SUN|SUNDAY|20261122|JOCKEY|RESULT/i.test(key)
  );

  Logger.log('候補データ数: ' + keys.length);

  keys.forEach(key => {
    // LINE認証情報などは絶対に出力しない
    if (/TOKEN|SECRET|PASSWORD|USER_ID|API_KEY/i.test(key)) {
      return;
    }

    Logger.log('保存キー: ' + key);

    try {
      const data = JSON.parse(props[key]);

      if (data && typeof data === 'object') {
        Logger.log('日付: ' + (data.date || '未記載'));
        Logger.log(
          '取得レース数: ' +
          (data.completedRaces ?? '未記載')
        );
        Logger.log(
          '保存時刻: ' +
          (data.collectedAt || '未記載')
        );
        Logger.log(
          '騎手数: ' +
          (data.jockeys
            ? Object.keys(data.jockeys).length
            : '未記載')
        );
      }
    } catch (e) {
      Logger.log('形式: JSON以外');
    }
  });

  Logger.log(
    '確認完了：候補の有無はデータ取得成功を意味しません'
  );
}


function testThirdEyeSundayResultLinks() {
  const now = new Date();
  const date = Utilities.formatDate(
    now, 'Asia/Tokyo', 'yyyyMMdd'
  );

  Logger.log('===== 日曜結果リンク取得 =====');
  Logger.log('対象日: ' + date);

  if (date !== '20261122') {
    throw new Error('このテストは11月22日専用です');
  }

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
  const title = (
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    || ['', '']
  )[1].replace(/<[^>]*>/g, '').trim();

  if (!title.includes('レース結果 開催選択')) {
    throw new Error('ページ種別不一致: ' + title);
  }

  const links = [...html.matchAll(
    /doAction\s*\(\s*['"]\/JRADB\/accessS\.html['"]\s*,\s*['"]([^'"]+)['"]/gi
  )].map(m => m[1]);

  const venues = [
    { code: '005', name: '東京' },
    { code: '008', name: '京都' }
  ];

  venues.forEach(venue => {
    const found = [...new Set(links)].filter(cname => {
      const m = cname.match(
        /^pw01srl1(\d{3})\d{4}\d{2}\d{2}(\d{8})\/[0-9A-F]+$/i
      );

      return m &&
        m[1] === venue.code &&
        m[2] === date;
    });

    Logger.log(
      venue.name + ': ' + found.length + '件'
    );

    found.forEach(cname => {
      Logger.log('CNAME: ' + cname);
    });
  });

  Logger.log('判定: 掲載状況確認完了');
}


function testThirdEyeAllRaceDiscovery() {
  const base = 'https://www.jra.go.jp';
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

  Logger.log('===== THIRD EYE 全レース発見 =====');

  for (const target of targets) {
    const url = base +
      '/JRADB/accessD.html?CNAME=' +
      encodeURIComponent(target.cname);

    const response = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      Logger.log(
        target.venue + ': HTTP ' +
        response.getResponseCode()
      );
      continue;
    }

    const html = response.getContentText('Shift_JIS');

    const title = (
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      || ['', '']
    )[1].replace(/<[^>]+>/g, '').trim();

    Logger.log('===== ' + target.venue + ' =====');
    Logger.log('ページタイトル: ' + title);

    if (!title.includes('出馬表')) {
      Logger.log('判定: 出馬表ではないため中止');
      continue;
    }

    // ページに記載されたJRA内部リンクを抽出
    const candidates = new Set();

    const patterns = [
      /pw01dde[0-9A-Za-z/]+/gi,
      /doAction\s*\([^)]*\)/gi,
      /href\s*=\s*["'][^"']*accessD\.html[^"']*["']/gi
    ];

    for (const pattern of patterns) {
      const matches = html.match(pattern) || [];
      matches.forEach(value => {
        candidates.add(value);
      });
    }

    Logger.log(
      '候補リンク数: ' + candidates.size
    );

    const values = [...candidates];

    // ログ肥大化防止のため最大30件
    values.slice(0, 30).forEach((value, index) => {
      Logger.log(
        (index + 1) + ': ' +
        value.substring(0, 250)
      );
    });

    if (values.length > 30) {
      Logger.log(
        '残り' + (values.length - 30) +
        '件は省略'
      );
    }

    Logger.log(
      '注意: 候補リンクは未検証。' +
      '全レース取得成功を意味しません'
    );
  }

  Logger.log('===== 調査終了 =====');
}


function testThirdEyeAll24Entries() {
  const base =
    'https://www.jra.go.jp/JRADB/accessD.html?CNAME=';

  const targets = [
    {
      name: '東京',
      code: '05',
      seed: 'pw01dde0105202605051120261122/04'
    },
    {
      name: '京都',
      code: '08',
      seed: 'pw01dde0108202605061120261122/55'
    }
  ];

  const date = '20261122';
  let total = 0;
  let passed = 0;
  let failed = 0;

  Logger.log('===== THIRD EYE 24R 出馬表検証 =====');

  function clean(value) {
    return String(value)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  for (const target of targets) {
    Logger.log('===== ' + target.name + ' =====');

    const seedResponse = UrlFetchApp.fetch(
      base + target.seed,
      { muteHttpExceptions: true }
    );

    if (seedResponse.getResponseCode() !== 200) {
      throw new Error(
        target.name + ' 基準ページ取得失敗'
      );
    }

    const seedHtml =
      seedResponse.getContentText('Shift_JIS');

    const seedTitle = clean((
      seedHtml.match(
        /<title[^>]*>([\s\S]*?)<\/title>/i
      ) || ['', '']
    )[1]);

    if (!seedTitle.includes('出馬表')) {
      throw new Error(
        target.name + ' 基準ページ種別不一致'
      );
    }

    const links = [
      ...seedHtml.matchAll(
        /pw01dde[0-9A-Za-z]+\/[0-9A-F]+/gi
      )
    ].map(match => match[0]);

    const raceLinks = new Map();

    for (const cname of links) {
      // CNAMEの形式:
      // pw01dde + 01 + 場コード2桁 +
      // 開催情報6桁 + レース番号2桁 +
      // 開催日8桁 + /識別子
const match = cname.match(
  /^pw01dde01(\d{2})(\d{8})(\d{2})(\d{8})\/[0-9A-F]+$/i
);


      if (!match) continue;

      const venueCode = match[1];
      const race = Number(match[3]);
      const raceDate = match[4];

      if (
        venueCode !== target.code ||
        raceDate !== date ||
        race < 1 ||
        race > 12
      ) continue;

      if (
        raceLinks.has(race) &&
        raceLinks.get(race) !== cname
      ) {
        throw new Error(
          target.name + race + 'R リンク重複'
        );
      }

      raceLinks.set(race, cname);
    }

    Logger.log(
      '発見レース数: ' + raceLinks.size
    );

    for (let race = 1; race <= 12; race++) {
      total++;

      const cname = raceLinks.get(race);

      if (!cname) {
        Logger.log(
          target.name + race + 'R: LINK_MISSING'
        );
        failed++;
        continue;
      }

      try {
        const response = UrlFetchApp.fetch(
          base + cname,
          { muteHttpExceptions: true }
        );

        if (response.getResponseCode() !== 200) {
          throw new Error(
            'HTTP ' + response.getResponseCode()
          );
        }

        const html =
          response.getContentText('Shift_JIS');

        const title = clean((
          html.match(
            /<title[^>]*>([\s\S]*?)<\/title>/i
          ) || ['', '']
        )[1]);

        if (!title.includes('出馬表')) {
          throw new Error('ページ種別不一致');
        }

        const rows = html.match(
          /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
        ) || [];

        let horses = 0;

        for (const row of rows) {
          const cells = [
            ...row.matchAll(
              /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
            )
          ].map(m => m[1]);

          if (
            cells.length >= 8 &&
            /^\d{1,2}$/.test(clean(cells[1]))
          ) {
            horses++;
          }
        }

        if (horses < 1 || horses > 18) {
          throw new Error(
            '出走頭数が不正: ' + horses
          );
        }

        passed++;

        Logger.log(
          target.name + race + 'R: PASS ' +
          horses + '頭'
        );

      } catch (error) {
        failed++;

        Logger.log(
          target.name + race + 'R: FAIL ' +
          error.message
        );
      }
    }
  }

  Logger.log('===== 最終集計 =====');
  Logger.log('対象: ' + total + 'レース');
  Logger.log('成功: ' + passed + 'レース');
  Logger.log('失敗: ' + failed + 'レース');
  Logger.log(
    '判定: ' +
    (passed === 24 && failed === 0
      ? 'PASS'
      : '要確認')
  );
}


function testThirdEyeAllRaceDetails() {
  const BASE =
    'https://www.jra.go.jp/JRADB/accessD.html?CNAME=';

  const DATE = '20261122';

  const targets = [
    {
      venue: '東京',
      code: '05',
      seed: 'pw01dde0105202605051120261122/04'
    },
    {
      venue: '京都',
      code: '08',
      seed: 'pw01dde0108202605061120261122/55'
    }
  ];

  const clean = value => String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();

  let passed = 0;
  let failed = 0;
  let totalHorses = 0;
  const schedule = [];

  Logger.log('===== THIRD EYE 全レース詳細取得 =====');

  for (const target of targets) {
    const seedResponse = UrlFetchApp.fetch(
      BASE + target.seed,
      { muteHttpExceptions: true }
    );

    if (seedResponse.getResponseCode() !== 200) {
      throw new Error(
        target.venue + ' 基準ページ取得失敗'
      );
    }

    const seedHtml =
      seedResponse.getContentText('Shift_JIS');

    const links = [
      ...seedHtml.matchAll(
        /pw01dde[0-9A-Za-z]+\/[0-9A-F]+/gi
      )
    ].map(m => m[0]);

    const raceLinks = new Map();

    for (const cname of links) {
      const m = cname.match(
        /^pw01dde01(\d{2})(\d{8})(\d{2})(\d{8})\/[0-9A-F]+$/i
      );

      if (!m) continue;

      const race = Number(m[3]);

      if (
        m[1] !== target.code ||
        m[4] !== DATE ||
        race < 1 ||
        race > 12
      ) continue;

      if (raceLinks.has(race) &&
          raceLinks.get(race) !== cname) {
        throw new Error(
          target.venue + race + 'R リンク重複'
        );
      }

      raceLinks.set(race, cname);
    }

    Logger.log(
      '===== ' + target.venue +
      ' 発見 ' + raceLinks.size + 'R ====='
    );

    for (let race = 1; race <= 12; race++) {
      try {
        const cname = raceLinks.get(race);

        if (!cname) {
          throw new Error('リンクなし');
        }

        const response = UrlFetchApp.fetch(
          BASE + cname,
          { muteHttpExceptions: true }
        );

        if (response.getResponseCode() !== 200) {
          throw new Error(
            'HTTP ' + response.getResponseCode()
          );
        }

        const html =
          response.getContentText('Shift_JIS');

        const title = clean((
          html.match(
            /<title[^>]*>([\s\S]*?)<\/title>/i
          ) || ['', '']
        )[1]);

        if (!title.includes('出馬表')) {
          throw new Error('出馬表ではない');
        }

        // 開催日・競馬場・発走時刻
        const dateIndex = html.search(
          /class=["'][^"']*\bdate_line\b/i
        );

        if (dateIndex < 0) {
          throw new Error('開催情報なし');
        }

        const dateLine = clean(
          html.substring(dateIndex, dateIndex + 1200)
        );

        if (!dateLine.includes('2026年11月22日') ||
            !new RegExp(
              '\\d+回' + target.venue + '\\d+日'
            ).test(dateLine)) {
          throw new Error('開催日・競馬場不一致');
        }

        const timeMatch = dateLine.match(
          /発走時刻[：:]\s*(\d{1,2})時(\d{1,2})分/
        );

        if (!timeMatch) {
          throw new Error(
            '発走時刻を取得できない: ' +
            dateLine.substring(0, 150)
          );
        }

        const hh = Number(timeMatch[1]);
        const mm = Number(timeMatch[2]);

        if (hh > 23 || mm > 59) {
          throw new Error('発走時刻が不正');
        }

        const startTime =
          String(hh).padStart(2, '0') + ':' +
          String(mm).padStart(2, '0');

        // 馬名・騎手を取得
        const rows = html.match(
          /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
        ) || [];

        const horses = [];
        const seen = new Set();

        for (const row of rows) {
          const cells = [
            ...row.matchAll(
              /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
            )
          ].map(m => m[1]);

          if (cells.length < 8) continue;

          const numberText = clean(cells[1]);

          if (!/^\d{1,2}$/.test(numberText)) {
            continue;
          }

          const number = Number(numberText);

          const horseMatch = cells[2].match(
            /<div\b[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i
          );

          const jockeyMatch = cells[3].match(
            /<p\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
          );

          const horse = horseMatch
            ? clean(horseMatch[1])
            : '';

          const jockey = jockeyMatch
            ? clean(jockeyMatch[1])
              .replace(/^[☆★△▲◇◆▽▼◎○]+/, '')
              .trim()
            : '';

          if (!horse || !jockey) {
            throw new Error(
              '馬番' + number + ' 馬名・騎手欠落'
            );
          }

          if (seen.has(number)) {
            throw new Error('馬番重複: ' + number);
          }

          seen.add(number);

          horses.push({
            number: number,
            horse: horse,
            jockey: jockey
          });
        }

        if (horses.length < 1 ||
            horses.length > 18) {
          throw new Error(
            '頭数不正: ' + horses.length
          );
        }

        passed++;
        totalHorses += horses.length;

        schedule.push({
          venue: target.venue,
          race: race,
          startTime: startTime,
          horses: horses.length
        });

        Logger.log(
          target.venue + race + 'R ' +
          startTime + '発走 | ' +
          horses.length + '頭 | PASS'
        );

        // サンプルとして先頭2頭だけ表示
        horses.slice(0, 2).forEach(h => {
          Logger.log(
            '  ' + h.number + '番 ' +
            h.horse + ' / ' + h.jockey
          );
        });

      } catch (error) {
        failed++;

        Logger.log(
          target.venue + race + 'R FAIL: ' +
          error.message
        );
      }
    }
  }

  Logger.log('===== 最終集計 =====');
  Logger.log('成功: ' + passed + '/24R');
  Logger.log('失敗: ' + failed + 'R');
  Logger.log('取得頭数合計: ' + totalHorses);
  Logger.log(
    '判定: ' +
    (passed === 24 && failed === 0
      ? 'PASS'
      : '要修正')
  );

  // 検証専用。保存・通知は行わない
}


function testThirdEyeOddsDiscovery() {
  const BASE = 'https://www.jra.go.jp';
  const PATH = '/JRADB/accessO.html';

  Logger.log('===== THIRD EYE ODDS DISCOVERY =====');

  const response = UrlFetchApp.fetch(
    BASE + PATH,
    {
      method: 'post',
      contentType: 'application/x-www-form-urlencoded',
      payload: {
        cname: 'pw15oli00/6D'
      },
      muteHttpExceptions: true,
      followRedirects: true
    }
  );

  const status = response.getResponseCode();

  Logger.log('HTTP: ' + status);

  if (status !== 200) {
    throw new Error('JRAオッズページ接続失敗');
  }

  const html = response.getContentText('Shift_JIS');

  function clean(value) {
    return String(value || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const title = clean((
    html.match(
      /<title[^>]*>([\s\S]*?)<\/title>/i
    ) || ['', '']
  )[1]);

  Logger.log('ページタイトル: ' + title);
  Logger.log('HTML文字数: ' + html.length);

  if (!/オッズ|Odds/i.test(title)) {
    Logger.log('判定: ページ種別要確認');
    Logger.log('ページ先頭: ' + clean(
      html.substring(0, 1000)
    ));
    return;
  }

  const actions = [
    ...html.matchAll(
      /doAction\s*\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/gi
    )
  ].map(m => ({
    path: m[1],
    cname: m[2]
  }));

  const unique = new Map();

  actions.forEach(a => {
    if (a.path.includes('accessO.html')) {
      unique.set(a.cname, a);
    }
  });

  Logger.log(
    'オッズ関連リンク: ' + unique.size + '件'
  );

  [...unique.values()].slice(0, 40).forEach(
    (item, index) => {
      Logger.log(
        (index + 1) + ': ' +
        item.path + ' | ' + item.cname
      );
    }
  );

  const text = clean(html);

  Logger.log(
    '東京の記載: ' + text.includes('東京')
  );
  Logger.log(
    '京都の記載: ' + text.includes('京都')
  );
  Logger.log(
    '11月22日の記載: ' +
    (text.includes('11月22日') ||
     text.includes('2026年11月22日'))
  );

  Logger.log('判定: 調査完了');
  Logger.log('===== END =====');
}


function testThirdEyeOddsRaceLinks() {
  const URL = 'https://www.jra.go.jp/JRADB/accessO.html';

  const targets = [
    {
      venue: '東京',
      cname: 'pw15orl00052026050520261122/51'
    },
    {
      venue: '京都',
      cname: 'pw15orl00082026050620261122/A2'
    }
  ];

  function clean(s) {
    return String(s || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  Logger.log('===== THIRD EYE ODDS RACE LINKS =====');

  for (const target of targets) {
    Logger.log('===== ' + target.venue + ' =====');

    const response = UrlFetchApp.fetch(URL, {
      method: 'post',
      contentType: 'application/x-www-form-urlencoded',
      payload: { cname: target.cname },
      muteHttpExceptions: true
    });

    const status = response.getResponseCode();
    Logger.log('HTTP: ' + status);

    if (status !== 200) {
      Logger.log('FAIL: HTTPエラー');
      continue;
    }

    const html = response.getContentText('Shift_JIS');

    const title = clean((
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      || ['', '']
    )[1]);

    Logger.log('タイトル: ' + title);
    Logger.log('HTML文字数: ' + html.length);

    const links = new Map();

    // JavaScript経由のリンク
    for (const m of html.matchAll(
      /doAction\s*\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/gi
    )) {
      if (m[1].includes('accessO.html')) {
        links.set(m[2], m[1]);
      }
    }

    // HTML内のCNAMEも補足
    for (const m of html.matchAll(
      /pw15[0-9A-Za-z]+\/[0-9A-F]+/gi
    )) {
      if (!links.has(m[0])) {
        links.set(m[0], 'HTML内');
      }
    }

    Logger.log('発見リンク数: ' + links.size);

    let count = 0;

    for (const [cname, path] of links) {
      if (count >= 45) break;

      Logger.log(
        (++count) + ': ' + cname + ' | ' + path
      );
    }

    Logger.log(
      '本文サンプル: ' +
      clean(html.substring(0, 8000)).substring(0, 450)
    );
  }

  Logger.log('===== END =====');
}


function testThirdEyeOddsValues() {
  const URL = 'https://www.jra.go.jp/JRADB/accessO.html';

  const targets = [
    {
      venue: '東京1R',
      cname: 'pw151ouS305202605050120261122Z/55'
    },
    {
      venue: '京都1R',
      cname: 'pw151ouS308202605060120261122Z/A6'
    }
  ];

  function clean(value) {
    return String(value || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  Logger.log('===== THIRD EYE ODDS VALUES =====');

  for (const target of targets) {
    const response = UrlFetchApp.fetch(URL, {
      method: 'post',
      contentType: 'application/x-www-form-urlencoded',
      payload: { cname: target.cname },
      muteHttpExceptions: true
    });

    Logger.log('===== ' + target.venue + ' =====');
    Logger.log('HTTP: ' + response.getResponseCode());

    if (response.getResponseCode() !== 200) {
      Logger.log('FAIL: ページ取得失敗');
      continue;
    }

    const html = response.getContentText('Shift_JIS');

    const title = clean((
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      || ['', '']
    )[1]);

    Logger.log('タイトル: ' + title);
    Logger.log('HTML文字数: ' + html.length);

    if (!/オッズ/.test(title)) {
      Logger.log('FAIL: オッズページではない');
      continue;
    }

    const tables = [
      ...html.matchAll(
        /<table\b[^>]*>[\s\S]*?<\/table>/gi
      )
    ];

    Logger.log('テーブル数: ' + tables.length);

    let displayed = 0;

    for (let i = 0; i < tables.length; i++) {
      const tableText = clean(tables[i][0]);

      if (
        !/単勝|複勝|人気|オッズ|馬番/.test(tableText)
      ) continue;

      Logger.log(
        'TABLE ' + (i + 1) + ': ' +
        tableText.substring(0, 700)
      );

      displayed++;
      if (displayed >= 5) break;
    }

    if (displayed === 0) {
      Logger.log(
        '表データ未確認。本文: ' +
        clean(html.substring(0, 20000))
          .substring(0, 900)
      );
    }

    Logger.log(
      '判定: 内容確認待ち（数値の採用はまだ禁止）'
    );
  }

  Logger.log('===== END =====');
}


function testThirdEyeAllOdds() {
  const URL = 'https://www.jra.go.jp/JRADB/accessO.html';
  const DATE = '20261122';

  const targets = [
    {
      venue: '東京',
      code: '05',
      cname: 'pw15orl00052026050520261122/51'
    },
    {
      venue: '京都',
      code: '08',
      cname: 'pw15orl00082026050620261122/A2'
    }
  ];

  function clean(value) {
    return String(value || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fetchPage(cname) {
    const response = UrlFetchApp.fetch(URL, {
      method: 'post',
      contentType: 'application/x-www-form-urlencoded',
      payload: { cname: cname },
      muteHttpExceptions: true
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(
        'HTTP ' + response.getResponseCode()
      );
    }

    return response.getContentText('Shift_JIS');
  }

  Logger.log('===== THIRD EYE 24R ODDS =====');

  let passed = 0;
  let failed = 0;
  let horseTotal = 0;

  for (const target of targets) {
    Logger.log('===== ' + target.venue + ' =====');

    const indexHtml = fetchPage(target.cname);
    const raceLinks = new Map();

    for (const m of indexHtml.matchAll(
      /pw151ouS3(\d{2})(\d{8})(\d{2})(\d{8})Z\/[0-9A-F]+/gi
    )) {
      const venueCode = m[1];
      const race = Number(m[3]);
      const date = m[4];

      if (
        venueCode !== target.code ||
        date !== DATE ||
        race < 1 ||
        race > 12
      ) continue;

      if (
        raceLinks.has(race) &&
        raceLinks.get(race) !== m[0]
      ) {
        throw new Error(
          target.venue + race + 'R リンク重複'
        );
      }

      raceLinks.set(race, m[0]);
    }

    Logger.log('発見: ' + raceLinks.size + 'R');

    for (let race = 1; race <= 12; race++) {
      try {
        const cname = raceLinks.get(race);

        if (!cname) {
          throw new Error('単勝リンクなし');
        }

        const html = fetchPage(cname);

        const title = clean((
          html.match(
            /<title[^>]*>([\s\S]*?)<\/title>/i
          ) || ['', '']
        )[1]);

        if (!title.includes('単勝・複勝オッズ')) {
          throw new Error('ページ種別不一致');
        }

        const tables = [
          ...html.matchAll(
            /<table\b[^>]*>[\s\S]*?<\/table>/gi
          )
        ];

        const table = tables.find(m =>
          /単勝/.test(clean(m[0])) &&
          /馬番/.test(clean(m[0]))
        );

        if (!table) {
          throw new Error('オッズ表なし');
        }

        const rows = table[0].match(
          /<tr\b[^>]*>[\s\S]*?<\/tr>/gi
        ) || [];

        const horses = [];
        const seen = new Set();

        for (const row of rows) {
          const cells = [
            ...row.matchAll(
              /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
            )
          ].map(m => clean(m[1]));

          // 馬番が入る行だけを対象とする
          const numberIndex = cells.findIndex(
            (cell, index) =>
              index <= 2 &&
              /^\d{1,2}$/.test(cell)
          );

          if (numberIndex < 0) continue;

          const number = Number(cells[numberIndex]);

          if (number < 1 || number > 18) continue;

          const horse = cells[numberIndex + 1] || '';
          const oddsText = cells[numberIndex + 2] || '';

          if (!horse || !/^[0-9]+(?:\.[0-9]+)?$/.test(oddsText)) {
            continue;
          }

          const odds = Number(oddsText);

          if (!Number.isFinite(odds) || odds < 1) {
            throw new Error(
              '不正なオッズ: ' + oddsText
            );
          }

          if (seen.has(number)) {
            throw new Error(
              '馬番重複: ' + number
            );
          }

          seen.add(number);

          horses.push({
            number: number,
            horse: horse,
            odds: odds
          });
        }

        if (horses.length < 1 ||
            horses.length > 18) {
          throw new Error(
            '抽出頭数不正: ' + horses.length
          );
        }

        passed++;
        horseTotal += horses.length;

        Logger.log(
          target.venue + race + 'R: ' +
          horses.length + '頭 | PASS'
        );

        horses.slice(0, 3).forEach(h => {
          Logger.log(
            '  ' + h.number + '番 ' +
            h.horse + ' ' + h.odds + '倍'
          );
        });

      } catch (error) {
        failed++;

        Logger.log(
          target.venue + race +
          'R: FAIL ' + error.message
        );
      }
    }
  }

  Logger.log('===== 最終集計 =====');
  Logger.log('成功: ' + passed + '/24R');
  Logger.log('失敗: ' + failed + 'R');
  Logger.log('抽出頭数: ' + horseTotal);
  Logger.log(
    '判定: ' +
    (passed === 24 && horseTotal === 334
      ? 'PASS（頭数合計一致・照合未完了）'
      : '要確認')
  );
}
