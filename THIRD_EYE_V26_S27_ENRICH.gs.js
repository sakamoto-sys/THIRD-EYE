
/**
 * THIRD EYE V26 STEP27
 * Horse history and aptitude integration
 * No LINE / no tickets / no storage
 */


/**
 * Target race conditions
 */

function teV26S27Target(html, venue) {

  if (!html || typeof html !== 'string') {
    throw new Error('出馬表HTMLがありません');
  }

  // HTMLと全角文字を正規化
  const text = teiClean(html)
    .normalize('NFKC')
    .replace(/,/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // 芝・ダートと距離を近接範囲から抽出
  const pattern =
    /(芝|ダート)[\s\S]{0,100}?(\d{3,4})\s*(?:m|メートル)/gi;

  const matches = [...text.matchAll(pattern)];

  if (matches.length === 0) {
    Logger.log('===== 距離抽出診断 =====');

    const turf = text.indexOf('芝');
    const dirt = text.indexOf('ダート');

    Logger.log('芝位置=' + turf);
    Logger.log('ダート位置=' + dirt);

    if (turf >= 0) {
      Logger.log('芝周辺=' + text.substring(turf, turf + 250));
    }

    if (dirt >= 0) {
      Logger.log('ダート周辺=' + text.substring(dirt, dirt + 250));
    }

    throw new Error(
      venue + ' 距離抽出不能。実HTML確認が必要'
    );
  }

  // 複数候補は誤認防止のため停止
  const unique = new Map();

  matches.forEach(m => {
    const surface = m[1];
    const distance = Number(m[2]);
    unique.set(surface + '_' + distance, {
      surface,
      distance
    });
  });

  if (unique.size !== 1) {
    throw new Error(
      venue + ' 距離候補が複数。自動判定停止: ' +
      JSON.stringify([...unique.values()])
    );
  }

  const candidate = [...unique.values()][0];

  const surface = candidate.surface;
  const distance = candidate.distance;

  if (distance < 800 || distance > 4000) {
    throw new Error('距離範囲外: ' + distance);
  }

  // 馬場状態
  const goingPattern = surface === '芝'
    ? /芝[\s\S]{0,50}?(良|稍重|重|不良)/
    : /ダート[\s\S]{0,50}?(良|稍重|重|不良)/;

  const goingMatch = text.match(goingPattern);

  if (!goingMatch) {
    throw new Error(
      venue + ' ' + surface +
      'の馬場状態を確認できない。推測停止'
    );
  }

  const going = goingMatch[1];

  Logger.log(
    'STEP27 条件確認 ' +
    venue + ' / ' + surface +
    ' / ' + distance + 'm / ' + going
  );

  return {
    venue: venue,
    surface: surface,
    distance: distance,
    going: going
  };
}
