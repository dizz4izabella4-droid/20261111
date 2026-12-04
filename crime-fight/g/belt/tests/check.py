# ベルトスクロール（crime-fight/g/belt/）の確認：敵の掴み・空中コンボ・リレー・遊び方の案内・戻るの二度押し・掴みの音と振動・自動で遊んだ結果の再生が一致するか・ページのエラー
# リポジトリ直下で：THREE_DIR=.../node_modules/three/ python3 crime-fight/g/belt/tests/check.py
# サーバーは立てず、Playwright がリポジトリのファイルをそのまま返す（CDN に出られない環境用）
import mimetypes, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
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
  CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; ok('始めに遊び方の案内が出る', !!BELT.hud.card && BELT.hud.card.lines.length >= 4);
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
EXTRA2 = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT;
  function setup() { CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; BELT.sim.spawn(w, 'thug', 1); BELT.sim.spawn(w, 'thug', -1); const es = w.en.filter(x => x.alive); w.st.trig = 99;
    es.forEach((e, i) => { e.entered = true; e.f.x = w.st.cx + (i ? -1.5 : 1.5); e.ai.st = 'retreat'; e.ai.t = -9999; e.f.hp = e.hpMax = 100; }); return { w, es }; }
  const go = (w, es, a, b) => { es.forEach(e => { e.ai.st = 'retreat'; e.ai.t = -9999; }); BELT.sim.step(w, [a || 0, b || 0]); };
  { const { w, es } = setup(); const hp = w.pl.map(p => p.f.hp); go(w, es, B.SP, 0); for (let i = 0; i < 10; i++) go(w, es); go(w, es, 0, B.SP); go(w, es);
    ok('2人で必殺→合体技', es.every(e => e.f.hp === 70) && w.pl.every((p, i) => p.f.hp === hp[i] - 12), { en: es.map(e => e.f.hp), pl: w.pl.map(p => p.f.hp) }); }
  { const { w, es } = setup(); go(w, es, B.SP, 0); for (let i = 0; i < 50; i++) go(w, es); go(w, es, 0, B.SP); go(w, es); ok('押すのがずれると出ない', es.every(e => e.f.hp === 100)); }
  return out; }"""
EXTRA1 = r"""async () => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  { CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; BELT.sim.spawn(w, 'boss', 1); const e = w.st.boss, p = w.pl[0]; w.st.trig = 99; e.entered = true; e.f.x = p.f.x + 1.6; e.lane = p.lane; const spd = e.f.ST.spd;
    e.f.hp = e.hpMax * .49; BELT.sim.step(w, [0]); ok('ボス：体力が半分で怒る（速くなり仲間を呼ぶ）', e.rage && e.f.ST.spd > spd && w.st.queue.length === 2, { q: w.st.queue.length });
    const quake = jump => { w.st.queue.length = 0; p.f.state = 'idle'; p.f.y = 0; p.f.vy = 0; p.f.inv = 0; p.f.hp = 100; p.f.atk = null; w.hitstop = 0; e.f.x = p.f.x + 1.4; e.lane = (p.lane + 1) % 3; e.f.atk = null; e.f.state = 'idle'; e.f.inv = 0; e.f.facing = -1; e.f.startAtk(BELT.MV.b_quake); e.ai.st = 'attack'; e.ai.t = 5;
      for (let i = 0; i < 70; i++) BELT.sim.step(w, [jump && i >= 34 && i < 38 ? BELT.BIT.U : 0]); return 100 - p.f.hp; };
    const a = quake(false); const b = quake(true); ok('地ならし：別ラインでも当たる', a > 0, { dmg: a }); ok('地ならし：跳べばよける', b === 0, { dmg: b }); }
  // 浮いたまま倒れる → とどめの演出（ボスと、区切りの最後の1体）
  const kill = (kind) => { CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; BELT.sim.spawn(w, kind, 1); const e = w.en.find(x => x.alive); w.st.trig = 99; e.entered = true; e.f.x = w.st.cx + .5;
    w.st.lock = { x: w.st.cx, f: w.frame }; w.st.act = { tr: { lock: true, boss: kind === 'boss', waves: [{}] }, wave: 1, started: true };
    e.f.hp = 0; e.f.state = 'ko'; e.f.air = true; e.f.y = .8; e.f.vy = 2; w.ev.length = 0; BELT.sim.step(w, [0]); const got = w.ev.find(v => v.t === 'finish'); BELT.view.frame(0); return { w, e, got }; };
  { const r = kill('thug'); ok('区切りの最後の1体でとどめの演出', !!r.got && !r.got.boss && BELT.view.slow); }
  { const r = kill('boss'); ok('ボスのとどめで寄ってゆっくりになる', !!r.got && r.got.boss && BELT.view.slow); BELT.view.frame(.5); const z = CF_CORE.cam.zoom; BELT.view.frame(3); ok('演出のあと元の画面に戻る', z > 1.2 && !BELT.view.slow && CF_CORE.cam.zoom === 1, { z: +z.toFixed(2) });
    for (let i = 0; i < 200; i++) BELT.sim.step(r.w, [0]); ok('浮いて倒れたボスも撃破点が入り、床まで落ちる', r.w.st.clear && r.w.score.kills === 1 && r.w.score.pts >= 5000 && r.e.f.y < .01, { kills: r.w.score.kills, pts: r.w.score.pts, y: +r.e.f.y.toFixed(2) }); }
  { localStorage.removeItem('crimeFight.beltBest'); CF_BELT.restart(1); const w = CF_BELT.world; w.st.clear = true; w.score.pts = 12345; w.score.frames = 60 * 150; w.score.maxCombo = 20; CF_BELT.showResult();
    const t = document.getElementById('beltMenu').textContent, best = JSON.parse(localStorage.getItem('crimeFight.beltBest'));
    ok('結果にランクと最高得点が出て残る', /ランクS/.test(t) && /更新/.test(t) && best['1'].pts === 12345 && best['1'].rank === 'S', best);
    CF_BELT.restart(1); const v = CF_BELT.world; v.st.over = true; v.score.pts = 10; CF_BELT.showResult(); ok('低い結果では上書きしない', JSON.parse(localStorage.getItem('crimeFight.beltBest'))['1'].pts === 12345);
    localStorage.removeItem('crimeFight.beltBest'); CF_BELT.restart(1); }
  return out; }"""
EXTRA3 = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT;
  function setup() { CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; BELT.sim.spawn(w, 'thug', 1); const e = w.en.find(x => x.alive), p = w.pl[0];
    w.st.trig = 99; e.entered = true; e.lane = p.lane; e.f.x = p.f.x + .6; e.ai.st = 'retreat'; e.ai.t = -9999; e.f.hp = e.hpMax = 999; p.f.facing = 1; return { w, p, e }; }
  const calm = s => { s.e.ai.st = 'retreat'; s.e.ai.t = -9999; };
  { const s = setup(); const p0 = s.w.score.pts; s.e.cmax = 12; s.e.f.combo = 0; calm(s); BELT.sim.step(s.w, [0]); ok('12HITのコンボが終わるとボーナス', s.w.score.pts - p0 === 12 * 12 * 6, s.w.score.pts - p0); }
  { const s = setup(); s.e.alive = false; s.e.gone = true; const w = s.w; w.st.lock = { x: w.st.cx, f: w.frame - 600 }; w.st.hurt = false; w.st.act = { tr: { lock: true, waves: [] }, wave: 0, started: true };
    const p0 = w.score.pts; BELT.sim.step(w, [0]); ok('区切りクリアでタイムとノーダメージのボーナス', w.score.pts - p0 === 20 * 50 + 3000 && !w.st.lock, w.score.pts - p0); }
  const hitWith = hp => { const s = setup(); s.p.f.hp = hp; calm(s); BELT.sim.step(s.w, [B.S]); for (let i = 0; i < 20; i++) { calm(s); BELT.sim.step(s.w, [0]); } return 999 - s.e.f.hp; };
  { const a = hitWith(100), b = hitWith(20); ok('ピンチ（体力25以下）で攻撃力アップ', b > a, { normal: a, pinch: b }); }
  { CF_BELT.restart(3); const w = CF_BELT.world; for (let i = 0; i < 20000 && !w.st.over; i++) BELT.sim.step(w, [i % 240 < 120 ? B.R : 0]); CF_BELT.bot(true); // 歩くだけで、やられるまで
    const over = w.st.over; CF_BELT.cont(); ok('コンティニューで復活（体力満タン）', over && !w.st.over && !w.pl[0].down && w.pl[0].f.hp === 100 && w.score.cont === 1, { over, hp: w.pl[0].f.hp });
    for (let i = 0; i < 600; i++) BELT.sim.step(w, BELT.controls.sample(w)); CF_BELT.bot(false); ok('コンティニューを挟んでも再生が一致', CF_BELT.verify().ok); }
  { localStorage.removeItem('crimeFight.beltMedals'); localStorage.removeItem('crimeFight.beltBest'); CF_BELT.restart(1); const w = CF_BELT.world; w.st.clear = true; w.score.pts = 5000; w.score.maxCombo = 31; w.score.frames = 60 * 200; CF_BELT.showResult();
    const t = document.getElementById('beltMenu').textContent, md = JSON.parse(localStorage.getItem('crimeFight.beltMedals') || '{}'), best = JSON.parse(localStorage.getItem('crimeFight.beltBest'));
    ok('メダルが出て残る', /メダル：/.test(t) && md['30HIT'] && md['ノーダウン'] && !md['スピード'], Object.keys(md)); ok('自己ベストの一覧', best['1'].top.length === 1 && /自己ベスト/.test(t));
    localStorage.removeItem('crimeFight.beltMedals'); localStorage.removeItem('crimeFight.beltBest'); CF_BELT.restart(1); }
  return out; }"""
