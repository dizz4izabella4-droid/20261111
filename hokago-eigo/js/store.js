// 端末内の記録と、復習の順番・好感度の計算。
// 保存先は localStorage の "hokagoEigo.state"（作品ごとに名前を分けるサイトの決まり）。
const KEY = 'hokagoEigo.state';
export const INTERVALS = [1, 3, 7, 14, 30]; // 段階ごとの次の出番（日）

function blank() {
  return {
    v: 1,
    dayOffset: 0,
    settings: { subs: 'en', rate: 1, window: true, voice: 'auto' },
    episodes: {},
    items: {},
    flags: {},
    aff: { points: 0, talks: {}, greetedDay: null },
    log: []
  };
}

let state = blank();
let storageOk = true;

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      state = Object.assign(blank(), s);
      state.settings = Object.assign(blank().settings, s.settings || {});
      state.aff = Object.assign(blank().aff, s.aff || {});
    }
  } catch (e) { storageOk = false; }
  return state;
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { storageOk = false; }
}
export function reset() { state = blank(); save(); return state; }
export function get() { return state; }
export function storageAvailable() { return storageOk; }

// ---- 日付（試作用に dayOffset で日を進められる）----
export function dayNum(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}
export function today() {
  const t = new Date();
  const base = Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 86400000);
  return base + (state.dayOffset || 0);
}
export function advanceDay(n = 1) { state.dayOffset = (state.dayOffset || 0) + n; save(); }
export function dayLabel(n) {
  const diff = n - today();
  if (diff === 0) return '今日';
  if (diff === 1) return '明日';
  if (diff === -1) return '昨日';
  return diff > 0 ? `${diff}日後` : `${-diff}日前`;
}

function logEv(kind, data) {
  state.log.push(Object.assign({ day: today(), kind }, data));
  if (state.log.length > 400) state.log.splice(0, state.log.length - 400);
}

export function ep(id) {
  return state.episodes[id] || (state.episodes[id] = { listens: 0, done: false, lastDay: null, hints: [], interact: null, checks: [] });
}
export function item(id) {
  return state.items[id] || (state.items[id] = { introDay: null, stage: 0, due: null, heard: 0, hinted: 0, used: 0, ctxOk: 0, ctxNg: 0, lastDay: null });
}

// 一つの会話内の各台詞が持つ items（new/known/set/review）をまとめる
export function itemsOf(episode, kinds = ['new', 'known', 'set', 'review']) {
  const out = new Set();
  for (const k of kinds) (episode.focus?.[k] || []).forEach(i => out.add(i));
  for (const l of episode.lines) for (const k of kinds) (l.items?.[k] || []).forEach(i => out.add(i));
  return [...out];
}
function linesWithItem(episode, itemId) {
  return episode.lines.filter(l => Object.values(l.items || {}).some(a => a.includes(itemId))).map(l => l.id);
}

// 台詞でヒントを開いた
export function markHint(episode, lineId) {
  const e = ep(episode.id);
  if (!e.hints.includes(lineId)) e.hints.push(lineId);
  e.sessionHints = e.sessionHints || [];
  if (!e.sessionHints.includes(lineId)) e.sessionHints.push(lineId);
  const line = episode.lines.find(l => l.id === lineId);
  Object.values(line?.items || {}).flat().forEach(i => { item(i).hinted++; });
  logEv('hint', { ep: episode.id, line: lineId });
  save();
}

export function startSession(episode) { ep(episode.id).sessionHints = []; }

// 会話を最後まで聞いた（聞き流しでも参加でも）
export function markListened(episode, mode) {
  const t = today();
  const e = ep(episode.id);
  e.listens++;
  e.lastDay = t;
  const firstTime = !e.done;
  e.done = true;
  if (firstTime) e.doneDay = t;
  const hinted = new Set(e.sessionHints || []);
  // 新出・定型：初めてなら導入日を記録して、次の利用日に出番を作る
  for (const id of itemsOf(episode, ['new', 'set'])) {
    const it = item(id);
    if (!it.introDay) { it.introDay = t; it.stage = 0; it.due = t + INTERVALS[0]; it.introEp = episode.id; }
    it.heard++; it.lastDay = t;
  }
  // 復習：期限が来ていれば段階を進める。この会話で該当行のヒントを使っていたら、段階は据え置いて翌日にもう一度
  for (const id of itemsOf(episode, ['review'])) {
    const it = item(id);
    if (!it.introDay) { it.introDay = t; it.due = t + INTERVALS[0]; }
    it.heard++;
    const usedHint = linesWithItem(episode, id).some(l => hinted.has(l));
    if (it.due != null && t >= it.due) {
      if (usedHint) { it.due = t + 1; }
      else { it.stage = Math.min(it.stage + 1, INTERVALS.length - 1); it.due = t + INTERVALS[it.stage]; }
    }
    it.lastDay = t;
  }
  for (const id of itemsOf(episode, ['known'])) { item(id).heard++; }
  logEv('listen', { ep: episode.id, mode, hints: [...hinted] });
  save();
  return { firstTime };
}

