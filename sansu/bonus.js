// さんすう：ごほうび（ログインボーナス・今日のお題・宝箱・小判とショップ）
// index.html の本体のあと、keiko.js の前に読み込む。記録は sansu.v4 の中（coin, stamp, mis, chest, own, eq）。
//
// 設計書「続けたくなる仕掛けと、やらないこと」に合わせて：
// - ログインボーナスは「累計」のスタンプ。休んでもリセットしない（来ないと減るもの・罰はつくらない）
// - 小判は解いたぶんだけ増える。使い道は見た目（色・音）とお休み券だけで、★や段位は買えない
// - 宝箱の中身はランダム（ちょっとした楽しみ）。小判で宝箱は買えない

// ログインボーナス：7日で1周。7日目は小判＋宝箱。累計日数で進むので、間があいても続きから
const BN_STAMP = [10, 10, 15, 15, 20, 20, 50];
// 今日のお題：日付で3つ選ぶ。s=セットの結果、d=今日の記録
const MISSIONS = [
  { id: "combo10", t: "10コンボを出す", f: s => s.maxc >= 10 },
  { id: "ok10", t: "1セットで10問正解する", f: s => s.ok >= 10 },
  { id: "perfect", t: "5問以上、まちがい0でセットを終える", f: s => s.n >= 5 && s.ok === s.n },
  { id: "starup", t: "★を1つ上げる", f: s => s.ups > 0 },
  { id: "q30", t: "今日 合計30問解く", f: (s, d) => d.q >= 30 },
  { id: "reask", t: "まちがえた型の出し直しに正解する", f: s => s.reaskOk > 0 },
  { id: "ten", t: "10問セットを全問正解で終える", f: s => s.len === 10 && s.ok === 10 },
  { id: "best", t: "自己ベストを更新する", f: s => s.nb }
];
// 見た目のアイテム（色のテーマ・正解音）。price 0 ははじめから持っている
const ITEMS = [
  { id: "th-take", kind: "theme", name: "若竹", price: 0, l: ["#2f6f5e", "#e3f1ec"], d: ["#6cc2a8", "#22332e"] },
  { id: "th-ai", kind: "theme", name: "藍", price: 120, l: ["#2f4f8f", "#e4eaf6"], d: ["#8fb0f0", "#232b3b"] },
  { id: "th-sakura", kind: "theme", name: "桜", price: 120, l: ["#b5446e", "#f8e6ed"], d: ["#f0a0c0", "#3a2530"] },
  { id: "th-yamabuki", kind: "theme", name: "山吹", price: 180, l: ["#9a6200", "#f7ecd6"], d: ["#f0c060", "#3a3020"] },
  { id: "th-fuji", kind: "theme", name: "藤", price: 180, l: ["#6a4c9c", "#ece6f6"], d: ["#c0a8f0", "#2e2840"] },
  { id: "th-sumi", kind: "theme", name: "墨", price: 250, l: ["#3a3a3a", "#ebebeb"], d: ["#d0d0d0", "#2c2c2c"] },
  { id: "sd-suzu", kind: "snd", name: "すず", price: 0, wave: "sine", base: 784 },
  { id: "sd-mokkin", kind: "snd", name: "もっきん", price: 150, wave: "triangle", base: 523 },
  { id: "sd-pico", kind: "snd", name: "ピコピコ", price: 150, wave: "square", base: 659 },
  { id: "sd-koto", kind: "snd", name: "こと", price: 250, wave: "sawtooth", base: 587 }
];
const ITEM = Object.fromEntries(ITEMS.map(x => [x.id, x]));

// 画像（sansu/assets/。ChatGPT の画像生成で作成）。読めなかったときは絵文字に戻す
const IMG = { coin: ["assets/coin.png", "🪙"], chest: ["assets/chest-closed.png", "🎁"], chestOpen: ["assets/chest-open.png", "🎁"], stamp: ["assets/stamp.png", "🎴"] };
const ico = (k, cls) => `<img class="${cls || "kico"}" src="${IMG[k][0]}" alt="" onerror="this.replaceWith('${IMG[k][1]}')">`;
// 段位章：10級〜1級／初段〜五段／六段〜十段
const rankImg = i => i < 10 ? "assets/rank-kyu.png" : i < 15 ? "assets/rank-dan.png" : "assets/rank-kodan.png";

