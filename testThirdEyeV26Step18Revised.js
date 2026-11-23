/** THIRD EYE v2.6 STEP 18 revised: SAME-VENUE earlier races only.
 * Depends on THIRD_EYE_INTEGRATION.gs, THIRD_EYE_NEXT_STEP.gs,
 * THIRD_EYE_SUNDAY_STEP.gs, THIRD_EYE_V26_BOOST.gs,
 * THIRD_EYE_V26_BOOST_GUARD.gs.
 * READ ONLY. 2026-11-22 venue configuration is inherited from TEI.
 * No LINE, betting, triggers, or persistent writes.
 */
function teV26R18Time(dateString, hhmm) {
  if(!/^\d{8}$/.test(dateString)||!/^\d{2}:\d{2}$/.test(hhmm)) throw new Error('時刻形式が不正');
  const d=new Date(dateString.slice(0,4)+'-'+dateString.slice(4,6)+'-'+dateString.slice(6,8)+'T'+hhmm+':00+09:00');
  if(!Number.isFinite(d.getTime()))throw new Error('日時変換失敗');
  return d;
}
function teV26R18Snapshot(venueName, raceNo, minutesBefore) {
  minutesBefore=minutesBefore===undefined?15:minutesBefore;
  if(!Number.isInteger(minutesBefore)||minutesBefore<10||minutesBefore>15)throw new Error('発走10〜15分前を指定');
  const now=new Date();
  const today=Utilities.formatDate(now,'Asia/Tokyo','yyyyMMdd');
  if(today!==TEI.date)throw new Error('日付不一致。TEI.date='+TEI.date+' / 今日='+today+'。開催日設定を先に更新する必要あり');
  const venue=TEI.venues.find(v=>v.name===venueName);
  if(!venue||!Number.isInteger(raceNo)||raceNo<1||raceNo>12)throw new Error('競馬場またはレース番号が不正');
  const links=teiLinks(venue);
  const entry=teiEntries(teiFetchEntry(links.entries.get(raceNo)),venue.name,raceNo);
  const start=teV26R18Time(TEI.date,entry.time);
  const cutoff=new Date(start.getTime()-minutesBefore*60000);
  const base={venue:venueName,race:raceNo,start:entry.time,
    cutoff:Utilities.formatDate(cutoff,'Asia/Tokyo','HH:mm:ss')};
  if(now<cutoff)return Object.assign(base,{status:'WAIT',message:'予想開始前'});
  if(now>=start)return Object.assign(base,{status:'EXPIRED',message:'発走時刻以降。過去時点の予想は再作成しない'});
  const saturday=teNextSaturdayStats();
  const confirmed=[],pending=[],errors=[];
  // ONLY earlier race numbers at the SAME venue. Never other venues.
  for(let n=1;n<raceNo;n++){
    try{
      const earlier=teiEntries(teiFetchEntry(links.entries.get(n)),venue.name,n);
      const earlierStart=teV26R18Time(TEI.date,earlier.time);
      if(earlierStart>=cutoff){pending.push(venue.name+n+'R 予想基準時刻までに未発走');continue;}
      const result=teSundayExtractResult(venue,n,links);
      if(result.status==='確定')confirmed.push(result);
      else pending.push(venue.name+n+'R '+result.status);
    }catch(e){errors.push(venue.name+n+'R '+e.message);}
  }
  const observedAt=new Date();
  if(observedAt>=start)throw new Error('取得中に発走時刻到達。スナップショット破棄');
  const merged=teSundayMergeStats(saturday,confirmed);
  const race={venue:venueName,race:raceNo,time:entry.time,horses:[...entry.horses.values()]};
  const gate=teV26BoostGuard(race,merged);
  // Incomplete previous results must be clearly visible; no false full-coverage claim.
  return Object.assign(base,{status:'SNAPSHOT',observedAt:Utilities.formatDate(observedAt,'Asia/Tokyo','HH:mm:ss'),
    confirmed,pending,errors,gate});
}
function testThirdEyeV26Step18Revised() {
  Logger.log('===== THIRD EYE v2.6 STEP 18 改訂：同一会場・前レース =====');
  const today=Utilities.formatDate(new Date(),'Asia/Tokyo','yyyyMMdd');
  if(today!==TEI.date){Logger.log('WAIT: TEI.date='+TEI.date+' / 今日='+today+'。対象開催日の設定が必要');return;}
  let tested=0;
  for(const venue of TEI.venues){
    const links=teiLinks(venue);
    let candidate=null;
    for(let n=1;n<=12;n++){
      const e=teiEntries(teiFetchEntry(links.entries.get(n)),venue.name,n);
      const start=teV26R18Time(TEI.date,e.time);
      const now=new Date();
      if(now<start){candidate=n;break;}
    }
    if(candidate===null){Logger.log(venue.name+': 本日の全レース発走時刻経過。過去予想は作らない');continue;}
    const x=teV26R18Snapshot(venue.name,candidate,15);tested++;
    Logger.log(venue.name+x.race+'R '+x.start+' / 予想開始 '+x.cutoff+' / '+x.status);
    if(x.status!=='SNAPSHOT')continue;
    Logger.log('土曜＋同会場日曜確定 '+x.confirmed.length+'/'+(x.race-1)+'R: '+(x.confirmed.map(r=>r.race+'R').join(',')||'なし'));
    Logger.log('未確定 '+x.pending.length+' / エラー '+x.errors.length);
    x.pending.forEach(s=>Logger.log('PENDING '+s));
    x.errors.forEach(s=>Logger.log('ERROR '+s));
    Logger.log('騎手確認 '+x.gate.verified+'/'+x.gate.total+' / BOOST '+(x.gate.eligible?'暫定可':'保留'));
    x.gate.rows.filter(r=>r.boost).sort((a,b)=>b.boost-a.boost)
      .forEach(r=>Logger.log('  +'+r.boost+' '+r.number+'番 '+r.horse+' '+r.jockey+' '+r.top3+'/'+r.rides));
  }
  Logger.log('PASS: 対象 '+tested+'会場。読み取り専用、LINE・買い目・保存変更なし');
}
