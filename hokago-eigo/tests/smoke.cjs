// 通しの自動確認（ヘッドレス Chromium）。実機 iPhone Safari の代わりにはならない。
//   node hokago-eigo/tests/smoke.cjs
// 合成音声は偽物に差し替えて時間を短縮する。収録音声の経路は ffmpeg で作った試験音で確かめる（ffmpeg が無ければ省略）。
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const APP = path.resolve(__dirname, '..');
const PORT = 8790 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}/hokago-eigo/`;
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name); } };

const FAKE_TTS = () => {
  window.__spoken = [];
  class U { constructor(t) { this.text = t; this.rate = 1; this.pitch = 1; this.volume = 1; } }
  let cur = null, timer = null;
  const synth = {
    speak(u) {
      cur = u;
      timer = setTimeout(() => { window.__spoken.push(u.text); u.onstart && u.onstart(); timer = setTimeout(() => { if (cur === u) { cur = null; u.onend && u.onend({}); } }, 60); }, 10);
    },
    cancel() { clearTimeout(timer); const u = cur; cur = null; if (u && u.onerror) u.onerror({ error: 'interrupted' }); },
    getVoices() { return []; }, addEventListener() {}, pause() {}, resume() {}, speaking: false
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: U, configurable: true });
};

(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 900));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(FAKE_TTS);
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(String(e)));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('hokagoEigo.state') || '{}'));

    await p.goto(BASE);
    await p.waitForSelector('.ep-card');
    ok(await p.locator('.rec .ep-card').first().innerText().then(t => t.includes('新しい会話') && t.includes('ギター')), 'ホーム：最初のおすすめはギターの会話');
    const total = JSON.parse(fs.readFileSync(path.join(APP, 'content', 'catalog.json'), 'utf8')).episodes.length;
    ok(await p.locator('.ep-list .ep-card.locked').count() === total - 1, 'ホーム：最初の一本以外は条件つきで待機');

    // ---- 初回：聞き流し ----
    await p.click('.rec [data-ep="e01-guitar"]');
    await p.waitForSelector('#line-l1');
    await p.click('[data-act="toggle"]');
    await p.waitForSelector('#line-l2.cur', { timeout: 5000 });
    ok(true, '連続再生：2行目に字幕が進む');
    await p.waitForSelector('.endcard', { timeout: 15000 });
    ok(await p.locator('.endcard').innerText().then(t => t.includes('一緒にやっていいか聞けた')), '会話の終わり：今日できたことを表示');
    let s = await state();
    ok(s.items.can_permission && s.items.can_permission.due === s.items.can_permission.introDay + 1, '復習：Can I の次の出番は翌日');
    const spoken = await p.evaluate(() => window.__spoken.slice());
    ok(['Do you play the guitar?', 'Yes, I do.', 'Can I play with you?', 'Sure! Let\'s play together.'].every(t => spoken.includes(t)), '4つの台詞をすべて再生');

    // ---- わからない → ヒント → この台詞から続ける ----
    await p.click('#line-l3 [data-act="help"]');
    await p.waitForSelector('.sheet');
    const sheet = await p.locator('.sheet').innerText();
    ok(sheet.includes('Can I') && sheet.includes('play with you?') && sheet.includes('だれが動く'), 'ヒント：意味のまとまりと Can I / Can you の比較');
    ok(await p.locator('.scene [data-obj="mio"].lit').count() === 1, 'ヒント：you が指すミオを絵の中で光らせる');
    await p.evaluate(() => { window.__spoken.length = 0; });
    await p.click('[data-act="help-resume"][data-i="2"]');
    await p.waitForSelector('#line-l3.cur', { timeout: 3000 });
    await p.waitForSelector('#line-l4.cur', { timeout: 5000 });
    const sp2 = await p.evaluate(() => window.__spoken.slice());
    ok(sp2[0] === 'Can I play with you?' && !sp2.includes('Do you play the guitar?'), '一文復帰：ヒントを閉じると指定の台詞から再開');
    await p.waitForSelector('.endcard', { timeout: 15000 });
    s = await state();
    ok(s.episodes['e01-guitar'].hints.includes('l3'), '記録：ヒントを使った台詞を記録');

    // ---- 一文戻る・字幕切替・速度 ----
    await p.click('[data-act="subs"]');
    ok(await p.locator('#line-l1 .ja').count() === 1, '字幕：英＋日に切り替え');
    await p.click('[data-act="subs"]');
    ok(await p.locator('#line-l1 .hidden-en').count() === 1, '字幕：なし（タップで表示）');
    await p.click('[data-act="subs"]');
    await p.click('[data-act="rate"]');
    ok(await p.evaluate(() => JSON.parse(localStorage.getItem('hokagoEigo.state')).settings.rate) === 0.8, '速度：ゆっくりに変更して保存');
    await p.click('[data-act="rate"]');

    // ---- 参加モード ----
    await p.click('.modebar [data-mode="talk"]');
    await p.click('[data-act="toggle"]');
    await p.waitForSelector('.choices [data-act="pick"]', { timeout: 8000 });
    ok(true, '参加：あなたの番で止まり、選択肢が出る');
    await p.click('[data-act="pick"][data-i="1"]');
    await p.waitForFunction(() => document.querySelector('.choices')?.innerText.includes('I play the guitar!'), null, { timeout: 5000 });
    await p.waitForSelector('.choices [data-act="pick"]', { timeout: 5000 });
    ok(true, '参加：別の台詞を選ぶと相手が応じ、もう一度選べる');
    await p.click('[data-act="pick"][data-i="0"]');
    await p.waitForSelector('.endcard', { timeout: 15000 });
    s = await state();
    ok(s.flags.askedPlay != null && s.episodes['e01-guitar'].interact.target, '参加：一緒に弾いていいか聞けた（フラグ）');

    // ---- 小窓 ----
    await p.waitForSelector('#mio .mio-badge');
    ok(true, '小窓：ミオが話しかけたそう（!）');
    await p.click('#mio .mio-face');
    await p.waitForSelector('[data-act="mio-pick"]', { timeout: 5000 });
    ok(await p.locator('.mio-log').innerText().then(t => t.includes('That was fun!')), '小窓：ミオから話しかける');
    await p.click('[data-act="mio-help"]');
    await p.click('[data-act="mio-pick"][data-i="0"]');
    await p.waitForFunction(() => document.querySelector('.mio-log')?.innerText.includes('Anytime'), null, { timeout: 5000 });
    s = await state();
    ok(s.aff.points === 1, '好感度：ヒントを使っても一往復で +1 (' + JSON.stringify(s.aff) + ')');
    await p.click('[data-act="mio-close"]');

    // 同じ会話をもう一度聞いても好感度は変わらない
    await p.click('.modebar [data-mode="listen"]');
    await p.click('[data-act="toggle"]');
    await p.waitForSelector('.endcard', { timeout: 15000 });
    s = await state();
    ok(s.aff.points === 1, '好感度：再生回数とは独立');

    // ---- 2本目 ----
    await p.goto(BASE + '#/');
    await p.waitForSelector('.rec .ep-card');
    ok(await p.locator('.rec .ep-card').first().innerText().then(t => t.includes('この曲')), 'ホーム：次は「この曲、聞いて」');
    await p.click('.rec [data-ep="e02-song"]');
    await p.click('#line-l3 [data-act="help"]');
    await p.click('[data-act="omake"]');
    ok(await p.locator('.sheet').innerText().then(t => t.includes('SVOC') && t.includes('SVOO')), 'オマケ：文型の関係を表示');
    await p.click('.sheet [data-act="help-resume"][data-i="2"]');
    await p.waitForSelector('.endcard', { timeout: 15000 });
    await p.click('#mio .mio-face');
    await p.waitForSelector('[data-act="mio-pick"]', { timeout: 5000 });
    await p.click('[data-act="mio-pick"][data-i="0"]');
    await p.waitForFunction(() => document.querySelector('.mio-log')?.innerText.includes('makes me happy'), null, { timeout: 5000 });
    await p.click('[data-act="mio-close"]');
    s = await state();
    ok(s.aff.points === 2, '好感度：2');

    // ---- 次の利用日 ----
    await p.goto(BASE + '#/');
    await p.waitForSelector('.rec .ep-card');
    ok(await p.locator('.rec').innerText().then(t => !t.includes('復習') && t.includes('次の利用日に出てきます')), '同じ日には別場面はまだ出ない（次の利用日の予告）');
    await p.goto(BASE + '#/log');
    await p.click('[data-act="day"][data-n="1"]');
    await p.goto(BASE + '#/');
    await p.waitForSelector('.rec .ep-card');
    const recTxt = await p.locator('.rec').innerText();
    ok(recTxt.includes('復習：Can I ～?（別の場面）') && recTxt.includes('録音'), '翌日：Can I が別場面（録音）で再登場');
    await p.waitForSelector('#mio .mio-badge');
    await p.click('#mio .mio-face');
    await p.waitForSelector('[data-act="mio-pick"]', { timeout: 5000 });
    ok(await p.locator('.mio-log').innerText().then(t => t.includes("Let's play guitar together after school.")), '翌日：ミオから放課後の誘い');
    await p.click('[data-act="mio-pick"][data-i="0"]');
    await p.waitForFunction(() => document.querySelector('.mio-log')?.innerText.includes('music room'), null, { timeout: 5000 });
    await p.click('[data-act="mio-close"]');

    await p.click('.rec [data-ep="e03-recording"]');
    await p.click('[data-act="toggle"]');
    await p.waitForSelector('.endcard', { timeout: 15000 });
    await p.click('[data-act="check-open"]');
    await p.click('[data-act="check-ans"][data-i="0"]');
    s = await state();
    ok(s.items.can_permission.ctxOk === 1 && s.items.can_permission.stage === 1, '別場面：意味がとれた（記録・次の段階へ）');
    ok(s.items.can_permission.due === s.items.can_permission.introDay + 1 + 3, '復習：次の出番は3日後');

    // ---- マップ ----
    await p.goto(BASE + '#/map');
    await p.waitForSelector('.g-row');
    ok(await p.locator('main').innerText().then(t => t.includes('助動詞 can') && t.includes('関係代名詞') && t.includes('未収録')), 'マップ：中学の範囲を収録・未収録つきで表示');
    await p.click('[data-act="item"][data-item="can_permission"]');
    const it = await p.locator('.sheet').innerText();
    ok(it.includes('Can I play with you?') && it.includes('Can I listen to it?') && it.includes('Can I open the window?'), 'マップ：表現から収録会話へ');
    await p.click('[data-act="goto-line"][data-ep="e03-recording"]');
    await p.waitForSelector('#line-l2.cur');
    ok(true, 'マップ：会話の該当行へ移動');
    await p.goto(BASE + '#/map?tab=cando');
    ok(await p.locator('main').innerText().then(t => t.includes('頼む、誘う、予定を決める')), 'マップ：できることから探す');

    // ---- 画面を離れて戻る ----
    await p.goto(BASE + '#/ep/e01-guitar');
    await p.click('[data-act="toggle"]');
    await p.waitForSelector('#line-l2.cur', { timeout: 5000 });
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForSelector('.banner');
    ok(await p.locator('.banner').innerText().then(t => t.includes('画面を離れた')), '画面を離れると止まり、続きの案内を出す');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); });
    await p.click('[data-act="resume"]');
    await p.waitForSelector('.endcard', { timeout: 15000 });
    ok(true, '続きから再生して最後まで');

    // ---- 収録音声（MediaTrack）----
    let tone = null;
    try {
      const out = fs.mkdtempSync(path.join(os.tmpdir(), 'hke-'));
      execFileSync('python3', [path.join(APP, 'tools', 'build_audio.py'), 'e01-guitar', '--engine', 'tone', '--out', out], { stdio: 'ignore' });
      tone = { mp3: fs.readFileSync(path.join(out, 'e01-guitar.mp3')), audio: JSON.parse(fs.readFileSync(path.join(out, 'e01-guitar.json'))) };
    } catch (e) { console.log('SKIP 収録音声の確認（ffmpeg がありません）'); }
    if (tone) {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push(String(e)));
      await p2.route('**/content/episodes/e01-guitar.json', async route => {
        const r = await route.fetch(); const j = await r.json(); j.audio = tone.audio;
        route.fulfill({ response: r, body: JSON.stringify(j), headers: { 'content-type': 'application/json' } });
      });
      await p2.route('**/audio/e01-guitar.mp3', route => route.fulfill({ status: 200, body: tone.mp3, headers: { 'content-type': 'audio/mpeg' } }));
      await p2.goto(BASE + '#/ep/e01-guitar');
      await p2.waitForSelector('#line-l1');
      await p2.evaluate(() => { window.__spoken.length = 0; });
      await p2.click('[data-act="toggle"]');
      await p2.waitForSelector('#line-l2.cur', { timeout: 6000 });
      ok(true, '収録音声：再生位置に合わせて字幕が進む');
      await p2.waitForSelector('.endcard', { timeout: 20000 });
      ok(await p2.evaluate(() => window.__spoken.length === 0), '収録音声：合成音声を使わずに最後まで');
      // 一文だけ：区間の終わりで止まる
      await p2.click('#line-l3 [data-act="line-play"]');
      await p2.waitForFunction(() => document.querySelector('#ctrl')?.innerText.includes('止める'), null, { timeout: 3000 });
      await p2.waitForFunction(() => !document.querySelector('#ctrl')?.innerText.includes('止める'), null, { timeout: 8000 });
      const cur = await p2.locator('.line.cur').getAttribute('id');
      ok(cur === 'line-l3', '収録音声：一文だけ再生して次の台詞へ進まない');
      // 再生拒否 → 同じ位置から再開ボタン
      await p2.evaluate(() => { const orig = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { HTMLMediaElement.prototype.play = orig; return Promise.reject(new DOMException('blocked', 'NotAllowedError')); }; });
      await p2.click('[data-act="toggle"]');
      await p2.waitForSelector('.banner', { timeout: 4000 });
      ok(await p2.locator('.banner').innerText().then(x => x.includes('同じ台詞から')), '再生を拒否されたら、同じ台詞から再開するボタン');
      await p2.click('[data-act="resume"]');
      await p2.waitForSelector('.endcard', { timeout: 20000 });
      ok(true, '再開して最後まで');
      // 通信失敗
      // 再生の途中で読めなくなった場合：同じ台詞から再開／合成音声で続ける
      await p2.evaluate(() => { const orig = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { HTMLMediaElement.prototype.play = orig; return Promise.reject(new DOMException('net', 'NotSupportedError')); }; });
      await p2.click('[data-act="toggle"]');
      await p2.waitForSelector('.banner', { timeout: 4000 });
      ok(await p2.locator('[data-act="to-tts"]').count() === 1, '通信失敗（再生中）：同じ台詞から再開／合成音声で続けるボタン');
      await p2.click('[data-act="to-tts"]');
      await p2.waitForSelector('.endcard', { timeout: 15000 });
      ok(await p2.evaluate(() => window.__spoken.length >= 4), '通信失敗（再生中）：合成音声で最後まで');
      await p2.evaluate(() => { const s = JSON.parse(localStorage.getItem('hokagoEigo.state')); s.settings.voice = 'auto'; localStorage.setItem('hokagoEigo.state', JSON.stringify(s)); });
      await p2.close();
      const ctx3 = await browser.newContext();
      await ctx3.addInitScript(FAKE_TTS);
      const p3 = await ctx3.newPage();
      await p3.route('**/content/episodes/e01-guitar.json', async route => {
        const r = await route.fetch(); const j = await r.json(); j.audio = tone.audio;
        route.fulfill({ response: r, body: JSON.stringify(j), headers: { 'content-type': 'application/json' } });
      });
      await p3.route('**/audio/e01-guitar.mp3', route => route.abort());
      await p3.goto(BASE + '#/ep/e01-guitar');
      await p3.waitForSelector('#line-l1');
      await p3.waitForTimeout(500);
      await p3.click('[data-act="toggle"]');
      await p3.waitForSelector('.toast', { timeout: 3000 });
      ok(await p3.locator('.toast').innerText().then(t => t.includes('合成音声')), '通信失敗（読み込み前）：合成音声に切り替えたと知らせる');
      await p3.waitForSelector('.endcard', { timeout: 15000 });
      ok(await p3.evaluate(() => window.__spoken.length >= 4), '通信失敗：合成音声で最後まで');
      await ctx3.close();
    }

    ok(errors.length === 0, 'コンソールにエラーなし' + (errors.length ? '：' + errors.join(' | ') : ''));
  } catch (e) {
    fail++; console.log('FAIL 例外', e.message);
  } finally {
    await browser.close();
    srv.kill();
  }
  console.log(`PASS ${pass} / FAIL ${fail}`);
  process.exit(fail ? 1 : 0);
})();
