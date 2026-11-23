/** THIRD EYE v2.6 STEP 20 — 時刻付き日曜結果保存（検証版）
 * Dependencies: THIRD_EYE_INTEGRATION.gs, THIRD_EYE_NEXT_STEP.gs,
 * THIRD_EYE_SUNDAY_STEP.gs, THIRD_EYE_V26_STEP18_REVISED.gs,
 * THIRD_EYE_V26_BOOST_GUARD.gs.
 * testThirdEyeV26Step20DryRun: read-only; no network requests.
 * collectThirdEyeV26Step20: explicitly writes confirmed Sunday results to Script Properties.
 * auditThirdEyeV26Step20: read-only; audits saved data for next unstarted race.
 * No LINE, tickets, triggers or automatic scheduling.
 * Current TEI config is 2026-11-22 Tokyo/Kyoto only.
 */
const TEV26S20_PREFIX = 'THIRD_EYE_V26_SUN_OBS_';
function teV26S20Key(date, venue, race) {
  if(!/^\d{8}$/.test(date)||!/^(東京|中山|京都|阪神)$/.test(venue)||!Number.isInteger(race)||race<1||race>12)
    throw new Error('保存キー指定不正');
  return TEV26S20_PREFIX+date+'_'+venue+'_'+race;
}
function teV26S20Validate(x) {
  if(!x || x.status!=='確定' || !Array.isArray(x.results) || x.results.length<3) throw new Error('結果が未確定・不完全');
  if(x.results.filter(r=>r.top3).length!==3) throw new Error('3着以内の数が不正');
  if(new Set(x.results.map(r=>r.number)).size!==x.results.length) throw new Error('馬番重複');
  if(x.results.some(r=>!r.jockey||!Number.isInteger(r.number))) throw new Error('騎手・馬番が不正');
  return true;
}
function teV26S20Read(date, venue, race) {
  const raw=PropertiesService.getScriptProperties().getProperty(teV26S20Key(date,venue,race));
  if(!raw)return null;
  const obj=JSON.parse(raw);
  if(obj.date!==date||obj.venue!==venue||obj.race!==race)throw new Error('保存結果の識別子不一致');
  teV26S20Validate(obj);
  if(!obj.observedAt||!Number.isFinite(new Date(obj.observedAt).getTime()))throw new Error('観測日時不正');
  return obj;
}
function teV26S20Store(date, venue, race, result, observedAt) {
  teV26S20Validate(result);
  const key=teV26S20Key(date,venue,race);
  const props=PropertiesService.getScriptProperties();
  const existing=teV26S20Read(date,venue,race);
  if(existing) {
    const oldRows=JSON.stringify(existing.results);
    if(oldRows!==JSON.stringify(result.results)) throw new Error('既存結果と不一致。上書き禁止 '+venue+race+'R');
    return 'ALREADY_SAVED';
  }
  const snapshot={date,venue,race,status:'確定',observedAt:observedAt.toISOString(),
    results:result.results,rides:result.rides,scratched:result.scratched};
  props.setProperty(key,JSON.stringify(snapshot));
  const reread=teV26S20Read(date,venue,race);
  if(!reread||reread.observedAt!==snapshot.observedAt)throw new Error('保存検証失敗 '+venue+race+'R');
  return 'SAVED';
}
function teV26S20MergeAt(venueName,targetRace,cutoff,saturday) {
  const date=TEI.date;
  const confirmed=[],pending=[];
  for(let n=1;n<targetRace;n++){
    const saved=teV26S20Read(date,venueName,n);
    if(!saved){pending.push(venueName+n+'R 未保存');continue;}
    if(new Date(saved.observedAt)>cutoff){pending.push(venueName+n+'R 基準時刻より後に確認');continue;}
    confirmed.push(saved);
  }
  return {confirmed,pending,merged:teSundayMergeStats(saturday,confirmed)};
}
function teV26S20DateGuard() {
  const today=Utilities.formatDate(new Date(),'Asia/Tokyo','yyyyMMdd');
  if(today!==TEI.date)throw new Error('日付不一致。今日='+today+' TEI.date='+TEI.date+'。開催設定を更新するまで停止');
}
function collectThirdEyeV26Step20() {
  teV26S20DateGuard();
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))throw new Error('別の収集処理が実行中');
  try {
    Logger.log('===== STEP20 確定結果の時刻付き収集 =====');
    let saved=0,existing=0,pending=0,errors=0;
    for(const venue of TEI.venues){
      const links=teiLinks(venue);
      for(let n=1;n<=12;n++){
        try {
          if(teV26S20Read(TEI.date,venue.name,n)){existing++;continue;}
          const entry=teiEntries(teiFetchEntry(links.entries.get(n)),venue.name,n);
          const start=teV26R18Time(TEI.date,entry.time);
          if(new Date()<=start){pending++;continue;}
          const result=teSundayExtractResult(venue,n,links);
          const observed=new Date(); // confirmation is not backdated to race start
          if(result.status!=='確定'){pending++;continue;}
          const status=teV26S20Store(TEI.date,venue.name,n,result,observed);
          if(status==='SAVED')saved++;else existing++;
          Logger.log(venue.name+n+'R '+status+' 観測='+Utilities.formatDate(observed,'Asia/Tokyo','HH:mm:ss'));
        }catch(e){errors++;Logger.log('ERROR '+venue.name+n+'R '+e.message);}
      }
    }
    Logger.log('収集結果 保存='+saved+' 既存='+existing+' 未確定/未発走='+pending+' エラー='+errors);
    Logger.log('LINE・買い目・トリガーなし。手動収集のみ。');
  } finally {lock.releaseLock();}
}
function auditThirdEyeV26Step20() {
  teV26S20DateGuard();
  Logger.log('===== STEP20 保存結果によるBOOST監査 =====');
  const saturday=teNextSaturdayStats();
  for(const venue of TEI.venues){
    const links=teiLinks(venue);
    let target=null,entry=null;
    for(let n=1;n<=12;n++){
      const e=teiEntries(teiFetchEntry(links.entries.get(n)),venue.name,n);
      if(new Date()<teV26R18Time(TEI.date,e.time)){target=n;entry=e;break;}
    }
    if(!target){Logger.log(venue.name+' 全R発走済み');continue;}
    const cutoff=new Date(teV26R18Time(TEI.date,entry.time).getTime()-15*60000);
    const x=teV26S20MergeAt(venue.name,target,cutoff,saturday);
    const gate=teV26BoostGuard({venue:venue.name,race:target,time:entry.time,horses:[...entry.horses.values()]},x.merged);
    Logger.log(venue.name+target+'R 予想基準='+Utilities.formatDate(cutoff,'Asia/Tokyo','HH:mm:ss')+
      ' 保存済採用='+x.confirmed.length+'R 未採用='+x.pending.length+' BOOST='+(gate.eligible?'暫定可':'保留'));
    x.pending.forEach(s=>Logger.log('PENDING '+s));
  }
  Logger.log('PASS: 保存済み結果の監査。変更・LINE・買い目なし');
}
function testThirdEyeV26Step20DryRun() {
  Logger.log('===== STEP20 時刻付き保存ロジック単体検証 =====');
  const a={status:'確定',results:[{number:1,jockey:'A',top3:true},{number:2,jockey:'B',top3:true},{number:3,jockey:'C',top3:true},{number:4,jockey:'D',top3:false}]};
  teV26S20Validate(a);
  let rejected=false;
  try{teV26S20Validate({status:'未確定',results:a.results});}catch(e){rejected=true;}
  if(!rejected)throw new Error('未確定除外FAIL');
  const cutoff=new Date('2026-11-22T12:25:00+09:00');
  if(!(new Date('2026-11-22T12:24:00+09:00')<=cutoff) ||
      !(new Date('2026-11-22T12:26:00+09:00')>cutoff))throw new Error('時刻判定FAIL');
  Logger.log('PASS: 確定検証・未確定除外・観測時刻比較');
  Logger.log('保存・ネットワーク・LINE・買い目・トリガーなし');
}

/** THIRD EYE v2.6 STEP21 — 日曜結果の5分間隔自動収集（安全版）
 * STEP20を変更せずに利用。LINE送信・予想・買い目生成なし。
 * 2026-11-22 東京・京都限定。日付が変われば自動収集は停止（トリガーは残る）。
 * まず testThirdEyeV26Step21DryRun を実行。
 * その後 installThirdEyeV26Step21 を手動実行して初めてトリガーを作成。
 * 解除は uninstallThirdEyeV26Step21。
 */
const TEV26S21_HANDLER = 'runThirdEyeV26Step21';
const TEV26S21_START_MIN = 9 * 60 + 45; // 09:45 JST
const TEV26S21_END_MIN = 17 * 60 + 15;  // 17:15 JST

function teV26S21State(now) {
  const d = now || new Date();
  const day = Utilities.formatDate(d, 'Asia/Tokyo', 'yyyyMMdd');
  const hm = Utilities.formatDate(d, 'Asia/Tokyo', 'HH:mm').split(':');
  const minutes = Number(hm[0]) * 60 + Number(hm[1]);
  if (typeof TEI === 'undefined' || !TEI || TEI.date !== '20261122')
    return {run:false, reason:'TEI設定が20261122ではない'};
  if (day !== '20261122') return {run:false, reason:'対象日ではない: '+day};
  if (minutes < TEV26S21_START_MIN || minutes > TEV26S21_END_MIN)
    return {run:false, reason:'収集時間外: '+hm.join(':')};
  if (!Array.isArray(TEI.venues) || TEI.venues.length !== 2 ||
      TEI.venues.map(v=>v.name).sort().join(',') !== '京都,東京')
    return {run:false, reason:'開催場設定が東京・京都の2場ではない'};
  return {run:true, reason:'対象日・時間・会場OK'};
}

function teV26S21Triggers() {
  return ScriptApp.getProjectTriggers().filter(t =>
    t.getHandlerFunction() === TEV26S21_HANDLER);
}

