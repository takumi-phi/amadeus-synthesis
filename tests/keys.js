// US配列の置き換えの試験: node tests/keys.js （要 Playwright + Chromium）
// JIS配列の Windows で起きる打鍵と日本語変換を、ブラウザの内部命令で模す。実機の日本語入力そのものではない
const {chromium} = require('playwright'), path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const url = 'file://' + path.join(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch();
  const open = async (platform, us) => {
    const c = await b.newContext({viewport: {width: 1200, height: 900}}), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await p.addInitScript(([platform, us]) => { Object.defineProperty(navigator, 'platform', {get: () => platform}); Object.defineProperty(navigator, 'userAgentData', {get: () => undefined}); if (us) localStorage.setItem('amadeus.keys', 'us'); }, [platform, us]);
    await p.goto(url + '#memo'); await p.waitForSelector('#memo'); await p.waitForTimeout(300); const cdp = await c.newCDPSession(p);
    const down = (code, key, shift, ime) => cdp.send('Input.dispatchKeyEvent', {type: ime ? 'rawKeyDown' : 'keyDown', code, key: ime ? 'Process' : key, modifiers: shift ? 8 : 0, windowsVirtualKeyCode: ime ? 229 : 0, ...(ime || !key ? {} : {text: key})});
    const up = (code, key, shift) => cdp.send('Input.dispatchKeyEvent', {type: 'keyUp', code, key: key || 'Unidentified', modifiers: shift ? 8 : 0});
    const key = async (code, k, shift) => { await down(code, k, shift); await up(code, k, shift); };
    const ime = async (code, shift, data) => { await down(code, '', shift, true); if (data != null) await cdp.send('Input.imeSetComposition', {text: data, selectionStart: data.length, selectionEnd: data.length}); await up(code, 'Process', shift); await p.waitForTimeout(20); };
    const commit = async s => { await cdp.send('Input.insertText', {text: s}); await p.waitForTimeout(60); };
    const clear = async () => { await p.fill('#memo', ''); await p.focus('#memo'); }, val = () => p.inputValue('#memo');
    return {c, p, errs, key, ime, commit, clear, val};
  };
  const JIS = [['Digit2', '"', 1], ['Digit6', '&', 1], ['Digit7', "'", 1], ['Digit8', '(', 1], ['Digit9', ')', 1], ['Digit0', '', 1], ['Minus', '=', 1], ['Equal', '^', 0], ['Equal', '~', 1], ['BracketLeft', '@', 0], ['BracketLeft', '`', 1], ['BracketRight', '[', 0], ['BracketRight', '{', 1], ['Backslash', ']', 0], ['Backslash', '}', 1], ['Semicolon', '+', 1], ['Quote', ':', 0], ['Quote', '*', 1]];
  {
    const {c, p, errs, key, ime, commit, clear, val} = await open('Win32', true);
    await clear(); for (const [code, k, s] of JIS) await key(code, k, s); ok(await val() === '@^&*()_=+[{]}\\|:\'"', '英数：JIS と違う記号18個が US の刻印どおりに出る ' + await val());
    await clear(); for (const [code, k, s] of [['KeyA', 'a', 0], ['Digit1', '!', 1], ['Digit4', '$', 1], ['Minus', '-', 0], ['Comma', '<', 1], ['Slash', '/', 0], ['IntlYen', '\\', 0]]) await key(code, k, s); ok(await val() === 'a!$-</\\', '英数：配列で変わらない文字と、JIS にしかないキーはそのまま');
    await key('Digit2', '"', 1); await p.keyboard.press('Control+z'); ok(await val() === 'a!$-</\\', '取り消しが効く ' + await val());
    await clear(); await ime('Digit9', 1, '）'); await ime('KeyA', 0, '）あ'); await ime('Digit2', 1, '）あ”'); await commit('）亜”'); ok(await val() === '（亜＠', '変換中：確定すると US の記号になる ' + await val());
    await clear(); await ime('BracketRight', 0, '「'); await ime('KeyA', 0, '「あ'); await ime('Backslash', 0, '「あ」'); await commit('「あ」'); ok(await val() === '」あ￥', '変換中：かぎかっこの位置も US の刻印どおり ' + await val());
    await clear(); await ime('KeyA', 0, 'かっこ'); await commit('（）'); ok(await val() === '（）', '「かっこ」と読んで変換した記号には触らない');
    await clear(); await ime('Digit9', 1, '）'); await ime('KeyA', 0, '）あ'); await ime('Digit0', 1, null); await ime('Space', 0, '）亜'); await commit('）亜'); ok(await val() === '（亜）', '変換中の Shift+0：JIS で何も出なくても、確定のときに ） が付く ' + await val());
    await clear(); await ime('Digit0', 1, null); await p.waitForTimeout(50); ok(await val() === '）', '日本語入力オンで変換前の Shift+0 も ） になる ' + await val());
    await clear(); await commit('前'); await ime('Digit6', 1, '＆'); await commit('＆'); await ime('Digit7', 1, '’'); await commit('’'); await ime('KeyA', 0, 'あ'); await commit('あ'); ok(await val() === '前＾＆あ', '続けて打っても二重に直さない ' + await val());
    await clear(); await commit('後'); await p.evaluate(() => document.querySelector('#memo').setSelectionRange(0, 0)); await ime('Quote', 1, '＊'); await commit('＊'); ok(await val() === '”後' && await p.evaluate(() => document.querySelector('#memo').selectionStart) === 1, '文の途中で打っても、カーソルがずれない ' + await val());
    await p.fill('#memo', ''); await p.focus('#memo'); await p.keyboard.press('Control+Shift+E'); await p.waitForSelector('.tex-box[open]'); await ime('Backslash', 0, '」'); await commit('」'); await key('KeyA', 'a', 0); ok(await p.inputValue('.tex-box textarea') === '\\a', '数式の小窓では、日本語入力のままでも半角の \\ になる'); await p.keyboard.press('Escape');
    await p.fill('#memo', '式 ＄x＾2＄ と $¥frac{1}{2}$、￥500 と ￥(税込)'); await p.waitForTimeout(500); ok(await p.locator('.tex-view math').count() === 2 && !await p.locator('.tex-view .bad').count(), '全角の ＄ と ¥ でも数式になり、￥の金額は数式にしない');
    ok(await p.locator('.keys-sw').isVisible(), 'Windows では切り替えが出る'); await p.click('.keys-sw [value=os]'); await clear(); await key('Digit2', '"', 1); ok(await val() === '"', '「端末どおり」に戻すと置き換えない');
    ok(!errs.length, 'エラーなし ' + errs.join(' / ')); await c.close();
  }
  { const {c, p, key, ime, commit, clear, val} = await open('Win32', false); await clear(); await key('Digit2', '"', 1); await ime('Digit2', 1, '”'); await commit('”'); ok(await val() === '"”' && await p.getAttribute('.keys-sw [value=os]', 'aria-pressed') === 'true', '既定は切'); await c.close(); }
  { const {c, p, key, clear, val} = await open('Win32', true); await clear(); await key('Digit2', '@', 1); await key('BracketLeft', '[', 0); await key('Digit0', ')', 1); ok(await val() === '@[)', '端末が US 配列なら二重に直さない'); await c.close(); }
  { const {c, p} = await open('MacIntel', false); ok(!await p.locator('.keys-sw').count(), 'Windows 以外では切り替えを出さない'); await c.close(); }
  await b.close(); console.log(bad ? bad + ' 件失敗' : '全項目合格'); process.exit(bad ? 1 : 0);
})();
