# とんとん格ゲー G（空中）— 引き継ぎメモ

2026-12-05 に `crime-fight/` から分けた3本のうちの1本。**格闘ゲーム（G の対戦）が基本で、ベルトスクロールはそこから派生した遊び方**。面白くするための独自進化はしてよい（ほかの2本に合わせる必要はない）。

- 公開URL：`crime-fight/g/`（ベルトに直接入る：`crime-fight/g/?mode=belt`、`&p=2`・`&cpu=1`・`&seed=数字`）
- 台帳の id：`crime-fight-g`
- 分ける前の記録（2026-12-04 まで）：`../HANDOFF.md`・`../DESIGN.md`。ベルトは `belt/DESIGN.md`。分けた時点の中身はここに書いてあるとおり。以後はこの作品のメモを正にする

## 担当の範囲（ここだけ直す）

| 直してよい | 中身 |
|---|---|
| `crime-fight/g/_src/` | 戦う仕組み（fighter.js・game.js・gg.js ほか）、タイトル（head.html・screens.js・arcade.js）。組み立てると `crime-fight/g/index.html` |
| `crime-fight/g/belt/` | ベルトスクロール一式（data・common・method・view・assets・tests） |
| `crime-fight/g/manual.html` | この作品の説明書。遊び方・数値を変えたら同じコミットで直し、更新履歴の先頭に1行足す |
| `crime-fight/g/HANDOFF.md` | このメモ |

**直さない（共有・凍結）**：`crime-fight/assets/`・`crime-fight/tex/`（素材）、`crime-fight/_src/`・`crime-fight/index.html`（入口）、`crime-fight/s/`・`crime-fight/t/`（ほかの2本）、`data/works.json`。必要なら改修報告の「残っている問題」に書いて、push できる担当に頼む。

## 分けたときの形

- 戦い方は G に固定（`screens.js` で `MODE = 'G'`）。戦い方の選択欄（`#secModes`）は CSS で隠している。テストが S・T の切り替えに使うので、ボタンと S・T の処理は**まだ中に残っている**。要らなければこの作品の中で消してよい（消したら `_src/tests/` も合わせる）
- 対戦の G（`gg.js`、近S／遠S・RC4種・壁割りなど）は、今は対戦とトレーニングだけで効く（`GVS()`）。ベルトは今までの G（`NORMALS.G`）のまま。ベルトにも効かせるかは、この作品の判断で決めてよい（ほかの作品は壊れない）
- 素材は1つ上を読む：`../assets/`（効果音・エフェクトの絵・BGM・見本の体・見本の技）、`../tex/`。ベルト自身の素材は `belt/assets/`
- キャラは入口と共通：IndexedDB `crimeFight`、localStorage `crimeFight.pick.*`・`crimeFight.face.*`。**この名前は変えない**（入口・ほかの2本と共有）
- ランキング・設定（`crimeFight.ranking`・`crimeFight.crt` など）も今は3本で同じ名前。この作品だけのものにしたいときは、新しい名前 `crimeFightG.<項目>` を使う（古い名前は消さない）
- `index.html` には基本設計ブロック（IZ-GAME-BASE）が入っている。組み立て直しても引き継がれる

## 既定キャラを「ソル風」に作り直した（2026-12-05）

利用者の依頼：「デフォルトキャラをソル風に徹底改修。資料を元に再現。外観はこのまま。とにかくフレーム数など準拠」。対戦・トレーニングの G（`GVS()`）だけ。**ベルトは今までの G（`NORMALS.G`）のまま**。