function testThirdEyeV26Step21DryRun() {
  Logger.log('===== STEP21 トリガー安全検証（読取のみ） =====');
  const fixtures = [
    ['2026-11-22T09:44:00+09:00', false],
    ['2026-11-22T09:45:00+09:00', true],
    ['2026-11-22T12:00:00+09:00', true],
    ['2026-11-22T17:16:00+09:00', false],
    ['2026-11-23T12:00:00+09:00', false]
  ];
  fixtures.forEach(([s, expected]) => {
    const actual = teV26S21State(new Date(s));
    if (actual.run !== expected) throw new Error('時刻判定FAIL '+s+' '+actual.reason);
  });
  const existing = teV26S21Triggers();
  Logger.log('PASS: 時間帯・対象日・会場ガード');
  Logger.log('既存STEP21トリガー='+existing.length+'件');
  Logger.log('現在の判定='+teV26S21State().reason);
  Logger.log('保存・ネットワーク・LINE・買い目・トリガー作成なし');
}

function installThirdEyeV26Step21() {
  const state = teV26S21State();
  if (!state.run && state.reason.indexOf('収集時間外') !== 0)
    throw new Error('トリガー作成停止: '+state.reason);
  if (typeof collectThirdEyeV26Step20 !== 'function')
    throw new Error('STEP20収集関数がありません');
  const existing = teV26S21Triggers();
  if (existing.length > 1) throw new Error('STEP21トリガー重複を検出。自動変更せず停止: '+existing.length);
  if (existing.length === 1) {
    Logger.log('ALREADY_INSTALLED: STEP21トリガーは既に1件あります');
    return;
  }
  ScriptApp.newTrigger(TEV26S21_HANDLER).timeBased().everyMinutes(5).create();
  Logger.log('INSTALLED: 5分間隔トリガー1件。対象日は2026-11-22、収集時間09:45-17:15 JST');
  Logger.log('LINE・予想・買い目なし。停止する場合は uninstallThirdEyeV26Step21');
}

function runThirdEyeV26Step21() {
  const state = teV26S21State();
  if (!state.run) {
    Logger.log('SKIP STEP21: '+state.reason);
    return;
  }
  Logger.log('STEP21 自動収集開始: '+Utilities.formatDate(new Date(),'Asia/Tokyo','yyyy-MM-dd HH:mm:ss'));
  // STEP20が持つ排他ロック、日付ガード、確定結果チェック、保存済みスキップを再利用
  collectThirdEyeV26Step20();
}

function uninstallThirdEyeV26Step21() {
  const triggers = teV26S21Triggers();
  triggers.forEach(t => ScriptApp.deleteTrigger(t));
  Logger.log('REMOVED: STEP21トリガー '+triggers.length+'件');
  Logger.log('STEP20で既に保存した結果は削除していません');
}

/** TEAM THIRD EYE v2.6 STEP22 — prediction connection audit (read-only).
 * Dependencies: STEP20, BOOST_GUARD, INTEGRATION, NEXT_STEP, STEP18_REVISED,
 * and the existing LIVE scoring engine. Does not send LINE, place bets,
 * create triggers or write Script Properties.
 * Run testThirdEyeV26Step22DryRun first, then auditThirdEyeV26Step22Live.
 */
function teV26S22Compatibility() {
  const checks={teiLinks:typeof teiLinks,teiMergedRace:typeof teiMergedRace,
    teiEntries:typeof teiEntries,teiFetchEntry:typeof teiFetchEntry,
    teV26R18Time:typeof teV26R18Time,teV26S20MergeAt:typeof teV26S20MergeAt,
    teV26BoostGuard:typeof teV26BoostGuard,teNextSaturdayStats:typeof teNextSaturdayStats,
    thirdEyeLiveScore:typeof thirdEyeLiveScore,thirdEyeLiveOddsPoints:typeof thirdEyeLiveOddsPoints};
  const missing=Object.keys(checks).filter(n=>checks[n]!=='function');
  if(missing.length)throw new Error('依存関数がありません: '+missing.join(', '));
  return true;
}
function teV26S22ScoreCompatibility() {
  const sample={number:1,name:'検証用',odds:6,popularity:4,biasPoints:1,
    riderPoints:1,jockeyBoost:5};
  try {
    const r=thirdEyeLiveScore(sample);
    if(!Number.isFinite(r.score))return 'BLOCK: 5点BOOSTの採点結果が数値ではない';
    return 'PASS: BOOST+5を受理';
  } catch(e) {return 'BLOCK: 旧採点エンジンがBOOST+5を拒否: '+e.message;}
}
function testThirdEyeV26Step22DryRun() {
  Logger.log('===== STEP22 予想エンジン接続・安全監査 =====');
  teV26S22Compatibility();
  const compatibility=teV26S22ScoreCompatibility();
  Logger.log('BOOST 5/3/2と採点関数の互換性: '+compatibility);
  const h={number:1,name:'検証用',odds:6,popularity:4,jockey:'検証騎手'};
  const absent=['biasPoints','riderPoints'].filter(k=>!Number.isFinite(h[k]));
  if(absent.length!==2)throw new Error('欠損検知テスト失敗');
  Logger.log('PASS: 不足項目を0点等で代用せず検出: '+absent.join(', '));
  Logger.log('PASS: ネットワーク・保存・LINE・買い目・トリガー操作なし');
  Logger.log(compatibility.indexOf('BLOCK:')===0?'STATUS: BLOCKED（本番予想禁止）':'STATUS: 採点互換性のみ確認、本番予想は別途監査');
}
function auditThirdEyeV26Step22Live() {
  teV26S22Compatibility();
  const now=new Date(),day=Utilities.formatDate(now,'Asia/Tokyo','yyyyMMdd');
  if(day!==TEI.date)throw new Error('対象日ではありません: '+day+' / TEI.date='+TEI.date);
  const saturday=teNextSaturdayStats();
  Logger.log('===== STEP22 次レース・採点入力監査 =====');
  Logger.log('BOOST互換性: '+teV26S22ScoreCompatibility());
  for(const venue of TEI.venues){
    try {
      const links=teiLinks(venue);
      let selected=null;
      for(let n=1;n<=12;n++){
        const entry=teiEntries(teiFetchEntry(links.entries.get(n)),venue.name,n);
        const post=teV26R18Time(TEI.date,entry.time);
        if(now<post){selected={n,entry,post};break;}
      }
      if(!selected){Logger.log(venue.name+': 全レース発走済み');continue;}
      const cutoff=new Date(selected.post.getTime()-15*60000);
      if(now<cutoff){Logger.log(venue.name+selected.n+'R '+selected.entry.time+' / WAIT 予想基準='+Utilities.formatDate(cutoff,'Asia/Tokyo','HH:mm'));continue;}
      const race=teiMergedRace(venue,selected.n,links);
      const merge=teV26S20MergeAt(venue.name,selected.n,cutoff,saturday);
      const gate=teV26BoostGuard(race,merge.merged);
      const missingBias=race.horses.filter(h=>!Number.isFinite(h.biasPoints)).length;
      const missingRider=race.horses.filter(h=>!Number.isFinite(h.riderPoints)).length;
      Logger.log(venue.name+selected.n+'R '+race.horses.length+'頭 / 保存日曜採用='+merge.confirmed.length+'R / 保留='+merge.pending.length+'R');
      Logger.log('BOOST品質='+ (gate.eligible?'暫定可':'保留')+' / '+gate.verified+'/'+gate.total+'人');
      Logger.log('直近5走適性点 未接続='+missingBias+'頭 / 騎手30日基礎点 未接続='+missingRider+'頭');
      Logger.log('STATUS: BLOCKED / 本番採点・買い目・LINEなし');
    } catch(e){Logger.log('ERROR '+venue.name+': '+e.message);}
  }
  Logger.log('PASS: 読取専用監査終了（予想完成を意味しません）');
}

/** TEAM THIRD EYE v2.6 STEP23 — safe standalone score compatibility.
 * Add as a NEW .gs file. Does not replace thirdEyeLiveScore.
 * Test: testThirdEyeV26Step23DryRun
 * No network, Properties, triggers, tickets or LINE.
 */
function teV26S23Score(horse) {
  if (!horse || typeof horse !== 'object') throw new Error('馬データが不正');
  const required=['odds','popularity','biasPoints','riderPoints','jockeyBoost'];
  required.forEach(function(k){
    if(!Number.isFinite(horse[k])) throw new Error((horse.name||'馬')+': '+k+' が未確定');
  });
  if(horse.odds<1) throw new Error('単勝オッズが不正');
  if(!Number.isInteger(horse.popularity)||horse.popularity<1) throw new Error('人気順位が不正');
  if(horse.biasPoints<0.5||horse.biasPoints>2) throw new Error('馬場適性点が範囲外');
  if(horse.riderPoints<0||horse.riderPoints>2) throw new Error('騎手基礎点が範囲外');
  if(![0,2,3,5].includes(horse.jockeyBoost)) throw new Error('騎手BOOSTが不正');
  if(typeof thirdEyeLiveOddsPoints!=='function') throw new Error('旧オッズ採点関数が未定義');
  const oddsPoints=thirdEyeLiveOddsPoints(horse.odds);
  if(!Number.isFinite(oddsPoints)) throw new Error('オッズ点が不正');
  const excessPenalty=horse.popularity<=3?0.5:0;
  return Object.assign({},horse,{
    oddsPoints:oddsPoints,excessPenalty:excessPenalty,
    score:oddsPoints+horse.biasPoints+horse.riderPoints+horse.jockeyBoost-excessPenalty
  });
}
function testThirdEyeV26Step23DryRun(){
  Logger.log('===== STEP23 v2.6採点互換性・単体検証 =====');
  const base={name:'模擬馬',odds:6,popularity:4,biasPoints:1.5,riderPoints:1};
  const expected={0:7.5,2:9.5,3:10.5,5:12.5}; // odds=5, bias=1.5, rider=1
  [0,2,3,5].forEach(function(boost){
    const x=teV26S23Score(Object.assign({},base,{jockeyBoost:boost}));
    if(x.score!==expected[boost])throw new Error('BOOST '+boost+' 計算不一致: '+x.score);
    Logger.log('PASS BOOST+'+boost+' => '+x.score+'点');
  });
  const rejects=[
    {name:'BOOST+1禁止',patch:{jockeyBoost:1}},
    {name:'BOOST+4禁止',patch:{jockeyBoost:4}},
    {name:'適性欠損禁止',patch:{jockeyBoost:5,biasPoints:undefined}},
    {name:'騎手基礎欠損禁止',patch:{jockeyBoost:5,riderPoints:undefined}},
    {name:'騎手基礎範囲禁止',patch:{jockeyBoost:5,riderPoints:3}},
    {name:'オッズ欠損禁止',patch:{jockeyBoost:5,odds:undefined}}
  ];
  rejects.forEach(function(t){
    let blocked=false;
    try{teV26S23Score(Object.assign({},base,t.patch));}catch(e){blocked=true;}
    if(!blocked)throw new Error('FAIL: '+t.name);
    Logger.log('PASS '+t.name);
  });
  if(typeof thirdEyeLiveScore==='function'){
    const old=thirdEyeLiveScore(Object.assign({},base,{jockeyBoost:3}));
    const now=teV26S23Score(Object.assign({},base,{jockeyBoost:3}));
    if(old.score!==now.score||old.oddsPoints!==now.oddsPoints||old.excessPenalty!==now.excessPenalty)
      throw new Error('旧採点との整合性が取れません');
    Logger.log('PASS: 旧採点とBOOST+3で一致');
  }
  Logger.log('PASS: STEP23採点関数のみ確認。実データ不足のため本番予想はBLOCKED');
  Logger.log('ネットワーク・保存・LINE・買い目・トリガー操作なし');
}