CPU = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  CF_BELT.restart(2); const w = CF_BELT.world; ok('CPUの相棒：2人で始まり、画面は1つ', CF_BELT.cpu && w.pl.length === 2 && w.cpu && !document.body.classList.contains('belt2'));
  CF_BELT.bot(true); let moved = 0; const x0 = w.pl[1].f.x;
  for (let i = 0; i < 60 * 300 && !w.st.clear && !w.st.over; i++) BELT.sim.step(w, (() => { const b = BELT.controls.sample(w); b[1] = undefined; return b; })().map((v, k) => v === undefined ? 0 : v));
  CF_BELT.bot(false); ok('（参考）自動プレイの結果', true, { clear: w.st.clear, over: w.st.over, kills: w.score.kills });
  CF_BELT.restart(4); const v = CF_BELT.world; v.quiet = true; v.pl[0].f.x += 0; for (let i = 0; i < 1200; i++) { BELT.sim.step(v, [0, 0].map((z, k) => k === 0 ? 0 : 0)); }
  ok('ページ側の入力で CPU が動く（2P の入力が空でない）', (() => { CF_BELT.restart(5); const u = CF_BELT.world; let n = 0; for (let i = 0; i < 400; i++) { const b = CF_BELT.inputs(); if (b[1]) n++; BELT.sim.step(u, b); } return n > 20; })());
  return out; }"""
HEAVY = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT;
  function setup(kind, n) { CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; w.st.trig = 99; w.items.length = 0; const p = w.pl[0]; p.f.facing = 1;
    const es = []; for (let i = 0; i < (n || 1); i++) { BELT.sim.spawn(w, 'thug', 1); }
    w.en.filter(x => x.alive).forEach((e, i) => { e.entered = true; e.lane = p.lane; e.f.x = p.f.x + (i === 1 ? -.8 : .8); e.f.facing = i === 1 ? 1 : -1; e.ai.st = 'retreat'; e.ai.t = -9999; e.f.hp = e.hpMax = 999; es.push(e); });
    if (kind) { const it = BELT.world.newItem(w, kind, p.f.x, p.lane); w.items.push(it); BELT.sim.step(w, [B.P]); BELT.sim.step(w, [0]); }
    return { w, p, es }; }
  const calm = s => s.es.forEach(e => { e.ai.st = 'retreat'; e.ai.t = -9999; });
  const run = (s, n, fn) => { for (let i = 0; i < n; i++) { calm(s); BELT.sim.step(s.w, [fn ? fn(i) : 0]); } };
  const kinds = ['bigChair', 'pillar', 'bench', 'roadSign', 'locker', 'drum', 'lumber'];
  { const got = kinds.map(k => { const s = setup(k); return s.p.hold && s.p.hold.kind === k; }); ok('でかい物を7種類とも拾える', got.every(Boolean), got); }
  for (const k of ['drum', 'lumber']) { const s = setup(k); const e = s.es[0]; run(s, 1, () => B.P); run(s, 70); const hit = 999 - e.f.hp >= 10 && s.p.hold && s.w.proj.length === 0; let n = 0; while (s.p.hold && n < 20) { e.f.x = s.p.f.x + .8; e.lane = s.p.lane; e.f.state = 'idle'; run(s, 1, () => B.P); run(s, 70); n++; } ok(BELT.ITEMS[k].name + '：投げずに殴り、何回か当てると壊れる', hit && !s.p.hold, { swings: n + 1 }); }
  { const s = setup('bench'); const e = s.es[0]; const x0 = e.f.x; run(s, 1, () => B.P); run(s, 70); ok('ぶん回しで敵が吹き飛ぶ（ガードも崩す）', 999 - e.f.hp >= 14 && Math.abs(e.f.x - x0) > .8, { dmg: 999 - e.f.hp, dx: +(e.f.x - x0).toFixed(2) }); }
  { const s = setup('pillar'); const e = s.es[0]; const seen = []; for (let i = 0; i < 120; i++) { calm(s); e.f.x = s.p.f.x + .8; e.f.y = Math.min(e.f.y, .6); BELT.sim.step(s.w, [i % 6 === 0 ? B.P : 0]); const a = s.p.f.atk; if (a && !seen.includes(a.def.name)) seen.push(a.def.name); }
    ok('攻撃を続けて3段（ぶん回し→振り戻し→叩きつけ）', ['ぶん回し', '振り戻し', '叩きつけ'].every(n => seen.includes(n)), seen); }
  { const s = setup('locker', 2); const [a, b] = s.es; const other = (s.p.lane + 1) % 3; a.lane = other; const d0 = s.p.hold.dur; run(s, 1, () => B.SP); run(s, 60);
    ok('必殺で大回転：前・後ろ・別のラインにも当たる', a.f.hp < 999 && b.f.hp < 999, { front: 999 - a.f.hp, back: 999 - b.f.hp }); ok('大回転は耐久を2つ使う', s.p.hold === null || s.p.hold.dur === d0 - 2, s.p.hold && s.p.hold.dur); }
  { const s = setup('roadSign'); const e = s.es[0]; e.f.x = s.p.f.x + 2.5; run(s, 1, () => B.D | B.P); run(s, 90); ok('↓＋攻撃で投げる', !s.p.hold && e.f.hp < 999, { dmg: 999 - e.f.hp }); }
  { const walk = k => { const s = setup(k, 0); const x = s.p.f.x; run(s, 40, () => B.R); return s.p.f.x - x; }; const a = walk(null), b = walk('bench'); ok('でかい物を持つと歩きが遅い', b < a * .85 && b > 0, { empty: +a.toFixed(2), bench: +b.toFixed(2) }); }
  { const s = setup('bigChair'); const e = s.es[0]; e.ai.st = 'attack'; e.ai.t = 5; e.f.facing = -1; e.f.startAtk(BELT.MV.e_heavy); for (let i = 0; i < 60; i++) BELT.sim.step(s.w, [0]); ok('倒されると落とし、また拾える', !s.p.hold && s.w.items.some(x => x.kind === 'bigChair'), { st: s.p.f.state }); }
  { const s = setup('golf'); const e = s.es[0]; const seen = []; for (let i = 0; i < 60; i++) { calm(s); BELT.sim.step(s.w, [i % 5 === 0 ? B.P : 0]); const a = s.p.f.atk; if (a && !seen.includes(a.def.name)) seen.push(a.def.name); }
    ok('武器は当てたあともう一度攻撃で振り上げ（2段目）', seen.includes('ゴルフクラブ・振り上げ'), seen); }
  { const got = ['golf', 'umbrella', 'chain', 'pot'].map(k => { const s = setup(k); return !!s.p.hold; }); ok('新しい武器（ゴルフ・傘・鎖・植木鉢）', got.every(Boolean), got); }
  CF_BELT.restart(1); return out; }"""