- 資料：`_src/data/sol_game.json`（利用者がくれた資料のうち、ゲームに使う部分だけ。ゲーム 2.03／バトル 5.03）。**元の資料（出典・対戦成績・コンボ表・分析）と参考図は利用者の希望で非公開**：**開発するAIは読んでよい（一般公開はしない）**：claude.ai のプロジェクト「ゲーム制作メイン」の `claude/materials/`（原本を2分割した JSON・参考図のメモ・README）と、Google ドライブのフォルダ「とんとん格ゲー 資料（非公開）」（原本・参考図の画像）。Claude 以外のAIには利用者が渡す。作り直しのやり方は同じプロジェクトの `claude/character-rework-method.md`。リポジトリには入れない。コンボ表を確かめたいときは利用者に頼む。`build.py` が `SOL_DATA` として埋め込む（moves・movement・attack_level_defaults など）。**数値を直すときはこの JSON を直す**（コードに数値を書き写さない）。
- `_src/src/sol.js`（新規）：資料 → 技の表。`NORMALS.GV`（通常技20）、`SOL_SP`（必殺技・覚醒必殺技・空中版・コマンド投げ）、`SOL_THR`（投げ）、`solSpecial`（コマンド）、`Fighter.solStart／solStep／solMove`（弧・前進・暗転・溜め・派生・ダッシュキャンセル・ホーミングジャンプ）、`solKD`（ダウン）、`solClean`、`solGuardPoint`、`solMoveList`（技表）。gg.js にあった `NORMALS.GV` の作り方はここへ移した。
- フレームの決まり（sol.js の先頭に詳しく）：内部の `st`＝発生−1、`total`＝資料の全体−1（次のフレームから動ける）。ガード・ヒット硬直＝資料の有利不利＋全体−その段の発生（元ネタの攻撃レベルの硬直表と一致する）。空中技は攻撃レベルの標準の硬直。ダウン（KD／HKD +N）は「攻めた側が動けるフレーム＋N」で相手が動けるよう、着地のときに寝ている長さを決める（`kdLeft`・`kdC`、`Fighter.land`）。浮いている間は追撃できる。
- エンジンに足したところ（どれも `GVS()` かソルの技のときだけ）：`nmPick`（6P・6S・6H）、`free`（`landRec`＝空中必殺技の着地硬直）、`startAtk`（コマンド投げ）、`special`（`solSpecial`）、ジャンプ（跳び出し4F・空中43F・ハイジャンプ）、空中ダッシュ（前18F・後ろ6F・最速8F目）、後ろダッシュ（全体20F・1〜5F 無敵・1〜15F 空中）、`stepAttack`（資料のキャンセル・6S の空キャンセル・近S→S は遠S）、`stepThrow`（`cfg`：発生・空振りの全体・届く距離・投げ抜け不可・暗転・ガードポイント・投げ無敵）、`landHit`（攻撃レベルのヒットストップ、カウンターの段、始動補正・強制補正、技ごとの R.I.S.C.、クリーンヒット、ダウン、ガードポイント）、`hurtBoxes`（低姿勢 `lowF`）、`throwHit`（投げのダメージ・補正・ダウン）、`ggPre`（RC 不可の技、投げのあとの赤 RC）、`readHuman`（押し続けている S・D＝`inp.hold`。↓を入れたままの←はダッシュの1回目に数えない）。
- 資料に数値がないのでオリジナル（仮）：判定の箱、移動の距離（ジャンプの高さ 340.1＝1.12m で換算）、必殺技で跳ぶ弧の高さ・進む距離、クリーンヒットの境目（ファフニール・サイドワインダーは箱の先 45%）、カウンターの追加ののけぞり・ヒットストップ、空中で当てたときの浮き（のけぞり＝ヒット硬直＋8−ヒット数）、ガンフレイムの火柱の速さ、ヘヴィモブセメタリーの届く距離 2.0m、溜めダストのホーミングジャンプ。サイドワインダーは資料が「着地まで＋8」なので、最低の高さでガード−10 になる全体40Fにした。
- 追加（2026-12-05、利用者の許可）：フィニッシュブロー（`SOL_SP.fin`。ホーミングジャンプ中の jD が当たったあと D＝資料のコンボの「j.DD」。発生11F・HKD+23・80 は資料、持続3F・叩きつけの弧・着地10F は仮）、カウンターブリッツ（`SOL_SP.blitz`。カウンターで当てた技（`a.atk.ch`）の最中に →D、バースト50%。全身無敵・20/20/60・HKD+65 は資料。公式の条件：小技（5P・2P・5K・2K）とキャンセルできない技からは不可、画面端の近くで壁割り（`h.wallBreak`）、最中は相手がバーストできない（`def.noBurst`）。発生・持続・硬直は仮）。
- ギルティでおなじみの動き（2026-12-05、利用者の依頼「ギルティ界隈で当然の動きを当然のように」）：`motion` で ↗＝→・↖＝← とみなす（TK。跳び出し中に押したボタンは空中で出る）、空中投げ（`SOL_THR.air`＝資料 j.6D / j.4D。空振りは着地＋10F＝`landRec`、つかんだらその高さのまま）、ダッシュの慣性（`atk.mom`）、FD ブレーキ（ダッシュ中に FD）、近接ガード（S の `pgNear` を G にも）。届く高さ・慣性の減り方は仮。
- 参考図との比較（2026-12-05）：利用者がくれた Dustloop の判定図（`GGST_Sol_Badguy_Move_References.zip`、34枚。他者の画像なのでリポジトリには入れていない）と見比べ、剣を使う技を 近S・6H・jH に絞り（遠S・5H・6S・2H は拳、2S・jS は足）、5K・遠S・5H・2S・2H・6H・214S の箱を図に寄せた（目分量）。エフェクトは `vfx`（sol.js の `solVfx`）→ `FX.solFx`（game.js。今ある heat_flame・heat_smash・heat_burst・shock_ring・screw・dust を橙で出す）。ガンフレイムは飛び道具が4Fごとに火柱（`pillar`）、ヘヴィモブセメタリーとぶっきらぼうに投げるは投げたときに（`cthrow.vfx`）。
- まだないもの：バンディットブリンガーの「押し合い判定より後ろに当たらない」、タイランレイブ以外の覚醒必殺技のキャンセル、元ネタのコンボのダメージの減り方（今まで の G の 1発ごとに9%）。
- 確認：`_src/tests/sol.py`（PASS 112。資料の JSON を読んで全部の技の発生・ガード・ヒット、溜め、派生、投げ3種、移動、ガトリング、資料のコンボ8本、無敵・低姿勢・ガードポイント、ダメージ）。`ggsys.py` 39（剣の技・素手の技の確認を参考図に合わせて入れ替え）・`modes.py` 24 は技の名前とソルのガトリングに合わせて直した。ベルト `belt/tests/check.py` 99 は変わらず。CPU 同士で 8000F 動かしてエラーなし。実機は未確認。

