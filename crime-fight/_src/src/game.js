/* ===== 試合の進行・入力・CPU・演出・カメラ ===== */
const $ = id => document.getElementById(id);

/* ---------- 効果音 ---------- */
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function sfx(kind) {
  const a = AC; if (!a || a.state !== 'running') return; const t = a.currentTime, g = a.createGain(); g.gain.value = .5; g.connect(a.destination);
  const noise = (dur, f, q, vol) => { const b = a.createBuffer(1, a.sampleRate * dur | 0, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const s = a.createBufferSource(); s.buffer = b; const fl = a.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; const gg = a.createGain(); gg.gain.value = vol; s.connect(fl); fl.connect(gg); gg.connect(g); s.start(t); };
  const tone = (f1, f2, dur, vol, type) => { const o = a.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); const gg = a.createGain(); gg.gain.setValueAtTime(vol, t); gg.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(gg); gg.connect(g); o.start(t); o.stop(t + dur); };
  if (kind === 'hit') { noise(.12, 900, .8, .9); tone(160, 50, .16, .8); }
  else if (kind === 'heavy') { noise(.18, 600, .7, 1); tone(120, 35, .25, 1); }
  else if (kind === 'block') { noise(.06, 2600, 2, .5); tone(700, 400, .05, .15, 'square'); }
  else if (kind === 'swing') noise(.1, 1800, 1.2, .12);
  else if (kind === 'ko') { tone(90, 30, .7, 1); noise(.4, 400, .6, .6); }
  else if (kind === 'land') noise(.05, 300, 1, .15);
  else if (kind === 'rc') { tone(300, 1200, .25, .4, 'triangle'); noise(.3, 3000, 1, .3); }
  else if (kind === 'super') { tone(200, 900, .6, .5, 'sawtooth'); tone(100, 400, .6, .4); }
  else if (kind === 'beep') tone(880, 880, .08, .2, 'square');
  else if (kind === 'stamp') { tone(140, 60, .3, .9); noise(.15, 500, .8, .7); }
}

/* ---------- 入力（キーボード・タッチ・ゲームパッド。2回押しでダッシュ。P＋K同時押しで投げ） ---------- */
let VS2 = false; try { VS2 = localStorage.getItem('crimeFight.vs') === '2'; } catch (e) { } // 同じ端末で2人対戦
const KMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', KeyJ: 'P', KeyZ: 'P', KeyK: 'K', KeyX: 'K', KeyL: 'S', KeyC: 'S', KeyU: 'T', KeyB: 'T', Space: 'RC', Semicolon: 'RC', KeyV: 'RC', KeyI: 'A', KeyO: 'B', KeyP: 'C' };
// 2人対戦のとき：1P＝WASD＋F/G/H、T＝投げ、R＝RC、V/B/N＝必殺技 ／ 2P＝矢印＋J/K/L、I＝投げ、O＝RC、M/,/.＝必殺技
// 必殺技ボタン：A＝裂空弾（hadou）、B＝天衝拳（dp）、C＝旋風二段脚（tatsu）
const KMAP2 = { KeyA: [0, 'l'], KeyD: [0, 'r'], KeyW: [0, 'u'], KeyS: [0, 'd'], KeyF: [0, 'P'], KeyG: [0, 'K'], KeyH: [0, 'S'], KeyT: [0, 'T'], KeyR: [0, 'RC'], KeyV: [0, 'A'], KeyB: [0, 'B'], KeyN: [0, 'C'],
  ArrowLeft: [1, 'l'], ArrowRight: [1, 'r'], ArrowUp: [1, 'u'], ArrowDown: [1, 'd'], KeyJ: [1, 'P'], KeyK: [1, 'K'], KeyL: [1, 'S'], KeyI: [1, 'T'], KeyO: [1, 'RC'], KeyM: [1, 'A'], Comma: [1, 'B'], Period: [1, 'C'] };
