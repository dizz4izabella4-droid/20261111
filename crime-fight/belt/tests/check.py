# ベルトスクロール（crime-fight/belt/）の確認：敵の掴み・空中コンボ・リレー・遊び方の案内・戻るの二度押し・掴みの音と振動・自動で遊んだ結果の再生が一致するか・ページのエラー
# リポジトリ直下で：THREE_DIR=.../node_modules/three/ python3 crime-fight/belt/tests/check.py
# サーバーは立てず、Playwright がリポジトリのファイルをそのまま返す（CDN に出られない環境用）
import mimetypes, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
NM = os.environ.get('THREE_DIR', os.path.join(ROOT, 'node_modules/three/'))

JS = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT, W = () => CF_BELT.world;
  function setup(np, kind) { CF_BELT.restart(1); const w = W(); w.quiet = true; BELT.sim.spawn(w, kind || 'thug', 1); const e = w.en.find(x => x.alive), p = w.pl[0];
    w.st.trig = 99; e.entered = true; e.lane = p.lane; e.f.x = p.f.x + .6; e.f.facing = -1; e.ai.st = 'retreat'; e.ai.t = -9999; e.f.hp = e.hpMax = 999; p.f.facing = 1; return { w, p, e }; }
  const calm = e => { if (!e.grab) { e.ai.st = 'retreat'; e.ai.t = -9999; } };
  const step = (w, e, a, b) => { calm(e); BELT.sim.step(w, w.np === 2 ? [a || 0, b || 0] : [a || 0]); };
  const run = (w, e, n, fn) => { for (let i = 0; i < n; i++) { const r = fn ? fn(i) : [0, 0]; step(w, e, r[0], r[1]); } };
  const grab = (s, e, p) => { e.f.x = p.f.x + .7; e.ai.st = 'attack'; e.ai.t = 5; e.f.startAtk(BELT.MV.e_grab); };
  const doGrab = s => { grab(s, s.e, s.p); for (let i = 0; i < 40 && !s.e.grab; i++) BELT.sim.step(s.w, s.w.np === 2 ? [0, 0] : [0]); return !!s.e.grab; };
  { const s = setup(1); ok('掴みが成立する', doGrab(s) && s.p.f.state === 'thrown'); let t = 0, hp = s.p.f.hp; while (s.e.grab && t < 400) { step(s.w, s.e); t++; } ok('放っておくと投げられる', s.p.f.hp < hp, { frames: t, dmg: hp - s.p.f.hp }); }
  { const s = setup(1); doGrab(s); let t = 0, hp = s.p.f.hp; while (s.e.grab && t < 400) { step(s.w, s.e, t % 8 < 2 ? B.P : 0); t++; } ok('1人：連打で振りほどける', s.p.f.hp === hp && s.p.held === -1, { frames: t, state: s.p.f.state }); }
  { const s = setup(1); doGrab(s); let t = 0, hp = s.p.f.hp; while (s.e.grab && t < 400) { step(s.w, s.e, t % 30 < 2 ? B.P : 0); t++; } ok('1人：連打が遅いと投げられる（少し延びる）', s.p.f.hp < hp && t > 80, { frames: t }); }
  { const s = setup(1); s.e.f.x = s.p.f.x + .7; s.e.ai.st = 'attack'; s.e.ai.t = 5; s.e.f.startAtk(BELT.MV.e_grab); run(s.w, s.e, 1); for (let i = 0; i < 30; i++) BELT.sim.step(s.w, [i < 4 ? B.U : 0]); ok('ジャンプでかわせる', !s.e.grab && s.p.f.state !== 'thrown'); }
  for (const [btn, name, stops] of [['P', '弱(P)', false], ['S', '強(S)', true]]) { const s = setup(1); s.e.f.x = s.p.f.x + .7; s.e.ai.st = 'attack'; s.e.ai.t = 5; s.e.f.startAtk(BELT.MV.e_grab); const h0 = s.e.f.hp; for (let i = 0; i < 12; i++) BELT.sim.step(s.w, [i === 0 ? B[btn] : 0]); ok('掴みの構えに' + name + (stops ? '：止まる' : '：止まらない'), (s.e.f.state === 'hit') === stops && s.e.f.hp < h0, { st: s.e.f.state }); }
  { CF_BELT.restart(1); }
  return out; }"""
JS2 = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT, W = () => CF_BELT.world;
  function setup() { CF_BELT.restart(1); const w = W(); w.quiet = true; BELT.sim.spawn(w, 'thug', 1); const e = w.en.find(x => x.alive), p = w.pl[0], q = w.pl[1];
    w.st.trig = 99; e.entered = true; e.lane = p.lane; if (q) { q.lane = p.lane; q.f.x = p.f.x - .1; q.f.facing = 1; } e.f.x = p.f.x + .7; e.ai.st = 'attack'; e.ai.t = 5; e.f.hp = e.hpMax = 999; p.f.facing = 1; e.f.startAtk(BELT.MV.e_grab);
    for (let i = 0; i < 40 && !e.grab; i++) BELT.sim.step(w, [0, 0]); return { w, p, q, e }; }
  { const s = setup(); const hp = s.p.f.hp, got = !!s.e.grab; let t = 0; while (s.e.grab && t < 400) { const a = t % 6 < 2 ? B.P : 0, b = t >= 100 && t % 20 === 0 ? B.S : 0; BELT.sim.step(s.w, [a, b]); t++; } ok('2人：連打で耐えて、相方が殴ると放す', got && s.p.f.hp === hp && s.e.f.state !== 'bgrab', { frames: t, enemy: s.e.f.state }); }
  { const s = setup(); let t = 0; const hp = s.p.f.hp; while (s.e.grab && t < 400) { BELT.sim.step(s.w, [t % 4 < 2 ? B.P : 0, 0]); t++; } ok('2人：相方が来ないと、連打しても最後は投げられる', s.p.f.hp < hp && t <= 270, { frames: t }); }
  return out; }"""
