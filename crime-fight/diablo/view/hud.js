/* 見た目の層：画面の文字と図（体力・階・メリケンサック・ロック中の敵の体力・コンボ・案内・地図・開発表示・判定）
   裏の canvas に1回描いてモニターの位置へ写す（ベルトの hud と同じ作り） */
window.DIA = window.DIA || {};
DIA.hud = (function () {
  let cv = null, cx = null, off = null, ox = null, rect = null, w = null, msgs = [], dev = false, boxes = false, fps = 60, fpsN = 0, fpsT = 0, dpr = 1, seen = null, seenDepth = -1;
  const T = () => DIA.TUNING;
  function init() {
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'diaHud'; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4'; document.body.appendChild(cv); cx = cv.getContext('2d'); off = document.createElement('canvas'); ox = off.getContext('2d'); }
    cv.style.display = 'block'; msgs = [];
    try { dev = localStorage.getItem('crimeFight.diabloDev') === '1'; boxes = localStorage.getItem('crimeFight.diabloBox') === '1'; } catch (e) { }
  }
  function start(world) { w = world; msgs = []; seen = null; seenDepth = -1; }
  function stop() { if (cv) cv.style.display = 'none'; w = null; }
  function layout(r) { rect = r; dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); off.width = Math.round(r.w * dpr); off.height = Math.round(r.h * dpr); }
  function toggleDev() { dev = !dev; try { localStorage.setItem('crimeFight.diabloDev', dev ? '1' : '0'); } catch (e) { } }
  function toggleBoxes() { boxes = !boxes; try { localStorage.setItem('crimeFight.diabloBox', boxes ? '1' : '0'); } catch (e) { } }
  function say(text, o) { o = o || {}; msgs.push(Object.assign({ text, t: 0, life: o.life || 1.4, size: o.size || 1, col: o.col || '#fff', y: o.y == null ? .36 : o.y }, o)); if (msgs.length > 6) msgs.shift(); }
  const kName = it => DIA.KNUCKLES[it.tier].name + ' 攻撃+' + it.atk + '%';
  function onEvent(e) {
    switch (e.t) {
      case 'room': say('敵だ！', { col: '#ffd400', life: .9 }); break;
      case 'cleared': say('部屋を片付けた', { col: '#9f9', size: .7, life: 1.1 }); break;
      case 'boss': say('BOSS', { size: 1.8, col: '#ff4040', life: 2 }); break;
      case 'bossKO': say('真犯人を倒した', { size: 1.1, col: '#ffd400', life: 2.4 }); break;
      case 'stairs': say('階段が開いた（ボス部屋の真ん中）', { col: '#5ad8ff', y: .5, size: .7, life: 3 }); break;
      case 'descend': say('下の階へ…', { col: '#5ad8ff', size: .9, life: .8 }); break;
      case 'floor': say('地下 ' + e.depth + ' 階', { size: 1.4, col: '#fff', life: 1.8 }); break;
      case 'over': say('GAME OVER', { size: 1.6, col: '#f44', life: 99 }); break;
      case 'pick': say('+' + e.heal + ' ' + e.name, { col: '#7f7', y: .5, size: .7, life: .9 }); break;
      case 'equip': say('装備：' + kName(e.it), { col: '#ffd400', y: .52, size: .65, life: 1.8 }); break;
      case 'weaker': say(kName(e.it) + '（今のほうが強い）', { col: '#aaa', y: .56, size: .55, life: 1.4 }); break;
      case 'banner': if (e.cls === 'rc' || /投げ|抜け|カウンター/.test(e.text)) say(e.text, { y: .2, life: .7, size: .7, col: e.cls === 'rc' ? '#ff6ad5' : '#fff' }); break;
      case 'allRange': say('全方位！', { col: '#5ad8ff', y: .25, life: .6, size: .8 }); break;
    }
  }
  /* ---------- 1枚の画面 ---------- */
  function paint(dt) {
    const W = off.width, H = off.height, g = ox, u = H / 216, p = w.pl[0];
    g.clearRect(0, 0, W, H); g.textBaseline = 'top'; g.lineJoin = 'round';
    const font = (px, b) => g.font = (b ? 'bold ' : '') + Math.round(px * u) + 'px system-ui,sans-serif';
    const text = (s, x, y, col, al) => { g.textAlign = al || 'left'; g.lineWidth = 3 * u; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(s, x, y); g.fillStyle = col || '#fff'; g.fillText(s, x, y); };
    // 体力
    const bw = W * .4, x = 6 * u, y = 5 * u, k = Math.max(0, p.f.hp) / T().hpMax;
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - u, y - u, bw + 2 * u, 5 * u);
    g.fillStyle = k < .3 ? '#f44' : p.f.rage ? '#ff6ad5' : '#ffd400'; g.fillRect(x, y, bw * k, 3 * u);
    font(7, true); text('地下' + w.depth + '階　' + (p.equip ? kName(p.equip) : '素手'), x, y + 5 * u, '#ddd');
    // ロック中の敵
    const tg = w.en.find(e => e.id === p.lock && e.alive) || (w.st.boss && w.st.boss.alive && w.st.boss.f.state !== 'ko' ? w.st.boss : null);
    if (tg) { const y2 = 25 * u, k2 = Math.max(0, tg.f.hp) / tg.hpMax; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - u, y2 - u, bw + 2 * u, 4 * u); g.fillStyle = DIA.ENEMIES[tg.kind].boss ? '#f44' : '#e0e0e0'; g.fillRect(x, y2, bw * k2, 2 * u); font(6, true); text(DIA.ENEMIES[tg.kind].name, x, y2 + 3 * u, '#ccc'); }
    // コンボ
    const ce = w.en.find(e => e.id === w.combo.ent), combo = ce && ce.alive && ce.f.combo > 1 ? ce.f.combo : 0;
    if (combo) { font(16, true); text(combo + ' HIT', W - 8 * u, H * .3, '#ffd400', 'right'); }
    font(7, true); text(String(w.score.pts).padStart(7, '0'), W / 2, 4 * u, '#fff', 'center');
    minimap(g, W, H, u);
    for (let i = msgs.length - 1; i >= 0; i--) { const m = msgs[i]; m.t += dt; if (m.t > m.life) { msgs.splice(i, 1); continue; } const a = Math.min(1, (m.life - m.t) / .25, m.t / .08); g.globalAlpha = a; font(14 * m.size, true); text(m.text, W / 2, H * m.y, m.col, 'center'); g.globalAlpha = 1; }
    if (boxes) drawBoxes(g, W, H, u);
    if (boxes || dev) frameMeter(g, W, H, u);
    if (dev) { font(6); g.textAlign = 'left'; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, H - 34 * u, 140 * u, 20 * u);
      g.fillStyle = '#9f9'; g.fillText(fps.toFixed(0) + 'fps  敵 ' + w.en.filter(e => e.alive).length + '  破片 ' + BELT.shards.count + '  音 ' + BELT.sound.voices, 3 * u, H - 33 * u);
      g.fillText('F' + w.frame + '  部屋 ' + w.st.room + '  ' + p.f.state + '  hash ' + (w.hashes[w.hashes.length - 1] || '-'), 3 * u, H - 25 * u); }
  }
  // 地図：近くを通ったマスだけ（右上）
  function minimap(g, W, H, u) {
    const D = w.dg, p = w.pl[0], t = T().tile;
    if (!seen || seenDepth !== w.depth) { seen = new Uint8Array(D.W * D.H); seenDepth = w.depth; }
    const pi = Math.floor(p.px / t), pj = Math.floor(p.pz / t), ri = D.roomAt[pj * D.W + pi];
    for (let j = pj - 3; j <= pj + 3; j++) for (let i = pi - 3; i <= pi + 3; i++) if (i >= 0 && j >= 0 && i < D.W && j < D.H) seen[j * D.W + i] = 1;
    if (ri >= 0) { const r = D.rooms[ri]; for (let j = r.y0 - 1; j <= r.y0 + r.h; j++) for (let i = r.x0 - 1; i <= r.x0 + r.w; i++) if (i >= 0 && j >= 0 && i < D.W && j < D.H) seen[j * D.W + i] = 1; }
    const s = Math.max(1, Math.floor(54 * u / Math.max(D.W, D.H))), x0 = W - D.W * s - 5 * u, y0 = 14 * u;
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x0 - 2, y0 - 2, D.W * s + 4, D.H * s + 4);
    for (let j = 0; j < D.H; j++) for (let i = 0; i < D.W; i++) { const k = j * D.W + i; if (!seen[k] || D.tiles[k]) continue; const r = D.roomAt[k]; g.fillStyle = r >= 0 && D.rooms[r].boss ? 'rgba(220,80,80,.75)' : 'rgba(200,200,190,.6)'; g.fillRect(x0 + i * s, y0 + j * s, s, s); }
    if (D.stairs && D.stairs.open) { g.fillStyle = '#5ad8ff'; g.fillRect(x0 + D.stairs.px / t * s - s, y0 + D.stairs.pz / t * s - s, s * 2, s * 2); }
    for (const e of w.en) if (e.alive && e.f.state !== 'ko' && seen[Math.floor(e.pz / t) * D.W + Math.floor(e.px / t)]) { g.fillStyle = '#f55'; g.fillRect(x0 + e.px / t * s - 1, y0 + e.pz / t * s - 1, 2, 2); }
    g.fillStyle = '#ffd400'; g.fillRect(x0 + p.px / t * s - 1.5, y0 + p.pz / t * s - 1.5, 3, 3);
  }
  // 判定：やられ判定の円と、出ている攻撃の届く範囲（床の上）
  function drawBoxes(g, W, H, u) {
    const P = (x, z) => { const q = DIA.view.project(x, .05, z); return [q[0] * W, q[1] * H]; };
    const poly = (pts, col, fill) => { g.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1]); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.strokeStyle = col; g.lineWidth = Math.max(1, u * .6); g.stroke(); if (fill) { g.fillStyle = fill; g.fill(); } };
    const circ = (x, z, r) => Array.from({ length: 16 }, (_, i) => [x + Math.cos(i / 16 * 6.283) * r, z + Math.sin(i / 16 * 6.283) * r]);
    for (const e of w.pl.concat(w.en)) { if (!e.alive || e.gone) continue; poly(circ(e.px, e.pz, T().hurtR * (e.scale || 1)), e.team === 0 ? '#4af' : '#6f6');
      const a = e.f.atk; if (!a || !a.def.hits) continue;
      for (const h of a.def.hits) { if (!(a.f >= h.st && a.f < h.st + h.act)) continue; const sc = e.scale || 1, reach = ((h.reach != null ? h.reach : .8) + .18 + T().reachAdj) * sc, c = Math.cos(e.ang), s = Math.sin(e.ang);
        const L = (f, sd) => [e.px + c * f - s * sd, e.pz + s * f + c * sd];
        if (h.arc) { const n = 12, half = Math.min(Math.PI, h.arc / 2 * Math.PI / 180), pts = h.arc >= 360 ? [] : [[e.px, e.pz]]; for (let i = 0; i <= n; i++) { const t = -half + 2 * half * i / n; pts.push([e.px + Math.cos(e.ang + t) * reach, e.pz + Math.sin(e.ang + t) * reach]); } poly(pts, '#f33', 'rgba(255,40,40,.25)'); }
        else { const wd = T().defaultWidth * sc; poly([L(-.1, -wd), L(reach, -wd), L(reach, wd), L(-.1, wd)], '#f33', 'rgba(255,40,40,.25)'); } } }
  }
  function frameMeter(g, W, H, u) {
    const p = w.pl[0], a = p && p.f.atk; if (!a) return; const d = a.def, n = Math.min(60, d.total || 0); if (!n) return;
    const cw = Math.min(4 * u, (W * .7) / n), x0 = (W - cw * n) / 2, y = H - 8 * u;
    for (let i = 0; i < n; i++) { const fr = i + 1; let col = '#2f6dd8'; for (const h of d.hits) { if (fr <= h.st) { col = '#2fbf5a'; break; } if (fr <= h.st + h.act) { col = '#e83434'; break; } }
      g.fillStyle = col; g.fillRect(x0 + i * cw, y, cw - Math.max(1, u * .3), 4 * u); if (fr === a.f) { g.fillStyle = '#fff'; g.fillRect(x0 + i * cw, y - 2 * u, cw, 1.5 * u); } }
    const h0 = d.hits[0]; g.font = Math.round(5 * u) + 'px monospace'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(d.name + (h0 ? ' ' + (h0.st + 1) + 'F/' + h0.act + '/' + (d.total - h0.st - h0.act) : ''), x0, y - 8 * u);
  }
  function draw(dt) {
    if (!w || !cv || !rect) return; fpsN++; fpsT += dt; if (fpsT >= .5) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; }
    paint(dt); cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
    cx.drawImage(off, rect.x * dpr, rect.y * dpr, rect.w * dpr, rect.h * dpr);
  }
  return { init, start, stop, layout, draw, onEvent, say, toggleDev, toggleBoxes, get dev() { return dev; }, get boxes() { return boxes; }, get fps() { return fps; } };
})();
