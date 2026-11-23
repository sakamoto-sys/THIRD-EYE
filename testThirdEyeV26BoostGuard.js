
/** THIRD EYE v2.6 STEP 17 — BOOST quality gate.
 * Requires THIRD_EYE_INTEGRATION.gs, THIRD_EYE_NEXT_STEP.gs,
 * THIRD_EYE_V26_BOOST.gs. Read-only, no LINE, no tickets, no triggers.
 * Historical Saturday-only audit; not a Sunday-inclusive final forecast.
 */
function teV26BoostGuard(race, stats) {
  const ranked = teV26BoostRank(race, stats);
  const verified = ranked.filter(x => x.verified);
  const coverage = ranked.length ? verified.length / ranked.length : 0;
  const reasons = [];
  if (verified.length < 3) reasons.push('確認済み騎手が3人未満');
  if (coverage < 0.70) reasons.push('騎手成績の取得率70%未満');
  if (verified.every(x => x.top3 === 0)) reasons.push('確認済み騎手の3着以内実績なし');
  const eligible = reasons.length === 0;
  const safeRows = ranked.map(x => ({
    number:x.number, horse:x.horse, jockey:x.jockey,
    rides:x.rides, top3:x.top3, rate:x.rate,
    verified:x.verified, boost:eligible ? x.boost : 0
  }));
  return {eligible, reasons, coverage, verified:verified.length,
    total:ranked.length, rows:safeRows};
}

function testThirdEyeV26BoostGuard() {
  const date=Utilities.formatDate(new Date(),'Asia/Tokyo','yyyyMMdd');
  if(date!=='20261122') throw new Error('2026-11-22専用。現在 '+date);
  const saturday=teNextSaturdayStats();
  Logger.log('===== THIRD EYE v2.6 STEP 17 BOOST品質ゲート =====');
  Logger.log('対象: 11/21土曜の確定結果のみ。日曜確定結果は未統合');
  Logger.log('基準: 3人以上・取得率70%以上・3着以内実績あり');
  let passed=0, blocked=0;
  for(const venue of TEI.venues){
    const links=teiLinks(venue);
    for(let n=1;n<=12;n++){
      const race=teiMergedRace(venue,n,links);
      const gate=teV26BoostGuard(race,saturday);
      const pct=(gate.coverage*100).toFixed(1)+'%';
      Logger.log(race.venue+n+'R '+(gate.eligible?'暫定BOOST可':'BOOST保留')+
        ' / '+gate.verified+'/'+gate.total+'人 '+pct+
        (gate.reasons.length?' / '+gate.reasons.join('・'):''));
      if(gate.eligible){
        passed++;
        gate.rows.filter(x=>x.boost).sort((a,b)=>b.boost-a.boost)
          .forEach(x=>Logger.log('  +'+x.boost+' '+x.number+'番 '+x.horse+
            ' '+x.jockey+' '+x.top3+'/'+x.rides));
      }else blocked++;
    }
  }
  Logger.log('暫定BOOST可 '+passed+'R / 保留 '+blocked+'R');
  Logger.log('注意: この基準はPPの暫定安全策。日曜結果統合後に再判定が必要');
  Logger.log('PASS: 読取専用・LINE送信なし・買い目なし・保存変更なし');
}
