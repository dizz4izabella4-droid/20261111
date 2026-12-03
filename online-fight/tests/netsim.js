// 2台の端末を仮想時計で動かし、遅延・揺らぎ・欠落・切断のある回線でロールバックが正しいか確かめる。
// 使い方：node online-fight/tests/netsim.js
'use strict';
const path = require('path');
const core = require(path.join(__dirname, '../js/core.js'));
const { Session, chooseDelay } = require(path.join(__dirname, '../js/rollback.js'));

function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// プレイヤー p のフレーム f の入力（数フレームごとに変わる、決まった乱数）
function gen(p, f) {
  const block = Math.floor(f / (5 + p * 2));
  let h = Math.imul(block ^ (p * 0x9E3779B1), 0x85EBCA6B) ^ 0x1234;
  h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
  let v = 0;
  const r = h >>> 0;
  if ((r & 3) === 1) v |= 1; else if ((r & 3) === 2) v |= 2;
  if (((r >>> 2) & 15) === 0) v |= 4;
  if (((r >>> 6) & 7) === 0) v |= 8;
  if (((r >>> 9) & 7) === 0) v |= 16;
  if (((r >>> 12) & 7) === 0) v |= 32;
  if (((r >>> 15) & 15) === 0) v |= 64; // 必殺ボタン
  return v;
}

function run(o) {
  const rnd = mulberry(o.seed || 1);
  const cfg = core.makeConfig({ hp: 1100, atk: 110 }, { walk: 50, def: 90 }, !!o.stats, o.mode);
  const seed = 987654;
  const queue = []; // {t, to, buf}
  const sessions = [];
  const delay = o.delay != null ? o.delay : chooseDelay(o.rtt, o.jitter);
  for (let p = 0; p < 2; p++) {
    const s = new Session({
      core, cfg, seed, local: p, delay, maxPred: o.maxPred || 8, hist: 120,
      send: (buf) => {
        const t = now;
        if (o.cut && t >= o.cut[0] && t < o.cut[1]) return;
        if (rnd() < (o.loss || 0)) return;
        const lat = o.rtt / 2 + (rnd() * 2 - 1) * (o.jitter || 0);
        queue.push({ t: t + Math.max(0, lat), to: 1 - p, buf: buf.slice(0) });
      }
    });
    sessions.push(s);
  }
  const step = 1000 / 60;
  const next = [0, o.offset || 0];
  let now = 0;
  const N = o.frames || 3000;
  const results = { stall: [0, 0], sync: [0, 0] };
  while ((sessions[0].frame < N || sessions[1].frame < N) && now < N * step * 4 + 20000) {
    const p = next[0] <= next[1] ? 0 : 1;
    now = next[p];
    // その時刻までに届いたパケットを配る
    queue.sort((a, b) => a.t - b.t);
    while (queue.length && queue[0].t <= now) { const q = queue.shift(); sessions[q.to].onPacket(q.buf); }
    const s = sessions[p];
    if (s.frame < N + 200) {
      const r = s.tick(s.frame + s.delay < delay ? 0 : gen(p, s.frame + s.delay));
      if (r === 'stall') results.stall[p]++;
      if (r === 'sync') results.sync[p]++;
      if (r === 'desync') break;
    }
    next[p] += step * (o.speed ? o.speed[p] : 1);
  }
  // 参照：遅延なしで同じ入力を流した結果と、確定ハッシュがすべて一致するか
  const ref = core.create(cfg, seed);
  const refHash = new Map();
  const maxF = Math.max(...sessions.map(s => s.frame)) + 1;
  for (let f = 0; f <= maxF; f++) {
    refHash.set(f, core.hash(ref));
    const i0 = f < delay ? 0 : gen(0, f), i1 = f < delay ? 0 : gen(1, f);
    core.step(ref, i0, i1, cfg);
  }
  let checked = 0, bad = 0;
  for (const s of sessions) for (const [f, h] of s.confirmedHashes) { checked++; if (refHash.get(f) !== h) bad++; }
  return {
    delay, frames: sessions.map(s => s.frame), checked, bad,
    desyncs: sessions.map(s => s.stats.desyncs), hashChecks: sessions.map(s => s.stats.hashChecks),
    maxRollback: sessions.map(s => s.stats.maxRollback), rollbacks: sessions.map(s => s.stats.rollbacks),
    stalls: results.stall, syncWaits: results.sync,
    result: ref[core.G.RESULT], round: ref[core.G.ROUND], wave: ref[core.G.WAVE]
  };
}

