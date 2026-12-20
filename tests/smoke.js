// Amadeus Synthesis 自動試験（Chromium）。実行：node tests/smoke.js（公開版は URL=https://takumi-phi.github.io/amadeus-synthesis/ を付ける）
const {chromium}=require('playwright');
const path=require('path');
const url=process.env.URL||'file://'+path.resolve(__dirname,'../index.html');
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
    if(width>760){const top=()=>p.$eval('#dial',e=>e.getBoundingClientRect().top);
      await p.evaluate(()=>scrollTo(0,200));await p.waitForTimeout(150);const y0=await top();
      await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));await p.waitForTimeout(150);const y1=await top(),sc=await p.evaluate(()=>scrollY);
      ok(sc>400&&Math.abs(y1-y0)<2&&y1>0,`${width}px 右の列をスクロールしてもタイマーは動かない`);await p.evaluate(()=>scrollTo(0,0))}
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
  // 記号ボタンの列がスクロールしても残る
  for(const w of [1100,360]){await p.setViewportSize({width:w,height:800});
    await p.fill('#memo',Array.from({length:60},(_,i)=>'Line '+(i+1)+' stirred.').join('\n'));
    await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));await p.waitForTimeout(200);
    const t=await p.$eval('[data-screen=memo] .tools',e=>e.getBoundingClientRect().top),bh=await p.$eval('.bar',e=>e.offsetHeight),sc=await p.evaluate(()=>scrollY);
    ok(sc>800&&Math.abs(t-bh)<2,`${w}px メモをスクロールしても記号ボタンが残る`);
    await p.click('.tools [data-ins="℃"]');ok((await p.inputValue('#memo')).includes('℃'),`${w}px スクロール後も記号ボタンで挿入できる`);
    ok((await p.evaluate(()=>document.documentElement.scrollWidth))<=w,`${w}px MEMO 横にはみ出さない`);
    await p.evaluate(()=>scrollTo(0,0))}
  await p.setViewportSize({width:1280,height:720});
  // 定型文
  await p.fill('#memo','');await p.click('#memo');
  await p.keyboard.type('//st 25');
  ok((await p.inputValue('#memo'))==='The mixture was stirred at 25 ℃ for ','定型文：//略語＋空白で展開し {_} にカーソル');
  await p.keyboard.press('Tab');await p.keyboard.type('1 h. //q');await p.keyboard.press('Tab');
  ok((await p.inputValue('#memo')).endsWith('25 ℃ for 1 h. The reaction was quenched with sat. NH4Cl aq. at 0 ℃.'),'定型文：Tabで文末へ移り、Tabで展開');
  await p.fill('#memo','Washed with cold Et2O twice.');
  await p.evaluate(()=>{const t=document.getElementById('memo');t.focus();t.setSelectionRange(0,t.value.length)});
  await p.click('#phAdd');
  await p.fill('#ped li:last-child input','wet');
  await p.fill('#memo','');await p.click('#memo');await p.keyboard.type('Solid //wet ');
  ok((await p.inputValue('#memo'))==='Solid Washed with cold Et2O twice.','定型文：選択範囲を登録し略語で展開');
  await p.click('#phDone');
  const n=await p.$$eval('#phr button',x=>x.length);
  await p.reload();await p.waitForTimeout(2200);
  {const m=await p.$$eval('#phr button',x=>x.length);ok(m===n&&n===7,'定型文：再読込後も残る（'+n+'→'+m+'）')}
  await p.fill('#memo','');await p.click('#phr button[data-ph="5"]');
  ok(/^\[\d\d:\d\d:\d\d\] .+: $/.test((await p.inputValue('#memo')).split('\n').pop()),'定型文：{time:s}・{step} の置換');
  await p.screenshot({path:process.env.SHOT||'/dev/null'}).catch(()=>{});
  await b.close();
  console.log(fail?`${fail} 件失敗`:'全項目合格');process.exit(fail?1:0);
})();
