// Amadeus Synthesis 自動試験（Chromium）。実行：node tests/smoke.js
const {chromium}=require('playwright');
const path=require('path');
const url='file://'+path.resolve(__dirname,'../index.html');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
(async()=>{
  const b=await chromium.launch();
  for(const width of [1100,360]){
    const p=await b.newPage({viewport:{width,height:900}});
    const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto(url+'#run');await p.waitForTimeout(2200);
    ok(/^\d\d:\d\d:\d\d$/.test(await p.textContent('#clock')),`${width}px 現在時刻が秒まで出る`);
    await p.click('#steps button[data-i="3"]');
    ok((await p.textContent('#crumb')).includes('Reaction'),`${width}px 現在地の階層表示`);
    await p.click('#go');await p.waitForTimeout(1200);
    ok(/^29:5\d$/.test(await p.textContent('#time')),`${width}px カウントダウン`);
    ok((await p.textContent('#eta')).includes('終了予定'),`${width}px 終了予定時刻`);
    const next=await p.textContent('#nextName');await p.click('#done');
    ok(await p.textContent('#stepName')===next,`${width}px COMPLETEで次工程へ`);
    ok((await p.evaluate(()=>document.documentElement.scrollWidth))<=width,`${width}px 横にはみ出さない`);
    ok(!errs.length,`${width}px スクリプトエラーなし ${errs.join(' ')}`);
    await p.close();
  }
  const p=await b.newPage();await p.goto(url+'#memo');await p.waitForTimeout(2200);
  await p.fill('#memo','');await p.click('#memo');
  await p.keyboard.type('Cooled 25;c ->5;c and stired the solutoin with NaHCO3 in THF');
  const v=await p.inputValue('#memo');
  ok(v.startsWith('Cooled 25 ℃ → 5 ℃'),'記号の置き換え');
  await p.click('#check');await p.click('#fixAll');
  const f=await p.inputValue('#memo');
  ok(f.includes('stirred the solution')&&f.includes('NaHCO3')&&f.includes('THF'),'綴りの訂正（略号は誤りにしない）');
  await b.close();
  console.log(fail?`${fail} 件失敗`:'全項目合格');process.exit(fail?1:0);
})();
