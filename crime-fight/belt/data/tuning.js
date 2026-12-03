/* ベルトスクロール：調整値（数値だけ。ここを変えてもコードは触らない）
   長さは m、時間はフレーム（60F＝1秒）。判定の箱は「体格比」（1.0＝1.60m、格闘と同じ BODY） */
window.BELT = window.BELT || {};
BELT.TUNING = {
  // カメラ（見た目だけ。進行には関係しない）
  camPitch: 13,          // 見下ろす角度（度）。3本のラインの足元が重ならない角度
  camDist: 7.2,          // カメラから中のラインまでの距離
  camH: 1.25,            // 注視点の高さ
  camFov: 40,            // 縦の画角（16:9 のとき）
  camFollow: .12,        // 追う速さ

  // ライン（案1）
  laneZ: [-1.0, 0, 1.0], // 奥・中・手前の z（m）
  laneMoveF: 7,          // ライン移動にかかるフレーム（移動中は無防備）
  laneCap: 3,            // 1ラインに同時に入れる敵の数
  screenHalf: 3.9,       // 画面の半分の幅（m）。プレイヤーはこの内側（端から margin）
  screenMargin: .45,
  maxSep: 6.6,           // 2人が離れられる幅

  // 敵
  enemyMax: 6,           // 画面内の敵の上限
  attackTokens: 2,       // 同時に攻撃してくる敵の数
  enemySpeed: 1.6,       // 敵の歩く速さ（m/秒。G の前歩きは 2.1）
  koRemoveF: 70,         // 倒れてから消えるまで

  // 2人協力
  coopCount: 1.5,        // 2人のときの敵の数の倍率（切り捨て）
  coopHp: 1.3,           // 2人のときの敵の体力の倍率
  coopProration: .035,   // 2人でお手玉するとき、1発ごとに追加で下がる補正
  coopProrationMin: .35,
  launchCap: 4,          // 浮かせがこの回数を超えると、浮かせが弱くなる（G の補正を共有コンボにも）
  tossVy: 7.2,           // トスの打ち上げ
  tossVxMax: 3.2,
  reviveR: .9, reviveF: 90, reviveHp: 30, // 倒れた相方の近くでしゃがみ続けると復活

  // 全方位技
  allRangeCost: 8,       // 払う体力
  allRangeMinHp: 1,

  // ライン飛ばし・吹き飛ばし
  laneKnockF: 10,        // 隣のラインへ飛ぶフレーム
  flyHitSpeed: 2.4,      // この速さ以上で飛んでいる敵は、ほかの敵・ガラスにぶつかる
  flyHitDmg: 6,

  // アイテム
  pickR: .45,            // 拾える距離
  itemGrav: 15,

  // ガラス・演出
  glassStopBig: 6,       // 大きなガラスが割れた瞬間のヒットストップ（状態の中）
  glassStopSmall: 0,
  shardMax: 150,         // 破片の上限（見た目）
  voiceMax: 8,           // 同時に鳴る音の上限（見た目）

  // やられ判定（体格比の箱 [x0, x1, y0, y1]。モデルの形は使わない。大型は bigScale 倍）
  hurt: {
    stand: [-.14, .14, 0, 1.0],
    crouch: [-.15, .17, 0, .65],
    air: [-.2, .2, -.05, .55],
    lane: [-.14, .14, 0, 1.0],
  },
  bigScale: 1.25,
  // 攻撃判定の高さ（体格比）。G の技は横がリーチ、高さは段で決める（DESIGN 3-1）
  reachAdj: -.2,          // G のリーチ（相手の中心まで）を箱どうしの重なりに直すときの補正（m）
  atkY: { high: [.72, 1.05], mid: [.42, .85], low: [0, .3], over: [.5, .95] },

  // G の数値をベルトだけで上書きする値（空なら G のまま）
  gOverride: {},

  // 入力（記録・再生の確認）
  hashEvery: 60,
};
