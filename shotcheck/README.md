# shotcheck — 固定視点の撮影と参照画像の見比べ（AI向け）

**主にAI（Claude Code など）が使う道具です。** 画面の見た目を直したあと、ゲームを毎回同じ条件で撮影し、
参照画像や前回と比べます。ゲームを起動して歩き回って角度を探す手間と、画像を何枚も読むコストを減らすのが狙いです。
**見た目の合否は人が決めます。** 数値は目安で、AIが合否を言い切るためのものではありません。

## AIの使い方（節約の手順）

1. 直す前に、基準を撮っておく：`npm run shots -- --config <設定> --label before`
2. 直したあとに撮る：`npm run shots -- --config <設定> --label after`
   - 直した場所に関係する視点だけでよければ `--only v1,v3` で絞る（撮る数・見る画像が減る）。
3. **まず数字だけ見る**：`npm run diff -- --a <before> --b <after>`
   - 変わってほしくない視点の「平均絶対差」が 0.5 を超えたら、意図しない変化です。
   - 変わってほしい視点は、大きく変わっているかを数字で確かめます。
4. 画像を読むのは、**数字が動いた視点だけ**にする。全視点を毎回読まない。
5. 人に見てもらうときは、`sheet.png`（参照｜撮影の並び）を報告に添える。
6. 「見た目が良くなった」とは言い切らない。人の判断を待つ（判定は下のビューアに残せる）。

人は `sheet.png` を開くだけで確認できます。細かく見比べたいときだけ、手元で `npm run view` を使います。

ゲーム側の準備（最初の1回だけ）は [docs/INTEGRATION.md](docs/INTEGRATION.md)。

## 準備

Node.js 18 以上。`shotcheck/` で次を実行します。

```
npm install
npx playwright install chromium
```

- 使う npm パッケージは `playwright`（版を固定）と、デモ用の `three@0.128.0` だけです。
- Linux で日本語が豆腐（□）になるときは、日本語フォントを入れてください（例：`sudo apt-get install fonts-noto-cjk`）。macOS は不要です。

## コマンドの詳しい使い方

### 撮影

```
npm run shots -- --config examples/demo/shots.config.json --label fix-light
npm run shots -- --config <設定> --only v1,v3          # 一部の視点だけ
npm run shots -- --config <設定> --renderer gpu --headed   # GPU で画面を出して確認
```

| オプション | 意味 |
|---|---|
| `--config` | 設定ファイル（必須） |
| `--label` | 実行フォルダ名に付ける文字（英数字・`_`・`-` に整え、30文字まで） |
| `--renderer` | `swiftshader`（既定・毎回同じ絵になる）か `gpu`（環境で結果が変わる） |
| `--headed` | ブラウザの画面を出す（調べもの用） |
| `--only` | 撮る視点を id のカンマ区切りで指定 |

結果は `<outDir>/<project>/<日時>[_<label>]/` に入ります。

```
v1.png …        視点ごとの画像
manifest.json   撮影条件・コミット・視点・コンソールエラー
sheet.png       一覧画像（左＝参照、右＝撮影）
verdict.json    ビューアで付けた判定（あとから作られる）
```

`<outDir>/<project>/index.json` は撮影のたびにディスクから作り直します（新しい順）。

### 一覧画像を作り直す

```
npm run sheet -- --run shots/demo/20261202-210511_fix-light [--refs examples/demo/refs]
```

`--refs` を省くと、manifest に記録された設定ファイルの `refsDir` を使います。

### 数値で比べる

```
npm run diff -- --a shots/demo/<前回> --b shots/demo/<今回>
npm run diff -- --a shots/demo/<今回> --b examples/demo/refs --threshold 3
npm run diff -- --a <A> --b <B> --json
```

視点 id（ファイル名）で組にして、平均輝度A・平均輝度B・平均絶対差・大差画素%（チャンネル差が32を超える画素の割合）を表にします。
片方にしかない視点は「片側のみ」と出し、終了コードには影響しません。
平均絶対差が `--threshold`（既定 2.0）を超えた視点が1つでもあれば終了コード 1 です。
A と B の大きさが違うときは、A を B の大きさにそろえて計算します。

### ビューア

```
npm run view -- --config examples/demo/shots.config.json
npm run view -- --dir shots --refs examples/demo/refs --port 5180
```

表示された `http://127.0.0.1:5178/...` をブラウザで開きます（自動では開きません。既定ポート 5178、使用中なら次の番号）。

