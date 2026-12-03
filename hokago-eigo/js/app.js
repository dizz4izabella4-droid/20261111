// 放課後えいご：画面とつなぎ。教材は content/ の JSON、記録は store.js、音は player.js。
import * as S from './store.js';
import { Player, tts } from './player.js';
import * as sfx from './sfx.js';
import { sceneSVG, mioSVG } from './art.js';

const D = { catalog: null, map: null, chat: null, episodes: [], epById: {}, items: {}, grammar: {}, canDo: {}, appear: {} };
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');
const KIND_JA = { new: '新出', known: '既習', set: '定型', review: '復習' };

// ---------------------------------------------------------------- 読み込み
async function getJSON(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.json();
}
async function boot() {
  S.load();
  try {
    D.catalog = await getJSON('content/catalog.json');
    D.map = await getJSON('content/map.json');
    D.chat = await getJSON('content/' + D.catalog.chat);
    D.episodes = await Promise.all(D.catalog.episodes.map(id => getJSON(`content/episodes/${id}.json`)));
  } catch (e) {
    view.innerHTML = `<div class="card"><b>教材を読み込めませんでした。</b><p class="sub">${location.protocol === 'file:' ? 'ファイルを直接開くと読み込めません。リポジトリ直下で <code>python3 -m http.server 8000</code> を起動し、http://localhost:8000/hokago-eigo/ を開いてください。' : esc(e.message)}</p></div>`;
    return;
  }
  D.episodes.forEach(e => { D.epById[e.id] = e; });
  D.map.items.forEach(i => { D.items[i.id] = i; });
  D.map.grammar.forEach(g => { D.grammar[g.id] = g; });
  D.map.canDo.forEach(c => { D.canDo[c.id] = c; });
  // どの表現がどの会話のどの台詞に出るか（教材データから自動で集計）
  for (const ep of D.episodes) for (const l of ep.lines) for (const [kind, ids] of Object.entries(l.items || {})) for (const id of ids) {
    (D.appear[id] = D.appear[id] || []).push({ ep, line: l, kind });
  }
  applyTheme();
  window.addEventListener('hashchange', route);
  document.addEventListener('click', onClick);
  document.addEventListener('pointerdown', () => { sfx.unlock(); }, { once: true });
  document.addEventListener('visibilitychange', onVisibility);
  route();
}
function applyTheme() { /* 端末の明暗設定に従う（style.css） */ }

// ---------------------------------------------------------------- 音
const player = new Player({
  characters: {},
  getRate: () => S.get().settings.rate,
  getVoiceMode: () => S.get().settings.voice,
  onLine: i => EV && setCur(i),
  onLineEnd: () => {},
  onSfx: (name, on) => { const sc = $('.scene'); sc && sc.classList.toggle('sfx', on); },
  onIdle: (reason, i) => EV && onPlayerIdle(i),
  onBlocked: (kind, i) => EV && onBlocked(kind, i),
  onEnd: () => EV && onEpisodeEnd()
});

function onVisibility() {
  if (document.hidden && player.playing && EV) {
    player.stop();
    EV.phase = 'idle';
    showBanner('away');
    renderCtrl();
  }
}

// ---------------------------------------------------------------- 画面の切り替え
let EV = null; // 会話画面の状態
function route() {
  player.stop();
  closeSheet();
  const h = location.hash || '#/';
  const [path, q] = h.slice(1).split('?');
  const params = new URLSearchParams(q || '');
  const parts = path.split('/').filter(Boolean);
  EV = null;
  if (MIO.open) { MIO.open = false; MIO.busy = false; if (MIO.done) { MIO.talk = null; MIO.log = []; } }
  $$('.nav button').forEach(b => b.removeAttribute('aria-current'));
  const navKey = parts[0] === 'map' ? '#/map' : parts[0] === 'log' ? '#/log' : parts[0] === 'ep' ? null : '#/';
  if (navKey) $(`.nav button[data-go="${navKey}"]`)?.setAttribute('aria-current', 'page');
  if (parts[0] === 'ep' && D.epById[parts[1]]) renderEpisode(D.epById[parts[1]], params.get('line'));
  else if (parts[0] === 'map') renderMap(params.get('tab') || 'grammar');
  else if (parts[0] === 'log') renderLog();
  else renderHome();
  renderMio();
  window.scrollTo(0, 0);
}
function setCtrlVisible(on) {
  $('#ctrl').hidden = !on;
  document.body.classList.toggle('noctrl', !on);
}

// ---------------------------------------------------------------- ホーム
function epThumb(ep) { return `<span class="thumb">${sceneSVG(ep.scene.art)}</span>`; }
function epCard(ep, tag, tagKind = '', extra = '') {
  const st = S.get().episodes[ep.id];
  const lock = S.unlocked(ep);
  return `<button class="ep-card ${lock.ok ? '' : 'locked'}" data-act="open-ep" data-ep="${ep.id}" ${lock.ok ? '' : 'aria-disabled="true"'}>
    ${epThumb(ep)}
    <span style="min-width:0">${tag ? `<span class="tag ${tagKind}">${esc(tag)}</span>` : ''}
      <b>${esc(ep.title)}</b><span class="en">${esc(ep.titleEn)}</span>
      ${lock.ok ? '' : `<span class="sub" style="display:block">${esc(lock.why)}</span>`}${extra}</span>
    ${st?.done ? `<span class="done-mark">✓ 聞いた</span>` : ''}
  </button>`;
}
function renderHome() {
  setCtrlVisible(false);
  const recs = S.recommend(D.episodes, D.items);
  const st = S.get();
  view.innerHTML = `
    <h1>今日の会話</h1>
    <p class="sub">聞いて、わからない一文だけ確かめる。気が向いたら、台詞を選んで会話に参加。</p>
    <div class="rec">${recs.length ? recs.map(r => epCard(r.ep, r.reason, r.kind === 'review' ? 'review' : r.kind === 'locked' ? 'locked' : '')).join('') : '<div class="card sub">今日の分はおしまい。マップから好きな会話をもう一度聞けます。</div>'}</div>
    <h2>すべての会話</h2>
    <div class="ep-list">${D.episodes.map(e => epCard(e, '')).join('')}</div>
    <h2>探す</h2>
    <div class="row">
      <button class="btn s" data-go="#/map?tab=grammar">文法から探す</button>
      <button class="btn s" data-go="#/map?tab=cando">できることから探す</button>
    </div>
    ${st.dayOffset ? `<p class="sub" style="margin-top:16px">試作用：日付を ${st.dayOffset} 日進めています（記録画面で戻せます）</p>` : ''}
  `;
  homeGreeting();
}

