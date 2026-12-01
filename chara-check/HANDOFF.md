# キャラ診断（chara-check）— 引き継ぎメモ

最終更新：2026-12-01（スマホ用の軽量化を追加）

3Dキャラ（GLB）が、格闘（crime-fight）やスマホ対戦で使える規格・重さになっているかを調べる道具です。
計画書「自作キャラクター・オンライン対戦格闘ゲーム」の段階1（既存ツールの出力確認）と7章（スマホ軽量化）・段階6の前の性能確認にあたります。

## 中身

| 場所 | 役割 |
|---|---|
| `index.html` | 診断（ブラウザ。1ファイル）。three.js r128 を CDN から読む（格闘と同じ版） |
| `light.html` | **スマホ用の軽量化**（ブラウザ。Mac のコマンドと同じ内容。端末の中だけで処理） |
| `lib/light-core.js`・`lib/basis_encoder.wasm` | `light.html` の部品（`_src/` からビルドした結果。手で直さない） |
| `_src/light-core.mjs` | 上の元。直したら `cd chara-check/_src && npm install && npm run build` で `lib/` を作り直し、両方コミットする |
| `tests/light.py` | `light.html` の確認（ヘッドレス Chromium） |
| `mac/optimize.mjs` | Mac 用の軽量化コマンド（配布・スマホ向けの軽い版を作る。原本は変えない） |
| `mac/package.json` | 軽量化コマンドの部品（glTF-Transform・meshoptimizer・sharp・ktx2-encoder） |
| `tests/smoke.py` | 確認用（ヘッドレス Chromium） |

## 診断（index.html）

- GLB を選ぶ／ドロップ。ファイルは端末の中だけで調べる（送信しない）
- 判定（◎△✕）：重さ15MB（格闘の計量）、三角形5,000〜15,000、画像の最大辺512〜1024px、GPUの画像メモリ32MB、描画の回数8、骨（スキン）、**格闘の rig.js が必要とする骨15本**、身長（単位 m）、上方向 +Y、足もと 0、前の向き（見本と同じ +Z）、左右（_l が +X）、対応していない拡張・外部URI
- 参考：休みの姿勢（A字/T字）、腰の高さ（見本比）、モーフ、独自の頂点情報（_SOFTNESS など）、格闘のデータ（名前・重さ・技）
- 見本は `crime-fight/assets/spare-body-sample.glb`（読むだけ）。骨の名前の違いも一覧
- 大きさは**骨で動かした後の頂点**で測る（量子化・メッシュ圧縮した GLB でも正しい）
- 「診断結果を保存」で JSON（ほかのAIへの引き継ぎ・記録用）
- **スマホ性能測定**：対戦と同じ内部解像度 960×540 で、キャラを2体（または4体）動かし続けて12秒。平均fps・1%低・25ms超のフレーム数・準備時間（読み込み＋シェーダー準備）。判定は 平均57以上かつ1%低45以上＝60fps可、平均29以上＝30fpsなら可。記録は localStorage `charaCheck.bench`（最大30件）

## 軽量化コマンド（Mac）

```bash
cd chara-check/mac && npm install        # 初回だけ
node optimize.mjs キャラ.fighter.glb      # → キャラ.light.glb（画像1024px以下・重複除去・独自の頂点情報を外す）
node optimize.mjs キャラ.glb 出力.glb --tex 512 --jpeg          # さらに軽く
node optimize.mjs キャラ.glb 配布.glb --simplify 0.7 --meshopt  # 三角形を減らし、メッシュ圧縮
node optimize.mjs キャラ.glb 配布.glb --ktx2                    # 画像を KTX2 に（GPU のメモリが約1/4〜1/8）
node optimize.mjs --help
```

- **KTX2**：ktx2-encoder（Basis Universal の WebAssembly 版）を使うので、Mac に別のツールを入れる必要はない。画像の使われ方で方式を変える：色（baseColor・emissive）＝ETC1S・sRGB、法線マップ＝UASTC＋zstd・線形、そのほか＝ETC1S・線形。大きさは2の累乗に合わせ（`--tex` 以下）、ミップマップも作る。見本では 画像1.85MB→0.12MB、GPU上 約5.3MB→約1.3MB
- KTX2 の版を表示するには three の KTX2Loader と Basis の変換部品が要る。キャラ診断は KTX2 の GLB を開いたときだけ r128 の ES モジュール版 KTX2Loader を読み込む（importmap）

- 格闘のデータ（`asset.extras.crimeFight`：名前・技）はそのまま残す
- `--meshopt`・`--ktx2` の版は格闘では読めない（計量は glTF を直接組み直すため。格闘は r128 の通常版で KTX2Loader がない）。配布・表示用。キャラ診断では表示できる
- `--simplify` は顔・指が崩れることがあるので、診断の「見た目」で確認する
- 見えない面を削るのは格闘の「計量」の方が得意（こちらは画像と重複が中心）

## 確認のしかた

```bash
# リポジトリ直下で。three r128 を CDN から読めない環境は THREE_DIR に node_modules/three（0.128.0）
THREE_DIR=... python3 -I chara-check/tests/smoke.py [調べたいGLB ...]
```

## わかっている問題

- **実機（iPhone・Android・Mac）の fps は未確認**。ヘッドレス Chromium（ソフト描画）でだけ動作を確かめた（そこでは約27fps）
- KTX2 の表示はヘッドレス Chromium（BC7 に変換）でだけ確認。iPhone（ASTC）・Android（ETC2/ASTC）では未確認
- 性能測定の動きは骨を揺らすだけの簡易なもの（実際の技の動きより軽い可能性）

## スマホ用の軽量化（light.html）

- 流れ：GLBを選ぶ → 「格闘で使う用」か「スマホ配布・表示用」を選ぶ → 軽くする → 保存（または共有・ファイルに保存）／「診断で確認する」
- 「格闘で使う用」＝画像を1024px以下・透明なしをJPEG（形式はそのまま。格闘で読める）。「配布・表示用」＝512px・KTX2・メッシュ圧縮（格闘では読めない）。「細かく決める」で個別に変えられる
- 診断ページとは IndexedDB `charaCheck`（ストア `handoff`）で受け渡す（`#handoff`。受け取ったら消す）。診断の「このキャラを軽くする →」、軽量化の「診断で確認する」
- 画像の処理は canvas（縮小・JPEG）と ktx2-encoder（KTX2。wasm は `lib/` から読む）。Mac 版との違い：sharp の代わりに canvas を使うため、画質・色が少し違うことがある
- 確認：`THREE_DIR=... python3 -I chara-check/tests/light.py`（見本で ALL PASS。見本 2.30MB → 0.48MB／配布用 0.16MB）
- **未確認**：実機（iPhone・Android）。特に、大きいモデル・大きい画像でメモリ不足にならないか、iPhone の保存・共有の動き、KTX2変換の所要時間。ヘッドレスのブラウザ（Chromium）だけで確かめた
