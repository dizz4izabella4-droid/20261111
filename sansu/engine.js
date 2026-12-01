// さんすう：稽古の記録・★・段位・出題えらび（設計書「第1回：中核ループ」）
// gen.js（G, MODS）のあと、index.html の本体より前に読み込む。
// 記録は localStorage の "sansu.v4" 1つ。初回だけ古いキー（sansu3）からレベルを★に移す。古いキーは消さない。
//
// 技能 = 今の「単元 × レベル」42個（id は "add1" のように 単元id+レベル）。
// ★は下がらない。正答率が大きく落ちたら rusty（さびつき）を付けるだけ。

const V4KEY = "sansu.v4";
// 技能ごとの目標タイム（秒）。仮の値。記録を見て第3回で調整する。
const TGT = {
  add: [3, 5, 8], mul: [3, 6, 10], frac: [8, 12, 15], pat: [10, 12, 15], logic: [15, 20, 25], eq: [6, 10, 15], pct: [8, 12, 15],
  calc: [8, 10, 15], ratio: [12, 15, 20], alg: [15, 20, 30], func: [15, 20, 25], geo: [15, 20, 25], prob: [15, 20, 25], rule: [12, 15, 20]
};
const SKILLS = MODS.flatMap(m => [1, 2, 3].map(L => ({ id: m[0] + L, k: m[0], L, tier: m[4], name: m[1], tgt: (TGT[m[0]] || [10, 15, 20])[L - 1] })));
// 計算の基礎（gen.js の KISO）：同じ chain の1つ前が★2になると始まる
KISO.forEach((x, i) => { const prev = KISO.slice(0, i).reverse().find(y => y.chain === x.chain); SKILLS.push({ id: x.id, k: "kiso", L: 0, tier: "小", name: x.name, tgt: x.tgt, gen: x.gen, chain: x.chain, prev: prev ? prev.id : null }) });
const SK = Object.fromEntries(SKILLS.map(s => [s.id, s]));
const skId = (k, L) => k + L;
const starStr = n => "★".repeat(n) + "☆".repeat(5 - n);

// 段位：★の合計で決まる。10級 → 1級 → 初段 → 十段（20段階）。
// ★の最大は 42技能×5 = 210。級は★3〜6個、段は★7〜30個で1つ上がる。
const RANKS = [
  [0, "10級"], [3, "9級"], [6, "8級"], [10, "7級"], [14, "6級"], [18, "5級"], [23, "4級"], [28, "3級"], [34, "2級"], [40, "1級"],
  [47, "初段"], [55, "二段"], [65, "三段"], [77, "四段"], [91, "五段"], [107, "六段"], [125, "七段"], [145, "八段"], [170, "九段"], [200, "十段"]
];
// 間隔をあけた復習（★4以上）：正解するたびに 1→3→7→21→60日 と延ばし、まちがえたら1日に戻す
const BOXD = [1, 3, 7, 21, 60];

const today = () => new Date().toLocaleDateString("sv-SE");
const addDays = (d, n) => { const t = new Date(d + "T12:00:00"); t.setDate(t.getDate() + n); return t.toLocaleDateString("sv-SE") };

function v4blank() { return { ver: 4, skills: {}, types: {}, best: {}, days: {}, opt: { setLen: 60, goal: 3, fixLen: 10 } } }
function v4migrate() {
  const v = v4blank();
  let old = {};
  try { old = JSON.parse(localStorage.getItem("sansu3") || "{}") } catch (e) { }
  // L2 なら L1 の技能を★2、L3 なら L1・L2 の技能を★2（3問で上がったレベルなので★は多めに付けない）
  for (const m of MODS) {
    const L = old[m[0]] && old[m[0]].L || 1;
    for (let l = 1; l < L && l <= 2; l++) v.skills[skId(m[0], l)] = { star: 2, n: 10, hist: [] };
  }
  v.migratedFrom = "sansu3";
  return v;
}
let V4 = (() => {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(V4KEY) || "null") } catch (e) { }
  if (!v || v.ver !== 4) { v = v4migrate(); try { localStorage.setItem(V4KEY, JSON.stringify(v)) } catch (e) { } }
  const b = v4blank();
  for (const k in b) if (v[k] == null) v[k] = b[k];
  v.opt = { ...b.opt, ...v.opt };
  return v;
})();
// 記録の読み込み中は保存しない（読み込んだ記録を、画面に残っている古い記録で上書きしないように）
let V4LOCK = false;
const v4save = () => { if (V4LOCK) return; try { localStorage.setItem(V4KEY, JSON.stringify(V4)) } catch (e) { } };

const skRec = id => V4.skills[id] || (V4.skills[id] = { star: 0, n: 0, hist: [] });
const starOf = id => (V4.skills[id] && V4.skills[id].star) || 0;
const starTotal = () => SKILLS.reduce((a, s) => a + starOf(s.id), 0);
function rankOf(total) {
  let i = 0; RANKS.forEach((r, j) => { if (total >= r[0]) i = j });
  const nx = RANKS[i + 1];
  return { i, name: RANKS[i][1], next: nx ? nx[1] : null, need: nx ? nx[0] - total : 0, lo: RANKS[i][0], hi: nx ? nx[0] : RANKS[i][0] };
}
const median = a => { if (!a.length) return Infinity; const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2 };