/** THIRD EYE v2.6 STEP24 — 競走馬の過去走ページ発見・安全検証
 * Existing dependencies: THIRD_EYE_INTEGRATION.gs (TEI, teiLinks, teiFetchEntry, teiEntries).
 * No scoring, persistence, triggers, tickets, or LINE.
 * Run testThirdEyeV26Step24DryRun first; then testThirdEyeV26Step24Live.
 */
function teV26S24HorseLinks(html) {
  const found=[];
  const rows=html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[];
  rows.forEach(function(row){
    const cells=[...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>x[1]);
    if(cells.length<8 || !/^\d{1,2}$/.test(teiClean(cells[1])))return;
    const number=Number(teiClean(cells[1]));
    const nameMatch=cells[2].match(/<div\b[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i);
    if(!nameMatch)return;
    const name=teiClean(nameMatch[1]);
    const anchors=[...cells[2].matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
    const matching=anchors.filter(a=>teiNorm(a[2])===teiNorm(name));
    const attrs=matching.length?matching[0][1]:'';
    const href=(attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i)||[])[1]||'';
    const onclick=(attrs.match(/\bonclick\s*=\s*["']([^"']+)["']/i)||[])[1]||'';
    const candidates=[href,onclick].flatMap(v=>[...v.matchAll(/pw01dud[^\s'"<>);&]+/gi)].map(m=>m[0]));
    found.push({number,name,href:href.slice(0,180),onclick:onclick.slice(0,180),horseCname:candidates[0]||null});
  });
  return found;
}
function teV26S24Assert(cond,msg){if(!cond)throw new Error('STEP24 FAIL: '+msg);}
function testThirdEyeV26Step24DryRun(){
  Logger.log('===== STEP24 過去走データ取得経路・単体検証 =====');
  const html='<tr><td>x</td><td>3</td><td><div class="name"><a href="/JRADB/accessU.html?CNAME=pw01dud002021100365/7C">テストホース</a></div></td><td>騎手</td><td>x</td><td>x</td><td>x</td><td>x</td></tr>';
  const rows=teV26S24HorseLinks(html);
  teV26S24Assert(rows.length===1,'馬の行を1件認識');
  teV26S24Assert(rows[0].number===3&&rows[0].name==='テストホース','馬番と馬名');
  teV26S24Assert(rows[0].horseCname==='pw01dud002021100365/7C','競走馬ページCNAME');
  teV26S24Assert(teV26S24HorseLinks('<tr><td>ヘッダー</td></tr>').length===0,'ヘッダー除外');
  Logger.log('PASS: 出馬表の馬名リンクから競走馬ページ識別子を抽出');
  Logger.log('保存・LINE・買い目・トリガー・ネットワークなし');
}
function testThirdEyeV26Step24Live(){
  Logger.log('===== STEP24 JRA実ページ・過去走取得経路の調査 =====');
  if(typeof TEI==='undefined'||typeof teiLinks!=='function'||typeof teiFetchEntry!=='function')throw new Error('THIRD_EYE_INTEGRATION.gs が必要');
  const venue=TEI.venues[0],race=1;
  const links=teiLinks(venue);
  const html=teiFetchEntry(links.entries.get(race));
  const entry=teiEntries(html,venue.name,race);
  const candidates=teV26S24HorseLinks(html);
  Logger.log(venue.name+race+'R 出走馬='+entry.horses.size+'頭 馬名リンク抽出='+candidates.length+'件');
  if(candidates.length!==entry.horses.size)throw new Error('馬名リンク抽出数が出馬表頭数と一致しない');
  candidates.forEach(function(c){
    const h=entry.horses.get(c.number);
    if(!h||teiNorm(h.name)!==teiNorm(c.name))throw new Error('馬番・馬名不一致 '+c.number);
  });
  const selected=candidates.find(c=>c.horseCname);
  if(!selected){
    candidates.slice(0,3).forEach(c=>Logger.log('LINK '+c.number+'番 '+c.name+' href='+c.href+' onclick='+c.onclick));
    Logger.log('BLOCKED: 競走馬ページCNAMEが未検出。HTMLリンク形式の調整が必要');
    return;
  }
  Logger.log('対象='+selected.number+'番 '+selected.name+' / CNAME='+selected.horseCname);
  const url='https://www.jra.go.jp/JRADB/accessU.html?CNAME='+encodeURIComponent(selected.horseCname);
  const r=UrlFetchApp.fetch(url,{muteHttpExceptions:true,followRedirects:true});
  Logger.log('競走馬ページ HTTP='+r.getResponseCode());
  if(r.getResponseCode()!==200)throw new Error('競走馬ページ取得失敗 HTTP '+r.getResponseCode());
  const body=r.getContentText('Shift_JIS');
  const title=teiClean((body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||['',''])[1]);
  const hasHistory=/出走レース|レース成績|競走成績/.test(teiClean(body));
  Logger.log('ページタイトル='+title+' / 過去走見出し='+hasHistory);
  const tables=[...body.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)];
  const history=tables.find(m=>/年月日/.test(teiClean(m[0]))&&/距離/.test(teiClean(m[0]))&&/馬場/.test(teiClean(m[0])));
  if(!history){Logger.log('BLOCKED: 過去走テーブルの構造未確認。テーブル数='+tables.length);return;}
  const rows=(history[0].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[]).map(row=>[...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>teiClean(x[1])));
  Logger.log('過去走テーブル行数='+rows.length);
  rows.slice(0,7).forEach(function(c,i){Logger.log('ROW'+i+' '+JSON.stringify(c.slice(0,9)))});
  Logger.log('PASS: 競走馬ページと過去走表を発見。項目抽出・採点は次工程で検証');
  Logger.log('読み取りのみ。保存・LINE・買い目・トリガー操作なし');
}

/** THIRD EYE v2.6 STEP25 — 過去5走の構造化・欠損検査（読取専用）
 * Dependencies: THIRD_EYE_INTEGRATION.gs, THIRD_EYE_V26_STEP24.gs
 * Run testThirdEyeV26Step25DryRun, then testThirdEyeV26Step25Live.
 * No scoring, storage, LINE, tickets, or trigger changes.
 */
function teV26S25Assert(ok,msg){if(!ok)throw new Error('STEP25 FAIL: '+msg);}
function teV26S25HistoryRows(html){
  const tables=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)];
  const table=tables.find(m=>{const t=teiClean(m[0]);return /年月日/.test(t)&&/距離/.test(t)&&/馬場/.test(t)&&/着順/.test(t);});
  if(!table)throw new Error('過去走テーブル未発見');
  return (table[0].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[]).map(row=>
    [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>teiClean(x[1]))
  );
}
function teV26S25Parse(html,cutoffDate){
  const rows=teV26S25HistoryRows(html);
  const head=rows.find(r=>r.includes('年月日')&&r.includes('距離')&&r.includes('馬場')&&r.includes('着順'));
  if(!head)throw new Error('過去走ヘッダー不明');
  const ix=k=>head.indexOf(k);
  const required=['年月日','場','距離','馬場','着順'];
  required.forEach(k=>{if(ix(k)<0)throw new Error('列欠損 '+k);});
  const parsed=[],rejected=[];
  for(const row of rows){
    if(row===head||row.length<head.length)continue;
    const rawDate=row[ix('年月日')],dm=rawDate.match(/^(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日$/);
    if(!dm){rejected.push('日付不正 '+rawDate);continue;}
    const iso=dm[1]+'-'+dm[2].padStart(2,'0')+'-'+dm[3].padStart(2,'0');
    const date=new Date(iso+'T00:00:00+09:00');
    if(!Number.isFinite(date.getTime())||Utilities.formatDate(date,'Asia/Tokyo','yyyy-MM-dd')!==iso){rejected.push('日付不正 '+rawDate);continue;}
    if(iso>=cutoffDate){rejected.push('当日以降 '+iso);continue;}
    const dist=row[ix('距離')].replace(/\s/g,'');
    const m=dist.match(/^([芝ダ障])(?:・)?(\d{3,4})$/);
    if(!m){rejected.push('距離形式 '+dist);continue;}
    const venue=row[ix('場')],going=row[ix('馬場')],finish=row[ix('着順')];
    if(!/^(東京|中山|京都|阪神|札幌|函館|福島|新潟|中京|小倉)$/.test(venue)||
       !/^(良|稍重|重|不良)$/.test(going)||!/^\d+$/.test(finish)){
      rejected.push('競馬場・馬場・着順 '+iso);continue;
    }
    if(m[1]==='障'){rejected.push('障害競走 '+iso);continue;}
    parsed.push({date:iso,venue,surface:m[1]==='芝'?'芝':'ダート',distance:Number(m[2]),going,finish:Number(finish)});
  }
  parsed.sort((a,b)=>b.date.localeCompare(a.date));
  const seen=new Set();
  const unique=parsed.filter(r=>{const k=r.date+'|'+r.venue+'|'+r.surface+'|'+r.distance;if(seen.has(k))return false;seen.add(k);return true;});
  return {races:unique.slice(0,5),totalParsed:unique.length,rejected};
}
function testThirdEyeV26Step25DryRun(){
  Logger.log('===== STEP25 過去5走の構造化・単体検証 =====');
  const html='<table><tr><th>年月日</th><th>場</th><th>レース名</th><th>距離</th><th>馬場</th><th>頭数</th><th>人気</th><th>着順</th><th>騎手名</th></tr>'+
    '<tr><td>2026年11月1日</td><td>東京</td><td>未勝利</td><td>ダ1400</td><td>良</td><td>16</td><td>15</td><td>12</td><td>A</td></tr>'+
    '<tr><td>2026年10月12日</td><td>東京</td><td>新馬</td><td>ダ1300</td><td>良</td><td>16</td><td>13</td><td>9</td><td>A</td></tr>'+
    '<tr><td>2026年11月22日</td><td>東京</td><td>当日</td><td>ダ1400</td><td>良</td><td>16</td><td>1</td><td>1</td><td>A</td></tr></table>';
  const x=teV26S25Parse(html,'2026-11-22');
  teV26S25Assert(x.races.length===2,'過去2走のみ採用');
  teV26S25Assert(x.races[0].distance===1400&&x.races[0].surface==='ダート','距離と馬場種別');
  teV26S25Assert(x.rejected.some(s=>s.includes('当日以降')),'当日レースを除外');
  Logger.log('PASS: 2走採用・当日除外・距離/芝ダート/馬場状態の構造化');
  Logger.log('保存・採点・LINE・買い目・トリガー・ネットワークなし');
}
function testThirdEyeV26Step25Live(){
  Logger.log('===== STEP25 JRA実データ・過去5走構造化 =====');
  const venue=TEI.venues[0],links=teiLinks(venue),html=teiFetchEntry(links.entries.get(1));
  const horses=teV26S24HorseLinks(html),horse=horses.find(h=>h.horseCname);
  if(!horse)throw new Error('競走馬リンクなし');
  const url='https://www.jra.go.jp/JRADB/accessU.html?CNAME='+encodeURIComponent(horse.horseCname);
  const resp=UrlFetchApp.fetch(url,{muteHttpExceptions:true,followRedirects:true});
  if(resp.getResponseCode()!==200)throw new Error('HTTP '+resp.getResponseCode());
  const result=teV26S25Parse(resp.getContentText('Shift_JIS'),TEI.date.slice(0,4)+'-'+TEI.date.slice(4,6)+'-'+TEI.date.slice(6,8));
  Logger.log('対象='+venue.name+'1R '+horse.number+'番 '+horse.name);
  Logger.log('採用='+result.races.length+'走 / 解析='+result.totalParsed+'走 / 除外='+result.rejected.length+'件');
  result.races.forEach((r,i)=>Logger.log('RUN'+(i+1)+' '+JSON.stringify(r)));
  result.rejected.slice(0,5).forEach(s=>Logger.log('EXCLUDED '+s));
  if(!result.races.length)Logger.log('BLOCKED: 有効な過去走なし。適性採点は禁止');
  else Logger.log('PASS: 実データの構造化。5走未満は実走数のまま保持（仮点補完なし）');
  Logger.log('読取のみ。採点・保存・LINE・買い目・トリガー操作なし');
}

/** THIRD EYE v2.6 STEP26 — 過去走適性の暫定採点検証（読み取り専用）
 * Dependencies: THIRD_EYE_INTEGRATION.gs, STEP24, STEP25.
 * WARNING: Formula is a provisional hypothesis, not backtested. Never feed live predictions yet.
 * Run testThirdEyeV26Step26DryRun, then testThirdEyeV26Step26Live.
 */
function teV26S26Assert(x,m){if(!x)throw new Error('STEP26 FAIL: '+m);}
function teV26S26Score(races,target){
  if(!Array.isArray(races)||!races.length||races.length>5)throw new Error('有効な過去走が1〜5走必要');
  if(!target||!['芝','ダート'].includes(target.surface)||!Number.isInteger(target.distance)||target.distance<800||target.distance>4000||
     !/^(東京|中山|京都|阪神|札幌|函館|福島|新潟|中京|小倉)$/.test(target.venue)||
     !['良','稍重','重','不良'].includes(target.going))throw new Error('対象レース条件が不足');
  const rows=races.map((r,i)=>{
if (
  !r ||
  !['芝', 'ダート'].includes(r.surface) ||
  !Number.isInteger(r.distance) ||
  r.distance < 800 ||
  r.distance > 4000 ||
  !Number.isInteger(r.finish) ||
  r.finish < 1 ||
  !['良', '稍重', '重', '不良'].includes(r.going) ||
  !/^(東京|中山|京都|阪神|札幌|函館|福島|新潟|中京|小倉)$/.test(r.venue)
) {
  throw new Error('過去走データ不正 ' + i);
}

    const surface=r.surface===target.surface?1:0;
    const diff=Math.abs(r.distance-target.distance);
    const distance=diff<=200?1:diff<=400?0.5:0;
    const venue=r.venue===target.venue?1:0;
    const going=r.going===target.going?1:0;
    const similarity=0.35*surface+0.30*distance+0.20*venue+0.15*going;
    // Finish is used only as a coarse performance indicator. No field-size normalization yet.
    const performance=r.finish<=3?1:r.finish<=5?0.75:r.finish<=9?0.4:0.1;
    return {date:r.date,finish:r.finish,similarity:Number(similarity.toFixed(4)),performance,
      contribution:Number((similarity*performance).toFixed(4))};
  });
  // Recency weights: latest=5, oldest=1 for five runs; fewer runs use actual number only.
  const weights=rows.map((_,i)=>rows.length-i);
  const weighted=rows.reduce((s,r,i)=>s+r.contribution*weights[i],0)/weights.reduce((a,b)=>a+b,0);
  const points=Number((0.5+1.5*weighted).toFixed(3));
  return {biasPoints:points,runCount:rows.length,coverage:rows.length/5,
    confidence:rows.length===5?'FIVE_RUNS':'LIMITED_HISTORY',
    provisional:true,formulaVersion:'S26_PROVISIONAL_1',details:rows};
}
function testThirdEyeV26Step26DryRun(){
  Logger.log('===== STEP26 適性点・単体検証（暫定式） =====');
  const t={venue:'東京',surface:'ダート',distance:1400,going:'良'};
  const good=[{date:'2026-11-01',venue:'東京',surface:'ダート',distance:1400,going:'良',finish:1}];
  const perfect=teV26S26Score(good,t);
  teV26S26Assert(perfect.biasPoints===2&&perfect.runCount===1,'完全一致の点数');
  const weak=teV26S26Score([{...good[0],surface:'芝',distance:2200,venue:'京都',going:'不良',finish:12}],t);
  teV26S26Assert(weak.biasPoints===0.5,'不一致の最低点');
  const two=teV26S26Score([good[0],{...good[0],date:'2026-10-12',distance:1300,finish:9}],t);
  teV26S26Assert(two.biasPoints>=0.5&&two.biasPoints<=2&&two.runCount===2&&two.confidence==='LIMITED_HISTORY','2走の評価');
  let blocked=false;try{teV26S26Score([],t);}catch(e){blocked=true;}
  teV26S26Assert(blocked,'過去走なしを拒否');
  Logger.log('PASS: 完全一致=2.0 / 完全不一致=0.5 / 2走は実走数だけで計算 / 0走はBLOCK');
  Logger.log('2走の暫定点='+two.biasPoints+' 信頼区分='+two.confidence);
  Logger.log('注意: 着順の頭数補正・バックテスト未実施。本番予想への接続禁止');
  Logger.log('保存・LINE・買い目・トリガー・ネットワークなし');
}
function testThirdEyeV26Step26Live(){
  Logger.log('===== STEP26 JRA実データ・暫定適性評価 =====');
  const venue=TEI.venues[0],links=teiLinks(venue),html=teiFetchEntry(links.entries.get(1));
  const horse=teV26S24HorseLinks(html).find(h=>h.horseCname);
  if(!horse)throw new Error('競走馬リンクがない');
  const url='https://www.jra.go.jp/JRADB/accessU.html?CNAME='+encodeURIComponent(horse.horseCname);
  const response=UrlFetchApp.fetch(url,{muteHttpExceptions:true,followRedirects:true});
  if(response.getResponseCode()!==200)throw new Error('競走馬HTTP '+response.getResponseCode());
  const history=teV26S25Parse(response.getContentText('Shift_JIS'),TEI.date.slice(0,4)+'-'+TEI.date.slice(4,6)+'-'+TEI.date.slice(6,8));
  Logger.log('対象='+venue.name+'1R '+horse.number+'番 '+horse.name+' 過去走='+history.races.length);
  if(!history.races.length){Logger.log('BLOCKED: 過去走なし。適性点は算出しない');return;}
  // The target race conditions are intentionally explicit: the entry-page parser does not yet verify them.
  const scenario={venue:'東京',surface:'ダート',distance:1400,going:'良'};
  Logger.log('注意: 以下は仮定条件（東京・ダート1400m・良）でのシナリオ計算。実際の当該レース条件と未照合');
  const x=teV26S26Score(history.races,scenario);
  Logger.log('SCENARIO biasPoints='+x.biasPoints+' 走数='+x.runCount+' 信頼区分='+x.confidence+' 暫定='+x.provisional);
  x.details.forEach((r,i)=>Logger.log('RUN'+(i+1)+' '+JSON.stringify(r)));
  Logger.log('PASS: 実データを使ったシナリオ採点。実レース適性点としての利用は禁止');
  Logger.log('読取のみ。保存・LINE・買い目・トリガー変更なし');
}


/**
 * TEAM THIRD EYE v2.6 STEP 26.1
 * 過去走適性計算・境界値・整合性監査
 *
 * Dependencies: STEP26
 * Run: testThirdEyeV26Step261DryRun
 *
 * Production scoring is not modified.
 * No network, storage, LINE, tickets or triggers.
 */

function teV26S261Assert(ok, message) {
  if (!ok) throw new Error('STEP26.1 FAIL: ' + message);
}

function teV26S261Near(actual, expected, message) {
  if (!Number.isFinite(actual) ||
      Math.abs(actual - expected) > 0.000001) {
    throw new Error(
      'STEP26.1 FAIL: ' + message +
      ' actual=' + actual +
      ' expected=' + expected
    );
  }
}

function teV26S261Expected(races, target) {
  const rows = races.map(function(r, i) {
    const surface = r.surface === target.surface ? 1 : 0;
    const diff = Math.abs(r.distance - target.distance);

    const distance =
      diff <= 200 ? 1 :
      diff <= 400 ? 0.5 : 0;

    const venue = r.venue === target.venue ? 1 : 0;
    const going = r.going === target.going ? 1 : 0;

    const similarity = Number((
      0.35 * surface +
      0.30 * distance +
      0.20 * venue +
      0.15 * going
    ).toFixed(4));

    const performance =
      r.finish <= 3 ? 1 :
      r.finish <= 5 ? 0.75 :
      r.finish <= 9 ? 0.4 : 0.1;

    return {
      similarity: similarity,
      performance: performance,
      contribution: Number(
        (similarity * performance).toFixed(4)
      )
    };
  });

  const weights = rows.map((r, i) => rows.length - i);

  const weighted = rows.reduce(function(sum, r, i) {
    return sum + r.contribution * weights[i];
  }, 0) / weights.reduce((a, b) => a + b, 0);

  return {
    points: Number((0.5 + 1.5 * weighted).toFixed(3)),
    rows: rows,
    weights: weights
  };
}

function testThirdEyeV26Step261DryRun() {

  Logger.log('===== STEP26.1 計算整合性監査 =====');

  const target = {
    venue: '東京',
    surface: 'ダート',
    distance: 1400,
    going: '良'
  };

  function race(patch) {
    return Object.assign({
      date: '2026-11-01',
      venue: '東京',
      surface: 'ダート',
      distance: 1400,
      going: '良',
      finish: 1
    }, patch || {});
  }

  function score(races) {
    return teV26S26Score(races, target);
  }

  // 1. 完全一致・完全不一致
  const perfect = score([race()]);
  teV26S261Near(perfect.biasPoints, 2.0, '完全一致');
  teV26S261Assert(perfect.runCount === 1, '1走カウント');

  const mismatch = score([
    race({
      surface: '芝',
      venue: '京都',
      distance: 2200,
      going: '不良',
      finish: 12
    })
  ]);

  teV26S261Near(mismatch.biasPoints, 0.5, '完全不一致');

  Logger.log('PASS 1: 完全一致・完全不一致');

  
  // 2. 距離境界値
  const distances = [
    [1200, 1],
    [1600, 1],
    [1199, 0.5],
    [1800, 0.5],
    [999, 0],
    [1801, 0]
  ];

  distances.forEach(function(x) {
    const result = score([
      race({ distance: x[0] })
    ]);

    // 他の3項目はすべて一致する前提
    const expected = 0.5 + 1.5 * (
      0.35 + 0.30 * x[1] + 0.20 + 0.15
    );

    teV26S261Near(
      result.biasPoints,
      Number(expected.toFixed(3)),
      '距離境界 ' + x[0] + 'm'
    );
  });

  Logger.log('PASS 2: 距離±200m・±400m境界');


  // 3. 個別評価項目の寄与
  const factors = [
    [{ surface: '芝' }, 0.35],
    [{ venue: '京都' }, 0.20],
    [{ going: '不良' }, 0.15]
  ];

  factors.forEach(function(x) {
    const result = score([race(x[0])]);
    const expected = 0.5 + 1.5 * (1 - x[1]);

    teV26S261Near(
      result.biasPoints,
      Number(expected.toFixed(3)),
      '個別項目 ' + JSON.stringify(x[0])
    );
  });

  Logger.log('PASS 3: 芝ダート・競馬場・馬場状態の寄与');

  // 4. 着順評価の境界
  const finishes = [
    [1, 1],
    [3, 1],
    [4, 0.75],
    [5, 0.75],
    [6, 0.4],
    [9, 0.4],
    [10, 0.1],
    [18, 0.1]
  ];

  finishes.forEach(function(x) {
    const result = score([
      race({ finish: x[0] })
    ]);

    const expected = 0.5 + 1.5 * x[1];

    teV26S261Near(
      result.biasPoints,
      Number(expected.toFixed(3)),
      '着順 ' + x[0]
    );
  });

  Logger.log('PASS 4: 着順評価の境界');

  // 5. 直近走ウェイト
  const five = [
    race({ finish: 1 }),
    race({ finish: 3 }),
    race({ finish: 5 }),
    race({ finish: 9 }),
    race({ finish: 12 })
  ];

  const fiveResult = score(five);
  const fiveExpected = teV26S261Expected(five, target);

  teV26S261Near(
    fiveResult.biasPoints,
    fiveExpected.points,
    '5走加重計算'
  );

  teV26S261Assert(
    fiveResult.runCount === 5 &&
    fiveResult.coverage === 1 &&
    fiveResult.confidence === 'FIVE_RUNS',
    '5走信頼区分'
  );

  const two = five.slice(0, 2);
  const twoResult = score(two);
  const twoExpected = teV26S261Expected(two, target);

  teV26S261Near(
    twoResult.biasPoints,
    twoExpected.points,
    '2走加重計算'
  );

  teV26S261Assert(
    twoResult.runCount === 2 &&
    twoResult.coverage === 0.4 &&
    twoResult.confidence === 'LIMITED_HISTORY',
    '2走信頼区分'
  );

  Logger.log('PASS 5: 5走・2走の加重計算');

  // 6. 出力詳細の整合性
  [perfect, mismatch, fiveResult, twoResult].forEach(
    function(result) {
      teV26S261Assert(
        result.details.length === result.runCount,
        '詳細行数と採用走数'
      );

      teV26S261Assert(
        result.provisional === true,
        '暫定フラグ'
      );

      teV26S261Assert(
        result.formulaVersion === 'S26_PROVISIONAL_1',
        '計算式バージョン'
      );

      result.details.forEach(function(row) {
        teV26S261Assert(
          Number.isFinite(row.similarity) &&
          row.similarity >= 0 &&
          row.similarity <= 1,
          '類似度範囲'
        );

        teV26S261Assert(
          Number.isFinite(row.performance) &&
          Number.isFinite(row.contribution),
          '寄与値の数値検査'
        );

        teV26S261Near(
          row.contribution,
          Number(
            (row.similarity * row.performance).toFixed(4)
          ),
          '寄与値の乗算整合性'
        );
      });
    }
  );

  Logger.log('PASS 6: 出力詳細・寄与値整合性');

  // 7. 不正入力・欠損入力のBLOCK検査
  const invalid = [
    [],
    [race(), race(), race(), race(), race(), race()],
    [race({ distance: 0 })],
    [race({ finish: 0 })],
    [race({ surface: '障害' })],
    [race({ going: '不明' })]
  ];

  invalid.forEach(function(rows, i) {
    let blocked = false;

    try {
      score(rows);
    } catch(e) {
      blocked = true;
    }

    teV26S261Assert(
      blocked,
      '不正入力BLOCK #' + (i + 1)
    );
  });

  Logger.log('PASS 7: 不正入力・欠損入力BLOCK');

  // 8. 対象条件の欠損検査
  const invalidTargets = [
    { venue: '東京', distance: 1400, going: '良' },
    { venue: '東京', surface: '芝', distance: 1400 },
    { venue: '東京', surface: '芝', distance: 1400, going: '不明' }
  ];

  invalidTargets.forEach(function(t, i) {
    let blocked = false;

    try {
      teV26S26Score([race()], t);
    } catch(e) {
      blocked = true;
    }

    teV26S261Assert(
      blocked,
      '対象条件BLOCK #' + (i + 1)
    );
  });

  Logger.log('PASS 8: 対象条件欠損BLOCK');

  Logger.log('====================================');
  Logger.log('STEP26.1 ALL TESTS PASS');
  Logger.log('計算式・境界値・加重・出力整合性を確認');
  Logger.log('ただし暫定式の妥当性・バックテストは未検証');
  Logger.log('本番予想への接続は禁止');
  Logger.log('ネットワーク・保存・LINE・買い目・トリガー操作なし');
  Logger.log('====================================');
}


/**
 * THIRD EYE v2.6 STEP26.2-A
 * JRA実レース条件の取得経路調査
 *
 * Tokyo 1R only.
 * Read-only diagnostic.
 * No scoring, storage, LINE, tickets or triggers.
 */

function testThirdEyeV26Step262Discovery() {
  Logger.log('===== STEP26.2-A 実レース条件調査 =====');

  const venue = TEI.venues[0];
  const race = 1;

  const links = teiLinks(venue);
  const cname = links.entries.get(race);

  if (!cname) throw new Error('出馬表リンクなし');

  const html = teiFetchEntry(cname);
  const title = teiClean(
    (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || ['', ''])[1]
  );

  Logger.log('対象=' + venue.name + race + 'R');
  Logger.log('ページ=' + title);
  Logger.log('HTML文字数=' + html.length);

  const clean = teiClean(html);

  // 芝・ダート・距離の候補
  const patterns = [
    /芝\s*[・]?\s*\d{3,4}\s*m?/g,
    /ダート\s*[・]?\s*\d{3,4}\s*m?/g,
    /障害\s*[・]?\s*\d{3,4}\s*m?/g,
    /馬場状態/g,
    /コース/g,
    /距離/g
  ];

  patterns.forEach(function(pattern) {
    const matches = [...clean.matchAll(pattern)];
    Logger.log('PATTERN ' + pattern + ' 件数=' + matches.length);

    matches.slice(0, 8).forEach(function(m) {
      const start = Math.max(0, m.index - 100);
      const end = Math.min(clean.length, m.index + 180);
      Logger.log('CONTEXT ' + clean.substring(start, end));
    });
  });

  // HTML上の条件表示候補
  const rawPatterns = [
    /芝|ダート|馬場状態|コース/,
    /距離/
  ];

  rawPatterns.forEach(function(pattern) {
    const matches = [...html.matchAll(pattern)];

    Logger.log('HTML候補 ' + pattern + ' 件数=' + matches.length);

    matches.slice(0, 5).forEach(function(m) {
      const start = Math.max(0, m.index - 250);
      const end = Math.min(html.length, m.index + 400);
      Logger.log('HTML ' + html.substring(start, end));
    });
  });

  Logger.log('PASS: 条件表示の調査完了');
  Logger.log('注意: 条件取得・採点・保存はまだ実施していない');
  Logger.log('ネットワーク取得は出馬表1ページのみ');
  Logger.log('LINE・買い目・トリガー操作なし');
}


/**
 * THIRD EYE v2.6 STEP26.2-B
 * JRA race condition structured extraction.
 *
 * Dependencies:
 * THIRD_EYE_INTEGRATION.gs
 *
 * First run:
 * testThirdEyeV26Step262OneRace
 *
 * Read-only. No scoring, storage, LINE,
 * tickets or trigger changes.
 */

function teV26S262Parse(html, venue, race) {

  const text = teiClean(html).normalize('NFKC');

  const date =
    TEI.date.slice(0,4) + '年' +
    Number(TEI.date.slice(4,6)) + '月' +
    Number(TEI.date.slice(6,8)) + '日';

  if (!text.includes(date)) {
    throw new Error('開催日不一致');
  }

  if (!new RegExp('\\d+回' + venue + '\\d+日').test(text)) {
    throw new Error('開催場不一致');
  }

  const timeMatch = text.match(
    /発走時刻\s*[:：]?\s*(\d{1,2})時(\d{1,2})分/
  );

  if (!timeMatch) throw new Error('発走時刻取得失敗');

  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  if (hour > 23 || minute > 59) {
    throw new Error('発走時刻不正');
  }

  const time =
    String(hour).padStart(2,'0') + ':' +
    String(minute).padStart(2,'0');

  const conditionMatch = text.match(
    /天候\s*(\S+?)\s+(芝|ダート|障害)\s+(良|稍重|重|不良)/
  );

  if (!conditionMatch) {
    throw new Error('天候・馬場状態取得失敗');
  }

  const weather = conditionMatch[1];
  const surface = conditionMatch[2];
  const going = conditionMatch[3];

  
const courseMatch = text.match(
  /コース\s*[:：]\s*([\d,]+)\s*メートル\s*[\(（]\s*(芝|ダート|障害)\s*[・･、]?\s*(左|右|直線)?(?:\s*(内|外))?\s*[\)）]/
);

if (!courseMatch) {
  throw new Error('コース・距離取得失敗');
}

const distance = Number(
  courseMatch[1].replace(/,/g,'')
);

const courseSurface = courseMatch[2];
const direction = courseMatch[3] || '不明';
const courseLayout = courseMatch[4] || '標準';

  if (surface !== courseSurface) {
    throw new Error('馬場種別の不一致');
  }

  if (!Number.isInteger(distance) ||
      distance < 800 || distance > 4000) {
    throw new Error('距離異常 ' + distance);
  }

  return {
    date: TEI.date,
    venue: venue,
    race: race,
    time: time,
    weather: weather,
    surface: surface,
    distance: distance,
    going: going,
    direction: direction,
    verified: true
  };
}

function testThirdEyeV26Step262OneRace() {

  Logger.log('===== STEP26.2-B 東京1R条件抽出 =====');

  const venue = TEI.venues.find(
    v => v.name === '東京'
  );

  const race = 1;
  const links = teiLinks(venue);
  const cname = links.entries.get(race);

  if (!cname) throw new Error('出馬表リンクなし');

  const html = teiFetchEntry(cname);

  const result = teV26S262Parse(
    html,
    venue.name,
    race
  );

  Logger.log('抽出結果 ' + JSON.stringify(result));

  if (!result.verified) {
    throw new Error('条件検証不成立');
  }

  Logger.log('PASS: 東京1R条件取得成功');
  Logger.log('採点・保存・LINE・買い目なし');
}


/**
 * THIRD EYE v2.6 STEP26.2-C
 * Tokyo/Kyoto 24R condition audit
 *
 * Dependencies:
 * THIRD_EYE_INTEGRATION.gs
 * THIRD_EYE_V26_STEP262.gs
 *
 * Read-only. No scoring, storage, LINE,
 * tickets or trigger changes.
 */

function testThirdEyeV26Step262CAllRaces() {

  Logger.log('===== STEP26.2-C 24R CONDITIONS AUDIT =====');

  let success = 0;
  let failed = 0;
  let totalHorses = 0;
  const errors = [];

  for (const venue of TEI.venues) {

    Logger.log('===== ' + venue.name + ' =====');

    const links = teiLinks(venue);

    for (let n = 1; n <= 12; n++) {

      try {

        const cname = links.entries.get(n);

        if (!cname) {
          throw new Error('出馬表リンクなし');
        }

        const html = teiFetchEntry(cname);

        const condition = teV26S262Parse(
          html,
          venue.name,
          n
        );

        const entry = teiEntries(
          html,
          venue.name,
          n
        );

        if (entry.race !== n ||
            entry.venue !== venue.name) {
          throw new Error('レース識別不一致');
        }

        if (entry.time !== condition.time) {
          throw new Error('発走時刻不一致');
        }

        if (entry.horses.size < 1 ||
            entry.horses.size > 18) {
          throw new Error('頭数異常');
        }

        if (!['芝','ダート'].includes(condition.surface)) {
          throw new Error('採点対象外の馬場種別');
        }

        if (!['良','稍重','重','不良'].includes(condition.going)) {
          throw new Error('馬場状態不正');
        }

        totalHorses += entry.horses.size;
        success++;

        Logger.log(
          venue.name + n + 'R ' +
          condition.time + ' ' +
          condition.surface + ' ' +
          condition.distance + 'm ' +
          condition.going + ' ' +
          condition.direction + ' ' +
          entry.horses.size + '頭 PASS'
        );

      } catch (e) {

        failed++;

        errors.push(
          venue.name + n + 'R: ' + e.message
        );

        Logger.log(
          venue.name + n + 'R BLOCK: ' + e.message
        );
      }
    }
  }

  Logger.log('===== 最終集計 =====');
  Logger.log('成功=' + success + '/24');
  Logger.log('失敗=' + failed);
  Logger.log('出走頭数=' + totalHorses);

  errors.forEach(function(e) {
    Logger.log('ERROR ' + e);
  });

  if (success === 24 && failed === 0 &&
      totalHorses === 334) {

    Logger.log('ALL PASS: 24R・334頭 条件取得完了');

  } else {

    Logger.log('BLOCK: 全レース条件取得の完全性未確認');
  }

  Logger.log('採点・保存・LINE・買い目・トリガー変更なし');
}


function testThirdEyeV26Step262KyotoDiag() {

  Logger.log('===== 京都4R コース表記診断 =====');

  const venue = TEI.venues.find(v => v.name === '京都');
  const links = teiLinks(venue);

  [5, 7, 9, 11].forEach(function(n) {

    const html = teiFetchEntry(links.entries.get(n));
    const text = teiClean(html).normalize('NFKC');

    Logger.log('===== 京都' + n + 'R =====');

    const idx = text.indexOf('コース');

    if (idx < 0) {
      Logger.log('BLOCK: コース文字列なし');
      return;
    }

    Logger.log(
      'コース周辺=' + text.substring(idx, idx + 180)
    );

    const idx2 = text.indexOf('メートル', idx);

    if (idx2 >= 0) {
      Logger.log(
        '距離周辺=' + text.substring(
          Math.max(0, idx2 - 50),
          Math.min(text.length, idx2 + 100)
        )
      );
    }
  });

  Logger.log('診断終了。保存・採点・LINE・買い目なし');
}


/**
 * THIRD EYE v2.6 STEP26.3-A
 * Tokyo 1R / all horses past-run extraction pilot
 *
 * Dependencies:
 * THIRD_EYE_INTEGRATION.gs
 * THIRD_EYE_V26_STEP24.gs
 * THIRD_EYE_V26_STEP25.gs
 *
 * Read-only. No scoring, storage, LINE,
 * tickets or trigger changes.
 */

function testThirdEyeV26Step263Pilot() {

  Logger.log('===== STEP26.3-A 過去走取得パイロット =====');

  const venue = TEI.venues.find(v => v.name === '東京');
  const race = 1;
  const cutoff =
    TEI.date.slice(0,4) + '-' +
    TEI.date.slice(4,6) + '-' +
    TEI.date.slice(6,8);

  const links = teiLinks(venue);
  const html = teiFetchEntry(links.entries.get(race));
  const entry = teiEntries(html, venue.name, race);
  const horses = teV26S24HorseLinks(html);

  if (horses.length !== entry.horses.size) {
    throw new Error('馬名リンク数と出走頭数が不一致');
  }

  const seenCnames = new Set();
  const results = [];

  let success = 0;
  let failed = 0;
  let totalRuns = 0;
  let fiveRunHorses = 0;
  let limitedHorses = 0;
  let noHistory = 0;

  for (const horse of horses) {

    try {

      const official = entry.horses.get(horse.number);

      if (!official ||
          teiNorm(official.name) !== teiNorm(horse.name)) {
        throw new Error('馬番・馬名不一致');
      }

      if (!horse.horseCname) {
        throw new Error('競走馬CNAMEなし');
      }

      if (seenCnames.has(horse.horseCname)) {
        throw new Error('CNAME重複');
      }

      seenCnames.add(horse.horseCname);

      const url =
        'https://www.jra.go.jp/JRADB/accessU.html?CNAME=' +
        encodeURIComponent(horse.horseCname);

      const response = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true,
        followRedirects: true
      });

      if (response.getResponseCode() !== 200) {
        throw new Error(
          '競走馬ページHTTP ' + response.getResponseCode()
        );
      }

      const body = response.getContentText('Shift_JIS');

      if (!teiNorm(body).includes(teiNorm(horse.name))) {
        throw new Error('競走馬ページの馬名照合失敗');
      }


let history;
let runs;
let zeroHistory = false;

try {

  history = teV26S25Parse(body, cutoff);
  runs = history.races;

} catch (e) {

  const zero = teV26S263BZeroHistory(body);

  if (!zero || !zero.verified) {
    throw e;
  }

  zeroHistory = true;
  runs = [];
  history = {
    races: [],
    rejected: [],
    status: 'ZERO_HISTORY'
  };

}

if (zeroHistory) {

  Logger.log(
    horse.number + '番 ' + horse.name +
    ' / ZERO_HISTORY / JRA公式確認済み'
  );

  success++;
  zeroRuns++;

  continue;
}


      if (runs.length > 5) {
        throw new Error('過去走数異常');
      }

      if (runs.length === 0) {
        noHistory++;
      } else if (runs.length === 5) {
        fiveRunHorses++;
      } else {
        limitedHorses++;
      }

      totalRuns += runs.length;
      success++;

      results.push({
        number: horse.number,
        name: horse.name,
        runs: runs.length,
        history: runs
      });

      Logger.log(
        horse.number + '番 ' + horse.name +
        ' / ' + runs.length + '走取得 PASS'
      );

      history.rejected.slice(0,2).forEach(function(x) {
        Logger.log('  除外=' + x);
      });

      Utilities.sleep(120);

    } catch (e) {

      failed++;

      Logger.log(
        horse.number + '番 ' + horse.name +
        ' BLOCK: ' + e.message
      );
    }
  }

  Logger.log('===== 最終集計 =====');
  Logger.log('対象頭数=' + horses.length);
  Logger.log('成功=' + success);
  Logger.log('失敗=' + failed);
  Logger.log('取得過去走=' + totalRuns);
  Logger.log('5走取得=' + fiveRunHorses);
  Logger.log('1〜4走=' + limitedHorses);
  Logger.log('0走=' + noHistory);

  if (success === horses.length && failed === 0) {
    Logger.log('PASS: 全頭の競走馬ページ照合・過去走取得成功');
  } else {
    Logger.log('BLOCK: 未取得馬あり。全頭評価への接続禁止');
  }

  Logger.log('採点・保存・LINE・買い目・トリガー変更なし');
}


/**
 * THIRD EYE v2.6 STEP26.3-B
 * 334 horses / max latest 5 valid past runs
 *
 * Dependencies:
 * THIRD_EYE_INTEGRATION.gs
 * THIRD_EYE_V26_STEP24.gs
 * THIRD_EYE_V26_STEP25.gs
 *
 * Six batches, four races each.
 * Read-only. No scoring, storage, LINE,
 * tickets or trigger changes.
 */


function teV26S263BRunBatch(label, venueIndex, firstRace, lastRace) {

  const venue = TEI.venues[venueIndex];

  if (!venue) {
    throw new Error('開催場指定不正');
  }

  const cutoff =
    TEI.date.slice(0, 4) + '-' +
    TEI.date.slice(4, 6) + '-' +
    TEI.date.slice(6, 8);

  Logger.log('===== STEP26.3-B ' + label + ' =====');

  const links = teiLinks(venue);

  let targets = 0;
  let success = 0;
  let failed = 0;
  let totalRuns = 0;

  let zeroRuns = 0;
  let oneTwo = 0;
  let threeFour = 0;
  let fiveRuns = 0;

  let rejected = 0;
  let raceBlocks = 0;

  const seenCnames = new Set();

  // レース単位の処理
  for (let n = firstRace; n <= lastRace; n++) {

    try {

      const html = teiFetchEntry(links.entries.get(n));
      const entry = teiEntries(html, venue.name, n);
      const horses = teV26S24HorseLinks(html);

      if (horses.length !== entry.horses.size) {
        throw new Error('馬名リンク数と出走頭数不一致');
      }

      Logger.log(
        '--- ' + venue.name + n + 'R ' +
        horses.length + '頭 ---'
      );

      // 馬単位の処理
      for (const horse of horses) {

        targets++;

        try {

          const official = entry.horses.get(horse.number);

          if (!official ||
              teiNorm(official.name) !== teiNorm(horse.name)) {
            throw new Error('馬番・馬名不一致');
          }

          if (!horse.horseCname) {
            throw new Error('競走馬CNAMEなし');
          }

          if (seenCnames.has(horse.horseCname)) {
            throw new Error('CNAME重複');
          }

          seenCnames.add(horse.horseCname);

          const url =
            'https://www.jra.go.jp/JRADB/accessU.html?CNAME=' +
            encodeURIComponent(horse.horseCname);

          const response = UrlFetchApp.fetch(url, {
            muteHttpExceptions: true,
            followRedirects: true
          });

          if (response.getResponseCode() !== 200) {
            throw new Error(
              'HTTP ' + response.getResponseCode()
            );
          }

          const body = response.getContentText('Shift_JIS');

          if (!teiNorm(body).includes(teiNorm(horse.name))) {
            throw new Error('競走馬ページ馬名不一致');
          }

          // HISTORY / NO_HISTORY / BLOCK 判定
          const classified =
            teV26S263CClassify(body, cutoff);

          if (!classified ||
              classified.status === 'BLOCK') {
            throw new Error(
              classified && classified.reason
                ? classified.reason
                : '分類結果不正'
            );
          }

          if (!['HISTORY', 'NO_HISTORY'].includes(
            classified.status
          )) {
            throw new Error('未知の分類状態');
          }

          const runs = classified.runs;

          if (!Array.isArray(runs)) {
            throw new Error('過去走データ形式不正');
          }

          const history = {
            races: runs,
            rejected: classified.rejected || []
          };

          if (!Array.isArray(history.rejected)) {
            throw new Error('除外行データ形式不正');
          }

          // 状態ログ
          if (classified.status === 'NO_HISTORY') {

            Logger.log(
              horse.number + '番 ' + horse.name +
              ' / NO_HISTORY / JRA公式確認済み'
            );

          } else {

            Logger.log(
              horse.number + '番 ' + horse.name +
              ' / HISTORY / ' + runs.length + '走'
            );

          }

          // 最大5走制限
          if (runs.length > 5) {
            throw new Error('最大5走制限違反');
          }

          // 過去走データ検証
          const dates = new Set();

          runs.forEach(function(r) {

            if (!r ||
                !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
                r.date >= cutoff) {
              throw new Error('過去走日付不正');
            }

            if (!['芝', 'ダート'].includes(r.surface) ||
                !Number.isInteger(r.distance) ||
                r.distance < 800 ||
                r.distance > 4000 ||
                !['良', '稍重', '重', '不良'].includes(r.going) ||
                !Number.isInteger(r.finish) ||
                r.finish < 1) {
              throw new Error('過去走項目不正');
            }

            if (dates.has(r.date)) {
              throw new Error('過去走日付重複');
            }

            dates.add(r.date);
          });

          // 成功数・過去走数の集計
          success++;

          totalRuns += runs.length;
          rejected += history.rejected.length;

          // 3状態分類による頭数集計
          if (classified.status === 'NO_HISTORY') {

            zeroRuns++;

          } else if (classified.status === 'HISTORY') {

            if (runs.length <= 2) {
              oneTwo++;

            } else if (runs.length <= 4) {
              threeFour++;

            } else if (runs.length === 5) {
              fiveRuns++;
            }

          }

          Logger.log(
            horse.number + '番 ' + horse.name +
            ' / 有効過去走 ' + runs.length + '走 PASS'
          );

          history.rejected.slice(0, 2).forEach(function(x) {
            Logger.log('  除外=' + x);
          });

          Utilities.sleep(120);

        } catch (e) {

          failed++;

          Logger.log(
            horse.number + '番 ' + horse.name +
            ' BLOCK: ' + e.message
          );

        }
      }

    } catch (e) {

      raceBlocks++;

      Logger.log(
        venue.name + n + 'R BLOCK: ' + e.message
      );

    }
  }

  // バッチ集計
  Logger.log('===== ' + label + ' 集計 =====');

  Logger.log('対象=' + targets);
  Logger.log('取得成功=' + success);
  Logger.log('取得失敗=' + failed);
  Logger.log('有効過去走総数=' + totalRuns);

  Logger.log('0走=' + zeroRuns);
  Logger.log('1〜2走=' + oneTwo);
  Logger.log('3〜4走=' + threeFour);
  Logger.log('5走=' + fiveRuns);

  Logger.log('除外行=' + rejected);
  Logger.log('レース単位BLOCK=' + raceBlocks);

  // 最終判定
  if (
    success === targets &&
    failed === 0 &&
    raceBlocks === 0
  ) {

    Logger.log('PASS: バッチ内全頭の取得成功');

  } else {

    Logger.log('BLOCK: 未取得データあり');

  }

  Logger.log(
    '保存・採点・LINE・買い目・トリガーなし'
  );

}


// Batch 1: 東京1〜4R
function testThirdEyeV26Step263B1() {
  teV26S263BRunBatch('BATCH 1', 0, 1, 4);
}

// Batch 2: 東京5〜8R
function testThirdEyeV26Step263B2() {
  teV26S263BRunBatch('BATCH 2', 0, 5, 8);
}

// Batch 3: 東京9〜12R
function testThirdEyeV26Step263B3() {
  teV26S263BRunBatch('BATCH 3', 0, 9, 12);
}

// Batch 4: 京都1〜4R
function testThirdEyeV26Step263B4() {
  teV26S263BRunBatch('BATCH 4', 1, 1, 4);
}

// Batch 5: 京都5〜8R
function testThirdEyeV26Step263B5() {
  teV26S263BRunBatch('BATCH 5', 1, 5, 8);
}

// Batch 6: 京都9〜12R
function testThirdEyeV26Step263B6() {
  teV26S263BRunBatch('BATCH 6', 1, 9, 12);
}


function testThirdEyeV26Step263BDebutDiag() {

  Logger.log('===== STEP26.3-B 新馬・過去走なし診断 =====');

  const venue = TEI.venues.find(v => v.name === '東京');
  const links = teiLinks(venue);

  const html = teiFetchEntry(links.entries.get(4));
  const horses = teV26S24HorseLinks(html);

  if (!horses.length) throw new Error('馬名リンクなし');

  const horse = horses[0];

  const url =
    'https://www.jra.go.jp/JRADB/accessU.html?CNAME=' +
    encodeURIComponent(horse.horseCname);

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true
  });

  Logger.log('対象=' + horse.number + '番 ' + horse.name);
  Logger.log('HTTP=' + response.getResponseCode());

  const body = response.getContentText('Shift_JIS');
  const title = (body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [,''])[1];

  Logger.log('TITLE=' + teiClean(title));

  const clean = teiClean(body);

  Logger.log('馬名一致=' + clean.includes(horse.name));

  [
    '年月日',
    '着順',
    '距離',
    '競走成績',
    '出走履歴',
    '出走歴',
    '新馬',
    'デビュー',
    '過去走'
  ].forEach(function(word) {
    Logger.log(word + '=' + clean.includes(word));
  });

  Logger.log('PAGE_HEAD=' + clean.substring(0,1800));

  Logger.log('診断のみ。保存・採点・LINE・買い目なし');
}


