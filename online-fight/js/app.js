/* オンライン対戦（試作）— 画面・入力・描画・試合の進行 */
(function () {
  'use strict';
  const OF = window.OF, core = OF.core, RB = OF.rollback;
  const { L, R, U, D, P, K } = core.BTN;
  const $ = (id) => document.getElementById(id);
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('onlineFight.' + k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('onlineFight.' + k, v); } catch (e) {} }
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function show(id) { document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === id)); }

  // ================= 入力 =================
  const keys = new Set();
  const KEYMAP = { ArrowLeft: L, KeyA: L, ArrowRight: R, KeyD: R, ArrowUp: U, KeyW: U, ArrowDown: D, KeyS: D, KeyJ: P, KeyZ: P, KeyK: K, KeyX: K };
  addEventListener('keydown', (e) => { if (KEYMAP[e.code]) { keys.add(e.code); e.preventDefault(); } });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  let touchDir = 0, touchBtn = 0;
  // 左：触れた所を中心にした丸（動かした向き）
  (function stick() {
    const el = $('stick'), knob = $('knob'), hint = $('stickHint');
    let id = null, ox = 0, oy = 0;
    const set = (x, y) => {
      const dx = x - ox, dy = y - oy, dead = 16;
      let d = 0;
      if (dx < -dead) d |= L; if (dx > dead) d |= R;
      if (dy < -dead * 1.6) d |= U; if (dy > dead * 1.6) d |= D;
      touchDir = d;
      const m = Math.min(1, 44 / Math.max(1, Math.hypot(dx, dy)));
      knob.firstElementChild.style.transform = `translate(${dx * m}px,${dy * m}px)`;
    };
    el.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      id = e.pointerId; el.setPointerCapture(id);
      const r = el.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY;
      knob.style.left = (e.clientX - r.left) + 'px'; knob.style.top = (e.clientY - r.top) + 'px'; knob.style.display = 'block';
      hint.style.display = 'none'; set(ox, oy); audio.unlock();
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e.clientX, e.clientY); });
    const up = (e) => { if (e.pointerId !== id) return; id = null; touchDir = 0; knob.style.display = 'none'; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  })();
  document.querySelectorAll('.tb').forEach((b) => {
    const bit = b.dataset.b === 'P' ? P : K;
    const on = (e) => { e.preventDefault(); touchBtn |= bit; b.classList.add('on'); audio.unlock(); };
    const off = (e) => { e.preventDefault(); touchBtn &= ~bit; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
  });
  function padInput() {
    let v = 0;
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of gps) {
      if (!g) continue;
      const ax = g.axes[0] || 0, ay = g.axes[1] || 0, b = (i) => g.buttons[i] && g.buttons[i].pressed;
      if (ax < -0.5 || b(14)) v |= L; if (ax > 0.5 || b(15)) v |= R; if (ay < -0.6 || b(12)) v |= U; if (ay > 0.6 || b(13)) v |= D;
      if (b(2) || b(3)) v |= P; if (b(0) || b(1)) v |= K;
      break;
    }
    return v;
  }
  function readInput() {
    let v = touchDir | touchBtn | padInput();
    for (const k of keys) v |= KEYMAP[k] || 0;
    if ((v & L) && (v & R)) v &= ~(L | R);
    if ((v & U) && (v & D)) v &= ~(U | D);
    return v;
  }

  // ================= 音（短い合成音。同じ演出は1回だけ） =================
  const audio = {
    ctx: null,
    unlock() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
    beep(freq, dur, type, vol) {
      const c = this.ctx; if (!c || c.state !== 'running') return;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.08, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + dur);
    }
  };
  const played = new Map();
  const fx = []; // 火花
  function onEvents(f, evs, view) {
    for (const e of evs) {
      const key = f + ':' + e.type + ':' + e.p;
      if (played.has(key)) continue;
      played.set(key, f);
      const E = core.EV;
      if (e.type === E.HIT) { audio.beep(140 + Math.random() * 30, 0.12, 'square', 0.12); fx.push({ p: e.p, t: 0, kind: 'hit', val: e.val }); }
      else if (e.type === E.BLOCK) { audio.beep(620, 0.06, 'triangle', 0.08); fx.push({ p: e.p, t: 0, kind: 'block' }); }
      else if (e.type === E.CRIT) { audio.beep(980, 0.15, 'sawtooth', 0.06); }
      else if (e.type === E.KO) { audio.beep(90, 0.6, 'sawtooth', 0.14); }
      else if (e.type === E.FIGHT) { audio.beep(660, 0.1, 'square', 0.07); setTimeout(() => audio.beep(880, 0.16, 'square', 0.07), 110); }
      else if (e.type === E.SWING) { audio.beep(320, 0.03, 'sine', 0.03); }
    }
    if (played.size > 400) { for (const [k, fr] of played) { if (fr < f - 240) played.delete(k); } }
  }

  // ================= 描画 =================
  const W = 960, Hh = 540, GROUND = 468;
  const SX = W / 8400;
  const wx = (x) => W / 2 + x * SX;
  const wy = (y) => GROUND - y * SX;
  function drawStage(g) {
    const grd = g.createLinearGradient(0, 0, 0, Hh);
    grd.addColorStop(0, '#2a2119'); grd.addColorStop(0.62, '#3b2f23'); grd.addColorStop(0.63, '#4a3a2a'); grd.addColorStop(1, '#2a2118');
    g.fillStyle = grd; g.fillRect(0, 0, W, Hh);
    // 奥の壁と窓
    g.fillStyle = '#ffffff0d';
    for (let i = 0; i < 4; i++) g.fillRect(110 + i * 210, 120, 120, 150);
    // 立入禁止テープ
    g.save(); g.translate(0, 300); g.rotate(-0.025);
    g.fillStyle = '#e8c21f'; g.fillRect(-20, 0, W + 40, 22);
    g.fillStyle = '#1a1406'; g.font = '700 13px sans-serif';
    for (let x = 0; x < W + 40; x += 170) g.fillText('KEEP OUT ・ 立入禁止', x, 16);
    g.restore();
    // 床
    g.strokeStyle = '#ffffff12'; g.lineWidth = 1;
    for (let x = -4000; x <= 4000; x += 500) { g.beginPath(); g.moveTo(wx(x), GROUND); g.lineTo(wx(x * 1.25), Hh); g.stroke(); }
    g.fillStyle = '#ffffff22'; g.fillRect(wx(-core.WALL) - 4, GROUND - 260, 4, 260); g.fillRect(wx(core.WALL), GROUND - 260, 4, 260);
  }
  function lighten(hex, k) {
    const n = parseInt((hex || '#888888').slice(1), 16);
    const f = (v) => Math.min(255, Math.round(v + (255 - v) * k));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  function drawFighter(g, s, p, info) {
    const v = core.view(s, p), S = core.ST, col = info.colors[p];
    const x = wx(v.x), y = wy(v.y), f = v.face;
    const w = 460 * SX;
    let h = (v.crouch && (v.st === S.CROUCH || v.st === S.ATTACK || v.st === S.BLOCKSTUN || v.st === S.HITSTUN) ? 1100 : 1700) * SX;
    g.save();
    // 影
    g.fillStyle = '#0006'; g.beginPath(); g.ellipse(x, GROUND + 4, w * 0.8, 6, 0, 0, Math.PI * 2); g.fill();
    if (v.st === S.KD || v.st === S.KO) {
      g.fillStyle = col; g.fillRect(x - h / 2, y - w * 0.9, h, w * 0.9);
      g.fillStyle = lighten(col, 0.35); g.beginPath(); g.arc(x - f * (h / 2 + 14), y - w * 0.45, 15, 0, 7); g.fill();
      g.restore(); return;
    }
    if (v.st === S.AIRHIT) { g.translate(x, y - h / 2); g.rotate(-f * 0.9); g.translate(-x, -(y - h / 2)); }
    const flash = v.st === S.HITSTUN && (v.stun & 2);
    g.fillStyle = flash ? '#fff' : col;
    const r = 10;
    g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y - h, w, h, r) : g.rect(x - w / 2, y - h, w, h); g.fill();
    // 頭・目
    g.fillStyle = flash ? '#fff' : lighten(col, 0.35);
    g.beginPath(); g.arc(x, y - h - 17, 17, 0, 7); g.fill();
    g.fillStyle = '#111'; g.fillRect(x + f * 6 - 2, y - h - 21, 5, 5);
    // 攻撃（当たりの出ている間は手足を伸ばす）
    if (v.move) {
      const mv = core.MOVES[v.move];
      const fr = v.moveF;
      const ext = fr < mv.st ? fr / mv.st * 0.35 : fr < mv.st + mv.act ? 1 : Math.max(0, 1 - (fr - mv.st - mv.act) / mv.rec);
      const len = mv.rng * SX * ext;
      const isK = v.move === 2 || v.move === 4 || v.move === 6;
      const ay = v.move === 4 || v.move === 3 ? y - h * 0.18 : isK ? y - h * 0.45 : y - h * 0.75;
      g.fillStyle = (fr >= mv.st && fr < mv.st + mv.act) ? '#ffe08a' : lighten(col, 0.2);
      g.fillRect(f > 0 ? x : x - len, ay - (isK ? 9 : 7), len, isK ? 18 : 14);
    }
    if (v.st === S.BLOCKSTUN) {
      g.strokeStyle = '#8fd4ff'; g.lineWidth = 4; g.beginPath();
      g.arc(x + f * w * 0.2, y - h / 2, h * 0.55, f > 0 ? -0.9 : Math.PI - 0.9, f > 0 ? 0.9 : Math.PI + 0.9); g.stroke();
    }
    g.restore();
  }
  function drawFx(g, s) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i]; e.t++;
      if (e.t > 20) { fx.splice(i, 1); continue; }
      const v = core.view(s, e.p);
      const x = wx(v.x) - v.face * 20, y = wy(v.y) - 120;
      g.save(); g.globalAlpha = 1 - e.t / 20;
      g.strokeStyle = e.kind === 'hit' ? '#ffd24a' : '#8fd4ff'; g.lineWidth = 3;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + e.t * 0.05, r1 = 8 + e.t * 2, r2 = r1 + 14; g.beginPath(); g.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); g.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); g.stroke(); }
      if (e.kind === 'hit' && e.val) { g.fillStyle = '#fff'; g.font = '800 20px sans-serif'; g.fillText(e.val, x - 12, y - 30 - e.t); }
      g.restore();
    }
  }
  function drawHud(g, s, info) {
    const G = core.G;
    for (let p = 0; p < 2; p++) {
      const v = core.view(s, p), max = info.maxHp[p];
      const bw = 380, bx = p === 0 ? 30 : W - 30 - bw, by = 24;
      g.fillStyle = '#000a'; g.fillRect(bx - 3, by - 3, bw + 6, 24);
      g.fillStyle = '#5a1a1a'; g.fillRect(bx, by, bw, 18);
      const ww = bw * v.hp / max;
      g.fillStyle = v.hp / max < 0.25 ? '#ff5a3a' : '#ffd23a';
      if (p === 0) g.fillRect(bx + bw - ww, by, ww, 18); else g.fillRect(bx, by, ww, 18);
      g.fillStyle = '#fff'; g.font = '700 15px sans-serif'; g.textAlign = p === 0 ? 'left' : 'right';
      g.fillText(info.names[p] + (info.you === p ? '（あなた）' : ''), p === 0 ? bx : bx + bw, by + 40);
      const wins = s[p === 0 ? G.W0 : G.W1];
      for (let i = 0; i < 2; i++) { g.fillStyle = i < wins ? '#ffb02e' : '#ffffff30'; g.beginPath(); g.arc(p === 0 ? bx + bw - 8 - i * 20 : bx + 8 + i * 20, by + 34, 6, 0, 7); g.fill(); }
      if (v.combo >= 2 && (v.st === core.ST.HITSTUN || v.st === core.ST.AIRHIT)) {
        g.fillStyle = '#ffe08a'; g.font = '900 28px sans-serif';
        g.fillText(v.combo + ' HIT', p === 1 ? 40 : W - 40, 120);
      }
    }
    g.textAlign = 'center';
    g.fillStyle = '#fff'; g.font = '900 34px sans-serif';
    g.fillText(Math.ceil(s[G.TIMER] / 60), W / 2, 50);
    const ph = s[G.PHASE], pt = s[G.PT];
    let big = '';
    if (ph === core.PH.INTRO) big = pt < 45 ? 'ROUND ' + s[G.ROUND] : 'FIGHT!';
    else if (ph === core.PH.END) big = s[G.RWIN] === 2 ? 'DRAW' : (core.view(s, 0).hp === 0 || core.view(s, 1).hp === 0 ? 'K.O.' : 'TIME');
    else if (ph === core.PH.MATCH) { const r = s[G.RESULT]; big = r === -1 ? 'DRAW' : (info.you == null ? (r === 0 ? '1P WIN' : '2P WIN') : (r === info.you ? 'YOU WIN' : 'YOU LOSE')); }
    if (big) {
      g.font = '900 64px sans-serif'; g.lineWidth = 8; g.strokeStyle = '#000'; g.strokeText(big, W / 2, 250);
      g.fillStyle = '#ffb02e'; g.fillText(big, W / 2, 250);
    }
    g.textAlign = 'left';
  }
  function draw(canvas, s, info, withFx) {
    const g = canvas.getContext('2d');
    g.setTransform(canvas.width / W, 0, 0, canvas.height / Hh, 0, 0);
    drawStage(g);
    // 手前に来る方を後で描く（攻撃中の方を手前に）
    const order = core.view(s, 0).move ? [1, 0] : [0, 1];
    for (const p of order) drawFighter(g, s, p, info);
    if (withFx) drawFx(g, s);
    drawHud(g, s, info);
  }
  // 端末に合わせて描画解像度を決める（960×540 を基準に 1〜1.5倍）
  function sizeCanvas() {
    const cv = $('cv');
    const k = Math.min(1.5, Math.max(1, (window.devicePixelRatio || 1) * cv.clientWidth / W));
    const w = Math.round(W * k), h = Math.round(Hh * k);
    if (cv.width !== w) { cv.width = w; cv.height = h; }
  }
  addEventListener('resize', sizeCanvas);

  // ================= CPU =================
  function cpuInput(s, me, f) {
    const a = core.view(s, me), o = core.view(s, 1 - me);
    const dist = Math.abs(o.x - a.x), fwd = a.face > 0 ? R : L, back = a.face > 0 ? L : R;
    let h = Math.imul((f >> 3) ^ (me * 7919), 2654435761) >>> 0; h ^= h >>> 15;
    const r = h % 100;
    if (o.move && dist < 1500 && r < 55) return back | ((o.move === 3 || o.move === 4) ? D : 0);
    if (dist > 1150) return r < 6 ? (U | fwd) : fwd;
    if (r < 22) return (f & 4) ? P : 0;
    if (r < 40) return (f & 4) ? K : 0;
    if (r < 52) return D | ((f & 4) ? K : 0);
    if (r < 60) return U | fwd;
    return r < 80 ? back : 0;
  }

  // ================= 進行（共通の60Hzループ） =================
  let mode = null; // 'sim' | 'online'
  let loopOn = false, acc = 0, lastT = 0, fpsN = 0, fpsT = 0, fps = 0;
  let tickFn = null, renderFn = null;
  function startLoop(tick, render) {
    tickFn = tick; renderFn = render;
    if (loopOn) return;
    loopOn = true; lastT = performance.now(); acc = 0;
    requestAnimationFrame(frame);
  }
  function stopLoop() { loopOn = false; tickFn = renderFn = null; }
  function frame(t) {
    if (!loopOn) return;
    const dt = Math.min(500, t - lastT); lastT = t;
    acc += dt;
    let n = 0;
    while (acc >= 1000 / 60 && n < 5) {
      acc -= 1000 / 60; n++;
      if (tickFn && tickFn() === 'wait') { acc = Math.min(acc, 1000 / 60); break; }
    }
    if (acc > 200) acc = 200; // 大きく遅れたら追いつける分だけ
    fpsN++; if (t - fpsT > 1000) { fps = fpsN; fpsN = 0; fpsT = t; }
    if (renderFn) renderFn();
    requestAnimationFrame(frame);
  }
  function overlay(big, text, buttons) {
    $('ovBig').textContent = big || ''; $('ovText').innerHTML = text || '';
    const box = $('ovBtns'); box.innerHTML = '';
    for (const b of (buttons || [])) {
      const el = document.createElement('button'); el.className = 'btn' + (b.main ? ' main' : ''); el.textContent = b.label; el.onclick = b.fn; box.appendChild(el);
    }
    $('ov').classList.toggle('on', !!(big || text));
  }
  function warn(t) { const w = $('warn'); w.textContent = t || ''; w.style.display = t ? 'block' : 'none'; }

  // ================= 練習・擬似回線（1台で2端末ぶん動かす） =================
  function startSim(showPanel) {
    mode = 'sim';
    show('game'); overlay(); warn(''); sizeCanvas();
    $('sim').classList.toggle('on', showPanel);
    $('netinfo').textContent = '';
    const cfg = core.makeConfig(null, null, false);
    const info = { names: ['あなた', 'CPU'], colors: ['#3fa0ff', '#ff6a4a'], maxHp: [cfg.players[0].hp, cfg.players[1].hp], you: 0 };
    let link = { rtt: 0, jit: 0, loss: 0, cutUntil: 0 };
    const read = () => {
      link.rtt = +$('sRtt').value; link.jit = +$('sJit').value; link.loss = +$('sLoss').value / 100;
      $('sRttV').textContent = link.rtt + 'ms'; $('sJitV').textContent = link.jit + 'ms'; $('sLossV').textContent = Math.round(link.loss * 100) + '%';
    };
    ['sRtt', 'sJit', 'sLoss'].forEach(id => $(id).oninput = read); read();
    $('sCut').onclick = () => { link.cutUntil = performance.now() + 3000; };
    let q = [], sessions = null;
    const make = () => {
      const dSel = $('sDelay').value;
      const delay = dSel === 'auto' ? (showPanel ? RB.chooseDelay(link.rtt, link.jit) : 1) : +dSel;
      const seed = (Math.random() * 2 ** 31) | 0;
      q = []; played.clear(); fx.length = 0;
      sessions = [0, 1].map(p => new RB.Session({
        core, cfg, seed, local: p, delay, maxPred: 8, hist: 120,
        send: (buf) => {
          const now = performance.now();
          if (now < link.cutUntil || Math.random() < link.loss) return;
          q.push({ t: now + link.rtt / 2 + (Math.random() * 2 - 1) * link.jit, to: 1 - p, buf });
        }
      }));
      sessions[0].eventSink = (f, evs) => onEvents(f, evs);
      return delay;
    };
    let delay = make();
    $('sDelay').onchange = () => { delay = make(); };
    let endT = 0;
    startLoop(() => {
      const now = performance.now();
      q.sort((a, b) => a.t - b.t);
      while (q.length && q[0].t <= now) { const it = q.shift(); sessions[it.to].onPacket(it.buf); }
      const r0 = sessions[0].tick(readInput());
      const b = sessions[1];
      b.tick(cpuInput(b.state, 1, b.frame));
      warn(r0 === 'stall' ? '通信待ち（相手の入力が届いていません）' : '');
      const s = sessions[0].state;
      if (s[core.G.PHASE] === core.PH.MATCH && s[core.G.PT] > 120 && !endT) {
        endT = now;
        const r = s[core.G.RESULT];
        overlay(r === 0 ? 'YOU WIN' : r === 1 ? 'YOU LOSE' : 'DRAW', '', [
          { label: 'もう一度', main: true, fn: () => { overlay(); endT = 0; delay = make(); } },
          { label: 'メニューへ', fn: () => quitToMenu() }
        ]);
      }
      return r0 === 'stall' ? 'wait' : 'ok';
    }, () => {
      sizeCanvas();
      draw($('cv'), sessions[0].state, info, true);
      if (showPanel) {
        draw($('cv2'), sessions[1].state, info, false);
        const a = sessions[0].stats, c = sessions[1];
        $('sStats').textContent = `ディレイ${delay}F 戻り最大${a.maxRollback}F（${a.rollbacks}回）待ち${a.stalls} 照合${a.hashChecks} ズレ${a.desyncs + c.stats.desyncs} 描画${fps}fps`;
      }
    });
  }
  function quitToMenu() {
    stopLoop(); overlay(); warn('');
    if (online) { location.href = location.pathname + location.search; return; }
    show('scr-menu');
  }
  $('mPractice').onclick = () => { audio.unlock(); startSim(false); };
  $('mSim').onclick = () => { audio.unlock(); startSim(true); };
  $('back').onclick = () => {
    if (mode === 'online' && onl.session && !onl.ended) {
      if (!confirm('対戦をやめますか？')) return;
      online.send({ t: 'abort', reason: 'quit' });
    }
    if (mode === 'online') { stopLoop(); overlay(); warn(''); show('scr-lobby'); mode = null; onl.session = null; return; }
    quitToMenu();
  };

  // ================= オンライン =================
  const params = new URLSearchParams(location.search);
  const roomId = params.get('r'), roomKey = params.get('k');
  let online = null;
  const onl = {
    slot: -1, room: null, chars: [], hello: null, assets: {}, loading: {}, loadedSig: '', quality: null, measuring: false,
    session: null, match: null, early: [], ended: false, resultSent: false, lastStats: 0, myName: LS.get('name', ''), pathReady: false
  };
  const charUrl = (id, name) => `chars/${id}/${name}?r=${encodeURIComponent(roomId)}&k=${encodeURIComponent(roomKey)}`;

  function lobbyStatus(t, pct) {
    $('lStatus').textContent = t;
    $('lBar').style.display = pct == null ? 'none' : 'block';
    if (pct != null) $('lBar').firstElementChild.style.width = Math.round(pct * 100) + '%';
  }
  function renderLobby() {
    const room = onl.room; if (!room) return;
    $('lRoom').textContent = 'ROOM ' + room.id + (room.rule === 'stats' ? '・性能あり' : '');
    $('lName').textContent = onl.myName || 'プレイヤー' + (onl.slot + 1);
    $('lPlayers').innerHTML = room.players.map((p, i) => {
      if (!p) return `<div class="pl"><b>${i + 1}P</b><div class="mu">まだ来ていません</div></div>`;
      const c = onl.chars.find(x => x.id === p.char);
      return `<div class="pl ${i === onl.slot ? 'me' : ''}"><b>${esc(p.name)}</b>${i === onl.slot ? '（あなた）' : ''}<div>${c ? esc(c.name) : '<span class="mu">選択中…</span>'}</div>
        <span class="chip ${p.connected ? 'ok' : 'ng'}">${p.connected ? '接続' : '切断'}</span>${p.loaded ? '<span class="chip ok">準備物OK</span>' : ''}${p.ready ? '<span class="chip ok">準備OK</span>' : ''}${p.path ? `<span class="chip">${p.path === 'direct' ? '直接' : 'Mac経由'}</span>` : ''}</div>`;
    }).join('');
    const me = room.players[onl.slot] || {};
    $('lChars').innerHTML = onl.chars.map(c => {
      const a = onl.assets[c.id + '@' + c.version];
      const pic = a && a.thumbUrl ? `style="background-image:url(${a.thumbUrl})"` : '';
      return `<div class="ch ${me.char === c.id ? 'sel' : ''}" data-c="${esc(c.id)}"><div class="pic" ${pic}>${pic ? '' : `<span style="background:${esc(c.color)}"></span>`}</div>${esc(c.name)}</div>`;
    }).join('') || '<div class="mu">キャラクターが登録されていません（Macの管理画面で登録）</div>';
    updateReady();
  }
  function updateReady() {
    const room = onl.room; if (!room) return;
    const me = room.players[onl.slot] || {}, op = room.players[1 - onl.slot];
    const btn = $('lReady');
    let st = '', can = false;
    if (room.phase === 'playing') st = '対戦中です';
    else if (!online.wsOpen) st = 'Macにつなぎ直しています…';
    else if (!me.char) st = 'キャラクターを選んでください';
    else if (!op || !op.connected) st = '相手を待っています（招待URLを送ってください）';
    else if (!op.char) st = '相手がキャラクターを選んでいます';
    else if (!me.loaded) st = onl.loadingText || '素材を取り寄せています…';
    else if (!onl.pathReady) st = '相手との通信路をつくっています…';
    else if (!onl.quality) st = '回線を測っています…';
    else if (!me.ready) { st = '準備OKを押してください'; can = true; }
    else if (!op.ready) { st = '相手の準備を待っています'; can = true; }
    else st = 'まもなく開始…';
    if (!onl.loadingPct || me.loaded) lobbyStatus(st, null); else lobbyStatus(st, onl.loadingPct);
    btn.disabled = !can;
    btn.textContent = me.ready ? '準備OK（取り消す）' : '準備OK';
    btn.classList.toggle('wait', !!me.ready);
    const q = onl.quality;
    $('lInfo').textContent = q ? `回線：${q.path === 'direct' ? '直接' : 'Mac経由'}・往復${q.rtt}ms・揺らぎ${q.jitter}ms・欠落${(q.loss * 100).toFixed(0)}%${q.rtt > 150 ? '（遅め。遊べますが動きが戻りやすくなります）' : ''}` : '';
  }
  $('lChars').addEventListener('click', (e) => {
    const el = e.target.closest('.ch'); if (!el || !online) return;
    audio.unlock();
    LS.set('lastChar', el.dataset.c);
    online.send({ t: 'select', char: el.dataset.c });
  });
  $('lReady').onclick = () => {
    audio.unlock();
    const me = onl.room && onl.room.players[onl.slot];
    online.send({ t: 'ready', ready: !(me && me.ready) });
  };
  $('lNameEdit').onclick = (e) => {
    e.preventDefault();
    const n = prompt('名前（12文字まで）', onl.myName || '');
    if (n == null) return;
    onl.myName = n.trim().slice(0, 12); LS.set('name', onl.myName);
    online.send({ t: 'name', name: onl.myName });
  };

  // 2人ぶんのキャラ素材をそろえて、そろったら Mac に知らせる
  async function ensureAssets() {
    const room = onl.room; if (!room) return;
    const ids = room.players.map(p => p && p.char);
    const mans = ids.map(id => onl.chars.find(c => c.id === id));
    // 自分の分だけでも先に取り寄せる
    const want = mans.filter(Boolean);
    for (const m of want) {
      const k = m.id + '@' + m.version;
      if (onl.assets[k] || onl.loading[k]) continue;
      onl.loading[k] = OF.assets.ensure(m, charUrl, (done, total) => {
        onl.loadingPct = total ? done / total : 0;
        onl.loadingText = `素材を取り寄せています（${m.name}）${Math.round(onl.loadingPct * 100)}%`;
        updateReady();
      }).then(a => { onl.assets[k] = a; delete onl.loading[k]; onl.loadingPct = null; onl.loadingText = ''; renderLobby(); ensureAssets(); })
        .catch(err => { delete onl.loading[k]; onl.loadingText = '素材を取得できません：' + err.message; updateReady(); setTimeout(ensureAssets, 4000); });
    }
    if (mans[0] && mans[1]) {
      const sig = mans.map(m => m.id + '@' + m.version).join(',');
      const ready = mans.every(m => onl.assets[m.id + '@' + m.version]);
      const meSrv = room.players[onl.slot];
      if (ready && (onl.loadedSig !== sig || (meSrv && !meSrv.loaded && performance.now() - (onl.loadedAt || 0) > 800))) {
        onl.loadedAt = performance.now();
        onl.loadedSig = sig;
        online.send({ t: 'loaded', chars: mans.map(m => ({ id: m.id, version: m.version, combat: (m.files.find(f => f.name === 'combat.json') || {}).sha256 || '' })) });
      }
    }
  }

  async function refreshChars() {
    try { const r = await fetch(`api/chars?r=${encodeURIComponent(roomId)}&k=${encodeURIComponent(roomKey)}`, { cache: 'no-store' }); const j = await r.json(); if (j.chars) onl.chars = j.chars; } catch (e) {}
    onl.loadedSig = ''; renderLobby(); ensureAssets();
  }

  function startPathIfNeeded() {
    const room = onl.room;
    const op = room && room.players[1 - onl.slot];
    if (!op || !op.connected || onl.pathStarted || !onl.hello || mode === 'online') return;
    onl.pathStarted = true; onl.pathReady = false; onl.quality = null;
    online.startPath(onl.slot === 0, onl.hello.iceServers, 7000);
  }
  async function onPath(p) {
    onl.pathReady = true;
    online.send({ t: 'path', path: p });
    updateReady();
    // 回線を測る（スマホ側の操作はいらない）
    onl.measuring = true;
    const q = await online.measure(1500);
    onl.measuring = false;
    onl.quality = q;
    online.send({ t: 'quality', rtt: q.rtt, jitter: q.jitter, loss: q.loss, path: online.path });
    updateReady();
  }

  function startOnline() {
    mode = null;
    show('scr-lobby');
    lobbyStatus('Macにつないでいます…', null);
    const cidKey = 'cid.' + roomId;
    online = new OF.Net({
      room: roomId, key: roomKey, cid: LS.get(cidKey, ''), name: onl.myName,
      onState: (s) => {
        if (s === 'closed') { updateReady(); }
        if (s === 'fallback' && mode === 'online') { /* 直接が切れたら自動で Mac 経由へ */ }
      },
      onPath: (p) => onPath(p),
      onBinary: (buf) => {
        if (onl.session) onl.session.onPacket(buf);
        else if (onl.early.length < 400) onl.early.push(buf);
      },
      onMsg: (m) => onMessage(m)
    });
    online.connect();
    function onMessage(m) {
      if (m.t === 'hello') {
        onl.hello = m; onl.slot = m.slot; onl.room = m.room; onl.chars = m.chars || [];
        LS.set(cidKey, m.cid);
        if (m.core !== core.VERSION) {
          // ゲーム本体の版が Mac と違う：新しい版を読み込む（1回だけ）
          let tried = false; try { tried = sessionStorage.getItem('onlineFight.reloaded') === m.core; sessionStorage.setItem('onlineFight.reloaded', m.core); } catch (e) {}
          if (!tried) { updateApp(true); return; }
          lobbyStatus('ゲームの版が合いません。ページを開き直してください。', null); return;
        }
        // 前回のキャラを自動で選ぶ
        const me = m.room.players[m.slot];
        const last = LS.get('lastChar', '');
        if (me && !me.char) {
          const pick = onl.chars.find(c => c.id === last) || (onl.chars.length === 1 ? onl.chars[0] : null);
          if (pick) online.send({ t: 'select', char: pick.id });
        }
        onl.pathStarted = false;
        renderLobby(); ensureAssets(); startPathIfNeeded();
        if (m.match && m.room.phase === 'playing' && !onl.session) {
          // 対戦中に開き直した：この試合は続けられないので中断を伝える
          online.send({ t: 'abort', reason: 'reload' });
        }
      } else if (m.t === 'room') {
        const prev = onl.room;
        onl.room = m.room;
        // キャラが増えていたら一覧を取り直す
        const unknown = m.room.players.some(p => p && p.char && !onl.chars.find(c => c.id === p.char));
        if (unknown) refreshChars();
        renderLobby(); ensureAssets();
        const op = m.room.players[1 - onl.slot];
        const opPrev = prev && prev.players[1 - onl.slot];
        if (op && op.connected && (!opPrev || !opPrev.connected)) { if (mode === 'online') onl.repathAfter = true; else onl.pathStarted = false; }
        startPathIfNeeded();
      } else if (m.t === 'peer') {
        // 対戦中は直接の通信路を残す（Mac から切れても直接つながっていれば続く）
        if (!m.connected && mode !== 'online') { onl.pathStarted = false; onl.pathReady = false; onl.quality = null; online.resetPeer(); online.path = null; }
        if (!m.connected && mode === 'online') onl.repathAfter = true;
        if (mode === 'online' && !m.connected) warn('相手が Mac から切れました（直接つながっていれば続きます）');
        updateReady();
      } else if (m.t === 'start') {
        beginMatch(m.match);
      } else if (m.t === 'end') {
        endMatch(m);
      } else if (m.t === 'error') {
        if (m.code === 'reload-chars') refreshChars();
        else lobbyStatus(m.msg, null);
      }
    }
  }

  function beginMatch(match) {
    const room = onl.room;
    const mans = match.chars.map(c => onl.chars.find(x => x.id === c.id));
    const as = mans.map(m => m && onl.assets[m.id + '@' + m.version]);
    if (!as[0] || !as[1]) { online.send({ t: 'abort', reason: 'no-assets' }); return; }
    const cfg = core.makeConfig(as[0].combat && as[0].combat.stats, as[1].combat && as[1].combat.stats, match.rule === 'stats');
    const info = {
      names: room.players.map((p, i) => (p && p.name) || (i + 1) + 'P'),
      colors: as.map((a, i) => (a.combat && a.combat.color) || (i ? '#ff6a4a' : '#3fa0ff')),
      maxHp: [cfg.players[0].hp, cfg.players[1].hp], you: onl.slot,
      charNames: mans.map(m => m.name)
    };
    onl.match = match; onl.ended = false; onl.resultSent = false; onl.stallSince = 0;
    played.clear(); fx.length = 0;
    const sess = new RB.Session({
      core, cfg, seed: match.seed, local: onl.slot, delay: match.delay, maxPred: match.maxPred || 8, hist: 120,
      send: (buf) => online.sendData(buf),
      onDesync: (inf) => { online.send({ t: 'abort', reason: 'desync' }); overlay('同期ずれ', '両方の画面の結果がずれたため、この試合は中断しました。ログに記録しました。', [{ label: 'ルームへ戻る', main: true, fn: backToLobby }]); onl.ended = true; }
    });
    sess.eventSink = (f, evs) => onEvents(f, evs);
    if (match.path === 'relay') online.path = 'relay';
    for (const b of onl.early.splice(0)) sess.onPacket(b);
    onl.session = sess;
    mode = 'online';
    show('game'); $('sim').classList.remove('on'); overlay(); warn(''); sizeCanvas();
    let tickN = 0;
    startLoop(() => {
      const s = onl.session; if (!s) return 'ok';
      const r = s.tick(onl.ended ? 0 : (window.OF_DEBUG.autoplay ? cpuInput(s.state, onl.slot, s.frame) : readInput()));
      tickN++;
      const now = performance.now();
      if (tickN % 30 === 0) online.ping();
      if (r === 'stall') {
        if (!onl.stallSince) onl.stallSince = now;
        const quiet = now - (online.lastRecv || now);
        if (now - onl.stallSince > 400) warn(quiet > 3000 ? `相手の通信が途切れています…（${Math.floor(quiet / 1000)}秒）` : '通信待ち');
        if (quiet > 15000 && !onl.ended) { online.send({ t: 'abort', reason: 'timeout' }); onl.ended = true; overlay('通信が切れました', '15秒以上、相手の入力が届きませんでした。', [{ label: 'ルームへ戻る', main: true, fn: backToLobby }]); }
      } else if (onl.stallSince) { onl.stallSince = 0; warn(''); }
      // 試合終了：確定した結果だけを送る
      const st = s.state, G = core.G;
      if (!onl.resultSent && st[G.PHASE] === core.PH.MATCH && s.confirmedFrame() >= s.frame - 1) {
        onl.resultSent = true;
        const endFrame = st[G.FRAME] - st[G.PT];
        const sum = [st[G.RESULT], st[G.W0], st[G.W1], core.view(st, 0).hp, core.view(st, 1).hp, endFrame].join(',');
        online.send({ t: 'result', no: match.no, result: st[G.RESULT], frames: endFrame, hash: OF.sha.sha256js(new TextEncoder().encode(sum)).slice(0, 16) });
        sendStats(true);
      }
      if (now - onl.lastStats > 2000) sendStats(false);
      return r === 'stall' ? 'wait' : 'ok';
    }, () => {
      sizeCanvas();
      if (!onl.session) return;
      draw($('cv'), onl.session.state, info, true);
      const q = online.quality(0), st = onl.session.stats;
      $('netinfo').textContent = `${online.path === 'direct' ? '直接' : 'Mac経由'} 往復${q.rtt === 999 ? '-' : q.rtt}ms ディレイ${match.delay}F 戻り${st.maxRollback}F ${fps}fps`;
    });
  }
  function sendStats(force) {
    const s = onl.session; if (!s) return;
    onl.lastStats = performance.now();
    const q = online.quality(0);
    online.send({ t: 'stats', stats: { rtt: q.rtt, jitter: q.jitter, loss: null, path: online.path, delay: s.delay, maxRollback: s.stats.maxRollback, rollbacks: s.stats.rollbacks, stalls: s.stats.stalls, syncWaits: s.stats.syncWaits, desyncs: s.stats.desyncs, hashChecks: s.stats.hashChecks, frame: s.frame, fps } });
  }
  function endMatch(m) {
    onl.ended = true;
    if (mode !== 'online') return;
    const res = m.results && m.results[onl.slot];
    const r = res && res.result;
    let big = '終了', text = '';
    if (m.reason === 'finished') {
      big = r === -1 ? 'DRAW' : (r === onl.slot ? 'YOU WIN' : 'YOU LOSE');
      text = m.agree ? '両方の結果が一致しました。' : '結果の照合が合いませんでした（ログに記録）。';
    } else if (/quit/.test(m.reason)) text = '相手が対戦をやめました。';
    else if (/desync/.test(m.reason)) { big = '同期ずれ'; text = '結果がずれたため中断しました。'; }
    else text = '対戦が中断されました（' + esc(m.reason) + '）';
    setTimeout(() => overlay(big, text, [
      { label: 'もう一度（準備OK）', main: true, fn: () => { backToLobby(); online.send({ t: 'ready', ready: true }); } },
      { label: 'キャラを変える', fn: backToLobby }
    ]), m.reason === 'finished' ? 600 : 0);
  }
  function backToLobby() {
    stopLoop(); overlay(); warn(''); onl.session = null; mode = null; onl.early = [];
    show('scr-lobby');
    if (onl.repathAfter || !online.path) { onl.repathAfter = false; onl.pathStarted = false; onl.pathReady = false; onl.quality = null; }
    renderLobby(); startPathIfNeeded();
    if (swWaiting) applyUpdate();
  }

  // ================= PWA（基本パックの保存と更新） =================
  let swWaiting = null;
  function applyUpdate() {
    if (!swWaiting || mode === 'online') return;
    swWaiting.postMessage('skip');
  }
  function updateApp(force) {
    if (!('serviceWorker' in navigator)) { location.reload(); return; }
    navigator.serviceWorker.getRegistration().then(reg => {
      if (!reg) return location.reload();
      reg.update().then(() => { if (reg.waiting) { swWaiting = reg.waiting; applyUpdate(); } else location.reload(); }).catch(() => location.reload());
    });
  }
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').then(reg => {
      const check = () => { if (reg.waiting && navigator.serviceWorker.controller) { swWaiting = reg.waiting; $('lUpdate').classList.remove('hide'); if (mode !== 'online') applyUpdate(); } };
      check();
      reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed') check(); }); });
    }).catch(() => {});
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && mode !== 'online') { reloading = true; location.reload(); } });
  }
  $('lUpdate').onclick = (e) => { e.preventDefault(); applyUpdate(); };

  // ================= 起動 =================
  if (roomId && roomKey) {
    startOnline();
    OF.assets.storageInfo().then(i => { onl.storage = i; });
  } else {
    show('scr-menu');
    $('mNote').textContent = location.protocol === 'file:' ? 'ファイルを直接開くと一部が動きません。サーバーから開いてください。' : '';
  }
  window.OF_DEBUG = { autoplay: false, onl, get online() { return online; }, readInput, cpuInput };
})();
