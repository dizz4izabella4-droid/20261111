// さんすう：くらしの計算（割引・消費税・割り勘・時間・単位換算）
// 記録・★・ご褒美にはさわらない。保存もしない。計算の関数は SansuLife に置き、画面は別にしてある（テストしやすいように）。
(function () {
  "use strict";
  const clean = n => parseFloat(Number(n).toPrecision(12));
  const yen = n => clean(n).toLocaleString("ja-JP") + "円";
  const pad = n => String(n).padStart(2, "0");

  /* ---------- 計算（画面に依存しない） ---------- */
  // 値引き：円未満は切り捨て（お店によってちがう）
  function discount(price, pct) {
    const pay = Math.floor(price * (100 - pct) / 100);
    return { pay, off: price - pay };
  }
  // 消費税：dir "in" = 税抜→税込（円未満切り捨て）、"ex" = 税込→税抜（円未満四捨五入）
  function tax(amount, rate, dir) {
    if (dir === "ex") { const ex = Math.round(amount * 100 / (100 + rate)); return { base: ex, tax: amount - ex, total: amount } }
    const total = Math.floor(amount * (100 + rate) / 100);
    return { base: amount, tax: total - amount, total };
  }
  // 割り勘：unit 円単位に切り上げて集める。余りは幹事の「おつり」
  function split(total, n, unit) {
    const per = Math.ceil(total / n / unit) * unit;
    return { per, collected: per * n, surplus: per * n - total, exact: total / n };
  }
  const toMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? (+m[1]) * 60 + (+m[2]) : NaN };
  const fmtHM = m => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
  // 時刻＋経過：日をまたいだら days を返す
  function timeAdd(start, mins) {
    const s = toMin(start); if (isNaN(s)) return null;
    const t = s + mins, days = Math.floor(t / 1440), m = ((t % 1440) + 1440) % 1440;
    return { hm: fmtHM(m), days };
  }
  // 2つの時刻の差：終わりが早ければ翌日とみなす
  function timeDiff(a, b) {
    const x = toMin(a), y = toMin(b); if (isNaN(x) || isNaN(y)) return null;
    const next = y < x, d = (y - x + 1440) % 1440;
    return { mins: d, h: Math.floor(d / 60), m: d % 60, next };
  }
  const UNITS = {
    "長さ": { base: "m", u: { mm: .001, cm: .01, m: 1, km: 1000 } },
    "重さ": { base: "g", u: { mg: .001, g: 1, kg: 1000, t: 1e6 } },
    "面積": { base: "m²", u: { "cm²": 1e-4, "m²": 1, a: 100, ha: 1e4, "km²": 1e6 } },
    "かさ": { base: "L", u: { mL: .001, "cm³": .001, dL: .1, L: 1, "m³": 1000 } }
  };
  function convert(cat, v, from, to) {
    const t = UNITS[cat]; if (!t || !(from in t.u) || !(to in t.u)) return NaN;
    return clean(v * t.u[from] / t.u[to]);
  }
  const API = { discount, tax, split, timeAdd, timeDiff, convert, UNITS };
  if (typeof window !== "undefined") window.SansuLife = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (typeof document === "undefined" || !document.body) return;

  /* ---------- 画面 ---------- */
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) { if (k === "class") e.className = attrs[k]; else if (k.slice(0, 2) === "on") e[k] = attrs[k]; else e.setAttribute(k, attrs[k]) }
    kids.forEach(x => e.append(x)); return e;
  };
  document.head.append(h("style", {}, `
.lfov{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.5);display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:12px}
.lfov.on{display:flex}.lfbox{background:var(--card);color:var(--ink);border-radius:16px;width:100%;max-width:520px;padding:16px}
.lfbox label{display:block;font-size:13px;margin:10px 0 2px;color:var(--sub)}.lfbox select,.lfbox input{width:100%;font-size:18px;padding:8px;box-sizing:border-box}
.lfres{margin-top:14px;padding:12px;border-radius:12px;background:var(--accbg)}.lfres b{display:block;font-size:26px;color:var(--acc);margin-bottom:4px}
.lfres div{font-size:14px;line-height:1.6}.lfres .tip{margin-top:6px;color:var(--sub);font-size:13px}
.lfbox .row{display:flex;gap:8px;margin-top:12px}.lfbox .row button{flex:1}`));

  const num = (id, label, def, step) => ({ id, label, type: "number", def, step: step || "any" });
  const sel = (id, label, opts, def) => ({ id, label, type: "select", opts, def });
  const tm = (id, label, def) => ({ id, label, type: "time", def });
  const bad = { main: "数字を入れてください", lines: [] };
  const TOOLS = [
    { name: "割引（○%引き）", f: [num("p", "元の値段（円）", 3980), num("r", "割引（%）", 20)],
      calc: v => { if (!(v.p >= 0) || !(v.r >= 0 && v.r <= 100)) return bad; const d = discount(v.p, v.r);
        return { main: "支払い " + yen(d.pay), lines: ["値引き：" + v.p + " × " + v.r + "% = " + yen(d.off), "支払い：" + v.p + " − " + d.off + " = " + d.pay + "円", "円未満は切り捨て（お店により変わります）"], tip: v.r + "%引き ＝ " + clean((100 - v.r) / 100) + " をかける。10%は÷10、20%はその2倍、と見積もれます。" } } },
    { name: "消費税", f: [num("a", "金額（円）", 1000), sel("r", "税率", [[10, "10%（標準）"], [8, "8%（軽減）"]], 10), sel("d", "向き", [["in", "税抜 → 税込"], ["ex", "税込 → 税抜"]], "in")],
      calc: v => { if (!(v.a >= 0)) return bad; const r = +v.r, t = tax(v.a, r, v.d);
        return v.d === "ex"
          ? { main: "税抜 約" + yen(t.base), lines: ["税込 " + v.a + " ÷ " + clean(1 + r / 100) + " ≒ " + t.base + "円", "うち税 約" + t.tax + "円"], tip: "10%なら、税込を11で割って10をかける（÷1.1と同じ）。" }
          : { main: "税込 " + yen(t.total), lines: ["税 " + v.a + " × " + r + "% = " + t.tax + "円（切り捨て）", "合計 " + v.a + " + " + t.tax + " = " + t.total + "円"], tip: "10%は『10%を足す』＝ 1割増し。8%は『1割増し − 2%』で見積もれます。" } } },
    { name: "割り勘", f: [num("t", "合計金額（円）", 14500), num("n", "人数", 6, 1), sel("u", "集める単位", [[1, "1円"], [10, "10円"], [100, "100円"], [500, "500円"]], 100)],
      calc: v => { if (!(v.t >= 0) || !(v.n >= 1)) return bad; const n = Math.floor(v.n), s = split(v.t, n, +v.u);
        return { main: "1人 " + yen(s.per), lines: ["ぴったり割ると " + clean(Math.round(s.exact * 100) / 100) + "円", s.per + " × " + n + "人 = " + s.collected + "円を集める", "余り（幹事のおつり）：" + s.surplus + "円"], tip: "まず『合計 ÷ 人数』を見積もり、集める単位にそろえて切り上げます。" } } },
    { name: "時刻＋経過時間", f: [tm("s", "はじめの時刻", "09:30"), num("h", "経過（時間）", 2, 1), num("m", "経過（分）", 45, 1)],
      calc: v => { const r = timeAdd(v.s, Math.round(v.h * 60 + v.m)); if (!r || isNaN(v.h + v.m)) return bad;
        return { main: (r.days ? "翌" + (r.days > 1 ? r.days : "") + "日 " : "") + r.hm, lines: [v.s + " ＋ " + v.h + "時間" + v.m + "分"], tip: "先に『時間』を足し、次に『分』を足すと暗算しやすい。60分で1時間くり上がります。" } } },
    { name: "時刻のへだたり", f: [tm("a", "はじめ", "22:15"), tm("b", "おわり", "06:40")],
      calc: v => { const r = timeDiff(v.a, v.b); if (!r) return bad;
        return { main: r.h + "時間" + r.m + "分", lines: [v.a + " → " + v.b + (r.next ? "（日をまたぐので、おわりを翌日として計算）" : "")], tip: "日をまたぐときは、24時までの時間 ＋ 24時からの時間 に分けます。" } } },
    ...Object.keys(UNITS).map(cat => {
      const keys = Object.keys(UNITS[cat].u), o = keys.map(k => [k, k]);
      return { name: "単位換算（" + cat + "）", f: [num("v", "数値", 1.5), sel("a", "もとの単位", o, keys[2]), sel("b", "変えたい単位", o, keys[1])],
        calc: v => { const r = convert(cat, v.v, v.a, v.b); if (isNaN(r)) return bad; const k = clean(UNITS[cat].u[v.a] / UNITS[cat].u[v.b]);
          return { main: r + " " + v.b, lines: [v.v + " " + v.a + " × " + k + " = " + r + " " + v.b, "1 " + v.a + " = " + k + " " + v.b], tip: "1" + v.a + "が何" + v.b + "にあたるかを先に決め、それをかけます。" } } };
    })
  ];

  const selT = h("select", { id: "lfT", "aria-label": "計算の種類" });
  TOOLS.forEach((t, i) => selT.append(h("option", { value: i }, t.name)));
  const form = h("div", {}), res = h("div", { class: "lfres", "aria-live": "polite" });
  const bX = h("button", { class: "s", type: "button" }, "とじる");
  const root = h("div", { class: "lfov", role: "dialog", "aria-modal": "true", "aria-label": "くらしの計算" },
    h("div", { class: "lfbox" }, h("h3", { style: "margin:0 0 6px" }, "🧮 くらしの計算"), h("label", { for: "lfT" }, "計算の種類"), selT, form, res,
      h("div", { class: "row" }, bX), h("p", { class: "meta", style: "font-size:12px" }, "見積もりの練習用です。記録・★・ご褒美には影響しません。")));
  let inputs = {};
  function values() { const v = {}; for (const id in inputs) { const e = inputs[id]; v[id] = e.type === "number" ? (e.value === "" ? NaN : +e.value) : e.value } return v }
  function show() {
    const r = TOOLS[+selT.value].calc(values());
    res.textContent = "";
    res.append(h("b", {}, r.main)); (r.lines || []).forEach(l => res.append(h("div", {}, l)));
    if (r.tip) res.append(h("div", { class: "tip" }, "💡 " + r.tip));
  }
  function draw() {
    form.textContent = ""; inputs = {};
    TOOLS[+selT.value].f.forEach(f => {
      let e;
      if (f.type === "select") { e = h("select", { id: "lf_" + f.id }); f.opts.forEach(o => e.append(h("option", { value: o[0] }, o[1]))); e.value = f.def }
      else { e = h("input", { id: "lf_" + f.id, type: f.type, autocomplete: "off" }); if (f.type === "number") { e.setAttribute("inputmode", "decimal"); e.step = f.step } e.value = f.def }
      e.oninput = e.onchange = show; inputs[f.id] = e;
      form.append(h("label", { for: "lf_" + f.id }, f.label), e);
    });
    show();
  }
  selT.onchange = draw;
  const open = () => { root.classList.add("on"); draw(); selT.focus() }, close = () => { root.classList.remove("on"); btn.focus() };
  bX.onclick = close;
  root.addEventListener("keydown", e => { if (e.key === "Escape") close(); e.stopPropagation() });
  const btn = h("button", { class: "s", type: "button", style: "font-size:13px" }, "🧮 くらしの計算");
  btn.onclick = open;
  const snd = document.getElementById("snd"), host = snd && snd.parentNode;
  if (host) { host.style.flexWrap = "wrap"; host.append(btn) } else document.body.append(btn);
  document.body.append(root);
})();