function testThirdEyeV26S263BTableDiag() {

  Logger.log('===== JRA競走馬ページ テーブル構造診断 =====');

  const venue = TEI.venues.find(v => v.name === '東京');
  const links = teiLinks(venue);
  const html = teiFetchEntry(links.entries.get(4));
  const horses = teV26S24HorseLinks(html);
  const horse = horses[0];

  const url =
    'https://www.jra.go.jp/JRADB/accessU.html?CNAME=' +
    encodeURIComponent(horse.horseCname);

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  const body = response.getContentText('Shift_JIS');

  const diagTables = [
    ...body.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)
  ].map(x => teiClean(x[0]).replace(/\s+/g, ' ').trim());

  Logger.log('===== ZERO HISTORY TABLE DIAG =====');
  Logger.log('TABLE_COUNT=' + diagTables.length);

  diagTables.forEach(function(t, i) {
    if (/出走レース|該当するデータがありません|平地レース合計|障害レース合計/.test(t)) {
      Logger.log('TABLE ' + i + ' = ' + t.substring(0, 1500));
    }
  });

  Logger.log('===== TABLE DIAG END =====');




  const tables =
    [...body.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)];

  Logger.log('対象=' + horse.name);
  Logger.log('TABLE数=' + tables.length);

  tables.forEach(function(t, i) {
    const clean = teiClean(t[0]);
    Logger.log(
      'TABLE' + i +
      ' length=' + clean.length +
      ' text=' + clean.substring(0, 700)
    );
  });

  const clean = teiClean(body);

  ['出走履歴','年月日','距離','着順'].forEach(function(word) {
    const p = clean.indexOf(word);

    Logger.log(
      word + ' index=' + p +
      (p >= 0
        ? ' context=' + clean.substring(
            Math.max(0, p - 150),
            Math.min(clean.length, p + 500)
          )
        : '')
    );
  });

  Logger.log('診断終了。保存・採点・LINE・買い目なし');
}


