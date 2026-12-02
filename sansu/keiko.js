// さんすう：今日の稽古・えらんで練習の画面
// index.html の本体と bonus.js のあとに読み込む（$, esc, G, MODS, S, TIER, setMode, sfx, tone, fx, toast, touchDay, rec, bn* などを使う）。
// 流れ：ホーム → セット → 結果画面（主ボタンは「もう1セット」、「終える」も常に出す）。
// - 今日の稽古：engine.js の pickSkill で技能を混ぜて出す（60秒／10問）
// - えらんで練習：技能を1つ固定（60秒／10問／20問）。★の判定にも入る

let KS = null, KT = null, KLOCK = false, KLAST = {};
const KGRADE = { 小: ["小1〜3", "小4", "小5〜6"], 中: ["中1", "中2", "中3"] };
const kStars = starStr;
const kNorm = v => String(v).replace(/[０-９．／－−]/g, c => ({ "．": ".", "／": "/", "－": "-", "−": "-" })[c] || String.fromCharCode(c.charCodeAt(0) - 65248));
const kVal = s => { s = kNorm(s); const m = s.match(/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/); if (m) return +m[2] ? m[1] / m[2] : NaN; return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN };
const kShow = s => s.replace(/-/g, "−");
const kLabel = sk => sk.gen ? sk.name : sk.name + " Lv" + sk.L;
const kBestKey = (fix, len) => fix ? "fix|" + fix + "|" + len : TIER + "|" + len;
const kLenName = len => len === 60 ? "60秒" : len + "問";
const kBestText = (b, len) => b ? (len === 60 ? `自己ベスト ${b.ok}問` : `自己ベスト ${b.sec}秒`) : "自己ベストはまだありません";

function kStop() { if (KT) { clearInterval(KT); KT = null } KS = null; KLOCK = false; document.body.classList.remove("kplaying") }

// 次の★まで何が足りないか（結果画面とホームで使う）
function kNeed(id) {
  const r = V4.skills[id] || { n: 0, hist: [] }, sk = SK[id], c = starCalc(id), st = r.star || 0;
  if (st >= 5) return "身についています";
  if (st === 0) return `★1まで あと${Math.max(1, 10 - (r.n || 0))}問`;
  if (st === 1) return c.n < 10 ? `★2の判定まで あと${10 - c.n}問` : `★2まで 正答率${Math.round(c.acc * 100)}% → 80%`;
  if (st <= 3) {
    const acc = st === 2 ? .9 : .95, tg = st === 2 ? sk.tgt * 2 : sk.tgt;
    if (c.n < 20) return `★${st + 1}の判定まで あと${20 - c.n}問`;
    if (c.acc < acc) return `★${st + 1}まで 正答率${Math.round(c.acc * 100)}% → ${acc * 100}%`;
    return `★${st + 1}まで タイム${isFinite(c.med) ? c.med.toFixed(1) : "−"}秒 → ${tg}秒`;
  }
  return r.due ? `★5まで 間隔をあけた復習（次は ${r.due.slice(5).replace("-", "/")}〜）に${3 - (r.box || 0)}回正解` : "★5まで 復習に3回正解";
}

// 技能マップ（押すと「えらんで練習」）。detail=true なら次の★までの条件も出す
function kMapHtml(detail) {
  const cell = (sk, sub) => {
    const r = V4.skills[sk.id] || {}, op = unlocked(sk);
    return `<button class="kcell${op ? "" : " off"}" data-fix="${sk.id}" title="${esc(op ? kNeed(sk.id) : "前の技能が★2になると、今日の稽古にも出るようになります")}">${sub} <i>${kStars(r.star || 0)}</i>${r.rusty ? " 🟤" : ""}<small>${detail ? esc(op ? kNeed(sk.id) : "まだ稽古には出ません") : sub2(sk)}</small></button>`;
  };
  const sub2 = sk => sk.gen ? "" : KGRADE[sk.tier][sk.L - 1] + "の内容";
  let h = "";
  if (TIER === "小") h += KISO_CHAINS.map((cn, ci) => `<div class="krow"><b>計算の基礎：${cn}</b>${SKILLS.filter(s => s.gen && s.chain === ci).map(s => cell(s, esc(s.name))).join("")}</div>`).join("");
  h += MODS.filter(m => m[4] === TIER).map(m => `<div class="krow"><b>${esc(m[1])}</b>${[1, 2, 3].map(L => cell(SK[skId(m[0], L)], "Lv" + L)).join("")}</div>`).join("");
  return h;
}
function kMapWire() { document.querySelectorAll("[data-fix]").forEach(b => b.onclick = () => kFixAsk(b.dataset.fix)) }

