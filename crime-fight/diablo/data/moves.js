/* ダンジョンで足す技。形は格闘の技データと同じ（st＝発生−1、act＝持続、total＝全体、hits[].reach（m）か box）
   見下ろし用の欄：arc（左右の振り幅・度。あれば扇形、なければ幅 tuning.defaultWidth の帯）
   プレイヤーは T の技（NORMALS.T・風神拳）をそのまま使う。敵も T の技を土台にする */
window.DIA = window.DIA || {};
DIA.makeMoves = function (C) {
  const T = C.NORMALS.T, SP = C.SPECIALS.T;
  const H = (o) => Object.assign({ h: 'mid', hs: 18, bs: 12, push: .2 }, o);
  const M = (name, pose, st, act, rec, hit, o) => Object.assign({ name, pose, total: st + act + rec, hits: [H(Object.assign({ st, act }, hit))] }, o || {});
  const re = (d, name, o) => Object.assign({}, d, { name, hits: d.hits.map(h => Object.assign({}, h, o || {})) });
  return {
    // 全方位技：体力を払って周りを吹き飛ばす（囲まれたとき用）。円で当たる
    allRange: M('全方位', 'burst', 5, 6, 24, { reach: 1.2, arc: 360, h: 'mid', dmg: 8, launch: true, blow: 3.4, hs: 30, bs: 20 }, { invuln: 22 }),
    // プレイヤーの足払い：左K（前蹴り）→左K の2発目（しゃがみ攻撃のボタンは無いので、下段は連携で出す）
    p_sweep: re(T.sweep, '足払い'),
    // 強化で覚える技：右P→右P アッパー（浮かせる）、右K→右K 旋風二段脚
    p_upper: M('アッパー', 'upper', 8, 4, 20, { reach: .72, dmg: 10, h: 'mid', hs: 22, bs: 12, push: .1, launch: true }),
    p_tatsu: re(SP.tatsu, '旋風二段脚'),
    e_rush: re(T.dashP, '突進', { dmg: 11, blow: 2.6, down: true }),
    // 敵の技（T の通常技を土台に。数値は T のまま、ダメージは tuning.enemyDmg 倍）
    e_jab: re(T.jab, 'ジャブ'),
    e_cross: re(T.cross, 'ストレート'),
    e_fkick: re(T.fkick, '前蹴り'),
    e_sweep: re(T.sweep, '足払い'),
    e_hkick: re(T.hkick, '上段回し蹴り'),
    e_heavy: M('力持ちの張り手', 'cross', 15, 5, 24, { reach: .95, arc: 70, dmg: 16, h: 'mid', push: .6, blow: 2.8, down: true }),
    b_rush: re(T.dashP, 'ボスの突進', { dmg: 15, blow: 3.6, down: true }),
    b_wgf: re(SP.wgf, 'ボスの風神拳'),
  };
};
// 拳で殴る技（メリケンサックの攻撃力が乗る）。姿勢の名前で見分ける
DIA.FIST_POSES = ['jab', 'cross', 'cpunch', 'jpunch', 'upper'];