/**
 * JRA公式ページによる未出走判定
 * 0走を確認できない場合はnullを返す
 */

function teV26S263BZeroHistory(body) {

  if (typeof body !== 'string' || !body.length) {
    return null;
  }

  const tables = [
    ...body.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)
  ].map(x => teiClean(x[0]).replace(/\s+/g, ' ').trim());

  const noResults = tables.some(t =>
    /出走レース\s*該当するデータがありません/.test(t)
  );

  if (!noResults) return null;

  function zeroTotal(label) {

    const table = tables.find(t => t.includes(label));
    if (!table) return false;

    const p = table.indexOf(label);
    const section = table.substring(p);

    const header = section.match(
      /1着\s*2着\s*3着\s*4着以下\s*出走回数/
    );

    if (!header) return false;

    const after = section.substring(
      header.index + header[0].length
    );

    // 勝率などの見出しを除去してから数値を取得
    const cleaned = after.replace(
      /勝率|連対率|3着内率/g, ''
    );

    const values = cleaned.match(/\d+/g);

    if (!values || values.length < 5) return false;

    return values.slice(0, 5).every(
      v => Number(v) === 0
    );
  }

  if (!zeroTotal('平地レース合計')) return null;
  if (!zeroTotal('障害レース合計')) return null;

  return {
    status: 'ZERO_HISTORY',
    source: 'JRA公式競走馬ページ',
    verified: true,
    runs: 0
  };
}




