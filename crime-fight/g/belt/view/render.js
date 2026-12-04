/* 見た目の層：舞台・格闘家・アイテム・壊せる物・投げた物の表示、カメラ、イベント（火花・音・破片）
   状態（world）は読むだけ。モーション（姿勢）は格闘の Fighter.render をそのまま使う（判定に影響しない） */
window.BELT = window.BELT || {};
BELT.view = (function () {
  let C, THREE, S, bg0 = null, w = null, root = null, secs = [], itemM = new Map(), projM = new Map(), propM = new Map(), heldM = new Map(), view = { cx: null }, shake = 0, tSec = 0, fin = null, beatT = 0;
  const T = () => BELT.TUNING;
  const LMB = c => new THREE.MeshLambertMaterial({ color: c }), BSC = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  const MAT = {};
  /* ---------- モンスター（「モンスターの巣」で作った GLB。表示だけ差し替える。判定は見えない人形のまま） ---------- */
  const MON = { buf: {}, free: {}, use: new Map() };
  function monBuf(file) { return MON.buf[file] || (MON.buf[file] = fetch('belt/assets/monsters/' + file).then(r => { if (!r.ok) throw new Error(file); return r.arrayBuffer(); }).catch(() => null)); }
  function monMake(D) { // 1体ぶん作る（同じ種類が同時に何体も出るので、毎回 GLB を読み直して別の骨格にする）
    const M = D.monster; return monBuf(M.file).then(ab => ab && new Promise(res => new THREE.GLTFLoader().parse(ab.slice(0), '', g => {
      const box3 = new THREE.Box3().setFromObject(g.scene), h = Math.max(.01, box3.max.y - box3.min.y), len = box3.max.z - box3.min.z;
      const k = Math.min(M.h / h, 2.6 / Math.max(.01, len)); // 横に長すぎる竜は長さで抑える
      const holder = new THREE.Group(), inner = new THREE.Group(); inner.add(g.scene); inner.scale.setScalar(k); holder.add(inner);
      g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m.metalness != null) m.metalness = 0; if (m.roughness != null) m.roughness = 1; }); } });
      const mixer = new THREE.AnimationMixer(g.scene), act = {}; for (const c of g.animations) act[c.name] = mixer.clipAction(c);
      for (const n of ['Attack', 'Hit', 'Die']) if (act[n]) { act[n].setLoop(THREE.LoopOnce); act[n].clampWhenFinished = true; }
      res({ file: M.file, obj: holder, mixer, act, cur: null, key: null });
    }, () => res(null))));
  }
  function monFor(e) { // 敵ごとの見た目。入れ物を使い回すので、種類が変わったら返して取り直す
    const D = BELT.ENEMIES[e.kind]; let u = MON.use.get(e.id);
    if (u && (!D || !D.monster || u.file !== D.monster.file)) { monRelease(e.id); u = null; }
    if (!D || !D.monster) return null;
    if (!u) { const pool = MON.free[D.monster.file] || (MON.free[D.monster.file] = []); u = pool.pop() || { file: D.monster.file, pending: true }; MON.use.set(e.id, u);
      if (u.pending && !u.loading) { u.loading = true; monMake(D).then(m => { if (m) Object.assign(u, m, { pending: false }); else u.failed = true; }); } }
    if (u.obj && !u.obj.parent && root) root.add(u.obj);
    return u;
  }
  function monRelease(id) { const u = MON.use.get(id); if (!u) return; MON.use.delete(id); if (u.obj && u.obj.parent) u.obj.parent.remove(u.obj); if (!u.failed) (MON.free[u.file] || (MON.free[u.file] = [])).push(u); }
  function monPlay(u, name, restart) { const a = u.act[name] || u.act.Idle; if (!a) return; if (u.cur === a && !restart) return; if (u.cur && u.cur !== a) u.cur.fadeOut(.12); a.reset().fadeIn(.12).play(); u.cur = a; }
  function monUpdate(e, u, dt) {
    const f = e.f, st = f.state, z = w.M.z(e), sp = u.px == null || dt <= 0 ? 0 : Math.hypot(f.x - u.px, z - u.pz) / dt; u.px = f.x; u.pz = z; // 速さは位置の動きから（奥行きの移動も含める）
    let n = 'Idle', re = false;
    if (st === 'ko' || st === 'down' || e.down) n = 'Die';
    else if (st === 'hit' || st === 'thrown' || st === 'bgrab' || st === 'getup') n = 'Hit';
    else if (st === 'attack' || st === 'throw') { n = 'Attack'; if (f.atk !== u.atkRef) re = true; }
    else if (st === 'dash' || sp > 2.2) n = 'Run';
    else if (st === 'walk' || sp > .2) n = 'Walk';
    if (n === 'Hit' && u.hp != null && f.hp < u.hp) re = true; // 殴られるたびにのけぞりを最初から
    u.atkRef = f.atk; u.hp = f.hp;
    monPlay(u, n, re);
    if (n === 'Attack' && f.atk) { const d = f.atk.def, tot = (d.hits && d.hits[0] ? d.hits[0].st + d.hits[0].act : 10) + (d.rec || 12); u.cur.timeScale = Math.max(.6, Math.min(3, (u.cur.getClip().duration * 60) / Math.max(8, tot))); } else if (u.cur) u.cur.timeScale = 1;
    u.mixer.update(w.hitstop > 0 ? 0 : dt);
    u.obj.position.set(f.x, f.y, w.M.z(e)); u.obj.rotation.y = f.facing > 0 ? Math.PI / 2 : -Math.PI / 2; u.obj.scale.setScalar(e.scale || 1);
  }
  function mat(key, make) { return MAT[key] || (MAT[key] = make()); }
  function tex(n, rx, ry, c) { return mat('t' + n + rx + ry + c, () => { const t = new THREE.TextureLoader().load('../tex/' + n + '.jpg'); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return new THREE.MeshLambertMaterial({ map: t, color: c }); }); }
  function box(w_, h, d, m, x, y, z, p) { const o = new THREE.Mesh(new THREE.BoxGeometry(w_, h, d), m); o.position.set(x, y, z); (p || root).add(o); return o; }

  /* ---------- 効果（見た目だけ。状態は読むだけで書き換えない＝再生・判定に影響しない） ----------
     画面の板：フラッシュ（白・反転）・色ずれ・集中線。人：殴られた瞬間に白く光る。物：衝撃の輪・床のひび・土煙・吹き飛ぶ敵の残像。
     カメラ：強い一撃で少し傾く。音：コンボのヒット数で高くなる「キン」（view/sound.js の combo） */
  const FXS = { fl: 0, inv: 0, ab: 0, ln: 0, roll: 0, rollS: 1, mats: null, hp: new Map(), st: new Map(), glow: new Map(), rings: [], cracks: [], crackTex: null };
  const PLATE_FS = 'uniform sampler2D t; uniform vec2 res; uniform float crt; uniform float flip; uniform float fl; uniform float inv; uniform float ab; uniform float ln; uniform float tm; varying vec2 vUv;\n' +
    'float h1(float n){ return fract(sin(n) * 43758.5453); }\n' +
    'void main(){ vec2 uv = flip > 1.5 ? 1. - vUv : flip > .5 ? vec2(vUv.x, 1. - vUv.y) : vUv; vec3 c;\n' +
    ' if (ab > .001) { vec2 o = (uv - .5) * ab * .028; c = vec3(texture2D(t, uv + o).r, texture2D(t, uv).g, texture2D(t, uv - o).b); } else c = texture2D(t, uv).rgb;\n' +
    ' if (crt > .5) { float y = fract(uv.y * res.y); c *= .72 + .28 * sin(y * 3.14159); vec2 d = vUv - .5; c *= 1.12 - dot(d, d) * 1.1; }\n' +
    ' if (ln > .001) { vec2 d = (vUv - .5) * vec2(res.x / res.y, 1.); float a = atan(d.y, d.x), r = length(d), k = floor(a * 38.); float m = step(.6, h1(k * 7.13 + floor(tm * 18.) * 3.7)) * smoothstep(.28, .62, r - h1(k + 1.7) * .12); c = mix(c, vec3(1.), m * ln * .8); }\n' +
    ' c = inv > .5 ? mix(c, 1. - c, fl) : mix(c, vec3(1.), fl);\n' +
    ' gl_FragColor = vec4(c, 1.); }';
  function fxStart() {
    const P = C.PIX, m1 = P.scene.children[0], m2 = P.scene2 && P.scene2.children[0];
    if (!FXS.mats && m1) {
      const U = { fl: { value: 0 }, inv: { value: 0 }, ab: { value: 0 }, ln: { value: 0 }, tm: { value: 0 } };
      const mk = base => new THREE.ShaderMaterial({ uniforms: Object.assign({ t: base.uniforms.t, res: base.uniforms.res, crt: base.uniforms.crt, flip: base.uniforms.flip }, U), vertexShader: base.vertexShader, fragmentShader: PLATE_FS, depthTest: false, depthWrite: false });
      FXS.mats = { U, old1: m1.material, old2: m2 && m2.material, new1: mk(m1.material), new2: m2 && mk(m2.material) };
    }
    if (FXS.mats) { m1.material = FXS.mats.new1; if (m2 && FXS.mats.new2) m2.material = FXS.mats.new2; }
    FXS.fl = FXS.ab = FXS.ln = FXS.roll = 0; FXS.hp.clear(); FXS.st.clear(); FXS.glow.forEach((v, o) => glowSet(o, 0)); FXS.glow.clear();
    FXS.rings.forEach(r => r.m.parent && r.m.parent.remove(r.m)); FXS.cracks.forEach(r => r.m.parent && r.m.parent.remove(r.m)); FXS.rings = []; FXS.cracks = [];
  }
  function fxStop() {
    const P = C && C.PIX; if (P && FXS.mats) { P.scene.children[0].material = FXS.mats.old1; if (P.scene2 && P.scene2.children[0] && FXS.mats.old2) P.scene2.children[0].material = FXS.mats.old2; }
    FXS.glow.forEach((v, o) => glowSet(o, 0)); FXS.glow.clear();
  }
  // 画面の板への合図。fl：フラッシュの強さ（inv で反転）、ab：色ずれ、ln：集中線、roll：カメラの傾き
  function flash(v, inv) { if (v >= FXS.fl) { FXS.fl = v; FXS.inv = inv ? 1 : 0; } }
  function chroma(v) { FXS.ab = Math.max(FXS.ab, v); }
  function lines(v) { FXS.ln = Math.max(FXS.ln, v); }
  function tilt(v) { FXS.rollS = -FXS.rollS; FXS.roll = FXS.rollS * Math.max(Math.abs(FXS.roll), v); }
  // 殴られた人を白く光らせる（材質の emissive を一瞬だけ上げて戻す）
  function glowSet(o, k) { o.traverse(n => { if (!n.isMesh || n.userData.facePlate) return; (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => { if (!m.emissive) return; if (!m.userData.em0) m.userData.em0 = m.emissive.clone(); if (k > 0) m.emissive.setRGB(k, k, k); else m.emissive.copy(m.userData.em0); }); }); }
  function glow(o, life) { if (!o) return; FXS.glow.set(o, life); glowSet(o, .85); }
  // 衝撃の輪（床に寝かせた輪が広がって消える。使い回し）
  function ring(x, z, size, col) {
    if (C.fx('shock_ring', x, .03, z, { floor: 1, s: 1.1 * (size || 1), col: col || 0xfff2c0, life: .38 })) return; // 絵があれば絵の輪（2026-12-04）
    let r = FXS.rings.find(q => q.t >= q.life);
    if (!r) { if (FXS.rings.length >= 8) r = FXS.rings[0]; else { const m = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; r = { m }; FXS.rings.push(r); } }
    r.t = 0; r.life = .38; r.size = size || 1; r.m.material.color.setHex(col || 0xfff2c0); r.m.position.set(x, .03, z); if (r.m.parent !== root) root.add(r.m); r.m.visible = true;
  }
  // 床のひび（1枚の絵を向きと大きさを変えて使い回す。数秒で消える）
  function crackTex() {
    if (FXS.crackTex) return FXS.crackTex; const k = document.createElement('canvas'); k.width = k.height = 128; const g = k.getContext('2d'); g.strokeStyle = 'rgba(20,14,10,.9)'; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { let x = 64, y = 64, a = i / 9 * 6.283 + Math.random() * .4; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { a += (Math.random() - .5) * .9; const l = 6 + Math.random() * 9; x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); g.lineWidth = Math.max(1, 3 - j * .5); } g.stroke(); }
    g.fillStyle = 'rgba(20,14,10,.6)'; g.beginPath(); g.arc(64, 64, 6, 0, 6.283); g.fill();
    return FXS.crackTex = new THREE.CanvasTexture(k);
  }
  function crack(x, z, size) {
    if (C.fx('floor_crack', x, .02, z, { s: 1.4 * (size || 1), life: 5 })) return; // 絵があれば絵のひび（2026-12-04）
    let r = FXS.cracks.find(q => q.t >= q.life);
    if (!r) { if (FXS.cracks.length >= 8) r = FXS.cracks.reduce((a, b) => a.t > b.t ? a : b); else { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; r = { m }; FXS.cracks.push(r); } }
    r.t = 0; r.life = 5; const s = 1.1 * (size || 1); r.m.scale.set(s, s, 1); r.m.rotation.z = Math.random() * 6.283; r.m.position.set(x, .015, z); r.m.material.opacity = 1; if (r.m.parent !== root) root.add(r.m); r.m.visible = true;
  }
  function fxFrame(dt) {
    // 人ごとの変化を見る：体力が減った＝殴られた、倒れた・着地した＝土煙
    for (const e of w.pl.concat(w.en)) {
      if (!e.alive || e.gone) { FXS.hp.delete(e.id); FXS.st.delete(e.id); continue; }
      const f = e.f, z = w.M.z(e), hp0 = FXS.hp.get(e.id), st0 = FXS.st.get(e.id); FXS.hp.set(e.id, f.hp); FXS.st.set(e.id, f.state);
      if (hp0 != null && f.hp < hp0) {
        const v = hp0 - f.hp, mu = MON.use.get(e.id); glow(mu && mu.obj && mu.obj.visible ? mu.obj : f.R.root, e.team === 0 ? .05 : .07);
        if (e.team === 1) { if (f.combo >= 2) BELT.sound.combo(f.combo, pan(f.x)); if (v >= 12) { chroma(Math.min(1, v / 22)); tilt(.025); } }
        else if (v >= 10) chroma(.5);
      }
      if (st0 != null && st0 !== f.state) {
        if (f.state === 'down' && st0 !== 'down') { BELT.shards.smoke(f.x, z, .45 * (e.scale || 1)); if (e.team === 1 && (f.combo || 0) >= 6) ring(f.x, z, .9, 0xe8dcc8); }
        else if (f.state === 'land' && e.team === 0) BELT.shards.smoke(f.x, z, .25);
      }
      // 吹き飛ぶ・浮いている敵の残像
      if (e.team === 1 && f.state === 'hit' && (f.y > .25 || e.fly) && (w.frame % 3 === 0)) BELT.shards.spark(f.x, f.y + .9 * (e.scale || 1), z, false, 0xdfe8ff);
    }
    // 光った人を戻す
    FXS.glow.forEach((v, o) => { v -= dt; if (v <= 0) { glowSet(o, 0); FXS.glow.delete(o); } else FXS.glow.set(o, v); });
    // 輪とひび
    for (const r of FXS.rings) if (r.t < r.life) { r.t += dt; const u = Math.min(1, r.t / r.life), s = (.25 + u * 2.1) * r.size; r.m.scale.set(s, s, s); r.m.material.opacity = (1 - u) * .9; if (u >= 1) r.m.visible = false; }
    for (const r of FXS.cracks) if (r.t < r.life) { r.t += dt; r.m.material.opacity = Math.min(1, (r.life - r.t) / 1.2); if (r.t >= r.life) r.m.visible = false; }
    // 画面の板
    FXS.fl = Math.max(0, FXS.fl - dt * 7); FXS.ab = Math.max(0, FXS.ab - dt * 4); FXS.ln = Math.max(0, FXS.ln - dt * 2.2);
    if (FXS.mats) { const U = FXS.mats.U; U.fl.value = FXS.fl; U.inv.value = FXS.inv; U.ab.value = FXS.ab; U.ln.value = FXS.ln; U.tm.value = performance.now() / 1000; }
  }
  function fxCamera() { if (Math.abs(FXS.roll) > .0005) { C.cam.rotateZ(FXS.roll); FXS.roll *= .86; } else FXS.roll = 0; }
  function start(world, core) {
    C = core; THREE = C.THREE; S = C.S; w = world; view = { cx: null }; shake = 0; endFinish();
    if (root) S.remove(root); root = new THREE.Group(); S.add(root); C.ROOM.visible = false;
    secs = w.stage.sections.map(() => null); itemM.clear(); projM.clear(); propM.clear(); heldM.forEach(m => m.parent && m.parent.remove(m)); heldM.clear();
    BELT.shards.init(C); for (const id of [...MON.use.keys()]) monRelease(id);
    for (const D of Object.values(BELT.ENEMIES)) if (D.monster) monBuf(D.monster.file); // 先に読んでおく
    for (const e of w.pl.concat(w.en)) { e.f.R.root.visible = false; }
    if (bg0 === null) bg0 = S.background; S.background = new THREE.Color(0x1d1a17);
    fxStart();
  }
  // とどめ：少しの間ゆっくりにして（main.js が slow を見る）、倒れる敵へ寄る
  function endFinish() { fin = null; if (C && C.cam.zoom !== 1) { C.cam.zoom = 1; C.cam.updateProjectionMatrix(); } }
  function finishCam(dt) {
    if (!fin) return; fin.t += dt; if (fin.t >= fin.life) { endFinish(); return; }
    const k = Math.min(1, fin.t / .15, (fin.life - fin.t) / .35), dx = Math.max(-2, Math.min(2, fin.x - view.cx));
    C.cam.position.x += dx * .55 * k; C.cam.zoom = 1 + (fin.zoom != null ? fin.zoom : fin.boss ? .45 : .28) * k; C.cam.updateProjectionMatrix();
  }
  function stop() { endFinish(); fxStop(); C && C.fxClear(); for (const id of [...MON.use.keys()]) monRelease(id); if (root) S.remove(root); root = null; BELT.shards.dispose(); heldM.forEach(m => m.parent && m.parent.remove(m)); heldM.clear(); if (C) { C.ROOM.visible = true; if (bg0 !== null) S.background = bg0; bg0 = null; } }

  /* ---------- 舞台（区画ごとに作り、通り過ぎたら消す） ---------- */
  function buildSection(i) {
    const s = w.stage.sections[i], g = new THREE.Group(), L = T().laneZ, x0 = s.x0, x1 = s.x1, W = x1 - x0, cx = (x0 + x1) / 2, back = L[0] - 1.4;
    root.add(g);
    const PAL = { alley: [0x55524e, 0x6a3a2a], dock: [0x44484c, 0x24405a], inside: [0xb59a82, 0x9aa08e], boss: [0x7a6a5a, 0x6a5868], warehouse: [0x6e6a64, 0x56606a], office: [0x5e5048, 0x4a3c4c] }[s.look] || [0xb59a82, 0x9aa08e];
    if (s.look === 'alley' || s.look === 'dock') {
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, 9), tex('plaster', W / 2, 4.5, PAL[0])); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, 0, 1); g.add(fl);
      box(W, 4.5, .3, tex('wood', W / 3, 1.5, PAL[1]), cx, 2.25, back, g);
      if (s.look === 'dock') for (let x = x0 + 1.5; x < x1; x += 4.3) { box(1.1, 1.1, 1.1, LMB(0x7a5a3a), x, .55, back + .8, g); if ((x | 0) % 2) box(.9, .9, .9, LMB(0x8a6a44), x + .1, 1.55, back + .8, g); } // 積んだ木箱 // レンガ風の壁
      box(W, .12, .4, LMB(0x8c8a84), cx, .06, L[2] + 1.2, g); // 歩道の縁
      if (s.look === 'alley') {
      for (let x = x0 + 1; x < x1; x += 3.2) box(.06, .9, .06, LMB(0xd8c020), x, .45, L[0] - .8, g);
      const tape = box(W, .08, .02, BSC(0xffd400), cx, .82, L[0] - .78, g); tape.userData.tape = true; // KEEP OUT テープ
      const k = document.createElement('canvas'); k.width = 512; k.height = 32; const x = k.getContext('2d'); x.fillStyle = '#ffd400'; x.fillRect(0, 0, 512, 32); x.fillStyle = '#111'; x.font = 'bold 22px sans-serif'; for (let i = 0; i < 4; i++) x.fillText('KEEP OUT', 6 + i * 128, 24);
      const t = new THREE.CanvasTexture(k); t.wrapS = THREE.RepeatWrapping; t.repeat.set(W / 4, 1); tape.material = new THREE.MeshBasicMaterial({ map: t }); tape.scale.y = 1.6;
      }
    } else {
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, 9), tex('floor', W / 1.5, 6, PAL[0])); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, 0, 1); g.add(fl);
      box(W, 3.4, .25, tex('wallpaper', W / 2.4, 1.3, PAL[1]), cx, 1.7, back, g);
      box(W, .85, .05, tex('wainscot', W / 1.2, .7, 0xb0a090), cx, .425, back + .14, g);
      box(.25, 3.4, 4, tex('plaster', 1, 1, 0x8a8478), x0, 1.7, back + 2, g);
      if (i === w.stage.sections.length - 1) box(.25, 3.4, 4, tex('plaster', 1, 1, 0x8a8478), x1, 1.7, back + 2, g);
      if (s.look === 'warehouse') for (let x = x0 + 2; x < x1; x += 5.5) { box(2.2, .08, .7, LMB(0x3a3a40), x, 1.2, back + .5, g); box(2.2, .08, .7, LMB(0x3a3a40), x, 2.2, back + .5, g); box(.6, .5, .5, LMB(0x8a6a44), x - .5, 1.5, back + .5, g); box(.5, .6, .5, LMB(0x7a5a3a), x + .6, .3, back + .5, g); } // 棚
      // チョーク線（殺人現場）
      if (s.look === 'inside') { const chalk = new THREE.LineBasicMaterial({ color: 0xe8e6df }), pts = [[0, 0], [.6, .1], [1.1, -.2], [1.6, .3], [1.2, .5], [.5, .45], [0, .3]].map(p => new THREE.Vector3(x0 + 9 + p[0], .014, L[1] + p[1] - .2)); g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), chalk)); }
    }
    return g;
  }
  /* ---------- 壊せる物 ---------- */
  function propMesh(pr) {
    const P = BELT.PROPS[pr.kind], g = new THREE.Group(), z = T().laneZ[pr.lane], glassM = mat('glass', () => BSC(0xa8d8ff, { transparent: true, opacity: .45, depthWrite: false })), frame = mat('frame', () => LMB(0x3a332c));
    const backZ = pr.lane === 0 ? T().laneZ[0] - 1.25 : z;
    switch (P.look) {
      case 'police': box(3.2, 1.0, 1.6, LMB(0xf2f2f2), pr.x, .65, backZ + .5, g); box(3.0, .5, 1.5, LMB(0x111111), pr.x, .9, backZ + .5, g).scale.set(1, .3, 1); box(1.6, .5, 1.4, LMB(0x15181c), pr.x, 1.35, backZ + .5, g);
        g.userData.glass = box(1.2, .45, .02, glassM, pr.x, 1.35, backZ + 1.22, g); box(.3, .1, .3, BSC(0xff2020), pr.x - .2, 1.65, backZ + .5, g); box(.3, .1, .3, BSC(0x2050ff), pr.x + .2, 1.65, backZ + .5, g); break;
      case 'streetLight': box(.1, 2.6, .1, frame, pr.x, 1.3, backZ + .6, g); g.userData.glass = box(.4, .3, .3, BSC(0xfff2c0), pr.x, 2.4, backZ + .6, g); break;
      case 'trash': g.userData.glass = box(.5, .9, .5, LMB(0x3d4a3a), pr.x, .45, z - .1, g); break;
      case 'window': box(1.6, 1.4, .08, frame, pr.x, 1.5, backZ + .05, g); g.userData.glass = box(1.4, 1.2, .03, glassM, pr.x, 1.5, backZ + .12, g); break;
      case 'showcase': box(1.3, .3, .6, frame, pr.x, .15, backZ + .4, g); g.userData.glass = box(1.2, .9, .55, glassM, pr.x, .75, backZ + .4, g); box(.3, .2, .2, BSC(0xe8c040), pr.x, .45, backZ + .4, g); break;
      case 'mirror': box(.9, 1.4, .06, frame, pr.x, 1.25, backZ + .05, g); g.userData.glass = box(.8, 1.3, .03, BSC(0xdfe8ee), pr.x, 1.25, backZ + .1, g); break;
      case 'aquarium': box(1.1, .6, .6, frame, pr.x, .3, backZ + .4, g); g.userData.glass = box(1.0, .7, .55, BSC(0x2f9ad0, { transparent: true, opacity: .55, depthWrite: false }), pr.x, .95, backZ + .4, g); break;
      case 'crate': g.userData.glass = box(.7, .7, .7, LMB(0x9a6a3a), pr.x, .35, (pr.lane === 0 ? backZ + .3 : z), g); break;
      case 'fluorescent': g.userData.glass = box(1.2, .06, .12, BSC(0xf4fff8), pr.x, 2.45, z, g); break;
      case 'bigWindow': box(3.2, 2.5, .1, frame, pr.x, 1.45, backZ, g); g.userData.glass = box(3.0, 2.3, .03, BSC(0x88b8e8, { transparent: true, opacity: .4, depthWrite: false }), pr.x, 1.45, backZ + .08, g); break;
    }
    root.add(g); return g;
  }
  function propBroken(pr) { const m = propM.get(pr.id); if (!m || m.userData.done) return; m.userData.done = true; const gl = m.userData.glass; if (gl) { gl.visible = false; if (BELT.PROPS[pr.kind].look === 'trash') { gl.visible = true; gl.scale.y = .5; gl.position.y = .22; gl.rotation.z = .4; } } } // 割れた枠だけ残す
  /* ---------- アイテム ---------- */
  function itemMesh(kind) {
    const L = BELT.ITEMS[kind].look, m = LMB(L.color); let geo;
    switch (L.shape) {
      case 'rod': geo = new THREE.CylinderGeometry(L.w / 2, L.w / 2, L.h, 6); break;
      case 'cyl': geo = new THREE.CylinderGeometry(L.w / 2, L.w / 2, L.h, 10); break;
      case 'disc': geo = new THREE.CylinderGeometry(L.w / 2, L.w / 2, L.h, 12); break;
      case 'ring': geo = new THREE.TorusGeometry(L.w / 2 * .7, L.w / 2 * .3, 6, 12); break;
      case 'bottle': geo = new THREE.CylinderGeometry(L.w * .3, L.w / 2, L.h, 8); break;
      case 'shard': geo = new THREE.ConeGeometry(L.w / 2, L.h, 3); break;
      default: geo = new THREE.BoxGeometry(L.w, L.h, L.d || L.w);
    }
    const o = new THREE.Mesh(geo, kind === 'shard' || kind === 'bottle' ? BSC(L.color, { transparent: true, opacity: .8 }) : m); o.userData.L = L; return o;
  }
  function layItem(o, it) { const L = o.userData.L; if (L.lay) { o.position.set(it.x, L.w / 2 + .01, T().laneZ[it.lane]); o.rotation.set(0, 0, Math.PI / 2); return; } o.position.set(it.x, (L.shape === 'rod' || L.shape === 'shard' ? L.w / 2 : L.shape === 'ring' ? L.w * .35 : L.h / 2) + .01, T().laneZ[it.lane]); o.rotation.set(L.shape === 'rod' || L.shape === 'shard' ? Math.PI / 2 : 0, 0, L.shape === 'rod' ? Math.PI / 2 : 0); }

  /* ---------- 1フレームの描画 ---------- */
  function frame(dt) {
    if (!w) return; const M = w.M, t = T();
    // 区画：見える範囲だけ
    w.stage.sections.forEach((s, i) => { const need = s.x1 > w.st.cx - t.screenHalf - 3 && s.x0 < w.st.cx + t.screenHalf + 6;
      if (need && !secs[i]) { secs[i] = buildSection(i); for (const pr of w.props) if (pr.sec === i && !propM.has(pr.id)) { propM.set(pr.id, propMesh(pr)); if (pr.broken) propBroken(pr); } }
      if (!need && secs[i]) { root.remove(secs[i]); secs[i].traverse(o => o.geometry && o.geometry.dispose()); secs[i] = null; for (const pr of w.props) if (pr.sec === i && propM.has(pr.id)) { root.remove(propM.get(pr.id)); propM.delete(pr.id); } } });
    for (const pr of w.props) if (pr.broken) propBroken(pr);
    // 格闘家（姿勢は格闘の render。ヒットストップ中の揺れも同じ）
    C.hitstop = w.hitstop;
    for (const e of w.pl.concat(w.en)) {
      const f = e.f, vis = e.alive && !e.gone && !(e.down && false); f.R.root.visible = vis;
      const mu = e.team === 1 && vis ? monFor(e) : null; if (!mu && MON.use.has(e.id)) monRelease(e.id);
      if (!vis) continue;
      if (mu && mu.obj) { f.zView = M.z(e); f.render(); f.R.root.visible = false; mu.obj.visible = !(e.f.state === 'ko' && e.koT > t.koRemoveF - 30) || !!((e.koT >> 2) & 1); monUpdate(e, mu, dt); continue; } // モンスター：人形は隠して、モンスターを同じ場所に
      f.zView = M.z(e); if (e.scale !== 1) f.R.root.scale.setScalar(e.scale); else f.R.root.scale.setScalar(1);
      if (e.team === 1 && e.f.state === 'ko' && e.koT > t.koRemoveF - 30) f.R.root.visible = (e.koT >> 2) & 1; // 消える前に点滅
      if (e.team === 0 && e.down) f.R.root.visible = true;
      f.render();
      if (e.team === 0 && (f.state === 'dash' || f.state === 'airdash' || (f.state === 'attack' && f.atk && f.atk.super)) && (w.frame % 3 === 0)) BELT.shards.spark(f.x - f.facing * .35, f.y + 1, M.z(e), false, f.atk && f.atk.super ? 0xffd400 : 0x5ad8ff); // 残像
      if (f.state === 'attack' && f.atk && f.atk.def.wpn) { const h = f.atk.def.hits[0]; if (f.atk.f >= h.st && f.atk.f < h.st + h.act) { const b = h.box, B = C.BODY; for (let k = 0; k < 3; k++) { const u = (k + .5) / 3; BELT.shards.spark(f.x + f.facing * (b[0] + (b[1] - b[0]) * u) * B, f.y + (b[2] + (b[3] - b[2]) * (f.atk.f - h.st) / Math.max(1, h.act)) * B, M.z(e), false, 0xbfe6ff); } } } // 剣の光の筋
      if (e.team === 0 && e.fd && (w.frame % 4 === 0)) BELT.shards.spark(f.x + f.facing * .3, f.y + 1, M.z(e), false, 0x5aff8a, true); // フォルトレスのバリア
      if (f.state === 'attack' && f.atk && f.atk.def === BELT.MV.h_spin) f.R.root.rotation.y += Math.min(f.atk.f, 40) * .45; // 大回転は体ごと回す（見た目だけ）
      // 持っている物（右手）
      const hm = heldM.get(e.id);
      if (e.hold) { if (!hm || hm.userData.kind !== e.hold.kind) { if (hm) hm.parent && hm.parent.remove(hm); const o = itemMesh(e.hold.kind); o.userData.kind = e.hold.kind; o.rotation.x = Math.PI / 2; o.position.set(0, -.1, .05); if (BELT.ITEMS[e.hold.kind].kind === 'heavy') { const L = o.userData.L; o.position.set(0, -.05, L.h * .42); } f.R.wr[1].add(o); heldM.set(e.id, o); } }
      else if (hm) { hm.parent && hm.parent.remove(hm); heldM.delete(e.id); }
    }
    C.hitstop = 0;
    // 置いてあるアイテム
    const seen = new Set();
    for (const it of w.items) { seen.add(it.id); let o = itemM.get(it.id); if (!o) { o = itemMesh(it.kind); root.add(o); itemM.set(it.id, o); } layItem(o, it); o.position.y += Math.abs(Math.sin(performance.now() / 300 + it.id)) * .04; }
    for (const [id, o] of itemM) if (!seen.has(id)) { root.remove(o); itemM.delete(id); }
    // 投げた物・弾・炎
    const seenP = new Set();
    for (const q of w.proj) { seenP.add(q.id); let o = projM.get(q.id);
      if (!o) { o = q.kind === 'item' ? itemMesh(q.item) : new THREE.Mesh(new THREE.SphereGeometry(q.kind === 'bullet' ? .04 : .2, 6, 4), BSC(q.kind === 'bullet' ? 0xfff2a0 : 0xff5a1e)); root.add(o); projM.set(q.id, o); }
      o.position.set(q.x, q.y + (q.kind === 'flame' ? 0 : .1), M.z(q)); if (q.kind === 'item') { o.rotation.z += q.vx * dt * (q.mode === 'roll' ? -2 : 1.5); } }
    for (const [id, o] of projM) if (!seenP.has(id)) { root.remove(o); projM.delete(id); }
    fxFrame(dt);
    // イベント（見た目と音）
    for (const e of w.ev) onEvent(e); w.ev.length = 0;
    BELT.shards.update(dt); C.fxTick(dt); // 絵のエフェクト（格闘の芯の fx。assets/ui/fx_*.png）
    // カメラ（方式の部品）
    M.camera(C.cam, w.st.cx, w, view);
    finishCam(dt); fxCamera();
    // ピンチの心音
    if (w.pl.some(p => p.alive && !p.down && p.f.hp > 0 && p.f.hp <= T().pinch.hp) && !w.st.clear && !w.st.over) { beatT -= dt; if (beatT <= 0) { BELT.sound.beat(); beatT = .8; } } else beatT = 0;
    if (shake > .002) { C.cam.position.x += (Math.random() - .5) * shake; C.cam.position.y += (Math.random() - .5) * shake; shake *= .85; } else shake = 0;
  }
  const pan = x => Math.max(-1, Math.min(1, (x - w.st.cx) / T().screenHalf)) * .7;
  // 振動（対応している端末だけ。iPhone の Safari は未対応）
  const buzz = v => { try { if (navigator.vibrate) navigator.vibrate(v); } catch (err) { } };
  function onEvent(e) {
    switch (e.t) {
      case 'sfx': C.sfx(e.k); break;
      case 'spark': BELT.shards.spark(e.x, e.y, e.z, e.big, e.col, e.blocked); C.fx(e.blocked ? 'guard' : 'hit', e.x, e.y, e.z, { s: (e.big ? 1 : .7) * Math.min(1.6, e.scale || 1), col: e.blocked || !e.col ? 0xffffff : e.col }); break;
      case 'fxs': C.fx(e.k, e.x, e.y, e.z, e.o); break; // 格闘の芯から（カウンター・振りの軌跡・KO・壁・雷神拳・土煙 など）
      case 'shake': shake = Math.max(shake, e.v); break;
      case 'break': { const P = BELT.PROPS[e.kind];
        if (e.glass) { BELT.sound.glass(e.size, pan(e.x)); BELT.shards.burst(e.x, e.y, e.z + (P.look === 'fluorescent' ? 0 : .2), Math.round(14 + e.size * 22), { color: P.look === 'aquarium' ? 0x7fc8f0 : 0xcfeeff, w: P.w, h: P.y1 - P.y0, size: e.size, dir: Math.sign(e.x - e.hx) || 0, power: e.size });
          if (P.look === 'aquarium') BELT.shards.burst(e.x, e.y, e.z, 12, { color: 0x3fa0e0, size: .6, power: .6 }); shake = Math.max(shake, .03 * e.size); }
        else { BELT.sound.thud(P.mat || 'wood', e.size, pan(e.x)); BELT.shards.burst(e.x, e.y, e.z, 10, { color: 0x3d4a3a, size: 1.4 }); }
        break; }
      case 'crack': BELT.sound.crack(e.size, pan(e.x)); BELT.shards.burst(e.x, 1.2, e.z, 4, { size: .6 }); break;
      case 'itemBreak': { const L = BELT.ITEMS[e.kind].look;
        if (e.how === 'shatter') { BELT.sound.glass(Math.min(.9, .5 + e.size * .4), pan(e.x)); BELT.shards.burst(e.x, e.y, e.z, 14, { color: L.color, size: .7 }); }
        else if (e.how === 'smoke') { BELT.sound.thud('smoke', 1, pan(e.x)); BELT.shards.smoke(e.x, e.z, 1.4); }
        else { BELT.sound.thud(BELT.ITEMS[e.kind].snd || 'wood', e.size, pan(e.x)); BELT.shards.burst(e.x, e.y, e.z, 10, { color: L.color, size: 1.3, power: .7 }); }
        break; }
      case 'smoke': BELT.shards.smoke(e.x, e.z, e.r); break;
      case 'sfx2': if (e.k === 'gun') BELT.sound.gun(pan(e.x)); break;
      case 'allRange': ring(e.x, e.z, 1.6, 0xffe06a); lines(.5); for (const c of [0x5ad8ff, 0xffd400, 0xffffff]) BELT.shards.spark(e.x, 1, e.z, true, c); BELT.shards.burst(e.x, 1, e.z, 30, { color: 0xffe06a, w: 2, h: 2, size: 1, power: 1.3 }); C.sfx('rc'); shake = Math.max(shake, .1); break;
      case 'ko': C.sfx('heavy'); break;
      case 'pick': C.sfx('land'); break;
      case 'grab': { const p = w.pl[e.pi]; BELT.sound.grab(p ? pan(p.f.x) : 0); buzz([70, 40, 110]); break; }
      case 'grabEnd': buzz(30); break;
      case 'finish': { flash(.55); lines(1); chroma(.8); ring(e.x, e.z, e.boss ? 1.8 : 1.2); C.fx('ko_star', e.x, (e.y || 0) + 1.1, e.z, { s: e.boss ? 3.4 : 2.6 });
        fin = { x: e.x, t: 0, life: e.boss ? 2.2 : 1.1, boss: e.boss };
        BELT.sound.glass(e.boss ? 1.5 : 1.1, pan(e.x)); BELT.shards.burst(e.x, e.y + 1, e.z, e.boss ? 60 : 28, { color: 0xcfeeff, w: 1.2, h: 1.2, size: e.boss ? 1.5 : 1, power: e.boss ? 1.5 : 1.1 }); shake = Math.max(shake, .06); break; }
      case 'cont': C.sfx('rc'); break;
      case 'super': { flash(.3); lines(.9); const en = w.pl.concat(w.en).find(x => x.id === e.id); C.sfx('super'); shake = Math.max(shake, .08); if (en) { C.fx('ko_star', en.f.x, 1.2, w.M.z(en), { s: 2.2, col: 0xffe08a }); C.fx(C.fxPick('heat_flame_1', 'heat_flame_2'), en.f.x, .6, w.M.z(en), { s: 1.5, life: .6 }); for (const c of [0xffd400, 0xff3a3a, 0xffffff]) BELT.shards.spark(en.f.x, 1.1, w.M.z(en), true, c); fin = { x: en.f.x, t: 0, life: .6, zoom: .35 }; } break; }
      case 'deadAngle': C.fx('ink_cyan', e.x, 1, e.z, { s: 1.5 }); C.sfx('rc'); shake = Math.max(shake, .06); BELT.shards.spark(e.x, 1, e.z, true, 0xffffff); break;
      case 'fd': BELT.shards.spark(e.x, 1, e.z, false, 0x5aff8a, true); C.fx('guard', e.x, 1, e.z, { s: 1, col: 0x9cff9c }); break;
      case 'danger': C.sfx('super'); shake = Math.max(shake, .05); break;
      case 'negative': C.sfx('block'); break;
      case 'rc': { const en = w.pl.concat(w.en).find(x => x.id === e.id); if (en) C.fx('ink_cyan', en.f.x, 1.1, w.M.z(en), { s: 1.8 }); if (en) for (const c of [0xff3a5a, 0xffd400, 0x5ad8ff]) BELT.shards.spark(en.f.x, 1, w.M.z(en), true, c); shake = Math.max(shake, .06); break; }
      case 'counter': if (e.mortal) { flash(.7, true); lines(.7); chroma(1); } else chroma(.4); if (!fin || e.mortal) fin = { x: e.x, t: 0, life: e.mortal ? .8 : .35, zoom: e.mortal ? .4 : .12 }; C.sfx('heavy'); if (e.mortal) { BELT.sound.glass(1.2, pan(e.x)); shake = Math.max(shake, .12); } break;
      case 'wallStick': chroma(.6); tilt(.035); crack(e.x, e.z, .8); C.fx('wall_crack', e.x, 1.2, e.z, { s: 1.7 }); C.sfx('heavy'); shake = Math.max(shake, .07); BELT.shards.burst(e.x, 1.2, e.z, 8, { color: 0xb0a090, size: .8, power: .5 }); break;
      case 'wallBreak': flash(.5); lines(1); chroma(1); tilt(.05); C.fx('ko_star', e.x, (e.y || 0) + 1.1, e.z, { s: 3 }); C.fx('wall_crack', e.x, 1.2, e.z, { s: 2.2 }); BELT.sound.glass(1.5, pan(e.x)); C.sfx('rc'); shake = Math.max(shake, .16); buzz([50, 30, 90]); BELT.shards.burst(e.x, e.y + 1, e.z, 70, { color: 0xcfeeff, w: 2, h: 2.4, size: 1.5, power: 1.6 }); fin = { x: e.x, t: 0, life: 1.1, zoom: .3 }; break;
      case 'ikStart': C.sfx('super'); shake = Math.max(shake, .05); break;
      case 'ik': if (e.hit) { flash(.85, true); lines(1); chroma(1); tilt(.06); ring(e.x, e.z, 2); C.fx('heat_smash', e.x, (e.y || 0) + 1, e.z, { s: 2.8, col: 0xff8080 }); BELT.sound.glass(1.5, pan(e.x)); C.sfx('heavy'); shake = Math.max(shake, .22); buzz([90, 40, 160]); BELT.shards.burst(e.x, e.y + 1, e.z, 80, { color: 0xff3a3a, w: 1.6, h: 2, size: 1.5, power: 1.8 }); fin = { x: e.x, t: 0, life: 1.8, zoom: .5 }; } break;
      case 'heavyHit': chroma(.6); tilt(.03); ring(e.x, T().laneZ[1], 1); crack(e.x, T().laneZ[1], .9); BELT.sound.thud(BELT.ITEMS[e.kind].snd || 'wood', 1.4, pan(e.x)); break;
      case 'spin': C.sfx('swing'); shake = Math.max(shake, .05); break;
      case 'drop': C.sfx('land'); break;
      case 'swap': C.sfx('land'); break;
      case 'epick': C.sfx('land'); break;
      case 'comboEnd': C.sfx('land'); break;
      case 'team': { flash(.5); lines(1); chroma(.8);
        BELT.sound.glass(1.5, 0); C.sfx('rc'); shake = Math.max(shake, .14); buzz([40, 30, 80]);
        for (let i = -2; i <= 2; i++) BELT.shards.burst(w.st.cx + i * 1.2, 1.6, T().laneZ[1], 12, { color: i & 1 ? 0xffe06a : 0x9fe6ff, w: 1, h: 1.4, size: 1.1, power: 1.2 });
        break; }
      case 'rage': { flash(.5, true); lines(.6); const en = w.en.find(x => x.id === e.id); if (en) { recolor(en.f, 0xc8261e); C.fx('heat_flame_1', en.f.x, .8, w.M.z(en), { s: 1.8, life: .8, col: 0xff6060 }); } C.sfx('rc'); shake = Math.max(shake, .12); break; }
      case 'quake': chroma(.5); tilt(.04); ring(e.x, T().laneZ[1], 2.2, 0xd8c8a8); crack(e.x, T().laneZ[1], 1.6); C.sfx('heavy'); shake = Math.max(shake, .13); for (let i = -2; i <= 2; i++) BELT.shards.burst(e.x + i * .8, .08, T().laneZ[1], 5, { color: 0x8a7a66, size: .8, power: .5 }); break;
      case 'spawn': { const en = w.en.find(x => x.id === e.id); if (en) recolor(en.f, BELT.ENEMIES[e.kind].color); break; }
    }
    BELT.hud.onEvent(e);
  }
  // 敵の色（入れ物を使い回すので、出てくるたびに塗り直す。tint と同じ 0.6 倍）
  function recolor(f, col) { const c = new THREE.Color(col).multiplyScalar(.6); f.entry.scene.traverse(o => { if (!o.isMesh || o.userData.facePlate) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.color && m.color.copy(c)); }); }
  // 画面上の位置（判定の箱を描くため）
  const V = () => new THREE.Vector3();
  let v1 = null;
  function project(x, y, z) { v1 = v1 || V(); v1.set(x, y, z).project(C.cam); return [(v1.x + 1) / 2, (1 - v1.y) / 2]; }
  return { start, stop, frame, project, get view() { return view; }, get slow() { return !!fin; } };
})();
