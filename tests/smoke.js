// Amadeus Synthesis 自動試験（Chromium）。実行：node tests/smoke.js（公開版は URL=https://takumi-phi.github.io/amadeus-synthesis/ を付ける）
const {chromium}=require('playwright');
const path=require('path');
const url=process.env.URL||'file://'+path.resolve(__dirname,'../index.html');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
// 試験用のルート（アプリには見本ルートを入れない）
const SAMPLE=`Route A: Boc-amino alcohol
  Stage 1: Boc protection
    Setup
      Dry flask under N2, add amine in DCM | 10
      Cool to 0 ℃ in ice bath | 10
    Reaction
      Add Et3N, then Boc2O dropwise | 5
      Stir at 0 ℃ | 30
      Warm to rt and stir | 2h
      Check by TLC (hexane/EtOAc 3:1)
    Workup
      Quench with sat. NH4Cl | 2
      Separation: extract with DCM ×3 | 15
      Dry over Na2SO4, filter | 15
      Concentrate under reduced pressure | 20
  Stage 2: Reduction
    Reaction
      Dissolve ester in THF, cool to 0 ℃ | 10
      Add LiAlH4 portionwise | 10
      Stir at 0 ℃ → rt | 1h
    Workup
      Fieser quench | 15
      Filter through Celite | 10
    Purification
      Flash column (hexane/EtOAc) | 45`;
const KEY='amadeus-synthesis-v1';
// 条件が成り立つまで待つ。waitForFunction は版によって eval を使い、ページの CSP に止められるため使わない
const until=async(pg,f,arg,{timeout=30000}={})=>{for(const t=Date.now();;){if(await pg.evaluate(f,arg))return true;if(Date.now()-t>timeout)throw new Error('until: '+timeout+'ms 待っても成り立たない');await pg.waitForTimeout(40)}};
// 初期データは一度ページを開いて書き込み、いったん離れてから試験を始める
// （addInitScript で入れると、ページ生成直後の localStorage が空に見えることがあり、読み直しのたびに保存を上書きしてしまう）
const seedPg=async(pg,st)=>{await pg.goto(url+'#seed');await pg.evaluate(([k,v])=>localStorage.setItem(k,v),[KEY,typeof st==='string'?st:JSON.stringify(st)]);await pg.goto('about:blank');
  // 入ったことを別の読み込みで確かめる。欠けていたら黙ってやり直さず知らせる
  await pg.goto(url+'#seed');const n=await pg.evaluate(k=>(localStorage.getItem(k)||'').length,KEY);if(!n)console.log('NOTE 初期データが次の読み込みで見えない');await pg.goto('about:blank')};
