/** THIRD EYE v2.6 STEP 19 — 同会場・直前レースまでの確定結果を統合。
 * 依存: THIRD_EYE_INTEGRATION.gs / THIRD_EYE_NEXT_STEP.gs /
 * THIRD_EYE_SUNDAY_STEP.gs / THIRD_EYE_V26_BOOST.gs /
 * THIRD_EYE_V26_BOOST_GUARD.gs / THIRD_EYE_V26_STEP18_REVISED.gs
 * 読取専用。LINE、買い目、トリガー、永続保存なし。
 * 現行TEI設定（2026-11-22 東京・京都）専用。
 */
function teV26S19Aggregate(venueName, targetRace, cutoff, earlierRaces, saturday, confirmedAt) {
  if (!Number.isInteger(targetRace) || targetRace < 1 || targetRace > 12) throw new Error('対象R不正');
  if (!(cutoff instanceof Date) || !Number.isFinite(cutoff.getTime())) throw new Error('基準時刻不正');
  const seen = new Set(), accepted = [], pending = [], errors = [];
  for (const item of earlierRaces) {
    if (item.venue !== venueName || !Number.isInteger(item.race) || item.race < 1 || item.race >= targetRace) {
      errors.push('対象外レースを拒否 '+item.venue+item.race+'R'); continue;
    }
    const id = item.venue + ':' + item.race;
    if (seen.has(id)) {errors.push('重複結果を拒否 '+id); continue;}
    seen.add(id);
    if (!(item.start instanceof Date) || item.start >= cutoff) {
      pending.push(id+' 予想基準時刻までに未発走'); continue;
    }
    if (item.status !== '確定') {pending.push(id+' 未確定'); continue;}
    // 確定を観測した時刻が基準時刻を超えた結果は使わない。
    const observed = confirmedAt && confirmedAt[id];
    if (!(observed instanceof Date) || observed > cutoff) {
      pending.push(id+' 基準時刻以前の確定確認なし'); continue;
    }
    if (!Array.isArray(item.results) || item.results.filter(x=>x.top3).length!==3) {
      errors.push(id+' 結果の整合性不足'); continue;
    }
    accepted.push(item);
  }
  const merged = teSundayMergeStats(saturday, accepted);
  return {accepted, pending, errors, merged};
}
function teV26S19Live(venueName, targetRace) {
  const now = new Date();
  const today = Utilities.formatDate(now,'Asia/Tokyo','yyyyMMdd');
  if (today !== TEI.date) throw new Error('開催日不一致。現行TEI.date='+TEI.date+' / 今日='+today);
  const venue = TEI.venues.find(v=>v.name===venueName);
  if (!venue || !Number.isInteger(targetRace) || targetRace<1 || targetRace>12) throw new Error('対象指定不正');
  const links = teiLinks(venue);
  const entry = teiEntries(teiFetchEntry(links.entries.get(targetRace)),venueName,targetRace);
  const start = teV26R18Time(TEI.date,entry.time);
  const cutoff = new Date(start.getTime()-15*60000);
  if (now < cutoff) return {status:'WAIT',venue:venueName,race:targetRace,start:entry.time};
  if (now >= start) return {status:'EXPIRED',venue:venueName,race:targetRace,start:entry.time};
  // 重要: 15分前を過ぎた時刻で初めて結果を照会すると、15分前時点の確定状態は復元できない。
  // STEP19では基準時刻後に取得した結果を採点へ混入させず、観測時刻で厳密に判定する。
  const saturday = teNextSaturdayStats();
  const earlier = [], observed = {};
  for (let n=1; n<targetRace; n++) {
    const e=teiEntries(teiFetchEntry(links.entries.get(n)),venueName,n);
    const raceStart=teV26R18Time(TEI.date,e.time);
    if (raceStart >= cutoff) {
      earlier.push({venue:venueName,race:n,start:raceStart,status:'未発走'}); continue;
    }
    try {
      const r=teSundayExtractResult(venue,n,links);
      const checked=new Date();
      if (r.status==='確定') observed[venueName+':'+n]=checked;
      earlier.push(Object.assign({},r,{venue:venueName,race:n,start:raceStart}));
    } catch(err) {
      earlier.push({venue:venueName,race:n,start:raceStart,status:'取得失敗'});
      Logger.log('ERROR '+venueName+n+'R '+err.message);
    }
  }
  const out=teV26S19Aggregate(venueName,targetRace,cutoff,earlier,saturday,observed);
  const gate=teV26BoostGuard({venue:venueName,race:targetRace,time:entry.time,horses:[...entry.horses.values()]},out.merged);
  return {status:'AUDIT',venue:venueName,race:targetRace,start:entry.time,
    cutoff:Utilities.formatDate(cutoff,'Asia/Tokyo','HH:mm:ss'),
    confirmed:out.accepted.length,pending:out.pending,errors:out.errors,gate};
}
function testThirdEyeV26Step19() {
  Logger.log('===== THIRD EYE v2.6 STEP 19 =====');
  // 再現可能な単体試験: 他会場・未来R・重複・基準時刻後の結果を除外する。
  const cutoff=new Date('2026-11-22T12:25:00+09:00');
  const s=new Map();
  const result=[{jockey:'A',top3:true},{jockey:'B',top3:true},{jockey:'C',top3:true},{jockey:'D',top3:false}];
  const sample=(venue,race,start,status)=>({venue,race,start:new Date('2026-11-22T'+start+':00+09:00'),status,results:result});
  const earlier=[sample('東京',1,'09:50','確定'),sample('東京',2,'10:20','確定'),
    sample('東京',2,'10:20','確定'),sample('京都',1,'10:05','確定'),
    sample('東京',6,'12:40','確定'),sample('東京',5,'12:10','未確定')];
  const times={'東京:1':new Date('2026-11-22T10:10:00+09:00'),
    '東京:2':new Date('2026-11-22T12:26:00+09:00')};
  const x=teV26S19Aggregate('東京',6,cutoff,earlier,s,times);
  if (x.accepted.length!==1 || x.merged.size!==4 || x.errors.length!==3 || x.pending.length!==2)
    throw new Error('単体試験FAIL: accepted='+x.accepted.length+' errors='+x.errors.length+' pending='+x.pending.length);
  Logger.log('PASS: 同一会場のみ / 前Rのみ / 重複排除 / 確定確認時刻 / 未確定除外');
  Logger.log('模擬データ: 採用1R・拒否3件・保留2件（予想には不使用）');
  const today=Utilities.formatDate(new Date(),'Asia/Tokyo','yyyyMMdd');
  if(today!==TEI.date){Logger.log('WAIT: 現行開催日 '+TEI.date+' 以外では実データ取得しない');return;}
  for(const venue of TEI.venues){
    const links=teiLinks(venue);
    let candidate=null;
    for(let n=1;n<=12;n++){
      const e=teiEntries(teiFetchEntry(links.entries.get(n)),venue.name,n);
      if(new Date()<teV26R18Time(TEI.date,e.time)){candidate=n;break;}
    }
    if(candidate===null){Logger.log(venue.name+' 全レース発走済み');continue;}
    const y=teV26S19Live(venue.name,candidate);
    Logger.log(venue.name+candidate+'R '+y.start+' / '+y.status);
    if(y.status==='AUDIT'){
      Logger.log('日曜確定採用 '+y.confirmed+'R / 保留 '+y.pending.length+' / エラー '+y.errors.length);
      Logger.log('BOOST '+(y.gate.eligible?'暫定可':'保留')+' / '+y.gate.verified+'/'+y.gate.total+'騎手');
      y.pending.forEach(v=>Logger.log('PENDING '+v));
      y.errors.forEach(v=>Logger.log('ERROR '+v));
    }
  }
  Logger.log('PASS: 読取専用。LINE送信・買い目・保存変更なし');
}
