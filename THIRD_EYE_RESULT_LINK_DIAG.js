/** STEP 14.1: JRA日曜結果リンクの取得経路診断（読み取り専用）
 * Run testThirdEyeResultLinkDiagnostic. No LINE, no property writes, no triggers.
 */
function testThirdEyeResultLinkDiagnostic() {
  const date='20261122';
  const targets=[
    {label:'JRA PC結果トップ',url:'https://www.jra.go.jp/JRADB/accessS.html'},
    {label:'JRA mobile結果トップ',url:'https://sp.jra.jp/JRADB/accessS.html'},
    {label:'JRA app結果トップ',url:'https://app.jra.jp/JRADB/accessS.html'},
    {label:'京都土曜実在結果',url:'https://sp.jra.jp/JRADB/accessS.html?CNAME=sw01sde1008202605050420261121%2F1A'},
    {label:'京都日曜出馬表',url:'https://app.jra.jp/JRADB/accessD.html?CNAME=sw01ddd0108202605060120261122%2FCA'}
  ];
  Logger.log('===== THIRD EYE STEP 14.1 結果リンク診断 =====');
  for(const t of targets){
    try {
      const res=UrlFetchApp.fetch(t.url,{muteHttpExceptions:true,followRedirects:true});
      const html=res.getContentText('Shift_JIS');
      const title=(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||'';
      const candidates=[...html.matchAll(/(?:pw|sw)01s(?:de1|rl1)[0-9A-Za-z/]+/gi)].map(m=>m[0]);
      const uniq=[...new Set(candidates)];
      const today=uniq.filter(s=>s.includes(date));
      Logger.log(t.label+' HTTP '+res.getResponseCode()+' / '+html.length+'文字 / title='+title.replace(/<[^>]+>/g,'').slice(0,90));
      Logger.log('  結果系CNAME '+uniq.length+'件 / 本日付 '+today.length+'件');
      today.slice(0,12).forEach(s=>Logger.log('  TODAY '+s));
      if(!today.length)uniq.slice(0,3).forEach(s=>Logger.log('  SAMPLE '+s));
      Logger.log('  日付記載='+html.includes('11月22日')+' / レース結果記載='+html.includes('レース結果'));
    }catch(e){Logger.log(t.label+' ERROR '+String(e));}
  }
  Logger.log('診断終了。結果リンクが0件でも「未確定」とは断定しない。');
}
