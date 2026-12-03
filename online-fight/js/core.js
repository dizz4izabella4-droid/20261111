/* オンライン対戦（試作）— 対戦ロジック（決定論）
 * 整数だけで計算する。状態は固定長の Int32Array 1本（保存・復元・ハッシュが速い）。
 * ブラウザでは window.OF.core、Node では require() で使う。
 * 単位：長さ mm、時間 フレーム（60Hz）。
 *
 * モード：
 *  versus … 1対1の格闘（2ラウンド先取）
 *  coop   … 2人協力。押し寄せる敵（CPU）を倒し、最後のボスを倒せばクリア
 * 格闘家の枠は8つ。0・1 がプレイヤー、2〜7 が敵（協力のときだけ使う）。
 */
(function (root) {
  'use strict';
  const VERSION = 'of-core-3'; // 3：入力パケットに再開の回（epoch）を入れた（計算そのものは 2 と同じ）

  // 入力ビット（S＝必殺ボタン）
  const L = 1, R = 2, U = 4, D = 8, P = 16, K = 32, S = 64;
  const IN_MASK = 127;

  // 状態の並び（全体）
  const G_FRAME = 0, G_RNG = 1, G_ROUND = 2, G_TIMER = 3, G_PHASE = 4, G_PT = 5,
    G_W0 = 6, G_W1 = 7, G_STOP = 8, G_RWIN = 9, G_RESULT = 10, G_MODE = 11,
    G_WAVE = 12, G_SPAWNLEFT = 13, G_SPAWNT = 14, G_LIVES = 15, G_SCORE = 16, G_KILLS = 17, G_SPAWNI = 18;
  const G_SIZE = 24;
  // 格闘家（NF 個 × F_SIZE）
  const NF = 8, F_BASE = G_SIZE, F_SIZE = 36;
  const X = 0, Y = 1, VX = 2, VY = 3, FACE = 4, ST = 5, STF = 6, HP = 7, MOVE = 8, MOVEF = 9,
    STUN = 10, HIT = 11, COMBO = 12, PREV = 13, HOLD = 14, CROUCH = 15, BUF = 16, KO = 17, DMG = 18,
    ACT = 19, TEAM = 20, KIND = 21, MAXHP = 22, DOWNT = 23, INV = 24,
    PX = 25, PY = 26, PVX = 27, PLIFE = 28, SPCD = 29, AIT = 30;
  // 演出イベント（そのフレームで起きたこと。種類・誰・値）
  const EV_BASE = F_BASE + F_SIZE * NF, EV_N = 8;
  const SIZE = EV_BASE + EV_N * 3;

  // 状態の種類
  const IDLE = 0, WALK = 1, CROUCHS = 2, JUMP = 3, ATTACK = 4, HITSTUN = 5, BLOCKSTUN = 6,
    AIRHIT = 7, KD = 8, KOS = 9;
  // 段（AA＝対空：空中にも届く中段）
  const H = 1, M = 2, LOW = 3, O = 4, AA = 5, THROW = 6;
  // イベント
  const EV_HIT = 1, EV_BLOCK = 2, EV_KO = 3, EV_CRIT = 4, EV_ROUND = 5, EV_SWING = 6, EV_FIGHT = 7,
    EV_THROW = 8, EV_TECH = 9, EV_SHOT = 10, EV_WAVE = 11, EV_REVIVE = 12, EV_CLEAR = 13, EV_SPAWN = 14;
  // 試合の段階
  const PH_INTRO = 0, PH_FIGHT = 1, PH_END = 2, PH_MATCH = 3;
  // 敵の種類（KIND）。0 はプレイヤー
  const KIND_PLAYER = 0, KIND_GRUNT = 1, KIND_HEAVY = 2, KIND_BOSS = 3;

  const WALL = 3500, PUSH_W = 520, GRAV = 11, ROUND_FRAMES = 60 * 60, WIN_ROUNDS = 2;
  const REVIVE_FRAMES = 240, REVIVE_INV = 120, COOP_LIVES = 3, MAX_ON_FIELD = 4;
  const SHOT_SPEED = 72, SHOT_LIFE = 80, SHOT_Y = 950;

  // 技（共通の骨組み。キャラの性能は倍率で変える）
  //  st=発生 act=持続 rec=硬直 dmg=威力 rng=間合い lvl=段 hs=のけぞり bs=ガード硬直 push=押し戻し kd=ダウン
  //  shot=飛び道具を出す inv=発生〜持続まで無敵
  const MOVES = [
    null,
    { id: 1, name: '立ちP', st: 5, act: 3, rec: 9, dmg: 45, rng: 950, lvl: H, hs: 15, bs: 10, push: 110 },
    { id: 2, name: '立ちK', st: 9, act: 4, rec: 15, dmg: 75, rng: 1250, lvl: M, hs: 19, bs: 13, push: 150 },
    { id: 3, name: 'しゃがみP', st: 5, act: 3, rec: 10, dmg: 30, rng: 900, lvl: LOW, hs: 14, bs: 9, push: 100 },
    { id: 4, name: 'しゃがみK', st: 11, act: 4, rec: 22, dmg: 70, rng: 1300, lvl: LOW, hs: 0, bs: 14, push: 150, kd: 1 },
    { id: 5, name: 'ジャンプP', st: 4, act: 6, rec: 6, dmg: 50, rng: 900, lvl: O, hs: 16, bs: 11, push: 90 },
    { id: 6, name: 'ジャンプK', st: 6, act: 8, rec: 8, dmg: 70, rng: 1150, lvl: O, hs: 18, bs: 12, push: 120 },
    { id: 7, name: '飛び道具', st: 13, act: 1, rec: 24, dmg: 60, rng: 0, lvl: M, hs: 18, bs: 12, push: 120, shot: 1 },
    { id: 8, name: '対空', st: 3, act: 9, rec: 26, dmg: 90, rng: 1000, lvl: AA, hs: 0, bs: 16, push: 130, kd: 1, inv: 1 },
    { id: 9, name: '投げ', st: 3, act: 2, rec: 22, dmg: 110, rng: 700, lvl: THROW, hs: 0, bs: 0, push: 0, kd: 1 }
  ];
  const SHOT_CD = 50; // 飛び道具を撃ってから次に撃てるまで（弾が消えていても）

  // 標準の性能と、キャラごとに許す範囲（combat.json の検証にも使う）
  const STAT_DEFAULT = { hp: 1000, walk: 40, back: 32, jumpV: 190, jumpX: 45, atk: 100, def: 100 };
  const STAT_RANGE = {
    hp: [800, 1200], walk: [30, 55], back: [24, 45], jumpV: [170, 210], jumpX: [35, 60], atk: [85, 115], def: [85, 115]
  };
  // 協力モードの敵の性能（固定）
  const ENEMY = [
    null,
    { hp: 240, walk: 30, back: 24, jumpV: 0, jumpX: 0, atk: 60, def: 100, score: 100 },     // 下っ端
    { hp: 420, walk: 24, back: 20, jumpV: 0, jumpX: 0, atk: 85, def: 110, score: 300 },     // 大柄
    { hp: 1300, walk: 34, back: 28, jumpV: 180, jumpX: 40, atk: 95, def: 105, score: 2000 } // ボス
  ];
  // 協力モードの波（出てくる順）
  const WAVES = [
    [KIND_GRUNT, KIND_GRUNT, KIND_GRUNT],
    [KIND_GRUNT, KIND_HEAVY, KIND_GRUNT, KIND_GRUNT],
    [KIND_HEAVY, KIND_GRUNT, KIND_HEAVY, KIND_GRUNT, KIND_GRUNT],
    [KIND_BOSS, KIND_GRUNT, KIND_GRUNT]
  ];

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

  // cfg = { version, mode, players: [stats0, stats1] }
  function makeConfig(stats0, stats1, applyStats, mode) {
    return { version: VERSION, mode: mode === 'coop' ? 'coop' : 'versus', players: [clampStats(stats0, applyStats), clampStats(stats1, applyStats)] };
  }
  function isCoop(cfg) { return !!cfg && cfg.mode === 'coop'; }
  function statsOf(s, i, cfg) { return i < 2 ? cfg.players[i] : ENEMY[s[fb(i) + KIND]]; }

  function create(cfg, seed) {
    const s = new Int32Array(SIZE);
    s[G_RNG] = (seed | 0) || 0x1234567;
    s[G_ROUND] = 0;
    s[G_W0] = 0; s[G_W1] = 0;
    s[G_RESULT] = -2;
    s[G_MODE] = isCoop(cfg) ? 1 : 0;
    if (isCoop(cfg)) { s[G_LIVES] = COOP_LIVES; s[G_WAVE] = 0; }
    resetRound(s, cfg);
    return s;
  }

  function fb(i) { return F_BASE + i * F_SIZE; }

  function clearFighter(s, i) { const b = fb(i); for (let k = 0; k < F_SIZE; k++) s[b + k] = 0; }

  function resetRound(s, cfg) {
    s[G_ROUND]++;
    s[G_TIMER] = isCoop(cfg) ? 0 : ROUND_FRAMES;
    s[G_PHASE] = PH_INTRO; s[G_PT] = 0; s[G_STOP] = 0; s[G_RWIN] = -1;
    for (let i = 0; i < NF; i++) clearFighter(s, i);
    for (let p = 0; p < 2; p++) {
      const b = fb(p);
      s[b + ACT] = 1;
      s[b + TEAM] = isCoop(cfg) ? 0 : p;
      s[b + KIND] = KIND_PLAYER;
      s[b + X] = isCoop(cfg) ? (p === 0 ? -900 : -300) : (p === 0 ? -1200 : 1200);
      s[b + FACE] = (p === 0 || isCoop(cfg)) ? 1 : -1;
      s[b + HP] = s[b + MAXHP] = cfg.players[p].hp;
      s[b + ST] = IDLE;
    }
    if (isCoop(cfg)) startWave(s, 0);
  }

  function startWave(s, w) {
    s[G_WAVE] = w;
    s[G_SPAWNI] = 0;
    s[G_SPAWNLEFT] = WAVES[w].length;
    s[G_SPAWNT] = 40;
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
  function alive(s, i) { const b = fb(i); return s[b + ACT] === 1 && s[b + KO] === 0; }
  function hostile(s, a, d) { return s[fb(a) + TEAM] !== s[fb(d) + TEAM]; }

  // いちばん近い、生きている敵対者（いなければ -1）
  function nearestHostile(s, i) {
    const b = fb(i);
    let best = -1, bd = 1e9;
    for (let j = 0; j < NF; j++) {
      if (j === i || !alive(s, j) || !hostile(s, i, j)) continue;
      const d = Math.abs(s[fb(j) + X] - s[b + X]) + (j * 3); // 同距離なら番号の小さい方
      if (d < bd) { bd = d; best = j; }
    }
    return best;
  }

  function startMove(s, b, mv) {
    s[b + ST] = ATTACK; s[b + MOVE] = mv; s[b + MOVEF] = 0; s[b + HIT] = 0;
    s[b + VX] = 0;
  }

  // 地上で出せる技を選ぶ（なければ 0）
  function groundMove(s, b, inp, pressed) {
    if ((pressed & (P | K)) && (inp & P) && (inp & K)) return 9;          // P+K 同時＝投げ
    if (pressed & S) {
      if (inp & D) return 8;                                              // 下＋必＝対空
      if (s[b + SPCD] === 0 && s[b + PLIFE] === 0) return 7;               // 必＝飛び道具
      return 0;
    }
    if (pressed & (P | K)) {
      const crouch = (inp & D) ? 1 : 0;
      return crouch ? ((pressed & P) ? 3 : 4) : ((pressed & P) ? 1 : 2);
    }
    return 0;
  }

  function think(s, i, st0, inp, pressed) {
    const b = fb(i), st = s[b + ST], face = s[b + FACE], ps = st0;
    const back = face > 0 ? L : R, fwd = face > 0 ? R : L;
    if (st === IDLE || st === WALK || st === CROUCHS) {
      if ((inp & U) && ps.jumpV > 0) {
        s[b + ST] = JUMP; s[b + VY] = ps.jumpV; s[b + MOVE] = 0; s[b + CROUCH] = 0;
        s[b + VX] = (inp & fwd) ? ps.jumpX * face : (inp & back) ? -ps.jumpX * face : 0;
        s[b + Y] = 1; // 次の物理計算で空中扱いにする
        return;
      }
      const mv = groundMove(s, b, inp, pressed);
      if (mv) {
        s[b + CROUCH] = (mv === 3 || mv === 4) ? 1 : 0;
        startMove(s, b, mv);
        ev(s, EV_SWING, i, mv);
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
        ev(s, EV_SWING, i, s[b + MOVE]);
      } else if (s[b + MOVE] !== 0) {
        s[b + MOVEF]++;
        const mv = MOVES[s[b + MOVE]];
        if (s[b + MOVEF] >= mv.st + mv.act + mv.rec) s[b + MOVE] = 0;
      }
      return;
    }
    if (st === ATTACK) {
      s[b + MOVEF]++;
      const id = s[b + MOVE], mv = MOVES[id], f = s[b + MOVEF];
      // 飛び道具は発生の瞬間に弾を出す
      if (mv.shot && f === mv.st) {
        s[b + PX] = s[b + X] + face * 420; s[b + PY] = SHOT_Y; s[b + PVX] = face * SHOT_SPEED;
        s[b + PLIFE] = SHOT_LIFE; s[b + SPCD] = SHOT_CD;
        ev(s, EV_SHOT, i, 0);
      }
      // つなぎ：通常技が当たる・ガードされたら、P→K、または必殺技でキャンセル
      if (s[b + HIT] && id <= 4 && f >= mv.st + 1) {
        if ((pressed & S)) {
          const sp = (inp & D) ? 8 : (s[b + SPCD] === 0 && s[b + PLIFE] === 0 ? 7 : 0);
          if (sp) { s[b + CROUCH] = 0; startMove(s, b, sp); ev(s, EV_SWING, i, sp); return; }
        }
        if ((id === 1 || id === 3) && (pressed & K)) {
          const crouch = (inp & D) ? 1 : 0;
          s[b + CROUCH] = crouch;
          startMove(s, b, crouch ? 4 : 2);
          ev(s, EV_SWING, i, s[b + MOVE]);
          return;
        }
      }
      if (f >= mv.st + mv.act + mv.rec) {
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
      if (++s[b + STF] >= 36) { s[b + ST] = IDLE; s[b + STF] = 0; s[b + COMBO] = 0; s[b + CROUCH] = 0; s[b + INV] = Math.max(s[b + INV], 12); }
      return;
    }
  }

  function physics(s, i) {
    const b = fb(i), st = s[b + ST];
    s[b + X] += s[b + VX];
    if (s[b + Y] > 0 || s[b + VY] !== 0) {
      s[b + Y] += s[b + VY];
      s[b + VY] -= GRAV;
      if (s[b + Y] <= 0) {
        s[b + Y] = 0; s[b + VY] = 0;
        if (st === JUMP) { s[b + ST] = IDLE; s[b + VX] = 0; s[b + MOVE] = 0; }
        else if (st === AIRHIT) {
          s[b + VX] = 0;
          if (s[b + KO]) { s[b + ST] = KOS; s[b + STF] = 0; } else { s[b + ST] = KD; s[b + STF] = 0; }
        }
      }
    } else if (st === HITSTUN || st === BLOCKSTUN || st === KD || st === KOS) {
      s[b + VX] = (s[b + VX] * 7 / 8) | 0;
    }
    if (s[b + X] < -WALL) s[b + X] = -WALL;
    if (s[b + X] > WALL) s[b + X] = WALL;
  }

  function pushPair(s, a, c, width) {
    if (Math.abs(s[a + Y] - s[c + Y]) > 1100) return;
    const dx = s[c + X] - s[a + X];
    const dist = Math.abs(dx);
    if (dist >= width) return;
    const dir = dx !== 0 ? (dx > 0 ? 1 : -1) : s[a + FACE];
    const need = width - dist;
    const h = (need / 2) | 0;
    s[a + X] -= dir * h; s[c + X] += dir * (need - h);
    // 壁際は押しきれない分をもう一方へ
    for (const b of [a, c]) {
      if (s[b + X] < -WALL) { const o = -WALL - s[b + X]; s[b + X] = -WALL; s[(b === a ? c : a) + X] += o; }
      if (s[b + X] > WALL) { const o = s[b + X] - WALL; s[b + X] = WALL; s[(b === a ? c : a) + X] -= o; }
    }
  }
  function pushApart(s) {
    // 敵対する者どうしは押し合う。敵どうしは少しだけ。味方のプレイヤーどうしはすり抜ける
    for (let i = 0; i < NF; i++) {
      if (!s[fb(i) + ACT]) continue;
      for (let j = i + 1; j < NF; j++) {
        if (!s[fb(j) + ACT]) continue;
        if (hostile(s, i, j)) {
          if (s[fb(i) + ST] === KOS || s[fb(j) + ST] === KOS) continue;
          pushPair(s, fb(i), fb(j), PUSH_W);
        } else if (i >= 2) {
          if (s[fb(i) + KO] || s[fb(j) + KO]) continue;
          pushPair(s, fb(i), fb(j), 380);
        }
      }
    }
  }

  function faceEach(s) {
    for (let i = 0; i < NF; i++) {
      const b = fb(i), st = s[b + ST];
      if (!s[b + ACT] || s[b + KO]) continue;
      if (!((st === IDLE || st === WALK || st === CROUCHS) && grounded(s, b))) continue;
      const o = nearestHostile(s, i);
      if (o < 0) continue;
      const ox = s[fb(o) + X];
      if (s[b + X] !== ox) s[b + FACE] = s[b + X] < ox ? 1 : -1;
    }
  }

  // 攻撃 a が守り d に当たるか（当たり判定の結果だけ。適用は後）
  function checkHit(s, a, d) {
    const ba = fb(a), bd = fb(d);
    const mvId = s[ba + MOVE];
    if (!mvId || s[ba + HIT]) return 0;
    const stA = s[ba + ST];
    if (!(stA === ATTACK || stA === JUMP)) return 0;
    const mv = MOVES[mvId], f = s[ba + MOVEF];
    if (mv.shot) return 0;
    if (f < mv.st || f >= mv.st + mv.act) return 0;
    const std = s[bd + ST];
    if (std === KD || std === KOS || s[bd + INV] > 0 || !s[bd + ACT]) return 0;
    const dx = (s[bd + X] - s[ba + X]) * s[ba + FACE];
    if (dx < -150 || dx > mv.rng) return 0;
    const dAir = s[bd + Y] > 200;
    if (mv.lvl === THROW) {
      if (dAir || !grounded(s, ba)) return 0;
      if (std === HITSTUN || std === BLOCKSTUN || std === AIRHIT || std === JUMP) return 0;
      return mvId;
    }
    if (mv.lvl === H && s[bd + CROUCH] && !dAir) return 0; // しゃがみで上段をすかす
    if (mv.lvl === LOW && dAir) return 0;
    if (mv.lvl === O && Math.abs(s[ba + Y] - s[bd + Y]) > 1400) return 0;
    if (mv.lvl === AA && s[bd + Y] > 2400) return 0;
    return mvId;
  }

  // 守り d がガードできるか（段に合った向き・しゃがみ）
  function guarded(s, bd, lvl) {
    const hold = s[bd + HOLD], fd = s[bd + FACE];
    const backD = fd > 0 ? L : R;
    const std = s[bd + ST];
    const canGuard = grounded(s, bd) && (std === IDLE || std === WALK || std === CROUCHS || std === BLOCKSTUN) && (hold & backD);
    if (!canGuard) return -1;
    const crouchG = (hold & D) ? 1 : 0;
    const ok = lvl === H ? true : lvl === LOW ? crouchG === 1 : (lvl === M || lvl === O || lvl === AA) ? crouchG === 0 || lvl === AA : false;
    return ok ? crouchG : -1;
  }

  function damageOf(s, a, d, mv, cfg, combo) {
    let dmg = mv.dmg * statsOf(s, a, cfg).atk * 100 / statsOf(s, d, cfg).def / 100;
    dmg = (dmg * Math.max(30, 100 - combo * 12) / 100) | 0;
    return dmg;
  }

  function knockOut(s, bd, d, dir) {
    s[bd + HP] = 0; s[bd + KO] = 1;
    s[bd + ST] = AIRHIT; s[bd + VY] = 120; s[bd + VX] = dir * 55; s[bd + Y] = Math.max(1, s[bd + Y]);
    s[bd + MOVE] = 0; s[bd + DOWNT] = 0;
    ev(s, EV_KO, d, 0);
  }

  // 当たった後の処理（攻撃者 a・守り d・技 mv・向き dir）
  function applyHitTo(s, a, d, mvId, cfg, dir, fromShot) {
    const bd = fb(d), mv = MOVES[mvId];
    const coop = s[G_MODE] === 1;
    if (mv.lvl === THROW) {
      // 投げ抜け：相手も投げの出かかりなら、両方はじかれる
      if (s[bd + ST] === ATTACK && s[bd + MOVE] === 9 && s[bd + MOVEF] <= MOVES[9].st + MOVES[9].act) {
        const ba = fb(a);
        for (const [b, sg] of [[ba, -dir], [bd, dir]]) { s[b + ST] = BLOCKSTUN; s[b + STUN] = 14; s[b + MOVE] = 0; s[b + VX] = sg * 70; s[b + CROUCH] = 0; }
        s[bd + HIT] = 1;
        ev(s, EV_TECH, d, 0);
        return;
      }
      let dmg = damageOf(s, a, d, mv, cfg, 0);
      if (dmg < 1) dmg = 1;
      s[bd + HP] -= dmg; s[bd + DMG] = dmg; s[bd + MOVE] = 0; s[bd + CROUCH] = 0;
      s[G_STOP] = Math.max(s[G_STOP], 10);
      ev(s, EV_THROW, d, dmg);
      if (s[bd + HP] <= 0) { knockOut(s, bd, d, dir); return; }
      s[bd + ST] = AIRHIT; s[bd + VY] = 80; s[bd + VX] = dir * 55; s[bd + Y] = 1;
      return;
    }
    const g = guarded(s, bd, mv.lvl);
    if (g >= 0) {
      s[bd + ST] = BLOCKSTUN; s[bd + STUN] = mv.bs; s[bd + CROUCH] = g;
      s[bd + VX] = dir * ((mv.push * 3) >> 3);
      // 必殺技はガードの上から少し削る
      if (mv.shot || mv.lvl === AA) { const chip = Math.max(1, (damageOf(s, a, d, mv, cfg, 0) / 8) | 0); if (s[bd + HP] > chip) s[bd + HP] -= chip; }
      s[G_STOP] = Math.max(s[G_STOP], coop ? 4 : 6);
      ev(s, EV_BLOCK, d, mvId);
      return;
    }
    const combo = s[bd + COMBO];
    let dmg = damageOf(s, a, d, mv, cfg, combo);
    let crit = 0;
    if ((rand(s) & 15) === 0) { dmg = (dmg * 3 / 2) | 0; crit = 1; }
    if (dmg < 1) dmg = 1;
    s[bd + HP] -= dmg; s[bd + DMG] = dmg;
    s[bd + COMBO] = combo + 1;
    s[bd + MOVE] = 0;
    s[G_STOP] = Math.max(s[G_STOP], coop ? 5 : 8);
    ev(s, EV_HIT, d, dmg);
    if (crit) ev(s, EV_CRIT, d, dmg);
    if (s[bd + HP] <= 0) { knockOut(s, bd, d, dir); return; }
    if (mv.kd || s[bd + Y] > 0) {
      s[bd + ST] = AIRHIT; s[bd + VY] = mv.lvl === AA ? 130 : mv.kd ? 70 : 95; s[bd + VX] = dir * 40; s[bd + Y] = Math.max(1, s[bd + Y]);
      s[bd + CROUCH] = 0;
    } else {
      s[bd + ST] = HITSTUN; s[bd + STUN] = mv.hs;
      s[bd + VX] = dir * ((mv.push * 3) >> 3);
    }
  }

  // 近接攻撃：当たる相手をすべて先に集めてから、まとめて適用（相打ちあり）
  function resolveMelee(s, cfg) {
    const hits = [];
    for (let a = 0; a < NF; a++) {
      if (!alive(s, a)) continue;
      const mvId = s[fb(a) + MOVE];
      if (!mvId || s[fb(a) + HIT]) continue;
      let any = false;
      for (let d = 0; d < NF; d++) {
        if (d === a || !hostile(s, a, d)) continue;
        const h = checkHit(s, a, d);
        if (h) {
          hits.push(a, d, h); any = true;
          if (MOVES[h].lvl === THROW) break; // 投げは1人だけ
        }
      }
      if (any) s[fb(a) + HIT] = 1;
    }
    for (let k = 0; k < hits.length; k += 3) {
      const a = hits[k], d = hits[k + 1], h = hits[k + 2];
      const dir = s[fb(d) + X] >= s[fb(a) + X] ? 1 : -1;
      if (s[fb(d) + KO]) continue;
      if (MOVES[h].lvl === THROW && (s[fb(a) + MOVE] !== h || s[fb(a) + ST] !== ATTACK)) continue; // 投げた側が先に崩された
      applyHitTo(s, a, d, h, cfg, dir, false);
    }
  }

  // 飛び道具：進める → 弾どうしの相殺 → 当たり
  function resolveShots(s, cfg) {
    for (let i = 0; i < NF; i++) {
      const b = fb(i);
      if (s[b + SPCD] > 0) s[b + SPCD]--;
      if (s[b + PLIFE] <= 0) continue;
      s[b + PX] += s[b + PVX];
      if (--s[b + PLIFE] <= 0 || s[b + PX] < -WALL - 400 || s[b + PX] > WALL + 400) s[b + PLIFE] = 0;
    }
    for (let i = 0; i < NF; i++) {
      const bi = fb(i);
      if (s[bi + PLIFE] <= 0) continue;
      for (let j = i + 1; j < NF; j++) {
        const bj = fb(j);
        if (s[bj + PLIFE] <= 0 || !hostile(s, i, j)) continue;
        if (Math.abs(s[bi + PX] - s[bj + PX]) < 260) { s[bi + PLIFE] = 0; s[bj + PLIFE] = 0; ev(s, EV_BLOCK, i, 7); break; }
      }
    }
    for (let i = 0; i < NF; i++) {
      const bi = fb(i);
      if (s[bi + PLIFE] <= 0) continue;
      const dir = s[bi + PVX] > 0 ? 1 : -1;
      for (let d = 0; d < NF; d++) {
        if (d === i || !hostile(s, i, d)) continue;
        const bd = fb(d), std = s[bd + ST];
        if (!s[bd + ACT] || s[bd + KO] || std === KD || std === KOS || s[bd + INV] > 0) continue;
        if (Math.abs(s[bd + X] - s[bi + PX]) > 300) continue;
        if (s[bd + Y] > 1300) continue; // 高く跳んでいればかわせる
        s[bi + PLIFE] = 0;
        const fd = s[bd + FACE];
        // 弾は飛んでくる向きでガードを決める（向き合っていればふつうのガード）
        if (fd === -dir) applyHitTo(s, i, d, 7, cfg, dir, true);
        else { s[bd + HOLD] &= ~(L | R); applyHitTo(s, i, d, 7, cfg, dir, true); }
        break;
      }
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

  // ================= CPU（敵・練習相手・協力の相棒が共通で使う） =================
  // 状態とフレームだけで決まる（乱数の状態は使わない＝何度計算し直しても同じ）
  function hash32(a, b) {
    let h = Math.imul(a ^ Math.imul(b, 0x9E3779B1), 2654435761) >>> 0;
    h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B) >>> 0; h ^= h >>> 13;
    return h >>> 0;
  }
  function aiInput(s, me, frameArg) {
    const f = frameArg == null ? s[G_FRAME] : frameArg;
    const b = fb(me);
    if (!s[b + ACT] || s[b + KO]) return 0;
    const kind = s[b + KIND];
    const salt = s[G_RNG] & 0xffff; // 試合ごとに変わる（状態の中の値なので計算し直しても同じ）
    const r = hash32((f >> 3) ^ salt, me * 7919 + 13) % 100;
    const r2 = hash32((f >> 4) ^ salt, me * 104729 + 7) % 100;
    const o = nearestHostile(s, me);
    const ax = s[b + X], face = s[b + FACE];
    const fwd = face > 0 ? R : L, back = face > 0 ? L : R;
    if (o < 0) {
      // 敵がいない：相棒（プレイヤー）は味方のそばへ
      if (me < 2 && s[G_MODE] === 1) {
        const mate = fb(1 - me), dx = s[mate + X] - ax;
        if (Math.abs(dx) > 900) return dx > 0 ? R : L;
      }
      return 0;
    }
    const bo = fb(o), ox = s[bo + X], dist = Math.abs(ox - ax);
    const toward = ox > ax ? R : L, away = ox > ax ? L : R;
    const oMove = s[bo + MOVE], oAir = s[bo + Y] > 300;
    const enemy = kind !== KIND_PLAYER;
    // 敵の下っ端は「攻めてよい」順番が来るまで間合いの外で待つ（一度に殴りかかるのは全体で2人まで）
    if (enemy && kind !== KIND_BOSS) {
      let closer = 0;
      for (let j = 2; j < NF; j++) {
        if (j === me || !alive(s, j) || s[fb(j) + KIND] === KIND_BOSS) continue;
        const oj = nearestHostile(s, j);
        if (oj < 0) continue;
        const dj = Math.abs(s[fb(j) + X] - s[fb(oj) + X]);
        if (dj < dist || (dj === dist && j < me)) closer++;
      }
      if (closer >= 2) {
        if (dist < 1700) return away;
        if (dist > 2300) return toward;
        return r < 20 ? toward : 0;
      }
    }
    const guardP = enemy ? (kind === KIND_BOSS ? 50 : 30) : 55;
    if (oMove && dist < 1500 && r < guardP) return back | ((oMove === 3 || oMove === 4) ? D : 0);
    // 弾が飛んでくる：跳ぶかガード
    const shot = s[bo + PLIFE] > 0 && Math.abs(s[bo + PX] - ax) < 1400 && (s[bo + PVX] > 0) === (s[bo + PX] < ax);
    if (shot) return (r < 35 && s[b + ST] !== JUMP && (kind === KIND_PLAYER || kind === KIND_BOSS)) ? (U | fwd) : back;
    const canSp = kind === KIND_PLAYER || kind === KIND_BOSS;
    if (canSp && oAir && dist < 1000 && r < 45) return D | ((f & 2) ? S : 0);          // 対空
    if (dist > 1150) {
      if (canSp && dist > 2000 && r2 < 18 && s[b + PLIFE] === 0) return (f & 4) ? S : 0; // 遠くから飛び道具
      if (kind !== KIND_GRUNT && kind !== KIND_HEAVY && r < 6) return U | toward;
      return toward;
    }
    if (dist < 650 && r2 < 12 && kind !== KIND_GRUNT) return (f & 2) ? (P | K) : 0;    // 投げ
    if (enemy && kind !== KIND_BOSS) {
      // 雑魚は手数を少なめに（間をあけて殴る）
      if (r < 12) return (f & 4) ? P : 0;
      if (r < 22) return (f & 4) ? K : 0;
      if (r < 27) return D | ((f & 4) ? K : 0);
      return r < 45 ? toward : 0;
    }
    if (r < 22) return (f & 4) ? P : 0;
    if (r < 40) return (f & 4) ? K : 0;
    if (r < 52) return D | ((f & 4) ? K : 0);
    if (r < 58 && kind !== KIND_GRUNT && kind !== KIND_HEAVY) return U | toward;
    return r < 80 ? (enemy ? 0 : back) : 0;
  }

  // ================= 協力モードの進行 =================
  function spawnEnemy(s, kind, fromRight) {
    for (let i = 2; i < NF; i++) {
      const b = fb(i);
      if (s[b + ACT]) continue;
      clearFighter(s, i);
      const st = ENEMY[kind];
      s[b + ACT] = 1; s[b + TEAM] = 1; s[b + KIND] = kind;
      s[b + HP] = s[b + MAXHP] = st.hp;
      s[b + X] = fromRight ? WALL - 100 : -WALL + 100;
      s[b + FACE] = fromRight ? -1 : 1;
      s[b + ST] = IDLE; s[b + INV] = 30;
      ev(s, EV_SPAWN, i, kind);
      return true;
    }
    return false;
  }

  function coopStep(s, cfg) {
    // 倒れた敵は少し残してから消す（点数を足す）
    let onField = 0;
    for (let i = 2; i < NF; i++) {
      const b = fb(i);
      if (!s[b + ACT]) continue;
      if (s[b + KO] && s[b + ST] === KOS) {
        if (++s[b + DOWNT] >= 60) { s[G_SCORE] += ENEMY[s[b + KIND]].score; s[G_KILLS]++; s[b + ACT] = 0; s[b + PLIFE] = 0; continue; }
      }
      onField++;
    }
    // 次の敵を出す
    if (s[G_SPAWNLEFT] > 0) {
      if (--s[G_SPAWNT] <= 0) {
        if (onField < MAX_ON_FIELD) {
          const k = WAVES[s[G_WAVE]][s[G_SPAWNI]];
          if (spawnEnemy(s, k, ((s[G_SPAWNI] + s[G_WAVE]) & 1) === 0)) { s[G_SPAWNI]++; s[G_SPAWNLEFT]--; onField++; }
        }
        s[G_SPAWNT] = 55;
      }
    } else if (onField === 0) {
      // 波を倒しきった
      if (s[G_WAVE] + 1 >= WAVES.length) {
        s[G_PHASE] = PH_END; s[G_PT] = 0; s[G_RWIN] = 0; s[G_RESULT] = 0;
        s[G_SCORE] += Math.max(0, 3000 - (s[G_TIMER] / 60 | 0) * 10) + s[G_LIVES] * 500;
        ev(s, EV_CLEAR, 0, 0);
        return;
      }
      startWave(s, s[G_WAVE] + 1);
      s[G_SPAWNT] = 90;
      ev(s, EV_WAVE, 0, s[G_WAVE] + 1);
    }
    // プレイヤーの復活と全滅
    let down = 0;
    for (let p = 0; p < 2; p++) {
      const b = fb(p);
      if (!s[b + KO]) continue;
      if (s[b + ST] !== KOS) { down++; continue; }
      if (s[G_LIVES] > 0) {
        if (++s[b + DOWNT] >= REVIVE_FRAMES) {
          s[G_LIVES]--;
          s[b + KO] = 0; s[b + ST] = IDLE; s[b + DOWNT] = 0; s[b + VX] = 0; s[b + COMBO] = 0;
          s[b + HP] = (s[b + MAXHP] / 2) | 0; s[b + INV] = REVIVE_INV;
          const mate = fb(1 - p);
          if (!s[mate + KO]) s[b + X] = Math.max(-WALL, Math.min(WALL, s[mate + X] - s[mate + FACE] * 500));
          ev(s, EV_REVIVE, p, s[G_LIVES]);
          continue;
        }
      }
      down++;
    }
    if (down === 2 && s[G_LIVES] === 0) {
      s[G_PHASE] = PH_END; s[G_PT] = 0; s[G_RWIN] = 1; s[G_RESULT] = 1;
    }
  }

  // 1フレーム進める。in0/in1 はプレイヤーの入力ビット
  function step(s, in0, in1, cfg) {
    s[G_FRAME]++;
    for (let i = 0; i < EV_N * 3; i++) s[EV_BASE + i] = 0;
    const coop = s[G_MODE] === 1;
    const ins = [in0 & IN_MASK, in1 & IN_MASK, 0, 0, 0, 0, 0, 0];
    if (coop) for (let i = 2; i < NF; i++) ins[i] = s[fb(i) + ACT] ? aiInput(s, i, s[G_FRAME]) : 0;
    const pressed = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < NF; i++) {
      const b = fb(i);
      if (!s[b + ACT]) continue;
      pressed[i] = s[b + BUF] | (ins[i] & ~s[b + PREV]);
      s[b + PREV] = ins[i];
      s[b + HOLD] = ins[i];
    }
    // ヒットストップ中は押したボタンを覚えておくだけ
    if (s[G_STOP] > 0) {
      s[G_STOP]--;
      for (let i = 0; i < NF; i++) if (s[fb(i) + ACT]) s[fb(i) + BUF] = pressed[i] & (P | K | S);
      return s;
    }
    for (let i = 0; i < NF; i++) s[fb(i) + BUF] = 0;

    const ph = s[G_PHASE];
    s[G_PT]++;
    if (ph === PH_INTRO) {
      if (s[G_PT] === 1) ev(s, EV_ROUND, 0, s[G_ROUND]);
      if (s[G_PT] >= 70) { s[G_PHASE] = PH_FIGHT; s[G_PT] = 0; ev(s, EV_FIGHT, 0, 0); }
    }
    const fight = s[G_PHASE] === PH_FIGHT;
    for (let i = 0; i < NF; i++) {
      const b = fb(i);
      if (!s[b + ACT]) continue;
      if (s[b + INV] > 0) s[b + INV]--;
      if (s[b + KO]) continue;
      const st0 = statsOf(s, i, cfg);
      if (fight) think(s, i, st0, ins[i], pressed[i]);
      else {
        // 試合外：倒れる・着地以外は動かない
        const st = s[b + ST];
        if (st === HITSTUN || st === BLOCKSTUN || st === ATTACK || st === KD) think(s, i, st0, 0, 0);
        else if (st === IDLE || st === WALK || st === CROUCHS) { s[b + VX] = 0; s[b + ST] = IDLE; s[b + CROUCH] = 0; }
      }
    }
    // 対空技の出かかりは無敵
    for (let i = 0; i < NF; i++) {
      const b = fb(i);
      if (s[b + ACT] && s[b + ST] === ATTACK && MOVES[s[b + MOVE]] && MOVES[s[b + MOVE]].inv) {
        const mv = MOVES[s[b + MOVE]];
        if (s[b + MOVEF] < mv.st + mv.act) s[b + INV] = Math.max(s[b + INV], 1);
      }
    }
    for (let i = 0; i < NF; i++) if (s[fb(i) + ACT]) physics(s, i);
    pushApart(s);
    faceEach(s);
    if (fight) {
      resolveMelee(s, cfg);
      resolveShots(s, cfg);
      if (coop) {
        s[G_TIMER]++;
        coopStep(s, cfg);
      } else {
        if (s[fb(0) + HP] === 0 || s[fb(1) + HP] === 0) endRound(s);
        else if (--s[G_TIMER] <= 0) { s[G_TIMER] = 0; endRound(s); }
      }
    } else {
      // 試合外でも弾は消えていく
      for (let i = 0; i < NF; i++) s[fb(i) + PLIFE] = 0;
      if (s[G_PHASE] === PH_END && s[G_PT] >= 150) {
        if (coop) {
          s[G_PHASE] = PH_MATCH; s[G_PT] = 0;
        } else if (s[G_W0] >= WIN_ROUNDS || s[G_W1] >= WIN_ROUNDS || s[G_ROUND] >= 5) {
          s[G_PHASE] = PH_MATCH; s[G_PT] = 0;
          s[G_RESULT] = s[G_W0] === s[G_W1] ? -1 : (s[G_W0] > s[G_W1] ? 0 : 1);
        } else {
          resetRound(s, cfg);
        }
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
  function view(s, i) {
    const b = fb(i);
    return {
      x: s[b + X], y: s[b + Y], face: s[b + FACE], st: s[b + ST], hp: s[b + HP], move: s[b + MOVE],
      moveF: s[b + MOVEF], crouch: s[b + CROUCH], combo: s[b + COMBO], ko: s[b + KO], stun: s[b + STUN],
      active: s[b + ACT] === 1, team: s[b + TEAM], kind: s[b + KIND], maxHp: s[b + MAXHP], inv: s[b + INV],
      downT: s[b + DOWNT], shot: s[b + PLIFE] > 0 ? { x: s[b + PX], y: s[b + PY], vx: s[b + PVX], life: s[b + PLIFE] } : null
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
  // 試合の要約（結果照合用。モードによらず同じ形）
  function summary(s) {
    return [s[G_MODE], s[G_RESULT], s[G_W0], s[G_W1], s[fb(0) + HP], s[fb(1) + HP], s[G_SCORE], s[G_KILLS], s[G_LIVES], s[G_FRAME] - s[G_PT]].join(',');
  }

  const api = {
    VERSION, SIZE, NF, MOVES, STAT_DEFAULT, STAT_RANGE, ENEMY, WAVES, COOP_LIVES, REVIVE_FRAMES,
    BTN: { L, R, U, D, P, K, S },
    ST: { IDLE, WALK, CROUCH: CROUCHS, JUMP, ATTACK, HITSTUN, BLOCKSTUN, AIRHIT, KD, KO: KOS },
    EV: { HIT: EV_HIT, BLOCK: EV_BLOCK, KO: EV_KO, CRIT: EV_CRIT, ROUND: EV_ROUND, SWING: EV_SWING, FIGHT: EV_FIGHT,
      THROW: EV_THROW, TECH: EV_TECH, SHOT: EV_SHOT, WAVE: EV_WAVE, REVIVE: EV_REVIVE, CLEAR: EV_CLEAR, SPAWN: EV_SPAWN },
    PH: { INTRO: PH_INTRO, FIGHT: PH_FIGHT, END: PH_END, MATCH: PH_MATCH },
    KIND: { PLAYER: KIND_PLAYER, GRUNT: KIND_GRUNT, HEAVY: KIND_HEAVY, BOSS: KIND_BOSS },
    G: { FRAME: G_FRAME, ROUND: G_ROUND, TIMER: G_TIMER, PHASE: G_PHASE, PT: G_PT, W0: G_W0, W1: G_W1, RWIN: G_RWIN, RESULT: G_RESULT,
      MODE: G_MODE, WAVE: G_WAVE, LIVES: G_LIVES, SCORE: G_SCORE, KILLS: G_KILLS, SPAWNLEFT: G_SPAWNLEFT },
    WALL, ROUND_FRAMES,
    clampStats, makeConfig, create, step, hash, view, events, aiInput, summary
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.OF = root.OF || {}; root.OF.core = api; }
})(typeof self !== 'undefined' ? self : this);