// ---------------------------------------------------------------- 会話画面
function kindOf(line, itemId) {
  for (const k of ['new', 'review', 'set', 'known']) if ((line.items?.[k] || []).includes(itemId)) return k;
  return 'known';
}
function markedEn(line, refWord) {
  // marks の語に下線（種類ごとに線の形を変える）と、表現の説明への入口を付ける
  let html = '', rest = line.en, used = [];
  const marks = (line.marks || []).map(m => ({ ...m, at: line.en.indexOf(m.text) })).filter(m => m.at >= 0).sort((a, b) => a.at - b.at);
  let pos = 0;
  for (const m of marks) {
    if (m.at < pos) continue;
    html += esc(line.en.slice(pos, m.at));
    html += `<button class="mk ${kindOf(line, m.item)}" data-act="item" data-item="${m.item}" aria-label="${esc(m.text)}：${esc(D.items[m.item]?.ja || '')}">${esc(m.text)}</button>`;
    pos = m.at + m.text.length;
  }
  html += esc(line.en.slice(pos));
  if (refWord) {
    // 参照語を強調（タグの外の文字だけ置換）
    const re = new RegExp(`(^|[^\\w>])(${refWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=[^\\w<]|$)`, 'i');
    html = html.replace(re, '$1<span class="mk ref">$2</span>');
  }
  return html;
}
function speakerSide(ep, sp) { return sp === 'you' ? 'right' : 'left'; }

function renderEpisode(ep, focusLine) {
  player.o.characters = D.catalog.characters;
  player.load(ep);
  S.startSession(ep);
  const st = S.get();
  EV = { ep, mode: 'listen', pos: 0, phase: 'idle', tried: new Set(), revealed: new Set(), showJa: new Set(), banner: null, seq: 0, choice: null, ended: false };
  const k = ep.interact ? ep.lines.findIndex(l => l.id === ep.interact.line) : -1;
  EV.k = k;
  const focusItems = [...(ep.focus.new || []), ...(ep.focus.review || [])];
  const chip = (id, kind, extraAct = '') => `<button class="chip ${kind}" data-act="${extraAct || 'item'}" data-item="${id}"><i>${KIND_JA[kind]}</i><span class="en">${esc(D.items[id]?.label || id)}</span></button>`;
  view.innerHTML = `
    <div class="row" style="justify-content:space-between"><button class="btn s sm" data-go="#/">← ホーム</button><span class="sub">${esc(ep.place)}</span></div>
    <h1 class="en">${esc(ep.titleEn)}</h1>
    <div class="sub">${esc(ep.title)}</div>
    <div class="scene" style="margin-top:10px">${sceneSVG(ep.scene.art)}</div>
    <p class="scene-cap">${esc(ep.scene.ja)}</p>
    <div class="prehear">
      <div class="sub" style="margin-bottom:4px">今日の表現（押すと使われた一文が光る）</div>
      <div class="chips">${focusItems.map(id => chip(id, (ep.focus.new || []).includes(id) ? 'new' : 'review', 'focus')).join('')}</div>
      ${ep.preHear?.length ? `<div class="sub" style="margin:8px 0 4px">先に聞いておく決まり文句</div>
      <div class="chips">${ep.preHear.map((p, i) => `<button class="chip set" data-act="prehear" data-i="${i}"><i>定型</i><span class="en">${esc(p.en)}</span> 🔊 <span class="sub">${esc(p.ja)}</span></button>`).join('')}</div>` : ''}
      ${ep.focus.known?.length ? `<div class="sub" style="margin:8px 0 4px">前に習った表現</div><div class="chips">${ep.focus.known.map(id => chip(id, 'known')).join('')}</div>` : ''}
    </div>
    ${ep.interact ? `<div class="modebar" role="group" aria-label="聞き方">
      <button data-act="mode" data-mode="listen" aria-pressed="true">🎧 聞く</button>
      <button data-act="mode" data-mode="talk" aria-pressed="false">💬 参加する</button>
    </div>` : '<div style="height:12px"></div>'}
    <div id="banner"></div>
    <div class="lines" id="lines"></div>
    <div id="after"></div>
  `;
  renderLines();
  setCtrlVisible(true);
  renderCtrl();
  if (focusLine) {
    const i = ep.lines.findIndex(l => l.id === focusLine);
    if (i >= 0) { EV.pos = i; setCur(i, true); flashLines([ep.lines[i].id]); }
  }
  if (st.episodes[ep.id]?.done) renderAfter();
}

function renderLines() {
  const { ep } = EV;
  const subs = S.get().settings.subs;
  const html = ep.lines.map((l, i) => {
    if (EV.mode === 'talk' && i === EV.k && !EV.choiceDone) return `<div id="choicebox">${choicesHTML()}</div>`;
    const ch = D.catalog.characters[l.speaker];
    // 参加モードでは、あなたの番より後の台詞は選ぶまで伏せておく
    if (EV.mode === 'talk' && i > EV.k && !EV.choiceDone) return `<div class="line ${speakerSide(ep, l.speaker)} pending" id="line-${l.id}" data-i="${i}"><div class="who">${esc(ch?.name || l.speaker)}</div><div class="hidden-en">• • •</div></div>`;
    const hideEn = subs === 'none' && !EV.revealed.has(l.id);
    const showJa = subs === 'enja' || EV.showJa.has(l.id);
    return `<div class="line ${speakerSide(ep, l.speaker)} ${i === EV.pos && EV.phase !== 'idle' ? 'cur' : ''}" id="line-${l.id}" data-i="${i}">
      <div class="who"><span class="dot" style="background:${l.speaker === 'you' ? 'var(--acc)' : l.speaker === 'mio' ? '#e06d8a' : 'var(--known)'}"></span>${esc(ch?.name || l.speaker)} <span class="en">${esc(ch?.en || '')}</span></div>
      ${hideEn ? `<button class="hidden-en mk" data-act="reveal" data-line="${l.id}" aria-label="英文を表示">• • • •</button>` : `<div class="en-big en" lang="en">${markedEn(l)}</div>`}
      ${showJa ? `<div class="ja">${esc(l.ja)}</div>` : ''}
      <div class="acts">
        <button class="btn s sm" data-act="line-play" data-i="${i}" aria-label="この一文を再生">▶ 一文</button>
        ${subs !== 'enja' ? `<button class="btn s sm" data-act="ja" data-line="${l.id}">${showJa ? '訳を隠す' : '訳'}</button>` : ''}
        <button class="btn s sm" data-act="help" data-i="${i}">？わからない</button>
      </div>
    </div>`;
  }).join('');
  $('#lines').innerHTML = html;
}