const SEEDED={v:2,exps:[{id:'e1',name:'Exp 1',route:SAMPLE,draft:SAMPLE,cur:0,doneIx:[],remain:null,endAt:null,memo:''}],active:'e1'};
const activeDraft=()=>(d=>d.exps.find(e=>e.id===d.active).draft)(JSON.parse(localStorage.getItem('amadeus-synthesis-v1')));
(async()=>{
  const b=await chromium.launch();
  const rawCtx=b.newContext.bind(b),rawPage=async o=>(await rawCtx(o)).newPage();
  b.newContext=async o=>{const c=await rawCtx(o),np=c.newPage.bind(c);c.newPage=async()=>{const pg=await np();await seedPg(pg,SEEDED);return pg};return c};
  b.newPage=async o=>(await b.newContext(o)).newPage();
  // 互いに独立した試験を、別々のコンテキストで同時に3つずつ走らせる。動きの時間を見る試験（solo）は最後に単独で
  const jobs=[],solos=[],job=f=>jobs.push(f),solo=f=>solos.push(f);
  job(async()=>{
  for(const width of [1100,360]){
    const p=await b.newPage({viewport:{width,height:900}});
    const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto(url+'#run');await p.waitForTimeout(2200);
    ok(/^\d{4}\.\d\d\.\d\d[日月火水木金土]\d\d:\d\d:\d\d$/.test(await p.textContent('.nixclock')),`${width}px 現在時刻が秒まで出る`);
    await p.click('#steps button[data-i="3"]');
    ok((await p.textContent('#crumb')).includes('Reaction'),`${width}px 現在地の階層表示`);
    await p.click('#go');await p.waitForTimeout(1200);
    ok(/^29:5\d$/.test(await p.textContent('#time')),`${width}px カウントダウン`);
    ok((await p.textContent('#eta')).includes('終了予定'),`${width}px 終了予定時刻`);
    await until(p,()=>/^29/.test(document.querySelector('.ex .ext').textContent)); // 札は1秒ごとの更新なので、少し遅れて変わる
    ok(await p.evaluate(()=>/^\d\d:\d\d:\d\d$/.test(document.querySelector('#eta .tubes')?.textContent)&&/^29:5\d$/.test(document.querySelector('.ex .ext.tubes')?.textContent)),`${width}px 終了予定と実験の札もニキシー管`);
    ok(await p.evaluate(()=>{const e=document.getElementById('eta'),g=document.createRange();g.selectNodeContents(e);const a=g.getBoundingClientRect(),c=e.closest('.card').getBoundingClientRect();return a.right<=c.right&&(innerWidth<900||a.height<26)}),`${width}px 終了予定が枠に収まる（広い画面では1行）`);
    ok(await p.evaluate(()=>{const m=document.getElementById('miniTime');return m.classList.contains('tubes')&&(m.offsetWidth>0)===(innerWidth<=760)}),`${width}px STEPS の横の残り時間は狭い画面だけに出る`);
    await p.evaluate(()=>{location.hash='menu'});await p.waitForTimeout(1500);ok(await p.evaluate(()=>/^29:5\d$/.test(document.querySelector('.now .t.tubes')?.textContent)&&document.documentElement.scrollWidth<=innerWidth),`${width}px MENU の残り時間もニキシー管`);await p.evaluate(()=>{location.hash='run'});await p.waitForTimeout(900);
    const next=await p.textContent('#nextName');await p.click('#done');
    ok(await p.textContent('#stepName')===next,`${width}px COMPLETEで次工程へ`);
    ok((await p.evaluate(()=>document.documentElement.scrollWidth))<=width,`${width}px 横にはみ出さない`);
    if(width>760){const pos=()=>p.evaluate(()=>['#dial','.c-clock','.c-next','.c-prog','#runAdd'].map(x=>document.querySelector(x).getBoundingClientRect()).map(r=>[Math.round(r.top),r.top>=0&&r.bottom<=innerHeight]));
      const a=await pos();await p.hover('#steps');await p.mouse.wheel(0,3000);await p.waitForTimeout(300);const z=await pos(),st=await p.$eval('#steps',e=>[e.scrollTop,Math.round(e.scrollTop+e.clientHeight-e.scrollHeight)]);
      ok(st[0]>100&&Math.abs(st[1])<2&&z.every((r,i)=>r[1]&&Math.abs(r[0]-a[i][0])<60)&&a.every(r=>r[1]),`${width}px 工程を最後までスクロールしてもタイマー群と + STEP が見える `+JSON.stringify([a,z,st]))}
    else{await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));await p.waitForTimeout(200);
      ok(await p.evaluate(()=>{const r=document.getElementById('runAdd').getBoundingClientRect();return r.top>=0&&r.bottom<innerHeight&&/\d/.test(document.getElementById('miniTime').textContent)&&document.getElementById('miniTime').offsetWidth>0}),`${width}px 下までスクロールしても残り時間と + STEP が見える`)}
    ok(!errs.length,`${width}px スクリプトエラーなし ${errs.join(' ')}`);
    await p.close();
  }
  });
  job(async()=>{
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
    const t=await p.$eval('[data-screen=memo] .tools',e=>e.getBoundingClientRect().top),bh=await p.$eval('#exHead',e=>e.getBoundingClientRect().bottom),sc=await p.evaluate(()=>scrollY);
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
  await p.reload();await p.waitForTimeout(2200);await until(p,n=>document.querySelectorAll('#phr button').length===n,n,{timeout:3000}).catch(()=>{});
  {const m=await p.$$eval('#phr button',x=>x.length);ok(m===n&&n===7,'定型文：再読込後も残る（'+n+'→'+m+'）')}
  await p.fill('#memo','');await p.click('#phr button[data-ph="5"]');
  ok(/^\[\d\d:\d\d:\d\d\] .+: $/.test((await p.inputValue('#memo')).split('\n').pop()),'定型文：{time:s}・{step} の置換');
  await p.screenshot({path:process.env.SHOT||'/dev/null'}).catch(()=>{});
  });
  job(async()=>{
  // 時間の数字が輪の内側に収まる（Windows の低い画面・字幅の広い書体を想定）
  for(const [w,h,font] of [[1229,577,''],[1536,730,''],[1229,577,'"DejaVu Sans",Verdana,sans-serif'],[390,844,'"DejaVu Sans",Verdana,sans-serif']]){
    const q=await b.newPage({viewport:{width:w,height:h}});await q.goto(url+'#run');await q.waitForTimeout(2300);
    if(font)await q.addStyleTag({content:`.dial .time{font-family:${font}!important;font-weight:400!important}`});
    await q.evaluate(k=>{const b=document.querySelector('#steps button[data-i="4"]');if(!b)throw Error('工程が出ていない 保存='+(localStorage.getItem(k)||'').length+' 工程='+document.querySelectorAll('#steps button').length+' '+location.hash);b.click()},KEY);await q.waitForTimeout(200); // 2:00:00 の工程
    const m=await q.evaluate(()=>{const t=document.getElementById('time').getBoundingClientRect(),c=document.getElementById('ring').getBoundingClientRect(),d=document.getElementById('dial').getBoundingClientRect();
      return{tw:t.width,inner:c.width*0.8,dx:Math.abs(t.left+t.width/2-(d.left+d.width/2))}});
    ok(m.tw<=m.inner&&m.dx<2,`${w}x${h}${font?' 広い書体':''} 時間の数字が輪の内側の中央に収まる（${Math.round(m.tw)}/${Math.round(m.inner)}px）`);await q.close()}
  });
  job(async()=>{
  // 計測中も輪がずれない（画面の段組みと「計測中」の印が同じ名前で衝突していた）
  for(const [w,h] of [[1366,768],[1920,1080],[1100,900]]){const q=await b.newPage({viewport:{width:w,height:h}});await q.goto(url+'#run');await q.waitForTimeout(2300);
    const g=()=>q.evaluate(()=>{const d=document.getElementById('dial').getBoundingClientRect(),v=document.querySelector('#dial svg').getBoundingClientRect(),t=document.getElementById('time').getBoundingClientRect(),l=document.getElementById('dialLbl').getBoundingClientRect();
      return{dx:Math.abs(v.left-d.left)+Math.abs(v.width-d.width)+Math.abs(v.top-d.top),tx:Math.abs(t.left+t.width/2-(d.left+d.width/2)),lx:Math.abs(l.left+l.width/2-(d.left+d.width/2)),chip:getComputedStyle(document.querySelector('#exps .ex')).display}});
    const s0=await g();await q.click('#go');await q.waitForTimeout(400);const s1=await g();
    ok(s0.dx<1&&s1.dx<1&&s1.tx<2&&s1.lx<3&&s1.chip!=='grid',`${w}x${h} 計測中も輪・数字・REMAINING が中央に揃う `+JSON.stringify(s1));
    await q.goto(url);await q.waitForTimeout(400);ok(await q.evaluate(()=>getComputedStyle(document.querySelector('#nows .now.run')).gridTemplateColumns.split(' ').length===3),`${w}px 計測中の実験もメニューの行が崩れない`);await q.close()}
  });
  job(async()=>{
  // (2) 見本ルートなしで始まる
  {const q=await rawPage({viewport:{width:1100,height:900}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    await q.goto(url+'#route');await q.waitForTimeout(800);
    ok((await q.$$eval('#cv [data-card]',x=>x.length))===0&&(await q.textContent('#cv')).includes('ルートはまだありません'),'初回：見本ルートは入っていない');
    await q.click('#modeTxt');ok((await q.inputValue('#routeText'))===''&&!(await q.$('#routeSample')),'初回：TEXT も空で SAMPLE ボタンなし');
    await q.click('#modeCard');await q.click('#cv [data-add="first"]');
    ok((await q.$eval('#cv .rt input.nm',e=>e.value))==='Exp 1'&&(await q.$$eval('#cv .col',x=>x.length))===1,'初回：+ ROUTE で実験名のルートと Reaction が用意される');
    await q.click('#cv .addc');ok((await q.$$eval('#stepList option',x=>x.length))>=20,'初回：工程名の候補（選択式）は残る');
    await q.keyboard.type('Stir at rt');await q.keyboard.press('Enter');await q.keyboard.press('Enter');await q.click('#routeApply');
    await q.goto(url+'#run');await q.waitForTimeout(300);{const r=[await q.textContent('#stepName'),await q.textContent('#time')];ok(r[0]==='Stir at rt'&&/^(60:00|1:00:00)$/.test(r[1]),'初回：組んだ工程が RUN に出る '+r.join(' '))}
    ok(!errs.length,'初回：スクリプトエラーなし '+errs.join(' '));await q.close()}
  });
  job(async()=>{
  // v1 からの移行
  for(const [label,st,check] of [
    ['手つかずの見本ルートは空にする',{route:SAMPLE,cur:0,doneIx:[],memo:'old note'},async q=>(await q.$$eval('#steps button',x=>x.length))===0&&(await q.textContent('#crumb')).includes('まだ工程がありません')],
    ['自分のルートと進行状況は引き継ぐ',{route:'R\n  A | 5\n  B | 3\n  C | 1',cur:1,doneIx:[0],memo:'old note'},async q=>(await q.textContent('#stepName'))==='B'&&(await q.$$eval('#steps button.done',x=>x.length))===1]]){
    const q=await rawPage({viewport:{width:1100,height:900}});await seedPg(q,st);
    await q.goto(url+'#run');await q.waitForTimeout(400);
    ok(await check(q),'移行：'+label);
    await q.goto(url+'#memo');await q.waitForTimeout(300);ok((await q.inputValue('#memo'))==='old note','移行：メモを引き継ぐ（'+label+'）');await q.close()}
  });
  job(async()=>{
  // (1) 並行して複数の実験
  {const q=await rawPage({viewport:{width:1280,height:900}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    await seedPg(q,SEEDED);await q.clock.install({time:new Date('2026-12-21T09:00:00')});
    await q.goto(url+'#run');await q.waitForTimeout(2400);
    ok((await q.$$eval('#exps .ex',x=>x.length))===1,'並行：実験の切り替えバー');
    await q.click('#steps button[data-i="0"]');await q.click('#go'); // Exp 1: 10 min
    await q.click('#exAdd');ok(await q.isVisible('#exSheet')&&(await q.inputValue('#exName'))==='Exp 2','並行：+ NEW で名前のシート');
    await q.fill('#exName','B batch');await q.keyboard.press('Enter');await q.waitForTimeout(300);
ok((await q.evaluate(()=>location.hash))==='#route'&&(await q.textContent('#cv')).includes('B batch のルートはまだありません'),'並行：新しい実験は空のルートで ROUTE へ');
    await q.click('#modeTxt');await q.fill('#routeText','Route B\n  Stir | 5\n  Filter | 3');await q.click('#routeApply');
    await q.goto(url+'#run');await q.waitForTimeout(300);await q.click('#go'); // B: 5 min
    await q.clock.fastForward('01:00');await q.waitForTimeout(400);
    const chips=await q.$$eval('#exps .ex',x=>x.map(e=>[e.querySelector('b').textContent,e.className,e.querySelector('.ext').textContent]));
    ok(chips.length===2&&chips.every(c=>c[1].includes('run')),'並行：2つの実験のタイマーが同時に動く '+JSON.stringify(chips));
    await q.click('#exps .ex:has-text("Exp 1")');await q.waitForTimeout(200);
    ok((await q.textContent('#stepName')).startsWith('Dry flask')&&/^0?8:5\d$/.test(await q.textContent('#time')),'並行：切り替えると Exp 1 の残り時間 '+await q.textContent('#time'));
    await q.goto(url+'#memo');await q.waitForTimeout(300);await q.fill('#memo','note for Exp 1');await q.dispatchEvent('#memo','input');
    await q.clock.fastForward('04:30');await q.waitForTimeout(600); // B（表示していない）が時間切れ
    ok((await q.textContent('#toast')).includes('B batch · TIME UP → Filter'),'並行：表示していない実験の時間切れを知らせる');
    ok((await q.$eval('#exps .ex:has-text("B batch")',e=>e.className)).includes('up'),'並行：時間切れの実験の印');
    await q.click('#exps .ex:has-text("B batch")');await q.waitForTimeout(200);
    ok((await q.inputValue('#memo'))==='','並行：メモは実験ごと');
    await q.goto(url+'#run');await q.waitForTimeout(300);await q.click('#done');
    ok((await q.textContent('#stepName'))==='Filter','並行：B を次の工程へ');
    await q.goto(url+'#memo');await q.waitForTimeout(300);ok((await q.inputValue('#memo')).includes('Stir (5 min) - done'),'並行：完了の記録は B のメモへ');
    await q.click('#exps .ex:has-text("Exp 1")');ok((await q.inputValue('#memo'))==='note for Exp 1','並行：Exp 1 のメモはそのまま');
    await q.goto(url);await q.waitForTimeout(500);
    {const k=await q.$$eval('#nows .now',x=>x.length);ok(k===2,'並行：メニューに実験ごとの状況 '+k+' '+(await q.evaluate(()=>location.hash+'/'+document.querySelector('.screen:not([hidden])')?.dataset.screen)))}
    await q.reload();await q.waitForTimeout(2600);
    ok((await q.$$eval('#nows .now',x=>x.length))===2&&(await q.textContent('#nows')).includes('RUNNING'),'並行：再読込後も2つの実験と計測が残る');
    // 複製・削除
    await q.goto(url+'#run');await q.waitForTimeout(300);await q.click('#exps .ex-more');await q.click('[data-xs="dup"]');await q.keyboard.press('Enter');
    ok((await q.$$eval('#exps .ex',x=>x.length))===3&&(await q.$$eval('#steps button',x=>x.length))===16&&(await q.$$eval('#steps button.done',x=>x.length))===0,'並行：DUPLICATE でルートだけ複製');
    await q.click('#exps .ex-more');await q.click('[data-xs="del"]');ok((await q.$$eval('#exps .ex',x=>x.length))===3,'並行：削除は二度押し');
    await q.click('[data-xs="del"]');ok((await q.$$eval('#exps .ex',x=>x.length))===2,'並行：削除');
    await q.setViewportSize({width:360,height:800});await q.waitForTimeout(200);ok((await q.evaluate(()=>document.documentElement.scrollWidth))<=360,'並行：360px 横にはみ出さない');
    ok(!errs.length,'並行：スクリプトエラーなし '+errs.join(' '));await q.close()}
  });
  job(async()=>{
  // BOARD：実験を並べて一覧
  {const q=await rawPage({viewport:{width:1440,height:900}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    const RB='Route B\n  Stir | 5\n  Filter | 3\n  Dry | 10';
    await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:SAMPLE,draft:SAMPLE,cur:0,doneIx:[],remain:null,endAt:null,memo:'note 1'},
      {id:'e2',name:'B batch',route:RB,draft:RB,cur:0,doneIx:[],remain:null,endAt:null,memo:''},{id:'e3',name:'Empty',route:'',draft:'',cur:0,doneIx:[],remain:null,endAt:null,memo:''}]});
    await q.clock.install({time:new Date('2026-12-21T09:00:00')});
    await q.goto(url);await q.waitForTimeout(2600);
    await q.click('.branch[data-to="board"]');await q.waitForTimeout(700);
    ok((await q.evaluate(()=>location.hash))==='#board'&&(await q.$$eval('#board .bx',x=>x.length))===3,'BOARD：メニューから開き、実験が3枚並ぶ');
    ok(await q.$$eval('#board .bx',x=>{const t=x.map(e=>e.offsetTop);return t[0]===t[1]&&t[1]===t[2]}),'BOARD：広い画面では横に並ぶ');
    const card=n=>`#board .bx:has(.bx-go:text-is("${n}"))`;
    ok((await q.textContent(card('B batch')+' .bx-step b'))==='Stir'&&(await q.textContent(card('B batch')+' .mt'))==='05:00'&&(await q.textContent(card('Empty'))).includes('ルートはまだありません'),'BOARD：各実験の工程と残り時間');
    await q.click(card('B batch')+' [data-bx="go"]');await q.clock.fastForward('01:00');await q.waitForTimeout(400);
    // 時間はどこでもニキシー管。管の中の「：」に、状態のランプの見た目が移っていないこと
    ok(await q.evaluate(()=>{const m=[...document.querySelectorAll('.bx .mt')].filter(e=>/\d:\d/.test(e.textContent)),x=[...document.querySelectorAll('.bx-meta')].filter(e=>e.textContent.includes('終了予定'));
      const inside=e=>{const a=e.getBoundingClientRect(),b=e.parentElement.getBoundingClientRect();return a.left>=b.left&&a.right<=b.right};
      return m.length>0&&x.length>0&&m.every(e=>e.classList.contains('tubes')&&inside(e))&&x.every(e=>/^\d\d:\d\d$/.test(e.querySelector('.tubes')?.textContent))&&[...document.querySelectorAll('.bx .tubes .dot')].every(e=>getComputedStyle(e).borderRadius!=='50%'&&getComputedStyle(e).backgroundImage!=='none'&&getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)')}),'BOARD：残り時間と終了予定がニキシー管で出て、輪に収まる');
    {const t=[await q.textContent(card('B batch')+' .mt'),await q.textContent(card('B batch')+' .badge')];ok(/^0(4:0\d|3:59)$/.test(t[0])&&t[1]==='RUNNING','BOARD：その場で START し時間が進む '+t.join(' '))}
    ok((await q.evaluate(()=>(d=>d.active)(JSON.parse(localStorage.getItem('amadeus-synthesis-v1')))))==='e1','BOARD：操作しても表示中の実験は変わらない');
    await q.click(card('Exp 1')+' [data-bx="go"]');await q.clock.fastForward('04:30');await q.waitForTimeout(500);
    ok((await q.textContent(card('B batch')+' .badge'))==='TIME UP'&&(await q.textContent('#toast')).includes('B batch'),'BOARD：時間切れを表示し通知');
    await q.click(card('B batch')+' [data-bx="done"]');await q.waitForTimeout(300);
    ok((await q.textContent(card('B batch')+' .bx-step b'))==='Filter'&&(await q.$$eval(card('B batch')+' .segs i.d',x=>x.length))===1,'BOARD：COMPLETE で次の工程へ');
    ok(await q.evaluate(()=>{const d=JSON.parse(localStorage.getItem('amadeus-synthesis-v1'));return d.exps[1].memo.includes('Stir (5 min) - done')&&d.exps[0].memo==='note 1'}),'BOARD：完了の記録はその実験のメモへ');
    ok((await q.textContent(card('Exp 1')+' .badge'))==='RUNNING','BOARD：他の実験のタイマーはそのまま');
    ok(!(await q.innerText('#board')).includes('OPEN'),'BOARD：OPEN ボタンはない');
    {const c=await q.locator(card('B batch')+' .bx-ctl').boundingBox(),g=await q.locator(card('B batch')+' [data-bx="go"]').boundingBox();await q.mouse.click(g.x+g.width+3,c.y+c.height/2);await q.waitForTimeout(150);ok((await q.evaluate(()=>location.hash))==='#board','BOARD：ボタンの隙間を押しても移動しない')}
    if(process.env.SHOT)await q.screenshot({path:process.env.SHOT+'/as-board.png'});
    {const m=await q.locator(card('B batch')+' .mini').boundingBox();await q.mouse.click(m.x+m.width/2,m.y+m.height/2)}await q.waitForTimeout(400);
    ok((await q.evaluate(()=>location.hash))==='#run'&&(await q.textContent('#stepName'))==='Filter','BOARD：カードを押すとその実験の RUN へ');
    await q.goto(url+'#board');await q.waitForTimeout(400);await q.focus(card('B batch')+' .bx-go');await q.keyboard.press('Enter');await q.waitForTimeout(300);ok((await q.evaluate(()=>location.hash))==='#run','BOARD：キーボードでも開ける');
    await q.click('#exps .ex-board');await q.waitForTimeout(400);ok((await q.evaluate(()=>location.hash))==='#board','BOARD：実験バーの ▦ から開く');
    await q.click('#bdAdd');await q.keyboard.press('Enter');await q.waitForTimeout(300);await q.goto(url+'#board');await q.waitForTimeout(400);
    ok((await q.$$eval('#board .bx',x=>x.length))===4,'BOARD：+ NEW EXPERIMENT で追加');
    for(const w of [390,360]){await q.setViewportSize({width:w,height:800});await q.waitForTimeout(200);
      ok((await q.evaluate(()=>document.documentElement.scrollWidth))<=w&&await q.$$eval('#board .bx',x=>{const r=x.map(e=>e.getBoundingClientRect());return r[1].top>=r[0].bottom-1}),`BOARD：${w}px 縦に並び横にはみ出さない`)}
    ok(!errs.length,'BOARD：スクリプトエラーなし '+errs.join(' '));await q.close()}
  });
  // 上のタブ・RUN から工程追加・ROUTE の記号
  for(const w of [1280,390])job(async()=>{const q=await rawPage({viewport:{width:w,height:860}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    const RB='Route B\n  Stage 1\n    Reaction\n      Cool to 0 ℃ | 10\n      Stir | 5\n    Workup\n      Filter | 3';
    await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:RB,draft:RB,cur:1,doneIx:[0],remain:null,endAt:null,memo:''}]});
    await q.goto(url+'#run');await q.waitForTimeout(2500);
    for(const t of ['board','route','memo','flow','hplc','run']){await q.click(`#tabs [data-tab="${t}"]`);await q.waitForTimeout(150);
      ok((await q.evaluate(()=>location.hash))==='#'+t&&(await q.getAttribute(`#tabs [data-tab="${t}"]`,'aria-current'))==='page',`タブ ${w}px：${t.toUpperCase()} へ直接移る`)}
    ok(await q.isVisible('#tabs')&&(await q.evaluate(()=>document.documentElement.scrollWidth))<=w,`タブ ${w}px：常に見えて横にはみ出さない`);
    if(w>1000){await q.keyboard.press('Alt+3');await q.waitForTimeout(150);ok((await q.evaluate(()=>location.hash))==='#route','タブ：Alt+3 で ROUTE');await q.keyboard.press('Alt+2');await q.waitForTimeout(150)}
    await q.click('#runAdd');ok(await q.isVisible('#addSheet')&&(await q.textContent('#adInfo')).includes('Stir'),`工程追加 ${w}px：RUN の + STEP でシート`);
    await q.keyboard.type('Stir at rt');ok((await q.inputValue('#adD'))==='1h','工程追加：候補を選ぶと時間も入る');
    await q.fill('#adT','Check by TLC');await q.click('#adChips [data-q="600"]');await q.click('[data-ad="ok"]');await q.waitForTimeout(200);
    const rt=()=>q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).exps[0]);
    {const e=await rt();ok(e.route.includes('      Stir | 5\n      Check by TLC | 10\n    Workup')&&e.draft===e.route,'工程追加：今の工程の次（同じ Phase）に入る')
     ok(e.cur===1&&e.doneIx.join()==='0'&&(await q.textContent('#stepName'))==='Stir'&&(await q.textContent('#nextName'))==='Check by TLC','工程追加：進行中の工程と完了はそのまま、NEXT に出る')}
    await q.click('#runAdd');await q.click('#adWhere [data-w="end"]');await q.fill('#adT','Dry');await q.fill('#adD','1h');await q.press('#adD','Enter');await q.waitForTimeout(200);
    {const e=await rt();ok(e.route.endsWith('      Filter | 3\n      Dry | 1h')&&(await q.$$eval('#steps button',x=>x.length))===5,'工程追加：ルートの最後にも入れられる（Enter で追加）')}
    await q.click('#runAdd');await q.keyboard.type('Heat to 80;c');ok((await q.inputValue('#adT'))==='Heat to 80 ℃','工程追加：;c で ℃');await q.keyboard.press('Escape');ok(await q.isHidden('#addSheet'),'工程追加：Esc で閉じる');
    // ROUTE の記号
    await q.click('#tabs [data-tab="route"]');await q.waitForTimeout(300);await q.click('#modeTxt');await q.click('#routeText');await q.keyboard.press('Control+End');
    await q.keyboard.type('\n      Warm 0;c -> rt;u | 30');
    ok((await q.inputValue('#routeText')).endsWith('      Warm 0 ℃ → rt↑ | 30'),'ROUTE TEXT：;c ->  ;u を置き換え');
    await q.click('#modeVis');{const ti=(await q.$$('#ve input.ti')).pop();await ti.click();await ti.press('End');await q.keyboard.type(';d;x');ok((await ti.inputValue()).endsWith('rt↑↓×'),'ROUTE LIST：工程名でも置き換え')}
    await q.click('#modeCard');await q.waitForTimeout(300);await q.click('#cv [data-card]');await q.click('#shT');await q.keyboard.press('End');await q.keyboard.type(' at -78;c');
    ok((await q.inputValue('#shT'))==='Cool to 0 ℃ at -78 ℃','ROUTE CARDS：編集シートでも置き換え');await q.keyboard.press('Escape');
    {const nm=await q.$('#cv .sg-h input.nm');await nm.click();await nm.press('End');await q.keyboard.type(' 0;c');ok((await nm.inputValue()).endsWith('0 ℃'),'ROUTE CARDS：段階名でも置き換え')}
    ok(!errs.length,`タブ・工程追加 ${w}px：スクリプトエラーなし `+errs.join(' '));await q.close()});
  job(async()=>{
  // 空のルートでも RUN から追加
  {const q=await rawPage({viewport:{width:1100,height:860}});await q.goto(url+'#run');await q.waitForTimeout(2500);
    await q.click('#runAdd');ok(await q.isHidden('#adWhere'),'工程追加：空のルートでは場所の選択なし');await q.fill('#adT','Dry flask under N2');await q.click('[data-ad="ok"]');await q.waitForTimeout(200);
    ok((await q.textContent('#stepName'))==='Dry flask under N2'&&(await q.textContent('#time'))==='10:00','工程追加：空のルートなら実験名のルートを作り最初の工程に');await q.close()}
  });
  // ルートの注意・メモ
  for(const w of [1366,390])job(async()=>{const q=await rawPage({viewport:{width:w,height:860}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    const RN='Route A\n  Stage 1\n    ! Ar 下で行う\n    Reaction\n      ! 内温 5 ℃ 以下\n      Cool to 0 ℃ | 10\n      Add LiAlH4 portionwise | 10\n        ! 発熱注意\n      Stir | 30\n    Workup\n      Quench | 15\n        ! H2 発生\n      Filter | 10';
    await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:RN,draft:RN,cur:1,doneIx:[0],remain:null,endAt:null,memo:''}]});
    await q.goto(url+'#run');await q.waitForTimeout(2500);
    const rt=()=>q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).exps[0]);
    ok((await q.$$eval('#steps button',x=>x.length))===5,`注意 ${w}px：! の行は工程に数えない`);
    {const t=await q.innerText('#noteCard');ok(await q.isVisible('#noteCard')&&t.includes('発熱注意')&&t.includes('内温 5 ℃ 以下')&&t.includes('Ar 下で行う')&&await q.isVisible('#nFlag'),`注意 ${w}px：RUN に今の工程と上の段階の注意`)}
    ok((await q.$$eval('#steps .sw',x=>x.length))===2,'注意：工程一覧に ⚠');
    await q.click('#done');await q.waitForTimeout(200);{const t=await q.innerText('#noteCard');ok(!t.includes('発熱注意')&&t.includes('内温'),'注意：工程が変わると注意も切り替わる')}
    ok((await q.textContent('#nextNote')).includes('H2 発生'),'注意：次の工程の注意を NEXT に先出し');
    await q.click('#done');await q.waitForTimeout(200);ok((await q.isHidden('#nextNote')),'注意：次の工程に注意がなければ NEXT には出ない');
    await q.click('#tabs [data-tab="board"]');await q.waitForTimeout(400);await q.click('#tabs [data-tab="run"]');await q.click('#steps button[data-i="1"]');
    await q.click('#tabs [data-tab="board"]');await q.waitForTimeout(400);ok((await q.textContent('#board .bnote')).includes('発熱注意'),'注意：BOARD のカードにも出る');
    // CARDS で書く
    await q.click('#tabs [data-tab="route"]');await q.waitForTimeout(300);await q.click('#modeCard');await q.waitForTimeout(300);
    ok((await q.$$eval('#cv textarea.gn',x=>x.map(e=>e.value))).join('|')==='Ar 下で行う|内温 5 ℃ 以下'&&(await q.$$eval('#cv .nt',x=>x.length))===2,'注意 CARDS：段階・Phase の注意と工程カードの ⚠');
    await q.click('#cv [data-card]:has-text("Stir")');await q.click('#shN');await q.keyboard.type('TLC 0;c');ok((await q.inputValue('#shN'))==='TLC 0 ℃','注意 CARDS：編集シートで書ける（記号も置き換え）');await q.keyboard.press('Escape');
    {const col=q.locator('#cv .col:has(input.nm[value="Workup"])');await col.locator('.more').click();await col.locator('[data-op="note"]').click();await q.keyboard.type('pH を確認');await q.locator('#cv .rt input.nm').click()}
    {const e=await rt();ok(e.draft.includes('      Stir | 30\n        ! TLC 0 ℃\n')&&e.draft.includes('    Workup\n      ! pH を確認\n'),'注意 CARDS：! の行として保存（Phase は ⋯ → !）')}
    // 空にすると消える
    {const t=q.locator('#cv textarea.gn').first();await t.fill('');await q.locator('#cv .rt input.nm').click();ok(!(await rt()).draft.includes('Ar 下で行う'),'注意：空にすると消える')}
    // LIST
    await q.click('#modeVis');await q.waitForTimeout(300);ok((await q.$$eval('#ve textarea.vn',x=>x.length))===5,'注意 LIST：注意の欄が並ぶ');
    {const st=q.locator('#ve .st:has(input.ti[value="Filter"])');await st.locator('[data-op="note"]').click();await q.keyboard.type('Celite を湿らせる');await q.click('#routeApply');await q.waitForTimeout(200);
     ok((await rt()).route.endsWith('      Filter | 10\n        ! Celite を湿らせる'),'注意 LIST：! ボタンで書いて APPLY')}
    // TEXT
    await q.click('#modeTxt');await q.waitForTimeout(200);ok((await q.$$eval('#tree .tn',x=>x.length))===6,'注意 TEXT：プレビューに ⚠');
    // RUN から追加
    await q.click('#tabs [data-tab="run"]');await q.click('#runAdd');await q.fill('#adT','Dry');await q.fill('#adN','真空ポンプのトラップを冷やす');await q.click('[data-ad="ok"]');await q.waitForTimeout(200);
    ok((await rt()).route.includes('      Dry\n        ! 真空ポンプのトラップを冷やす'),'注意：RUN の + STEP でも書ける');
    ok(!errs.length,`注意 ${w}px：スクリプトエラーなし `+errs.join(' '));
    ok((await q.evaluate(()=>document.documentElement.scrollWidth))<=w,`注意 ${w}px：横にはみ出さない`);await q.close()});
  solo(async()=>{
  // AMS 共通の動き
  {const q=await b.newPage({viewport:{width:1100,height:900}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    await q.goto(url);
    ok(await until(q,()=>{const e=document.querySelector('[data-screen=menu]');return e.classList.contains('enter')&&e.querySelectorAll('.rv').length===7},null,{timeout:5000}).then(()=>true,()=>false),'動き：起動演出のあとメニューが順にせり上がる');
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
  });
  solo(async()=>{
  {const c=await b.newContext({reducedMotion:'reduce',viewport:{width:1100,height:900}});const q=await c.newPage();
    await q.goto(url+'#route');await q.waitForTimeout(1000);
    ok(await q.$eval('#cv',e=>!e.classList.contains('enter')&&!e.querySelector('.rv')),'動き：動きを減らす設定では再生しない');
    const anim=await q.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>getComputedStyle(e).animationName!=='none').length);
    ok(anim===0,'動き：動きを減らす設定ではアニメーション0件');await c.close()}
  });
  job(async()=>{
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
    const draft=await q.evaluate(()=>(d=>d.exps.find(e=>e.id===d.active).draft)(JSON.parse(localStorage.getItem('amadeus-synthesis-v1'))));
    ok(/Check by TLC[^\n]*\n\s+Quench with sat\. NH4Cl \| 2\n\s+Workup/.test(draft),'ROUTE ↑で隣の工程群（Reaction）の末尾へ移る');
    // UNDO で戻る
    await q.click('#undo');
    const d2=await q.evaluate(()=>(d=>d.exps.find(e=>e.id===d.active).draft)(JSON.parse(localStorage.getItem('amadeus-synthesis-v1'))));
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
  });
  job(async()=>{
  // ROUTE：CARDS
  {const q=await b.newPage({viewport:{width:1280,height:900}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    await q.goto(url+'#run');await q.waitForTimeout(2200);await q.click('#steps button[data-i="3"]');
    await q.goto(url+'#route');await q.waitForTimeout(600);
    const msg=()=>q.textContent('#routeMsg'),draft=()=>q.evaluate(()=>(d=>d.exps.find(e=>e.id===d.active).draft)(JSON.parse(localStorage.getItem('amadeus-synthesis-v1'))));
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
  });
  // 低い画面・注意つき・長い手順でも、右の列に全部収まる
  job(async()=>{const RL='Route\n  Stage 1\n    ! Ar 下で行う\n    Reaction\n      ! 内温 5 ℃ 以下\n'+Array.from({length:30},(_,i)=>`      Step no ${i+1} | 10\n        ! 注意 ${i+1}`).join('\n');
    for(const [w,h] of [[1366,768],[1920,1080],[1180,820],[820,1180]]){const q=await rawPage({viewport:{width:w,height:h}});
      await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:RL,draft:RL,cur:20,doneIx:[],remain:null,endAt:null,memo:''}]});await q.goto(url+'#run');await q.waitForTimeout(2300);
      const m=()=>q.evaluate(()=>{const u=document.getElementById('steps').getBoundingClientRect(),c=document.querySelector('#steps .cur').getBoundingClientRect();
        return{all:['#dial','#done','.c-clock','.c-next','.c-prog','#noteCard','#runAdd'].map(x=>document.querySelector(x).getBoundingClientRect()).every(r=>r.top>=0&&r.bottom<=innerHeight),list:Math.round(u.height),cur:c.top>=u.top&&c.bottom<=u.bottom,ov:document.getElementById('side').scrollHeight-document.getElementById('side').clientHeight}});
      const a=await m();ok(a.all&&a.list>=149&&a.ov<2&&a.cur,`${w}x${h} タイマー群・+ STEP・COMPLETE が同時に見え、今の工程が一覧に出ている `+JSON.stringify(a));await q.close()}});
  // RUN で工程の入れ替え
  job(async()=>{for(const w of [1366,390]){const q=await rawPage({viewport:{width:w,height:860}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    const RO='Route A\n  Stage 1\n    Setup\n      A | 10\n    Reaction\n      ! 低温\n      B | 20\n        ! 発熱注意\n      C | 30\n    Workup\n      D | 5';
    await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:RO,draft:RO,cur:1,doneIx:[0],remain:null,endAt:null,memo:''}]});await q.goto(url+'#run');await q.waitForTimeout(2300);
    const ex=()=>q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).exps[0]),names=()=>q.$$eval('#steps button',x=>x.map(e=>e.children[1].firstChild.textContent).join(''));
    const drag=async(i,t,f)=>{await q.locator('#steps .sh').nth(i).scrollIntoViewIfNeeded();if(w<500)await q.evaluate(()=>scrollTo(0,document.body.scrollHeight));
      const a=await q.locator('#steps .sh').nth(i).boundingBox(),b=await q.locator('#steps .sr').nth(t).boundingBox();
      await q.mouse.move(a.x+a.width/2,a.y+a.height/2);await q.mouse.down();await q.mouse.move(a.x+20,a.y+a.height/2+8,{steps:2});await q.mouse.move(a.x+20,b.y+b.height*f,{steps:6})};
    await q.click('#go');const end=(await ex()).endAt;
    await drag(2,1,.2);ok(await q.$eval('#steps',e=>!!e.querySelector('.dropB')),`入れ替え ${w}px：落とす場所に線が出る`);ok(await q.$eval('.sghost',(g,y)=>g.textContent.includes('C')&&Math.abs(g.getBoundingClientRect().top-y)<90,(await q.locator('#steps .sr').nth(1).boundingBox()).y),`入れ替え ${w}px：つかんだカードがついてくる`);ok(await q.evaluate(()=>{const g=document.querySelector('.sghost').getBoundingClientRect(),l=document.querySelector('#steps .dropB').getBoundingClientRect();return l.width-Math.max(0,Math.min(g.right,l.right)-Math.max(g.left,l.left))>90})&&(await q.$$eval('#steps .sr',x=>new Set(x.map(e=>getComputedStyle(e).padding)).size))===1,`入れ替え ${w}px：落とす線が隠れず、カードの余白が揃う`);if(process.env.SHOT)await q.screenshot({path:process.env.SHOT+`/as-sort-${w}.png`});await q.mouse.up();ok(!(await q.$('.sghost')),`入れ替え ${w}px：離すと浮いたカードは消える`);
    {const e=await ex();ok((await names())==='ACBD'&&e.route.includes('      C | 30\n      B | 20\n        ! 発熱注意\n')&&e.draft===e.route,`入れ替え ${w}px：ドラッグで順番が変わり、注意もついてくる `+(await names()));
     ok(e.cur===2&&e.doneIx.join()==='0'&&e.endAt===end&&(await q.textContent('#stepName'))==='B'&&(await q.textContent('#go'))==='PAUSE',`入れ替え ${w}px：計測中の工程とタイマーはそのまま`)}
    await drag(0,3,.8);await q.mouse.up();
    {const e=await ex();ok((await names())==='CBDA'&&e.route.includes('    Setup:\n')&&e.route.endsWith('      D | 5\n      A | 10')&&e.doneIx.join()==='3'&&e.cur===1,`入れ替え ${w}px：別の Phase へ移せて、空の Phase は残り、完了の印もついていく`)}
    await drag(3,0,.2);await q.keyboard.press('Escape');await q.mouse.up();ok((await names())==='CBDA',`入れ替え ${w}px：Esc で取り消し`);
    await q.locator('#steps .sh').nth(1).focus();await q.keyboard.press('ArrowUp');ok((await names())==='BCDA'&&(await q.evaluate(()=>document.activeElement.dataset.h))==='0',`入れ替え ${w}px：↑ キーで移動しフォーカスも残る`);
    await q.keyboard.press('ArrowDown');await q.keyboard.press('ArrowDown');ok((await names())==='CBDA'&&(await ex()).route.includes('    Workup\n      B | 20\n'),`入れ替え ${w}px：境目では隣の Phase へ入る`);
    ok((await ex()).cur===1&&(await q.textContent('#stepName'))==='B',`入れ替え ${w}px：つかんでも工程は切り替わらない`);
    ok(!errs.length&&(await q.evaluate(()=>document.documentElement.scrollWidth))<=w,`入れ替え ${w}px：エラーなし・はみ出しなし `+errs.join(' '));await q.close()}});
  // 工程を消しても進み具合が残る・まとめて完了
  job(async()=>{for(const w of [1366,390]){const q=await rawPage({viewport:{width:w,height:860}});const errs=[];q.on('pageerror',e=>errs.push(e.message));
    const RT='Route A\n  Stage 1\n    Setup\n      Dry flask | 10\n      Cool to 0 ℃ | 10\n    Reaction\n      Add reagent | 5\n      Stir at rt | 60\n      Check by TLC\n    Workup\n      Quench | 5\n      Wash with brine | 5';
    const ex=()=>q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).exps[0]);
    const set=async(cur,doneIx)=>{await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:RT,draft:RT,cur,doneIx,remain:null,endAt:null,memo:''}]});await q.goto(url+'#route');await q.waitForTimeout(2200)};
    const apply=async t=>{await q.click('#modeTxt');await q.fill('#routeText',t);await q.click('#routeApply');const e=await ex(),n=t.split('\n').filter(l=>/^ {6}/.test(l)).map(l=>l.trim().split(' | ')[0]);return{cur:n[e.cur],done:e.doneIx.map(i=>n[i]).join(',')}};
    const eq=(r,cur,done,m)=>ok(r.cur===cur&&r.done===done,`進み具合 ${w}px：${m} `+JSON.stringify(r));
    await set(3,[0,1,2]);eq(await apply(RT.replace('      Dry flask | 10\n','')),'Stir at rt','Cool to 0 ℃,Add reagent','前の工程を消しても後ろの完了と今の工程が残る');
    await set(1,[0,2,3]);eq(await apply(RT.replace('      Cool to 0 ℃ | 10\n','')),'Check by TLC','Dry flask,Add reagent,Stir at rt','今の工程を消したら次の未完了へ（Step 1 に戻らない）');
    await set(3,[0,1,2]);eq(await apply(RT.replace('Setup','Preparation').replace('Dry flask','Dry the flask').replace('    Reaction','    Main reaction')),'Stir at rt','Dry the flask,Cool to 0 ℃,Add reagent','Phase 名や工程名を直しても完了が残る');
    await set(1,[0]);eq(await apply(RT.replace('Dry flask','Weigh SM')),'Cool to 0 ℃','','別の工程に置き換えたら未完了');
    // CARDS で削除
    await set(3,[0,1,2]);await q.click('#modeCard');await q.click('#cv [data-card]:has-text("Dry flask")');await q.click('[data-sh="del"]');await q.click('#routeApply');{const e=await ex();ok(e.cur===2&&e.doneIx.join()==='0,1',`進み具合 ${w}px：CARDS で消しても同じ`)}
    // RUN
    await set(0,[1,2]);await q.click('#tabs [data-tab="run"]');await q.waitForTimeout(200);
    ok((await q.textContent('#nextName'))==='Stir at rt',`完了 ${w}px：NEXT は次の未完了`);
    await q.click('#done');ok((await q.textContent('#stepName'))==='Stir at rt',`完了 ${w}px：COMPLETE は完了済みを飛ばす`);
    await q.click('#go');const end=(await ex()).endAt;await q.click('#steps .ck[data-c="0"]');await q.click('#steps .ck[data-c="5"]');
    {const e=await ex();ok(e.doneIx.slice().sort().join()==='1,2,5'&&e.cur===3&&e.endAt===end&&(await q.getAttribute('#steps .ck[data-c="2"]','aria-checked'))==='true',`完了 ${w}px：印で1つだけ切り替えても、後ろの完了とタイマーはそのまま`)}
    await q.click('#done');await q.click('#done');await q.click('#done');ok((await q.textContent('#stepName'))==='Dry flask'&&(await q.textContent('#toast')).includes('未完了'),`完了 ${w}px：最後まで行くと残った未完了に戻る`);
    await q.click('#done');ok((await ex()).doneIx.length===7&&(await q.textContent('#toast')).includes('ROUTE COMPLETE'),`完了 ${w}px：全部終わると ROUTE COMPLETE`);
    await set(0,[]);await q.click('#tabs [data-tab="run"]');await q.click('#steps button[data-i="4"]');await q.click('#runTo');
    {const e=await ex();ok(e.doneIx.length===5&&e.cur===5&&e.memo.split('\n').length===1&&/Dry flask \(10 min\); .*Check by TLC - done$/.test(e.memo),`完了 ${w}px：ここまで完了でまとめて完了、記録は1行 `+e.memo)}
    ok(await q.evaluate(()=>{const r=document.getElementById('runTo').getBoundingClientRect(),z=document.getElementById('runAdd').getBoundingClientRect();return r.height>=43.5&&r.height<=44.5&&r.right<=z.left})&&!errs.length&&(await q.evaluate(()=>document.documentElement.scrollWidth))<=w,`完了 ${w}px：エラーなし・はみ出しなし `+errs.join(' '));
    if(process.env.SHOT)await q.screenshot({path:process.env.SHOT+`/as-done-${w}.png`});await q.close()}});
  // 実験全体のメモ
  job(async()=>{for(const w of [1366,390]){const q=await b.newPage({viewport:{width:w,height:860}});const errs=[];q.on('pageerror',e=>errs.push(e.message));await q.goto(url+'#run');await q.waitForTimeout(2300);
    await q.click('#expNote');await q.keyboard.type('SM 1.2 g, 25;c -> rt;u;d;x ;t');const v=await q.inputValue('#expNote');
    ok(/^SM 1\.2 g, 25 ℃ → rt↑↓× \[\d\d:\d\d\] $/.test(v),`実験メモ ${w}px：RUN で書けて記号も置き換わる `+v);
    for(const t of ['route','memo']){await q.click(`#tabs [data-tab="${t}"]`);await q.waitForTimeout(150);ok(await q.isVisible('#expNote')&&(await q.inputValue('#expNote'))===v,`実験メモ ${w}px：${t.toUpperCase()} でも同じメモ`)}
    ok((await q.inputValue('#memo'))==='',`実験メモ ${w}px：ELN 用の MEMO とは別`);
    await q.click('#exAdd');await q.keyboard.press('Enter');ok((await q.inputValue('#expNote'))==='',`実験メモ ${w}px：実験ごとに別`);
    await q.click('#exps .ex:has-text("Exp 1")');ok((await q.inputValue('#expNote'))===v,`実験メモ ${w}px：戻すと残っている`);
    await q.reload();await q.waitForTimeout(2300);ok((await q.inputValue('#expNote'))===v,`実験メモ ${w}px：再読込後も残る`);
    await q.click('#tabs [data-tab="board"]');await q.waitForTimeout(300);ok((await q.textContent('#board .bx-note')).startsWith('SM 1.2 g')&&await q.isHidden('#xNote'),`実験メモ ${w}px：BOARD のカードに出る`);
    ok(!errs.length&&(await q.evaluate(()=>document.documentElement.scrollWidth))<=w,`実験メモ ${w}px：エラーなし・はみ出しなし `+errs.join(' '));await q.close()}});
  // ROUTE：実験の切り替えと EXP NOTE が上に残る
  for(const [w,h] of [[1366,768],[1024,768],[390,844]])job(async()=>{const q=await rawPage({viewport:{width:w,height:h}});const errs=[];q.on('pageerror',e=>errs.push(e.message));const T=`ROUTE 固定 ${w}px：`;
    const X=(i,n)=>({id:'e'+i,name:n,route:SAMPLE,draft:SAMPLE,cur:0,doneIx:[],remain:null,endAt:null,memo:'',note:'SM 1.2 g\nlot 0423\n3\n4\n5'});
    await seedPg(q,{v:2,active:'e1',exps:[X(1,'Exp 1'),X(2,'B batch'),X(3,'C'),X(4,'D long name batch'),X(5,'E long name batch')]});await q.goto(url+'#route');await q.waitForTimeout(2500);
    const see=()=>q.evaluate(()=>{const v=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.top>=0&&r.bottom<=innerHeight&&e.contains(t)};return{y:Math.round(scrollY),ok:['#exps .ex','#expNote','#routeApply'].map(v),h:document.getElementById('exHead').offsetHeight,wide:document.documentElement.scrollWidth}});
    for(const m of ['Card','Vis','Txt']){await q.click('#mode'+m);await q.evaluate(()=>scrollTo(0,document.body.scrollHeight/2));await q.waitForTimeout(200);const r=await see();ok((r.y>60||m==='Txt')&&r.ok.every(Boolean)&&r.wide<=w&&r.h<(w<900?140:90),T+m+' 途中までスクロールしても見えて押せる '+JSON.stringify(r));if(m==='Card'&&process.env.SHOT)await q.screenshot({path:process.env.SHOT+`/as-pin-${w}.png`})}
    await q.click('#modeVis');await q.evaluate(()=>scrollTo(0,document.body.scrollHeight));await q.evaluate(()=>document.querySelector('#ve .ti').focus());await q.waitForTimeout(300);
    ok(await q.evaluate(()=>document.activeElement.getBoundingClientRect().top>=document.getElementById('exHead').getBoundingClientRect().bottom-1),T+'入力欄に移っても固定部分の下に隠れない');
    await q.click('#modeCard');await q.evaluate(()=>scrollTo(0,300));await q.click('#exps .ex:has-text("B batch")');await q.waitForTimeout(200);ok(await q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).active==='e2'&&document.getElementById('exHead').getBoundingClientRect().top>=0),T+'スクロールしたまま切り替えられる');
    ok(!errs.length,T+'エラーなし '+errs.join(' '));await q.close()});
  // MEMO・FLOW でも実験の切り替えと EXP NOTE が上に残る
  for(const [w,h] of [[1366,768],[1024,768],[390,844]])job(async()=>{const q=await rawPage({viewport:{width:w,height:h}});const errs=[];q.on('pageerror',e=>errs.push(e.message));const T=`MEMO 固定 ${w}px：`;
    const mk=(i,d)=>({id:'n'+i+'_'+d,t:'Step '+d,d:0,c:'',k:d?[mk(i,d-1)]:[]}),X=(i,n)=>({id:'e'+i,name:n,route:SAMPLE,draft:SAMPLE,cur:0,doneIx:[],remain:null,endAt:null,memo:Array.from({length:80},(_,k)=>n+' line '+k).join('\n'),note:'SM 1.2 g\nlot 0423\n3',flow:Array.from({length:12},(_,k)=>mk(k,w<761?9:1))});
    await seedPg(q,{v:2,active:'e1',exps:[X(1,'Exp 1'),X(2,'B batch'),X(3,'C')]});await q.goto(url+'#memo');await q.waitForTimeout(2500);
    const see=l=>q.evaluate(l=>{const v=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.top>=0&&r.bottom<=innerHeight&&e.contains(t)};return{y:Math.round(scrollY),ok:l.map(v),wide:document.documentElement.scrollWidth}},l);
    await q.evaluate(()=>scrollTo(0,700));await q.waitForTimeout(200);let r=await see(['#exps .ex','#expNote','[data-screen=memo] .tools button','#copyMemo,[data-screen=memo] .tools .primary']);
    const gap=await q.evaluate(()=>{const b=s=>document.querySelector(s).getBoundingClientRect();return[b('#exHead').top-b('.bar').bottom,b('[data-screen=memo] .tools').top-b('#exHead').bottom,innerHeight-b('[data-screen=memo] .tools').bottom].map(Math.round)});
    ok(r.y>600&&r.ok.every(Boolean)&&r.wide<=w&&Math.abs(gap[0])<2&&Math.abs(gap[1])<2&&gap[2]>h*.55,T+'スクロールしてもノートと記号ボタンが重ならず見える '+JSON.stringify([r,gap]));if(process.env.SHOT)await q.screenshot({path:process.env.SHOT+`/as-memo-${w}.png`});
    await q.click('#exps .ex:has-text("B batch")');ok((await q.inputValue('#memo')).startsWith('B batch line 0'),T+'スクロールしたまま切り替え');
    await q.evaluate(()=>{scrollTo(0,0);const m=document.getElementById('memo');m.focus();m.setSelectionRange(0,0)});await q.evaluate(()=>scrollTo(0,900));await q.keyboard.type('Z');await q.waitForTimeout(300);
    ok(await q.evaluate(()=>document.getElementById('memo').getBoundingClientRect().top>=document.querySelector('[data-screen=memo] .tools').getBoundingClientRect().bottom-12),T+'打った行が固定部分の下に隠れない');
    await q.click('#tabs [data-tab=flow]');await q.waitForTimeout(400);await q.evaluate(()=>scrollTo(0,500));await q.waitForTimeout(200);r=await see(['#exps .ex','#expNote']);ok(r.y>100&&r.ok.every(Boolean)&&r.wide<=w,T+'FLOW でも残る '+JSON.stringify(r));
    ok(!errs.length,T+'エラーなし '+errs.join(' '));await q.close()});
  job(async()=>{const q=await rawPage({viewport:{width:390,height:844},hasTouch:true});await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:SAMPLE,draft:SAMPLE,cur:0,doneIx:[],memo:''},{id:'e2',name:'Empty',route:'',draft:'',cur:0,doneIx:[],memo:''}]});
    await q.goto(url+'#board');await q.waitForTimeout(3500);await q.locator('.bx[data-ex=e2]').tap();await q.waitForTimeout(400);ok((await q.evaluate(()=>location.hash+JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).active))==='#routee2','BOARD 390px：ルートのない実験はタップで ROUTE へ');
    await q.goto(url+'#board');await q.waitForTimeout(400);await q.locator('.bx[data-ex=e1] [data-bx=go]').tap();await q.waitForTimeout(200);ok((await q.evaluate(()=>location.hash+!!JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).exps[0].endAt))==='#boardtrue','BOARD 390px：START は移動せずに効く');await q.close()});
  // FLOW は他の画面と同格：メニュー・タブ・Alt+5
  for(const w of [1366,390,360])job(async()=>{const q=await b.newPage({viewport:{width:w,height:844}});await q.goto(url);await q.waitForTimeout(3800);if(process.env.SHOT)await q.screenshot({path:process.env.SHOT+`/as-menu-${w}.png`});
    const m=await q.$$eval('.branch',x=>x.map(e=>[e.dataset.to,e.scrollWidth<=e.clientWidth+1]));ok(m.map(x=>x[0]).join()==='run,route,memo,flow,hplc,board'&&m.every(x=>x[1]),`FLOW 独立 ${w}px：メニューに並び、文字がはみ出さない `+JSON.stringify(m));
    await q.click('.branch[data-to=flow]');await q.waitForTimeout(900);const t=await q.$$eval('#tabs a',x=>x.map(e=>[e.textContent,e.scrollWidth<=e.clientWidth,Math.round(e.getBoundingClientRect().top)]));
    ok((await q.evaluate(()=>location.hash))==='#flow'&&(await q.getAttribute('#tabs [data-tab=flow]','aria-current'))==='page'&&t.length===6&&t.every(x=>x[1]&&x[2]===t[0][2])&&(await q.evaluate(()=>document.documentElement.scrollWidth))<=w,`FLOW 独立 ${w}px：タブが1段に収まる `+JSON.stringify(t));
    await q.keyboard.press('Alt+4');await q.waitForTimeout(200);await q.keyboard.press('Alt+5');await q.waitForTimeout(200);ok((await q.evaluate(()=>location.hash))==='#flow'&&!(await q.$('#flLink')),`FLOW 独立 ${w}px：Alt+5`);await q.close()});
  // データ取得のチェック（HPLC・MS・NMR）
  for(const w of [1366,1180,820,390,360])job(async()=>{const q=await rawPage({viewport:{width:w,height:844}});const errs=[];q.on('pageerror',e=>errs.push(e.message));const T=`データ取得 ${w}px：`,X=(i,n)=>({id:'e'+i,name:n,route:SAMPLE,draft:SAMPLE,cur:0,doneIx:[],remain:null,endAt:null,memo:'',note:'SM 1.2 g'});
    await seedPg(q,{v:2,active:'e1',exps:[X(1,'Boc protection'),X(2,'Reduction'),X(3,'Coupling'),X(4,'Final step')]});await q.goto(url+'#run');await q.waitForTimeout(3800);const D=i=>q.evaluate(i=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).exps[i].dat||{},i),st=()=>q.$$eval('#xDq button',x=>x.map(b=>b.textContent+b.getAttribute('aria-checked')[0]).join());
    ok(await st()==='HPLCf,MSf,NMRf',T+'最初はすべて未取得');await q.click('#xDq [data-dq=nmr]');ok((await D(0)).nmr===true&&await st()==='HPLCf,MSf,NMRt'&&await q.evaluate(()=>document.activeElement.dataset.dq==='nmr'),T+'付けると保存される');
    for(const t of ['run','route','memo','flow','hplc']){await q.click(`#tabs [data-tab=${t}]`);await q.waitForTimeout(250);const r=await q.evaluate(()=>{const n=document.getElementById('expNote').getBoundingClientRect(),c=[...document.querySelectorAll('#xDq button')].map(b=>b.getBoundingClientRect());return{note:Math.round(n.width),ok:c.every((r,i)=>r.right<=innerWidth&&r.left>=(i?c[i-1].right:n.right)&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('[data-dq]')),wide:document.documentElement.scrollWidth}});
      ok(r.ok&&r.note>=130&&r.wide<=w&&await st()==='HPLCf,MSf,NMRt',T+t+' に出て、メモ欄の幅も残る '+JSON.stringify(r));if(process.env.SHOT&&t==='memo')await q.screenshot({path:process.env.SHOT+`/as-dq-${w}.png`})}
    await q.click('#hpAdd');await q.click('#hpKind [data-k=LC-MS]');await q.fill('#hpP','97');await q.click('[data-hp=ok]');ok(await st()==='HPLCf,MSt,NMRt',T+'LC-MS を記録すると MS に付く');
    await q.click('#hpAdd');await q.click('#hpKind [data-k=HPLC]');await q.fill('#hpN','no value');await q.click('[data-hp=ok]');ok((await st()).startsWith('HPLCf'),T+'値のない測定では付かない');
    await q.click('#exps .ex:has-text("Reduction")');ok(await st()==='HPLCf,MSf,NMRf',T+'実験ごとに別');
    await q.click('#tabs [data-tab=board]');await q.waitForTimeout(500);await q.click('.bx[data-ex=e3] [data-dq=hplc]');ok((await D(2)).hplc===true&&(await q.evaluate(()=>location.hash))==='#board'&&(await q.getAttribute('.bx[data-ex=e3] [data-dq=hplc]','aria-checked'))==='true',T+'BOARD からも付けられ、画面は移らない');await q.click('.bx[data-ex=e3] [data-dq=hplc]');ok((await D(2)).hplc===false,T+'外せる');
    if(process.env.SHOT){await q.waitForTimeout(1200);await q.screenshot({path:process.env.SHOT+`/as-dqb-${w}.png`})}
    await q.reload();await q.waitForTimeout(500);ok((await q.getAttribute('.bx[data-ex=e1] [data-dq=nmr]','aria-checked'))==='true'&&!errs.length,T+'読み直しても残る、エラーなし '+errs.join(' '));await q.close()});
  // 工程から FLOW へ追加
  for(const w of [1366,390,360])job(async()=>{const q=await rawPage({viewport:{width:w,height:844}});const errs=[];q.on('pageerror',e=>errs.push(e.message));const T=`工程→FLOW ${w}px：`,RT='R\n  P\n    Dissolve SM | 10\n    Add NaBH4 | 15\n    Quench | 5';
    await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:RT,draft:RT,cur:0,doneIx:[],remain:null,endAt:null,memo:''}]});await q.goto(url+'#run');await q.waitForTimeout(3800);
    const ex=()=>q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).exps[0]),sf=i=>q.click(`#steps [data-sf="${i}"]`);
    await sf(0);ok((await q.textContent('#faInfo')).includes('新しい始まり')&&!(await q.isVisible('#faCw')),T+'FLOW が空なら起点になる');await q.click('[data-fa=ok]');let e=await ex();ok(e.flow.length===1&&e.flow[0].t==='Dissolve SM'&&e.flow[0].d===600&&e.cur===0&&e.route===RT,T+'名前と時間が入り、RUN は変わらない');
    ok(await q.$eval('#steps [data-sf="0"]',x=>x.classList.contains('on')&&document.activeElement===x),T+'追加済みの印、元の場所に戻る');
    await q.focus('#steps [data-sf="1"]');await q.keyboard.press('Enter');ok((await q.$eval('#faP',x=>x.selectedOptions[0].textContent))==='1. Dissolve SM',T+'前の工程の次が初めから選ばれる');await q.click('#faChips [data-fc=溶けたら]');
    /* シートがせり上がる動き（0.2秒）が終わってから測る */await q.evaluate(()=>Promise.all(document.querySelector('#faSheet .pn').getAnimations().map(a=>a.finished)));
    const fit=await q.evaluate(()=>{const p=document.querySelector('#faSheet .pn'),o=p.getBoundingClientRect();return[...p.querySelectorAll('button,input,select')].filter(e=>e.offsetParent).every(e=>{const r=e.getBoundingClientRect();return r.left>=o.left&&r.right<=o.right&&(e.tagName!=='BUTTON'||e.scrollWidth<=e.clientWidth+1)&&r.bottom<=innerHeight})});ok(fit,T+'追加の画面がはみ出さない');if(process.env.SHOT){await q.waitForTimeout(300);await q.screenshot({path:process.env.SHOT+`/as-fa-${w}.png`})}
    await q.click('[data-fa=ok]');e=await ex();ok(e.flow[0].k[0].t==='Add NaBH4'&&e.flow[0].k[0].c==='溶けたら',T+'条件つきでつながる');
    await sf(1);ok((await q.textContent('#faHas')).includes('2 番')&&(await q.textContent('#faInfo')).includes('2 本目')&&(await q.getAttribute('#faChips button:first-child','data-fc'))==='溶けなかったら',T+'重複を知らせ、枝の対になる条件を先頭に出す');await q.keyboard.press('Escape');ok((await ex()).flow[0].k.length===1&&!(await q.isVisible('#faSheet')),T+'Esc で取りやめ');
    await q.click('#steps .ck[data-c="0"]');ok((await ex()).flow[0].g===true,T+'RUN で完了すると進んだ印がつく');
    await q.click('#runAdd');await q.fill('#adT','Warm to 40');await q.fill('#adD','20');ok(await q.evaluate(()=>[...document.querySelectorAll('#addSheet .ft button')].every(b=>b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().right<=document.querySelector('#addSheet .pn').getBoundingClientRect().right)),T+'+ STEP のボタンが収まる');await q.click('[data-ad=flow]');ok(await q.isVisible('#faSheet')&&(await q.textContent('#faLoc')).includes('Warm to 40'),T+'+ STEP から続けて FLOW へ');await q.selectOption('#faP',{index:0});await q.fill('#faC','溶けなかったら');
    await q.click('[data-fa=open]');await q.waitForTimeout(900);e=await ex();ok((await q.evaluate(()=>location.hash))==='#flow'&&e.flow[0].k.length===2&&e.flow[0].k[1].t==='Warm to 40'&&e.flow[0].k[1].d===1200&&e.route.includes('Warm to 40'),T+'追加して FLOW を開く');
    await q.click('#flUndo');ok((await ex()).flow[0].k.length===1&&(await ex()).route.includes('Warm to 40'),T+'FLOW の UNDO で戻せる（RUN の工程は残る）');
    await q.click('#tabs [data-tab=route]');await q.waitForTimeout(700);await q.locator('#cv [data-card]').last().click();await q.click('[data-sh=flow]');ok(await q.isVisible('#faSheet')&&!(await q.isVisible('#sheet')),T+'ROUTE の工程カードから');await q.click('[data-fa=ok]');e=await ex();ok(JSON.stringify(e.flow).includes('"t":"Quench"'),T+'ROUTE から追加される');
    await q.click('#modeVis');await q.waitForTimeout(300);ok((await q.$$('#ve [data-op=flow]')).length===4,T+'一覧編集では工程だけに ⑂ が付く');await q.locator('#ve [data-op=flow]').first().click();ok(await q.isVisible('#faSheet'),T+'一覧編集から');await q.click('[data-fa=cancel]');
    await q.click('#tabs [data-tab=run]');await q.waitForTimeout(700);await q.evaluate(()=>scrollTo(0,document.querySelector('.hrow').getBoundingClientRect().top+scrollY-150));if(process.env.SHOT){await q.waitForTimeout(2500);await q.screenshot({path:process.env.SHOT+`/as-sf-${w}.png`})}
    ok((await q.evaluate(()=>document.documentElement.scrollWidth))<=w&&!errs.length,T+'横にはみ出さない、エラーなし '+errs.join(' '));await q.close()});
  // HPLC：ピーク表の読み取り、純度の計算、推移
  job(async()=>{const q=await b.newPage();await q.goto(url+'#hplc');await q.waitForTimeout(500);const T='HPLC 読み取り：',P=t=>q.evaluate(t=>{const r=hpParse(t);return r.out.map(p=>p.rt+'/'+p.area+(p.n?'/'+p.n:'')).join(' ')+(r.more?' +':'')},t);
    ok(await P('Peak#\tRet. Time\tArea\tHeight\tArea%\n1\t3.215\t12345\t900\t1.2\n2\t5.482\t1,012,345\t88000\t98.8\nTotal\t\t1024690\t88900\t100')==='3.215/12345 5.482/1012345',T+'タブ区切り、合計行を除く、桁区切り');
    ok(await P('Name,Retention Time (min),% Area,Area\nSM,2.10,1.0,100\nProduct,4.55,99.0,9900')==='2.10/100/SM 4.55/9900/Product',T+'カンマ区切り、名前つき、面積%より面積を優先');
    ok(await P('Peak RetTime Type  Width     Area      Height     Area  \n  #   [min]        [min]   [mAU*s]     [mAU]        %\n----|-------|----|-------|----------|----------|--------|\n   1   2.345 BB    0.0800  123.45678   20.12345   2.4000\n   2   4.567 MM R  0.0900 5020.12000 900.00000  97.6000\nTotals :             5143.57678')==='2.345/123.45678 4.567/5020.12000',T+'ChemStation 形式');
    ok(await P('No.\t保持時間\t面積\t面積%\n1\t３.２\t５００\t5\n2\t6.1\t9500\t95\n合計\t\t10000\t100')==='3.2/500 6.1/9500',T+'日本語の見出し、全角の数字');
    ok(await P('Peak#\tR.Time\tArea\n1\t2.0\t10\n\nPeak#\tR.Time\tArea\n1\t2.1\t20')==='2.0/10 +',T+'複数の表は最初だけ、続きがあると分かる');
    ok(await P('1 2.0 10 5\n2 3.0 90 95')==='2.0/10 3.0/90'&&await P('2.0 10\n3.0 90')==='2.0/10 3.0/90',T+'見出しなし');
    ok(await P('Dissolved in EtOH')==='',T+'表でない文は読まない');
    const C=(m)=>q.evaluate(m=>{const r=hpCalc(m);return[r.pur,r.ee,!!r.msg].join()},m),k=(rt,area,main,ex)=>({rt,area,main,ex});
    ok(await C({kind:'HPLC',pk:[k('1','100',false,true),k('2','100'),k('3','900',true)]})==='90,,false',T+'除外したピークは分母に入らない');
    ok(await C({kind:'HPLC',pk:[k('2','1x0'),k('3','900',true)]})===',,true'&&await C({kind:'HPLC',pk:[k('2','100'),k('3','900')]})===',,true',T+'読めない面積・目的物なしでは純度を出さない');
    ok(await C({kind:'Chiral',pk:[k('5','975'),k('7','25')]})===',95,false'&&await C({kind:'Chiral',pk:[k('5','975'),k('7','25'),k('9','1')]})===',,true',T+'ee は2本のときだけ');
    ok(await C({kind:'HPLC',pk:[],pur:'98.5'})==='98.5,,false'&&await C({kind:'HPLC',pk:[],pur:'120'})===',,true',T+'純度だけの記録、範囲外は受けない');
    ok(await q.evaluate(()=>hpPc(99.999)==='>99.99'&&hpPc(100)==='100.00'&&hpPc(99.99)==='99.99'),T+'100% 未満を 100.00 と丸めない');await q.close()});
  for(const w of [1366,390,360])job(async()=>{const q=await b.newPage({viewport:{width:w,height:844}});const errs=[];q.on('pageerror',e=>errs.push(e.message));const T=`HPLC ${w}px：`;
    await q.goto(url);await q.waitForTimeout(3800);await q.click('.branch[data-to=hplc]');await q.waitForTimeout(1000);const L=()=>q.evaluate(()=>{const d=JSON.parse(localStorage.getItem('amadeus-synthesis-v1'));return d.exps[0].hplc||[]});
    ok(await q.isVisible('#exps .ex')&&await q.isVisible('#expNote')&&(await q.getAttribute('#tabs [data-tab=hplc]','aria-current'))==='page',T+'メニューから開き、上部のノートも出る');
    await q.click('#hpAdd');await q.click('[data-hp=ok]');ok(!(await L()).length&&await q.isDisabled('#hpUndo'),T+'何も書かずに閉じたら残らない');
    const add=async(n,t)=>{await q.click('#hpAdd');await q.fill('#hpN',n);await q.fill('#hpPaste',t);await q.click('[data-hp=read]')};
    await add('Crude','Peak#\tRet. Time\tArea\n1\t1.2\t500\n2\t3.4\t1500\n3\t5.6\t8000');ok((await q.textContent('#hpSum')).startsWith('80.00 area%'),T+'最大のピークを目的物にして純度を出す');
    await q.click('#hpT [data-i="0"] [data-hp=ex]');ok((await q.textContent('#hpSum')).startsWith('84.21'),T+'溶媒ピークの除外');
    await q.click('#hpT [data-i="1"] [data-hp=main]');ok((await q.textContent('#hpSum')).startsWith('15.79'),T+'目的物の変更');await q.click('#hpT [data-i="2"] [data-hp=main]');
    await q.fill('#hpCol','C18, 4.6 × 150 mm');await q.fill('#hpNm','254');await q.fill('#hpTp','40');ok((await q.inputValue('#hpTp'))==='40',T+'温度欄');
    const fit=await q.evaluate(()=>{const p=document.querySelector('#hpSheet .pn');return[p.scrollWidth<=p.clientWidth,...[...p.querySelectorAll('button,input,textarea')].filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect(),o=p.getBoundingClientRect();return r.left>=o.left-1&&r.right<=o.right+1&&(e.tagName!=='BUTTON'||e.scrollWidth<=e.clientWidth+1)})]});ok(fit.every(Boolean),T+'入力画面がはみ出さない '+fit.map(Number).join(''));
    if(process.env.SHOT){await q.waitForTimeout(3000);await q.screenshot({path:process.env.SHOT+`/as-hpin-${w}.png`})}await q.click('[data-hp=ok]');
    await add('After column','Peak#\tRet. Time\tArea\n1\t3.4\t100\n2\t5.6\t9900');ok((await q.inputValue('#hpCol'))==='C18, 4.6 × 150 mm'&&(await q.inputValue('#hpNm'))==='254',T+'前の条件を引き継ぐ');await q.click('[data-hp=ok]');
    ok(/99\.00.*▲ \+14\.79 pt/.test(await q.textContent('.hp-c:nth-child(2)')),T+'同じ条件の前回との差');
    await q.click('.hp-c:nth-child(2)');await q.fill('#hpNm','220');await q.click('[data-hp=ok]');ok(!(await q.textContent('.hp-c:nth-child(2)')).includes('pt'),T+'条件が違えば比べない');
    await q.keyboard.press('Control+z');ok((await L())[1].c.nm==='254',T+'Ctrl+Z');await q.keyboard.press('Control+y');ok((await L())[1].c.nm==='220',T+'Ctrl+Y');await q.click('#hpUndo');
    await q.click('.hp-c:nth-child(2)');await q.click('[data-hp=memo]');const mm=await q.evaluate(()=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).exps[0].memo);ok(/^HPLC \(After column\), .*: purity 99\.00 area% at 254 nm, tR = 5\.6 min\. Column: C18.*temp\.: 40 ℃\. Peaks, tR\/min \(area%\): 3\.4 \(1\.00%\), 5\.6 \(99\.00%\)\.\n$/.test(mm),T+'MEMO への英文 '+mm.trim());
    await q.click('[data-hp=del]');ok((await L()).length===1,T+'削除');await q.click('#hpUndo');ok((await L()).length===2,T+'削除を戻せる');
    await q.click('#hpAdd');await q.click('[data-hp=add]');await q.keyboard.type('2.5');await q.keyboard.press('Enter');await q.keyboard.type('975');await q.keyboard.press('Enter');await q.keyboard.type('3.5');await q.keyboard.press('Enter');await q.keyboard.type('25');await q.click('#hpKind [data-k=Chiral]');await q.fill('#hpN','Final');ok(/^95\.00 % ee/.test(await q.textContent('#hpSum'))&&(await q.textContent('#hpSum')).includes('97.50 : 2.50'),T+'手入力（Enter で次へ）と Chiral の ee');await q.keyboard.press('Escape');ok(!(await q.isVisible('#hpSheet'))&&(await L()).length===3,T+'Esc で閉じても残る');
    await q.waitForTimeout(3000);await q.evaluate(()=>scrollTo(0,0));if(process.env.SHOT)await q.screenshot({path:process.env.SHOT+`/as-hplc-${w}.png`});
    ok((await q.evaluate(()=>document.documentElement.scrollWidth))<=w,T+'横にはみ出さない');await q.reload();await q.waitForTimeout(500);ok((await q.$$('.hp-c')).length===3,T+'読み直しても残る');
    await q.click('#tabs [data-tab=board]');await q.waitForTimeout(400);ok((await q.textContent('.bx-pur')).startsWith('Chiral 95.00 % ee'),T+'BOARD に最新の値');
    await q.keyboard.press('Alt+6');await q.waitForTimeout(200);ok((await q.evaluate(()=>location.hash))==='#hplc'&&!errs.length,T+'Alt+6、エラーなし '+errs.join(' '));await q.close()});
  // BOARD のカードを並べ替え
  for(const w of [1366,390])job(async()=>{const q=await rawPage({viewport:{width:w,height:844}});const errs=[];q.on('pageerror',e=>errs.push(e.message));const T=`BOARD 並べ替え ${w}px：`;
    const X=(i,n)=>({id:'e'+i,name:n,route:SAMPLE,draft:SAMPLE,cur:0,doneIx:[],remain:null,endAt:i===1?Date.now()+500000:null,memo:''});await seedPg(q,{v:2,active:'e1',exps:[X(1,'A'),X(2,'B'),X(3,'C')]});
    await q.goto(url+'#board');await q.waitForTimeout(3800);const ord=()=>q.evaluate(()=>{const d=JSON.parse(localStorage.getItem('amadeus-synthesis-v1'));return d.exps.map(e=>e.name).join('')+[...document.querySelectorAll('.bx-go')].map(e=>e.textContent).join('')+d.active});
    const h=n=>q.locator('.bx',{has:q.locator(`.bx-go:text-is("${n}")`)}),grab=async(n,to,fx,fy)=>{await h(to).scrollIntoViewIfNeeded();if(w<761)await q.evaluate(()=>scrollTo(0,0));const a=await h(n).locator('.bx-mv').boundingBox();await q.mouse.move(a.x+a.width/2,a.y+a.height/2);await q.mouse.down();const b=await h(to).boundingBox();await q.mouse.move(b.x+b.width*fx,Math.min(b.y+b.height*fy,780),{steps:10})};
    await grab('A','B',.8,.8);ok(await q.isVisible('.bx-ghost')&&(await q.$$eval('.bx-dA',x=>x.length))===1&&(await q.$$eval('.bx-lift',x=>x.length))===1,T+'つかんだ札がついてきて、落とす場所に線が出る');await q.waitForTimeout(1200);if(process.env.SHOT)await q.screenshot({path:process.env.SHOT+`/as-bsort-${w}.png`});
    ok(await q.isVisible('.bx-ghost')&&(await q.$$eval('.bx-lift',x=>x.length))===1,T+'計測中の更新があっても途切れない');await q.mouse.up();ok((await ord())==='BACBACe1'&&!(await q.$('.bx-ghost'))&&(await q.evaluate(()=>location.hash))==='#board',T+'落とした場所に入り、画面は移らない '+await ord());
    await q.keyboard.press('Control+z');ok((await ord())==='ABCABCe1',T+'Ctrl+Z で戻る');await q.keyboard.press('Control+y');ok((await ord())==='BACBACe1',T+'Ctrl+Y でやり直し');
    await grab('B','A',.8,.8);await q.keyboard.press('Escape');await q.mouse.up();ok((await ord())==='BACBACe1',T+'Esc で取りやめ');
    await h('C').locator('.bx-mv').focus();await q.keyboard.press('ArrowLeft');await q.keyboard.press('ArrowUp');ok((await ord())==='CBACBAe1',T+'矢印キーで続けて動かせる');
    await h('C').locator('.bx-mv').click();ok((await q.evaluate(()=>location.hash))==='#board',T+'⋮⋮ を押しただけでは移動しない');
    await q.reload();await q.waitForTimeout(2500);ok((await ord())==='CBACBAe1'&&(await q.evaluate(()=>document.documentElement.scrollWidth))<=w,T+'再読込後も同じ順');await h('B').locator('.bx-go').click();await q.waitForTimeout(300);ok((await q.$$eval('#exps .ex b',x=>x.map(e=>e.textContent).join('')))==='CBA'&&(await ord()).endsWith('e2'),T+'実験バーも同じ順');
    ok(!errs.length,T+'エラーなし '+errs.join(' '));await q.close()});
  // Ctrl+Z / Ctrl+Y
  job(async()=>{const q=await rawPage({viewport:{width:1366,height:860}});const errs=[];q.on('pageerror',e=>errs.push(e.message));const T='Ctrl+Z：';
    const RT='Route A\n  Stage 1\n    Reaction\n      A | 10\n      B | 5\n      C | 7';
    await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:RT,draft:RT,cur:0,doneIx:[],remain:null,endAt:null,memo:'first'},{id:'e2',name:'Two',route:RT,draft:RT,cur:0,doneIx:[],remain:null,endAt:null,memo:''}]});
    await q.goto(url+'#run');await q.waitForTimeout(2400);const ex=(i=0)=>q.evaluate(i=>JSON.parse(localStorage.getItem('amadeus-synthesis-v1')).exps[i],i),Z=()=>q.keyboard.press('Control+z'),Y=()=>q.keyboard.press('Control+y');
    await q.click('#go');await q.waitForTimeout(1300);const end=(await ex()).endAt;await q.click('#done');let e=await ex();const line=e.memo;await Z();e=await ex();
    ok(end&&e.endAt===end&&e.cur===0&&!e.doneIx.length&&e.memo==='first'&&/^9:5|^09:5/.test(await q.textContent('#time')),T+'押し間違えた COMPLETE が、計測と MEMO の記録ごと戻る '+JSON.stringify([e.cur,e.doneIx,e.memo]));
    await Y();e=await ex();ok(e.cur===1&&e.doneIx.join()==='0'&&e.memo===line&&!e.endAt,T+'Ctrl+Y でやり直し');await Z();
    await q.click('#go');await q.locator('#steps .sh').nth(2).focus();await q.keyboard.press('ArrowUp');await q.click('.ck[data-c="1"]');await q.keyboard.press('Escape');e=await ex();const moved=e.route;await Z();await Z();e=await ex();ok(moved!==RT&&e.route===RT&&e.draft===RT&&!e.doneIx.length,T+'完了の印と入れ替えを順に取り消す');
    await q.click('#runAdd');await q.fill('#adT','X');await q.click('[data-ad=ok]');await Z();e=await ex();ok(e.route===RT&&(await q.$$eval('#steps .sr',x=>x.length))===3,T+'+ STEP の取り消し');
    await Y();await Z();await q.click('#steps button[data-i="2"]');await Y();ok((await ex()).cur===2&&(await q.textContent('#toast')).includes('やり直す操作はありません'),T+'別の操作をしたら古いやり直しは効かない');
    await q.click('#expNote');await q.keyboard.type('ab;c');const n0=await q.inputValue('#expNote');await Z();const n1=await q.inputValue('#expNote');ok(n0==='ab℃'&&n1!==n0&&(await ex()).cur===2,T+'EXP NOTE では文字だけが戻る '+JSON.stringify([n0,n1]));for(let i=0;i<8;i++)await Z();ok((await q.inputValue('#expNote'))===''&&(await ex()).note===''&&(await ex()).cur===2,T+'文字を戻し切っても RUN は動かない');
    await q.click('#tabs [data-tab=board]');await q.waitForTimeout(300);await q.click('.bx[data-ex=e2] [data-bx=done]');await q.waitForTimeout(100);const d2=(await ex(1)).doneIx.length;await Z();ok(d2===1&&!(await ex(1)).doneIx.length&&(await ex(0)).cur===2,T+'BOARD では最後に触った実験が戻る');
    await q.click('#tabs [data-tab=memo]');await q.waitForTimeout(300);const m0=await q.inputValue('#memo');await q.click('#memo');await q.keyboard.press('Control+End');await q.locator('#phr button').first().click();const m1=await q.inputValue('#memo');await Z();ok(m1!==m0&&(await q.inputValue('#memo'))===m0&&(await ex()).memo===m0,T+'MEMO の定型文');
    // ROUTE
    await q.click('#tabs [data-tab=route]');await q.waitForTimeout(300);await q.click('#modeCard');await q.locator('#cv .addc').first().click();await q.fill('#shT','New one');await q.click('[data-sh=ok]');const d1=(await ex()).draft;await Z();ok(d1.includes('New one')&&(await ex()).draft===RT,T+'ROUTE のカード追加');await Y();ok((await ex()).draft===d1,T+'ROUTE のやり直し');await Z();
    await q.click('#modeVis');await q.locator('#ve .ti').first().click();await q.keyboard.press('End');await q.keyboard.type('zz');ok((await ex()).draft.includes('Azz'),'(準備) '+T);await Z();await Z();await Z();ok((await ex()).draft===RT,T+'LIST の欄でも打った文字が戻る');
    await q.click('#modeTxt');await q.click('#routeText');await q.keyboard.press('Control+End');await q.keyboard.type(' 5;c');const t1=(await ex()).draft;for(let i=0;i<6&&(await ex()).draft!==RT;i++){await Z();await q.waitForTimeout(30)}ok(t1.endsWith('5 ℃')&&(await ex()).draft===RT,T+'TEXT でも戻る '+JSON.stringify((await ex()).draft.slice(-8)));
    // FLOW
    await q.evaluate(()=>document.activeElement.blur());await q.click('#tabs [data-tab=flow]');await q.waitForTimeout(300);await q.click('[data-f0="new"]');await q.fill('#flT','Warm');await q.click('#flRun');await q.waitForTimeout(100);e=await ex();ok(e.route.includes('Warm')&&e.flow[0].r,'(準備) FLOW から RUN へ');
    await Z();e=await ex();ok(!e.route.includes('Warm')&&!e.flow.length,T+'FLOW の追加と RUN に入れた工程が一緒に戻る '+JSON.stringify(e.flow));await Y();e=await ex();ok(e.route.includes('Warm')&&e.flow[0]?.r===true,T+'FLOW のやり直し');
    ok(!errs.length,T+'エラーなし '+errs.join(' '));await q.close()});
  // FLOW：条件分岐
  for(const w of [1366,390])job(async()=>{const q=await rawPage({viewport:{width:w,height:860}});const errs=[];q.on('pageerror',e=>errs.push(e.message));const T=`FLOW ${w}px：`;
    const RT='Route A\n  Stage 1\n    Reaction\n      Dissolve SM in EtOH | 10\n      Cool | 5';
    await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:RT,draft:RT,cur:0,doneIx:[1],remain:300,endAt:null,memo:''}]});
    await q.goto(url+'#run');await q.waitForTimeout(2300);const ex=()=>q.evaluate(()=>{const d=JSON.parse(localStorage.getItem('amadeus-synthesis-v1'));return d.exps.find(e=>e.id===d.active)});
    await q.click('#tabs [data-tab=flow]');await q.waitForTimeout(300);await q.click('[data-f0="cur"]');ok((await q.textContent('.fn')).includes('Dissolve SM in EtOH'),T+'今の工程から始められる');
    const add=async(no,c,t,d)=>{await q.locator('.fp').nth(no).click();if(c)await q.click(`[data-fc="${c}"]`);await q.click('#flT');await q.keyboard.type(t);if(d)await q.fill('#flD',d);await q.click('[data-fl=ok]')};
    await add(0,'溶けたら','Add NaBH4 at 0;c','15');await add(0,'溶けなかったら','Warm to 40;c','10');
    let f=(await ex()).flow;ok(f[0].k.map(n=>n.c).join()==='溶けたら,溶けなかったら'&&f[0].k[0].t==='Add NaBH4 at 0 ℃'&&f[0].k[1].d===600,T+'2つの条件に分かれ、;c も置き換わる');
    await add(1,'','Stir at rt','30');
    await q.locator('.fn',{hasText:'Warm to 40'}).click();await q.click('[data-fl=jump]');await q.selectOption('#flJ',f[0].id);await q.fill('#flC','溶けるまで');await q.click('[data-fl=ok]');
    ok((await q.textContent('.jump')).replace(/\s+/g,' ').includes('↩ 戻る 1 Dissolve'),T+'前の操作へ戻る矢印');
    const geo=await q.evaluate(()=>{const r=s=>[...document.querySelectorAll(s)].map(e=>e.getBoundingClientRect()),n=r('.fn'),l=r('.fl'),a=[...n,...l],hit=(x,y)=>x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1;let bad=0;a.forEach((x,i)=>a.slice(i+1).forEach(y=>{if(hit(x,y))bad++}));const by=t=>[...document.querySelectorAll('.fn')].find(e=>e.textContent.includes(t)).getBoundingClientRect();
      return{bad,paths:document.querySelectorAll('#fc>svg>path').length,n:n.length,right:by('Add NaBH4').left>by('Dissolve').right,below:by('Add NaBH4').top>by('Dissolve').bottom,wide:document.documentElement.scrollWidth}});
    ok(!geo.bad&&geo.paths===geo.n-1&&(w>760?geo.right:geo.below)&&geo.wide<=w,T+'重ならずに並び、矢印がつながる '+JSON.stringify(geo));
    if(process.env.SHOT){await q.waitForTimeout(2700);await q.screenshot({path:process.env.SHOT+`/as-flow-${w}.png`})}
    await q.locator('.fn',{hasText:'Add NaBH4'}).click();if(process.env.SHOT)await q.screenshot({path:process.env.SHOT+`/as-flow-sheet-${w}.png`});await q.click('#flRun');let e=await ex();
    ok(e.route.split('\n').slice(3).map(x=>x.trim()).join('/')==='Dissolve SM in EtOH | 10/Add NaBH4 at 0 ℃ | 15/Stir at rt | 30/Cool | 5'&&e.draft===e.route&&e.cur===0&&e.remain===300&&e.doneIx.join()==='3',T+'決まった枝が今の工程の次に順に入り、進み具合はそのまま '+JSON.stringify([e.cur,e.remain,e.doneIx]));
    ok((await q.$$eval('.fn.in',x=>x.length))===3&&(await q.textContent('.fn.is-cur')).includes('Dissolve')&&!(await q.$('.fn.go')),T+'RUN に入れた印と NOW。まだ進んだ色は付かない');
    const go=()=>q.evaluate(()=>[[...document.querySelectorAll('.fn.go')].map(e=>e.querySelector('b').textContent).join('/'),document.querySelectorAll('#fc>svg>path.go').length,[...document.querySelectorAll('.fl.go')].map(e=>e.textContent).join()]);
    await q.click('#tabs [data-tab=run]');await q.waitForTimeout(200);await q.click('#done');await q.click('#done');await q.click('#tabs [data-tab=flow]');await q.waitForTimeout(300);let g=await go();
    ok(g[0]==='Dissolve SM in EtOH/Add NaBH4 at 0 ℃'&&g[1]===1&&g[2]==='溶けたら'&&(await q.textContent('.fn.is-cur')).includes('Stir at rt'),T+'RUN で完了すると進んだ工程・矢印・条件に色 '+JSON.stringify(g));
    ok(await q.$$eval('.fn',x=>x.every(e=>{const c=getComputedStyle(e);return Math.abs(e.offsetTop-parseFloat(e.style.top))<1&&c.margin==='0px'&&c.display==='block'})),T+'色や NOW が付いても位置がズレない');
    if(process.env.SHOT){await q.waitForTimeout(2700);await q.screenshot({path:process.env.SHOT+`/as-walk-${w}.png`})}
    await q.click('#tabs [data-tab=run]');await q.waitForTimeout(200);await q.click('.ck[data-c="1"]');await q.click('#tabs [data-tab=flow]');await q.waitForTimeout(300);g=await go();ok(g[0]==='Dissolve SM in EtOH'&&!g[1],T+'完了を取り消すと色も外れる '+JSON.stringify(g));
    await q.locator('.jump').click();await q.click('#flGo');await q.click('[data-fl=ok]');g=await go();ok(g[1]===2&&g[2].includes('溶けなかったら')&&g[2].includes('溶けるまで'),T+'手動で付けると、そこまでの道にも色 '+JSON.stringify(g));
    await q.locator('.fn',{hasText:'Warm to 40'}).click();await q.click('#flGo');await q.click('[data-fl=ok]');await q.reload();await q.waitForTimeout(2300);g=await go();ok(g[0]==='Dissolve SM in EtOH'&&!g[1],T+'手動で外すと、その先も外れて再読込後もそのまま '+JSON.stringify(g));
    await q.locator('.fn:not(.jump)',{hasText:'Dissolve'}).click();await q.click('[data-fl=del]');ok(await q.isVisible('#flSheet'),T+'枝のある操作の削除は二度押し');await q.click('[data-fl=del]');ok(!(await ex()).flow.length,T+'枝ごと削除');
    await q.click('#flUndo');await q.click('#flRedo');ok(!(await ex()).flow.length,T+'REDO ボタン');ok(await q.evaluate(()=>{const r=document.querySelector('[data-screen=flow] .dock').getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>0}),T+'操作バーが画面内に出る');await q.click('#flUndo');ok((await ex()).flow[0].k.length===2,T+'UNDO で戻る');
    await q.locator('.fn',{hasText:'Warm to 40'}).click();await q.click('[data-fl=ins]');await q.fill('#flT','Add EtOH');await q.click('[data-fl=ok]');f=(await ex()).flow[0].k[1];ok(f.t==='Add EtOH'&&f.c==='溶けなかったら'&&f.k[0].t==='Warm to 40 ℃'&&!f.k[0].c,T+'前に挿入しても条件は矢印に残る');
    await q.locator('.fp').nth(0).click();await q.keyboard.press('Escape');ok((await ex()).flow[0].k.length===2,T+'何も書かずに閉じた操作は残らない');
    await q.reload();await q.waitForTimeout(2300);ok((await q.$$eval('.fn',x=>x.length))===6&&(await q.textContent('#flMsg')).startsWith('5 操作'),T+'再読込後も残る');
    await q.click('#exps #exAdd');await q.keyboard.press('Enter');await q.waitForTimeout(300);await q.click('#tabs [data-tab=flow]');await q.waitForTimeout(200);ok(await q.isVisible('.flempty'),T+'実験ごとに独立');
    ok(!errs.length,T+'エラーなし '+errs.join(' '));await q.close()});
  // 押せる部品の大きさ：各画面と ROUTE の3表示で、見えているボタンの高さが44px以上（小窓は開かない）
  for(const w of [1366,390])job(async()=>{const q=await rawPage({viewport:{width:w,height:844}});const errs=[];q.on('pageerror',e=>errs.push(e.message));const T=`ボタン44px ${w}px：`;
    await seedPg(q,{v:2,active:'e1',exps:[{id:'e1',name:'Exp 1',route:SAMPLE,draft:SAMPLE,cur:0,doneIx:[],memo:''}]});await q.goto(url);await q.waitForSelector('[data-screen=menu]:not([hidden])');await q.waitForTimeout(400);
    const small=()=>q.evaluate(()=>{const out=[];for(const e of document.querySelectorAll('button,[role=button]')){const r=e.getBoundingClientRect();if(!r.width||!r.height||getComputedStyle(e).visibility==='hidden')continue;const a=getComputedStyle(e,'::after'),x=a.content!=='none'&&a.position==='absolute'?-2*parseFloat(a.top||0):0;if(r.height+Math.max(0,x)<43.5)out.push((e.id||e.className||e.textContent.trim()).slice(0,24)+' '+Math.round(r.height))}return[...new Set(out)]});
    let seen=0;const look=async n=>{const l=await small();seen++;ok(!l.length,T+n+' '+l.join(' / '))};
    for(const t of ['menu','board','run','memo','config']){await q.evaluate(h=>{location.hash=h},t);await q.waitForSelector(`[data-screen=${t}]:not([hidden])`);await q.waitForTimeout(150);await look(t.toUpperCase())}
    await q.evaluate(()=>{location.hash='route'});await q.waitForSelector('[data-screen=route]:not([hidden])');
    for(const v of ['Card','Vis','Txt']){await q.click('#mode'+v);await q.waitForTimeout(200);await look('ROUTE '+v)}
    for(const t of ['flow','hplc']){await q.evaluate(h=>{location.hash=h},t);await q.waitForSelector(`[data-screen=${t}]:not([hidden])`);await q.waitForTimeout(150);await look(t.toUpperCase())}
    if(w===390&&!process.env.URL){const v=require('fs').readFileSync(require('path').join(__dirname,'..','CHANGELOG.md'),'utf8').match(/^## v([\d.]+)/m)[1];ok((await q.textContent('#ver')).endsWith(' v'+v),'版：CONFIG の表示と変更履歴の先頭が同じ '+v)}
    ok(seen===10&&!errs.length&&(await q.evaluate(()=>document.documentElement.scrollWidth))<=w,T+'エラーなし・はみ出しなし '+errs.join(' '));await q.close()});
  // 通信の遮断と入力欄の大きさ
  job(async()=>{const q=await b.newPage({viewport:{width:390,height:844}});let out=0;await q.route('https://example.com/**',r=>{out++;return r.fulfill({status:200,headers:{'access-control-allow-origin':'*'},body:'x'})});await q.goto(url);await q.waitForTimeout(2300);
    const blocked=await q.evaluate(()=>fetch('https://example.com/x').then(()=>false,()=>true));ok(blocked&&!out,'CSP：外部への通信はブラウザが止める');
    const small=await q.evaluate(()=>{const bad=new Set;for(const sh of document.styleSheets)for(const r of [...sh.cssRules].flatMap(r=>r.cssRules?.length?[...r.cssRules]:[r]))if(/(^|[\s,.>])(input|textarea|select)\b|#(expNote|shN|adN)\b/.test(r.selectorText||'')&&parseFloat(r.style.fontSize)<16)bad.add(r.selectorText);for(const e of document.querySelectorAll('input:not([type=checkbox]):not([type=file]),textarea,select'))if(parseFloat(getComputedStyle(e).fontSize)<16)bad.add('#'+e.id);return [...bad]});
    ok(!small.length,'入力欄はすべて16px以上 '+small.join(' / '));await q.close()});
  const guard=async f=>{try{await f()}catch(e){ok(false,'試験が途中で止まった：'+e.message.split('\n')[0]+' '+(e.stack.match(/smoke\.js:\d+/)||''))}};
  await Promise.all(Array.from({length:Math.max(3,Math.min(8,Math.ceil(require("os").cpus().length*1.5)))}).map(async()=>{while(jobs.length)await guard(jobs.shift())}));
  for(const f of solos)await guard(f);
  await b.close();
  console.log(fail?`${fail} 件失敗`:'全項目合格');process.exit(fail?1:0);
})();