function testThirdEyeV26S263BZeroHistory() {

  Logger.log('===== ZERO HISTORY TARGET DIAG =====');

  const venue = TEI.venues[1];
  const links = teiLinks(venue);
  const html = teiFetchEntry(links.entries.get(11));
  const horses = teV26S24HorseLinks(html);

  const horse = horses.find(h => h.number === 1);

  if (!horse) {
    throw new Error('京都11R 1番の馬が見つからない');
  }

  Logger.log('対象=' + horse.number + '番 ' + horse.name);
  Logger.log('CNAME=' + horse.horseCname);

  const url =
    'https://www.jra.go.jp/JRADB/accessU.html?CNAME=' +
    encodeURIComponent(horse.horseCname);

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true
  });

  Logger.log('HTTP=' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    throw new Error('JRAページ取得失敗');
  }

  const body = response.getContentText('Shift_JIS');

  Logger.log('馬名一致=' +
    teiNorm(body).includes(teiNorm(horse.name)));

  // HTMLテーブル抽出
  const diagTables = [
    ...body.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)
  ].map(x => teiClean(x[0]).replace(/\s+/g, ' ').trim());

  Logger.log('TABLE_COUNT=' + diagTables.length);

  diagTables.forEach(function(t, i) {

    Logger.log(
      'TABLE ' + i + ' = ' + t.substring(0, 2500)
    );

  });

  // 判定結果
  const zero = teV26S263BZeroHistory(body);

  Logger.log('ZERO_HISTORY_RESULT=' + JSON.stringify(zero));

  const cutoff =
    TEI.date.slice(0,4) + '-' +
    TEI.date.slice(4,6) + '-' +
    TEI.date.slice(6,8);

