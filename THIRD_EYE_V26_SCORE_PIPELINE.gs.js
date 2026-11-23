
/**
 * TEAM THIRD EYE v2.6
 * SCORE PIPELINE / INTEGRATION
 *
 * Existing dependencies:
 * THIRD_EYE_INTEGRATION.gs
 * THIRD_EYE_NEXT_STEP.gs
 * THIRD_EYE_BOOST_STAGE.gs
 * THIRD_EYE_LIVE.gs
 *
 * Read-only. No LINE send / no ticket generation.
 */

function teV26PipelineBuild(venueName, raceNo) {

  const required = [
    'teNextRace',
    'teNextSaturdayStats',
    'teBoostStageRank',
    'thirdEyeLiveScore',
    'thirdEyeLiveOddsPoints'
  ];

  required.forEach(function(name) {
    if (typeof globalThis[name] !== 'function') {
      throw new Error('依存関数なし: ' + name);
    }
  });

  const race = teNextRace(venueName, raceNo);
  const saturday = teNextSaturdayStats();

  const boosts = teBoostStageRank(race, saturday);

  const boostMap = new Map(
    boosts.map(function(h) {
      return [h.number, h];
    })
  );

  const results = [];
  const blocked = [];

  race.horses.forEach(function(h) {

    const boost = boostMap.get(h.number);

    if (!boost) {
      blocked.push(h.number + '番 BOOST照合不能');
      return;
    }

    const missing = [];

    if (!Number.isFinite(h.odds)) {
      missing.push('odds');
    }

    if (!Number.isInteger(h.popularity)) {
      missing.push('popularity');
    }

    // STEP26の過去走適性点は、
    // 対象レース条件の取得・照合完了まで接続しない。
    if (!Number.isFinite(h.biasPoints)) {
      missing.push('biasPoints');
    }

    // 騎手基礎点の正式な算出仕様が未確定。
    if (!Number.isFinite(h.riderPoints)) {
      missing.push('riderPoints');
    }

    // 土曜データなしはBOOST未確定として扱う。
    if (!boost.rides) {
      missing.push('jockeyBoost');
    }

    if (missing.length) {
      blocked.push(
        h.number + '番 ' + h.name +
        ' / ' + missing.join(',')
      );
      return;
    }

    const horse = Object.assign({}, h, {
      jockeyBoost: boost.provisionalBoost
    });

    try {
      const scored = thirdEyeLiveScore(horse);

      results.push({
        number: h.number,
        name: h.name,
        jockey: h.jockey,
        odds: h.odds,
        popularity: h.popularity,
        jockeyBoost: boost.provisionalBoost,
        score: scored.score,
        status: 'PASS'
      });

    } catch (e) {
      blocked.push(
        h.number + '番 ' + h.name +
        ' / ' + e.message
      );
    }
  });

  return {
    venue: race.venue,
    race: race.race,
    time: race.time,
    total: race.horses.length,
    ready: results.length,
    blocked: blocked.length,
    status: blocked.length ? 'BLOCKED' : 'READY',
    results: results.sort(function(a,b) {
      return b.score - a.score;
    }),
    errors: blocked
  };
}


/**
 * 全体接続確認
 * 東京・京都の指定レースを一括監査する。
 */
function testThirdEyeV26ScorePipeline() {

  Logger.log('===== THIRD EYE SCORE PIPELINE =====');

  const targets = [
    {venue:'東京', race:1},
    {venue:'京都', race:1}
  ];

  targets.forEach(function(t) {

    const x = teV26PipelineBuild(
      t.venue,
      t.race
    );

    Logger.log(
      x.venue + x.race + 'R ' +
      x.ready + '/' + x.total +
      '頭 / ' + x.status
    );

    x.results.forEach(function(h) {
      Logger.log(
        h.number + '番 ' + h.name +
        ' / SCORE ' + h.score +
        ' / BOOST +' + h.jockeyBoost
      );
    });

    x.errors.forEach(function(e) {
      Logger.log('BLOCK ' + e);
    });
  });

  Logger.log(
    'PIPELINE CHECK COMPLETE'
  );

  Logger.log(
    '採点未接続項目はBLOCK。' +
    '買い目・LINE送信は実行していません。'
  );
}

/**
 * THIRD EYE v2.6
 * STEP27 — 全頭過去走・適性点自動接続
 * Add to THIRD_EYE_V26_SCORE_PIPELINE.gs
 *
 * Uses existing STEP24/25/26 functions.
 * No LINE, ticket generation or storage.
 */


function teV26S27Target(html, venue) {

  if (!going) {
    throw new Error(
      venue + ' ' + surface +
      'の馬場状態を確認できない。推測停止'
    );
  }

  return {
    venue: venue,
    surface: surface,
    distance: distance,
    going: going
  };
}



/**
 * STEP27 全頭実データ取得
 */
function runThirdEyeV26Step27() {

  Logger.log('===== STEP27 全頭適性データ接続 =====');

  const targets = [
    {venue:'東京', race:1},
    {venue:'京都', race:1}
  ];

  targets.forEach(function(t) {

    const x = teV26S27EnrichRace(t.venue, t.race);

    Logger.log(
      x.venue + x.race + 'R ' +
      x.processed + '/' + x.total +
      '頭 / 過去走適性データ取得'
    );

    Logger.log(
      '対象条件=' + JSON.stringify(x.target)
    );

    x.results.forEach(function(h) {
      Logger.log(
        h.number + '番 ' + h.name +
        ' / 適性=' + h.biasPoints +
        ' / 過去走=' + h.historyRuns +
        ' / BOOST=' + h.jockeyBoost +
        ' / 騎手基礎点=' + h.riderPoints
      );
    });

    x.errors.forEach(function(e) {
      Logger.log('BLOCK ' + e);
    });
  });

  Logger.log('STEP27 COMPLETE');
  Logger.log('注意: 暫定適性点。騎手基礎点未接続。');
  Logger.log('採点・買い目・LINE送信なし');
}
