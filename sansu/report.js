// さんすう：学習レポート（直近7日のまとめ。読むだけで、記録は一切書きかえない）
// 使うグローバル：V4, SK, SKILLS, starTotal, rankOf, today, addDays（engine.js）、HB（index.html。あれば）
(function () {
  "use strict";
  if (typeof V4 === "undefined" || typeof SKILLS === "undefined") return;

  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) { if (k === "class") e.className = attrs[k]; else if (k.slice(0, 2) === "on") e[k] = attrs[k]; else e.setAttribute(k, attrs[k]) }
    kids.forEach(x => e.append(x)); return e;
  };
  const pct = (a, b) => b ? Math.round(a * 100 / b) + "%" : "―";
  const dow = d => "日月火水木金土"[new Date(d + "T12:00:00").getDay()];
  const label = id => { const s = SK[id]; return s ? s.name + (s.L ? " Lv" + s.L : "") : id };

  // 7日分を集める。a = 直近7日、b = その前の7日
  function collect() {
    const t = today(), days = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(t, -i), r = V4.days[d] || {}, all = (typeof HB !== "undefined" && HB.log && HB.log[d]) || 0;
      days.push({ d, sets: r.sets || 0, q: r.q || 0, ok: r.ok || 0, all: Math.max(all, r.q || 0) });
    }
    let prev = 0;
    for (let i = 13; i >= 7; i--) { const d = addDays(t, -i); prev += Math.max((typeof HB !== "undefined" && HB.log && HB.log[d]) || 0, (V4.days[d] || {}).q || 0) }
    const sum = k => days.reduce((a, x) => a + x[k], 0);
    // さびついた技能・苦手な型
    const rusty = SKILLS.filter(s => (V4.skills[s.id] || {}).rusty).map(s => label(s.id));
    const weak = Object.entries(V4.types || {}).filter(([, e]) => e.n >= 3 && e.miss / e.n >= .4)
      .sort((x, y) => (y[1].miss - x[1].miss) || (y[1].n - x[1].n)).slice(0, 5)
      .map(([k, e]) => ({ id: k.split("|")[0], q: (k.split("|").slice(1).join("|") || "").replace(/#/g, "○"), n: e.n, miss: e.miss }));
    const total = starTotal(), rk = rankOf(total);
    return { days, prev, all: sum("all"), q: sum("q"), ok: sum("ok"), sets: sum("sets"), active: days.filter(x => x.all > 0).length, rusty, weak, total, rk };
  }

  function advice(r) {
    if (!r.all) return "この1週間は記録がありません。まずは『今日の稽古』を1セット、60秒だけやってみましょう。";
    if (r.rusty.length) return "さびついた技能（" + r.rusty.slice(0, 2).join("・") + "）を、えらんで練習で5問ずつ解きなおすのがおすすめです。";
    if (r.weak.length) return "まちがいが多い型があります。『じっくり学ぶ → 苦手克服』で、「" + label(r.weak[0].id) + "」から取り組みましょう。";
    if (r.active < 3) return "解いた日が" + r.active + "日です。短くても、あいだをあけずに続けると定着しやすくなります。";
    return "いい調子です。★が増えてきたら、次のレベルや応用問題にも挑戦してみましょう。";
  }

  function toText(r) {
    const L = ["【さんすう 1週間のようす】" + r.days[0].d + " 〜 " + r.days[6].d,
      "解いた問題：" + r.all + "問（前の週 " + r.prev + "問）／解いた日：" + r.active + "日",
      "この1週間の稽古：" + r.sets + "セット・正答率 " + pct(r.ok, r.q) + "（" + r.ok + "/" + r.q + "）",
      "★の合計：" + r.total + "（" + r.rk.name + (r.rk.next ? "、次の" + r.rk.next + "まで★あと" + r.rk.need : "") + "）"];
    if (r.rusty.length) L.push("さびつき：" + r.rusty.join("、"));
    if (r.weak.length) { L.push("まちがいが多い型："); r.weak.forEach(w => L.push(" ・" + label(w.id) + "「" + w.q + "」 " + w.miss + "/" + w.n + "問ミス")) }
    L.push("次の一歩：" + advice(r));
    return L.join("\n");
  }

  document.head.append(h("style", {}, `
.rpov{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.5);display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:12px}
.rpov.on{display:flex}.rpbox{background:var(--card);color:var(--ink);border-radius:16px;width:100%;max-width:560px;padding:16px}
.rpbox h4{margin:14px 0 4px;font-size:14px;color:var(--sub)}.rpbox p{margin:2px 0;font-size:14px;line-height:1.6}.rpbox .big{font-size:22px;font-weight:700;color:var(--acc)}
.rpbars{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;height:84px;align-items:end;margin:6px 0 10px}.rpbars div{display:flex;flex-direction:column;justify-content:flex-end;height:100%;text-align:center;font-size:11px;color:var(--sub)}
.rpbars i{display:block;background:var(--acc);border-radius:4px 4px 0 0;min-height:2px}
.rpbox .row{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}.rpbox .row button{flex:1}
.rpbox li{font-size:13px;margin:3px 0}
@media print{body.rpprinting>*:not(#rpRoot){display:none!important}body.rpprinting #rpRoot{position:static;display:block!important;background:none;padding:0}body.rpprinting .rpbox{max-width:none;padding:0;background:#fff;color:#000}body.rpprinting .noprint{display:none!important}}`));

  const body = h("div", {}), msg = h("p", { class: "meta noprint", style: "font-size:12px;min-height:1.4em" });
  const bCp = h("button", { class: "p", type: "button" }, "コピー"), bPr = h("button", { class: "s", type: "button" }, "🖨 印刷"), bX = h("button", { class: "s", type: "button" }, "とじる");
  const root = h("div", { class: "rpov", id: "rpRoot", role: "dialog", "aria-modal": "true", "aria-label": "学習レポート" },
    h("div", { class: "rpbox" }, h("h3", { style: "margin:0" }, "📊 1週間のようす"), body, h("div", { class: "row noprint" }, bCp, bPr, bX), msg));
  let cur = null;
  function render() {
    cur = collect(); const r = cur; body.textContent = "";
    const mx = Math.max(1, ...r.days.map(x => x.all)), bars = h("div", { class: "rpbars", "aria-hidden": "true" });
    r.days.forEach(x => bars.append(h("div", { title: x.d + "：" + x.all + "問" }, h("span", {}, x.all || ""), h("i", { style: "height:" + Math.round(x.all / mx * 56) + "px" }), h("span", {}, dow(x.d)))));
    body.append(
      h("h4", {}, r.days[0].d + " 〜 " + r.days[6].d),
      h("p", {}, h("span", { class: "big" }, r.all + "問"), "　解いた日 " + r.active + "日（前の週 " + r.prev + "問）"), bars,
      h("p", {}, "この1週間の稽古：" + r.sets + "セット、正答率 " + pct(r.ok, r.q) + "（" + r.ok + "/" + r.q + "問）"),
      h("p", {}, "★の合計 " + r.total + "　段位 " + r.rk.name + (r.rk.next ? "（次の" + r.rk.next + "まで★あと" + r.rk.need + "）" : "")));
    if (r.rusty.length) body.append(h("h4", {}, "さびついた技能"), h("p", {}, r.rusty.join("、")));
    if (r.weak.length) { const ul = h("ul", { style: "margin:0;padding-left:18px" }); r.weak.forEach(w => ul.append(h("li", {}, label(w.id) + "「" + w.q + "」 " + w.miss + "/" + w.n + "問ミス"))); body.append(h("h4", {}, "まちがいが多い型"), ul) }
    body.append(h("h4", {}, "次の一歩"), h("p", {}, advice(r)));
  }
  bCp.onclick = async () => {
    const t = toText(cur);
    try { await navigator.clipboard.writeText(t); msg.textContent = "コピーしました。" }
    catch (e) { const ta = h("textarea", { style: "position:fixed;opacity:0" }); ta.value = t; document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy") } catch (e2) { } ta.remove(); msg.textContent = ok ? "コピーしました。" : "コピーできませんでした。印刷をお使いください。" }
  };
  bPr.onclick = () => { document.body.classList.add("rpprinting"); const off = () => document.body.classList.remove("rpprinting"); window.addEventListener("afterprint", off, { once: true }); setTimeout(() => { try { window.print() } catch (e) { off() } }, 30) };
  const open = () => { msg.textContent = ""; render(); root.classList.add("on"); bX.focus() };
  const close = () => { root.classList.remove("on"); document.body.classList.remove("rpprinting"); btn.focus() };
  bX.onclick = close;
  root.addEventListener("keydown", e => { if (e.key === "Escape") close(); e.stopPropagation() });
  const btn = h("button", { class: "s", type: "button", style: "font-size:13px" }, "📊 1週間のようす");
  btn.onclick = open;
  const snd = document.getElementById("snd"), host = snd && snd.parentNode;
  if (host) { host.style.flexWrap = "wrap"; host.append(btn) } else document.body.append(btn);
  document.body.append(root);
  window.SansuReport = { collect, toText, advice };
})();