// えらんで練習：長さを選んで開始
function kFixAsk(id) {
  const sk = SK[id], lens = [60, 10, 20];
  bnModal(`<div class="meta"><span>🎯 えらんで練習</span><span>${kStars(starOf(id))}</span></div>
<p style="font-size:18px;font-weight:700;margin:8px 0 2px">${esc(kLabel(sk))}</p><p class="knote" style="margin-top:0">${esc(kNeed(id))}${SLOW.has(id) ? "・問題文が長めの技能です" : ""}</p>
<div class="row" style="margin-top:10px">${lens.map(l => `<button class="${V4.opt.fixLen === l ? "p" : "s"}" data-len="${l}" style="flex:1">${kLenName(l)}</button>`).join("")}</div>
<p class="knote">${lens.map(l => kLenName(l) + "：" + kBestText(V4.best[kBestKey(id, l)], l).replace("自己ベスト", "").replace("はまだありません", "記録なし")).join(" ・ ")}</p>
<button class="s" id="kFx" style="width:100%;margin-top:10px">とじる</button>`);
  document.querySelectorAll("#bnModal [data-len]").forEach(b => b.onclick = () => { V4.opt.fixLen = +b.dataset.len; v4save(); bnClose(); kStart({ fix: id }) });
  $("kFx").onclick = bnClose;
}

// 週の記録：直近7日の問題数と、1問あたりの平均タイム（先週と比べる）
function kWeekHtml() {
  const day = o => { const d = new Date(); d.setDate(d.getDate() - o); return d.toLocaleDateString("sv-SE") };
  const days = [6, 5, 4, 3, 2, 1, 0].map(o => { const k = day(o), r = V4.days[k] || { q: 0, ms: 0, sets: 0 }; return { k, ...r } });
  const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
  const prev = [13, 12, 11, 10, 9, 8, 7].map(o => V4.days[day(o)] || { q: 0, ms: 0 });
  const q = sum(days, d => d.q), ms = sum(days, d => d.ms), pq = sum(prev, d => d.q), pms = sum(prev, d => d.ms);
  const avg = q ? ms / q / 1000 : 0, pavg = pq ? pms / pq / 1000 : 0, max = Math.max(10, ...days.map(d => d.q));
  const W = "日月火水木金土";
  return `<div class="kweek"><div class="meta"><span>📈 この1週間</span><span>${q}問${avg ? ` ・ 1問 ${avg.toFixed(1)}秒` : ""}${avg && pavg ? `（先週 ${pavg.toFixed(1)}秒${avg < pavg ? " ↑速くなった" : ""}）` : ""}</span></div>
<div class="kbars">${days.map((d, i) => `<div title="${d.k}: ${d.q}問 ${d.sets || 0}セット"><i style="height:${Math.round(d.q / max * 100)}%"${(d.sets || 0) >= V4.opt.goal ? ' class="gd"' : ""}></i><small>${i === 6 ? "今日" : W[new Date(d.k + "T12:00:00").getDay()]}</small></div>`).join("")}</div></div>`;
}