// 再接続の再開：途中で回線が完全に切れて両方止まる → 確定した同じフレーム R から新しい回（epoch）で始め直す。
// lost=true なら片方はページを読み込み直した扱い（状態を持たず、相手から R の状態を受け取る）。
// 古い回のパケットは配送待ちの列にわざと残し、新しい回に混ざらないか（epoch で捨てるか）も確かめる。
function runResume(o) {
  const rnd = mulberry(o.seed || 3);
  const cfg = core.makeConfig(null, null, false, o.mode);
  const seed = 24680, delay = chooseDelay(o.rtt, o.jitter);
  const queue = []; let now = 0;
  const mk = (p, extra) => new Session(Object.assign({
    core, cfg, seed, local: p, delay, maxPred: 8, hist: 120,
    send: (buf) => {
      // 切断中に送ったものは、再開の直後にまとめて届く（Mac 経由の TCP にたまっていた古い回のパケット）
      if (now >= o.cut[0] && now < o.resumeAt) { queue.push({ t: o.resumeAt + 20 + rnd() * 200, to: 1 - p, buf: buf.slice(0) }); return; }
      if (rnd() < (o.loss || 0)) return;
      const lat = o.rtt / 2 + (rnd() * 2 - 1) * (o.jitter || 0);
      queue.push({ t: now + Math.max(0, lat), to: 1 - p, buf: buf.slice(0) });
    }
  }, extra || {}));
  let ss = [mk(0), mk(1)];
  const zeroFrom = []; // 再開ごとに入力が0になるフレームの範囲
  const step = 1000 / 60, next = [0, 0], N = o.frames || 3000;
  let resumed = false, R = -1, sameAtR = false, stalled = [0, 0];
  // 再開後は別の手を入れる（切断前に送られて捨てられるはずの入力と、値が違うようにする）
  const input = (p, f) => zeroFrom.some(([a, b]) => f >= a && f < b) || f < delay ? 0 : (resumed && f >= R + delay ? gen(p, f + 100003) : gen(p, f));
  while ((ss[0].frame < N || ss[1].frame < N) && now < N * step * 4 + 60000) {
    const p = next[0] <= next[1] ? 0 : 1;
    now = next[p];
    if (!resumed && now >= o.resumeAt) {
      // サーバーの役：両者の確定した範囲から R を決め、状態をそろえて新しい回で始め直す
      resumed = true;
      const r0 = ss[0].stateRange(), r1 = o.lost ? null : ss[1].stateRange();
      R = r1 ? Math.min(r0.hi, r1.hi) : r0.hi;
      const st0 = ss[0].stateAt(R), st1 = r1 ? ss[1].stateAt(R) : st0.slice(); // lost：相手から受け取る
      sameAtR = core.hash(st0) === core.hash(st1);
      zeroFrom.push([R, R + delay]);
      ss = [mk(0, { startFrame: R, startState: st0, epoch: 1 }), mk(1, { startFrame: R, startState: st1, epoch: 1 })];
    }
    queue.sort((a, b) => a.t - b.t);
    while (queue.length && queue[0].t <= now) { const q = queue.shift(); ss[q.to].onPacket(q.buf); }
    const s = ss[p];
    if (s.frame < N + 200) {
      const r = s.tick(input(p, s.frame + s.delay));
      if (r === 'stall') stalled[p]++;
      if (r === 'desync') break;
    }
    next[p] += step;
  }
  const ref = core.create(cfg, seed), refHash = new Map();
  const maxF = Math.max(...ss.map(s => s.frame)) + 1;
  for (let f = 0; f <= maxF; f++) { refHash.set(f, core.hash(ref)); core.step(ref, input(0, f), input(1, f), cfg); }
  let checked = 0, bad = 0;
  for (const s of ss) for (const [f, h] of s.confirmedHashes) { checked++; if (refHash.get(f) !== h) bad++; }
  return { R, sameAtR, checked, bad, frames: ss.map(s => s.frame), desyncs: ss.map(s => s.stats.desyncs), stalled, delay };
}

function determinism(mode) {
  const cfg = core.makeConfig(null, null, false, mode);
  const a = core.create(cfg, 42), b = core.create(cfg, 42);
  let snap = null, snapF = 777, after = null;
  for (let f = 0; f < 4000; f++) {
    if (f === snapF) snap = a.slice();
    core.step(a, gen(0, f), gen(1, f), cfg);
    core.step(b, gen(0, f), gen(1, f), cfg);
  }
  // 途中の状態から再開しても同じになるか（保存・復元）
  const c = core.create(cfg, 42); c.set(snap);
  for (let f = snapF; f < 4000; f++) core.step(c, gen(0, f), gen(1, f), cfg);
  after = core.hash(c);
  return core.hash(a) === core.hash(b) && after === core.hash(a);
}