function keyOf(code) { if (VS2) return KMAP2[code] || null; const k = KMAP[code]; return k ? [0, k] : null; }
const BTN = ['P', 'K', 'S', 'RC', 'T', 'A', 'B', 'C'], SPB = { A: 'hadou', B: 'dp', C: 'tatsu' };
function mkIN() { return { keys: {}, touch: { l: 0, r: 0, u: 0, d: 0 }, buf: { P: 0, K: 0, S: 0, RC: 0, T: 0, A: 0, B: 0, C: 0 }, prev: { l: 0, r: 0, u: 0 }, tap: { l: -99, r: -99 }, last: { P: -99, K: -99 }, frame: 0, padPrev: {} }; }
const INS = [mkIN(), mkIN()], IN = INS[0];
function press(I, k) { I.buf[k] = 8; if (k === 'P' || k === 'K') { const o = k === 'P' ? 'K' : 'P'; if (I.frame - I.last[o] <= 4) I.buf.T = 8; I.last[k] = I.frame; } }
function typing(e) { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); }
addEventListener('keydown', e => { if (typing(e)) return; const m = keyOf(e.code); if (!m) return; e.preventDefault(); audio(); const I = INS[m[0]], k = m[1]; if (BTN.includes(k) && !I.keys[e.code]) press(I, k); I.keys[e.code] = 1; });
addEventListener('keyup', e => { INS[0].keys[e.code] = 0; INS[1].keys[e.code] = 0; });
addEventListener('blur', () => { for (const I of INS) for (const k in I.keys) I.keys[k] = 0; });
// ゲームパッド（標準配列）：十字キー／左スティック、□(X)=P ×(A)=K △(Y)=技 ○(B)=投げ R1=RC、L1=裂空弾 L2=天衝拳 R2=旋風二段脚
const PADB = { 2: 'P', 0: 'K', 3: 'S', 1: 'T', 5: 'RC', 4: 'A', 6: 'B', 7: 'C' };
function readPad(i, h, noPress) {
  let gp = null; try { const l = navigator.getGamepads ? navigator.getGamepads() : []; gp = [...l].filter(Boolean)[i] || null; } catch (e) { }
  const I = INS[i]; if (!gp) return;
  const b = n => gp.buttons[n] && gp.buttons[n].pressed, ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  if (b(14) || ax < -.5) h.l = 1; if (b(15) || ax > .5) h.r = 1; if (b(12) || ay < -.6) h.u = 1; if (b(13) || ay > .6) h.d = 1;
  if (!noPress) for (const n in PADB) { const on = b(+n); if (on && !I.padPrev[n]) press(I, PADB[n]); I.padPrev[n] = on; }
}
function readHuman(facing, pi) {
  const I = INS[pi || 0], h = pi ? { l: 0, r: 0, u: 0, d: 0 } : { l: I.touch.l, r: I.touch.r, u: I.touch.u, d: I.touch.d };
  for (const c in I.keys) if (I.keys[c]) { const m = keyOf(c); if (m && m[0] === (pi || 0) && 'lrud'.includes(m[1])) h[m[1]] = 1; }
  readPad(pi || 0, h);
  I.frame++;
  h.uE = h.u && !I.prev.u;
  const dash = { l: 0, r: 0 };
  for (const d of ['l', 'r']) if (h[d] && !I.prev[d]) { if (I.frame - I.tap[d] < 14) dash[d] = 1; I.tap[d] = I.frame; }
  h.dashF = facing > 0 ? dash.r : dash.l; h.dashB = facing > 0 ? dash.l : dash.r;
  I.prev = { l: h.l, r: h.r, u: h.u };
  for (const b of BTN) h[b] = I.buf[b] > 0 ? 1 : 0;
  h.SP = h.A ? SPB.A : h.B ? SPB.B : h.C ? SPB.C : 0; h._sp = h.SP; // 必殺技ボタン（ボタン1つで出る）
  return h;
}
/* ヒットストップ中も方向だけは記録する（コマンドのキャンセル用） */
function readDirs(pi) { const I = INS[pi], h = pi ? { l: 0, r: 0, u: 0, d: 0 } : { l: I.touch.l, r: I.touch.r, u: I.touch.u, d: I.touch.d };
  for (const c in I.keys) if (I.keys[c]) { const m = keyOf(c); if (m && m[0] === pi && 'lrud'.includes(m[1])) h[m[1]] = 1; } readPad(pi, h, true); return h; }
function holdStep() { if (!P1 || !P1.update || game.demo) return; P1.recordDir(readDirs(0)); if (VS2 && game.mode !== 'training' && P2 && P2.update) P2.recordDir(readDirs(1)); }
function afterHuman(h, pi) { const I = INS[pi || 0]; if (h._sp && !h.SP) h.A = h.B = h.C = 0; for (const b of BTN) { if (I.buf[b] > 0 && !h[b]) I.buf[b] = 0; else if (I.buf[b] > 0) I.buf[b]--; } }
(function touchUI() {
  const pad = $('pad'), knob = $('knob'); let pid = null;
  function set(e) { const r = pad.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), R = r.width / 2, len = Math.hypot(dx, dy);
    const nx = dx / Math.max(len, 1), ny = dy / Math.max(len, 1), on = len > R * .18, T = IN.touch;
    T.l = on && nx < -.38 ? 1 : 0; T.r = on && nx > .38 ? 1 : 0; T.u = on && ny < -.42 ? 1 : 0; T.d = on && ny > .42 ? 1 : 0;
    const m = Math.min(len, R * .55); knob.style.transform = `translate(${nx * m}px,${ny * m}px)`; }
  function clear() { const T = IN.touch; T.l = T.r = T.u = T.d = 0; knob.style.transform = ''; pid = null; }
  pad.addEventListener('pointerdown', e => { e.preventDefault(); audio(); pid = e.pointerId; try { pad.setPointerCapture(pid); } catch (_) { } set(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === pid) set(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => pad.addEventListener(n, e => { if (e.pointerId === pid) clear(); }));
  [['bP', 'P'], ['bK', 'K'], ['bS', 'S'], ['bT', 'T'], ['bRC', 'RC'], ['bA', 'A'], ['bB', 'B'], ['bC', 'C']].forEach(([id, k]) => { const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); audio(); press(IN, k); b.classList.add('on'); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, () => b.classList.remove('on'))); });
  addEventListener('touchstart', () => document.body.classList.add('touch'), { passive: true, once: true });
  if (MOBILE) document.body.classList.add('touch');
})();

