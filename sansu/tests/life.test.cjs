// くらしの計算の単体テスト： node sansu/tests/life.test.cjs
const L = require("../life.js"), assert = require("assert");
assert.deepStrictEqual(L.discount(3980, 20), { pay: 3184, off: 796 });
assert.deepStrictEqual(L.discount(1000, 0), { pay: 1000, off: 0 });
assert.deepStrictEqual(L.discount(999, 10), { pay: 899, off: 100 });          // 899.1 → 切り捨て
assert.deepStrictEqual(L.tax(1000, 10, "in"), { base: 1000, tax: 100, total: 1100 });
assert.deepStrictEqual(L.tax(1080, 8, "in"), { base: 1080, tax: 86, total: 1166 });  // 86.4 → 切り捨て
assert.deepStrictEqual(L.tax(1100, 10, "ex"), { base: 1000, tax: 100, total: 1100 });
assert.deepStrictEqual(L.split(14500, 6, 100), { per: 2500, collected: 15000, surplus: 500, exact: 14500 / 6 });
assert.strictEqual(L.split(3000, 3, 1).surplus, 0);
assert.deepStrictEqual(L.timeAdd("09:30", 165), { hm: "12:15", days: 0 });
assert.deepStrictEqual(L.timeAdd("23:30", 90), { hm: "01:00", days: 1 });
assert.deepStrictEqual(L.timeAdd("00:10", -20), { hm: "23:50", days: -1 });
assert.strictEqual(L.timeAdd("25x", 1), null);
assert.deepStrictEqual(L.timeDiff("22:15", "06:40"), { mins: 505, h: 8, m: 25, next: true });
assert.deepStrictEqual(L.timeDiff("09:00", "17:30"), { mins: 510, h: 8, m: 30, next: false });
assert.strictEqual(L.timeDiff("", "17:30"), null);
assert.strictEqual(L.convert("長さ", 1.5, "m", "cm"), 150);
assert.strictEqual(L.convert("長さ", 2500, "m", "km"), 2.5);
assert.strictEqual(L.convert("面積", 1, "ha", "m²"), 10000);
assert.strictEqual(L.convert("面積", 3, "a", "m²"), 300);
assert.strictEqual(L.convert("かさ", 1, "m³", "L"), 1000);
assert.strictEqual(L.convert("かさ", 500, "mL", "dL"), 5);
assert.strictEqual(L.convert("重さ", 0.35, "kg", "g"), 350);
assert.ok(isNaN(L.convert("重さ", 1, "kg", "m")));
// 往復で元に戻る（浮動小数点のずれを丸めていること）
for (const c of Object.keys(L.UNITS)) { const k = Object.keys(L.UNITS[c].u); for (const a of k) for (const b of k) assert.strictEqual(L.convert(c, L.convert(c, 7.3, a, b), b, a), 7.3, c + a + b) }
console.log("PASS: くらしの計算 割引・消費税・割り勘・時間・単位換算（往復一致を含む）");