function kHome() {
  kStop();
  const tot = starTotal(), rk = rankOf(tot), d = V4.days[today()] || { sets: 0 }, g = V4.opt.goal, len = V4.opt.setLen, b = V4.best[kBestKey(null, len)];
  const live = typeof streakLive === "function" && streakLive();
  const gauge = rk.next ? (tot - rk.lo) / (rk.hi - rk.lo) * 100 : 100;
  $("keiko").innerHTML = `<div class="kgrid"><div class="kmain">
<div class="meta"><span>今日の稽古 ・ ${TIER}学生の範囲</span><span>🔥 ${live ? DY.days : 0}日連続</span></div>
<div class="krank"><b><img class="krk" src="${rankImg(rk.i)}" alt="" onerror="this.remove()">${rk.name}</b><span>★${tot}${rk.next ? ` ・ ${rk.next}まで★あと${rk.need}個` : " ・ 最高位"}${rk.i > 0 ? ` <button class="klink" id="kCert">証</button>` : ""}</span></div>
<div class="bar"><i style="width:${gauge}%"></i></div>
<div class="meta" style="margin-top:10px"><span>今日のノルマ ${Math.min(d.sets, g)}/${g}セット${d.sets >= g ? " ✓ 達成!" : ""}</span><span>${kBestText(b, len)}</span></div>
<div class="bar"><i style="width:${Math.min(100, d.sets / g * 100)}%"></i></div>
<div class="row" style="margin-top:14px"><button class="${len === 60 ? "p" : "s"}" id="kL60" style="flex:1">60秒で何問?</button><button class="${len === 10 ? "p" : "s"}" id="kL10" style="flex:1">10問で何秒?</button></div>
<button class="p kgo" id="kGo">稽古を始める</button>
${bnHomeHtml()}
${kWeekHtml()}
<p class="knote" style="margin-top:8px">いま育てている技能を中心に、復習とつぎの技能を少しずつ混ぜて出します。セット中はヒントも解説も出しません（結果画面でまとめて見られます）。</p>
</div><div class="kmap"><div class="meta"><span>技能マップ（押すと、その技能だけ練習）</span></div>
${kMapHtml(false)}
<p class="knote">★は下がりません。🟤 = さびつき（しばらく正答率が落ちています。稽古で多めに出ます）</p></div></div>`;
  $("kL60").onclick = () => { V4.opt.setLen = 60; v4save(); kHome() };
  $("kL10").onclick = () => { V4.opt.setLen = 10; v4save(); kHome() };
  $("kGo").onclick = () => kStart({});
  if ($("kCert")) $("kCert").onclick = () => kCert(rk.i);
  kMapWire();
  bnHomeWire(kHome);
  bnLogin(kHome);
}

// えらんで練習の入口：技能の一覧（次の★までの条件つき）
function kPick() {
  kStop();
  $("keiko").innerHTML = `<div class="meta"><span>🎯 えらんで練習 ・ ${TIER}学生の範囲</span><span>★${starTotal()}</span></div>
<p class="knote" style="margin-top:4px">技能を1つ選んで、その技能だけを練習します。★の判定にも入ります。まだ稽古に出ていない技能も練習できます。</p>
<div class="kmap kpick">${kMapHtml(true)}</div>`;
  kMapWire();
}

function kStart(opt) {
  kStop();
  opt = opt || {};
  KLAST = opt;
  const tot = starTotal(), fix = opt.fix || null, len = fix ? V4.opt.fixLen : V4.opt.setLen;
  KS = { fix, len, i: 0, ok: 0, reaskOk: 0, combo: 0, maxc: 0, res: [], reask: [], lastTk: "", star0: {}, tot0: tot, rank0: rankOf(tot).i, t0: Date.now(), best: V4.best[kBestKey(fix, len)] };
  $("keiko").innerHTML = `<div class="kplay">
<div class="meta"><span id="kTm"></span><span id="kCb"></span></div>
<div class="bar"><i id="kBar" style="transition:none"></i></div>
<div class="meta" style="margin-top:6px"><span id="kSk"></span><span id="kBs"></span></div>
<div class="kq" id="kQ"></div>
<div class="kin" id="kIn" aria-live="polite"></div>
<div class="kfb" id="kFb" aria-live="polite"></div>
<div class="kpad">${["7", "8", "9", "⌫", "4", "5", "6", "/", "1", "2", "3", "−", "0", ".", "決定"].map(c => `<button class="${c === "決定" ? "p" : "s"}${c === "決定" ? " kok" : ""}" data-c="${c}">${c}</button>`).join("")}</div>
<div class="row" style="margin-top:10px"><button class="s" id="kQuit" style="font-size:13px">やめて結果を見る</button></div></div>`;
  document.querySelectorAll(".kpad button").forEach(b => b.onclick = () => kKey(b.dataset.c));
  $("kQuit").onclick = kEnd;
  document.body.classList.add("kplaying"); scrollTo(0, 0);
  KT = setInterval(kTick, 100);
  kNext(); kTick();
}

function kTick() {
  if (!KS) return;
  const el = (Date.now() - KS.t0) / 1000;
  if (KS.len === 60) {
    const left = Math.max(0, 60 - el);
    $("kTm").textContent = "⏱ のこり " + Math.ceil(left) + "秒";
    $("kBar").style.width = (left / 60 * 100) + "%";
    if (left <= 0) kEnd();
  } else {
    $("kTm").textContent = "⏱ " + el.toFixed(1) + "秒 ・ " + Math.min(KS.i + 1, KS.len) + "/" + KS.len + "問";
    $("kBar").style.width = (KS.i / KS.len * 100) + "%";
  }
}