/* ---------- 演出 ---------- */
const sparks = [];
const sparkTex = (() => { const k = document.createElement('canvas'); k.width = k.height = 64; const g = k.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,240,180,.9)'); r.addColorStop(1, 'rgba(255,160,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(k); })();
function spark(x, y, blocked, big, col) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: col || (blocked ? 0x9fd8ff : 0xffffff), transparent: true, depthTest: false, blending: THREE.AdditiveBlending })); m.position.set(x, y, LANE_Z + .15); m.userData = { t: 0, s: big ? .8 : blocked ? .35 : .5, life: big ? .32 : .22 }; m.renderOrder = 20; S.add(m); sparks.push(m); }
function popText(t, cls) { const e = $('pop'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'on ' + (cls || ''); }
let hitstop = 0, slowT = 0, shake = 0, superT = 0, superWho = null, rcT = 0, rcWho = null;
FX = {
  sfx, spark,
  pop: (f, t) => popText(t),
  moveName: (f, n) => { const e = $(f === P1 ? 'mv1' : 'mv2'); if (!e) return; e.textContent = n; e.className = 'mv'; void e.offsetWidth; e.className = 'mv on'; },
  rc: f => { sfx('rc'); rcT = 24; rcWho = f === P1 ? P2 : P1; popText('ロマンキャンセル', 'rc'); const r = $('flash'); r.className = ''; void r.offsetWidth; r.className = 'rc'; spark(f.x, 1.0, false, true, 0xff3c64); },
  tech: (a, d) => { for (const p of [a, d]) { const t = p.thr && p.thr.tgt; p.thr = null; p.thrownBy = null; p.state = 'block'; p.stun = 16; p.crouchBlock = false; p.atk = null; p.y = 0; p.vy = 0; if (t && t.state === 'thrown') t.state = 'idle'; }
    const s = Math.sign(d.x - a.x) || a.facing; a.vx = -s * 2.6; d.vx = s * 2.6; hitstop = 4; sfx('block'); spark((a.x + d.x) / 2, 1.1, true, true); popText('投げ抜け'); },
  throwHit: (a, d, back) => {
    const G = MODE === 'G', dmg = G ? 14 : 18, dir = back ? -a.facing : a.facing, live = game.mode === 'fight' || game.mode === 'training';
    if (live) { d.hp = Math.max(0, d.hp - dmg); d.combo = 1; d.comboDmg = dmg; game.lastHit = { by: a, name: back ? '後ろ投げ' : '投げ', dmg, combo: 1, total: dmg }; onScore(a, dmg); if (G) { a.tension = Math.min(100, a.tension + 10); d.burst = Math.min(100, d.burst + dmg * .6); } }
    hitstop = 8; shake = .09; sfx('heavy'); spark(d.x, d.y + .6, false, true);
    if (d.hp <= 0 && game.mode === 'fight') { d.state = 'ko'; d.sf = 0; d.vx = dir * 2.6; d.vy = 2.4; d.y = Math.max(d.y, .01); hitstop = 16; endRound(a, 'ko'); return; }
    if (d.hp <= 0) d.hp = 1;
    d.state = 'down'; d.sf = 0; d.stun = G ? 34 : 50; d.air = true; d.vx = dir * 2.2; d.vy = 2.4; d.y = Math.max(d.y, .01); popText(back ? '後ろ投げ' : '投げ');
  },
  burst: f => { sfx('rc'); const r = $('flash'); r.className = ''; void r.offsetWidth; r.className = 'burst'; popText('バースト', 'bs'); spark(f.x, f.y + 1, false, true, 0x5ad8ff); hitstop = 6; },
  burstHit: (f, o) => {
    if (o.inv > 0 || ['ko', 'down', 'getup'].includes(o.state) || Math.abs(o.x - f.x) > 1.7 || Math.abs(o.y - f.y) > 1.8) return;
    if (o.thr) { const t = o.thr.tgt; if (t && t.state === 'thrown') t.state = 'idle'; o.thr = null; }
    const s = Math.sign(o.x - f.x) || -f.facing; o.state = 'hit'; o.air = true; o.atk = null; o.sf = 0; o.vy = 5.2; o.vx = s * 3.2; o.y = Math.max(o.y, .02); o.stun = 34; o.combo = 1; o.comboDmg = 0;
    hitstop = 10; shake = .1; sfx('heavy'); spark((f.x + o.x) / 2, f.y + 1, false, true, 0x5ad8ff);
  },
  superFlash: (f, label) => { sfx('super'); superT = 40; superWho = f; hitstop = 0; const r = $('flash'); r.className = ''; void r.offsetWidth; r.className = 'super'; popText(label || '覚醒', 'sp'); },
  fire: fireProj, hasProj: f => PROJ.some(q => q.owner === f),
  rage: f => { popText('RAGE', 'rg'); spark(f.x, 1.0, false, true, 0xff3030); },
};

/* ---------- 得点（アーケード。arcade.js が ARCADE を持つ） ---------- */
function onScore(a, dmg) {
  if (game.mode !== 'fight') return;
  if (!game.firstBy) { game.firstBy = a; popText('FIRST ATTACK', 'fa'); }
  if (typeof ARCADE !== 'undefined' && ARCADE && !ARCADE.challenge && a === P1) ARCADE.score += dmg * 100;
}

/* ---------- 当たり判定 ---------- */
function hittable(d) { return !(d.inv > 0 || d.state === 'down' || d.state === 'ko' || d.state === 'getup' || d.state === 'thrown'); }
function heightOk(ht, d, ay) {
  const dAir = d.y > .08;
  if (MODE !== 'G' && ht === 'high' && d.crouch && !dAir) return false;
  if (ht === 'low' && dAir) return false;
  return Math.abs(ay - d.y) <= 1.25;
}
function checkHit(a, d) {
  const at = a.atk; if (!at || a.state !== 'attack') return;
  const def = at.def;
  def.hits.forEach((h, k) => {
    if (at.done[k] || at.f < h.st || at.f >= h.st + h.act) return;
    if (!hittable(d)) return;
    const dx = (d.x - a.x) * a.facing; if (dx < -.1 || dx - .18 > h.reach) return;
    if (!heightOk(h.h, d, a.y)) return;
    at.done[k] = true; at.contact = true;
    const hx = a.x + a.facing * Math.min(Math.max(dx, .2), h.reach * .9);
    if (landHit(a, d, h, def.name, a.facing, hx, { super: at.super }) === 'hit') at.hitConfirm = true;
  });
}
/* 当たった・ガードされた（近接技と飛び道具の共通）。dir＝押す向き */
function landHit(a, d, h, name, dir, hx, o) {
  const G = MODE === 'G', dAir = d.y > .08, ht = h.h, proj = o && o.proj;
  const guarding = d.back && (d.free() || d.state === 'block' || (G && (d.state === 'jump' || d.state === 'airdash')));
  let blocked = false;
  if (guarding) { if (dAir) blocked = G; else if (ht === 'low') blocked = d.crouch; else if (ht === 'over' || (!G && (ht === 'mid' || ht === 'high'))) blocked = !d.crouch; else blocked = true; }
  const hy = ht === 'low' ? .3 + d.y : ht === 'mid' ? 1.0 + d.y : 1.35 + d.y;
  const remain = a.atk && a.state === 'attack' ? a.atk.def.total - a.atk.f : 0; // 攻撃側の残りフレーム（有利不利の表示用）
  if (blocked) {
    const just = d.jgT > 0; d.jgT = 0;
    d.state = 'block'; d.stun = just ? Math.max(1, Math.round(h.bs * .4)) : h.bs; d.crouchBlock = d.crouch; d.vx = dir * (h.push * (just ? 1.6 : 3.2) + .6); hitstop = 3; sfx('block'); spark(hx, hy, true, just, just ? 0xffffff : 0);
    if (just) { popText('JUST GUARD', 'jg'); if (G) d.tension = Math.min(100, d.tension + 6); }
    else if (h.chip && d.hp > 1) d.hp = Math.max(1, d.hp - h.chip);
    if (G) a.tension = Math.min(100, a.tension + 3);
    if (game.mode === 'training') game.lastHit = { by: a, name, blocked: true, just, adv: d.stun - remain };
    if (!proj && Math.abs(d.x) >= STAGE_R - .01) a.vx = -dir * 1.2; return 'block';
  }
  const sup = o && o.super;
  const counter = d.state === 'attack' && d.atk && d.atk.f < (d.atk.def.hits[0] ? d.atk.def.hits[0].st : 99);
  const inCombo = d.state === 'hit' || d.state === 'down' || (d.air && d.state !== 'jump');
  d.combo = inCombo ? d.combo + 1 : 1;
  const pr = G ? Math.max(.3, 1 - .09 * (d.combo - 1)) : Math.max(.5, 1 - .12 * (d.combo - 1));
  const rage = !G && a.rage ? 1.15 : 1;
  const dmg = Math.max(1, Math.round(h.dmg * pr * (counter ? 1.3 : 1) * rage));
  d.hp = Math.max(0, d.hp - dmg); d.comboDmg = (inCombo ? d.comboDmg : 0) + dmg; d.crouchBlock = d.crouch; d.atk = null;
  if (G) { a.tension = Math.min(100, a.tension + (sup ? 0 : 5)); d.tension = Math.min(100, d.tension + 2); d.burst = Math.min(100, d.burst + dmg * .6); }
  game.lastHit = { by: a, name, dmg, combo: d.combo, total: d.comboDmg }; onScore(a, dmg);
  if (d.hp <= 0 && game.mode !== 'training') {
    d.state = 'ko'; d.sf = 0; d.vx = dir * 2.6; d.vy = dAir ? 1.2 : 2.4; d.y = Math.max(d.y, .01); hitstop = 16; shake = .12; spark(hx, hy, false, true); endRound(a, 'ko'); return 'hit';
  }
  if (d.hp <= 0) d.hp = 1;
  d.sf = 0;
  const atWall = Math.abs(d.x) > STAGE_R - .6 && Math.sign(d.x) === dir;
  if (!G && atWall && !d.wallSplat && !dAir && (h.down || dmg >= 10)) { // 壁やられ（T）
    d.wallSplat = true; d.state = 'hit'; d.air = false; d.stun = 40; d.vx = 0; hitstop = 10; shake = .08; sfx('heavy'); popText('WALL SPLAT');
  } else if (h.down && !dAir) { d.state = 'down'; d.stun = G ? 34 : 50; d.air = true; d.vx = dir * (h.push * 4 + 1); d.vy = 2.0; d.y = .01; hitstop = 8; shake = .07; sfx('heavy'); }
  else if (h.launch || dAir) {
    d.state = 'hit'; d.air = true; d.vy = h.launch ? (G ? 6.6 : 5.4) : Math.max(d.vy, (G ? 3.4 : 2.4) - d.combo * .05); d.y = Math.max(d.y, .02);
    d.vx = dir * (h.launch ? .3 : h.push * 1.5 + .3); d.stun = h.launch ? Math.max(20, 40 - d.combo * 2) : Math.max(12, (h.hs || 18) + 4 - d.combo * 1.5);
    if (G && (dmg >= 9 || sup) && Math.abs(d.x) > STAGE_R - .6 && !d.wallBounced) { d.wallBounced = true; d.vx = -dir * 2.2; d.vy = 4.6; popText('WALL BOUNCE'); }
    hitstop = h.launch ? 9 : 6; shake = .04; sfx(dmg >= 9 ? 'heavy' : 'hit');
  } else {
    d.state = 'hit'; d.air = false; d.stun = Math.max(8, (h.hs || 16) + (counter ? 6 : 0) - (G ? d.combo : 0)); d.vx = dir * (h.push * 3.2 + .5); hitstop = counter ? 8 : 5; shake = .03; sfx(dmg >= 10 ? 'heavy' : 'hit');
  }
  if (game.mode === 'training') game.lastHit.adv = d.state === 'down' ? 'ダウン' : d.air ? '浮き' : d.stun - remain;
  spark(hx, hy, false, counter || dmg >= 12);
  if (counter) popText('COUNTER!', 'ct');
  if (!proj && Math.abs(d.x) >= STAGE_R - .01 && !dAir) a.vx = -dir * 1.4;
  return 'hit';
}

/* ---------- 飛び道具 ---------- */
const PROJ = [];
function fireProj(f, p) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: f === P1 ? 0x6ac8ff : 0xff8a3c, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
  m.scale.setScalar(.55); m.renderOrder = 19; S.add(m);
  PROJ.push({ owner: f, x: f.x + f.facing * .55, y: f.y + 1.05, dir: f.facing, life: p.life || 100, p, m }); sfx('swing');
}
function clearProj() { while (PROJ.length) { const q = PROJ.pop(); S.remove(q.m); q.m.material.dispose(); } }
function stepProj() {
  for (let i = PROJ.length - 1; i >= 0; i--) {
    const q = PROJ[i]; q.x += q.dir * q.p.speed * DT; q.life--;
    const d = q.owner === P1 ? P2 : P1; let gone = q.life <= 0 || q.x < STAGE_L - .3 || q.x > STAGE_R + .3;
    const other = PROJ.find(r => r !== q && r.owner !== q.owner && Math.abs(r.x - q.x) < .35);
    if (other) { spark((q.x + other.x) / 2, q.y, true, true); other.life = 0; gone = true; }
    else if (!gone && d && hittable(d) && Math.abs(d.x - q.x) < .38 && d.y < .75 && q.p.h !== 'low' && heightOk(q.p.h, d, d.y)) { landHit(q.owner, d, q.p, q.p.name, q.dir, q.x, { proj: true }); gone = true; }
    if (gone) { S.remove(q.m); q.m.material.dispose(); PROJ.splice(i, 1); }
  }
}
function renderProj(t) { for (const q of PROJ) { q.m.position.set(q.x, q.y, LANE_Z + .1); q.m.material.rotation = t * 8; q.m.scale.setScalar(.5 + .08 * Math.sin(t * 30)); } }