JS3 = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT, W = () => CF_BELT.world;
  function setup() { CF_BELT.restart(1); const w = W(); w.quiet = true; BELT.sim.spawn(w, 'thug', 1); const e = w.en.find(x => x.alive), p = w.pl[0];
    w.st.trig = 99; e.entered = true; e.lane = p.lane; e.f.x = p.f.x + .6; e.ai.st = 'retreat'; e.ai.t = -9999; e.f.hp = e.hpMax = 999; p.f.facing = 1; return { w, p, e }; }
  const step = (s, a) => { s.e.ai.st = 'retreat'; s.e.ai.t = -9999; BELT.sim.step(s.w, [a || 0]); };
  const until = (s, c, a, n) => { for (let i = 0; i < (n || 60); i++) { step(s, a ? a(i) : 0); if (c()) return true; } return false; };
  const name = s => s.p.f.atk ? s.p.f.atk.def.name : '';
  { const s = setup(); step(s, B.D | B.HS); const up = until(s, () => s.e.f.y > .3, i => B.D); ok('2HSで浮く', up);
    let air = 0; until(s, () => s.e.f.state !== 'hit', () => { air++; return 0; }, 200); ok('浮いた敵が落ちるまでの時間', air > 40, { frames: air, after: s.e.f.state }); ok('空中で受け身を取らずダウンする', s.e.f.state === 'down', s.e.f.state); }
  { const s = setup(); step(s, B.D | B.HS); until(s, () => s.p.f.atk && s.p.f.atk.hitConfirm, () => B.D); const j = until(s, () => s.p.f.state === 'jump', () => B.U, 30); ok('当てたら↑でジャンプ', j);
    until(s, () => false, () => 0, 6); step(s, B.K); const hit = until(s, () => s.e.f.combo >= 2, () => 0, 30); ok('空中で追撃が当たる', hit, { combo: s.e.f.combo, y: +s.e.f.y.toFixed(2) }); }
  { const s = setup(); step(s, B.S); until(s, () => s.p.f.atk && s.p.f.atk.hitConfirm, () => 0); until(s, () => false, () => 0, 3); step(s, B.P); const back = until(s, () => name(s) === '5P', () => 0, 25); ok('S（強）から P（弱）へ戻ってつながる', back, name(s)); until(s, () => s.p.f.atk && s.p.f.atk.hitConfirm, () => 0); step(s, B.S); until(s, () => name(s) === '5S' && s.p.f.atk.hitConfirm, () => 0); step(s, B.P); const a0 = s.p.f.atk; const again = until(s, () => s.p.f.atk && s.p.f.atk !== a0 && name(s) === '5P', () => 0, 12); ok('使った弱い技へは2回戻れない（無限にならない）', !again, name(s)); }
  { const s = setup(); s.e.f.state = 'down'; s.e.f.air = true; s.e.f.y = .6; s.e.f.vy = 2; s.e.f.stun = 30; step(s, B.P); const h = until(s, () => s.e.f.state === 'hit', () => 0, 20); ok('吹き飛んで浮いている敵に追い打ちできる', h, s.e.f.state); }
  return out; }"""
JS4 = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; ok('始めに遊び方の案内が出る', !!BELT.hud.card && BELT.hud.card.lines.length === 3);
  BELT.sim.spawn(w, 'thug', 1); const e = w.en.find(x => x.alive), [p, q] = w.pl; w.st.trig = 99; e.entered = true; e.f.hp = e.hpMax = 999;
  q.lane = p.lane = e.lane; p.f.hp = q.f.hp = 50;
  const pts0 = w.score.pts; let relays = [];
  // 敵を浮かせた状態に保ち、2人が交互に当てる
  const hit = (a) => { e.ai.st = 'retreat'; e.ai.t = -9999; e.f.state = 'hit'; e.f.air = true; e.f.y = .9; e.f.vy = 0; e.f.vx = 0; e.f.stun = 40; e.f.inv = 0; e.f.x = a.f.x + .45; e.lane = a.lane;
    a.f.facing = 1; a.f.state = 'idle'; a.f.atk = null; a.chain = []; w.hitstop = 0;
    BELT.sim.step(w, [0, 0]); for (let i = 0; i < 20; i++) { w.ev.length = 0; const P = i === 0 ? BELT.BIT.P : 0; BELT.sim.step(w, a === p ? [P, 0] : [0, P]); for (const v of w.ev) if (v.t === 'relay') relays.push(v); e.f.y = .9; e.f.vy = 0; if (a.f.atk && a.f.atk.contact) break; } };
  const nrun = k => { for (let i = 0; i < k; i++) { const a = i % 2 ? q : p; a.f.x = w.st.cx; (a === p ? q : p).f.x = w.st.cx - 2; hit(a); } };
  nrun(4);
  ok('交互に当てるとリレーになる', relays.length >= 2 && relays[0].n === 1, relays.map(v => [v.n, v.pts, v.heal]));
  ok('リレーで得点と2人の体力回復', w.score.pts - pts0 >= 600 && p.f.hp > 50 && q.f.hp > 50, { pts: w.score.pts - pts0, hp: [p.f.hp, q.f.hp] });
  return out; }"""