function kNext() {
  if (!KS) return;
  if (KS.len !== 60 && KS.i >= KS.len) return kEnd();
  // まちがえた型は2〜4問後にもう一度
  let sk = null, want = "";
  const ri = KS.reask.findIndex(x => x.at <= KS.i);
  if (ri >= 0) { const x = KS.reask.splice(ri, 1)[0]; sk = SK[x.id]; want = x.tk }
  if (!sk) sk = KS.fix ? SK[KS.fix] : pickSkill(TIER);
  // 同じ型が続かないように。今日の稽古では短い問題を優先
  let p = null, tk = "";
  for (let t = 0; t < 30; t++) {
    p = skGen(sk); tk = typeKeyOf(sk.id, p.q);
    if (want ? tk === want : tk !== KS.lastTk && (KS.fix || p.q.length <= SHORTQ || t >= 10)) break;
  }
  if (!(sk.id in KS.star0)) KS.star0[sk.id] = starOf(sk.id);
  KS.cur = { sk, p, tk, t: Date.now(), v: "", re: !!want && tk === want };
  KS.lastTk = tk; KLOCK = false;
  $("kQ").textContent = p.q; $("kQ").className = "kq" + (p.q.length > 18 ? " long" : ""); $("kIn").textContent = ""; $("kIn").className = "kin"; $("kFb").textContent = "";
  $("kSk").textContent = kLabel(sk) + " " + kStars(starOf(sk.id));
  kInfo();
}

function kInfo() {
  $("kCb").textContent = KS.combo >= 2 ? "🔥 " + KS.combo + "コンボ" : "正解 " + KS.ok;
  const b = KS.best;
  if (!b) $("kBs").textContent = "はじめての記録";
  else if (KS.len === 60) { const n = b.ok - KS.ok + 1; $("kBs").textContent = n > 0 ? `ベストまで あと${n}問` : "自己ベスト更新中!" }
  else $("kBs").textContent = `ベスト ${b.sec}秒`;
}

function kKey(c) {
  if (!KS || KLOCK) return;
  const cur = KS.cur;
  if (c === "決定") return kSubmit(false);
  if (c === "⌫") cur.v = cur.v.slice(0, -1);
  else if (cur.v.length < 12) cur.v += (c === "−" ? "-" : c);
  $("kIn").textContent = kShow(cur.v);
  sfx("tick");
  // 正しい答えになった瞬間に次へ（決定ボタンなし）。まちがいは「決定」で確定する
  const x = kVal(cur.v);
  if (!isNaN(x) && Math.abs(x - cur.p.a) < 1e-6) kSubmit(true);
}

function kSubmit(auto) {
  if (!KS || KLOCK) return;
  const cur = KS.cur, x = kVal(cur.v);
  if (cur.v === "" || isNaN(x)) { $("kFb").textContent = "数字で入力（分数は 3/4）"; return }
  KLOCK = true;
  const ok = Math.abs(x - cur.p.a) < 1e-6, ms = Date.now() - cur.t;
  recordAnswer(cur.sk.id, ok, ms, cur.tk);
  // 苦手克服の記録は、単元のある技能だけ（計算の基礎は単元がないので入れない）
  if (!cur.sk.gen) try { rec(cur.p, cur.sk.k, cur.sk.L, ok, false) } catch (e) { }
  KS.res.push({ sk: cur.sk, p: cur.p, v: cur.v, ok, ms });
  KS.i++;
  if (ok) {
    KS.ok++; KS.combo++; KS.maxc = Math.max(KS.maxc, KS.combo);
    $("kIn").className = "kin ok";
    bnOkSound(KS.combo);
    if (cur.re) KS.reaskOk++;
    if (KS.combo % 10 === 0) { fx(16, $("kQ")); pulse($("kCb")) }
    kInfo();
    setTimeout(kNext, 300);
  } else {
    KS.combo = 0;
    $("kIn").className = "kin ng";
    $("kFb").textContent = "答え " + kShow(String(cur.p.s || cur.p.a));
    KS.reask.push({ at: KS.i + R(2, 4), id: cur.sk.id, tk: cur.tk });
    kInfo();
    setTimeout(kNext, 1000);
  }
}