function bnInit() {
  const v = V4;
  if (v.coin == null) v.coin = 0;
  if (!v.stamp) v.stamp = { n: 0, last: "" };
  if (v.chest == null) v.chest = 0;
  if (!v.own) v.own = ITEMS.filter(x => !x.price).map(x => x.id);
  if (!v.eq) v.eq = { theme: "th-take", snd: "sd-suzu" };
}
function bnMis() {
  bnInit();
  const t = today();
  if (!V4.mis || V4.mis.d !== t) {
    let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const pool = MISSIONS.map(m => m.id), ids = [];
    while (ids.length < 3) { h = (h * 1103515245 + 12345) >>> 0; const i = h % pool.length; ids.push(pool.splice(i, 1)[0]) }
    V4.mis = { d: t, ids, done: [], all: false };
    v4save();
  }
  return V4.mis;
}

// 色のテーマ：--acc と --accbg をライト／ダークそれぞれ差しかえる
function bnApply() {
  bnInit();
  let st = document.getElementById("bnStyle");
  if (!st) { st = document.createElement("style"); st.id = "bnStyle"; document.head.appendChild(st) }
  const th = ITEM[V4.eq.theme] || ITEM["th-take"];
  if (th.id === "th-take") { st.textContent = ""; return }
  const L = `--acc:${th.l[0]};--accbg:${th.l[1]}`, D = `--acc:${th.d[0]};--accbg:${th.d[1]}`;
  st.textContent = `:root{${L}}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${D}}}:root[data-theme="dark"]{${D}}`;
}
// 正解音：選んだ音色で、コンボごとに半音ずつ上がる
function bnOkSound(combo, sid) {
  if (!SND) return;
  const s = ITEM[sid || V4.eq.snd] || ITEM["sd-suzu"];
  try { tone(s.base * Math.pow(2, Math.min(combo - 1, 12) / 12), 0, .12, s.wave, s.wave === "square" || s.wave === "sawtooth" ? .045 : .1) } catch (e) { }
}

function bnModal(html, onClose) {
  bnClose();
  const m = document.createElement("div");
  m.className = "kmodal"; m.id = "bnModal";
  m.innerHTML = `<div class="kbox" role="dialog" aria-modal="true">${html}</div>`;
  m.onclick = e => { if (e.target === m) { bnClose(); onClose && onClose() } };
  document.body.appendChild(m);
  return m;
}
function bnClose() { const m = document.getElementById("bnModal"); if (m) m.remove() }

// ログインボーナス：その日はじめて稽古のホームを開いたときに出す
function bnLogin(after) {
  bnInit();
  const t = today();
  if (V4.stamp.last === t) return false;
  const n = V4.stamp.n, slot = n % 7, coin = BN_STAMP[slot];
  bnModal(`<div class="meta"><span>${ico("stamp")} 来場スタンプ</span><span>通算 ${n + 1}日目</span></div>
<div class="kstamp">${BN_STAMP.map((c, i) => `<div class="${i < slot ? "got" : i === slot ? "now" : ""}"><b>${i <= slot ? ico("stamp", "kst") : i + 1}</b><small>${ico("coin")}${c}${i === 6 ? "+" + ico("chest") : ""}</small></div>`).join("")}</div>
<p style="text-align:center;margin:10px 0 4px;font-size:18px;font-weight:700">今日のごほうび ${ico("coin", "kico big")}${coin}${slot === 6 ? " ＋ " + ico("chest", "kico big") + "宝箱" : ""}</p>
<p class="knote" style="text-align:center">今日の最初のセットは、小判が2倍。<br>スタンプは休んでも消えません。来た日の分だけ進みます。</p>
<button class="p" id="bnGet" style="width:100%;margin-top:10px">受け取る</button>`);
  $("bnGet").onclick = () => {
    V4.stamp.n++; V4.stamp.last = t; V4.coin += coin; if (slot === 6) V4.chest++;
    v4save(); bnClose(); sfx("jingle"); fx(24, $("keiko")); toast("🪙 +" + coin);
    after && after();
  };
  return true;
}

