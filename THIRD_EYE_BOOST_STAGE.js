/** THIRD EYE BOOST STAGE
 * Requires THIRD_EYE_INTEGRATION.gs and THIRD_EYE_NEXT_STEP.gs.
 * 2026-11-22 Tokyo/Kyoto only. No LINE, no triggers, no predictions.
 */
function teBoostStageRank(race, saturday) {
  const seen = new Set();
  const candidates = race.horses.map(h => {
    const key = teNextJockeyKey(h.jockey);
    if (seen.has(key)) throw new Error(race.venue+race.race+'R 騎手重複: '+h.jockey);
    seen.add(key);
    const s = saturday.get(key);
    return {number:h.number,name:h.name,jockey:h.jockey,odds:h.odds,
      rides:s?s.rides:0,top3:s?s.top3:0,rate:s?s.rate:null};
  });
  const ranked = candidates.filter(h=>h.rides>0).sort((a,b)=>
    b.rate-a.rate || b.rides-a.rides || a.number-b.number);
  // Only riders with verified Saturday rides are eligible. Missing rides are unknown, not 0%.
  const points = new Map();
  ranked.slice(0,3).forEach((h,i)=>points.set(h.number,3-i));
  return candidates.map(h=>({...h,provisionalBoost:points.get(h.number)||0,
    status:h.rides?'土曜のみ':'土曜データなし'}))
    .sort((a,b)=>b.provisionalBoost-a.provisionalBoost||a.number-b.number);
}
function testThirdEyeSaturdayBoost24R() {
  const today=Utilities.formatDate(new Date(),'Asia/Tokyo','yyyyMMdd');
  if(today!=='20261122')throw new Error('2026-11-22専用。現在日付 '+today+' のため停止');
  const saturday=teNextSaturdayStats();
  let races=0,horses=0,unknown=0;
  Logger.log('===== THIRD EYE 土曜暫定BOOST 24R =====');
  for(const venue of TEI.venues){
    const links=teiLinks(venue);
    for(let n=1;n<=12;n++){
      const race=teiMergedRace(venue,n,links);
      const ranked=teBoostStageRank(race,saturday);
      const missing=ranked.filter(h=>h.rides===0).length;
      races++;horses+=ranked.length;unknown+=missing;
      const top=ranked.filter(h=>h.provisionalBoost>0).sort((a,b)=>b.provisionalBoost-a.provisionalBoost);
      Logger.log(race.venue+n+'R '+race.time+' '+ranked.length+'頭 / 土曜成績なし '+missing+'頭');
      top.forEach(h=>Logger.log('  +'+h.provisionalBoost+' '+h.number+'番 '+h.name+' / '+h.jockey+' / '+h.top3+'/'+h.rides+' 複勝率'+(100*h.rate).toFixed(1)+'%'));
    }
  }
  Logger.log('集計 '+races+'R '+horses+'頭 / 土曜成績なし '+unknown+'頭');
  if(races!==24||horses!==334)throw new Error('レース/頭数不一致');
  Logger.log('PASS: 土曜暫定BOOSTのみ。日曜確定結果は未反映。予想・LINE送信なし');
}