function kEnd() {
  if (!KS) return;
  const s = KS; clearInterval(KT); KT = null; KS = null; KLOCK = false; document.body.classList.remove("kplaying"); scrollTo(0, 0);
  const n = s.res.length, sec = Math.round((Date.now() - s.t0) / 10) / 100, key = kBestKey(s.fix, s.len), old = V4.best[key];
  // 自己ベスト：60秒は正解数、問題数のセットは「全問正解のときの秒数」
  let nb = false;
  if (n) {
    if (s.len === 60 && (!old || s.ok > old.ok)) nb = true;
    if (s.len !== 60 && n >= s.len && s.ok === s.len && (!old || sec < old.sec)) nb = true;
    if (nb) V4.best[key] = { ok: s.ok, sec: s.len === 60 ? 60 : sec, date: today() };
    const d = dayRec(); d.sets++; d.q += n; d.ok += s.ok; d.ms += s.res.reduce((a, r) => a + r.ms, 0);
    v4save();
    for (let i = 0; i < n; i++) try { touchDay() } catch (e) { }
  }
  const tot = starTotal(), rk = rankOf(tot), d = V4.days[today()] || { sets: 0 };
  const ups = Object.keys(s.star0).filter(id => starOf(id) > s.star0[id]);
  const seen = [...new Set(s.res.map(r => r.sk.id))];
  const miss = s.res.filter(r => !r.ok);
  const rankUp = rk.i > s.rank0;
  const bn = bnAfterSet({ n, ok: s.ok, maxc: s.maxc, len: s.len, nb, ups: ups.length, rankUp, reaskOk: s.reaskOk });
  if (n && d.sets === V4.opt.goal) { HB.gd[today()] = 1; saveHB(); try { renderHab() } catch (e) { } }
  $("keiko").innerHTML = `<div class="kres">
<div class="meta"><span>結果 ・ ${s.fix ? "🎯 " + esc(kLabel(SK[s.fix])) + " ・ " : ""}${kLenName(s.len)}</span><span>今日 ${d.sets}セット目</span></div>
<div class="kbig">${s.ok}<small> / ${n}問 正解</small></div>
<div class="meta"><span>${s.len === 60 ? "60秒" : `タイム ${sec.toFixed(1)}秒`} ・ 最大 ${s.maxc}コンボ</span><span>${nb ? "🎉 自己ベスト更新!" : old ? kBestText(old, s.len) : ""}</span></div>
${!n ? `<p class="knote">1問も答えていないので、記録には入れていません。</p>` : ""}
${ups.length ? `<div class="kup">${ups.map(id => `<div>⭐ ${esc(kLabel(SK[id]))} ${kStars(s.star0[id])} → ${kStars(starOf(id))}</div>`).join("")}</div>` : ""}
${bn.total ? `<div class="kgain"><div class="meta"><span>${ico("coin")} ごほうび</span><b>+${bn.total}</b></div>${bn.lines.map(l => `<div><span>${esc(l[0])}</span><span>+${l[1]}</span></div>`).join("")}${bn.chest ? `<div class="kgchest">${ico("chest", "kico big")} 宝箱 ×${bn.chest} を手に入れた!</div>` : ""}</div>` : ""}
<div class="krank" style="margin-top:12px"><b><img class="krk" src="${rankImg(rk.i)}" alt="" onerror="this.remove()">${rk.name}</b><span>★${s.tot0}${tot > s.tot0 ? ` → ★${tot}` : ""}${rk.next ? ` ・ ${rk.next}まで★あと${rk.need}個` : ""}</span></div>
<div class="bar"><i style="width:${rk.next ? (tot - rk.lo) / (rk.hi - rk.lo) * 100 : 100}%"></i></div>
${rankUp ? `<div class="fb ok" style="display:block;text-align:center;font-size:18px"><img class="krkbig" src="${rankImg(rk.i)}" alt="" onerror="this.remove()"><br>🎉 昇段!「${rk.name}」になりました<br><button class="p" id="kCertR" style="margin-top:8px">段位の証を見る</button></div>` : ""}
<div class="meta" style="margin-top:12px"><span>このセットで出た技能（次の★まで）</span></div>
${seen.map(id => `<div class="kneed"><b>${esc(kLabel(SK[id]))}</b> <i>${kStars(starOf(id))}</i><span>${esc(kNeed(id))}</span></div>`).join("")}
${miss.length ? `<div class="meta" style="margin-top:12px"><span>まちがえた問題（押すと解説）</span></div>${miss.map(r => `<details class="kmiss"><summary>${esc(r.p.q)}　<span class="ng">あなた ${esc(kShow(r.v))}</span> → 答え ${esc(kShow(String(r.p.s || r.p.a)))}</summary>
<div class="hint" style="display:block">ヒント: ${esc(r.p.h || "")}</div><div style="white-space:pre-line;font-size:14px;margin-top:6px">考え方: ${esc(r.p.e || "")}</div>
${r.sk.gen ? `<button class="s" data-fix2="${r.sk.id}" style="margin-top:8px;font-size:13px">この技能だけ練習する</button>` : `<button class="s" data-k="${r.sk.k}" data-l="${r.sk.L}" style="margin-top:8px;font-size:13px">じっくり学ぶ（ミニ授業）</button>`}</details>`).join("")}` : n ? `<p class="knote" style="margin-top:12px">まちがいなし。お見事です。</p>` : ""}
${d.sets && d.sets % 5 === 0 ? `<p class="knote">今日は${d.sets}セット。ここで一息いれても大丈夫ですよ。</p>` : d.sets === V4.opt.goal ? `<p class="knote">🎯 今日のノルマ達成! この先はおまけです。</p>` : ""}
<div class="row" style="margin-top:14px"><button class="p" id="kAg" style="flex:2">もう1セット</button><button class="s" id="kFin" style="flex:1">終える</button></div>${V4.chest > 0 ? `<button class="s" id="kChest" style="width:100%;margin-top:8px">${ico("chest")} 宝箱を開ける（${V4.chest}）</button>` : ""}</div>`;
  LearningUI.rows($("keiko").querySelector(".kres"), s.res.map(r => ({p:r.p,k:r.sk.k,L:r.sk.L,label:kLabel(r.sk),answer:r.v,status:"answered",revealed:true,hints:[]})));
  $("kAg").onclick = () => kStart(KLAST); $("kFin").onclick = () => s.fix ? kPick() : kHome();
  if ($("kChest")) $("kChest").onclick = () => bnOpenChest(() => { if ($("kChest")) { if (V4.chest > 0) $("kChest").innerHTML = `${ico("chest")} 宝箱を開ける（${V4.chest}）`; else $("kChest").remove() } });
  if ($("kCertR")) $("kCertR").onclick = () => kCert(rk.i);
  document.querySelectorAll(".kmiss [data-k]").forEach(b => b.onclick = () => { cur = b.dataset.k; S[cur].L = +b.dataset.l; S[cur].st = 0; save(); setMode("L") });
  document.querySelectorAll(".kmiss [data-fix2]").forEach(b => b.onclick = () => kFixAsk(b.dataset.fix2));
  if (nb || ups.length) { sfx("level"); fx(nb ? 30 : 18, $("keiko")) } else sfx("ok");
  if (rankUp) { sfx("jingle"); toast("🎉 " + rk.name + "に昇段!") }
  bn.mis.forEach(() => toast("✅ お題クリア"));
  if (rankUp) { V4.cert = V4.cert || {}; V4.cert[rk.i] = today(); v4save() }
}