JS5 = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; let snd = 0, vib = [];
  const g0 = BELT.sound.grab; BELT.sound.grab = x => { snd++; g0(x); }; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: v => (vib.push(v), true) });
  w.ev.push({ t: 'grab', pi: 0 }); BELT.view.frame(0); BELT.sound.grab = g0;
  ok('掴まれると専用の音と振動', snd === 1 && vib.length === 1, { snd, vib });
  const btn = document.getElementById('backBtn');
  btn.click(); ok('戻る：1回目は戻らない', CF_BELT.active && btn.textContent === 'もう一度で戻る', btn.textContent);
  return out; }"""
JS6 = r"""async () => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const btn = document.getElementById('backBtn');
  await new Promise(r => setTimeout(r, 2900)); ok('戻る：時間がたつと元に戻る', CF_BELT.active && btn.textContent === '‹ 戻る', btn.textContent);
  btn.click(); btn.click(); ok('戻る：続けて2回でタイトルへ', !CF_BELT.active && btn.textContent === '‹ 戻る' && !btn.style.background, document.body.className);
  return out; }"""
MUSIC = r"""async () => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const wait = ms => new Promise(r => setTimeout(r, ms)), M = CF_BELT.music, playing = () => !!M.el && !M.el.paused;
  const until = async c => { for (let i = 0; i < 60 && !c(); i++) await wait(250); return c(); };
  CF_BELT.restart(1); CF_CORE.audio(); if (CF_BELT.paused) CF_BELT.pause();
  ok('ベルトでBGMが鳴る', await until(() => playing() && M.el.currentTime > .2), M.el && { t: +M.el.currentTime.toFixed(2), len: Math.round(M.el.duration), loop: M.el.loop });
  CF_BELT.pause(); ok('ポーズでBGMが止まる', await until(() => !playing())); CF_BELT.pause(); ok('再開でまた鳴る', await until(playing));
  localStorage.setItem('crimeFight.bgm', '0'); ok('BGM OFF の設定に従う', await until(() => !playing())); localStorage.removeItem('crimeFight.bgm'); await until(playing);
  CF_BELT.back(); CF_BELT.back(); ok('タイトルへ戻るとBGMが止まる', !CF_BELT.active && !playing());
  return out; }"""
REPLAY = """() => { CF_BELT.restart(2); const w = CF_BELT.world; CF_BELT.bot(true);
  for (let i = 0; i < 3600 && !w.st.clear && !w.st.over; i++) BELT.sim.step(w, BELT.controls.sample(w));
  CF_BELT.bot(false); return [(CF_BELT.verify().ok ? 'PASS ' : 'FAIL ') + '同じ入力で再生して一致']; }"""

def serve(route):
    path = route.request.url.split('?')[0].replace('http://localhost:8765', '')
    f = ROOT + path + ('index.html' if path.endswith('/') else '')
    if f.endswith('three.min.js'): return route.fulfill(path=NM + 'build/three.min.js', content_type='application/javascript')
    if f.endswith('GLTFLoader.js'): return route.fulfill(path=NM + 'examples/js/loaders/GLTFLoader.js', content_type='application/javascript')
    if os.path.isfile(f): return route.fulfill(path=f, content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
    return route.fulfill(status=404, body='')

results, errors = [], []
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
    for players, scripts in ((1, [JS, JS3, REPLAY, JS5, JS6]), (2, [JS2, JS4, REPLAY, MUSIC])):
        ctx = browser.new_context(viewport={'width': 390, 'height': 780})
        for pattern in ('**/three.min.js', '**/GLTFLoader.js', 'http://localhost:8765/**'): ctx.route(pattern, serve)
        page = ctx.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'http://localhost:8765/crime-fight/index.html?mode=belt&seed=1&p={players}')
        page.wait_for_function('window.CF_BELT && CF_BELT.world', timeout=120000); page.evaluate('() => CF_BELT.pause()')
        for js in scripts:
            for line in page.evaluate(js): print(line, flush=True); results.append(line)
        ctx.close()
    browser.close()
results.append(('FAIL ' if errors else 'PASS ') + 'ページのエラー'); print(results[-1], errors[:3] or '')
ng = sum(r.startswith('FAIL') for r in results)
print(f'PASS {len(results) - ng} / FAIL {ng}'); sys.exit(1 if ng else 0)
