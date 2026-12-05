# とんとん格ゲー T（重撃）— 引き継ぎメモ

2026-12-05 に `crime-fight/` から分けた3本のうちの1本。**格闘ゲーム（T の対戦）が基本で、ダンジョン（見下ろし）はそこから派生した遊び方**。面白くするための独自進化はしてよい（ほかの2本に合わせる必要はない）。

- 公開URL：`crime-fight/t/`（ダンジョンに直接入る：`crime-fight/t/?mode=diablo`、`&p=2`・`&seed=数字`）
- 台帳の id：`crime-fight-t`
- 分ける前の記録（2026-12-04 まで）：`../HANDOFF.md`・`../DESIGN.md`。ダンジョンは `diablo/DESIGN.md`。分けた時点の中身はここに書いてあるとおり。以後はこの作品のメモを正にする

## 担当の範囲（ここだけ直す）

| 直してよい | 中身 |
|---|---|
| `crime-fight/t/_src/` | 戦う仕組み（fighter.js・game.js ほか）、タイトル（head.html・screens.js・arcade.js）。組み立てると `crime-fight/t/index.html` |
| `crime-fight/t/diablo/` | ダンジョン一式（data・common・method・view・lib・assets・tests） |
| `crime-fight/t/manual.html` | この作品の説明書。遊び方・数値を変えたら同じコミットで直し、更新履歴の先頭に1行足す |
| `crime-fight/t/HANDOFF.md` | このメモ |

**直さない（共有・凍結）**：`crime-fight/assets/`・`crime-fight/tex/`（素材）、`crime-fight/_src/`・`crime-fight/index.html`（入口）、`crime-fight/s/`・`crime-fight/g/`（ほかの2本。G のベルトも含む）、`data/works.json`、`monster-smith/`（読むだけ）。必要なら改修報告の「残っている問題」に書いて、push できる担当に頼む。

## 分けたときの形

- 戦い方は T に固定（`screens.js` で `MODE = 'T'`）。戦い方の選択欄（`#secModes`）は CSS で隠している。テストが G の切り替えに使うので、ボタンと S・G の処理は**まだ中に残っている**。要らなければこの作品の中で消してよい（消したら `_src/tests/` も合わせる）
- **ベルトの部品はもう借りていない**：分ける前はベルトのフォルダから4つ読んでいた。今は複製した `diablo/lib/`（`belt-tuning.js`・`rng.js`・`sound.js`・`shards.js`）とガラスの音 `diablo/assets/snd/` を読む。中の名前（`window.BELT`・`BELT.rnd`・`BELT.sound`・`BELT.shards`）は分けたときのまま。この作品の中なら名前を変えてもよい
- 素材は1つ上を読む：`../assets/`（効果音・エフェクトの絵・BGM・見本の体・見本の技）、`../tex/`。モンスターの見た目は `../../monster-smith/monster-core.js`（読むだけ）
- キャラは入口と共通：IndexedDB `crimeFight`、localStorage `crimeFight.pick.*`・`crimeFight.face.*`。**この名前は変えない**（入口・ほかの2本と共有）
- ランキング・設定（`crimeFight.ranking`・`crimeFight.crt` など）も今は3本で同じ名前。この作品だけのものにしたいときは、新しい名前 `crimeFightT.<項目>` を使う（古い名前は消さない）
- `index.html` には基本設計ブロック（IZ-GAME-BASE）が入っている。組み立て直しても引き継がれる

## 組み立てと確認

```
python3 crime-fight/t/_src/build.py          # crime-fight/t/index.html を作る
# リポジトリ直下で python3 -m http.server 8765 を立ててから（THREE_DIR は three r128 の node_modules/three/）
THREE_DIR=... python3 crime-fight/t/_src/tests/tsys.py    # 対戦の T（分けた時点で PASS 40）
THREE_DIR=... python3 crime-fight/t/_src/tests/modes.py   # G と T の入力（PASS 24）
THREE_DIR=... THREE160_DIR=...(three 0.160) node crime-fight/t/diablo/tests/check.js   # ダンジョン（PASS 81）
```
- `_src/tests/` のほかのテストは分ける前からの物。動かない物があるのは分ける前から（`../HANDOFF.md` の「基本の攻防の改良」）

## 対戦用の見本キャラ（2026-12-05）

`_src/src/t-sample.js` で見本キャラの対戦・トレーニング用の技を定義する。取り込みキャラとダンジョンは従来の技を使う。見本の立ち・しゃがみ・立ち途中の打撃、連係と踏み込み技は公開技表の発生、持続、硬直、段、硬直差を参照。リーチと押し戻しは本作のフィールドに合わせる。ヒット時・ガード時の硬直短縮がある技は空振りの全体フレームと分けて扱う。

[参照した技表](https://wavu.wiki/w/index.php?title=Jin_movelist&oldid=62015)

```
THREE_DIR=... node crime-fight/t/_src/tests/t-sample.cjs
```

このテストは実際の入力処理・フレーム進行・当たり処理を Node.js で実行する。ブラウザ描画はテストに含まない。


## 横移動と差し返し（2026-12-05）

対戦とトレーニングで奥・手前にステップできる。攻撃は入力時の軸を保持し、追尾技は攻撃中に相手を向く。ステップは無敵ではなく、攻撃の軸と食らい判定の距離で判定する。フレームと移動量は `t-axis.js` の本作向け調整値。相手の空振りに硬直中に当てると差し返しと表示する。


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
