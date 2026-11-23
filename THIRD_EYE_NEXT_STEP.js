/** THIRD EYE next step: actual-data Flex card + scoring readiness audit.
 * Requires THIRD_EYE_INTEGRATION.gs and THIRD_EYE_LIVE.gs.
 * Does NOT create triggers, place bets, or send prediction tickets.
 */
function teNextJockeyKey(name) {
  return String(name || '').normalize('NFKC').replace(/[\s　☆★△▲◇◆▽▼◎○]/g, '').replace(/[．。]/g,'.');
}
function teNextSaturdayStats() {
  const raw=PropertiesService.getScriptProperties().getProperty('THIRD_EYE_V25_SAT_20261121');
  if(!raw) throw new Error('土曜騎手成績が未保存');
  const data=JSON.parse(raw);
  if(data.date!=='20261121'||!data.jockeys)throw new Error('土曜騎手成績の形式/日付が不一致');
  const map=new Map();
  Object.keys(data.jockeys).forEach(name=>{
    const s=data.jockeys[name], rides=Number(s.rides), top3=Number(s.top3);
    if(!Number.isInteger(rides)||rides<1||!Number.isInteger(top3)||top3<0||top3>rides)throw new Error('土曜成績不正: '+name);
    const key=teNextJockeyKey(name);
    if(map.has(key))throw new Error('騎手名の正規化衝突: '+name);
    map.set(key,{name,rides,top3,rate:top3/rides});
  });
  return map;
}
function teNextRace(venueName,raceNumber) {
  const venue=TEI.venues.find(v=>v.name===venueName);
  if(!venue)throw new Error('競馬場不明: '+venueName);
  if(!Number.isInteger(raceNumber)||raceNumber<1||raceNumber>12)throw new Error('レース番号不正');
  const links=teiLinks(venue);
  return teiMergedRace(venue,raceNumber,links);
}
function teNextLinePush(message) {
  const props=PropertiesService.getScriptProperties();
  const token=props.getProperty('LINE_CHANNEL_ACCESS_TOKEN'), user=props.getProperty('LINE_USER_ID');
  if(!token||!user)throw new Error('LINE認証設定なし');
  const response=UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push',{
    method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+token},
    payload:JSON.stringify({to:user,messages:[message]}),muteHttpExceptions:true
  });
  if(response.getResponseCode()!==200)throw new Error('LINE '+response.getResponseCode()+' '+response.getContentText());
}
/** Real-data preview: top 5 by win odds, NOT THIRD EYE predicted ranking. */
function testThirdEyeRealDataCard() {
  const now=Utilities.formatDate(new Date(),'Asia/Tokyo','yyyyMMdd HH:mm:ss');
  const race=teNextRace('東京',1);
  const stats=teNextSaturdayStats();
  const sorted=race.horses.slice().sort((a,b)=>a.odds-b.odds||a.number-b.number);
  const rows=sorted.slice(0,5).map(h=>{
    const s=stats.get(teNextJockeyKey(h.jockey));
    const rate=s?(s.top3+'/'+s.rides+' 3着内 '+(s.rate*100).toFixed(1)+'%'):'土曜データなし';
    return {type:'box',layout:'vertical',margin:'md',contents:[
      {type:'text',text:h.number+'番 '+h.name,weight:'bold',size:'sm',wrap:true},
      {type:'text',text:'単勝 '+h.odds+'倍 / '+h.jockey+' / '+rate,size:'xs',color:'#64748B',wrap:true,margin:'xs'}
    ]};
  });
  const msg={type:'flex',altText:'THIRD EYE 実データ確認カード（予想・買い目ではありません）',contents:{
    type:'bubble',size:'mega',header:{type:'box',layout:'vertical',backgroundColor:'#101827',contents:[
      {type:'text',text:'TEAM THIRD EYE',color:'#FFFFFF',weight:'bold',size:'lg'},
      {type:'text',text:'REAL DATA / 参考情報',color:'#93C5FD',size:'xs',margin:'sm'}]},
    body:{type:'box',layout:'vertical',contents:[
      {type:'text',text:race.venue+race.race+'R  '+race.time+'発走',weight:'bold',size:'lg'},
      {type:'text',text:'予想ではありません・購入しないでください',color:'#B91C1C',weight:'bold',size:'sm',wrap:true,margin:'md'},
      {type:'text',text:'単勝オッズ順 上位5頭（騎手成績は前日土曜のみ）',size:'xs',wrap:true,color:'#64748B',margin:'md'},
      {type:'separator',margin:'md'},...rows,
      {type:'separator',margin:'lg'},
      {type:'text',text:'取得確認: '+now+' JST / オッズは変動します',size:'xs',color:'#64748B',wrap:true,margin:'md'},
      {type:'text',text:'日曜確定成績・馬場適性・騎手評価点は未反映',size:'xs',color:'#64748B',wrap:true,margin:'sm'}]}
  }};
  teNextLinePush(msg);
  Logger.log('PASS: 実データLINEカード送信 '+race.venue+race.race+'R '+race.horses.length+'頭');
}
/** Audit required inputs, without replacing missing scoring fields with invented values. */

function testThirdEyePredictionReadiness() {

  Logger.log('===== THIRD EYE 採点接続監査 =====');

  const race = teNextRace('東京', 1);
  const stats = teNextSaturdayStats();

  let ready = 0;
  let blocked = 0;

  race.horses.forEach(h => {

    const jockey = stats.get(
      teNextJockeyKey(h.jockey)
    );

    const boost = jockey ? 0 : null;

    const missing = [];

    if (!Number.isFinite(h.odds)) missing.push('odds');
    if (!Number.isFinite(h.popularity)) missing.push('popularity');

    // 現時点で未接続。推測値を入れない。
    missing.push('biasPoints');
    missing.push('riderPoints');

    if (boost === null) missing.push('jockeyBoost');

    if (missing.length) {
      blocked++;
      Logger.log(
        'BLOCK ' + h.number + '番 ' + h.name +
        ': ' + missing.join(',')
      );
    } else {
      ready++;
    }
  });

  Logger.log('採点可能=' + ready);
  Logger.log('未接続=' + blocked);
  Logger.log('判定=' + (blocked ? 'BLOCKED' : 'READY'));
  Logger.log('採点・保存・LINE送信なし');
}