Logger.log('CLASSIFY_TEST=SKIPPED');

  Logger.log('===== DIAG END =====');
  Logger.log('診断のみ。保存・採点・LINE・買い目変更なし');
}


function testThirdEyeV26Step263CDryRun() {

  Logger.log('===== STEP26.3-C 3状態分類テスト =====');

  const cutoff = '2026-11-22';

  // HISTORY
  const historyHtml =
    '<table><tr>' +
    '<th>年月日</th><th>場</th><th>レース名</th>' +
    '<th>距離</th><th>馬場</th><th>頭数</th>' +
    '<th>人気</th><th>着順</th><th>騎手名</th></tr>' +
    '<tr><td>2026年11月1日</td><td>東京</td>' +
    '<td>未勝利</td><td>ダ1400</td><td>良</td>' +
    '<td>16</td><td>3</td><td>2</td><td>A</td></tr>' +
    '</table>';

  const h = teV26S263CClassify(historyHtml, cutoff);

  if (h.status !== 'HISTORY' || h.historyCount !== 1) {
    throw new Error('HISTORY判定FAIL');
  }

  Logger.log('PASS 1: HISTORY');

  // NO_HISTORY / BLOCK は公式情報が必要なため、
  // 実データを使うB2テストで別途確認する。

  const empty = teV26S263CClassify('', cutoff);

  if (empty.status !== 'BLOCK') {
    throw new Error('BLOCK判定FAIL');
  }

  Logger.log('PASS 2: BLOCK');

  Logger.log('PASS: STEP26.3-C 単体検証');
  Logger.log('採点・保存・LINE・買い目なし');
}