const cases = [
  { name: 'RTT 0ms', rtt: 0, jitter: 0, loss: 0 },
  { name: 'RTT 30ms', rtt: 30, jitter: 5, loss: 0 },
  { name: 'RTT 60ms 揺らぎ10', rtt: 60, jitter: 10, loss: 0.01 },
  { name: 'RTT 100ms 揺らぎ20 欠落3%', rtt: 100, jitter: 20, loss: 0.03 },
  { name: 'RTT 150ms 揺らぎ30 欠落5%', rtt: 150, jitter: 30, loss: 0.05 },
  { name: 'RTT 200ms 揺らぎ30 欠落5%', rtt: 200, jitter: 30, loss: 0.05 },
  { name: 'RTT 60ms 2秒切断', rtt: 60, jitter: 10, loss: 0.01, cut: [15000, 17000] },
  { name: 'RTT 60ms 5秒切断', rtt: 60, jitter: 10, loss: 0.01, cut: [20000, 25000] },
  { name: 'RTT 80ms 開始ずれ300ms・時計ずれ', rtt: 80, jitter: 15, loss: 0.02, offset: 300, speed: [1, 1.004] },
  { name: '性能あり RTT 60ms', rtt: 60, jitter: 10, loss: 0.02, stats: true },
  { name: '長時間 RTT 60ms（約10分）', rtt: 60, jitter: 15, loss: 0.02, frames: 36000 },
  { name: '協力 RTT 30ms', mode: 'coop', rtt: 30, jitter: 5, loss: 0 },
  { name: '協力 RTT 150ms 揺らぎ30 欠落5%', mode: 'coop', rtt: 150, jitter: 30, loss: 0.05 },
  { name: '協力 RTT 60ms 3秒切断', mode: 'coop', rtt: 60, jitter: 10, loss: 0.01, cut: [15000, 18000] },
  { name: '協力 長時間 RTT 80ms（約5分）', mode: 'coop', rtt: 80, jitter: 15, loss: 0.02, frames: 18000 }
];

let fail = 0;
for (const mode of ['versus', 'coop']) {
  const det = determinism(mode);
  console.log((det ? 'PASS' : 'FAIL') + '  決定論・保存復元（' + mode + '）');
  if (!det) fail++;
}
for (const c of cases) {
  const r = run(Object.assign({ seed: 7 }, c));
  const ok = r.bad === 0 && r.checked > 10 && r.desyncs.every(d => d === 0) && r.frames.every(f => f >= (c.frames || 3000)) && r.maxRollback.every(m => m <= 9);
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}  遅延${r.delay}F  照合${r.checked}件(不一致${r.bad})  最大戻り${r.maxRollback.join('/')}F  戻り回数${r.rollbacks.join('/')}  相手待ち${r.stalls.join('/')}  時間合わせ${r.syncWaits.join('/')}  ラウンド${r.round} 結果${r.result}${c.mode === 'coop' ? ' 波' + (r.wave + 1) : ''}`);
}
const resumeCases = [
  { name: '再開：RTT 60ms 8秒切断・両方とも状態あり', rtt: 60, jitter: 10, loss: 0.01, cut: [15000, 23000], resumeAt: 23000 },
  { name: '再開：RTT 120ms 揺らぎ30 欠落5% 30秒切断・片方は読み込み直し', rtt: 120, jitter: 30, loss: 0.05, cut: [12000, 42000], resumeAt: 42000, lost: true },
  { name: '再開：協力 RTT 80ms 10秒切断・片方は読み込み直し', mode: 'coop', rtt: 80, jitter: 15, loss: 0.02, cut: [14000, 24000], resumeAt: 24000, lost: true }
];
for (const c of resumeCases) {
  const r = runResume(Object.assign({ seed: 11 }, c));
  const ok = r.sameAtR && r.R > 600 && r.bad === 0 && r.checked > 10 && r.desyncs.every(d => d === 0) && r.frames.every(f => f >= 3000);
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}  再開フレーム${r.R}（状態一致${r.sameAtR ? 'OK' : 'NG'}）  遅延${r.delay}F  照合${r.checked}件(不一致${r.bad})  到達${r.frames.join('/')}`);
}
console.log(fail ? `FAIL ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