- 上：プロジェクト、比べる元 A・B（「参照画像」か撮影の回）、表示方法のタブ
- 左：視点の一覧と判定バッジ　右：数値・輝度ヒストグラム・判定
- 表示方法：1 並べる／2 重ねる（不透明度）／3 スライド（境界線をドラッグ）／4 差分（強調 1〜10）／5 点滅（Space で一時停止）／6 一覧
- キー：`←` `→` で視点を移動、`1`〜`6` で表示方法、`Space` で点滅の一時停止
- 判定（合格・保留・不合格＋メモ）は B の回の `verdict.json` に保存されます。「判定をテキストでコピー」で報告に貼れます。

`--config` を付けると `outDir`・`refsDir`・`project` を設定から取ります（`--dir`・`--refs` を付ければそちらが優先）。

## 設定ファイル（shots.config.json）

ゲームごとに1つ。相対パスは設定ファイルのあるフォルダが基準です。例は `examples/demo/shots.config.json`。

| 項目 | 型 | 必須 | 既定 | 決まり |
|---|---|---|---|---|
| project | 文字列 | ○ | – | 小文字英数字・`_`・`-`、1〜40文字 |
| root | 文字列 | ○ | – | 存在するフォルダ。ここを HTTP で配信する |
| entry | 文字列 | | `index.html` | root の中にあるファイル |
| query | 文字列 | | `""` | URL に `?<query>` として付ける（通常 `shot=1`） |
| viewport.width / height | 整数 | | 1280 / 720 | 320〜3840 |
| viewport.deviceScaleFactor | 数 | | 1 | 1 か 2 |
| renderer | `swiftshader` / `gpu` | | `swiftshader` | |
| capture | `page` / `canvas` | | `page` | `canvas` は canvasSelector の要素だけを撮る |
| canvasSelector | 文字列 | | `canvas` | capture が canvas のときだけ使う |
| readyTimeoutMs | 整数 | | 30000 | 1000〜120000 |
| settleFrames | 整数 | | 3 | 1〜30（撮影前に描くフレーム数） |
| seed | 整数 | | 12345 | `Math.random` の種 |
| failOnConsoleError | 真偽 | | true | エラーがあれば終了コード 1 |
| refsDir | 文字列 | | `refs` | 参照画像 `<refsDir>/<視点id>.png`（`.jpg` `.jpeg` `.webp` も可） |
| outDir | 文字列 | | `shots` | 撮影結果の置き場 |
| views | 配列 | ○ | – | 1〜12件。下の表 |

views の各要素：`id`（英数字・`_`・`-`、1〜40文字、重複不可）、`label`（40文字以内）、
`camera.position`・`camera.target`（有限の数を3つ）、`camera.fov`（10〜120）、`hookArgs`（任意のオブジェクト。フックにそのまま渡す）。
視点は、ゲームを `?shotdev=1` で開いて F9 を押すと集められます（docs/INTEGRATION.md）。

## 終了コード

| コード | 意味 |
|---|---|
| 0 | 成功 |
| 1 | コンソールエラーがあった（failOnConsoleError=true）／diff でしきい値を超えた |
| 2 | `window.__SHOT__` が見つからない／`ready()` がタイムアウト |
| 3 | WebGL が使えない |
| 4 | 設定ファイルが正しくない |

## 毎回同じ絵にするための仕組み

- `swiftshader`（ソフトウェア描画）のヘッドレス Chromium で撮る。Playwright の版も固定。
- `Math.random` を種つき（mulberry32）に置き換える。
- ゲームのループを `freeze()` で止め、`renderOnce()` で必要な分だけ描く。

同じゲームの状態で撮り直して `npm run diff` の平均絶対差が 0.5 以上になるなら、
止まっていないアニメーション・種のない乱数・時刻で動くシェーダー・読み込みを待っていないテクスチャを疑ってください。

## フォルダ

```
bin/       shots.mjs sheet.mjs diff.mjs view.mjs（コマンド）
lib/       server.mjs config.mjs seed-random.js imagemath.js
hook/      shot-hook.js（ゲームに入れる補助）
viewer/    index.html（ビューア）
docs/      INTEGRATION.md、selfcheck/（ビューアの確認用スクリーンショット）
examples/  demo/（確認用デモ・参照画像）、demo-error/（エラーを出すデモ）
```

外部への通信はしません（CDN・Webフォントなし）。サーバーは 127.0.0.1 だけで待ち受けます。