/* ---------- CPU ---------- */
const DIFF = [{ react: .15, think: [24, 40] }, { react: .4, think: [12, 26] }, { react: .7, think: [6, 14] }];
let diff = 1; try { const v = localStorage.getItem('crimeFight.diff'); if (v != null && +v >= 0 && +v <= 2) diff = +v; } catch (e) { }
function cpuInput(me, op, ai) {
  const dv = typeof ARCADE !== 'undefined' && ARCADE && !ARCADE.challenge ? ARCADE.diff : game.demo ? 1 : diff;
  const a = ai || game.ai, inp = { l: 0, r: 0, u: 0, d: 0, P: 0, K: 0, S: 0, RC: 0, T: 0, SP: 0, uE: 0, dashF: 0, dashB: 0 }, D = DIFF[dv], G = MODE === 'G';
  const dist = Math.abs(op.x - me.x), f = me.facing, FW = f > 0 ? 'r' : 'l', BK = f > 0 ? 'l' : 'r', rnd = Math.random;
  // 投げ抜け・バースト
  if (me.state === 'thrown') { if (me.sf === (dv === 2 ? 6 : 9) && rnd() < [.12, .3, .55][dv]) inp.T = 1; return inp; }
  if (!G && me.state === 'down' && me.grounded && me.stun > 8 && rnd() < [.01, .03, .07][dv]) { inp.P = 1; return inp; } // 受け身
  if (me.free() && me.grounded && op.y > .3 && op.vy < 0 && dist < 1.4 && dist > .3 && rnd() < D.react * .35) { inp.SP = 'dp'; a.t = 0; a.q = []; return inp; } // 対空
  if (!G && me.free() && me.rage && !me.rageUsed && dist < 1 && rnd() < .02) { inp.RC = 1; return inp; }
  if (G && me.state === 'hit' && me.burst >= 100 && me.combo >= 3 && rnd() < [.01, .03, .06][dv]) { inp.RC = 1; return inp; }
  // 相手の出だしに反応
  if (op.state === 'attack' && op.atk && op.atk.f === 1 && op.atk.def.hits[0] && dist < op.atk.def.hits[0].reach + .6 && rnd() < D.react) {
    const h = op.atk.def.hits[0].h; a.hold = h === 'low' ? { d: 1, [BK]: 1 } : (!G && h === 'high' && rnd() < .5) ? { d: 1 } : { [BK]: 1 }; a.t = op.atk.def.hits[0].st + op.atk.def.hits[0].act + 3; a.q = [];
  }
  // コンボの続き（当たったら押し続ける）
  if (me.state === 'attack' && me.atk && me.atk.hitConfirm && rnd() < .5 + D.react * .5) {
    const d = me.atk.def;
    if (G) { if ((d.lvl || 0) < 2) inp.K = 1; else if ((d.lvl || 0) < 3 && me.moves.some(Boolean) && rnd() < .5) inp.S = 1; else if (d.jc && op.air) { inp.u = 1; inp.uE = 1; a.q = [{ t: 8, b: 'P' }, { t: 16, b: 'K' }]; } }
    else if (!d.sp && rnd() < .25) inp.SP = rnd() < .5 ? 'hadou' : 'tatsu';
    else if (d.chain) inp[d.chain.P && rnd() < .6 ? 'P' : 'K'] = 1;
    if (G && me.tension >= 50 && d.lvl >= 2 && rnd() < .05) inp.RC = 1;
  }
  if (a.q.length) { const q = a.q[0]; if (--q.t <= 0) { inp[q.b] = q.v || 1; if (q.d) inp.d = 1; if (q.fw) inp[FW] = 1; a.q.shift(); } }
  if (a.t > 0) { a.t--; Object.assign(inp, a.hold); return inp; }
  const r = rnd(), T = () => D.think[0] + rnd() * (D.think[1] - D.think[0]) | 0; a.hold = {};
  if (G && me.tension >= 100 && dist < 1 && rnd() < .3) { inp.RC = 1; a.t = 30; return inp; }
  if (dist > 1.3) {
    if (r < (G ? .35 : .15)) { inp.dashF = 1; a.hold = { [FW]: 1 }; a.t = 12 + rnd() * 12 | 0; if (rnd() < .45) a.q = [{ t: 8 + rnd() * 6 | 0, b: rnd() < .5 ? 'P' : 'K' }]; }
    else if (r < .75) { a.hold = { [FW]: 1 }; a.t = 10 + rnd() * 14 | 0; }
    else if (r < .82) { a.hold = { u: 1, [FW]: 1 }; inp.uE = 1; a.t = 4; if (G) a.q = [{ t: 14, b: 'K' }]; }
    else if (r < .94) { a.q = [{ t: 1, b: 'SP', v: 'hadou' }]; a.t = T() + 20; }
    else a.t = T();
  } else if (dist > .95) {
    if (r < .35) { a.hold = { [FW]: 1 }; a.t = 6 + rnd() * 6 | 0; }
    else if (r < .55) { a.q = [{ t: 1, b: 'K' }]; a.t = T(); }
    else if (r < .67 && me.moves.some(Boolean)) { a.q = [{ t: 1, b: 'S' }]; a.t = T(); }
    else if (r < .78) { a.hold = { d: 1 }; a.q = [{ t: 2, b: 'K', d: 1 }]; a.t = 8; }
    else if (r < .86) { a.hold = { [BK]: 1 }; a.t = T(); }
    else if (r < .93) { a.q = [{ t: 1, b: 'SP', v: 'tatsu' }]; a.t = T() + 10; }
    else { a.hold = { u: 1, [FW]: 1 }; inp.uE = 1; a.t = 4; a.q = [{ t: 12, b: 'K' }]; }
  } else {
    if (r < .3) { a.q = [{ t: 1, b: 'P' }]; if (rnd() < .6) a.q.push({ t: 8, b: rnd() < .5 ? 'P' : 'K' }); a.t = T(); }
    else if (r < .45) { a.q = [{ t: 1, b: 'K' }]; a.t = T(); }
    else if (r < .55 && me.moves.some(Boolean)) { a.q = [{ t: 1, b: 'S' }]; a.t = T(); }
    else if (r < .63) { a.hold = { d: 1 }; a.q = [{ t: 2, b: 'P', d: 1 }]; a.t = 10; }
    else if (r < .7) { a.hold = { d: 1 }; a.q = [{ t: 2, b: 'K', d: 1 }]; a.t = 12; }
    else if (r < .78 && op.grounded && op.state !== 'block') { a.q = [{ t: 1, b: 'T' }]; a.t = T(); }
    else if (r < .9) { a.hold = rnd() < .6 ? { [BK]: 1 } : { d: 1, [BK]: 1 }; a.t = T(); }
    else if (G && r < .94) { inp.dashB = 1; a.t = 20; }
    else { a.hold = { [BK]: 1 }; a.t = 8; }
  }
  Object.assign(inp, a.hold); return inp;
}
/* トレーニングの相手 */
const DUMMY = { stand: '立つ', guard: 'ガード', cguard: 'しゃがみガード', jump: 'ジャンプ', cpu: 'CPU' };
let dummyMode = 'stand';
function dummyInput(me, op) {
  if (dummyMode === 'cpu') return cpuInput(me, op);
  const inp = { l: 0, r: 0, u: 0, d: 0 }, BK = me.facing > 0 ? 'l' : 'r';
  if (dummyMode === 'guard') inp[BK] = 1; else if (dummyMode === 'cguard') { inp[BK] = 1; inp.d = 1; } else if (dummyMode === 'jump') inp.u = 1;
  return inp;
}