STAGE2 = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT;
  CF_BELT.restart(1); { const w = CF_BELT.world; w.st.clear = true; w.score.pts = 7777; w.pl[0].f.hp = 33; CF_BELT.next(); const v = CF_BELT.world;
    ok('クリア後に次のステージへ（点と体力を持ち越す）', CF_BELT.stageNo === 1 && v.stage.name === '港の倉庫' && v.score.pts === 7777 && v.pl[0].f.hp === 40, { st: CF_BELT.stageNo, pts: v.score.pts, hp: v.pl[0].f.hp }); }
  const one = (kind) => { CF_BELT.goStage(1, 2); const w = CF_BELT.world; w.quiet = false; w.st.trig = 99; BELT.sim.spawn(w, kind, 1); const e = w.en.find(x => x.alive); e.entered = true; e.lane = w.pl[0].lane; return { w, e, p: w.pl[0] }; };
  { const ks = ['knife', 'charger', 'boss2'].map(k => { const s = one(k); return s.e.kind === k && s.e.alive && (k !== 'boss2' || s.w.st.boss === s.e); }); ok('新しい敵（ナイフ使い・突進男・組長）が出る', ks.every(Boolean), ks); }
  { const s = one('charger'); s.w.items.length = 0; /* 近くの角材を拾いに行かないように */ s.e.f.x = s.p.f.x + 3; s.e.f.facing = -1; let rush = false; for (let i = 0; i < 900 && !rush; i++) { BELT.sim.step(s.w, [0]); if (s.e.f.atk && s.e.f.atk.def.name === '突進') rush = true; } ok('突進男が遠くから突進してくる', rush); }
  { const s = one('thug'); s.e.f.x = s.p.f.x + 3.6; s.p.f.x -= 0; s.w.items.push(BELT.world.newItem(s.w, 'pipe', s.p.f.x + 2.8, s.e.lane)); let got = false;
    for (let i = 0; i < 300 && !got; i++) { BELT.sim.step(s.w, [0]); if (s.e.hold) got = true; } ok('敵が落ちている武器を拾う', got);
    let used = false; for (let i = 0; i < 900 && !used; i++) { BELT.sim.step(s.w, [0]); if (s.e.f.atk && s.e.f.atk.def.name.startsWith('鉄パイプ')) used = true; } ok('拾った武器で殴ってくる', used);
    s.e.f.hp = 1; s.e.f.inv = 0; s.e.f.x = s.p.f.x + .6; s.e.lane = s.p.lane; s.e.ai.st = 'retreat'; s.e.ai.t = -9999; s.p.f.facing = 1; s.p.f.state = 'idle'; s.p.f.atk = null; for (let i = 0; i < 60; i++) { BELT.sim.step(s.w, [i % 8 === 0 ? B.S : 0]); }
    ok('倒すと武器を落とす', !s.e.hold && s.w.items.some(i => i.kind === 'pipe'), { st: s.e.f.state }); }
  { const dm = d => { localStorage.setItem('crimeFight.beltDiff', String(d)); const s = one('thug'); s.e.f.x = s.p.f.x + .7; s.e.f.facing = -1; s.e.ai.st = 'attack'; s.e.ai.t = 5; s.e.f.startAtk(BELT.MV.e_swing); s.p.f.facing = 1;
      for (let i = 0; i < 60; i++) { s.e.ai.st = 'attack'; BELT.sim.step(s.w, [0]); } return 100 - s.p.f.hp; };
    const r = [0, 1, 2].map(dm); localStorage.removeItem('crimeFight.beltDiff'); ok('難しさで受けるダメージが変わる', r[0] < r[1] && r[1] < r[2], r); }
  { CF_BELT.goStage(1, 3); const w = CF_BELT.world; CF_BELT.bot(true); for (let i = 0; i < 60 * 240 && !w.st.clear && !w.st.over; i++) BELT.sim.step(w, CF_BELT.inputs()); CF_BELT.bot(false);
    ok('（参考）ステージ2を自動で遊んだ結果', true, { clear: w.st.clear, over: w.st.over, kills: w.score.kills, x: Math.round(w.st.cx) }); ok('ステージ2も再生が一致', CF_BELT.verify().ok); }
  CF_BELT.restart(1); return out; }"""
GG = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT;
  function setup(kind) { CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; w.st.trig = 99; w.items.length = 0; BELT.sim.spawn(w, kind || 'thug', 1); const e = w.en.find(x => x.alive), p = w.pl[0];
    e.entered = true; e.lane = p.lane; e.f.x = p.f.x + .6; e.f.facing = -1; e.ai.st = 'retreat'; e.ai.t = -9999; e.f.hp = e.hpMax = 999; p.f.facing = 1; return { w, p, e }; }
  const calm = s => { if (s.e.ai.st !== 'attack') { s.e.ai.st = 'retreat'; s.e.ai.t = -9999; } };
  const evs = (s, n, fn) => { const got = []; for (let i = 0; i < n; i++) { calm(s); s.w.ev.length = 0; BELT.sim.step(s.w, [fn ? fn(i) : 0]); got.push(...s.w.ev.map(v => v.t)); } return got; };
  { const s = setup(); s.e.ai.st = 'attack'; s.e.ai.t = 5; s.e.f.startAtk(BELT.MV.e_swing); const got = evs(s, 30, i => i === 0 ? B.P : 0); ok('振りかぶり中の敵を殴ると COUNTER', got.includes('counter')); }
  { const s = setup(); s.w.st.lock = { x: s.w.st.cx, f: s.w.frame }; const R = BELT.sim.arena(s.w)[1]; s.e.f.x = R - .3; s.p.f.x = R - 1.2; s.e.f.state = 'down'; s.e.f.air = true; s.e.f.y = .6; s.e.f.vx = 5; s.e.f.vy = 1; s.e.fly = { by: s.p.id, t: 40, hit: [] };
    const got = evs(s, 12); ok('吹き飛んだ敵が画面の端に張り付く（WALL STICK）', got.includes('wallStick') && s.e.wallT > 0, { wallT: s.e.wallT });
    const pts = s.w.score.pts; s.p.f.x = s.e.f.x - .7; s.p.f.state = 'idle'; s.p.f.atk = null; s.p.f.facing = 1; const got2 = evs(s, 30, i => i === 0 ? B.S : 0);
    ok('張り付いた敵を叩くと WALL BREAK（点・ポジティブボーナス）', got2.includes('wallBreak') && s.w.posT > 0 && s.w.score.pts - pts >= 2000, { posT: s.w.posT, pts: s.w.score.pts - pts }); }
  { const s = setup(); s.e.f.hp = s.e.hpMax = 60; s.p.f.tension = 100; const got = evs(s, 70, i => i === 0 ? (B.SP | B.RC) : 0);
    ok('テンション100で 必殺＋RC＝一撃必殺（DESTROYED）', got.includes('ik') && s.e.f.state === 'ko' && s.p.f.tension === 0, { st: s.e.f.state, t: s.p.f.tension }); }
  { const s = setup(); s.e.f.hp = s.e.hpMax = 60; s.p.f.tension = 60; const got = evs(s, 70, i => i === 0 ? (B.SP | B.RC) : 0); ok('テンションが足りないと一撃必殺は出ない', !got.includes('ikStart') && s.e.f.hp > 0); }
  { const s = setup('boss'); s.p.f.tension = 100; const hp = s.e.f.hp; evs(s, 70, i => i === 0 ? (B.SP | B.RC) : 0); ok('ボスには一撃必殺で体力の25%', hp - s.e.f.hp === Math.round(s.e.hpMax * .25), { dmg: hp - s.e.f.hp }); }
  { const s = setup(); s.p.f.tension = 60; const got = evs(s, 40, i => i === 0 ? B.S : i === 6 ? B.RC : 0); ok('当てたあと RC でロマンキャンセル（テンション50使う）', got.includes('rc') && s.p.f.tension < 20, { t: s.p.f.tension }); }
  CF_BELT.restart(1); return out; }"""
