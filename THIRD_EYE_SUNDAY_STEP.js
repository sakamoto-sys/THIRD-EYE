/** THIRD EYE Sunday results — read-only diagnostic.
 * Requires THIRD_EYE_INTEGRATION.gs and THIRD_EYE_NEXT_STEP.gs.
 * Run testThirdEyeSundayResultProbe. Does not write properties, send LINE or install triggers.
 */
function teSundayExtractResult(venue, raceNo, links) {
  const entryCname=links.entries.get(raceNo);
  if(!entryCname)throw new Error('出馬表リンクなし '+venue.name+raceNo);
  const html=teiFetchEntry(entryCname);
  // JRA result CNAME is embedded in the race's entry page. Do not guess tokens.
  const found=[...html.matchAll(/pw01sde1(\d{2})(\d{8})(\d{2})(\d{8})\/[0-9A-F]+/gi)]
    .filter(m=>m[1]===venue.code&&m[4]===TEI.date&&Number(m[3])===raceNo)
    .map(m=>m[0]);
  const unique=[...new Set(found)];
  if(unique.length===0)return {status:'未確定または結果リンク未掲載',venue:venue.name,race:raceNo};
  if(unique.length!==1)throw new Error('結果リンクが複数 '+venue.name+raceNo+' '+unique.length);
  const response=UrlFetchApp.fetch('https://www.jra.go.jp/JRADB/accessS.html?CNAME='+encodeURIComponent(unique[0]),{muteHttpExceptions:true});
  if(response.getResponseCode()!==200)throw new Error('結果HTTP '+response.getResponseCode());
  const resultHtml=response.getContentText('Shift_JIS');
  const title=teiClean((resultHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||['',''])[1]);
  if(!title.includes('レース結果'))throw new Error('結果ページではない '+title);
  const rows=resultHtml.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[];
  const results=[];let scratched=0;
  for(const row of rows){
    const cells=[...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m=>teiClean(m[1]));
    if(cells.length<7)continue;
    const rank=cells[0];
    if(/取消|除外/.test(rank)){scratched++;continue;}
    if(!/^\d+$/.test(rank)&&!/中止/.test(rank))continue;
    if(!/^\d{1,2}$/.test(cells[2])||!cells[3]||!cells[6])throw new Error('結果列構造不一致 '+venue.name+raceNo);
    results.push({number:Number(cells[2]),horse:cells[3],jockey:cells[6],top3:/^\d+$/.test(rank)&&Number(rank)<=3});
  }
  if(!results.length||results.filter(x=>x.top3).length!==3)throw new Error('結果が不完全 '+venue.name+raceNo+' / '+results.length+'頭');
  if(new Set(results.map(x=>x.number)).size!==results.length)throw new Error('馬番重複 '+venue.name+raceNo);
  return {status:'確定',venue:venue.name,race:raceNo,rides:results.length,scratched,results};
}
function teSundayMergeStats(saturday,confirmed){
  const merged=new Map([...saturday].map(([key,s])=>[key,{name:s.name,rides:s.rides,top3:s.top3}]));
  for(const race of confirmed)for(const r of race.results){
    const key=teNextJockeyKey(r.jockey);
    const s=merged.get(key)||{name:r.jockey,rides:0,top3:0};
    s.rides++;if(r.top3)s.top3++;merged.set(key,s);
  }
  for(const s of merged.values())s.rate=s.top3/s.rides;
  return merged;
}
function testThirdEyeSundayResultProbe(){
  const date=Utilities.formatDate(new Date(),'Asia/Tokyo','yyyyMMdd');
  if(date!=='20261122')throw new Error('2026-11-22専用。現在 '+date+'。過去日の再検証は別関数が必要');
  const saturday=teNextSaturdayStats();
  Logger.log('===== THIRD EYE 日曜結果取得診断（東京・京都1Rのみ）=====');
  const confirmed=[];
  for(const venue of TEI.venues){
    const links=teiLinks(venue);
    const r=teSundayExtractResult(venue,1,links);
    Logger.log(venue.name+'1R: '+r.status+(r.rides?' / '+r.rides+'騎乗 / 取消除外'+r.scratched:''));
    if(r.status==='確定')confirmed.push(r);
  }
  const merged=teSundayMergeStats(saturday,confirmed);
  Logger.log('土曜騎手数 '+saturday.size+' / 日曜確定 '+confirmed.length+'R / 統合騎手数 '+merged.size);
  const ranking=[...merged.values()].sort((a,b)=>b.rate-a.rate||b.rides-a.rides||a.name.localeCompare(b.name,'ja'));
  ranking.slice(0,10).forEach((s,i)=>Logger.log((i+1)+'位 '+s.name+' '+s.top3+'/'+s.rides+' 複勝率'+(100*s.rate).toFixed(1)+'%'));
  Logger.log('PASS: 診断のみ。保存変更なし・LINE送信なし・買い目なし');
}