/* ---------- 試合 ---------- */
let P1 = null, P2 = null, game = { mode: 'title' };
function show(text, sub, cls) { $('msg').textContent = text; $('msg').className = 'on ' + (cls || ''); $('sub').textContent = sub || ''; }
function hideMsg() { $('msg').className = ''; $('sub').textContent = ''; }
function setFighters(e1, e2) {
  clearProj();
  if (P1) P1.dispose(); if (P2) P2.dispose();
  P1 = new Fighter(e1, -1); P2 = new Fighter(e2, 1);
  $('n1').textContent = e1.name; $('n2').textContent = e2.name;
}
function startMatch(e1, e2) {
  setFighters(e1, e2); document.body.classList.toggle('modeG', MODE === 'G'); document.body.classList.remove('training');
  game = { mode: 'intro', round: 1, wins: [0, 0], t: 0, time: 60, ai: { t: 0, hold: {}, q: [] } }; startRound();
}
function startRound() { clearProj(); P1.reset(); P2.reset(); game.mode = 'intro'; game.t = 0; game.time = MODE === 'G' ? 99 : 60; game.ai = { t: 20, hold: {}, q: [] }; drawWins(); game.firstBy = null; const fin = game.wins[0] === 1 && game.wins[1] === 1; show(fin ? 'FINAL ROUND' : 'ROUND ' + game.round, fin ? '最終ラウンド' : '第' + game.round + 'ラウンド'); }
function drawWins() { [$('w1'), $('w2')].forEach((w, i) => w.innerHTML = '<i class="' + (game.wins[i] > 0 ? 'on' : '') + '"></i><i class="' + (game.wins[i] > 1 ? 'on' : '') + '"></i>'); }
function endRound(winner, why) {
  game.mode = 'ko'; game.t = 0; game.winner = winner; if (winner) game.wins[winner === P1 ? 0 : 1]++;
  show(why === 'time' ? 'TIME UP' : 'K.O.', winner ? winner.name + ' の勝ち' : '引き分け', why === 'time' ? '' : 'ko');
  if (why !== 'time') { slowT = 50; sfx('ko'); }
  if (typeof ARC !== 'undefined') ARC.roundEnd(winner, why);
}
function afterRound() {
  if (game.wins[0] >= 2 || game.wins[1] >= 2 || game.round >= 5) { game.mode = 'result'; hideMsg(); const w = game.wins[0] > game.wins[1] ? P1 : game.wins[1] > game.wins[0] ? P2 : null; if (typeof ARC !== 'undefined' && ARC.matchEnd(w)) return; SCREENS.result(game.wins[0] > game.wins[1] ? P1 : game.wins[1] > game.wins[0] ? P2 : null); return; }
  game.round++; startRound();
}
function startTraining(e1, e2) {
  setFighters(e1, e2); document.body.classList.toggle('modeG', MODE === 'G'); document.body.classList.add('training');
  game = { mode: 'training', t: 0, time: 0, wins: [0, 0], ai: { t: 0, hold: {}, q: [] } }; hideMsg(); P1.tension = P2.tension = MODE === 'G' ? 100 : 0;
}
function step() {
  if (!P1 || !P2 || !P1.update || !P2.update) return; // 画面の切り替えで外れた直後
  const H = game.demo ? cpuInput(P1, P2, game.ai1) : readHuman(P1.facing, 0), inpH = Object.assign({}, H);
  const tr = game.mode === 'training', canAct = game.mode === 'fight' || tr, human2 = VS2 && !tr && !game.demo;
  const inpC = tr ? dummyInput(P2, P1) : human2 ? Object.assign({}, readHuman(P2.facing, 1)) : cpuInput(P2, P1);
  if (superT > 0) { superT--; afterHuman(inpH, 0); if (human2) afterHuman(inpC, 1); return; }
  const half = rcT > 0 && (game.t & 1); if (rcT > 0) rcT--; // ロマンキャンセルの間は相手だけ半分の速さ
  if (!(half && rcWho === P1)) P1.update(inpH, P2, canAct); afterHuman(inpH, 0);
  if (!(half && rcWho === P2)) P2.update(inpC, P1, canAct); if (human2) afterHuman(inpC, 1);
  if (canAct) { checkHit(P1, P2); if (game.mode === 'fight' || tr) checkHit(P2, P1); }
  stepProj();
  // 押し合い
  const dx = P2.x - P1.x, minD = .42;
  if (Math.abs(dx) < minD && Math.abs(P1.y - P2.y) < .9 && P1.state !== 'ko' && P2.state !== 'ko' && P1.state !== 'thrown' && P2.state !== 'thrown') {
    const o = (minD - Math.abs(dx)) / 2 * (dx >= 0 ? 1 : -1); P1.x -= o; P2.x += o;
    [P1, P2].forEach(p => p.x = Math.max(STAGE_L, Math.min(STAGE_R, p.x)));
    if (Math.abs(P2.x - P1.x) < minD - .01) { const l = P1.x < P2.x ? P1 : P2, r = l === P1 ? P2 : P1; if (l.x <= STAGE_L + .01) r.x = l.x + minD; else l.x = r.x - minD; }
  }
  game.t++;
  if (tr) { [P1, P2].forEach(p => { if (p.free() && p.combo === 0 && p.hp < 100) p.hp = Math.min(100, p.hp + 1.5); if (MODE === 'G' && p.free()) { p.tension = Math.min(100, p.tension + .5); p.burst = Math.min(100, p.burst + .5); } }); }
  else if (game.mode === 'intro') { if (game.t === 70) show('FIGHT!', '', 'fight'); if (game.t >= 110) { hideMsg(); game.mode = 'fight'; game.t = 0; } }
  else if (game.mode === 'fight') { if (game.t % 60 === 0) { game.time--; if (game.time <= 0) endRound(P1.hp > P2.hp ? P1 : P2.hp > P1.hp ? P2 : null, 'time'); } }
  else if (game.mode === 'ko') { if (game.t === 80) { const w = game.winner; if (w && w.state !== 'ko') { w.state = 'win'; w.sf = 0; w.atk = null; w.vx = 0; } } if (game.t >= 200) afterRound(); }
}