GG2 = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT;
  function setup() { CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; w.st.trig = 99; w.items.length = 0; BELT.sim.spawn(w, 'thug', 1); const e = w.en.find(x => x.alive), p = w.pl[0];
    e.entered = true; e.lane = p.lane; e.f.x = p.f.x + .6; e.f.facing = -1; e.ai.st = 'retreat'; e.ai.t = -9999; e.f.hp = e.hpMax = 999; p.f.facing = 1; return { w, p, e }; }
  const calm = s => { if (s.e.ai.st !== 'attack') { s.e.ai.st = 'retreat'; s.e.ai.t = -9999; } };
  const evs = (s, n, fn) => { const got = []; for (let i = 0; i < n; i++) { calm(s); s.w.ev.length = 0; BELT.sim.step(s.w, [fn ? fn(i) : 0]); got.push(...s.w.ev.map(v => v.t + (v.mortal ? ':m' : ''))); } return got; };
  const swing = s => { s.p.f.x = BELT.sim.arena(s.w)[0]; s.e.f.x = s.p.f.x + .7; s.e.ai.st = 'attack'; s.e.ai.t = 5; s.e.f.startAtk(BELT.MV.e_swing); };
  { const s = setup(); s.p.f.tension = 100; const got = evs(s, 10, i => i === 0 ? B.RC : 0); ok('テンション100で RC＝覚醒必殺技（止まってカットイン）', got.includes('super') && s.p.f.tension === 0, got.filter(x => x === 'super')); }
  { const s = setup(); s.w.dangerWait = 1; const got = evs(s, 2); ok('DANGER TIME が始まる', got.includes('danger') && s.w.dangerT > 0);
    swing(s); const got2 = evs(s, 30, i => i === 0 ? B.P : 0); ok('DANGER TIME 中のカウンターは MORTAL COUNTER', got2.includes('counter:m'), got2.filter(x => x.startsWith('counter'))); }
  { const s = setup(); swing(s); s.p.f.tension = 50; const got = evs(s, 45, i => B.L | (i > 20 ? B.P | B.K : 0)); ok('ガード中に P＋K でフォルトレスディフェンス（押し返す・テンションを使う）', got.includes('fd') && s.p.f.tension < 50, { t: +s.p.f.tension.toFixed(1) }); }
  { const s = setup(); swing(s); s.p.f.tension = 60; let st = ''; const got = evs(s, 50, i => { if (s.p.f.state === 'block' && !st) { st = 'b'; return B.R | B.HS; } return st ? 0 : B.L; });
    ok('ガード中に 前＋HS でデッドアングルアタック（テンション50）', got.includes('deadAngle') && s.p.f.tension <= 20, { t: +s.p.f.tension.toFixed(1) }); }
  { const s = setup(); s.w.st.lock = { x: s.w.st.cx, f: s.w.frame }; s.p.f.x = BELT.sim.arena(s.w)[1] - 1; s.p.f.tension = 40; const got = evs(s, 230, () => { s.e.f.x = s.p.f.x + 1.5; return B.L; }); ok('下がり続けると NEGATIVE PENALTY（テンション0）', got.includes('negative') && s.p.f.tension === 0); }
  CF_BELT.restart(1); return out; }"""
SWORD = r"""() => {
  const out = [], ok = (n, c, i) => out.push((c ? 'PASS ' : 'FAIL ') + n + (i === undefined ? '' : '  ' + JSON.stringify(i)));
  const B = BELT.BIT;
  function setup(dx) { CF_BELT.restart(1); const w = CF_BELT.world; w.quiet = false; w.st.trig = 99; w.items.length = 0; BELT.sim.spawn(w, 'thug', 1); const e = w.en.find(x => x.alive), p = w.pl[0];
    e.entered = true; e.lane = p.lane; e.f.x = p.f.x + (dx || 1.3); e.f.facing = -1; e.ai.st = 'retreat'; e.ai.t = -9999; e.f.hp = e.hpMax = 999; p.f.facing = 1; return { w, p, e }; }
  const calm = s => { s.e.ai.st = 'retreat'; s.e.ai.t = -9999; };
  const run = (s, n, fn) => { const names = []; for (let i = 0; i < n; i++) { calm(s); BELT.sim.step(s.w, [fn ? fn(i) : 0]); const a = s.p.f.atk; if (a && !names.includes(a.def.name + (a.def.wpn ? '(剣)' : ''))) names.push(a.def.name + (a.def.wpn ? '(剣)' : '')); } return names; };
  { const s = setup(); ok('始めから剣を持っている', s.p.hold && s.p.hold.kind === 'sword'); }
  { const s = setup(1.3); const n = run(s, 25, i => i === 0 ? B.S : 0); const d1 = 999 - s.e.f.hp;
    const t = setup(1.3); t.p.hold = null; run(t, 25, i => i === 0 ? B.S : 0); const d0 = 999 - t.e.f.hp; ok('剣の S は素手より遠くまで届く', d1 > 0 && d0 === 0 && n.some(x => x.includes('(剣)')), { sword: d1, bare: d0, n }); }
  { const s = setup(.6); const n = run(s, 20, i => i === 0 ? B.P : 0); ok('P は素手のまま', n.length && !n.some(x => x.includes('(剣)')), n); }
  { const s = setup(.7); run(s, 1, () => B.D | B.HS); let up = false; for (let i = 0; i < 40; i++) { calm(s); BELT.sim.step(s.w, [B.D]); if (s.e.f.y > .3) up = true; } ok('剣の 2HS で浮かせられる', up); }
  { const s = setup(.7); const n = run(s, 40, i => i === 0 ? B.S : i === 10 ? B.HS : 0); ok('剣の技どうしもつながる（S→HS）', n.filter(x => x.includes('(剣)')).length >= 2, n); }
  { const s = setup(3); s.e.stopT = 9999; run(s, 1, () => B.P | B.K); run(s, 60); ok('P＋K で剣を投げて素手になる（当たる）', !s.p.hold && s.e.f.hp < 999, { dmg: 999 - s.e.f.hp });
    run(s, 120); const it = s.w.items.find(i => i.kind === 'sword'); ok('投げた剣は床に落ちて残る', !!it);
    if (it) { s.p.f.x = it.x; s.p.lane = it.lane; s.p.f.state = 'idle'; s.p.f.atk = null; run(s, 3, i => i === 0 ? B.P : 0); } ok('落ちた剣は攻撃で拾える', s.p.hold && s.p.hold.kind === 'sword'); }
  { const s = setup(3); s.w.items.push(BELT.world.newItem(s.w, 'pipe', s.p.f.x, s.p.lane)); run(s, 3, i => i === 0 ? (B.D | B.P) : 0);
    ok('↓＋P で足元の武器と持ち替え（剣はその場に置く）', s.p.hold && s.p.hold.kind === 'pipe' && s.w.items.some(i => i.kind === 'sword')); }
  { const s = setup(3); s.p.f.hp = 50; s.w.items.push(BELT.world.newItem(s.w, 'donut', s.p.f.x + .2, s.p.lane)); run(s, 5); ok('剣を持っていても回復は触れれば取れる', s.p.f.hp > 50 && s.p.hold.kind === 'sword', s.p.f.hp); }
  { const s = setup(.9); for (let i = 0; i < 60; i++) { calm(s); BELT.sim.step(s.w, [i % 6 === 0 ? B.S : 0]); } ok('剣は何度当てても壊れない', s.p.hold && s.p.hold.kind === 'sword'); }
  CF_BELT.restart(1); return out; }"""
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
    for players, scripts in (('p=1', [JS, JS3, EXTRA1, EXTRA3, HEAVY, GG, GG2, SWORD, REPLAY, JS5, JS6]), ('p=2', [JS2, JS4, EXTRA2, REPLAY, MUSIC]), ('cpu=1', [CPU, REPLAY]), ('p=1', [STAGE2])):
        ctx = browser.new_context(viewport={'width': 390, 'height': 780})
        for pattern in ('**/three.min.js', '**/GLTFLoader.js', 'http://localhost:8765/**'): ctx.route(pattern, serve)
        page = ctx.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'http://localhost:8765/crime-fight/g/index.html?mode=belt&seed=1&{players}')
        page.wait_for_function('window.CF_BELT && CF_BELT.world', timeout=120000); page.evaluate('() => CF_BELT.pause()')
        for js in scripts:
            page.evaluate('(on) => { BELT.TUNING.startSword = on; }', js in (SWORD, REPLAY)) # 剣：前からの確かめは素手で
            for line in page.evaluate(js): print(line, flush=True); results.append(line)
        ctx.close()
    browser.close()
results.append(('FAIL ' if errors else 'PASS ') + 'ページのエラー'); print(results[-1], errors[:3] or '')
ng = sum(r.startswith('FAIL') for r in results)
print(f'PASS {len(results) - ng} / FAIL {ng}'); sys.exit(1 if ng else 0)
