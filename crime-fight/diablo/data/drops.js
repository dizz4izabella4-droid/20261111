/* 拾う物とドロップ表。武器は己の拳＋メリケンサックだけ（利用者の指定 2026-12-03）
   メリケンサックは段（tier）ごとに「攻撃＋%」の幅があり、落ちたときに種つき乱数で決まる。拳の技（DIA.FIST_POSES）だけに乗る
   回復は踏むと拾う（体力が満タンなら拾わない） */
window.DIA = window.DIA || {};
DIA.KNUCKLES = [
  { name: '鉄のメリケンサック', color: 0x8c8c90, atk: [8, 15] },
  { name: '真鍮のメリケンサック', color: 0xd8b040, atk: [15, 25] },
  { name: 'トゲ付きメリケンサック', color: 0x5a5a64, atk: [24, 36], spike: true },
  { name: '証拠品のメリケンサック', color: 0xe8e8ff, atk: [35, 50], rare: true },
];
DIA.HEALS = {
  donut: { name: 'ドーナツ', heal: 15, color: 0xe8a060 },
  medkit: { name: '救急箱', heal: 45, color: 0xf2f2f2 },
};
// 敵を倒したときの表。w は重み。knuckles の tier は「階の深さ＋この値」を上限に選ぶ
DIA.DROPS = {
  thug:   [{ w: 70, none: true }, { w: 20, heal: 'donut' }, { w: 10, knuckles: 0 }],
  kicker: [{ w: 60, none: true }, { w: 25, heal: 'donut' }, { w: 15, knuckles: 0 }],
  brute:  [{ w: 40, none: true }, { w: 30, heal: 'donut' }, { w: 10, heal: 'medkit' }, { w: 20, knuckles: 1 }],
  boss:   [{ w: 100, knuckles: 2, heal2: 'medkit' }],
  chest:  [{ w: 50, knuckles: 1 }, { w: 50, heal: 'medkit' }],
};
