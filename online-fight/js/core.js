/* オンライン対戦（試作）— 対戦ロジック（決定論）
 * 整数だけで計算する。状態は固定長の Int32Array 1本（保存・復元・ハッシュが速い）。
 * ブラウザでは window.OF.core、Node では require() で使う。
 * 単位：長さ mm、時間 フレーム（60Hz）。
 */
(function (root) {
  'use strict';
  const VERSION = 'of-core-1';

  // 入力ビット
  const L = 1, R = 2, U = 4, D = 8, P = 16, K = 32;

  // 状態の並び（全体）
  const G_FRAME = 0, G_RNG = 1, G_ROUND = 2, G_TIMER = 3, G_PHASE = 4, G_PT = 5,
    G_W0 = 6, G_W1 = 7, G_STOP = 8, G_RWIN = 9, G_RESULT = 10;
  // 格闘家（p=0,1 それぞれ F_SIZE 個）
  const F_BASE = 16, F_SIZE = 24;
  const X = 0, Y = 1, VX = 2, VY = 3, FACE = 4, ST = 5, STF = 6, HP = 7, MOVE = 8, MOVEF = 9,
    STUN = 10, HIT = 11, COMBO = 12, PREV = 13, HOLD = 14, CROUCH = 15, BUF = 16, KO = 17, DMG = 18;
  // 演出イベント（そのフレームで起きたこと。種類・誰・値）
  const EV_BASE = F_BASE + F_SIZE * 2, EV_N = 4;
  const SIZE = EV_BASE + EV_N * 3;

  // 状態の種類
  const IDLE = 0, WALK = 1, CROUCHS = 2, JUMP = 3, ATTACK = 4, HITSTUN = 5, BLOCKSTUN = 6,
    AIRHIT = 7, KD = 8, KOS = 9;
  // 段
  const H = 1, M = 2, LOW = 3, O = 4;
  // イベント
  const EV_HIT = 1, EV_BLOCK = 2, EV_KO = 3, EV_CRIT = 4, EV_ROUND = 5, EV_SWING = 6, EV_FIGHT = 7;
  // 試合の段階
  const PH_INTRO = 0, PH_FIGHT = 1, PH_END = 2, PH_MATCH = 3;

  const WALL = 3500, PUSH_W = 520, GRAV = 11, ROUND_FRAMES = 60 * 60, WIN_ROUNDS = 2;

  // 技（共通の骨組み。キャラの性能は倍率で変える）
  //  st=発生 act=持続 rec=硬直 dmg=威力 rng=間合い lvl=段 hs=のけぞり bs=ガード硬直 push=押し戻し kd=ダウン
  const MOVES = [
    null,
    { id: 1, name: '立ちP', st: 5, act: 3, rec: 9, dmg: 45, rng: 950, lvl: H, hs: 15, bs: 10, push: 110 },
    { id: 2, name: '立ちK', st: 9, act: 4, rec: 15, dmg: 75, rng: 1250, lvl: M, hs: 19, bs: 13, push: 150 },
    { id: 3, name: 'しゃがみP', st: 5, act: 3, rec: 10, dmg: 30, rng: 900, lvl: LOW, hs: 14, bs: 9, push: 100 },
    { id: 4, name: 'しゃがみK', st: 11, act: 4, rec: 22, dmg: 70, rng: 1300, lvl: LOW, hs: 0, bs: 14, push: 150, kd: 1 },
    { id: 5, name: 'ジャンプP', st: 4, act: 6, rec: 6, dmg: 50, rng: 900, lvl: O, hs: 16, bs: 11, push: 90 },
    { id: 6, name: 'ジャンプK', st: 6, act: 8, rec: 8, dmg: 70, rng: 1150, lvl: O, hs: 18, bs: 12, push: 120 }
  ];

  // 標準の性能と、キャラごとに許す範囲（combat.json の検証にも使う）
  const STAT_DEFAULT = { hp: 1000, walk: 40, back: 32, jumpV: 190, jumpX: 45, atk: 100, def: 100 };
  const STAT_RANGE = {
    hp: [800, 1200], walk: [30, 55], back: [24, 45], jumpV: [170, 210], jumpX: [35, 60], atk: [85, 115], def: [85, 115]
  };

  function clampStats(src, apply) {
    const out = Object.assign({}, STAT_DEFAULT);
    if (apply && src) {
      for (const k in STAT_RANGE) {
        const v = src[k];
        if (typeof v === 'number' && isFinite(v)) {
          out[k] = Math.max(STAT_RANGE[k][0], Math.min(STAT_RANGE[k][1], Math.round(v)));
        }
      }
    }
    return out;
  }

  // cfg = { players: [stats0, stats1] }（clampStats 済みのもの）
  function makeConfig(stats0, stats1, applyStats) {
    return { version: VERSION, players: [clampStats(stats0, applyStats), clampStats(stats1, applyStats)] };
  }

  function create(cfg, seed) {
    const s = new Int32Array(SIZE);
    s[G_RNG] = (seed | 0) || 0x1234567;
    s[G_ROUND] = 0;
    s[G_W0] = 0; s[G_W1] = 0;
    s[G_RESULT] = -2;
    resetRound(s, cfg);
    return s;
  }

  function fb(p) { return F_BASE + p * F_SIZE; }

  function resetRound(s, cfg) {
    s[G_ROUND]++;
    s[G_TIMER] = ROUND_FRAMES;
    s[G_PHASE] = PH_INTRO; s[G_PT] = 0; s[G_STOP] = 0; s[G_RWIN] = -1;
    for (let p = 0; p < 2; p++) {
      const b = fb(p);
      for (let i = 0; i < F_SIZE; i++) s[b + i] = 0;
      s[b + X] = p === 0 ? -1200 : 1200;
      s[b + FACE] = p === 0 ? 1 : -1;
      s[b + HP] = cfg.players[p].hp;
      s[b + ST] = IDLE;
    }
  }

  function rand(s) { // xorshift32（状態の中に持つ）
    let x = s[G_RNG];
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    s[G_RNG] = x;
    return x >>> 0;
  }

  function ev(s, type, p, val) {
    for (let i = 0; i < EV_N; i++) {
      const e = EV_BASE + i * 3;
      if (s[e] === 0) { s[e] = type; s[e + 1] = p; s[e + 2] = val | 0; return; }
    }
  }

  function grounded(s, b) { return s[b + Y] === 0 && s[b + VY] === 0; }

  function startMove(s, b, mv) {
    s[b + ST] = ATTACK; s[b + MOVE] = mv; s[b + MOVEF] = 0; s[b + HIT] = 0;
    s[b + VX] = 0;
  }

  function think(s, p, cfg, inp, pressed) {
    const b = fb(p), st = s[b + ST], face = s[b + FACE], ps = cfg.players[p];
    const back = face > 0 ? L : R, fwd = face > 0 ? R : L;
    if (st === IDLE || st === WALK || st === CROUCHS) {
      if (inp & U) {
        s[b + ST] = JUMP; s[b + VY] = ps.jumpV; s[b + MOVE] = 0; s[b + CROUCH] = 0;
        s[b + VX] = (inp & fwd) ? ps.jumpX * face : (inp & back) ? -ps.jumpX * face : 0;
        s[b + Y] = 1; // 次の物理計算で空中扱いにする
        return;
      }
      if (pressed & (P | K)) {
        const crouch = (inp & D) ? 1 : 0;
        s[b + CROUCH] = crouch;
        startMove(s, b, crouch ? ((pressed & P) ? 3 : 4) : ((pressed & P) ? 1 : 2));
        ev(s, EV_SWING, p, s[b + MOVE]);
        return;
      }
      if (inp & D) { s[b + ST] = CROUCHS; s[b + CROUCH] = 1; s[b + VX] = 0; return; }
      s[b + CROUCH] = 0;
      if (inp & fwd) { s[b + ST] = WALK; s[b + VX] = ps.walk * face; }
      else if (inp & back) { s[b + ST] = WALK; s[b + VX] = -ps.back * face; }
      else { s[b + ST] = IDLE; s[b + VX] = 0; }
      return;
    }
    if (st === JUMP) {
      if (s[b + MOVE] === 0 && (pressed & (P | K))) {
        s[b + MOVE] = (pressed & P) ? 5 : 6; s[b + MOVEF] = 0; s[b + HIT] = 0;
        ev(s, EV_SWING, p, s[b + MOVE]);
      } else if (s[b + MOVE] !== 0) {
        s[b + MOVEF]++;
        const mv = MOVES[s[b + MOVE]];
        if (s[b + MOVEF] >= mv.st + mv.act + mv.rec) s[b + MOVE] = 0;
      }
      return;
    }
    if (st === ATTACK) {
      s[b + MOVEF]++;
      const mv = MOVES[s[b + MOVE]];
      // つなぎ：P が当たる・ガードされたら K でキャンセル
      if (s[b + HIT] && (s[b + MOVE] === 1 || s[b + MOVE] === 3) && (pressed & K) && s[b + MOVEF] >= mv.st + 1) {
        const crouch = (inp & D) ? 1 : 0;
        s[b + CROUCH] = crouch;
        startMove(s, b, crouch ? 4 : 2);
        ev(s, EV_SWING, p, s[b + MOVE]);
        return;
      }
      if (s[b + MOVEF] >= mv.st + mv.act + mv.rec) {
        s[b + MOVE] = 0;
        s[b + ST] = s[b + CROUCH] ? CROUCHS : IDLE;
      }
      return;
    }
    if (st === HITSTUN || st === BLOCKSTUN) {
      if (--s[b + STUN] <= 0) {
        s[b + STUN] = 0;
        s[b + ST] = s[b + CROUCH] ? CROUCHS : IDLE;
        if (st === HITSTUN) s[b + COMBO] = 0;
      }
      return;
    }
    if (st === KD) {
      if (++s[b + STF] >= 36) { s[b + ST] = IDLE; s[b + STF] = 0; s[b + COMBO] = 0; s[b + CROUCH] = 0; }
      return;
    }
  }

  function physics(s, p) {
    const b = fb(p), st = s[b + ST];
    s[b + X] += s[b + VX];
    if (s[b + Y] > 0 || s[b + VY] !== 0) {
      s[b + Y] += s[b + VY];
      s[b + VY] -= GRAV;
      if (s[b + Y] <= 0) {
        s[b + Y] = 0; s[b + VY] = 0;
        if (st === JUMP) { s[b + ST] = IDLE; s[b + VX] = 0; s[b + MOVE] = 0; }
        else if (st === AIRHIT) {
          s[b + VX] = 0;
          if (s[b + KO]) s[b + ST] = KOS; else { s[b + ST] = KD; s[b + STF] = 0; }
        }
      }
    } else if (st === HITSTUN || st === BLOCKSTUN || st === KD || st === KOS) {
      s[b + VX] = (s[b + VX] * 7 / 8) | 0;
    }
    if (s[b + X] < -WALL) s[b + X] = -WALL;
    if (s[b + X] > WALL) s[b + X] = WALL;
  }

  function pushApart(s) {
    const a = fb(0), c = fb(1);
    if (Math.abs(s[a + Y] - s[c + Y]) > 1100) return;
    const dx = s[c + X] - s[a + X];
    const dist = Math.abs(dx);
    if (dist >= PUSH_W) return;
    const dir = dx !== 0 ? (dx > 0 ? 1 : -1) : s[a + FACE];
    const need = PUSH_W - dist;
    const h = (need / 2) | 0;
    s[a + X] -= dir * h; s[c + X] += dir * (need - h);
    // 壁際は押しきれない分をもう一方へ
    for (const b of [a, c]) {
      if (s[b + X] < -WALL) { const o = -WALL - s[b + X]; s[b + X] = -WALL; s[(b === a ? c : a) + X] += o; }
      if (s[b + X] > WALL) { const o = s[b + X] - WALL; s[b + X] = WALL; s[(b === a ? c : a) + X] -= o; }
    }
  }

  function faceEach(s) {
    for (let p = 0; p < 2; p++) {
      const b = fb(p), o = fb(1 - p), st = s[b + ST];
      if ((st === IDLE || st === WALK || st === CROUCHS) && grounded(s, b) && s[b + X] !== s[o + X]) {
        s[b + FACE] = s[b + X] < s[o + X] ? 1 : -1;
      }
    }
  }

  // 攻撃が当たるか（当たり判定の結果だけ。適用は後）
  function checkHit(s, a) {
    const ba = fb(a), bd = fb(1 - a);
    const mvId = s[ba + MOVE];
    if (!mvId || s[ba + HIT]) return 0;
    const stA = s[ba + ST];
    if (!(stA === ATTACK || stA === JUMP)) return 0;
    const mv = MOVES[mvId], f = s[ba + MOVEF];
    if (f < mv.st || f >= mv.st + mv.act) return 0;
    const std = s[bd + ST];
    if (std === KD || std === KOS) return 0;
    const dx = (s[bd + X] - s[ba + X]) * s[ba + FACE];
    if (dx < -150 || dx > mv.rng) return 0;
    const dAir = s[bd + Y] > 200;
    if (mv.lvl === H && s[bd + CROUCH] && !dAir) return 0; // しゃがみで上段をすかす
    if (mv.lvl === LOW && dAir) return 0;
    if (mv.lvl === O && Math.abs(s[ba + Y] - s[bd + Y]) > 1400) return 0;
    return mvId;
  }

  function applyHit(s, a, mvId, cfg) {
    const ba = fb(a), bd = fb(1 - a), d = 1 - a, mv = MOVES[mvId];
    const hold = s[bd + HOLD], fd = s[bd + FACE];
    const backD = fd > 0 ? L : R;
    const std = s[bd + ST];
    const canGuard = grounded(s, bd) && (std === IDLE || std === WALK || std === CROUCHS || std === BLOCKSTUN) && (hold & backD);
    const crouchG = (hold & D) ? 1 : 0;
    const blocked = canGuard && (mv.lvl === H ? true : mv.lvl === LOW ? crouchG === 1 : crouchG === 0);
    const dir = s[bd + X] >= s[ba + X] ? 1 : -1;
    s[ba + HIT] = 1;
    if (blocked) {
      s[bd + ST] = BLOCKSTUN; s[bd + STUN] = mv.bs; s[bd + CROUCH] = crouchG;
      s[bd + VX] = dir * ((mv.push * 3) >> 3);
      s[G_STOP] = Math.max(s[G_STOP], 6);
      ev(s, EV_BLOCK, d, mvId);
      return;
    }
    const combo = s[bd + COMBO];
    let dmg = mv.dmg * cfg.players[a].atk * 100 / cfg.players[d].def / 100;
    dmg = (dmg * Math.max(30, 100 - combo * 12) / 100) | 0;
    let crit = 0;
    if ((rand(s) & 15) === 0) { dmg = (dmg * 3 / 2) | 0; crit = 1; }
    if (dmg < 1) dmg = 1;
    s[bd + HP] -= dmg; s[bd + DMG] = dmg;
    s[bd + COMBO] = combo + 1;
    s[bd + MOVE] = 0;
    s[G_STOP] = Math.max(s[G_STOP], 8);
    ev(s, EV_HIT, d, dmg);
    if (crit) ev(s, EV_CRIT, d, dmg);
    if (s[bd + HP] <= 0) {
      s[bd + HP] = 0; s[bd + KO] = 1;
      s[bd + ST] = AIRHIT; s[bd + VY] = 120; s[bd + VX] = dir * 55; s[bd + Y] = Math.max(1, s[bd + Y]);
      ev(s, EV_KO, d, 0);
      return;
    }
    if (mv.kd || s[bd + Y] > 0) {
      s[bd + ST] = AIRHIT; s[bd + VY] = mv.kd ? 70 : 95; s[bd + VX] = dir * 40; s[bd + Y] = Math.max(1, s[bd + Y]);
      s[bd + CROUCH] = 0;
    } else {
      s[bd + ST] = HITSTUN; s[bd + STUN] = mv.hs;
      s[bd + VX] = dir * ((mv.push * 3) >> 3);
    }
  }

  function endRound(s) {
    const h0 = s[fb(0) + HP], h1 = s[fb(1) + HP];
    let w;
    if (h0 === h1) w = 2; else w = h0 > h1 ? 0 : 1;
    if (w === 0 || w === 2) s[G_W0]++;
    if (w === 1 || w === 2) s[G_W1]++;
    s[G_RWIN] = w;
    s[G_PHASE] = PH_END; s[G_PT] = 0;
  }

  // 1フレーム進める。in0/in1 は入力ビット
  function step(s, in0, in1, cfg) {
    s[G_FRAME]++;
    for (let i = 0; i < EV_N * 3; i++) s[EV_BASE + i] = 0;
    const ins = [in0 & 63, in1 & 63];
    const pressed = [0, 0];
    for (let p = 0; p < 2; p++) {
      const b = fb(p);
      pressed[p] = s[b + BUF] | (ins[p] & ~s[b + PREV]);
      s[b + PREV] = ins[p];
      s[b + HOLD] = ins[p];
    }
    // ヒットストップ中は押したボタンを覚えておくだけ
    if (s[G_STOP] > 0) {
      s[G_STOP]--;
      for (let p = 0; p < 2; p++) s[fb(p) + BUF] = pressed[p] & (P | K);
      return s;
    }
    for (let p = 0; p < 2; p++) s[fb(p) + BUF] = 0;

    const ph = s[G_PHASE];
    s[G_PT]++;
    if (ph === PH_INTRO) {
      if (s[G_PT] === 1) ev(s, EV_ROUND, 0, s[G_ROUND]);
      if (s[G_PT] >= 70) { s[G_PHASE] = PH_FIGHT; s[G_PT] = 0; ev(s, EV_FIGHT, 0, 0); }
    }
    const fight = s[G_PHASE] === PH_FIGHT;
    for (let p = 0; p < 2; p++) {
      if (fight) think(s, p, cfg, ins[p], pressed[p]);
      else {
        // 試合外：倒れる・着地以外は動かない
        const b = fb(p), st = s[b + ST];
        if (st === HITSTUN || st === BLOCKSTUN) think(s, p, cfg, 0, 0);
        else if (st === ATTACK) think(s, p, cfg, 0, 0);
        else if (st === IDLE || st === WALK || st === CROUCHS) { s[b + VX] = 0; s[b + ST] = IDLE; s[b + CROUCH] = 0; }
      }
    }
    for (let p = 0; p < 2; p++) physics(s, p);
    pushApart(s);
    faceEach(s);
    if (fight) {
      const h0 = checkHit(s, 0), h1 = checkHit(s, 1); // 相打ちあり（両方を先に判定）
      if (h0) applyHit(s, 0, h0, cfg);
      if (h1) applyHit(s, 1, h1, cfg);
      if (s[fb(0) + HP] === 0 || s[fb(1) + HP] === 0) endRound(s);
      else if (--s[G_TIMER] <= 0) { s[G_TIMER] = 0; endRound(s); }
    } else if (s[G_PHASE] === PH_END && s[G_PT] >= 150) {
      if (s[G_W0] >= WIN_ROUNDS || s[G_W1] >= WIN_ROUNDS || s[G_ROUND] >= 5) {
        s[G_PHASE] = PH_MATCH; s[G_PT] = 0;
        s[G_RESULT] = s[G_W0] === s[G_W1] ? -1 : (s[G_W0] > s[G_W1] ? 0 : 1);
      } else {
        resetRound(s, cfg);
      }
    }
    return s;
  }

  // FNV-1a（状態全体）
  function hash(s) {
    let h = 0x811c9dc5 | 0;
    for (let i = 0; i < s.length; i++) {
      let v = s[i];
      for (let k = 0; k < 4; k++) {
        h ^= v & 255; h = Math.imul(h, 0x01000193); v >>>= 8;
      }
    }
    return h >>> 0;
  }

  // 表示用に読みやすくした値
  function view(s, p) {
    const b = fb(p);
    return {
      x: s[b + X], y: s[b + Y], face: s[b + FACE], st: s[b + ST], hp: s[b + HP], move: s[b + MOVE],
      moveF: s[b + MOVEF], crouch: s[b + CROUCH], combo: s[b + COMBO], ko: s[b + KO], stun: s[b + STUN]
    };
  }
  function events(s) {
    const out = [];
    for (let i = 0; i < EV_N; i++) {
      const e = EV_BASE + i * 3;
      if (s[e]) out.push({ type: s[e], p: s[e + 1], val: s[e + 2] });
    }
    return out;
  }

  const api = {
    VERSION, SIZE, MOVES, STAT_DEFAULT, STAT_RANGE,
    BTN: { L, R, U, D, P, K },
    ST: { IDLE, WALK, CROUCH: CROUCHS, JUMP, ATTACK, HITSTUN, BLOCKSTUN, AIRHIT, KD, KO: KOS },
    EV: { HIT: EV_HIT, BLOCK: EV_BLOCK, KO: EV_KO, CRIT: EV_CRIT, ROUND: EV_ROUND, SWING: EV_SWING, FIGHT: EV_FIGHT },
    PH: { INTRO: PH_INTRO, FIGHT: PH_FIGHT, END: PH_END, MATCH: PH_MATCH },
    G: { FRAME: G_FRAME, ROUND: G_ROUND, TIMER: G_TIMER, PHASE: G_PHASE, PT: G_PT, W0: G_W0, W1: G_W1, RWIN: G_RWIN, RESULT: G_RESULT },
    WALL, ROUND_FRAMES,
    clampStats, makeConfig, create, step, hash, view, events
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.OF = root.OF || {}; root.OF.core = api; }
})(typeof self !== 'undefined' ? self : this);
