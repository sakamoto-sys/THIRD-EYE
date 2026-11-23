/** THIRD EYE - Saturday coverage diagnostic (read-only)
 * Run testThirdEyeSaturdayCoverage. Does not modify stored data or send LINE.
 */
function testThirdEyeSaturdayCoverage() {
  const KEY='THIRD_EYE_V25_SAT_20261121';
  const DATE='20261121';
  const clean=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').trim();
  Logger.log('===== THIRD EYE 土曜データ完全性診断 =====');
  const raw=PropertiesService.getScriptProperties().getProperty(KEY);
  if(!raw)throw new Error('土曜保存データがありません: '+KEY);
  const data=JSON.parse(raw);
  Logger.log('保存日付: '+data.date);
  Logger.log('保存開催場: '+JSON.stringify(data.venues));
  Logger.log('保存レース数: '+data.completedRaces);
  Logger.log('保存騎乗数: '+data.totalRides);
  Logger.log('保存騎手数: '+Object.keys(data.jockeys||{}).length);
  Logger.log('保存時刻: '+data.collectedAt);
  if(data.date!==DATE)throw new Error('保存データの日付が不一致');
  if(!Array.isArray(data.venues))throw new Error('開催場配列がありません');
  const url='https://www.jra.go.jp/JRADB/accessS.html';
  const response=UrlFetchApp.fetch(url,{method:'post',contentType:'application/x-www-form-urlencoded',payload:{cname:'pw01sli00/AF'},muteHttpExceptions:true});
  if(response.getResponseCode()!==200)throw new Error('JRA結果一覧 HTTP '+response.getResponseCode());
  const html=response.getContentText('Shift_JIS');
  const title=clean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||['',''])[1]);
  Logger.log('JRA結果一覧: '+title);
  if(!title.includes('レース結果'))throw new Error('JRA結果一覧ページの検証に失敗');
  const found=new Set();
  for(const m of html.matchAll(/pw01srl1(\d{3})\d{4}\d{2}\d{2}(\d{8})\/[0-9A-F]+/gi)){
    if(m[2]===DATE&&(m[1]==='005'||m[1]==='008'))found.add(m[0]);
  }
  for(const target of [{code:'005',name:'東京'},{code:'008',name:'京都'}]){
    const links=[...found].filter(x=>new RegExp('^pw01srl1'+target.code).test(x));
    Logger.log(target.name+' 11/21 JRA結果開催リンク: '+links.length);
    links.forEach(x=>Logger.log('  '+x));
    Logger.log(target.name+' 保存データに含まれる: '+data.venues.includes(target.name));
  }
  Logger.log('診断完了。保存データ変更なし・LINE送信なし');
}