// 段位の証：画像として保存できる
function kCert(ri) {
  const rk = RANKS[ri], date = (V4.cert && V4.cert[ri]) || today(), tot = starTotal();
  bnModal(`<canvas id="kCv" width="1600" height="1120" style="width:100%;height:auto;border-radius:8px"></canvas>
<div class="row" style="margin-top:10px"><a class="kdl" id="kDl" download="sansu-dan-${ri}.png">画像として保存</a><button class="s" id="kCx" style="flex:1">とじる</button></div>`);
  $("kCx").onclick = bnClose;
  const cv = $("kCv"), c = cv.getContext("2d"), acc = getComputedStyle(document.documentElement).getPropertyValue("--acc").trim() || "#2f6f5e";
  const load = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src });
  Promise.all([load("assets/cert-frame.jpg"), load(rankImg(ri))]).then(([frame, badge]) => {
    if (!$("kCv")) return;
    c.save(); c.scale(2, 2);
    if (frame) c.drawImage(frame, 0, 0, 800, 560);
    else { c.fillStyle = "#fbf7ec"; c.fillRect(0, 0, 800, 560); c.strokeStyle = acc; c.lineWidth = 10; c.strokeRect(24, 24, 752, 512); c.lineWidth = 2; c.strokeRect(44, 44, 712, 472) }
    c.fillStyle = "#23262b"; c.textAlign = "center";
    const F = (s, w) => (w || "") + " " + s + "px 'Hiragino Mincho ProN','Yu Mincho','Noto Serif JP',serif";
    c.font = F(40, "bold"); c.fillText("段 位 認 定 証", 400, 118);
    // 段位章と段位名をひとまとまりにして中央へ
    c.fillStyle = acc; c.font = F(104, "bold");
    const tw = c.measureText(rk[1]).width, gw = badge ? 120 + 24 + tw : tw, x0 = 400 - gw / 2;
    if (badge) c.drawImage(badge, x0, 172, 120, 120);
    c.textAlign = "left"; c.fillText(rk[1], badge ? x0 + 144 : x0, 270); c.textAlign = "center";
    c.fillStyle = "#23262b"; c.font = F(26); c.fillText("あなたは計算の稽古を積み重ね", 400, 360); c.fillText(`★${Math.max(tot, rk[0])}を集め、上記の段位に達したことを認めます`, 400, 400);
    c.font = F(22); c.fillText(date.replace(/-/g, " . ") + "　　考える算数 稽古場", 400, 466);
    c.restore();
    try { $("kDl").href = cv.toDataURL("image/png") } catch (e) { $("kDl").remove() }
  });
}

