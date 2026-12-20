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
  // ROUTE：VISUAL エディタ
  {const q=await b.newPage({viewport:{width:1100,height:900}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    await q.goto(url+'#run');await q.waitForTimeout(2200);await q.click('#steps button[data-i="3"]'); // Stir at 0 ℃ を進行中に
    await q.goto(url+'#route');await q.waitForTimeout(600);
    const msg=()=>q.textContent('#routeMsg');
    ok((await msg()).includes('16 steps')&&(await msg()).includes('適用済み'),'ROUTE 見本ルートを読み込む');
    // Workup に工程を追加し、候補から選ぶと時間も入る
    const wk=await q.$eval('#ve>.g>.gk>.g>.gk>.g:nth-child(3)',e=>e.dataset.p);
    await q.click(`#ve [data-add="step"][data-p="${wk}"]`);
    await q.keyboard.type('Wash with brine');
    const last=await q.locator(`#ve .g[data-p="${wk}"]>.gk>.st .du`).last().inputValue();
    ok(last==='5','ROUTE 候補の工程名を選ぶと時間も入る');
    ok((await msg()).includes('17 steps')&&(await msg()).includes('未適用'),'ROUTE 追加すると未適用の表示');
    // 時間を手入力
    await q.locator(`#ve .g[data-p="${wk}"]>.gk>.st .du`).last().fill('1h30m');await q.keyboard.press('Tab');
    ok(await q.locator(`#ve .g[data-p="${wk}"]>.gk>.st .du`).last().inputValue()==='1h30m','ROUTE 時間 1h30m を受け付ける');
    // 段階をまたいで移動：Workup の先頭工程を ↑ で Reaction の末尾へ
    const first=await q.locator(`#ve .g[data-p="${wk}"]>.gk>.st`).first().getAttribute('data-p');
    await q.click(`#ve [data-op="up"][data-p="${first}"]`);
    const draft=await q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).draft);
    ok(/Check by TLC[^\n]*\n\s+Quench with sat\. NH4Cl \| 2\n\s+Workup/.test(draft),'ROUTE ↑で隣の工程群（Reaction）の末尾へ移る');
    // UNDO で戻る
    await q.click('#undo');
    const d2=await q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).draft);
    ok(/Workup\n\s+Quench with sat\. NH4Cl/.test(d2),'ROUTE UNDO で移動を取り消す');
    // 削除 → UNDO
    const n0=await q.$$eval('#ve .st',x=>x.length);
    await q.locator(`#ve .g[data-p="${wk}"]>.gk>.st [data-op="del"]`).first().click();
    ok(await q.$$eval('#ve .st',x=>x.length)===n0-1,'ROUTE 工程を削除');
    await q.click('#undo');ok(await q.$$eval('#ve .st',x=>x.length)===n0,'ROUTE UNDO で削除を取り消す');
    // TEXT と同期
    await q.click('#modeTxt');ok((await q.inputValue('#routeText')).includes('Wash with brine | 1h30m'),'ROUTE VISUAL の編集が TEXT に反映');
    await q.click('#modeVis');
    // Stage 2 に Phase を追加して工程名を入力し Enter で時間へ、Enter で次の工程
    const st2=await q.$eval('#ve>.g>.gk>.g:nth-child(2)',e=>e.dataset.p);
    await q.click(`#ve [data-add="phase"][data-name="Workup"][data-p="${st2}"]`);
    ok(await q.evaluate(()=>document.activeElement.classList.contains('ti')),'ROUTE + Workup で工程名に入力位置が移る');
    await q.keyboard.type('Dry under high vacuum');await q.keyboard.press('Enter');
    ok(await q.evaluate(()=>document.activeElement.classList.contains('du')&&document.activeElement.value==='1h'),'ROUTE Enter で時間欄へ（候補の時間入り）');
    await q.keyboard.press('Enter');ok(await q.evaluate(()=>document.activeElement.classList.contains('ti')&&document.activeElement.value===''),'ROUTE 時間欄で Enter → 次の工程を追加');
    // APPLY：進行中の工程を保つ
    await q.click('#routeApply');
    ok((await msg()).includes('適用済み'),'ROUTE APPLY');
    await q.goto(url+'#run');await q.waitForTimeout(500);
    ok((await q.textContent('#stepName'))==='Stir at 0 ℃','ROUTE 適用後も進行中の工程を保つ');
    ok((await q.$$eval('#steps button',x=>x.length))===19,'ROUTE 適用した工程数が RUN に出る');
    await q.goto(url+'#route');await q.waitForTimeout(500);
    ok(await q.$eval('#ve .st.now .ti',e=>e.value)==='Stir at 0 ℃','ROUTE 進行中の工程に印');
    await q.setViewportSize({width:360,height:800});await q.waitForTimeout(200);
    ok((await q.evaluate(()=>document.documentElement.scrollWidth))<=360,'ROUTE 360px 横にはみ出さない');
    ok(!errs.length,'ROUTE スクリプトエラーなし '+errs.join(' '));await q.close()}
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
