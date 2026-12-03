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
  boxer:  [{ w: 60, none: true }, { w: 25, heal: 'donut' }, { w: 15, knuckles: 0 }],
  rusher: [{ w: 60, none: true }, { w: 25, heal: 'donut' }, { w: 15, knuckles: 0 }],
  grappler: [{ w: 45, none: true }, { w: 30, heal: 'donut' }, { w: 10, heal: 'medkit' }, { w: 15, knuckles: 1 }],
  boss2:  [{ w: 100, knuckles: 2, heal2: 'medkit' }],
  boss3:  [{ w: 100, knuckles: 3, heal2: 'medkit' }],
  glass:  [{ w: 35, none: true }, { w: 30, heal: 'donut' }, { w: 15, heal: 'medkit' }, { w: 20, knuckles: 0 }],
  reward: [{ w: 100, knuckles: 2, heal2: 'medkit' }], // 挑戦部屋・闘技場のごほうび
};
/* メリケンサックの特殊効果（拳の技が当たったとき）。出る割合は tuning.fxRate（段ごと） */
DIA.KNUCKLE_FX = {
  bleed: { name: '出血', desc: '殴った相手の体力を少しずつ削る', color: 0xff5050 },
  shock: { name: 'しびれ', desc: '殴った相手が長くひるむ', color: 0xffe066 },
  heavy: { name: '重撃', desc: '大きく押し出す（壁に叩きつけやすい）', color: 0xc8a0ff },
  drain: { name: '吸収', desc: '殴るたび体力が戻る', color: 0x7fff7f },
};
DIA.FX_KEYS = Object.keys(DIA.KNUCKLE_FX);
/* 階ごとの強化：階段を下りたら3つから1つ選ぶ（左P・右P・左K）。once は1回だけ（2回目は全回復になる） */
DIA.PERKS = {
  hp:    { name: '鍛えた体', desc: '体力の上限 +20・全回復' },
  fist:  { name: '拳を磨く', desc: 'パンチ +15%' },
  kick:  { name: '脚を磨く', desc: 'キック +20%' },
  iron:  { name: '鉄の体', desc: '受けるダメージ −15%' },
  drain: { name: '気合い', desc: '当てるたび体力 +1' },
  all:   { name: '全方位の心得', desc: '全方位の体力の消費が半分', once: true },
  upper: { name: 'アッパー習得', desc: '右P→右P でアッパー（浮かせる）', once: true },
  tatsu: { name: '旋風脚習得', desc: '右K→右K で旋風二段脚', once: true },
  spd:   { name: '速足', desc: '歩き・走り +15%' },
  luck:  { name: '鼻が利く', desc: '敵や箱が物を落としやすい' },
  heal:  { name: '差し入れ', desc: '体力を全回復' },
};
DIA.PERK_KEYS = Object.keys(DIA.PERKS);