// 宝箱：小判（多め・少なめ）、まだ持っていないアイテム、お休み券のどれか
function bnOpenChest(after) {
  if (!(V4.chest > 0)) return;
  V4.chest--;
  const notOwn = ITEMS.filter(x => x.price && !V4.own.includes(x.id));
  const r = Math.random();
  let msg;
  if (r < .25 && notOwn.length) { const it = notOwn[Math.floor(Math.random() * notOwn.length)]; V4.own.push(it.id); msg = `${it.kind === "theme" ? "🎨 色" : "🔔 正解音"}「${it.name}」を手に入れた!<br><small>ショップで切りかえられます</small>` }
  else if (r < .4 && HB.fr < 2) { HB.fr++; saveHB(); msg = "🎫 お休み券を1枚手に入れた!" }
  else { const c = pick([20, 20, 30, 30, 40, 50, 80, 120]); V4.coin += c; msg = `${ico("coin", "kico big")} 小判 ${c}枚!${c >= 80 ? " 大当たり!" : ""}` }
  v4save();
  // 閉じた宝箱 → 少しして開く → 中身
  bnModal(`<div class="kchest">${ico("chest", "kchestimg")}</div><p id="bnMsg" style="text-align:center;font-size:18px;font-weight:700;margin:6px 0;visibility:hidden">${msg}</p>
<button class="p" id="bnOk" style="width:100%;margin-top:10px">${V4.chest > 0 ? `つぎの宝箱も開ける(のこり${V4.chest})` : "とじる"}</button>`, after);
  sfx("tick");
  setTimeout(() => { const m = $("bnModal"), im = m && m.querySelector(".kchestimg"); if (!m) return; if (im) { im.src = IMG.chestOpen[0]; im.classList.add("open") } $("bnMsg").style.visibility = "visible"; sfx("level"); fx(30, m) }, 450);
  $("bnOk").onclick = () => { if (V4.chest > 0) bnOpenChest(after); else { bnClose(); after && after() } };
}

function bnShop(after) {
  bnInit();
  const row = x => {
    const own = V4.own.includes(x.id), eq = V4.eq[x.kind] === x.id;
    const sw = x.kind === "theme" ? `<i class="ksw" style="background:${x.l[0]}"></i>` : "🔔";
    return `<div class="kitem">${sw}<b>${x.name}</b>${eq ? `<span class="knote">使用中</span>` : own ? `<button class="s" data-eq="${x.id}">使う</button>` : `<button class="p" data-buy="${x.id}"${V4.coin < x.price ? " disabled" : ""}>${ico("coin")}${x.price}</button>`}${x.kind === "snd" ? `<button class="s" data-try="${x.id}" aria-label="試し聞き">▶</button>` : ""}</div>`;
  };
  const frCost = 150;
  bnModal(`<div class="meta"><span>🛍 ショップ</span><span>${ico("coin")} ${V4.coin}</span></div>
<p class="knote">小判は見た目とお休み券にだけ使えます。★や段位は、解いて上げるものなので売っていません。</p>
<div class="meta" style="margin-top:8px"><span>色</span></div>${ITEMS.filter(x => x.kind === "theme").map(row).join("")}
<div class="meta" style="margin-top:8px"><span>正解音（コンボで音が上がっていきます）</span></div>${ITEMS.filter(x => x.kind === "snd").map(row).join("")}
<div class="meta" style="margin-top:8px"><span>そのほか</span></div><div class="kitem">🎫<b>お休み券（いま${HB.fr}枚・最大2枚）</b><button class="p" id="bnFr"${V4.coin < frCost || HB.fr >= 2 ? " disabled" : ""}>${ico("coin")}${frCost}</button></div>
<button class="s" id="bnX" style="width:100%;margin-top:12px">とじる</button>`, after);
  const m = $("bnModal");
  m.querySelectorAll("[data-buy]").forEach(b => b.onclick = () => { const x = ITEM[b.dataset.buy]; if (V4.coin < x.price) return; V4.coin -= x.price; V4.own.push(x.id); V4.eq[x.kind] = x.id; v4save(); bnApply(); sfx("jingle"); bnShop(after) });
  m.querySelectorAll("[data-eq]").forEach(b => b.onclick = () => { const x = ITEM[b.dataset.eq]; V4.eq[x.kind] = x.id; v4save(); bnApply(); sfx("tick"); bnShop(after) });
  m.querySelectorAll("[data-try]").forEach(b => b.onclick = () => [1, 5, 8].forEach((c, i) => setTimeout(() => bnOkSound(c, b.dataset.try), i * 160)));
  $("bnFr").onclick = () => { if (V4.coin < frCost || HB.fr >= 2) return; V4.coin -= frCost; HB.fr++; saveHB(); v4save(); renderHab(); sfx("jingle"); bnShop(after) };
  $("bnX").onclick = () => { bnClose(); after && after() };
}

