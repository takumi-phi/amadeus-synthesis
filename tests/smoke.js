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
  // 時間の数字が輪の内側に収まる（Windows の低い画面・字幅の広い書体を想定）
  for(const [w,h,font] of [[1229,577,''],[1536,730,''],[1229,577,'"DejaVu Sans",Verdana,sans-serif'],[390,844,'"DejaVu Sans",Verdana,sans-serif']]){
    const q=await b.newPage({viewport:{width:w,height:h}});await q.goto(url+'#run');await q.waitForTimeout(2300);
    if(font)await q.addStyleTag({content:`.dial .time{font-family:${font}!important;font-weight:400!important}`});
    await q.evaluate(()=>document.querySelector('#steps button[data-i="4"]').click());await q.waitForTimeout(200); // 2:00:00 の工程
    const m=await q.evaluate(()=>{const t=document.getElementById('time').getBoundingClientRect(),c=document.getElementById('ring').getBoundingClientRect(),d=document.getElementById('dial').getBoundingClientRect();
      return{tw:t.width,inner:c.width*0.8,dx:Math.abs(t.left+t.width/2-(d.left+d.width/2))}});
    ok(m.tw<=m.inner&&m.dx<2,`${w}x${h}${font?' 広い書体':''} 時間の数字が輪の内側の中央に収まる（${Math.round(m.tw)}/${Math.round(m.inner)}px）`);await q.close()}
  // AMS 共通の動き
  {const q=await b.newPage({viewport:{width:1100,height:900}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    await q.goto(url);await q.waitForTimeout(2450);
    ok(await q.$eval('[data-screen=menu]',e=>e.classList.contains('enter')&&e.querySelectorAll('.rv').length===5),'動き：起動演出のあとメニューが順にせり上がる');
    await q.goto(url+'#run');await q.waitForTimeout(2300);
    await q.click('#steps button[data-i="2"]');
    ok(await q.$eval('#dial',e=>e.classList.contains('flare')),'動き：工程が変わるとタイマーが光る');
    ok(await q.$eval('#nextName',e=>e.closest('.card').classList.contains('glowing')),'動き：NEXT が発光');
    await q.click('#go');await q.waitForTimeout(300);
    ok(await q.$eval('#dial',e=>e.classList.contains('run')),'動き：計測中は呼吸する印');
    await q.evaluate(()=>{const d=JSON.parse(localStorage.getItem('amadeus-synthesis-v1'));});
    await q.click('#minus');await q.click('#minus');await q.click('#minus');await q.click('#minus');await q.click('#minus');await q.waitForTimeout(500);
    ok(await q.$eval('#nextName',e=>e.closest('.card').classList.contains('nudge')),'動き：時間切れで NEXT が脈打つ');
    await q.goto(url+'#route');await q.waitForTimeout(150);
    ok(await q.$eval('#cv',e=>e.classList.contains('enter')&&e.querySelectorAll('[data-card].rv').length===16),'動き：ROUTE のカードが順に現れる');
    await q.waitForTimeout(2600);
    await q.click('#cv [data-card]:has-text("Stir at 0")');await q.click('[data-sh="ok"]');
    ok(!(await q.$eval('#cv',e=>e.classList.contains('enter'))),'動き：編集のたびには再生しない');
    ok(!errs.length,'動き：スクリプトエラーなし '+errs.join(' '));await q.close()}
  {const c=await b.newContext({reducedMotion:'reduce',viewport:{width:1100,height:900}});const q=await c.newPage();
    await q.goto(url+'#route');await q.waitForTimeout(1000);
    ok(await q.$eval('#cv',e=>!e.classList.contains('enter')&&!e.querySelector('.rv')),'動き：動きを減らす設定では再生しない');
    const anim=await q.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>getComputedStyle(e).animationName!=='none').length);
    ok(anim===0,'動き：動きを減らす設定ではアニメーション0件');await c.close()}
  // ROUTE：VISUAL エディタ
  {const q=await b.newPage({viewport:{width:1100,height:900}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    await q.goto(url+'#run');await q.waitForTimeout(2200);await q.click('#steps button[data-i="3"]'); // Stir at 0 ℃ を進行中に
    await q.goto(url+'#route');await q.waitForTimeout(600);await q.click('#modeVis');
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
    ok(await q.$eval('#ve .st.now .ti',e=>e.value)==='Stir at 0 ℃','ROUTE 進行中の工程に印（LIST）');
    await q.setViewportSize({width:360,height:800});await q.waitForTimeout(200);
    ok((await q.evaluate(()=>document.documentElement.scrollWidth))<=360,'ROUTE 360px 横にはみ出さない');
    ok(!errs.length,'ROUTE スクリプトエラーなし '+errs.join(' '));await q.close()}
  // ROUTE：CARDS
  {const q=await b.newPage({viewport:{width:1280,height:900}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    await q.goto(url+'#run');await q.waitForTimeout(2200);await q.click('#steps button[data-i="3"]');
    await q.goto(url+'#route');await q.waitForTimeout(600);
    const msg=()=>q.textContent('#routeMsg'),draft=()=>q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).draft);
    ok(await q.isVisible('#cv')&&(await q.$$eval('#cv [data-card]',x=>x.length))===16,'CARDS 既定の表示で16枚のカード');
    ok((await q.$$eval('#cv .sg',x=>x.length))===2&&(await q.$$eval('#cv .sg:first-of-type .col',x=>x.length))===3,'CARDS 段階ごとに Phase の列');
    ok((await q.textContent('#cv [data-card].now .t'))==='Stir at 0 ℃','CARDS 進行中のカードに NOW');
    // カードをタップ → シートで編集
    await q.click('#cv [data-card]:has-text("Warm to rt and stir")');
    ok(await q.isVisible('#sheet')&&(await q.inputValue('#shT'))==='Warm to rt and stir','CARDS カードをタップで編集シート');
    {const r=await q.$eval('#sheet .pn',e=>{const b=e.getBoundingClientRect();return[b.top,b.bottom,innerHeight]});ok(r[0]>=0&&r[1]<=r[2]+1,'CARDS シートが画面内に出る（PC）')}
    ok((await q.textContent('#shLoc')).includes('Reaction'),'CARDS シートに現在地');
    await q.click('#shChips [data-q="3600"]');ok((await q.inputValue('#shD'))==='1h','CARDS 時間チップで 1 h');
    await q.fill('#shT','Warm to rt, stir');await q.click('[data-sh="ok"]');
    ok(!(await q.isVisible('#sheet'))&&(await q.textContent('#cv')).includes('Warm to rt, stir')&&(await q.textContent('#cv')).includes('1 h'),'CARDS DONE で反映');
    ok((await msg()).includes('未適用'),'CARDS 未適用の表示');
    // + STEP → シートが開き、候補で時間が入る → Enter, Enter で閉じる
    const wk=await q.$eval('#cv .sg:first-of-type .col:nth-child(3) .col-b',e=>e.dataset.drop);
    await q.click(`#cv .addc[data-p="${wk}"]`);
    ok(await q.isVisible('#sheet')&&await q.evaluate(()=>document.activeElement.id==='shT'),'CARDS + STEP でシートが開く');
    await q.keyboard.type('Wash with brine');await q.keyboard.press('Enter');
    ok((await q.inputValue('#shD'))==='5','CARDS 候補を選ぶと時間も入る');await q.keyboard.press('Enter');
    ok(!(await q.isVisible('#sheet'))&&(await q.$$eval(`#cv [data-drop="${wk}"]>[data-card]`,x=>x.length))===5,'CARDS Workup に5枚目');
    // シートで次の Phase へ
    await q.click('#cv [data-card]:has-text("Check by TLC")');await q.click('[data-sh="next"]');
    ok((await q.textContent('#shLoc')).includes('Workup'),'CARDS PHASE → で次の Phase へ');
    await q.keyboard.press('Escape');ok(!(await q.isVisible('#sheet')),'CARDS Esc で閉じる');
    ok(/Workup\n\s+Check by TLC/.test(await draft()),'CARDS 移動が下書きに反映');
    await q.click('#undo');ok(/3:1\)\n\s+Workup/.test(await draft()),'CARDS UNDO で Phase 移動を戻す');
    // ドラッグ：Reaction の "Add Et3N" を Workup の先頭へ
    await q.$eval('#cv .sg:first-of-type .cols',e=>e.scrollIntoView({block:'center'}));await q.waitForTimeout(100);
    const src=await q.$('#cv [data-card]:has-text("Add Et3N") .hd'),dst=await q.$(`#cv [data-drop="${wk}"]>[data-card]`);
    const a1=await src.boundingBox(),b1=await dst.boundingBox();
    await q.mouse.move(a1.x+a1.width/2,a1.y+a1.height/2);await q.mouse.down();
    await q.mouse.move(a1.x+40,a1.y+20,{steps:4});await q.mouse.move(b1.x+b1.width/2,b1.y+6,{steps:10});await q.mouse.up();
    ok(/Workup\n\s+Add Et3N/.test(await draft()),'CARDS ドラッグで別の Phase の先頭へ');
    await q.click('#undo');ok(/Reaction\n\s+Add Et3N/.test(await draft()),'CARDS UNDO でドラッグを戻す');
    // ⋯ → 削除 → UNDO
    const n0=await q.$$eval('#cv [data-card]',x=>x.length);
    await q.click('#cv .sg:first-of-type .col:first-child .more');await q.click('#cv .sg:first-of-type .col:first-child .ops [data-op="del"]');
    ok((await q.$$eval('#cv [data-card]',x=>x.length))===n0-2,'CARDS ⋯ から Phase ごと削除');
    await q.click('#undo');ok((await q.$$eval('#cv [data-card]',x=>x.length))===n0,'CARDS UNDO で Phase を戻す');
    // キーボード：カードで Enter
    await q.focus('#cv [data-card]');await q.keyboard.press('Enter');ok(await q.isVisible('#sheet'),'CARDS キーボード Enter で開く');await q.keyboard.press('Escape');
    // APPLY → RUN
    await q.click('#routeApply');await q.goto(url+'#run');await q.waitForTimeout(400);
    ok((await q.textContent('#stepName'))==='Stir at 0 ℃'&&(await q.$$eval('#steps button',x=>x.length))===17,'CARDS APPLY 後も進行中の工程を保ち 17 工程');
    await q.goto(url+'#route');await q.waitForTimeout(400);
    ok(await q.isVisible('#cv'),'CARDS 表示方法を覚える');
    for(const w of [375,360]){await q.setViewportSize({width:w,height:800});await q.waitForTimeout(150);
      await q.evaluate(()=>scrollTo(0,400));await q.click('#cv [data-card]:has-text("Cool to 0")');await q.waitForTimeout(350);
      {const r=await q.$eval('#sheet .pn',e=>{const b=e.getBoundingClientRect();return[b.top,b.bottom,innerHeight]});ok(r[0]>=0&&Math.abs(r[1]-r[2])<2,`CARDS ${w}px シートが画面下端に出る`)}
      await q.keyboard.press('Escape');
      ok((await q.evaluate(()=>document.documentElement.scrollWidth))<=w,`CARDS ${w}px 横にはみ出さない`)}
    ok(!errs.length,'CARDS スクリプトエラーなし '+errs.join(' '));await q.close()}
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
