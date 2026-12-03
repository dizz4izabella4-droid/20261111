/* ダンジョン（見下ろし・T モード基準）の入口（window.CF_DIABLO）。格闘の frame()・resize()・戻るボタンは、active の間これに任せる
   進行は 60 回/秒の固定（DT）。1回ごとに controls のビットを sim.step に渡す。描画は毎フレーム1回（ベルトと同じ作り） */
(function () {
  const C = window.CF_CORE, T = () => DIA.TUNING;
  let w = null, cast = null, acc = 0, paused = false, prevMode = 'T', ending = false, seed = 1, loading = false, np = 1, split = null;
  const menu = document.createElement('div'); menu.id = 'diaMenu'; document.body.appendChild(menu);
  const coarse = () => !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);

  /* ---------- 登場人物（プレイヤー＋敵の入れ物）。最初の1回だけ作り、やり直し・次の階では使い回す ---------- */
  async function makeCast() {
    const pl = [new C.Fighter(await C.freshEntry(C.ENT.p1), 0)], pool = [];
    if (np > 1) pl.push(new C.Fighter(await C.freshEntry(C.ENT.p2), 0));
    for (let i = 0; i < T().enemyMax; i++) pool.push({ f: new C.Fighter(C.tint(await C.sampleEntry('敵' + (i + 1)), 0xf2f2f2), 1) });
    pool.push({ f: new C.Fighter(C.tint(await C.sampleEntry('ボス'), DIA.ENEMIES.boss.color), 1), boss: true });
    for (const s of pl.concat(pool.map(p => p.f))) s.R.root.visible = false;
    return { pl, pool };
  }
  const newWorld = (sd, quiet) => DIA.world.create({ seed: sd, players: cast.pl, pool: cast.pool, method: DIA.METHODS.top, quiet });
  function begin(sd) {
    seed = sd >>> 0; DIA.view.stop(); w = newWorld(seed, false); acc = 0; paused = false; ending = false; menu.classList.remove('on');
    DIA.sim.enter(w); DIA.view.start(w, C); DIA.hud.start(w); DIA.hud.floorIntro(1);
  }
  async function start(o) {
    if (loading) return; loading = true; np = o && o.players === 2 ? 2 : 1;
    try {
      prevMode = C.MODE; C.setMode('T'); DIA.MV = DIA.makeMoves(C);
      C.setGame('diablo'); C.screen('belt'); document.body.classList.add('diablo');
      if (!cast) cast = await makeCast();
      const q = /[?&]seed=(\d+)/.exec(location.search);
      CF_DIABLO.active = true; document.body.classList.remove('demo'); DIA.hud.init(); DIA.controls.start(np); resize();
      begin(q ? +q[1] : (Date.now() & 0x7fffffff));
    } finally { loading = false; }
  }
  function stop() {
    if (!CF_DIABLO.active) return;
    DIA.sim.leave(); DIA.view.stop(); DIA.hud.stop(); DIA.controls.stop();
    if (cast) { for (const f of cast.pl.concat(cast.pool.map(p => p.f))) f.dispose(); cast = null; }
    menu.classList.remove('on'); document.body.classList.remove('diablo'); C.setMode(prevMode);
    CF_DIABLO.active = false; w = null; split = null; C.setGame('title'); C.PIX.setLevel(C.PIX.lvl); C.resizeMain();
  }
  function quit() { stop(); C.title(); }
  // 戻るボタン：まずポーズ（誤タップで抜けないように）。抜けるのはポーズの「タイトルへ」
  function back() { if (w && !ending) pause(); else if (!w) quit(); }

  /* ---------- 毎フレーム ---------- */
  function frame(dt) {
    if (!w) { if (!split) C.PIX.render(); return; }
    if (!paused) {
      acc += dt; let n = 0;
      while (acc >= C.DT && n < 5) { acc -= C.DT; n++; DIA.sim.step(w, DIA.controls.sample(w)); }
      if (n >= 5) acc = 0;
      if (w.st.over && w.st.endT > 120 && !ending) { ending = true; result(); }
    }
    DIA.controls.update(w); DIA.view.frame(paused ? 0 : dt); if (split) DIA.view.renderSplit(split); else C.PIX.render(); DIA.hud.draw(paused ? 0 : dt);
  }

  /* ---------- 画面の割り付け（縦画面：上がモニター、下が操作） ---------- */
  function resize() {
    const W = innerWidth, H = innerHeight, b = document.body, ds = document.documentElement.style, px = v => Math.round(v) + 'px', touch = coarse();
    b.classList.remove('vlay', 'cab', 'portrait', 'face'); b.classList.toggle('turn', touch && W > H && Math.min(W, H) < 600);
    if (np > 1) return resizeSplit(W, H, ds, px);
    split = null; ds.setProperty('--dsafe', '0px');
    const head = 44, ctl0 = touch || H > W ? 190 : 0, avail = H - ctl0 - head;
    let mw = W; const mh = Math.max(140, Math.min(avail, Math.round(W * 1.05))); if (mw / mh > 2.0) mw = Math.round(mh * 2.0);
    const ctl = ctl0 ? Math.min(380, H - head - mh) : 0;
    C.PIX.rot = false; C.PIX.setLayout(mw / mh, 0);
    ds.setProperty('--dx', px((W - mw) / 2)); ds.setProperty('--dw', px(mw)); ds.setProperty('--dTop', px(head)); ds.setProperty('--dH', px(mh)); ds.setProperty('--dctl', px(ctl));
    const asp = mw / mh, cam = C.cam; cam.aspect = asp; cam.fov = asp >= 1 ? T().camFov : 2 * Math.atan(Math.tan(T().camFov / 2 * Math.PI / 180) / asp * 1.0) * 180 / Math.PI; cam.updateProjectionMatrix(); // 縦長でも横の見える範囲は正方形のときと同じ
    ds.setProperty('--dback', px(head + mh + 2)); C.PIX.setLevel(C.PIX.lvl);
    DIA.hud.layout({ x: (W - mw) / 2, y: head, w: mw, h: mh }); DIA.controls.place([{ x: (W - mw) / 2, y: head, w: mw, h: mh }]);
  }
  /* 2人：上下に分ける。下半分が1P の持ち場で、上半分は同じ割り付けを180度回したもの
     持ち場の中：真ん中寄りに「遊ぶ画面＋右に状態の欄」、手前の端に操作の欄。状態の欄は回すと左右が入れ替わって噛み合う */
  function safeInset() { const d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)'; document.body.appendChild(d); const s = getComputedStyle(d), v = Math.max(parseFloat(s.paddingTop) || 0, parseFloat(s.paddingBottom) || 0); d.remove(); return v; }
  function resizeSplit(W0, H, ds, px) {
    const W = W0, safe = Math.min(40, safeInset()), half = H / 2, ctl = Math.round(Math.max(128, Math.min(200, half * .43))), gap = 3;
    const sw = Math.round(Math.max(76, Math.min(120, W * .22))), vh = Math.max(120, half - safe - ctl - gap * 2), vw = Math.min(W - sw, Math.round(vh * 1.7)), x0 = Math.round((W - vw - sw) / 2);
    split = { W, H, k: Math.min(2, window.devicePixelRatio || 1), view: { x: x0, y: half + gap, w: vw, h: vh }, side: { x: x0 + vw, y: half + 14, w: sw, h: vh - 11 } };
    ds.setProperty('--dx', '0px'); ds.setProperty('--dTop', '0px'); ds.setProperty('--dw', px(W)); ds.setProperty('--dH', px(H)); ds.setProperty('--dctl', px(ctl)); ds.setProperty('--dsafe', px(safe)); ds.setProperty('--dback', px(half));
    C.PIX.rot = false; const asp = vw / vh; C.PIX.setLayout(asp, 0); const cam = C.cam; cam.aspect = asp; cam.fov = asp >= 1 ? T().camFov : 2 * Math.atan(Math.tan(T().camFov / 2 * Math.PI / 180) / asp) * 180 / Math.PI; cam.updateProjectionMatrix();
    DIA.hud.layout({ x: 0, y: 0, w: W, h: H }, split); const v = split.view; DIA.controls.place([v, { x: W - v.x - v.w, y: H - v.y - v.h, w: v.w, h: v.h, rot: true }]);
  }

  /* ---------- ポーズ・結果 ---------- */
  const fmtT = f => { const s = Math.floor(f / 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function showMenu(html, acts) { menu.innerHTML = '<div>' + html + '</div>'; menu.classList.add('on'); menu.querySelectorAll('button[data-a]').forEach(b => b.onclick = () => { C.audio(); acts[b.dataset.a](); }); }
  function pause() {
    if (!w || ending) return;
    if (paused) { paused = false; menu.classList.remove('on'); return; }
    paused = true;
    showMenu('<h3>ポーズ</h3><div class="row"><button data-a="go">続ける</button><button data-a="re">最初から</button><button data-a="box">判定 ' + (DIA.hud.boxes ? 'ON' : 'OFF') + '</button><button data-a="dev">開発表示 ' + (DIA.hud.dev ? 'ON' : 'OFF') + '</button><button data-a="ti">タイトルへ</button></div>' +
      '<small>近くの敵の方を自動で向きます（黄色い輪）。レバー：前＝近づく・後ろ＝下がる（ガード）・横＝回り込む。敵がいなければ自由に歩く。レバーを円の外まで押し切る（または→→）と走る。2人のときは、倒れた相方のそばにいると起こせる。浮いた敵を相方が拾うとトス、回復は近くの相方にも届く、相方をつかんだ敵を叩くと救出、近くにいると背中合わせで強くなる。合体ゲージ満タンでそばにいて2人が全方位＝合体技。要らないメリケンサックは「渡す」（Y）。<br>吹き飛んだ敵は壁に叩きつけたり、ほかの敵を巻き込んだりできる（とどめ・上段回し蹴りで吹き飛ぶ）。階段を下りるたびに強化を1つ選ぶ（左P・右P・左K）。各階のガラスケースに証拠が1つ：ボスの前に拾うとボスが弱る。5階の黒幕を倒すと事件解決。<br>' +
      'ガード：上ガードは上段・中段、下ガードは下段を防ぎ上段をかわす。左K→左Kで足払い。必殺・全方位は画面の左下・右下、起死回生は使えるとき画面の下をタップ。<br>キー：移動 矢印/WASD　左P＝U 右P＝I 左K＝J 右K＝K　上ガード＝G 下ガード＝L ジャンプ＝Space 必殺＝O 起死回生＝P 全方位＝H　投げ＝左P＋左K（右P＋右K）　（F3 開発表示・F4 判定）</small>',
      { go: pause, re: () => begin(Date.now() & 0x7fffffff), ti: quit, box: () => { DIA.hud.toggleBoxes(); paused = false; pause(); }, dev: () => { DIA.hud.toggleDev(); paused = false; pause(); } });
  }
  // 自己ベスト（得点・階）。この端末のブラウザに保存
  function best() {
    const K = 'crimeFight.diabloBest' + (w.np > 1 ? '2' : ''); let b = null; try { b = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { }
    const s = w.score, nw = !b || s.pts > b.pts; if (nw && !w.verified) try { localStorage.setItem(K, JSON.stringify({ pts: s.pts, depth: w.depth })); } catch (e) { }
    return '<tr><td>自己ベスト</td><td>' + (nw ? '新記録！' : b.pts + '（地下' + b.depth + '階）') + '</td></tr>';
  }
  function result(note) {
    const s = w.score;
    showMenu('<h3>ゲームオーバー</h3><table><tr><td>たどり着いた階</td><td>地下 ' + w.depth + ' 階</td></tr><tr><td>倒した敵</td><td>' + s.kills + '</td></tr><tr><td>最大コンボ</td><td>' + s.maxCombo + '</td></tr>' +
      '<tr><td>証拠</td><td>' + s.clues + ' / ' + w.depth + (w.st.solved ? '（事件解決）' : '') + '</td></tr>' + best() +
      w.pl.map((p, i) => '<tr><td>装備' + (w.np > 1 ? ' ' + (i + 1) + 'P' : '') + '</td><td>' + (p.equip ? DIA.KNUCKLES[p.equip.tier].name + ' +' + p.equip.atk + '%' : '素手') + '</td></tr>').join('') + '<tr><td>時間</td><td>' + fmtT(s.frames) + '</td></tr><tr><td>得点</td><td>' + s.pts + '</td></tr></table>' + (note ? '<small>' + note + '</small>' : '') +
      '<div class="row"><button data-a="re">もう一度</button><button data-a="vf">同じ入力で再生して確かめる</button><button data-a="ti">タイトルへ</button></div>',
      { re: () => begin(Date.now() & 0x7fffffff), ti: quit, vf: () => { const r = verify(); result(r.ok ? '再生の結果が一致しました（' + r.n + ' 回の比べ合わせ）' : '一致しませんでした：' + r.at + ' 回目（' + r.frame + 'F）'); } });
  }
  /* ---------- 同じ種・同じ入力で最初から進め直し、途中の状態のハッシュが全部同じか確かめる ---------- */
  function verify() {
    const log = w.log.slice(), hs = w.hashes.slice(); DIA.view.stop(); const w2 = newWorld(seed, true); w2.verified = true;
    DIA.sim.enter(w2); for (const b of log) DIA.sim.step(w2, b);
    let at = -1; for (let i = 0; i < hs.length; i++) if (hs[i] !== w2.hashes[i]) { at = i; break; }
    if (hs.length !== w2.hashes.length && at < 0) at = Math.min(hs.length, w2.hashes.length);
    w2.quiet = false; w = w2; DIA.view.start(w, C); DIA.hud.start(w);
    return { ok: at < 0, n: hs.length, at, frame: at < 0 ? 0 : (at + 1) * T().hashEvery };
  }

  /* ---------- 確かめ用：自動で遊ぶ（テストから CF_DIABLO.bot(true)）。マスの上を幅優先で道を探す ---------- */
  let path = null, pathT = 0, goalKey = '';
  function bfs(w, sx, sz, gx, gz) {
    const D = w.dg, t = T().tile, W = D.W, s = Math.floor(sz / t) * W + Math.floor(sx / t), g = Math.floor(gz / t) * W + Math.floor(gx / t);
    const prev = new Int32Array(W * D.H).fill(-1), q = [s]; prev[s] = s;
    for (let i = 0; i < q.length; i++) { const k = q[i]; if (k === g) break; const x = k % W, y = (k / W) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + a, ny = y + b, n = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= D.H || D.tiles[n] || prev[n] >= 0) continue; prev[n] = k; q.push(n); } }
    if (prev[g] < 0) return null; const out = []; for (let k = g; k !== s; k = prev[k]) out.push([(k % W + .5) * t, (((k / W) | 0) + .5) * t]); return out.reverse();
  }
  function botFn(w, pi) {
    const B = DIA.BIT, p = w.pl[pi || 0]; if (w.st.choose) return w.st.choose.pick[pi || 0] < 0 && w.frame % 8 === 0 ? [B.LP, B.RP, B.LK][(w.frame >> 3) % 3] : 0; // 強化は順に
    if (!p.alive || p.down) return 0; const f = p.f, k = w.frame;
    const stick = (dx, dz) => { const a = Math.atan2(dz, dx), c = Math.cos(a), s = Math.sin(a); return (c > .38 ? B.R : 0) | (c < -.38 ? B.L : 0) | (s > .38 ? B.D : 0) | (s < -.38 ? B.U : 0); };
    const tg = w.en.find(e => e.id === p.lock && e.alive && e.f.state !== 'ko');
    if (tg) { const d = Math.hypot(tg.px - p.px, tg.pz - p.pz);
      if (w.en.filter(e => e.alive && e.f.state !== 'ko' && Math.hypot(e.px - p.px, e.pz - p.pz) < 1.3).length >= 3 && f.hp > 30 && k % 120 === 0) return B.ALL;
      const th = w.en.find(e => e.alive && e.f.state === 'attack' && e.f.atk && e.f.atk.def.hits[0] && e.f.atk.f < e.f.atk.def.hits[0].st && Math.hypot(e.px - p.px, e.pz - p.pz) < 1.7);
      if (th && f.free() && (k >> 3) % 4) return stick(p.px - tg.px, p.pz - tg.pz) | (th.f.atk.def.hits[0].h === 'low' ? B.CR : 0); // 攻撃が来たらガード（後ろ＋低い技はしゃがみ）
      if (d > .85) return stick(tg.px - p.px, tg.pz - p.pz);
      if (k % 6) return 0; const c = (k / 6 | 0) % 8; return [B.LP, B.RP, B.RK, 0, B.LP, B.RP, B.LK, B.CR | B.RK][c]; } // 6F おき（同時押しの投げにならないよう）
    // 次の目的地：見えている敵 → 片付いていない部屋 → 開いた階段
    let goal = null; const en = w.en.find(e => e.alive && e.f.state !== 'ko' && e.ai && e.ai.seen);
    if (en) goal = [en.px, en.pz];
    else if (w.dg.stairs && w.dg.stairs.open) goal = [w.dg.stairs.px, w.dg.stairs.pz];
    else { const r = w.dg.rooms.find(r => !r.cleared), t = T().tile; if (r) { let bd = 1e9; for (let j = r.y0; j < r.y0 + r.h; j++) for (let i = r.x0; i < r.x0 + r.w; i++) if (!w.dg.tiles[j * w.dg.W + i]) { const d = Math.abs(i - r.cx) + Math.abs(j - r.cy); if (d < bd) { bd = d; goal = [(i + .5) * t, (j + .5) * t]; } } } } // 部屋の真ん中に近い床（真ん中が柱の部屋がある）
    const it = w.items.find(i => Math.hypot(i.px - p.px, i.pz - p.pz) < 4 && (i.kind === 'heal' ? f.hp < 80 : i.kind === 'clue' || !(p.equip && p.equip.atk >= i.atk)));
    if (it && !en) goal = [it.px, it.pz];
    if (!goal) return 0;
    if (pi) { const q = w.pl[0]; if (Math.hypot(q.px - p.px, q.pz - p.pz) > 1.6) goal = [q.px, q.pz]; }
    const key = goal.map(v => Math.round(v)).join();
    if (!path || key !== goalKey || k - pathT > 30) { path = bfs(w, p.px, p.pz, goal[0], goal[1]); pathT = k; goalKey = key; }
    if (!path || !path.length) return stick(goal[0] - p.px, goal[1] - p.pz);
    while (path.length > 1 && Math.hypot(path[0][0] - p.px, path[0][1] - p.pz) < .6) path.shift();
    return stick(path[0][0] - p.px, path[0][1] - p.pz) | B.RUN;
  }

  window.CF_DIABLO = {
    active: false, start, stop, back, frame, resize, pause, verify,
    get world() { return w; }, get seed() { return seed; }, get split() { return split; }, get paused() { return paused; },
    bot: on => { DIA.controls.bot = on ? botFn : null; path = null; },
    restart: sd => begin(sd == null ? Date.now() & 0x7fffffff : sd),
  };
  DIA.app = window.CF_DIABLO;
})();