// ホームに出す「ごほうび」の帯
function bnHomeHtml() {
  const ms = bnMis();
  return `<div class="kbonus"><span class="kcoin">${ico("coin", "kico big")} ${V4.coin}</span>
<button class="${V4.chest > 0 ? "p" : "s"}" id="bnChest"${V4.chest > 0 ? "" : " disabled"}>${ico("chest")} 宝箱 ${V4.chest}</button>
<button class="s" id="bnShopB">🛍 ショップ</button></div>
<div class="kmis"><div class="meta"><span>今日のお題（3つクリアで${ico("chest")}）</span><span>${ico("stamp")} 通算${V4.stamp.n}日</span></div>
${ms.ids.map(id => { const m = MISSIONS.find(x => x.id === id), d = ms.done.includes(id); return `<div class="${d ? "done" : ""}">${d ? "✅" : "⬜"} ${m.t} <small>${ico("coin")}15</small></div>` }).join("")}</div>`;
}
function bnHomeWire(redraw) {
  $("bnChest").onclick = () => bnOpenChest(redraw);
  $("bnShopB").onclick = () => bnShop(redraw);
}

// セットのあとに小判・お題・宝箱を計算する。st = セットのまとめ
function bnAfterSet(st) {
  bnInit();
  const d = V4.days[today()] || { sets: 0, q: 0 }, ms = bnMis(), lines = [];
  if (!st.n) return { lines, total: 0, mis: [], chest: 0 };
  let base = st.ok;
  if (d.sets === 1) { lines.push(["今日の最初のセット（2倍）", base]); }
  lines.unshift(["正解 " + st.ok + "問", base]);
  if (st.nb) lines.push(["自己ベスト更新", 30]);
  if (st.ups) lines.push(["★アップ ×" + st.ups, 10 * st.ups]);
  if (st.rankUp) lines.push(["昇段", 100]);
  if (d.sets === V4.opt.goal) lines.push(["今日のノルマ達成", 20]);
  const newMis = [];
  for (const id of ms.ids) {
    if (ms.done.includes(id)) continue;
    const m = MISSIONS.find(x => x.id === id);
    if (m.f(st, d)) { ms.done.push(id); newMis.push(m.t); lines.push(["お題「" + m.t + "」", 15]) }
  }
  let chest = 0;
  if (!ms.all && ms.done.length >= ms.ids.length) { ms.all = true; chest++; }
  if (d.sets === V4.opt.goal) chest++; // ノルマ達成でも宝箱
  const total = lines.reduce((a, l) => a + l[1], 0);
  V4.coin += total; V4.chest += chest;
  v4save();
  return { lines, total, mis: newMis, chest };
}

bnInit(); bnApply();