// 直近20問から、いま届いている★を出す（★5は復習の記録で決まる）
function starCalc(id) {
  const r = V4.skills[id] || { n: 0, hist: [] }, sk = SK[id], w = r.hist.slice(-20);
  const ok = w.filter(h => h[0]).length, acc = w.length ? ok / w.length : 0;
  const timed = w.filter(h => h[0] && h[1] != null).map(h => h[1] / 1000), med = timed.length >= 10 ? median(timed) : Infinity;
  let s = r.n >= 10 ? 1 : 0;
  if (w.length >= 10 && acc >= .8) s = 2;
  if (w.length >= 20 && acc >= .9 && med <= sk.tgt * 2) s = 3;
  if (w.length >= 20 && acc >= .95 && med <= sk.tgt) s = 4;
  if (s >= 4 && (r.box || 0) >= 3) s = 5;
  return { s, acc, med, n: w.length };
}

// 1問の記録。ms は稽古（時間を測る）なら数値、学習モードなら null。
// 戻り値：{ up: 上がった★（なければ0）, from }
function recordAnswer(id, ok, ms, typeKey) {
  const r = skRec(id), t = today();
  r.n = (r.n || 0) + 1;
  r.hist.push([ok ? 1 : 0, ms == null ? null : Math.round(ms)]);
  if (r.hist.length > 20) r.hist = r.hist.slice(-20);
  // 復習の期日：その日の1問目だけを復習として数える
  if (r.star >= 4 && r.due && r.due <= t && r.rv !== t) {
    r.rv = t;
    if (ok) { r.box = Math.min((r.box || 0) + 1, BOXD.length - 1); r.due = addDays(t, BOXD[r.box]) } else { r.box = 0; r.due = addDays(t, 1) }
  }
  if (typeKey) { const e = V4.types[typeKey] || (V4.types[typeKey] = { n: 0, miss: 0 }); e.n++; if (!ok) e.miss++; e.last = t }
  const from = r.star || 0, c = starCalc(id);
  if (c.s > from) { r.star = c.s; if (c.s >= 4 && !r.due) { r.box = 0; r.due = addDays(t, 1) } }
  // さびつき：★2以上なのに直近10問以上の正答率が70%を切った。★に見合う正答率に戻ったら外す
  if (r.star >= 2 && c.n >= 10) { if (c.acc < .7) r.rusty = true; else if (c.acc >= .8) r.rusty = false }
  v4save();
  return { up: (r.star || 0) - from, from, to: r.star || 0 };
}

// 次のレベルの技能に進めるか（前のレベルが★2以上）
const unlocked = s => s.gen ? (!s.prev || starOf(s.prev) >= 2) : (s.L === 1 || starOf(skId(s.k, s.L - 1)) >= 2);
// 技能から1問つくる
const skGen = sk => sk.gen ? sk.gen() : G[sk.k](sk.L);
// 稽古で出すのは短い問題（32文字まで）を優先。ほぼ必ず長くなる技能は「今日の稽古」の自動出題から外す（えらんで練習では出る）
const SHORTQ = 32;
const SLOW = new Set(SKILLS.filter(s => { let n = 0; for (let i = 0; i < 30; i++) if (skGen(s).q.length <= SHORTQ) n++; return n < 5 }).map(s => s.id));

// 稽古の出題：70% 育てている技能、20% 復習の期日が来た技能、10% まだ★0の次の技能
function pickSkill(tier) {
  const t = today(), pool = SKILLS.filter(s => s.tier === tier && unlocked(s) && !SLOW.has(s.id));
  const rec = s => V4.skills[s.id] || {};
  const growing = pool.filter(s => (rec(s).n || 0) > 0 && (rec(s).star || 0) < 4 || rec(s).rusty);
  const due = pool.filter(s => (rec(s).star || 0) >= 4 && rec(s).due && rec(s).due <= t);
  const fresh = pool.filter(s => !(rec(s).n > 0));
  const x = Math.random();
  const order = x < .7 ? [growing, fresh, due] : x < .9 ? [due, growing, fresh] : [fresh, growing, due];
  const list = order.find(l => l.length) || pool;
  // ★が低いほど出やすく
  const wts = list.map(s => 4 - Math.min(3, rec(s).star || 0));
  let r = Math.random() * wts.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { r -= wts[i]; if (r < 0) return list[i] }
  return list[list.length - 1];
}

// 問題の「型」：数字を # にした問題文（苦手克服と同じ考え方）
const typeKeyOf = (id, q) => id + "|" + String(q).replace(/[-−+]?\d+(\.\d+)?/g, "#");

function dayRec() { const t = today(); return V4.days[t] || (V4.days[t] = { sets: 0, q: 0, ok: 0, ms: 0 }) }
// 今日のノルマ（セット数）を達成したか
const normaDone = (d = today()) => ((V4.days[d] || {}).sets || 0) >= V4.opt.goal;
