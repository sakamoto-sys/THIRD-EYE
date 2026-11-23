/** THIRD EYE integration v0.1 — validation + Flex preview only.
 * Add as NEW GAS file. Does not create triggers or send real picks.
 * Fixed to the 2026-11-22 Tokyo/Kyoto race day; not a general date resolver.
 */
const TEI = {
  date: '20261122',
  venues: [
    {name:'東京',code:'05',entrySeed:'pw01dde0105202605051120261122/04',oddsSeed:'pw15orl00052026050520261122/51'},
    {name:'京都',code:'08',entrySeed:'pw01dde0108202605061120261122/55',oddsSeed:'pw15orl00082026050620261122/A2'}
  ],
  entryUrl:'https://www.jra.go.jp/JRADB/accessD.html?CNAME=',
  oddsUrl:'https://www.jra.go.jp/JRADB/accessO.html'
};
function teiClean(s) {
  return String(s == null ? '' : s).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ')
    .replace(/&amp;/gi,'&').replace(/&#39;/g,"'").replace(/&quot;/gi,'"')
    .replace(/\s+/g,' ').trim();
}
function teiNorm(s) {return teiClean(s).replace(/\s+/g,'').normalize('NFKC');}
function teiFetchEntry(cname) {
  const r=UrlFetchApp.fetch(TEI.entryUrl+encodeURIComponent(cname),{muteHttpExceptions:true});
  if(r.getResponseCode()!==200) throw new Error('出馬表 HTTP '+r.getResponseCode());
  const html=r.getContentText('Shift_JIS');
  if(!teiClean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||['',''])[1]).includes('出馬表')) throw new Error('出馬表ページではない');
  return html;
}
function teiFetchOdds(cname) {
  const r=UrlFetchApp.fetch(TEI.oddsUrl,{method:'post',contentType:'application/x-www-form-urlencoded',payload:{cname},muteHttpExceptions:true});
  if(r.getResponseCode()!==200) throw new Error('オッズ HTTP '+r.getResponseCode());
  const html=r.getContentText('Shift_JIS');
  if(!teiClean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||['',''])[1]).includes('単勝・複勝オッズ')) throw new Error('単勝オッズページではない');
  return html;
}
function teiLinks(venue) {
  const entry=teiFetchEntry(venue.entrySeed);
  const odds=teiFetchOddsIndex(venue.oddsSeed);
  const e=new Map(),o=new Map();
  for(const m of entry.matchAll(/pw01dde01(\d{2})(\d{8})(\d{2})(\d{8})\/[0-9A-F]+/gi)) {
    const n=Number(m[3]);if(m[1]===venue.code&&m[4]===TEI.date&&n>=1&&n<=12){
      if(e.has(n)&&e.get(n)!==m[0])throw new Error('出馬表リンク重複 '+venue.name+n);e.set(n,m[0]);
    }
  }
  for(const m of odds.matchAll(/pw151ouS3(\d{2})(\d{8})(\d{2})(\d{8})Z\/[0-9A-F]+/gi)) {
    const n=Number(m[3]);if(m[1]===venue.code&&m[4]===TEI.date&&n>=1&&n<=12){
      if(o.has(n)&&o.get(n)!==m[0])throw new Error('オッズリンク重複 '+venue.name+n);o.set(n,m[0]);
    }
  }
  if(e.size!==12||o.size!==12)throw new Error(venue.name+' リンク不足 出馬表'+e.size+' オッズ'+o.size);
  return {entries:e,odds:o};
}
function teiFetchOddsIndex(cname) {
  const r=UrlFetchApp.fetch(TEI.oddsUrl,{method:'post',contentType:'application/x-www-form-urlencoded',payload:{cname},muteHttpExceptions:true});
  if(r.getResponseCode()!==200)throw new Error('オッズ一覧 HTTP '+r.getResponseCode());
  const html=r.getContentText('Shift_JIS');
  if(!teiClean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||['',''])[1]).includes('オッズ レース選択'))throw new Error('オッズレース選択ページではない');
  return html;
}
function teiEntries(html,venue,race) {
  const dateIndex=html.search(/class=["'][^"']*\bdate_line\b/i);
  if(dateIndex<0)throw new Error('発走情報なし');
  const header=teiClean(html.substring(dateIndex,dateIndex+1200));
  if(!header.includes('2026年11月22日')||!new RegExp('\\d+回'+venue+'\\d+日').test(header))throw new Error('開催情報不一致');
  const t=header.match(/発走時刻[：:]\s*(\d{1,2})時(\d{1,2})分/);
  if(!t||Number(t[1])>23||Number(t[2])>59)throw new Error('発走時刻不明');
  const time=String(t[1]).padStart(2,'0')+':'+String(t[2]).padStart(2,'0');
  const horses=new Map();
  for(const row of html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[]) {
    const c=[...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>x[1]);
    if(c.length<8||!/^\d{1,2}$/.test(teiClean(c[1])))continue;
    const number=Number(teiClean(c[1]));
    const name=c[2].match(/<div\b[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i);
    const jockey=c[3].match(/<p\b[^>]*class=["'][^"']*\bjockey\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    if(!name||!jockey)throw new Error('馬名/騎手欠落 '+number);
    if(horses.has(number))throw new Error('出馬表馬番重複 '+number);
    horses.set(number,{number,name:teiClean(name[1]),jockey:teiClean(jockey[1]).replace(/^[☆★△▲◇◆▽▼◎○]+\s*/,'')});
  }
  if(horses.size<1||horses.size>18)throw new Error('出馬表頭数異常 '+horses.size);
  return {venue,race,time,horses};
}
function teiOdds(html) {
  const tables=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)];
  const table=tables.find(m=>/単勝/.test(teiClean(m[0]))&&/馬番/.test(teiClean(m[0])));
  if(!table)throw new Error('オッズ表なし');
  const horses=new Map();
  for(const row of table[0].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[]) {
    const c=[...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>teiClean(x[1]));
    const ix=c.findIndex((s,i)=>i<=2&&/^\d{1,2}$/.test(s));
    if(ix<0)continue;
    const number=Number(c[ix]);if(number<1||number>18)continue;
    const name=c[ix+1]||'',raw=c[ix+2]||'';
    if(!name)throw new Error('オッズ馬名欠落 '+number);
    if(!/^\d+(?:\.\d+)?$/.test(raw))throw new Error('オッズ未発売/欠落 '+number+': '+raw);
    const odds=Number(raw);if(odds<1)throw new Error('オッズ不正 '+number);
    if(horses.has(number))throw new Error('オッズ馬番重複 '+number);
    horses.set(number,{number,name,odds});
  }
  if(horses.size<1||horses.size>18)throw new Error('オッズ頭数異常 '+horses.size);
  return horses;
}
function teiMergedRace(venue,race,links) {
  const e=teiEntries(teiFetchEntry(links.entries.get(race)),venue.name,race);
  const o=teiOdds(teiFetchOdds(links.odds.get(race)));
  if(e.horses.size!==o.size)throw new Error('頭数不一致 出馬表'+e.horses.size+' オッズ'+o.size);
  const horses=[...e.horses.values()].map(h=>{
    const item=o.get(h.number);
    if(!item||teiNorm(item.name)!==teiNorm(h.name))throw new Error('馬番/馬名不一致 '+h.number+' '+h.name+' / '+(item&&item.name));
    return {...h,odds:item.odds};
  });
  const sorted=horses.slice().sort((a,b)=>a.odds-b.odds||a.number-b.number);
  sorted.forEach((h,i)=>h.popularity=i+1); // 同オッズは馬番順の暫定順位。JRA公式人気順位とは限らない。
  return {venue:venue.name,race,time:e.time,horses};
}
/** No LINE send. Checks every horse and saves nothing. */
function testThirdEyeIntegrated334() {
  let total=0,passed=0;
  Logger.log('===== THIRD EYE 出馬表×オッズ 全頭照合 =====');
  for(const venue of TEI.venues){
    const links=teiLinks(venue);
    for(let race=1;race<=12;race++){
      const data=teiMergedRace(venue,race,links);
      total+=data.horses.length;passed++;
      Logger.log(data.venue+race+'R '+data.time+' '+data.horses.length+'頭 MATCH');
    }
  }
  Logger.log('照合成功 '+passed+'/24R '+total+'頭');
  if(passed!==24||total!==334)throw new Error('照合件数不一致');
  Logger.log('PASS: 全334頭の馬番・馬名・単勝オッズ一致');
}
/** Sends a clearly labeled demonstration card. NO predictions or horse numbers. */
function testThirdEyeFlexCardPreview() {
  const props=PropertiesService.getScriptProperties();
  const token=props.getProperty('LINE_CHANNEL_ACCESS_TOKEN');
  const user=props.getProperty('LINE_USER_ID');
  if(!token||!user)throw new Error('LINE認証設定なし');
  const message={type:'flex',altText:'THIRD EYE カード表示テスト（予想ではありません）',contents:{
    type:'bubble',size:'mega',header:{type:'box',layout:'vertical',backgroundColor:'#101827',contents:[
      {type:'text',text:'TEAM THIRD EYE',weight:'bold',color:'#FFFFFF',size:'lg'},
      {type:'text',text:'CARD PREVIEW / 配信テスト',color:'#93C5FD',size:'xs',margin:'sm'}]},
    body:{type:'box',layout:'vertical',contents:[
      {type:'text',text:'LINEカード表示テスト',weight:'bold',size:'lg'},
      {type:'text',text:'実際の予想・買い目ではありません',wrap:true,color:'#B91C1C',size:'sm',margin:'md'},
      {type:'separator',margin:'lg'},
      {type:'text',text:'出馬表とオッズの照合完了後、予想エンジンと接続します。',wrap:true,size:'sm',margin:'lg'},
      {type:'text',text:'1点 500円 / 3連複フォーメーション',size:'sm',margin:'lg',color:'#64748B'}]}
  }};
  const r=UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push',{
    method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+token},
    payload:JSON.stringify({to:user,messages:[message]}),muteHttpExceptions:true
  });
  if(r.getResponseCode()!==200)throw new Error('LINE '+r.getResponseCode()+' '+r.getContentText());
  Logger.log('PASS: LINE Flexプレビュー送信成功（予想ではない）');
}
