// shotcheck — 初期化スクリプト：Math.random を種つきの mulberry32 に置き換える。
// bin/shots.mjs が context.addInitScript(installSeededRandom, seed) で登録する。
// Playwright は関数の本文を文字列にしてページ内で実行するので、
// この関数は外側の変数を参照しない（引数 seed だけを使う）。
export function installSeededRandom(seed) {
  let a = seed >>> 0;
  const seeded = function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Object.defineProperty(Math, 'random', { value: seeded, writable: true, configurable: true });
}