document.addEventListener("keydown", e => {
  if (!KS || e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  const k = e.key;
  if (/^[0-9]$/.test(k) || k === "." || k === "/") { kKey(k); e.preventDefault() }
  else if (k === "-" || k === "−") { kKey("−"); e.preventDefault() }
  else if (k === "Backspace") { kKey("⌫"); e.preventDefault() }
  else if (k === "Enter") { kKey("決定"); e.preventDefault() }
});

// 開いたら「今日の稽古」から（学習モードの入力欄へのフォーカスで下にずれた位置も戻す）
setMode("K"); scrollTo(0, 0);

// ===== 記録の書き出し・読み込み（端末を変えても続けられるように） =====
// さんすうが使う保存名だけを1つの JSON ファイルにまとめる（ほかの作品の記録は入れない）
const SANSU_KEYS = ["sansu.v4", "sansu3", "sansu.weak", "sansu_rev3", "sansu_tier", "sansu_day", "sansu.habit", "sansu.check", "sansu.app", "sansu.drillBest", "sansu.sound", "sansu.learning"];
$("exB").onclick = () => {
  const data = { app: "sansu", ver: 4, date: new Date().toISOString(), keys: {} };
  SANSU_KEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v != null) data.keys[k] = v } catch (e) { } });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  a.download = "sansu-kiroku-" + today().replace(/-/g, "") + ".json";
  document.body.appendChild(a); a.click(); a.remove();
  $("imMsg").textContent = "書き出しました(" + a.download + ")。新しい端末で「記録を読み込む」から選んでください。";
};
$("imB").onclick = () => $("imF").click();
$("imF").onchange = () => {
  const f = $("imF").files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    let d = null; try { d = JSON.parse(r.result) } catch (e) { }
    $("imF").value = "";
    if (!d || d.app !== "sansu" || !d.keys) { $("imMsg").textContent = "さんすうの記録ファイルではないようです。"; return }
    const tot = (() => { try { const v = JSON.parse(d.keys["sansu.v4"] || "{}"); return Object.values(v.skills || {}).reduce((a, s) => a + (s.star || 0), 0) } catch (e) { return 0 } })();
    bnModal(`<p style="font-weight:700;margin:0 0 6px">記録を読み込みますか?</p><p class="knote">${esc(String(d.date || "").slice(0, 10))} に書き出した記録(★${tot})。いまこの端末にある記録は、読み込んだ記録で置きかわります。</p>
<div class="row" style="margin-top:12px"><button class="p" id="imOk" style="flex:1">読み込む</button><button class="s" id="imNo" style="flex:1">やめる</button></div>`);
    $("imNo").onclick = bnClose;
    $("imOk").onclick = () => { V4LOCK = true; kStop(); SANSU_KEYS.forEach(k => { try { if (k in d.keys) localStorage.setItem(k, d.keys[k]); else localStorage.removeItem(k) } catch (e) { } });
      // 書き込みがブラウザに届いてから読み込み直す（すぐに reload すると古い記録が読まれることがある）
      $("imOk").disabled = true; $("imOk").textContent = "読み込み中…"; setTimeout(() => location.reload(), 400) };
  };
  r.readAsText(f);
};
