/* ダンジョン共通：ゲームの状態。入力と前の状態だけで次が決まる（ベルトと同じ。DESIGN 1 章）
   人・敵の床の上の位置は px・pz・ang（向き、ラジアン。0＝+x）。格闘家（Fighter）の x は、芯を呼ぶ間だけ使う局所の座標 */
window.DIA = window.DIA || {};
DIA.world = (function () {
  const T = () => DIA.TUNING, C = () => window.CF_CORE;
  function resetFighter(f) {
    f.reset(0); f.facing = 1; f.hist.length = 0; f.burst = 0; f.tension = 0; f.sa = 0; f.st = C().newStats();
    f.recF = 0; f.thrInv = 0; f.endComboNext = false; f.lastSpBtn = false; f.airAtkUsed = false; f.punishThrow = false; f.crouchBlock = false;
    f.pj = 0; f.hitTier = 0; f.lastPr = 1; f.readT = 0; f.cpu = false; f.zView = null; f.walkPh = 0;
  }
  function create(o) {
    const w = {
      frame: 0, seed: o.seed >>> 0, rng: (o.seed >>> 0) || 1, hitstop: 0, np: o.players.length, team: 0, together: false, M: o.method, depth: 1, nextId: 1,
      pl: [], en: [], items: [], props: [], dg: null,
      st: { over: false, clear: false, endT: 0, boss: null, bossKO: false, descendT: 0, room: -1, msgRoom: -1, choose: null, clue: false, solved: false, bossKind: 'boss' },
      score: { kills: 0, maxCombo: 0, pts: 0, frames: 0, floors: 0, best: null, clues: 0 },
      combo: { ent: -1 }, ev: [], quiet: !!o.quiet, hashes: [], log: [],
    };
    o.players.forEach((f, i) => {
      resetFighter(f);
      const p = { id: w.nextId++, team: 0, pi: i, f, px: 0, pz: 0, ang: -Math.PI / 2, scale: 1, alive: true, down: false, lock: -1, equip: null, I: DIA.newInState(), gone: false, sideT: 0, rv: 0, room: -1, spare: null, uw: 0, giveP: 0, hurtBy: -1, rescueCd: 0, hpMax: T().hpMax, pk: {} };
      f.B = p; w.pl.push(p);
    });
    o.pool.forEach((slot, i) => {
      const e = { id: w.nextId++, team: 1, slot: i, f: slot.f, bossSlot: !!slot.boss, px: -99, pz: -99, ang: 0, scale: 1, alive: false, gone: true, kind: null, hpMax: 0, ai: null, koT: 0, room: -1, dmgMul: 1 };
      slot.f.B = e; resetFighter(slot.f); w.en.push(e);
    });
    newFloor(w, 1);
    return w;
  }
  // 階を作る（最初の階・階段を下りたとき）。敵の入れ物は空に戻す
  function newFloor(w, depth) {
    w.depth = depth; const dg = DIA.dungeon.generate(w, depth); w.dg = dg;
    w.items = dg.items.map(it => Object.assign({ id: w.nextId++ }, it));
    w.props = dg.props.map(p => Object.assign({ id: w.nextId++, hp: p.kind === 'glass' ? 1 : 2, broken: false }, p));
    for (const e of w.en) { e.alive = false; e.gone = true; e.f.atk = null; e.px = e.pz = -99; }
    for (const p of w.pl) { if (p.down) { resetFighter(p.f); p.f.hp = T().reviveHp; p.down = false; } p.rv = 0; p.room = -1; p.uw = 0; p.hurtBy = -1; p.px = dg.start.px + (w.np > 1 ? (p.pi ? .6 : -.6) : 0); p.pz = dg.start.pz; p.ang = -Math.PI / 2; p.lock = -1; const f = p.f; f.state = 'idle'; f.atk = null; f.vx = 0; f.vy = 0; f.y = 0; f.x = 0; f.stun = 0; f.endCombo(); }
    w.st.boss = null; w.st.bossKO = false; w.st.room = -1; w.st.descendT = 0; w.st.clue = false;
    const B = DIA.CASE.floors[depth - 1]; w.st.bossKind = B ? B.boss : ['boss', 'boss2', 'boss3'][BELT.rndInt(w, 3)];
  }
  // メリケンサックを1つ作る（段 tier・攻撃＋% は種つき乱数）
  function knuckles(w, tierMax, px, pz) {
    const K = DIA.KNUCKLES; let tier = Math.min(K.length - 1, BELT.rndInt(w, tierMax + 1));
    if (tier === K.length - 2 && BELT.rnd(w) < .08) tier = K.length - 1; // まれに証拠品
    const D = K[tier], atk = D.atk[0] + BELT.rndInt(w, D.atk[1] - D.atk[0] + 1);
    const fx = BELT.rnd(w) < T().fxRate[tier] ? DIA.FX_KEYS[BELT.rndInt(w, DIA.FX_KEYS.length)] : null; // 特殊効果
    return { id: w.nextId++, kind: 'knuckles', tier, atk, fx, px, pz };
  }
  // 状態のハッシュ（同じ種・同じ入力なら同じ値になるはず）
  const FF = ['x', 'y', 'vx', 'vy', 'hp', 'sf', 'stun', 'inv', 'combo', 'comboDmg', 'facing', 'jumps', 'recF', 'thrInv', 'jgT', 'lastFwd', 'jug'];
  const FB = ['air', 'airAtkUsed', 'airReset', 'back', 'crouch', 'crouchBlock', 'wallBounced', 'endComboNext', 'prevBack', 'rage', 'rageUsed'];
  function hash(w) {
    const H = new BELT.Hash();
    H.n(w.frame).n(w.rng).n(w.hitstop).n(w.depth).n(w.st.over).n(w.st.clear).n(w.st.room).n(w.st.descendT).n(w.st.clue).n(w.st.solved).s(w.st.bossKind).s(w.st.choose ? w.st.choose.opts.join() + w.st.choose.pick.join() : '');
    for (const r of w.dg.rooms) H.n(r.active).n(r.cleared).n(r.timer || 0).n(r.wave || 0).n(r.failed ? 1 : 0);
    for (const e of w.pl.concat(w.en)) {
      const f = e.f; H.n(e.down ? 1 : 0).n(e.rv || 0).n(e.uw || 0).n(e.spare ? e.spare.atk : -1).n(e.lastBy == null ? -1 : e.lastBy).n(e.tossN || 0).n(e.alive).n(e.px).n(e.pz).n(e.ang).n(e.koT || 0).n(e.lock == null ? -2 : e.lock).n(e.equip ? e.equip.atk : -1).s(e.equip && e.equip.fx || '').n(e.hpMax || 0).n(e.elite ? 1 : 0).n(e.bleed || 0).n(e.slam || 0).s(e.pk ? JSON.stringify(e.pk) : '');
      if (!e.alive) continue;
      H.s(f.state); for (const k of FF) H.n(f[k]); for (const k of FB) H.n(f[k]);
      if (f.atk) H.s(f.atk.def.name).n(f.atk.f).n(f.atk.contact).n((f.atk.bh || []).length);
      if (f.thr) H.n(f.thr.f).n(f.thr.hold).n(f.thr.tgt ? f.thr.tgt.B.id : -1);
      H.s(f.hist.join(''));
      if (e.ai) H.s(e.ai.st).n(e.ai.t).n(e.ai.cool).n(e.ai.k).n(e.ai.c);
    }
    for (const it of w.items) H.n(it.id).n(it.px).n(it.pz);
    for (const p of w.props) H.n(p.hp).n(p.broken ? 1 : 0);
    H.n(w.team).n(w.score.clues).n(w.score.kills).n(w.score.pts).n(w.score.maxCombo);
    return H.hex;
  }
  return { create, newFloor, resetFighter, knuckles, hash };
})();
