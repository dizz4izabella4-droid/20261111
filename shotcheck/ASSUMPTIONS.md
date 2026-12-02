# ASSUMPTIONS（仕様書 Section 0 の 2〜4 に基づく判断の記録）

## 置き場所・環境
- 仕様書 SHOTCHECK_SPEC.md はリポジトリ直下に無く、依頼に添付されたファイルとして受け取った。それを正として実装した（リポジトリには写していない）。
- 作業開始時 `shotcheck/` は存在しなかったので、新しく作った。
- `playwright` は版を `1.63.0` に固定した（この環境に入っている Chromium と同じ版。Chromium の版が変わると swiftshader の絵が変わり得るため、固定が再現性にも合う）。
- `npm install` が作る `package-lock.json` は、レイアウト表に無いが、依存の版を固定するためにコミットする。
- Linux の確認環境には日本語フォントが無かったため、OS に `fonts-noto-cjk` を入れた（npm 依存ではない。フォント指定の "Noto Sans CJK JP" が使われる）。README に Linux での入れ方を書いた。
- `shotcheck/` は直下に index.html を持たないので、`data/works.json` には登録していない（tools/build_history.py は作品扱いしない。仕様の「全ファイルを shotcheck/ の中に」にも合う）。
- 実行フォルダ名・createdAt はその機械のローカル時刻。この確認環境は UTC なので +00:00 になっている。

## デモ
- デモの設定は `root` = `../..`（shotcheck/）、`entry` = `examples/demo/index.html`、`outDir` = `../../shots`（どのデモも shotcheck/shots/ に出る）。
- demo-error の project は `demo-error`、refsDir は `../demo/refs`。
- デモの `skipIntro` はクリックと同じく「オーバーレイを消してループを開始」する（ループが回っている状態で freeze() を試すため）。
- デモの `stopLoop` は rAF を止めたうえで、回る箱を決まった時刻（SHOT_TIME=0.8）の姿にそろえる。止めた瞬間の角度は毎回違うので、そろえないと A3 を満たせない。INTEGRATION.md にもこの書き方を勧めた。
- 回る箱は大きめ（1.8）・速め。freeze を無効にした対照実験で平均絶対差 0.87〜1.33（v2・v4）となり、A3 のしきい値 0.5 で壊れた freeze を検出できることを確かめた（小さい箱では 0.07〜0.19 で検出できなかったため変更）。
- 参照画像 `examples/demo/refs/v1〜v4.png` は、最終版のデモで1回撮影した結果（ラベル refs）をそのまま写したもの。

## 設定・引数
- `label` は省略可（既定 ""）。`camera.fov` は必須。未知の項目は無視し、setView にはビューを丸ごと渡す（label・hookArgs は既定値で補う）。
- CLI の相対パスは、npm を実行したフォルダ（`INIT_CWD`、無ければ cwd）を基準にする。
- `--label` の整え方：使えない文字の並びを `_` 1つに置き換え、前後の `_` を削り、30文字まで。manifest の `label` も整えた後の文字（無ければ ""）。
- 同じ名前の実行フォルダが既にあれば `-2`, `-3` … を付ける。
- 実行フォルダは ready() が通ってから作る（フック無し・タイムアウトでは何も残らない）。index.json は manifest.json のあるフォルダだけを載せる。
- 仕様に無い失敗の終了コード：引数の誤り（不明なオプション、--renderer・--only・--threshold・--port の値、存在しないフォルダ）は 4。ブラウザが起動できないときは 3。ページを開けない・ready() が失敗（reject）・setView の失敗やタイムアウト・canvas 要素を撮れないときは 2。予期しない内部エラーは 1。
- setView のタイムアウトは readyTimeoutMs を使う。
- ページエラー（pageerror）は、そのメッセージ文字列を consoleErrors に入れる。

## 一覧画像（sheet）
- 見出しの label が空なら `-` を出す。参照・撮影とも幅 760px ちょうどに拡大縮小する（縦横比は保つ）。
- 撮影画像が無い視点は「画像なし」の灰色の箱。
- `npm run sheet` で `--refs` を省くと、manifest.configPath の設定の refsDir を使う。読めなければ全部「参照なし」。
- GPU モードでも、一覧画像は別に起動するヘッドレス Chromium で作る。

## diff
- 実行フォルダは manifest.json の views で組を作る（sheet.png を視点と間違えないため）。manifest の無いフォルダは画像ファイル名（拡張子を除く）で組を作り、同名があれば png > jpg > jpeg > webp の順で採用。
- 大きさが違うときは A を B の大きさにそろえる（ビューアと同じ）。
- 表の後に「しきい値を超えた視点」を1行出す。`--json` は表示と同じ桁に丸めた数値と `exceeds` を出す。

## ビューア
- `--dir`・`--refs` は `--config` の値より優先。どちらも無ければ outDir は `./shots`、参照画像なし（/api/refs は []）。
- 初期のプロジェクトは URL の `?project=` で渡す（`--config` のとき表示する URL に付ける）。/api/projects と /api/refs は名前の配列を返す。/api/runs は index.json（無ければディスクから作った一覧。書き込みはしない）。
- PUT /api/verdict は、仕様の 400 に加えて：実行フォルダ（manifest.json）が無ければ 404、判定の形が違えば 400、Host が 127.0.0.1/localhost 以外なら 403（DNS リバインディング対策）。本文は形式どおりに整えて保存（status は pass/hold/fail か省略、memo は500文字まで）。
- 左の視点一覧は B の回（次に A の回）の視点。A・B とも参照画像なら参照画像のファイル名。判定が無い視点のバッジは灰色の枠で「未判定」。
- 「平均輝度 差」は B − A。差分画像は画素ごとの |ΔR|・|ΔG|・|ΔB| の平均 × 強調。
- 画像が無いとき：並べるでは各半分に「画像なし」、重ねる・スライド・差分・点滅では「A：画像なし」「B：画像なし」と出す。
- 画面内の A・B の小さな札（並べる・スライド・点滅）と、スライドの「境界線をドラッグして動かします」は表示の説明であり、機能の追加ではない。
- メモだけ書いて状態を押していない視点は status なしで保存し、未判定として数える。コピー文はメモが空なら ` - <memo>` を付けない。メモの改行は空白にする。
- テキスト入力・選択欄・スライダーにフォーカスがある間はキー操作を無視する。選択欄・スライダー・ボタンは操作後にフォーカスを外し、キー操作が効くようにした。
- まだ判定の無い回を開くと verdict.json の 404 がブラウザのコンソールに出るが、想定どおり（未判定として扱う）。

## フック・サーバー
- setView の position はワールド座標として扱い、カメラに親（リグ）があれば親の座標系に直す。ベクトルは `camera.position.clone()` で作り、グローバル THREE を使わない。
- F9 の位置・前方向はカメラのワールド行列から取る。`shot=1` と `shotdev=1` が両方あれば shot を優先。shot モードで stopLoop が無ければ例外を投げる。
- 静的サーバーは、無い /favicon.ico に 204 を返す（Chromium が勝手に取りに来て 404 のコンソールエラーになるのを防ぐ）。全応答 Cache-Control: no-store。フォルダへの要求には index.html を返す。