/* ---------- カメラ・HUD ---------- */
const camPos = new THREE.Vector3(0, 1.2, LANE_Z + 3), camLook = new THREE.Vector3(0, .95, LANE_Z);
let camOverride = null;
function updateCamera() {
  if (camOverride) { camOverride(); return; }
  let mx = P1 ? (P1.x + P2.x) / 2 : 0, sep = P1 ? Math.abs(P1.x - P2.x) : 2, my = P1 ? Math.max(P1.y, P2.y) : 0;
  if (game.mode === 'title') { const t = performance.now() / 1000; mx = Math.sin(t * .15) * 1.2; sep = 2.5; }
  mx = Math.max(-2.5, Math.min(2.5, mx));
  const G = MODE === 'G', asp = cam.aspect;
  let d = Math.max(G ? 3.3 : 2.95, Math.min(G ? 4.8 : 4.4, (G ? 2.6 : 2.2) + sep * .6 + my * .5)); if (asp < 1.5) d *= Math.min(2, 1.5 / asp);
  if (superT > 0 && superWho) { mx = superWho.x; d = 2.2; my = superWho.y; }
  camPos.lerp(new THREE.Vector3(mx, 1.2 + d * .07 + my * .5, LANE_Z + d), superT > 0 ? .2 : .08); camLook.lerp(new THREE.Vector3(mx, .88 + my * .6, LANE_Z), .1);
  cam.position.copy(camPos); if (shake > 0) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; shake *= .85; if (shake < .002) shake = 0; }
  cam.lookAt(camLook);
}
function drawHud() {
  if (!P1) return;
  [[P1, 'h1', 'd1', 't1', 'c1', 'b1'], [P2, 'h2', 'd2', 't2', 'c2', 'b2']].forEach(([p, h, d, t, c, bu]) => {
    $(bu).style.width = p.burst + '%'; $(bu).classList.toggle('full', p.burst >= 100);
    $(h).style.width = p.hp + '%'; if (p.shownHp > p.hp && !(p.state === 'hit' || p.state === 'down')) p.shownHp = Math.max(p.hp, p.shownHp - .6); else if (p.shownHp < p.hp) p.shownHp = p.hp;
    $(d).style.width = p.shownHp + '%'; $(h).classList.toggle('low', p.hp <= 25); $(h).classList.toggle('rage', !!p.rage && MODE === 'T');
    $(t).style.width = p.tension + '%'; $(t).classList.toggle('full', p.tension >= 100); $(t).classList.toggle('half', p.tension >= 50);
    const other = p === P1 ? P2 : P1, ce = $(c);
    if (other.combo >= 2) { ce.innerHTML = '<b>' + other.combo + '</b> HIT<small>' + other.comboDmg + ' ダメージ</small>'; ce.className = 'combo on'; } else if (ce.className === 'combo on' && other.combo === 0) ce.className = 'combo';
  });
  $('timer').textContent = game.mode === 'training' ? '∞' : Math.max(0, game.time | 0);
  $('bRC').classList.toggle('ready', P1.tension >= 50 || (P1.burst >= 100 && (P1.state === 'hit' || P1.state === 'block')) || (MODE === 'T' && P1.rage && !P1.rageUsed));
  document.body.classList.toggle('p1rage', MODE === 'T' && !!P1.rage && !P1.rageUsed);
  renderProj(performance.now() / 1000);
  if (game.mode === 'training' && game.lastHit) { const l = game.lastHit; const adv = l.adv == null ? '' : typeof l.adv === 'string' ? '　' + l.adv : '　' + (l.adv >= 0 ? '+' : '') + l.adv + 'F（' + (l.adv > 0 ? '攻め側が有利' : l.adv < 0 ? '攻め側が不利' : '五分') + '）';
    $('trInfo').textContent = (l.by === P1 ? '' : '相手：') + l.name + '　' + (l.blocked ? (l.just ? 'ジャストガード' : 'ガード') : l.dmg + 'ダメージ' + (l.combo > 1 ? '　' + l.combo + 'HIT 合計' + l.total : '')) + adv; }
}