function setCur(i, scroll = true) {
  EV.pos = i;
  const ep = EV.ep;
  $$('.line.cur').forEach(n => n.classList.remove('cur'));
  const l = ep.lines[i];
  const node = $(`#line-${l.id}`);
  if (node) { node.classList.add('cur'); if (scroll) node.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  litObjects(l.show || []);
  mioFace(l.speaker === 'mio' ? 'talk' : 'listen', l.speaker === 'mio' && player.playing);
}
function litObjects(objs) {
  $$('.scene [data-obj]').forEach(n => n.classList.toggle('lit', objs.includes(n.dataset.obj)));
}
function flashLines(ids) {
  ids.forEach(id => { const n = $(`#line-${id}`); if (n) { n.classList.remove('flash'); void n.offsetWidth; n.classList.add('flash'); } });
  const first = ids[0] && $(`#line-${ids[0]}`);
  first && first.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function renderCtrl() {
  if (!EV) return;
  const st = S.get().settings;
  const playing = player.playing;
  const label = playing ? '⏸ 止める' : EV.phase === 'choice' ? '💬 選ぶ' : EV.phase === 'end' ? '▶ 最初から' : EV.pos > 0 ? '▶ 続き' : EV.mode === 'talk' ? '▶ はじめる' : '▶ 聞く';
  const subsLabel = { en: '英', enja: '英+日', none: 'なし' }[st.subs];
  $('#ctrl').innerHTML = `<div class="ctrl-in ${S.get().settings.window ? 'ctrl-pad' : ''}">
    <button class="side" data-act="back1" aria-label="一文戻る"><b>⏮</b>一文</button>
    <button class="main" data-act="toggle">${label}</button>
    <button class="side" data-act="rate" aria-label="速さ"><b>${st.rate < 1 ? '🐢' : '1×'}</b>${st.rate < 1 ? 'ゆっくり' : 'ふつう'}</button>
    <button class="side" data-act="subs" aria-label="字幕"><b>字</b>${subsLabel}</button>
  </div>`;
}

function showBanner(kind) {
  EV.banner = kind;
  const msg = {
    'not-allowed': 'ブラウザが音の再生を止めました。下のボタンを押すと、同じ台詞から再生します。',
    network: '音声を読み込めませんでした。通信を確かめて、同じ台詞から再生できます。',
    error: '再生中に問題が起きました。同じ台詞から再生できます。',
    away: '画面を離れたので止めました。続きはここから。'
  }[kind] || '';
  const b = $('#banner');
  if (!b) return;
  b.innerHTML = `<div class="banner" role="alert"><p>${esc(msg)}</p>
    <button class="btn p sm" data-act="resume">▶ 「${esc(EV.ep.lines[EV.pos].en)}」から</button>
    ${kind === 'network' && player.mode === 'media' ? '<button class="btn s sm" data-act="to-tts">合成音声で続ける</button>' : ''}</div>`;
}
function clearBanner() { EV.banner = null; const b = $('#banner'); if (b) b.innerHTML = ''; }
function onBlocked(kind, i) { EV.pos = i; EV.phase = 'idle'; showBanner(kind); renderCtrl(); mioFace('idle'); }

// 再生の開始（タップの中で呼ぶ）
function playFrom(i, opts = {}) {
  clearBanner();
  { const af = $('#after'); if (af) af.innerHTML = ''; } // 会話の終わりの案内は、聞き終えたときに出し直す
  player.unlock();
  if (EV.ep.audio?.src && player.mode === 'tts' && S.get().settings.voice !== 'tts' && !EV.fellBack) {
    EV.fellBack = true;
    toast('収録音声を読み込めないため、合成音声で再生します');
  }
  EV.phase = 'playing';
  EV.pos = i;
  const { ep } = EV;
  if (EV.mode === 'talk' && !EV.choiceDone && EV.k >= 0) {
    if (i >= EV.k) { EV.pos = EV.k; showChoices(); return; }
    player.play(i, EV.k - 1);
  } else {
    player.play(i);
  }
  renderCtrl();
}
function onPlayerIdle(i) {
  EV.phase = 'idle';
  if (EV.mode === 'talk' && !EV.choiceDone && i === EV.k) { showChoices(); return; }
  if (EV.afterSingle) { EV.afterSingle = false; }
  mioFace('idle');
  renderCtrl();
}
function onEpisodeEnd() {
  const { ep } = EV;
  EV.phase = 'end';
  EV.pos = ep.lines.length - 1;
  S.markListened(ep, EV.mode);
  litObjects([]);
  mioFace('smile');
  renderCtrl();
  renderAfter(true);
  renderMio();
}

// ---- 参加モード ----
function choicesHTML() {
  const it = EV.ep.interact;
  const c = EV.choice || {};
  return `<div class="choices" role="group" aria-label="あなたの番">
    <div class="prompt"><b>あなたの番</b>　${esc(it.prompt)}</div>
    ${(c.bubbles || []).map(b => `<div class="bubble" style="${b.me ? 'margin-left:26px' : 'margin-right:26px'}"><div class="sub">${esc(D.catalog.characters[b.speaker]?.name || '')}</div><div class="en" lang="en">${esc(b.en)}</div><div class="ja">${esc(b.ja)}</div></div>`).join('')}
    ${c.note ? `<div class="feedback">${esc(c.note)}</div>` : ''}
    ${c.busy ? '<div class="feedback">…</div>' : `
      ${EV.phase === 'choice' ? it.options.map((o, i) => `<div class="opt">
        <button class="pick ${EV.tried.has(i) ? 'tried' : ''}" data-act="pick" data-i="${i}"><span class="en" lang="en">${esc(o.en)}</span>${EV.showOptJa ? `<span class="ja">${esc(o.ja)}</span>` : ''}</button>
        <button class="ear" data-act="hear-opt" data-i="${i}" aria-label="選択肢を聞く">🔊</button></div>`).join('') +
      `<div class="row" style="margin-top:10px">
        <button class="btn s sm" data-act="opt-ja">${EV.showOptJa ? '訳を隠す' : '選択肢の訳'}</button>
        <button class="btn s sm" data-act="help" data-i="${EV.k}">ヒント</button>
        <button class="btn s sm" data-act="pass">パス（お手本を聞く）</button>
      </div>
      <div class="feedback">声に出して言ってから選んでもOK。</div>` : ''}`}
  </div>`;
}
function showChoices() {
  EV.phase = 'choice';
  EV.choice = EV.choice || { bubbles: [] };
  EV.choice.busy = false;
  const box = $('#choicebox');
  if (box) { box.innerHTML = choicesHTML(); box.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  mioFace('listen');
  renderCtrl();
}
function refreshChoices() { const box = $('#choicebox'); if (box) box.innerHTML = choicesHTML(); }

async function pick(i) {
  const { ep } = EV;
  const o = ep.interact.options[i];
  const seq = ++EV.seq;
  player.unlock();
  EV.tried.add(i);
  EV.choice.bubbles.push({ me: true, speaker: 'you', en: o.en, ja: o.ja });
  EV.choice.busy = true; EV.choice.note = '';
  refreshChoices();
  await player.say(o.en, 'you');
  if (seq !== EV?.seq) return;
  if (o.reply) {
    for (const r of o.reply) {
      EV.choice.bubbles.push({ speaker: r.speaker, en: r.en, ja: r.ja });
      refreshChoices();
      if (r.speaker === 'mio') mioFace('talk', true);
      await player.say(r.en, r.speaker);
      mioFace('listen');
      if (seq !== EV?.seq) return;
    }
  }
  S.markInteract(ep, o);
  EV.choice.note = o.note || '';
  if (o.next === 'retry') { EV.choice.busy = false; refreshChoices(); return; }
  finishChoice(o.kind);
}
function finishChoice(kind) {
  EV.choiceDone = true;
  EV.choiceKind = kind;
  const keepNote = EV.choice?.note;
  renderLines();
  const n = $(`#line-${EV.ep.lines[EV.k].id}`);
  if (n && keepNote) n.insertAdjacentHTML('beforeend', `<div class="feedback">✓ ${esc(keepNote)}</div>`);
  if (kind === 'pass') { playFrom(EV.k); return; }
  if (EV.k + 1 < EV.ep.lines.length) { EV.phase = 'playing'; player.play(EV.k + 1); renderCtrl(); }
  else onEpisodeEnd();
}

// ---- 会話のあと ----
function renderAfter(justEnded) {
  const { ep } = EV;
  const st = S.get().episodes[ep.id] || {};
  const lastCheck = st.checks?.[st.checks.length - 1];
  $('#after').innerHTML = `<div class="endcard">
    <div class="sub">${justEnded ? '会話を最後まで聞きました' : 'この会話は聞いたことがあります'}</div>
    <div class="can">今日の英語でできたこと：${esc(ep.canDoToday)}</div>
    <div class="row">
      <button class="btn s sm" data-act="restart">▶ もう一度聞く</button>
      ${ep.interact && EV.mode !== 'talk' ? '<button class="btn sm" data-act="mode" data-mode="talk">💬 参加して話す</button>' : ''}
      ${ep.check ? `<button class="btn sm" data-act="check-open">確かめる（任意）${lastCheck ? (lastCheck.ok ? ' ✓' : '') : ''}</button>` : ''}
      <button class="btn p sm" data-go="#/">ホームへ</button>
    </div>
    <div id="checkbox"></div>
  </div>`;
  if (justEnded) $('#after').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function renderCheck(answered) {
  const c = EV.ep.check;
  $('#checkbox').innerHTML = `<div class="check">
    <b>${esc(c.q)}</b>
    <div class="row" style="margin-top:6px"><button class="btn s sm" data-act="check-audio">🔊 その一文を聞く</button><span class="sub">文字を見ないで答えてもOK</span></div>
    <div class="opts">${c.options.map((o, i) => `<button data-act="check-ans" data-i="${i}" ${answered != null ? 'disabled' : ''} class="${answered != null ? (i === c.answer ? 'ok' : i === answered ? 'ng' : '') : ''}">${esc(o)}</button>`).join('')}
      ${answered == null ? '<button data-act="check-skip" class="sub">わからない（答えを見る）</button>' : ''}</div>
    ${answered != null ? `<p class="feedback">${answered === c.answer ? '◎ 意味がとれました。' : answered === -1 ? '答えを見ました。' : '△ もう一度その一文を聞いてみよう。'}${esc(c.explain)}</p>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- シート（ヒント・表現・オマケ）
function openSheet(html, onClose) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-back" data-act="sheet-back"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`;
  root._onClose = onClose;
  $('.sheet', root).focus?.();
}
function closeSheet(runCb = true) {
  const root = $('#sheet-root');
  if (!root.innerHTML) return;
  const cb = root._onClose; root._onClose = null;
  root.innerHTML = '';
  if (runCb && cb) cb();
}

function openHelp(i) {
  const { ep } = EV;
  const l = ep.lines[i];
  const h = l.help || {};
  player.stop();
  EV.phase = EV.phase === 'choice' ? 'choice' : 'idle';
  EV.pos = EV.phase === 'choice' ? EV.k : i;
  renderCtrl();
  mioFace('idle');
  S.markHint(ep, l.id);
  const refLine = h.refer?.toLine && ep.lines.find(x => x.id === h.refer.toLine);
  if (h.refer?.object) litObjects([h.refer.object]);
  const inChoice = EV.phase === 'choice' && i === EV.k;
  const html = `
    <div class="sheet-head"><h3>この一文の助け</h3><button class="x" data-act="close-sheet" aria-label="閉じる">×</button></div>
    <div class="sub">${esc(D.catalog.characters[l.speaker]?.name)}の台詞</div>
    <div class="chunks" lang="en">${(h.chunks || [l.en]).map((c, k) => `${k ? '<span class="slash">/</span>' : ''}<button data-act="say" data-text="${esc(c)}" data-sp="${l.speaker}" aria-label="${esc(c)} を聞く">${esc(c)}</button>`).join('')}</div>
    <div class="row">
      <button class="btn sm" data-act="line-slow" data-i="${i}">🐢 ゆっくり一文</button>
      <button class="btn s sm" data-act="line-play" data-i="${i}">▶ ふつうの速さ</button>
    </div>
    <div class="box"><h4>意味</h4>${esc(l.ja)}</div>
    ${h.note ? `<div class="box">${esc(h.note)}</div>` : ''}
    ${h.words?.length ? `<div class="box"><h4>ことば</h4>${h.words.map(w => `<button class="btn s sm" data-act="say" data-text="${esc(w.en)}" data-sp="${l.speaker}" style="margin:2px">🔊 <span class="en">${esc(w.en)}</span></button> ${esc(w.ja)}`).join('<br>')}</div>` : ''}
    ${h.refer ? `<div class="box"><h4>「${esc(h.refer.word)}」が指すもの</h4>
      <div class="en" lang="en" style="font-size:18px">${markedEn(l, h.refer.word)}</div>
      ${refLine ? `<div style="margin-top:6px">← 前の台詞：<span class="en" lang="en" style="font-weight:600">${markedEn(refLine, h.refer.phrase.split('（')[0])}</span></div>` : ''}
      <div class="sub">${esc(h.refer.word)} ＝ ${esc(h.refer.phrase)}${h.refer.object ? '（絵の中で光っている物）' : ''}</div></div>` : ''}
    ${h.contrast ? `<div class="box"><h4>くらべてみよう：だれが動く？</h4><div class="contrast">${['a', 'b'].map(k => `<div><button class="btn s sm" data-act="say" data-text="${esc(h.contrast[k].en)}" data-sp="${l.speaker}">🔊</button> <span class="en" lang="en">${esc(h.contrast[k].en)}</span><div>${esc(h.contrast[k].ja)}</div><div class="who">${esc(h.contrast[k].who)}</div></div>`).join('')}</div></div>` : ''}
    ${h.replies?.length ? `<div class="box"><h4>こう返せばいい</h4>${h.replies.map(r => `<button class="btn s sm" data-act="say" data-text="${esc(r.en)}" data-sp="you" style="margin:2px">🔊 <span class="en">${esc(r.en)}</span></button> ${esc(r.ja)}`).join('<br>')}</div>` : ''}
    ${h.omake ? `<div class="box"><h4>オマケ</h4><button class="btn s sm" data-act="omake" data-key="${h.omake}" data-i="${i}">文の形を見る（読まなくても会話はわかります）</button></div>` : ''}
    <div class="sheet-foot">
      ${inChoice ? `<button class="btn s" data-act="close-sheet">選択にもどる</button><button class="btn p" data-act="close-sheet">閉じる</button>` : `
      <button class="btn s" data-act="help-resume" data-i="${Math.max(0, i - 1)}">⏮ 前の台詞から聞き直す</button>
      <button class="btn p" data-act="help-resume" data-i="${i}">▶ この台詞から続ける</button>`}
    </div>`;
  openSheet(html, () => { litObjects(EV?.ep.lines[EV.pos]?.show || []); });
}

function openOmake(key, i) {
  const o = EV.ep.omake?.[key];
  if (!o) return;
  const html = `
    <div class="sheet-head"><h3>${esc(o.title)}</h3><button class="x" data-act="close-sheet" aria-label="閉じる">×</button></div>
    ${o.rows.map(r => `<div class="omk-row">
      <div class="row"><button class="btn s sm" data-act="say" data-text="${esc(r.en)}" data-sp="mio">🔊</button><b class="en" lang="en" style="font-size:18px">${esc(r.en)}</b><span class="cnt">${r.pattern}</span></div>
      <div class="omk-parts">${r.parts.map(([w, role, ja]) => `<div class="omk-part ${role} ${(r.pattern === 'SVOC' && (role === 'O' || role === 'C')) || (r.pattern === 'SVC' && (role === 'S' || role === 'C')) ? 'eq' : ''}"><span class="lab">${role}</span><b class="en">${esc(w)}</b><small>${esc(ja)}</small></div>`).join('')}</div>
      <div class="sub">${esc(r.note)}</div></div>`).join('')}
    <p class="sub">点線で囲んだ二つが「イコール」の関係。${esc(o.link)}</p>
    <div class="sheet-foot">
      <button class="btn s" data-act="help-resume" data-i="${Math.max(0, i - 1)}">⏮ 前の台詞から聞き直す</button>
      <button class="btn p" data-act="help-resume" data-i="${i}">▶ この台詞から聞く</button>
    </div>`;
  openSheet(html);
}

function itemStatusHTML(id) {
  const it = S.get().items[id];
  if (D.items[id]?.preKnown) return '<span class="sub">前に習った表現として扱っています。</span>';
  if (!it?.introDay) return '<span class="sub">まだ聞いていません。</span>';
  return `<span class="sub">はじめて聞いた日：${S.dayLabel(it.introDay)}　次の出番：${it.due != null ? S.dayLabel(it.due) : '—'}<br>
    聞いた ${it.heard} 回・ヒントを開いた ${it.hinted} 回・参加で使った ${it.used} 回・別場面で意味がとれた ${it.ctxOk} 回</span>`;
}
function openItem(id) {
  const it = D.items[id]; if (!it) return;
  const wasPlaying = EV && player.playing;
  if (wasPlaying) { player.stop(); EV.phase = 'idle'; renderCtrl(); }
  const g = it.grammar && D.grammar[it.grammar];
  const apps = D.appear[id] || [];
  const html = `
    <div class="sheet-head"><h3><span class="en" style="font-size:22px">${esc(it.label)}</span><br><span class="sub">${esc(it.ja)}</span></h3><button class="x" data-act="close-sheet" aria-label="閉じる">×</button></div>
    ${it.canDo ? `<div class="box"><h4>会話でできること</h4>${esc(it.canDo)}</div>` : ''}
    ${g ? `<div class="box"><h4>学校の文法</h4>${esc(g.label)}（中${g.grade}ごろ）・${esc(D.canDo[g.canDo]?.label || '')}</div>` : ''}
    ${it.prereq?.length ? `<div class="box"><h4>前提になる表現</h4><div class="chips">${it.prereq.map(p => `<button class="chip known" data-act="item" data-item="${p}"><span class="en">${esc(D.items[p]?.label)}</span></button>`).join('')}</div></div>` : ''}
    <div class="box"><h4>出てくる会話</h4>${apps.length ? apps.map(a => `<div class="app-line">
      <button class="btn s sm" data-act="say" data-text="${esc(a.line.en)}" data-sp="${a.line.speaker}" aria-label="聞く">🔊</button>
      <span class="en" lang="en">${esc(a.line.en)}</span>
      <button class="btn s sm" data-act="goto-line" data-ep="${a.ep.id}" data-line="${a.line.id}">${esc(a.ep.title)} <span class="sub">${KIND_JA[a.kind]}</span></button></div>`).join('') : '<span class="sub">まだ収録した会話はありません。</span>'}</div>
    <div class="box"><h4>あなたの記録</h4>${itemStatusHTML(id)}</div>
    <div class="sheet-foot"><button class="btn s" data-go="#/map">マップで見る</button><button class="btn p" data-act="close-sheet">${EV ? '会話にもどる' : '閉じる'}</button></div>`;
  openSheet(html);
}

// ---------------------------------------------------------------- マップ
function renderMap(tab) {
  setCtrlVisible(false);
  const count = id => (D.appear[id] || []).length;
  const itemsOfG = gid => D.map.items.filter(i => i.grammar === gid);
  const itemBtn = i => `<button class="it-btn" data-act="item" data-item="${i.id}"><span class="en">${esc(i.label)}</span> <span class="sub">${esc(i.ja)}</span>
    ${i.canDo ? `<div class="sub">→ ${esc(i.canDo)}</div>` : ''}
    <span class="cnt ${count(i.id) ? 'has' : ''}">${i.planned ? '未収録（予定）' : count(i.id) ? `${new Set(D.appear[i.id].map(a => a.ep.id)).size}会話` : '未収録'}</span></button>`;
  const gRow = g => {
    const its = itemsOfG(g.id);
    const n = its.reduce((s, i) => s + count(i.id), 0);
    return `<details class="g-row" ${n ? 'open' : ''}><summary><b>${esc(g.label)}</b><span class="sub">中${g.grade}</span><span class="cnt ${n ? 'has' : ''}">${n ? '収録あり' : '未収録'}</span></summary>
      ${its.map(itemBtn).join('')}
      ${g.idea ? `<div class="idea">ギターの連作での出番（予定）：${esc(g.idea)}</div>` : ''}</details>`;
  };
  let body = '';
  if (tab === 'grammar') {
    body = [1, 2, 3].map(gr => `<h2>中学${gr}年ごろ</h2>${D.map.grammar.filter(g => g.grade === gr).map(gRow).join('')}`).join('');
    const loose = D.map.items.filter(i => !i.grammar);
    body += `<h2>決まり文句</h2><div class="g-row">${loose.map(itemBtn).join('')}</div>`;
  } else {
    body = D.map.canDo.map(c => {
      const gs = D.map.grammar.filter(g => g.canDo === c.id);
      const its = gs.flatMap(g => itemsOfG(g.id).filter(i => i.canDo));
      return `<h2>${esc(c.label)}</h2><div class="g-row">
        <div class="sub">ギターの連作では：${esc(c.guitar)}</div>
        ${its.length ? its.map(itemBtn).join('') : '<div class="idea">まだ収録した会話はありません</div>'}
        <div class="idea">学校の文法：${gs.map(g => esc(g.label)).join('、')}</div></div>`;
    }).join('');
  }
  view.innerHTML = `<h1>学習マップ</h1>
    <p class="sub">中学校の英語の範囲（学習指導要領の文法事項）と、会話でできることを結んでいます。表現を押すと、使われている会話を聞けます。</p>
    <div class="tabs" role="group"><button data-go="#/map?tab=grammar" aria-pressed="${tab === 'grammar'}">文法から</button><button data-go="#/map?tab=cando" aria-pressed="${tab !== 'grammar'}">できることから</button></div>
    ${body}`;
}

// ---------------------------------------------------------------- 記録・設定
function renderLog() {
  setCtrlVisible(false);
  const st = S.get();
  const lv = S.level(D.chat.levels);
  const tracked = D.map.items.filter(i => !i.preKnown && !i.planned && D.appear[i.id]);
  const seg = (key, opts) => `<span class="seg">${opts.map(([v, l]) => `<button data-act="setting" data-key="${key}" data-val="${v}" aria-pressed="${String(st.settings[key]) === String(v)}">${l}</button>`).join('')}</span>`;
  view.innerHTML = `<h1>記録</h1>
    <p class="sub">「聞いた」「ヒントで分かった」「別の場面で分かった」は別々に数えています。再生しただけの回は視聴の記録です。</p>
    <div class="card" style="overflow-x:auto"><table class="log">
      <tr><th>表現</th><th>聞いた</th><th>ヒント</th><th>参加で使った</th><th>別場面で分かった</th><th>次の出番</th></tr>
      ${tracked.map(i => { const r = st.items[i.id]; return `<tr><td><button class="mk" data-act="item" data-item="${i.id}"><span class="en">${esc(i.label)}</span></button></td>
        <td>${r?.heard || 0}</td><td>${r?.hinted || 0}</td><td>${r?.used || 0}</td><td>${r?.ctxOk || 0}</td><td>${r?.due != null ? S.dayLabel(r.due) : '—'}</td></tr>`; }).join('')}
    </table></div>
    <h2>会話</h2>
    <div class="card"><table class="log"><tr><th>会話</th><th>聞いた回数</th><th>参加</th><th>確かめ</th></tr>
      ${D.episodes.map(e => { const r = st.episodes[e.id]; return `<tr><td>${esc(e.title)}</td><td>${r?.listens || 0}</td><td>${r?.interact ? (r.interact.target ? '✓' : '△') : '—'}</td><td>${r?.checks?.length ? (r.checks.some(c => c.ok) ? '◎' : '△') : '—'}</td></tr>`; }).join('')}
    </table></div>
    <h2>ミオ</h2>
    <div class="card"><b>${esc(D.chat.levels[lv].label)}</b> <span class="hearts">${'♥'.repeat(lv + 1)}${'♡'.repeat(D.chat.levels.length - lv - 1)}</span>
      <div class="sub">小窓での短い会話が一往復成立するたびに近づきます（ヒントを使ってもOK。同じ音声を何度聞いても変わりません）。</div></div>
    <h2>設定</h2>
    <div class="card">
      <div class="set-row">字幕 ${seg('subs', [['en', '英語'], ['enja', '英語＋日本語'], ['none', 'なし']])}</div>
      <div class="set-row">速さ ${seg('rate', [[1, 'ふつう'], [0.8, 'ゆっくり']])}</div>
      <div class="set-row">小窓（ミオ） ${seg('window', [[true, '表示'], [false, '隠す']])}</div>
      <div class="set-row">音声 ${seg('voice', [['auto', '収録があれば収録'], ['tts', '合成音声のみ']])}</div>
      <div class="set-row"><span>この端末の英語の声</span><span class="sub">${tts.ok ? `${tts.voices.length} 種類` : '合成音声が使えません'}</span></div>
      <div class="set-row"><span>声を試す</span><span class="row">${Object.entries(D.catalog.characters).map(([k, c]) => `<button class="btn s sm" data-act="say" data-text="Hi, I'm ${esc(c.en)}." data-sp="${k}">${esc(c.name)}</button>`).join('')}</span></div>
    </div>
    <h2>試作用</h2>
    <div class="card">
      <div class="set-row"><span>日付を進める（次の利用日の再登場・誘いを試す）<br><span class="sub">いま：${st.dayOffset || 0} 日進めている</span></span>
        <span class="row"><button class="btn s sm" data-act="day" data-n="1">＋1日</button><button class="btn s sm" data-act="day" data-n="${-(st.dayOffset || 0)}">戻す</button></span></div>
      <div class="set-row"><span>記録をすべて消す</span><button class="btn s sm" data-act="reset" style="color:var(--ng)">消す</button></div>
      ${S.storageAvailable() ? '' : '<p class="sub" style="color:var(--ng)">この端末では記録を保存できません（プライベートブラウズなど）。</p>'}
    </div>`;
}

// ---------------------------------------------------------------- 小窓（ミオ）
const MIO = { open: false, face: 'idle', talking: false, talk: null, log: [], showJa: false, hinted: false, done: false, busy: false, bubble: null, bubbleTimer: null };

function availableTalks() {
  return D.chat.talks.filter(t => S.talkAvailable(t, D.chat.levels)).sort((a, b) => (b.initiative ? 1 : 0) - (a.initiative ? 1 : 0) || b.priority - a.priority);
}
function mioFace(face, talking = false) {
  MIO.face = face; MIO.talking = talking;
  const f = $('#mio .mio-face'), p = $('#mio .pic');
  if (f) { f.innerHTML = mioSVG(face) + (f.querySelector('.mio-badge')?.outerHTML || ''); f.classList.toggle('talking', talking); }
  if (p) { p.innerHTML = mioSVG(face); p.classList.toggle('talking', talking); }
}
function renderMio() {
  const root = $('#mio');
  if (!D.chat || !S.get().settings.window) { root.hidden = true; return; }
  root.hidden = false;
  const lv = S.level(D.chat.levels);
  const ini = availableTalks().filter(t => t.initiative);
  if (!MIO.open) {
    root.innerHTML = `${MIO.bubble ? `<button class="mio-bubble en" data-act="mio-open" lang="en">${esc(MIO.bubble)}</button>` : ''}
      <button class="mio-face ${MIO.talking ? 'talking' : ''}" data-act="mio-open" aria-label="ミオの小窓を開く${ini.length ? '（話しかけたそう）' : ''}">${mioSVG(MIO.face)}${ini.length ? '<span class="mio-badge">!</span>' : ''}</button>`;
    return;
  }
  const t = MIO.talk;
  root.innerHTML = `<div class="mio-panel" role="dialog" aria-label="ミオ">
    <div class="head"><div class="pic ${MIO.talking ? 'talking' : ''}">${mioSVG(MIO.face)}</div>
      <div style="flex:1"><div class="name">ミオ <span class="en sub">Mio</span></div>
      <div class="hearts" aria-label="なかよし度">${'♥'.repeat(lv + 1)}${'♡'.repeat(D.chat.levels.length - lv - 1)}</div>
      <div class="sub">${esc(D.chat.levels[lv].label)}</div></div>
      <button class="x" data-act="mio-close" aria-label="小窓を閉じる">×</button></div>
    <div class="mio-log">${MIO.log.map(b => `<div class="b ${b.me ? 'me' : 'her'}"><span class="en" lang="en">${esc(b.en)}</span>${b.me || MIO.showJa || b.showJa ? `<small>${esc(b.ja)}</small>` : ''}</div>`).join('') || '<div class="sub" style="padding:6px">今は話すことがないみたい。会話を聞いたあとにまた来てみよう。</div>'}</div>
    ${t && !MIO.done && !MIO.busy ? `<div class="mio-opts">${t.options.map((o, i) => `<button data-act="mio-pick" data-i="${i}"><span class="en" lang="en">${esc(o.en)}</span>${MIO.showJa ? `<small>${esc(o.ja)}</small>` : ''}</button>`).join('')}</div>
      <div class="mio-tools"><button class="btn s sm" data-act="mio-ja">${MIO.showJa ? '訳を隠す' : '訳'}</button><button class="btn s sm" data-act="mio-help">わからない</button><button class="btn s sm" data-act="mio-again">🔊 もう一回</button></div>` : ''}
    ${MIO.done ? `<div class="mio-tools">${availableTalks().length ? '<button class="btn sm" data-act="mio-next">もう少し話す</button>' : ''}<button class="btn s sm" data-act="mio-close">またね</button></div>` : ''}
  </div>`;
  const lg = $('.mio-log', root); if (lg) lg.scrollTop = lg.scrollHeight;
}
function mioBubble(text, ms = 5000) {
  MIO.bubble = text;
  clearTimeout(MIO.bubbleTimer);
  MIO.bubbleTimer = setTimeout(() => { MIO.bubble = null; if (!MIO.open) renderMio(); }, ms);
  renderMio();
}
function homeGreeting() {
  const st = S.get();
  const ini = availableTalks().filter(t => t.initiative);
  if (ini.length) { mioFace(ini[0].say.face || 'talk'); mioBubble(ini[0].say.en.split(/(?<=[!?.])\s/)[0], 7000); return; }
  const lv = S.level(D.chat.levels);
  if (st.aff.greetedDay !== S.today()) {
    const g = [...D.chat.greetings].reverse().find(x => lv >= x.minLevel);
    if (g) { st.aff.greetedDay = S.today(); S.save(); mioFace(g.face || 'smile'); mioBubble(g.en); }
  }
}
async function mioStartTalk() {
  const t = availableTalks()[0];
  MIO.talk = t || null; MIO.done = false; MIO.hinted = false;
  if (!t) { renderMio(); return; }
  MIO.log.push({ en: t.say.en, ja: t.say.ja, me: false });
  MIO.busy = true;
  mioFace(t.say.face === 'talk' ? 'talk' : t.say.face, true);
  renderMio();
  await player.say(t.say.en, 'mio');
  MIO.busy = false;
  mioFace(t.say.face || 'idle');
  renderMio();
}
async function mioPick(i) {
  const t = MIO.talk; const o = t.options[i];
  MIO.busy = true;
  MIO.log.push({ en: o.en, ja: o.ja, me: true });
  mioFace('listen'); renderMio();
  await player.say(o.en, 'you');
  // 相手が反応した時点で一往復の成立とする（音声の途中で閉じても数える）
  const gained = S.completeTalk(t, o, MIO.hinted);
  MIO.log.push({ en: o.reply.en, ja: o.reply.ja, me: false, showJa: MIO.hinted });
  mioFace(o.reply.face || 'smile', true); renderMio();
  await player.say(o.reply.en, 'mio');
  mioFace(o.reply.face || 'smile');
  MIO.busy = false; MIO.done = true;
  renderMio();
  if (gained) toast(`ミオと少し仲良くなった ♥`);
}

function toast(msg) {
  const n = document.createElement('div');
  n.className = 'toast'; n.textContent = msg; n.setAttribute('role', 'status');
  document.body.appendChild(n);
  setTimeout(() => n.remove(), 2200);
}

// ---------------------------------------------------------------- クリック
function onClick(ev) {
  const el = ev.target.closest('[data-go],[data-act]');
  if (!el) return;
  if (el.dataset.go) { ev.preventDefault(); if (location.hash === el.dataset.go) route(); else location.hash = el.dataset.go; return; }
  const a = el.dataset.act;
  const d = el.dataset;
  sfx.unlock();
  const act = ACTIONS[a];
  if (act) { ev.preventDefault(); act(d, el, ev); }
}
const ACTIONS = {
  'open-ep': d => { if (S.unlocked(D.epById[d.ep]).ok) location.hash = '#/ep/' + d.ep; else toast(S.unlocked(D.epById[d.ep]).why); },
  toggle: () => {
    if (player.playing) { player.stop(); EV.phase = 'idle'; mioFace('idle'); renderCtrl(); return; }
    if (EV.phase === 'choice') { showChoices(); return; }
    if (EV.phase === 'end') { restart(); return; }
    playFrom(EV.pos);
  },
  back1: () => { const i = Math.max(0, EV.pos - (player.playing ? 1 : 1)); if (EV.phase === 'end') EV.phase = 'idle'; playFrom(EV.mode === 'talk' && EV.choiceDone ? Math.max(i, EV.k + 1) : i); },
  rate: () => { const s = S.get().settings; s.rate = s.rate < 1 ? 1 : 0.8; S.save(); renderCtrl(); if (player.playing) playFrom(EV.pos); },
  subs: () => { const s = S.get().settings; s.subs = { en: 'enja', enja: 'none', none: 'en' }[s.subs]; S.save(); renderLines(); renderCtrl(); if (EV.phase !== 'idle') setCur(EV.pos, false); },
  'line-play': d => { closeSheet(false); const i = +d.i; player.unlock(); EV.phase = 'playing'; EV.pos = i; setCur(i); player.play(i, i, { single: true }); renderCtrl(); },
  'line-slow': d => { const i = +d.i; player.unlock(); EV.pos = i; player.play(i, i, { single: true, rate: 0.7 }); },
  'help-resume': d => { closeSheet(false); if (EV.phase === 'end') EV.phase = 'idle'; playFrom(+d.i); },
  help: d => openHelp(+d.i),
  ja: d => { EV.showJa.has(d.line) ? EV.showJa.delete(d.line) : EV.showJa.add(d.line); renderLines(); if (EV.phase === 'playing') setCur(EV.pos, false); },
  reveal: d => { EV.revealed.add(d.line); renderLines(); },
  resume: () => playFrom(EV.pos),
  'to-tts': () => { S.get().settings.voice = 'tts'; S.save(); player.load(EV.ep); playFrom(EV.pos); },
  restart: () => restart(),
  mode: d => {
    player.stop();
    EV.mode = d.mode; EV.phase = 'idle'; EV.pos = 0; EV.choiceDone = false; EV.choice = null; EV.tried = new Set();
    $$('.modebar button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === d.mode)));
    renderLines(); renderCtrl(); clearBanner(); $('#after').innerHTML = '';
    if (d.mode === 'talk') { $('.modebar')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); toast('最初から再生して、あなたの番で止まります'); }
  },
  focus: d => {
    const ids = EV.ep.lines.filter(l => Object.values(l.items || {}).some(a => a.includes(d.item))).map(l => l.id);
    if (ids.length) flashLines(ids);
  },
  prehear: d => { const p = EV.ep.preHear[+d.i]; player.unlock(); player.say(p.en, p.speaker); },
  item: d => openItem(d.item),
  say: d => { player.unlock(); player.say(d.text, d.sp); },
  'close-sheet': () => closeSheet(),
  'sheet-back': (d, el, ev) => { if (ev.target === el) closeSheet(); },
  omake: d => { closeSheet(false); openOmake(d.key, +d.i); },
  'goto-line': d => { closeSheet(false); location.hash = `#/ep/${d.ep}?line=${d.line}`; },
  pick: d => pick(+d.i),
  'hear-opt': d => { player.unlock(); player.say(EV.ep.interact.options[+d.i].en, 'you'); },
  'opt-ja': () => { EV.showOptJa = !EV.showOptJa; refreshChoices(); },
  pass: () => { S.markInteract(EV.ep, { kind: 'pass' }); finishChoice('pass'); },
  'check-open': () => renderCheck(null),
  'check-audio': () => { player.unlock(); const i = EV.ep.lines.findIndex(l => l.id === EV.ep.check.audioLine); player.play(i, i, { single: true }); },
  'check-ans': d => { const ok = +d.i === EV.ep.check.answer; S.markCheck(EV.ep, ok); renderCheck(+d.i); },
  'check-skip': () => renderCheck(-1),
  setting: d => {
    const s = S.get().settings;
    let v = d.val; if (v === 'true') v = true; else if (v === 'false') v = false; else if (!isNaN(+v) && d.key === 'rate') v = +v;
    s[d.key] = v; S.save(); renderLog(); renderMio();
  },
  day: d => { S.advanceDay(+d.n); MIO.talk = null; MIO.log = []; MIO.done = false; renderLog(); renderMio(); toast(+d.n > 0 ? '次の日になりました（試作用）' : '日付を戻しました'); },
  reset: () => { if (confirm('記録をすべて消しますか？')) { S.reset(); MIO.log = []; MIO.talk = null; renderLog(); renderMio(); toast('記録を消しました'); } },
  'mio-open': () => {
    if (EV && player.playing) { player.stop(); EV.phase = 'idle'; renderCtrl(); }
    MIO.open = true; MIO.bubble = null;
    player.unlock();
    if (!MIO.talk || MIO.done) { if (availableTalks().length) mioStartTalk(); else renderMio(); }
    else renderMio();
  },
  'mio-close': () => { player.stop(); MIO.open = false; MIO.busy = false; if (MIO.done) { MIO.talk = null; MIO.log = []; } mioFace('idle'); renderMio(); },
  'mio-pick': d => mioPick(+d.i),
  'mio-ja': () => { MIO.showJa = !MIO.showJa; renderMio(); },
  'mio-help': () => { MIO.hinted = true; MIO.showJa = true; renderMio(); },
  'mio-again': () => { const last = [...MIO.log].reverse().find(b => !b.me); if (last) { player.unlock(); player.say(last.en, 'mio'); } },
  'mio-next': () => { MIO.log = []; mioStartTalk(); }
};
function restart() {
  if (EV.mode === 'talk') { EV.choiceDone = false; EV.choice = null; EV.tried = new Set(); renderLines(); }
  S.startSession(EV.ep);
  playFrom(0);
}

boot();
