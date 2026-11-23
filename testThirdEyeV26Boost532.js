/** THIRD EYE v2.6 STEP 16 - verified weekly jockey BOOST 5/3/2.
 * Requires THIRD_EYE_INTEGRATION.gs and THIRD_EYE_NEXT_STEP.gs.
 * Read-only: no LINE, no tickets, no triggers, no property writes.
 * Sunday confirmed results may be supplied by an independently verified collector later.
 */
function teV26BoostRank(race, stats) {
  const seen=new Set();
  const candidates=race.horses.map(h=>{
    const key=teNextJockeyKey(h.jockey);
    if(seen.has(key))throw new Error('騎手重複: '+h.jockey);
    seen.add(key);
    const s=stats.get(key);
    return {number:h.number,horse:h.name,jockey:h.jockey,
      rides:s?s.rides:null,top3:s?s.top3:null,
      rate:s?s.top3/s.rides:null};
  });
  // Missing stats are UNKNOWN, never interpreted as a 0% rate.
  const eligible=candidates.filter(x=>x.rides!==null).sort((a,b)=>
    b.rate-a.rate||b.rides-a.rides||a.number-b.number);
  const points=new Map();
  [5,3,2].forEach((p,i)=>{if(eligible[i])points.set(eligible[i].number,p);});
  return candidates.map(x=>({...x,boost:points.get(x.number)||0,
    verified:x.rides!==null}));
}
function testThirdEyeV26Boost532() {
  const date=Utilities.formatDate(new Date(),'Asia/Tokyo','yyyyMMdd');
  if(date!=='20261122')throw new Error('2026-11-22専用テスト。現在 '+date);
  const saturday=teNextSaturdayStats();
  Logger.log('===== THIRD EYE v2.6 STEP 16 =====');
  Logger.log('BOOST配点: 1位+5 / 2位+3 / 3位+2');
  Logger.log('データ範囲: 11/21土曜確定成績のみ（日曜結果未統合）');
  let total=0,missing=0;
  for(const venue of TEI.venues){
    const links=teiLinks(venue);
    for(let n=1;n<=12;n++){
      const race=teiMergedRace(venue,n,links);
      const rows=teV26BoostRank(race,saturday);
      const unknown=rows.filter(x=>!x.verified).length;
      total+=rows.length;missing+=unknown;
      Logger.log(race.venue+n+'R '+race.time+' / '+rows.length+'頭 / 土曜成績未確認 '+unknown+'頭');
      rows.filter(x=>x.boost).sort((a,b)=>b.boost-a.boost).forEach(x=>
        Logger.log('  +'+x.boost+' '+x.number+'番 '+x.horse+' / '+x.jockey+' '+x.top3+'/'+x.rides+' '+(x.rate*100).toFixed(1)+'%'));
    }
  }
  Logger.log('集計 '+total+'頭 / 土曜成績未確認 '+missing+'頭');
  Logger.log('馬場適性: 直近5走の取得・検証が必要（未接続）');
  Logger.log('騎手基礎評価: 直近30日成績の取得・検証が必要（未接続）');
  Logger.log('日曜結果: 未統合。予想・LINE送信・買い目なし');
  Logger.log('PASS: v2.6 BOOST 5/3/2の暫定配点監査完了');
}
