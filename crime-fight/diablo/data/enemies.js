/* 敵の表。見た目は見本の「首なし」に色を付けたもの（色で見分ける）
   style：動きの系統（格闘の赤・青・緑）。moves：使う技（moves.js の名前）。連携は順に出す（当たったら次へ）
   range：攻撃を始める距離（m）。cool：攻撃のあと離れるフレーム [最小, 最大]。guard：相手の攻撃を見てガードする割合 */
window.DIA = window.DIA || {};
DIA.ENEMIES = {
  thug:   { name: 'チンピラ', color: 0x4a6a9a, hp: 30, style: 'blue', moves: [['e_jab', 'e_cross'], ['e_jab', 'e_fkick']], range: .7, cool: [40, 80], guard: .25, score: 100, depth: 0 },
  kicker: { name: '蹴り屋', color: 0xd07a20, hp: 38, style: 'red', moves: [['e_fkick'], ['e_sweep'], ['e_hkick']], range: .95, cool: [50, 90], guard: .3, score: 150, depth: 0 },
  brute:  { name: '力持ち', color: 0x1e1e22, hp: 70, style: 'green', moves: [['e_heavy']], range: .85, cool: [60, 100], guard: .15, throwRate: .35, score: 250, depth: 1 },
  boss:   { name: '真犯人', color: 0x6a0c0c, hp: 160, style: 'green', scale: 1.25, boss: true, moves: [['e_jab', 'e_cross', 'e_hkick'], ['b_rush'], ['b_wgf'], ['e_sweep']], range: 1.0, cool: [30, 60], guard: .35, throwRate: .25, score: 3000 },
};
