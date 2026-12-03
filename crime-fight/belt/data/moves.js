/* ベルトスクロールで足す技（トス・全方位技・武器・敵の技）。形は格闘の技データと同じ（DESIGN 3-1）
   st＝発生−1、act＝持続、total＝全体、hits[].reach（m）か box（体格比 [x0,x1,y0,y1]）
   ベルト用の欄：allLanes（全ラインに当たる）、laneKnock（隣のラインへ飛ばす）、toss、blow（吹き飛ばしの速さ）、
   prop（壊せる物への威力）、swing（'vert' 縦／'horz' 横）・arc（左右の振り幅・度）は案2用で今は空 */
window.BELT = window.BELT || {};
BELT.makeMoves = function (C) {
  const G = C.NORMALS.G;
  const H = (o) => Object.assign({ h: 'mid', hs: 18, bs: 12, push: .2, swing: null, arc: null }, o);
  const M = (name, pose, st, act, rec, hit, o) => { const d = Object.assign({ name, pose, total: st + act + rec, hits: [H(Object.assign({ st, act }, hit))] }, o || {}); if (!d.hits.length) d.anim = { st, act }; return d; }; // 当たりのない技（撃つ・投げる）も構えの時間は anim で持つ（格闘の姿勢の計算が使う）
  const lv = (d, lvl) => Object.assign(d, { lvl }); // ガトリングの段
  return {
    // トス：2HS（対空・浮かせ）の向き違い。浮いた敵を相方の方へ打ち上げる。↓＋必殺
    toss: Object.assign({}, G.dH, { name: 'トス', sp: true, hits: [Object.assign({}, G.dH.hits[0], { dmg: 6, launch: true, toss: true, reach: .85 })] }),
    // 全方位技：体力を払って周りを吹き飛ばす。全ラインに当たる
    allRange: M('全方位', 'burst', 5, 6, 24, { box: [-1.05, 1.05, -.2, 1.4], dmg: 8, launch: true, blow: 3.4, allLanes: true, hs: 30, bs: 20, prop: 2 }, { invuln: 22, allRange: true }),

    // 武器：殴る（持っている間の攻撃）
    w_pipe: lv(M('鉄パイプ', 'cross', 9, 4, 16, { reach: 1.05, dmg: 11, push: .4, prop: 2 }), 3),
    w_bat: lv(M('バット', 'hkick', 11, 4, 20, { reach: 1.1, dmg: 14, blow: 3.0, down: true, prop: 3 }), 4),
    w_baton: lv(M('警棒', 'jab', 6, 3, 11, { reach: .85, dmg: 7, push: .2, prop: 1 }), 2),
    w_chair: lv(M('椅子', 'upper', 12, 5, 20, { reach: 1.0, dmg: 13, launch: true, prop: 3 }), 4),
    w_pan: lv(M('フライパン', 'cross', 8, 4, 15, { reach: .9, dmg: 10, push: .35, prop: 2 }), 3),
    w_mop: lv(M('モップ', 'sweep', 10, 6, 18, { reach: 1.3, dmg: 8, h: 'low', down: true, prop: 1 }), 3),
    w_shard: lv(M('ガラス片', 'jab', 5, 3, 10, { reach: .8, dmg: 15, push: .2, prop: 1 }), 2),
    w_sign: lv(M('看板', 'hkick', 14, 7, 24, { box: [-.1, 1.5, 0, 1.2], dmg: 12, blow: 4.2, down: true, laneKnock: 0, prop: 3 }), 5), // 大振りで横一列（そのライン）
    w_gun: M('拳銃', 'cross', 5, 1, 14, { reach: 0, dmg: 0 }, { gun: true, hits: [] }),

    // 投げる（↓＋攻撃、または投げる物を持って攻撃）
    t_throw: M('投げる', 'cross', 7, 1, 14, { reach: 0, dmg: 0 }, { throwItem: true, hits: [] }),

    // 敵の技（G の通常技を土台に）
    e_jab: Object.assign({}, G.P, { name: 'パンチ', hits: [Object.assign({}, G.P.hits[0], { dmg: 4 })] }),
    e_hook: Object.assign({}, G.S, { name: 'フック', hits: [Object.assign({}, G.S.hits[0], { dmg: 7 })] }),
    e_heavy: Object.assign({}, G.H, { name: '力持ちの張り手', hits: [Object.assign({}, G.H.hits[0], { dmg: 12, blow: 2.6, down: true })] }),
    e_bottle: M('ビンを投げる', 'cross', 13, 1, 22, { reach: 0, dmg: 0 }, { hits: [], proj: { at: 13, item: 'bottle' } }),
    b_rush: M('ボスの突進', 'cross', 16, 10, 26, { reach: .9, dmg: 16, blow: 3.8, down: true, allLanes: true, prop: 4 }, { lunge: 5.2, slide: true }),
    b_slam: M('ボスの叩きつけ', 'upper', 18, 5, 24, { reach: 1.1, dmg: 18, launch: true, allLanes: true, prop: 4 }),
    b_hurl: M('ボスが物を投げる', 'upper', 20, 1, 26, { reach: 0, dmg: 0 }, { hits: [], proj: { at: 20, item: 'drum' } }),
  };
};
// 投げた物・弾・飛んできた敵の当たり（技データの形）
BELT.PROJ_HITS = {
  bottle: { name: 'ビン', dmg: 9, h: 'mid', hs: 20, bs: 12, push: .3 },
  brick: { name: 'レンガ', dmg: 12, h: 'mid', hs: 22, bs: 14, push: .4, down: true },
  tire: { name: 'タイヤ', dmg: 10, h: 'mid', hs: 20, bs: 12, push: .5, down: true },
  drum: { name: 'ドラム缶', dmg: 14, h: 'low', hs: 22, bs: 14, push: .5, down: true },
  box: { name: '証拠品の箱', dmg: 9, h: 'mid', hs: 20, bs: 12, push: .35 },
  ext: { name: '消火器', dmg: 8, h: 'mid', hs: 20, bs: 12, push: .3 },
  bullet: { name: '弾', dmg: 14, h: 'mid', hs: 22, bs: 12, push: .3, down: true },
  pipe: { name: '鉄パイプ', dmg: 11, h: 'mid', hs: 20, bs: 12, push: .4 },
  bat: { name: 'バット', dmg: 12, h: 'mid', hs: 20, bs: 12, push: .4 },
  baton: { name: '警棒', dmg: 8, h: 'mid', hs: 18, bs: 10, push: .3 },
  chair: { name: '椅子', dmg: 13, h: 'mid', hs: 22, bs: 14, push: .5, down: true },
  pan: { name: 'フライパン', dmg: 10, h: 'mid', hs: 20, bs: 12, push: .4 },
  mop: { name: 'モップ', dmg: 7, h: 'mid', hs: 18, bs: 10, push: .3 },
  shard: { name: 'ガラス片', dmg: 12, h: 'mid', hs: 20, bs: 12, push: .3 },
  sign: { name: '看板', dmg: 14, h: 'mid', hs: 22, bs: 14, push: .6, down: true },
  gun: { name: '拳銃', dmg: 8, h: 'mid', hs: 18, bs: 10, push: .3 },
  fly: { name: '飛んできた敵', dmg: 6, h: 'mid', hs: 22, bs: 14, push: .6, down: true },
};
