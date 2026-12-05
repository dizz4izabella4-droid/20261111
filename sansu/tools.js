// さんすう：計算メモ（手書き）とプリント作成
// 既存の採点・★・記録には一切さわらない。保存もしない（localStorage を使わない）。
// 使うグローバル：G（問題生成）, MODS（単元一覧）, LVN（レベル名）。index.html の最後に読み込む。
(function () {
  "use strict";
  if (typeof G === "undefined" || typeof MODS === "undefined") return;

  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === "class") e.className = attrs[k];
      else if (k.slice(0, 2) === "on") e[k] = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    kids.forEach(x => e.append(x));
    return e;
  };

  const css = `
.sxfab{position:fixed;right:12px;bottom:12px;z-index:60;border-radius:999px;padding:10px 14px;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.25);touch-action:manipulation}
body.kplaying .sxfab{display:none}
.sxmemo{position:fixed;left:0;right:0;z-index:70;height:min(42vh,360px);display:none;flex-direction:column;background:var(--card);color:var(--ink);box-shadow:0 0 14px rgba(0,0,0,.3)}
.sxmemo.on{display:flex}.sxmemo.bot{bottom:0;border-radius:14px 14px 0 0}.sxmemo.top{top:0;border-radius:0 0 14px 14px}
.sxmemo .bar2{display:flex;gap:6px;flex-wrap:wrap;padding:6px 8px;align-items:center;border-bottom:1px solid var(--line)}
.sxmemo .bar2 button{padding:6px 10px;font-size:13px}.sxmemo .bar2 .on2{outline:2px solid var(--acc)}.sxmemo .bar2 span{flex:1;font-size:12px;color:var(--sub)}
.sxmemo canvas{flex:1;width:100%;min-height:0;touch-action:none;cursor:crosshair;background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:28px 28px}
.sxov{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.5);display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:12px}
.sxov.on{display:flex}
.sxbox{background:var(--card);color:var(--ink);border-radius:16px;width:100%;max-width:760px;padding:16px}
.sxbox label{display:block;font-size:13px;margin:8px 0 2px;color:var(--sub)}.sxbox select{width:100%;font-size:16px;padding:8px}
.sxbox .row{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}.sxbox .row button{flex:1}
.sxsheet{background:#fff;color:#000;margin-top:14px;padding:18px;border:1px solid var(--line);font-family:inherit}
.sxsheet h2{font-size:18px;margin:0 0 4px}.sxsheet .nm{display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px;border-bottom:1px solid #000;padding-bottom:4px}
.sxsheet .ql{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
.sxsheet .qi{border-bottom:1px dotted #888;padding:6px 2px;min-height:6.5em;break-inside:avoid;position:relative;font-size:15px;line-height:1.5}
.sxsheet .qi b{margin-right:6px}.sxsheet .qi .an{position:absolute;right:4px;bottom:4px;font-size:13px}
.sxsheet .ans{break-before:page;page-break-before:always}.sxsheet .ans li{margin:3px 0;font-size:14px;list-style:none}
@media (max-width:600px){.sxsheet .ql{grid-template-columns:1fr}.sxmemo .bar2 span{display:none}.sxmemo .bar2{flex-wrap:nowrap;gap:4px;padding:6px}.sxmemo .bar2 button{padding:6px 8px;font-size:12px;white-space:nowrap}}
@media print{
 body.sxprinting>*:not(#sxPrintRoot){display:none!important}
 body.sxprinting #sxPrintRoot{position:static;display:block!important;background:none;padding:0;overflow:visible}
 body.sxprinting .sxbox{box-shadow:none;max-width:none;padding:0;background:#fff}
 body.sxprinting .sxbox .noprint{display:none!important}
 body.sxprinting .sxsheet{border:0;margin:0;padding:0}
}`;
  document.head.append(h("style", {}, css));

  /* ---------- 計算メモ ---------- */
  const cv = h("canvas", { "aria-label": "計算メモ（指やペンで書けます）" });
  const bPen = h("button", { class: "s on2", type: "button" }, "✏️ ペン");
  const bEr = h("button", { class: "s", type: "button" }, "🧽 消しゴム");
  const bClr = h("button", { class: "s", type: "button" }, "全部消す");
  const bPos = h("button", { class: "s", type: "button" }, "⇅ 上下");
  const bX = h("button", { class: "p", type: "button" }, "とじる");
  const memo = h("div", { class: "sxmemo bot", role: "region", "aria-label": "計算メモ" },
    h("div", { class: "bar2" }, bPen, bEr, bClr, bPos, h("span", {}, "ここは練習用。採点には関係しません"), bX), cv);
  const ctx = cv.getContext("2d");
  let tool = "pen", drawing = false, lx = 0, ly = 0, sized = false;

  function fit() {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    if (!r.width || !r.height) return;
    const w = Math.round(r.width * d), hh = Math.round(r.height * d);
    if (cv.width === w && cv.height === hh) return;
    let keep = null;
    if (sized && cv.width && cv.height) { keep = document.createElement("canvas"); keep.width = cv.width; keep.height = cv.height; keep.getContext("2d").drawImage(cv, 0, 0) }
    cv.width = w; cv.height = hh; sized = true;
    if (keep) ctx.drawImage(keep, 0, 0);
  }
  function pt(e) { const r = cv.getBoundingClientRect(), d = cv.width / r.width; return [(e.clientX - r.left) * d, (e.clientY - r.top) * d] }
  function stroke(x, y) {
    const d = cv.width / cv.getBoundingClientRect().width;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (tool === "pen") { ctx.globalCompositeOperation = "source-over"; ctx.strokeStyle = getComputedStyle(memo).color; ctx.lineWidth = 2.5 * d }
    else { ctx.globalCompositeOperation = "destination-out"; ctx.lineWidth = 22 * d }
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(x, y); ctx.stroke(); lx = x; ly = y;
  }
  cv.addEventListener("pointerdown", e => { drawing = true; cv.setPointerCapture(e.pointerId); [lx, ly] = pt(e); stroke(lx + .01, ly + .01); e.preventDefault() });
  cv.addEventListener("pointermove", e => { if (!drawing) return; const [x, y] = pt(e); stroke(x, y); e.preventDefault() });
  ["pointerup", "pointercancel"].forEach(t => cv.addEventListener(t, () => { drawing = false }));
  const setTool = t => { tool = t; bPen.classList.toggle("on2", t === "pen"); bEr.classList.toggle("on2", t === "er") };
  bPen.onclick = () => setTool("pen"); bEr.onclick = () => setTool("er");
  bClr.onclick = () => { ctx.save(); ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore() };
  bPos.onclick = () => { const t = memo.classList.contains("bot"); memo.classList.toggle("bot", !t); memo.classList.toggle("top", t); sized = false; setTimeout(fit, 0) };
  const fabMemo = h("button", { class: "p sxfab", type: "button", "aria-expanded": "false" }, "✏️ 計算メモ");
  function toggleMemo(on) {
    memo.classList.toggle("on", on); fabMemo.style.display = on ? "none" : ""; fabMemo.setAttribute("aria-expanded", on);
    if (on) requestAnimationFrame(fit); else fabMemo.focus();
  }
  fabMemo.onclick = () => toggleMemo(true); bX.onclick = () => toggleMemo(false);
  window.addEventListener("resize", () => { if (memo.classList.contains("on")) fit() });

  /* ---------- プリント作成 ---------- */
  const fmtA = a => typeof a === "number" ? String(parseFloat(a.toPrecision(12))).replace(/^-/, "−") : String(a);
  function makeSet(k, L, n) {
    const out = [], seen = new Set();
    for (let t = 0; out.length < n && t < n * 30; t++) {
      let P; try { P = G[k](L) } catch (e) { continue }
      if (!P || !P.q || seen.has(P.q)) continue;
      seen.add(P.q); out.push({ q: String(P.q), a: fmtA(P.s || P.a) });
    }
    return out;
  }
  const selK = h("select", { id: "sxK" }), selL = h("select", { id: "sxL" }), selN = h("select", { id: "sxN" });
  ["小", "中"].forEach(t => {
    const g = h("optgroup", { label: t === "小" ? "小学生" : "中学生" });
    MODS.filter(m => m[4] === t).forEach(m => g.append(h("option", { value: m[0] }, m[1])));
    selK.append(g);
  });
  [10, 20].forEach(n => selN.append(h("option", { value: n }, n + "問")));
  const chkA = h("input", { type: "checkbox", id: "sxA", checked: "" });
  const sheet = h("div", { class: "sxsheet" });
  function fillL() {
    const m = MODS.find(x => x[0] === selK.value), names = LVN[m[4]] || [];
    selL.textContent = "";
    [1, 2, 3].forEach(i => selL.append(h("option", { value: i }, "Lv" + i + " " + (names[i - 1] || ""))));
  }
  function build() {
    const m = MODS.find(x => x[0] === selK.value), L = +selL.value, n = +selN.value, set = makeSet(m[0], L, n);
    sheet.textContent = "";
    const d = new Date().toLocaleDateString("ja-JP");
    sheet.append(h("h2", {}, "さんすう プリント「" + m[1] + "」Lv" + L), h("div", { class: "nm" }, h("span", {}, "なまえ："), h("span", {}, d)));
    const ql = h("div", { class: "ql" });
    set.forEach((p, i) => ql.append(h("div", { class: "qi" }, h("b", {}, (i + 1) + "."), p.q, h("span", { class: "an" }, "答え："))));
    sheet.append(ql);
    if (chkA.checked) {
      const ul = h("ul", { style: "padding:0" });
      set.forEach((p, i) => ul.append(h("li", {}, (i + 1) + ". " + p.a)));
      sheet.append(h("div", { class: "ans" }, h("h2", {}, "こたえ（" + m[1] + " Lv" + L + "）"), ul));
    }
    if (set.length < n) sheet.append(h("p", {}, "※ 重ならない問題が " + set.length + " 問しか作れませんでした。"));
  }
  const bMk = h("button", { class: "p", type: "button" }, "問題を作る");
  const bPr = h("button", { class: "p", type: "button" }, "🖨 印刷する");
  const bCl = h("button", { class: "s", type: "button" }, "とじる");
  const root = h("div", { class: "sxov", id: "sxPrintRoot", role: "dialog", "aria-modal": "true", "aria-label": "プリント作成" },
    h("div", { class: "sxbox" },
      h("div", { class: "noprint" },
        h("h3", { style: "margin:0 0 6px" }, "🖨 プリントを作る"),
        h("label", { for: "sxK" }, "単元"), selK, h("label", { for: "sxL" }, "レベル"), selL, h("label", { for: "sxN" }, "問題数"), selN,
        h("label", {}, chkA, " 最後のページに「こたえ」をつける"),
        h("div", { class: "row" }, bMk, bPr, bCl),
        h("p", { class: "meta", style: "font-size:12px" }, "問題は毎回あたらしく作られます。記録・★・ご褒美には影響しません。")),
      sheet));
  function openPrint() { fillL(); build(); root.classList.add("on"); selK.focus() }
  function closePrint() { root.classList.remove("on"); document.body.classList.remove("sxprinting"); fabPrint.focus() }
  selK.onchange = () => { fillL(); build() }; selL.onchange = selN.onchange = chkA.onchange = build; bMk.onclick = build;
  bPr.onclick = () => {
    document.body.classList.add("sxprinting");
    const off = () => document.body.classList.remove("sxprinting");
    window.addEventListener("afterprint", off, { once: true });
    setTimeout(() => { try { window.print() } catch (e) { off() } }, 30);
  };
  bCl.onclick = closePrint;
  root.addEventListener("keydown", e => { if (e.key === "Escape") closePrint(); e.stopPropagation() });
  const fabPrint = h("button", { class: "s", type: "button", style: "font-size:13px" }, "🖨 プリントを作る");
  fabPrint.onclick = openPrint;

  /* ---------- 取り付け ---------- */
  const snd = document.getElementById("snd");
  (snd && snd.parentNode ? snd.parentNode : document.body).append(fabPrint);
  document.body.append(memo, fabMemo, root);
})();
