/* 見た目の層：ダンジョンの床と壁、格闘家（床の位置と向き）、拾う物・箱・階段、カメラ、イベント（火花・音・破片）
   状態（world）は読むだけ。姿勢は格闘の Fighter.render をそのまま使い、位置と向きだけ床の2次元に置き直す */
window.DIA = window.DIA || {};
DIA.view = (function () {
  let C, THREE, S, bg0 = null, w = null, root = null, floorDepth = -1, view = { cx: null }, shake = 0, views = [], lockMs = [], feet = [], warns = [], heats = [];
  const itemM = new Map(), propM = new Map(), fistM = new Map();
  let stairsM = null, wallM = null, wallList = [], cutRow = -1;
  const T = () => DIA.TUNING, PCOL = [0xffd400, 0x5ad8ff];
  let jx = 0, jy = 0;
  const LMB = c => new THREE.MeshLambertMaterial({ color: c }), BSC = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  const MAT = {};
  const mat = (k, make) => MAT[k] || (MAT[k] = make());
  function tex(n, c, basic) { return mat('t' + n + c + (basic ? 'b' : ''), () => { const t = new THREE.TextureLoader().load('../tex/' + n + '.jpg'); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; return new (basic ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial)({ map: t, color: c }); }); }
  const LOOK = { office: { floor: 0xa89480, wall: 0x0e0d0b }, storage: { floor: 0x8a8278, wall: 0x0d0b09 }, boss: { floor: 0x9a6a6a, wall: 0x100a0e }, hall: { floor: 0x6a6660, wall: 0x0c0b0a } }; // 床は明かりを使わない（テクスチャ×色）。壁は明かりで上の面が数倍明るくなるので、とても暗い色にする

  function start(world, core) {
    C = core; THREE = C.THREE; S = C.S; w = world; views = w.pl.map(() => ({ cx: null })); view = views[0]; shake = 0; floorDepth = -1;
    if (bg0 === null) bg0 = S.background; S.background = new THREE.Color(0x0c0b0a); C.ROOM.visible = false;
    BELT.shards.init(C);
    for (const e of w.pl.concat(w.en)) e.f.R.root.visible = false;
  }
  function stop() { C && C.fxClear(); for (const [, m] of monM) m.obj && S.remove(m.obj); monM.clear(); clearFloor(); BELT.shards.dispose(); for (const [, m] of fistM) m.forEach(o => o.parent && o.parent.remove(o)); fistM.clear(); if (C) { C.ROOM.visible = true; if (bg0 !== null) S.background = bg0; bg0 = null; } w = null; }
  function clearFloor() { wallM = null; wallList = []; if (root) { S.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } root = null; itemM.clear(); propM.clear(); stairsM = null; warns = []; lockMs = []; feet = []; heats = []; }

  /* ---------- 階の床と壁（InstancedMesh：床・壁とも、部屋の見た目の種類ごとに1回の描画） ---------- */
  function buildFloor() {
    clearFloor(); root = new THREE.Group(); S.add(root); floorDepth = w.depth;
    const D = w.dg, t = T().tile, hw = T().wallH, fl = [], wl = [];
    const near = (i, j) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < D.W && y < D.H && D.tiles[y * D.W + x] === 0) return true; } return false; };
    for (let j = 0; j < D.H; j++) for (let i = 0; i < D.W; i++) { const k = j * D.W + i; if (D.tiles[k] === 0) fl.push([i, j, D.roomAt[k]]); else if (near(i, j)) wl.push([i, j, D.roomAt[k]]); }
    const m4 = new THREE.Matrix4();
    // 見た目（部屋の look）ごとに1つの InstancedMesh（材質の色で塗り分ける。描画は look の数だけ）
    const lookOf = r => r >= 0 ? D.rooms[r].look : 'hall', groups = (list) => { const g = {}; for (const q of list) (g[lookOf(q[2])] = g[lookOf(q[2])] || []).push(q); return g; };
    const fg = new THREE.PlaneGeometry(t, t); fg.rotateX(-Math.PI / 2);
    for (const [lk, list] of Object.entries(groups(fl))) { const fm = new THREE.InstancedMesh(fg, tex('floor', LOOK[lk].floor, true), list.length); list.forEach(([i, j], n) => { m4.makeTranslation((i + .5) * t, 0, (j + .5) * t); fm.setMatrixAt(n, m4); }); root.add(fm); }
    const wg = new THREE.BoxGeometry(t, hw, t); wallM = []; wallList = [];
    for (const [lk, list] of Object.entries(groups(wl))) { const wm = new THREE.InstancedMesh(wg, tex('plaster', LOOK[lk].wall), list.length); wm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(wm); wallM.push(wm); wallList.push(list); }
    cutRow = -1;
    // 階段（ボス部屋）
    if (D.stairs) { stairsM = new THREE.Group(); for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.4 - i * .3, .02, 1.4 - i * .3), BSC(i & 1 ? 0x222 : 0x111)); s.position.y = .012 + i * .004; stairsM.add(s); }
      const glow = new THREE.Mesh(new THREE.RingGeometry(.6, .75, 24), BSC(0x5ad8ff, { transparent: true, opacity: .8, side: THREE.DoubleSide })); glow.rotation.x = -Math.PI / 2; glow.position.y = .03; glow.visible = false; stairsM.userData.glow = glow; stairsM.add(glow);
      stairsM.position.set(D.stairs.px, 0, D.stairs.pz); root.add(stairsM); }
    // ロックの目印（敵の足元の輪）。2人のときは色を分け、自分の足元にも輪を出す（1P 黄・2P 水色）
    const ring = (a, b, col, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 20), BSC(col, { transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .02; root.add(m); return m; };
    lockMs = w.pl.map((p, i) => ring(.38 + i * .09, .45 + i * .09, PCOL[i], .7));
    feet = w.np > 1 ? w.pl.map((p, i) => ring(.27, .35, PCOL[i], .95)) : [];
    warns = w.en.map(() => ring(.3, .46, 0xff2a2a, .85)); // 攻撃の予告（出だしの間、足元が赤い）
    heats = w.pl.map(() => { const m = ring(.42, .62, 0xff7a20, .7); m.visible = false; return m; }); // ヒート中の足元の炎の輪
  }
  /* ---------- 拾う物・箱 ---------- */
  function itemMesh(it) {
    if (it.kind === 'clue') { const g = new THREE.Group(), f = new THREE.Mesh(new THREE.BoxGeometry(.34, .04, .44), LMB(0xf2e6c4)); g.add(f); const s = new THREE.Mesh(new THREE.BoxGeometry(.2, .05, .06), LMB(0xc03040)); s.position.set(0, .01, -.12); g.add(s);
      const ring = new THREE.Mesh(new THREE.RingGeometry(.34, .42, 20), BSC(0xff6ad5, { transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = -.2; g.add(ring); return g; }
    if (it.kind === 'heal') { const H = DIA.HEALS[it.heal]; const o = new THREE.Mesh(it.heal === 'donut' ? new THREE.TorusGeometry(.13, .06, 6, 12) : new THREE.BoxGeometry(.34, .22, .26), LMB(H.color)); if (it.heal === 'donut') o.rotation.x = Math.PI / 2; return o; }
    if (it.kind === 'gear' && it.slot !== 'fist') { // 靴・上着・お守り。床の輪とレアの光の柱はレア度の色
      const g = new THREE.Group(), col = DIA.RARITY[it.rar].hex;
      if (it.slot === 'shoes') for (const x of [-.09, .09]) { const s = new THREE.Mesh(new THREE.BoxGeometry(.12, .1, .26), LMB(0x5a4030)); s.position.x = x; g.add(s); }
      if (it.slot === 'coat') { const c = new THREE.Mesh(new THREE.BoxGeometry(.4, .06, .34), LMB(0x34404a)); g.add(c); }
      if (it.slot === 'charm') { const c = new THREE.Mesh(new THREE.BoxGeometry(.12, .18, .03), LMB(0xc03030)); g.add(c); const r = new THREE.Mesh(new THREE.TorusGeometry(.05, .012, 5, 10), LMB(0xd8b040)); r.position.y = .12; g.add(r); }
      return lootDeco(g, it, col); }
    const K = DIA.KNUCKLES[it.tier], g = new THREE.Group();
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.05, .022, 5, 10), LMB(K.color)); r.position.x = (i - 1.5) * .1; g.add(r); }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.42, .05, .05), LMB(K.color)); bar.position.y = -.07; g.add(bar);
    if (it.kind === 'gear') return lootDeco(g, it, DIA.RARITY[it.rar].hex);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.32, .38, 20), BSC(it.fx ? DIA.KNUCKLE_FX[it.fx].color : K.rare ? 0xff6ad5 : 0xffd400, { transparent: true, opacity: .6, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = -.2; g.add(ring);
    return g;
  }
  function lootDeco(g, it, col) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .38, 20), BSC(col, { transparent: true, opacity: .7, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = -.2; g.add(ring);
    if (it.rar >= 2) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.4, 6, 1, true), BSC(col, { transparent: true, opacity: it.rar === 3 ? .55 : .35, depthWrite: false })); b.position.y = 1; g.add(b); } // レア・伝説は光の柱
    return g;
  }
  function propMesh(p) { const g = new THREE.Group();
    if (p.kind === 'glass') { // ガラスケース（台＋透けた箱。証拠入りは中に赤い紙）
      const base = new THREE.Mesh(new THREE.BoxGeometry(.7, .3, .55), tex('wood', 0x705030)); base.position.y = .15; g.add(base);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(.66, .5, .5), BSC(0xbfe8ff, { transparent: true, opacity: .32, depthWrite: false })); gl.position.y = .55; g.add(gl);
      const in1 = new THREE.Mesh(new THREE.BoxGeometry(.22, .04, .28), LMB(p.clue ? 0xc03040 : 0xd8b040)); in1.position.y = .33; g.add(in1);
      if (p.clue) { const r = new THREE.Mesh(new THREE.RingGeometry(.5, .58, 20), BSC(0xff6ad5, { transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.y = .02; g.add(r); }
      return g; }
    const b = new THREE.Mesh(new THREE.BoxGeometry(.7, .7, .7), tex('wood', 0xa07848)); b.position.y = .35; g.add(b); return g; }
  // 両手のメリケンサック（手首の子）
  function fists(e) {
    const eq = e.equip, have = fistM.get(e.id);
    if (!eq) { if (have) { have.forEach(o => o.parent && o.parent.remove(o)); fistM.delete(e.id); } return; }
    if (have && have.tier === eq.tier) return; if (have) have.forEach(o => o.parent && o.parent.remove(o));
    const K = DIA.KNUCKLES[eq.tier], list = [0, 1].map(i => { const o = new THREE.Mesh(new THREE.TorusGeometry(.045, .02, 5, 10), LMB(K.color)); o.position.set(0, -.09, .02); o.rotation.y = Math.PI / 2; e.f.R.wr[i].add(o); return o; });
    list.tier = eq.tier; fistM.set(e.id, list);
  }

  /* ---------- モンスターの巣（monster-smith/）のモンスター：見た目だけ差し替える ----------
     monster-smith は three r160 の ES モジュール。ここ（r128）とは混ぜられないので、r160 で作って GLB に書き出し、r128 の GLTFLoader で読み直す。
     読み込みに失敗したら、人の形のまま出る（遊びには影響しない） */
  const MCDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/', monM = new Map(), monBuf = new Map(); let monMod = null;
  function monKit() {
    if (monMod) return monMod;
    const fix = s => s.replace(/from\s*'three\/addons\/([^']+)'/g, (m, p) => "from '" + MCDN + 'examples/jsm/' + p + "/+esm'").replace(/from\s*'three'/g, "from '" + MCDN + "+esm'");
    monMod = (async () => { const src = await (await fetch(new URL('../../monster-smith/monster-core.js', location.href))).text();
      const core = await import(URL.createObjectURL(new Blob([fix(src)], { type: 'text/javascript' }))), ex = await import(MCDN + 'examples/jsm/exporters/GLTFExporter.js/+esm');
      return { core, ex }; })();
    monMod.catch(e => console.warn('モンスターの巣を読めなかった', e)); return monMod;
  }
  function monGlb(i) {
    if (monBuf.has(i)) return monBuf.get(i); const d = DIA.MONSTERS[i];
    const p = monKit().then(async ({ core, ex }) => { const sp = core.makeSpec(d.seed, d.genre, d.tier, { detail: 'low' }), m = core.buildMonster(sp);
      return new ex.GLTFExporter().parseAsync(m.group, { binary: true, animations: core.buildClips(m) }); });
    monBuf.set(i, p); return p;
  }
  const MCLIP = { attack: 'Attack', hit: 'Hit', block: 'Hit', thrown: 'Hit', ko: 'Die', down: 'Die', getup: 'Idle', walk: 'Walk', walkB: 'Walk', dash: 'Run' };
  function monster(e, f, dt) {
    let m = monM.get(e.id); if (!m || m.mon !== e.mon || (m.boom && f.state !== 'ko')) { if (m && m.obj) S.remove(m.obj); m = { mon: e.mon, obj: null }; monM.set(e.id, m);
      monGlb(e.mon).then(buf => new THREE.GLTFLoader().parse(buf, '', g => { if (monM.get(e.id) !== m) return; const o = g.scene, box = new THREE.Box3().setFromObject(o), sz = box.getSize(new THREE.Vector3());
        m.k = 1.35 / Math.max(.5, sz.z, sz.x * .8); m.obj = o; m.mixer = new THREE.AnimationMixer(o); m.act = {}; o.traverse(q => { if (q.isSkinnedMesh && !m.bones) { m.bones = q.skeleton.bones; m.col = q.material.color ? q.material.color.getHex() : 0x88aa66; } }); for (const c of g.animations) m.act[c.name] = m.mixer.clipAction(c);
        o.traverse(q => { if (!q.isMesh) return; q.frustumCulled = false; const M = q.material; if (M.color) M.color.multiplyScalar(.75); if ('roughness' in M) { M.roughness = 1; M.metalness = 0; } }); /* 少し暗く・つや消し */ S.add(o); }), () => { }).catch(() => { }); }
    if (!m.obj) return; // 読み込み中・失敗：人の形のまま
    f.R.root.visible = false; const o = m.obj;
    if (f.state === 'ko' || m.boom) return monBoom(e, f, m, dt); o.visible = e.alive && !e.gone; o.position.set(e.px, Math.max(0, f.y), e.pz); o.rotation.y = Math.PI / 2 - e.ang; o.scale.setScalar(m.k * (e.scale || 1));
    const want = MCLIP[f.state] || 'Idle'; if (want !== m.cur && m.act[want]) { const a = m.act[want]; a.reset(); if (want === 'Die') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } a.play(); if (m.cur && m.act[m.cur]) m.act[m.cur].crossFadeTo(a, .12, false); m.cur = want; }
    m.mixer.update(dt || 0);
  }

  // 倒したら派手に散る：骨を1本ずつ別の向きへ回しながら飛ばす（頭・脚・尻尾・翼がちぎれて見える）＋体の色の破片と光。見た目だけ（遊びには関係しない）
  function monBoom(e, f, m, dt) {
    const o = m.obj;
    if (!m.boom) { m.boom = { t: 0, v: (m.bones || []).map(() => [(Math.random() - .5) * 6, 2 + Math.random() * 4, (Math.random() - .5) * 6, (Math.random() - .5) * 18, (Math.random() - .5) * 18]) };
      const big = !!e.slam, x = e.px, z = e.pz; m.mixer.stopAllAction();
      BELT.shards.burst(x, .6, z, big ? 26 : 16, { color: m.col, size: 1.4, power: big ? 1.4 : 1 }); BELT.shards.spark(x, .8, z, true, 0xffffff); shake = Math.max(shake, big ? .12 : .06); }
    const B = m.boom, d = Math.min(dt || 0, .05); B.t += d;
    (m.bones || []).forEach((b, i) => { const v = B.v[i]; if (!b.parent || !b.parent.isBone) { b.position.y += v[1] * d * .3; return; } // 根元は少し浮くだけ
      b.position.x += v[0] * d * .25; b.position.y += v[1] * d * .25; b.position.z += v[2] * d * .25; v[1] -= 9 * d; b.rotation.x += v[3] * d; b.rotation.z += v[4] * d; });
    const k = Math.max(0, 1 - Math.max(0, B.t - .35) / .3); o.scale.setScalar(m.k * (e.scale || 1) * k); o.visible = k > 0;
  }

  /* ---------- 1フレームの描画 ---------- */
  function frame(dt) {
    if (!w) return; const t = T();
    if (floorDepth !== w.depth) buildFloor();
    C.hitstop = w.hitstop;
    for (const e of w.pl.concat(w.en)) {
      const f = e.f, vis = e.alive && !e.gone; f.R.root.visible = vis; if (!vis) continue;
      if (e.team === 1 && f.state === 'ko' && e.koT > t.koRemoveF - 30) f.R.root.visible = (e.koT >> 2) & 1; // 消える前に点滅
      f.R.root.scale.setScalar(e.scale || 1);
      const x0 = f.x, fc = f.facing; f.x = e.px; f.zView = e.pz; f.facing = 1;
      f.render(); f.x = x0; f.facing = fc; // f.x は進行の局所座標なので戻す
      f.R.root.rotation.y = Math.PI / 2 - e.ang;
      f.R.root.rotation.z = e.screwT > 0 ? (1 - e.screwT / T().screwF) * Math.PI * 2 : 0; // スクリュー（きりもみ）
      if (e.team === 0) fists(e);
      if (e.team === 1 && DIA.ENEMIES[e.kind].monster) monster(e, f, dt);
    }
    for (const [id, m] of monM) if (!w.en.some(e => e.id === id && e.alive && !e.gone && DIA.ENEMIES[e.kind].monster)) m.obj && (m.obj.visible = false);
    C.hitstop = 0;
    w.en.forEach((e, i) => { const m = warns[i]; if (!m) return; const a = e.f.atk, on = e.alive && e.f.state === 'attack' && a && a.def.hits[0] && a.f < a.def.hits[0].st;
      m.visible = !!on; if (on) { const k = a.f / a.def.hits[0].st; m.position.x = e.px; m.position.z = e.pz; m.scale.setScalar((e.scale || 1) * (1.5 - k * .5)); m.material.opacity = .4 + k * .55; } });
    w.pl.forEach((p, i) => {
      const lk = w.en.find(e => e.id === p.lock && e.alive), m = lockMs[i];
      if (m) { m.visible = !!lk && !p.down; if (lk) { m.position.x = lk.px; m.position.z = lk.pz; m.scale.setScalar(lk.scale || 1); } }
      if (heats[i]) { const h = heats[i], on = p.heatT > 0 && !p.down; h.visible = on; if (on) { const k = performance.now() / 90; h.position.x = p.px; h.position.z = p.pz; h.scale.setScalar(1 + Math.sin(k) * .12); h.material.opacity = .45 + Math.abs(Math.sin(k * .7)) * .4; } }
      if (feet[i]) { feet[i].position.x = p.px; feet[i].position.z = p.pz; feet[i].scale.setScalar(p.down ? 1.6 + Math.sin(performance.now() / 150) * .3 : 1); }
    });
    // 拾う物
    const seen = new Set(), now = performance.now() / 1000;
    for (const it of w.items) { seen.add(it.id); let o = itemM.get(it.id); if (!o) { o = itemMesh(it); root.add(o); itemM.set(it.id, o); }
      o.position.set(it.px, .22 + Math.abs(Math.sin(now * 2 + it.id)) * .06, it.pz); if (it.kind === 'knuckles' || it.kind === 'gear') o.rotation.y = now * 1.5; }
    for (const [id, o] of itemM) if (!seen.has(id)) { root.remove(o); itemM.delete(id); }
    for (const p of w.props) { let o = propM.get(p.id); if (!o && !p.broken) { o = propMesh(p); o.position.set(p.px, 0, p.pz); root.add(o); propM.set(p.id, o); } if (o && p.broken) { root.remove(o); propM.delete(p.id); } }
    cutaway();
    if (stairsM) stairsM.userData.glow.visible = !!(w.dg.stairs && w.dg.stairs.open);
    for (const e of w.ev) onEvent(e); w.ev.length = 0;
    BELT.shards.update(dt);
    // ヒート中：足元から炎が立ちのぼる（絵のエフェクト）
    w.pl.forEach(p => { if (p.heatT > 0 && !p.down && Math.random() < dt * 14) C.fx(C.fxPick('heat_flame_1', 'heat_flame_2'), p.px + (Math.random() - .5) * .4, .45, p.pz + (Math.random() - .5) * .3, { s: .9 + Math.random() * .4 }); });
    C.fxTick(dt); // 絵のエフェクト（格闘の芯の fx。assets/ui/fx_*.png）
    w.pl.forEach((p, i) => { w.M.camera(C.cam, w, views[i], i); }); // 追う位置を1フレームぶん進める
    jx = jy = 0; if (shake > .002) { jx = (Math.random() - .5) * shake; jy = (Math.random() - .5) * shake; shake *= .85; } else shake = 0;
    aim(0);
  }
  // カメラをその人の位置に合わせる（進めない。2人のときは描く前に呼ぶ）
  function aim(i) { const v = views[i], c = { cx: v.cx, cz: v.cz }; w.M.camera(C.cam, w, c, i); const t = T(), pt = t.camPitch * Math.PI / 180;
    C.cam.position.set(v.cx + jx, .9 + Math.sin(pt) * t.camDist + jy, v.cz + Math.cos(pt) * t.camDist); C.cam.lookAt(v.cx + jx, .9 + jy, v.cz); C.cam.updateMatrixWorld(); }
  /* ---------- 2人：画面を上下に分ける（対戦台方式）。下＝1P、上＝2P（180度回して写す）
     1人ぶんずつ低解像度に描いて、画面の決まった枠へ貼る。L＝{ W, H, k, view:{x,y,w,h}（1P の枠。CSS の座標） } ---------- */
  function renderSplit(L) {
    if (!w) return; const R = C.R, P = C.PIX, cw = Math.round(L.W * L.k), ch = Math.round(L.H * L.k), v = L.view;
    if (R.domElement.width !== cw || R.domElement.height !== ch) R.setSize(cw, ch, false);
    P.mat.uniforms.crt.value = P.crt ? 1 : 0; R.info.reset();
    R.setRenderTarget(null); R.setViewport(0, 0, cw, ch); R.setScissorTest(false); R.clear();
    w.pl.forEach((p, i) => {
      aim(i); R.setRenderTarget(P.rt); R.autoClear = true; R.render(S, C.cam); R.setRenderTarget(null);
      const x = i ? L.W - v.x - v.w : v.x, y = i ? L.H - v.y - v.h : v.y;
      R.autoClear = false; R.setViewport(x * L.k, (L.H - y - v.h) * L.k, v.w * L.k, v.h * L.k);
      P.mat.uniforms.flip.value = i ? 2 : 0; R.render(P.scene, P.cam);
    });
    P.mat.uniforms.flip.value = 0; R.autoClear = true; R.setViewport(0, 0, cw, ch); P.calls = R.info.render.calls; P.tris = R.info.render.triangles; aim(0);
  }
  // 手前の壁を低くする（見下ろしでキャラが隠れないように。ディアブロ風の切り抜き）。プレイヤーの行が変わったときだけ並べ直す
  const m4c = { m: null };
  function cutaway() {
    if (!wallM) return; const t = T().tile, at = w.pl.map(p => [Math.floor(p.px / t), Math.floor(p.pz / t)]), key = at.join(); if (key === cutRow) return; cutRow = key;
    const m = m4c.m || (m4c.m = new THREE.Matrix4()), hw = T().wallH;
    wallM.forEach((wm, g) => { wallList[g].forEach(([i, j], n) => { const low = at.some(([col, row]) => j > row && Math.abs(i - col) <= 7 && j - row <= 6), h = low ? .12 : 1; m.makeScale(1, h, 1); m.setPosition((i + .5) * t, hw * h / 2, (j + .5) * t); wm.setMatrixAt(n, m); }); wm.instanceMatrix.needsUpdate = true; });
  }
  const pan = x => Math.max(-1, Math.min(1, (x - (view.cx || x)) / 5)) * .7;
  function onEvent(e) {
    switch (e.t) {
      case 'sfx': C.sfx(e.k); break;
      case 'spark': BELT.shards.spark(e.x, e.y, e.z, e.big, e.col, e.blocked); C.fx(e.blocked ? 'guard' : 'hit', e.x, e.y, e.z, { s: e.big ? 1 : .7, col: e.blocked || !e.col ? 0xffffff : e.col }); break;
      case 'fxs': C.fx(e.k, e.x, e.y, e.z, e.o); break; // 格闘の芯から（カウンター・振りの軌跡・KO・雷神拳・土煙 など）
      case 'shake': shake = Math.max(shake, e.v); break;
      case 'crack': BELT.sound.thud('wood', .6, pan(e.x)); BELT.shards.burst(e.x, .5, e.z, 4, { color: 0xa07848, size: .6 }); break;
      case 'break': if (e.kind === 'glass') { BELT.sound.glass(.9, pan(e.x)); BELT.shards.burst(e.x, .6, e.z, 16, { color: 0xbfe8ff, size: 1.1, power: .8 }); } else { BELT.sound.thud('wood', 1.1, pan(e.x)); BELT.shards.burst(e.x, .4, e.z, 12, { color: 0xa07848, size: 1.3, power: .7 }); } break;
      case 'wall': C.fx('wall_crack', e.x, 1, e.z, { s: 1.5 }); C.sfx('heavy'); BELT.shards.burst(e.x, .7, e.z, 8, { color: 0x888070, size: .8, power: .6 }); break;
      case 'bowl': C.fx(C.fxPick('dust_1', 'dust_2'), e.x, .35, e.z, { s: 1.3 }); C.sfx('heavy'); break;
      case 'clue': case 'challengeOK': case 'arenaOK': case 'solved': C.sfx('rc'); break;
      case 'allRange': C.fx('shock_ring', e.x, .03, e.z, { floor: 1, s: 2.2, col: 0x5ad8ff }); C.fx('ink_cyan', e.x, 1, e.z, { s: 1.8 }); BELT.shards.spark(e.x, 1, e.z, true, 0x5ad8ff); C.sfx('rc'); shake = Math.max(shake, .08); break;
      case 'ko': C.sfx('heavy'); break;
      case 'unite': C.fx('shock_ring', e.x, .03, e.z, { floor: 1, s: 4, col: 0xffd400 }); C.fx('ko_star', e.x, 1.2, e.z, { s: 3.2, col: 0xffe08a }); break;
      case 'boom': C.fx('heat_burst', e.x, .04, e.z, { s: 1.6 }); break;
      case 'bossKO': { const b = w.st.boss; if (b) { C.fx('ko_star', b.px, 1.2, b.pz, { s: 4 }); C.fx('floor_crack', b.px, .02, b.pz, { s: 2.6 }); C.fx('shock_ring', b.px, .03, b.pz, { floor: 1, s: 3.4 }); } break; }
      // 鉄拳らしさ（DESIGN 15章）
      case 'heatBurst': C.fx('heat_burst', e.x, .04, e.z, { s: 2.6 }); C.fx('shock_ring', e.x, .03, e.z, { floor: 1, s: 2.8, col: 0xffb060 }); C.fx('heat_flame_1', e.x, .8, e.z, { s: 1.8, life: .6 }); C.sfx('rc'); BELT.shards.burst(e.x, .8, e.z, 22, { color: 0xff7a20, size: 1.2, power: 1 }); BELT.shards.spark(e.x, 1, e.z, true, 0xff9a3c); shake = Math.max(shake, .14); break;
      case 'heatSmash': { const p = w.pl[e.pi], a = p ? p.ang : 0; C.fx('heat_smash', e.x + Math.cos(a) * .9, 1, e.z + Math.sin(a) * .9, { s: 2.8 }); C.fx('floor_crack', e.x + Math.cos(a) * .9, .02, e.z + Math.sin(a) * .9, { s: 2.4 }); } C.sfx('rc'); BELT.shards.spark(e.x, 1.1, e.z, true, 0xffd400); break;
      case 'counter': C.sfx('hitC'); break;
      case 'splat': C.fx('wall_crack', e.x, 1.1, e.z, { s: 1.9 }); C.sfx('heavy'); BELT.shards.burst(e.x, 1, e.z, 14, { color: 0x888070, size: 1, power: .7 }); shake = Math.max(shake, .1); break;
      case 'screw': C.fx('screw', e.x, 1, e.z, { s: 1.4 }); BELT.shards.spark(e.x, 1, e.z, true, 0x9cf0ff); break;
      case 'elec': C.fx('shock_ring', e.x, .03, e.z, { floor: 1, s: 1.6, col: 0x6ad5ff }); C.sfx('hitC'); for (let i = 0; i < 3; i++) BELT.shards.spark(e.x + (i - 1) * .15, .9 + i * .25, e.z, true, 0x6ad5ff); BELT.shards.burst(e.x, 1.2, e.z, 10, { color: 0x6ad5ff, size: .7, power: .9 }); shake = Math.max(shake, .1); break;
      case 'armor': C.fx('armor', e.x, 1.1, e.z, { s: 1.1 }); C.sfx('block'); BELT.shards.spark(e.x, 1, e.z, false, 0xffb060); break;
      case 'ten': { const p = w.pl[e.pi]; if (p) C.fx('ten_finish', p.px + Math.cos(p.ang) * .8, 1.1, p.pz + Math.sin(p.ang) * .8, { s: 2.2 }); } C.sfx('rc'); shake = Math.max(shake, .1); break;
      case 'pick': case 'equip': C.sfx('land'); break;
      case 'spawn': { const en = w.en.find(x => x.id === e.id); if (en) recolor(en.f, e.elite ? 0xe0b030 : DIA.ENEMIES[e.kind].color); break; }
    }
    DIA.hud.onEvent(e);
  }
  // 敵の色（入れ物を使い回すので、出てくるたびに塗り直す。tint と同じ 0.6 倍）
  function recolor(f, col) { const c = new THREE.Color(col).multiplyScalar(.6); f.entry.scene.traverse(o => { if (!o.isMesh || o.userData.facePlate) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.color && m.color.copy(c)); }); }
  let v1 = null;
  function project(x, y, z) { v1 = v1 || new THREE.Vector3(); v1.set(x, y, z).project(C.cam); return [(v1.x + 1) / 2, (1 - v1.y) / 2, v1.z]; }
  const monLoaded = () => [...monM.values()].filter(m => m.obj && m.obj.visible).length; // 確かめ用
  return { monLoaded, start, stop, frame, aim, renderSplit, project, get view() { return view; } };
})();
