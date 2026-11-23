/** THIRD EYE STEP 15 — 採点接続監査（2026-11-22専用）
 * 依存: THIRD_EYE_INTEGRATION.gs / THIRD_EYE_NEXT_STEP.gs /
 * THIRD_EYE_BOOST_STAGE.gs / THIRD_EYE_LIVE.gs
 * 読み取り専用。LINE送信、買い目生成、トリガー操作、保存変更なし。
 */
function testThirdEyeScoreReadiness() {
  const today=Utilities.formatDate(new Date(),'Asia/Tokyo','yyyyMMdd');
  if(today!=='20261122')throw new Error('2026-11-22専用。現在日付='+today);
  if(typeof teiLinks!=='function'||typeof teiMergedRace!=='function'||
     typeof teNextSaturdayStats!=='function'||typeof teBoostStageRank!=='function'||
     typeof thirdEyeLiveOddsPoints!=='function')
    throw new Error('必要な既存GSファイルが不足しています');
  Logger.log('===== THIRD EYE STEP 15 採点接続監査 =====');
  Logger.log('確認日時(JST): '+Utilities.formatDate(new Date(),'Asia/Tokyo','yyyy-MM-dd HH:mm:ss'));
  const sat=teNextSaturdayStats();
  const venue=TEI.venues.find(v=>v.name==='東京');
  if(!venue)throw new Error('東京の設定なし');
  const links=teiLinks(venue);
  const race=teiMergedRace(venue,1,links);
  const boost=teBoostStageRank(race,sat);
  const boostByNumber=new Map(boost.map(h=>[h.number,h]));
  let missingBias=0,missingRider=0,unknownJockey=0;
  const rows=race.horses.map(h=>{
    const b=boostByNumber.get(h.number);
    if(!b)throw new Error('BOOST照合不能: '+h.number);
    if(b.rides===0)unknownJockey++;
    if(!Number.isFinite(h.biasPoints))missingBias++;
    if(!Number.isFinite(h.riderPoints))missingRider++;
    return {number:h.number,name:h.name,odds:h.odds,
      oddsPoints:thirdEyeLiveOddsPoints(h.odds),
      provisionalBoost:b.provisionalBoost,
      hasBias:Number.isFinite(h.biasPoints),hasRider:Number.isFinite(h.riderPoints),
      rides:b.rides};
  });
  Logger.log('東京1R '+race.time+' / '+rows.length+'頭');
  Logger.log('単勝オッズ採点: '+rows.length+'/'+rows.length+'頭 接続済み');
  Logger.log('土曜暫定BOOST: 接続済み / 土曜騎乗なし '+unknownJockey+'頭');
  Logger.log('馬場適性点(biasPoints) 未接続: '+missingBias+'頭');
  Logger.log('騎手評価点(riderPoints) 未接続: '+missingRider+'頭');
  Logger.log('日曜確定結果: 未接続（この監査では取得しない）');
  rows.slice().sort((a,b)=>a.odds-b.odds||a.number-b.number).slice(0,5)
    .forEach(h=>Logger.log(h.number+'番 '+h.name+' 単勝'+h.odds+'倍 / オッズ点'+h.oddsPoints+
      ' / 土曜暫定BOOST+'+h.provisionalBoost+' / 馬場点'+(h.hasBias?'あり':'未接続')+
      ' / 騎手点'+(h.hasRider?'あり':'未接続')));
  if(missingBias||missingRider){
    Logger.log('BLOCK: 本番採点に必要な項目が未接続。仮点で埋めず、予想・買い目・LINE送信を停止');
  } else {
    Logger.log('採点入力項目あり。ただし算出根拠・日曜BOOST・人気順位の妥当性は別途検証が必要');
  }
  Logger.log('PASS: 読み取り専用監査完了');
}
