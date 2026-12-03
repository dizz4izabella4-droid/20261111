/* ダンジョン（見下ろし・T モード基準）：調整値（数値だけ。ここを変えてもコードは触らない）
   長さは m、時間はフレーム（60F＝1秒）。床は x（右）と z（手前）の2次元。高さ y は格闘の芯のまま */
window.DIA = window.DIA || {};
DIA.TUNING = {
  // カメラ（見た目だけ）。斜め見下ろし
  camPitch: 56,          // 見下ろす角度（度）
  camDist: 11.5,          // 注視点からの距離
  camFov: 40,            // 縦の画角（16:9 のとき。縦画面では横の見える範囲を合わせる）
  camFollow: .14,        // 追う速さ
  camAhead: .6,          // 向いている方へ少し先を見る（m）

  // 床・ダンジョン
  tile: 2,               // 1マスの大きさ（m）
  wallH: 1.1,            // 壁の高さ（見た目。見下ろしでキャラが隠れないよう低め）
  roomsMin: 6, roomsMax: 8, // 1階の部屋の数（ボス部屋を含む）
  gridW: 4, gridH: 4,    // 部屋を置く升目（升目1つ＝ cell マス）
  cell: 9,               // 升目1つのマス数（部屋はこの中に収まる）

  // 移動（格闘の芯の歩き・ダッシュはそのまま。ここは見下ろしで足すもの）
  bodyR: .3,             // 体の半径（押し合い・壁）
  lockR: 3.6,            // この距離に敵がいれば、その敵の方を向いて戦う（ロック）
  lockKeep: 4.6,         // ロック中の敵がこの距離を超えたら外す
  freeWalk: 3.0,         // ロックしていないときの歩く速さ（m/秒）
  freeRun: 6.0,          // ロックしていないときの走る速さ（→→、またはレバーを外側まで押し切る）
  sideSpd: 1.9,          // ロック中の横歩き（サイドステップ）の速さ
  turnRate: .35,         // 向きを変える速さ（1F あたりの割合）
  sideDeadDeg: 30,       // レバーの向きが、敵へ向かう線からこの角度より横なら横歩き

  // 当たり（2次元に広げる。DESIGN 3 章）
  hurtR: .26,            // やられ判定の円の半径（床の上）
  defaultWidth: .30,     // 技の左右の幅（m、片側）。技データに arc（度）があれば扇形
  reachAdj: .0,          // 技のリーチ（相手の中心まで）への足し引き

  // 敵
  enemyMax: 8,           // 同時に出ている敵の上限（入れ物の数）
  attackTokens: 2,       // 同時に攻撃してくる敵の数
  aggroR: 7.5,           // プレイヤーに気づく距離
  koRemoveF: 80,         // 倒れてから消えるまで
  enemyDmg: .65,         // 敵の技のダメージ倍率（多対1 なので弱める）
  floorHp: .2,           // 1階深くなるごとの敵の体力の上がり方
  floorDmg: .1,          // 1階深くなるごとの敵の攻撃の上がり方

  // 2人協力（画面を上下に分けた対戦台方式）
  coopCount: 1.5,        // 部屋の敵の数の倍率
  coopHp: 1.15,          // 敵の体力の倍率
  coopTokens: 3,         // 同時に攻撃してくる敵の数
  reviveR: 1.5, reviveF: 120, reviveHp: 40, // 倒れた相方のそばにいると起こせる（距離・時間・戻る体力）

  // 助け合い（2人協力だけ）
  tossDmg: 1.3, tossPts: 300, tossVy: 3.2, tossMax: 6,  // トス：浮いた敵を相方が拾う。打ち上げ直すのは tossMax 回まで
  shareR: 4.5, shareHeal: .5,                           // 回復を分ける：近くの相方も（この割合）
  rescuePts: 500, rescueHp: 5, rescueInv: 30,           // 救出：相方をつかんでいる・殴り続けている敵を叩く
  backR: 2.0, backDmg: 1.15, backTaken: .85,            // 背中合わせ：近くにいると与える・受けるダメージが変わる
  uniteR: 2.5, uniteWindow: 24, uniteArea: 4.5, uniteDmg: 40, // 合体技：ゲージ満タン＋そばで2人が全方位
  gaugeHit: 3, gaugeToss: 8, gaugeRescue: 20, gaugeRevive: 20,
  giveR: 1.5,                                           // 装備を渡せる距離

  // 全方位技（囲まれたとき）
  allRangeCost: 8, allRangeMinHp: 1,

  // 拾う物
  pickR: .7,             // 拾える距離
  hpMax: 100,

  // 演出
  shardMax: 150, voiceMax: 8,

  hashEvery: 60,
};