// 参加モードで台詞を選び、一往復が成立した
export function markInteract(episode, option) {
  const e = ep(episode.id);
  e.interact = { day: today(), target: option.kind === 'target' };
  if (option.kind === 'target') {
    const line = episode.lines.find(l => l.id === episode.interact.line);
    Object.values(line?.items || {}).flat().forEach(i => { item(i).used++; });
  }
  (option.flags || []).forEach(f => setFlag(f));
  logEv('interact', { ep: episode.id, kind: option.kind });
  save();
}

// 任意の確認（別場面で意味をとれたか）
export function markCheck(episode, ok) {
  const e = ep(episode.id);
  e.checks.push({ day: today(), ok });
  const it = item(episode.check.item);
  if (ok) it.ctxOk++; else { it.ctxNg++; it.due = today() + 1; }
  logEv('check', { ep: episode.id, ok });
  save();
}

export function setFlag(f) { if (state.flags[f] == null) state.flags[f] = today(); }

// ---- 出せる会話と、おすすめの順 ----
export function unlocked(episode) {
  const u = episode.unlock || {};
  for (const a of u.after || []) if (!state.episodes[a]?.done) return { ok: false, why: 'まえの会話を聞くと出てきます' };
  for (const i of u.introduced || []) {
    const it = state.items[i];
    if (!it?.introDay) return { ok: false, why: 'まえの会話を聞くと出てきます' };
    if (today() - it.introDay < (u.minDays || 0)) return { ok: false, why: '次の利用日（明日以降）に出てきます', soon: true };
  }
  return { ok: true };
}

export function recommend(episodes, mapItems) {
  const t = today();
  const out = [];
  const seen = new Set();
  const label = id => mapItems[id]?.label || id;
  const dueItems = Object.entries(state.items)
    .filter(([id, it]) => it.due != null && it.due <= t && mapItems[id] && !mapItems[id].preKnown && mapItems[id].kind === 'expression')
    .sort((a, b) => a[1].due - b[1].due);
  for (const [id] of dueItems) {
    // まだ聞いていない別場面を優先し、なければ聞いたことのある会話をもう一度
    const fresh = episodes.find(e => !seen.has(e.id) && !state.episodes[e.id]?.done && unlocked(e).ok && itemsOf(e, ['review', 'new']).includes(id));
    const again = episodes.find(e => !seen.has(e.id) && state.episodes[e.id]?.done && itemsOf(e, ['review', 'new']).includes(id) && state.episodes[e.id].lastDay !== t);
    const pick = fresh || again;
    if (pick) { seen.add(pick.id); out.push({ ep: pick, reason: fresh ? `復習：${label(id)}（別の場面）` : `もう一度：${label(id)}`, kind: 'review' }); }
  }
  const next = episodes.find(e => !seen.has(e.id) && !state.episodes[e.id]?.done && unlocked(e).ok);
  if (next) { seen.add(next.id); out.push({ ep: next, reason: '新しい会話', kind: 'new' }); }
  if (!out.length) {
    const soon = episodes.find(e => !state.episodes[e.id]?.done && unlocked(e).soon);
    if (soon) out.push({ ep: soon, reason: '次の利用日に出てきます', kind: 'locked' });
  }
  return out.slice(0, 3);
}

// ---- 好感度 ----
export function level(levels) {
  let lv = 0;
  levels.forEach((l, i) => { if (state.aff.points >= l.min) lv = i; });
  return lv;
}
export function talkAvailable(talk, levels) {
  const w = talk.when || {};
  const t = today();
  const done = state.aff.talks[talk.id];
  if (talk.once && done != null) return false;
  if (!talk.once && done === t) return false;
  if (w.afterEpisode && !state.episodes[w.afterEpisode]?.done) return false;
  if (w.minLevel != null && level(levels) < w.minLevel) return false;
  for (const [f, d] of Object.entries(w.flagDaysAgo || {})) {
    if (state.flags[f] == null || t - state.flags[f] < d) return false;
  }
  return true;
}
// 一往復が成立したら進める。くり返しの会話は一日一回まで数える
export function completeTalk(talk, option, viaHint) {
  const t = today();
  const already = state.aff.talks[talk.id] === t;
  state.aff.talks[talk.id] = t;
  let gained = 0;
  if (!already) { gained = talk.points || 1; state.aff.points += gained; }
  (option.flags || []).forEach(f => setFlag(f));
  logEv('chat', { talk: talk.id, hint: !!viaHint });
  save();
  return gained;
}