function testThirdEyeV26Step263BFailedHorseDiag() {

  Logger.log('===== FAILED HORSE DIAG V2 =====');

  const venue = TEI.venues[1];
  const links = teiLinks(venue);
  const html = teiFetchEntry(links.entries.get(11));
  const entry = teiEntries(html, venue.name, 11);
  const horses = teV26S24HorseLinks(html);

  if (!horses.length) {
    throw new Error('馬名リンクなし');
  }

  const horse = horses[0];
  const official = entry.horses.get(horse.number);

  Logger.log('対象=' + horse.number + '番 ' + horse.name);
  Logger.log('公式馬名一致=' +
    (!!official &&
     teiNorm(official.name) === teiNorm(horse.name)));

  if (!horse.horseCname) {
    throw new Error('CNAMEなし');
  }

  const url =
    'https://www.jra.go.jp/JRADB/accessU.html?CNAME=' +
    encodeURIComponent(horse.horseCname);

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true
  });

  Logger.log('HTTP=' + response.getResponseCode());

  if (response.getResponseCode() !== 200) {
    throw new Error('HTTP取得失敗');
  }

  const body = response.getContentText('Shift_JIS');

  Logger.log('馬名一致=' +
    teiNorm(body).includes(teiNorm(horse.name)));

  // HTMLテーブルを診断
  const diagTables = [
    ...body.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)
  ].map(function(x) {
    return teiClean(x[0]).replace(/\s+/g, ' ').trim();
  });

  Logger.log('===== ZERO HISTORY TABLE DIAG =====');
  Logger.log('TABLE_COUNT=' + diagTables.length);

  diagTables.forEach(function(t, i) {

    if (/出走レース|該当するデータがありません|平地レース合計|障害レース合計/.test(t)) {

      Logger.log(
        'TABLE ' + i + ' = ' + t.substring(0, 2000)
      );

    }

  });

  Logger.log('===== TABLE DIAG END =====');

  // 分類診断
  const cutoff =
    TEI.date.slice(0,4) + '-' +
    TEI.date.slice(4,6) + '-' +
    TEI.date.slice(6,8);

Logger.log('CLASSIFY_TEST=SKIPPED');
  Logger.log('RUNS=' +
    (classified.runs ? classified.runs.length : 0));

  Logger.log('診断のみ。保存・採点・LINE・買い目変更なし');
}