## 組み立てと確認

```
python3 crime-fight/g/_src/build.py          # crime-fight/g/index.html を作る
# リポジトリ直下で python3 -m http.server 8765 を立ててから（THREE_DIR は three r128 の node_modules/three/）
THREE_DIR=... python3 crime-fight/g/_src/tests/ggsys.py   # 対戦の G（分けた時点で PASS 37）
THREE_DIR=... python3 crime-fight/g/_src/tests/modes.py   # G と T の入力（PASS 24）
THREE_DIR=... python3 crime-fight/g/_src/tests/sol.py     # ソル風の既定キャラが資料どおりか（PASS 112）
THREE_DIR=... python3 crime-fight/g/belt/tests/check.py   # ベルト（PASS 99）
```
- `_src/tests/` のほかのテストは分ける前からの物。動かない物があるのは分ける前から（`../HANDOFF.md` の「基本の攻防の改良」）


## ゲーム映像が消える不具合（2026-12-05）

- `screens.js`：自動画質調整（`perfTick`）を描画前に実行する。`PIX.setLevel` はキャンバスをリサイズして既存の映像を消すため、描画後に呼ぶとそのフレームが真っ黒になっていた。外部モードへ描画を任せる分岐も同じ順序にした。
- 対面表示の `resizeFace`：縦横比を求める前に高さを既存の下限 80px に収める。高さ 451px 未満の画面では計算が負になり、縮小処理を通らず、レンダーターゲットが負またはゼロの高さになっていた。
- 同じ原因を持つ S・G・T の3本へ適用。入口・共有素材・キャラ保存・技の数値は変更していない。
- 回帰テスト：`crime-fight/tests/render.cjs`。ヘッドレス Chrome・WebKit の実際の WebGL 出力を読み、画質の上下・外部モードへの描画委譲・対面表示の縦横切り替えを確認（各ブラウザとも3本合計 PASS 42 / FAIL 0）。修正前の公開版では同じテストが FAIL 33。外部モードの確認は描画用の代役を使い、ベルト・ダンジョン本体の進行をテストするものではない。実機 Safari・iPhone・Android は未確認。

```
THREE_DIR=... PLAYWRIGHT_MODULE=... CHROME=... node crime-fight/tests/render.cjs
```

`PLAYWRIGHT_MODULE` は Playwright のモジュールパス（通常の `node_modules` に入っていれば省略可）、`CHROME` は Chrome の実行ファイル（Mac の標準位置なら省略可）。サーバーはテストが自動で起動する。

Safari と同系統の WebKit で確認するときは `CF_BROWSER=webkit` を付ける（Playwright の WebKit がインストールされている環境）。
