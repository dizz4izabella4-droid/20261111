/* 敵の表。見た目は見本の「首なし」に色を付けたもの（色で見分ける）
   style：動きの系統（格闘の赤・青・緑。速さ・攻撃・被ダメの倍率）
   ai：行動の型（common/ai.js）。moves：使う技（moves.js の名前、または G の通常技 'G:P' など）
   small：たまに出す小技の連携（当たったら次へ）。smallRate：攻撃のうち小技にする割合
   grabRate：攻撃のうち掴みにする割合
   pick：拾って使う物の種類（items.js の kind）。boss：ボス（ボス用の入れ物を使う）。title：登場のときの名乗り
   range：攻撃を始める距離（m）。cool：攻撃のあと離れるフレーム。big：大型（判定が大きく、技が全ラインに当たる） */
window.BELT = window.BELT || {};
BELT.ENEMIES = {
  thug:    { name: 'チンピラ', color: 0xf2f2f2, hp: 30, style: 'blue', ai: 'brawler', moves: ['e_swing'], small: ['e_jab', 'e_jab', 'e_hook'], smallRate: .25, grabRate: .22, pick: ['melee'], range: .75, cool: [70, 120], speed: 1.0, score: 100 },
  strong:  { name: '力持ち', color: 0x1e1e22, hp: 55, style: 'green', ai: 'grappler', moves: ['e_heavy'], range: .6, cool: [70, 110], speed: .8, grabRate: .65, pick: ['melee', 'heavy'], score: 200 },
  knife:   { name: 'ナイフ使い', color: 0xb03a30, hp: 24, style: 'red', ai: 'brawler', moves: ['e_stab'], small: ['e_jab', 'e_stab'], smallRate: .3, pick: ['melee'], range: .85, cool: [60, 100], speed: 1.3, score: 150 },
  charger: { name: '突進男', color: 0x3a5a2a, hp: 48, style: 'green', ai: 'charger', moves: ['e_heavy'], pick: ['melee', 'heavy'], range: .7, cool: [70, 110], speed: .9, score: 250 },
  thrower: { name: '投擲役', color: 0x8a8a8e, hp: 30, style: 'red', ai: 'thrower', moves: ['e_bottle'], small: ['e_jab'], smallRate: .25, range: 3.4, keep: [2.4, 4.0], cool: [70, 110], speed: .95, score: 150 },
  boss:    { boss: true, title: '殺人現場のボス', name: 'ボス', color: 0x141416, hp: 260, style: 'green', ai: 'boss', moves: ['b_rush', 'b_slam', 'e_heavy'], hurl: 'b_hurl', range: 1.0, cool: [40, 70], speed: .85, big: true, scale: 1.25, grabRate: .35, score: 5000 },
  boss2:   { boss: true, title: '倉庫の組長', name: '組長', color: 0x6a1a1a, hp: 320, style: 'green', ai: 'boss', moves: ['b_rush', 'b_slam', 'e_heavy'], hurl: 'b_hurl', range: 1.0, cool: [36, 64], speed: .95, big: true, scale: 1.3, grabRate: .4, score: 8000 },
};
