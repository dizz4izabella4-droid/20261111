# ３Dキャラクター制作（chara-studio）— 引き継ぎメモ

改修を始める前に、このメモだけ読めば着手できるように書いています。コード全体を読み直す必要はありません。

最終更新：2026-12-01

## これは何か

「頭」「体」「合体」の3タブで、3つのアプリを切り替える**統合版の外枠**です。外枠は `chara-studio/index.html` の1ファイルだけです。

| タブ | 中身（iframe） | フォルダ | 作り |
|---|---|---|---|
| 頭 | 顔＋髪 | `head-studio/` | 素のHTML（ビルドなし） |
| 体 | スペアボディ | `spare-body/` | Vite（`_src/` でビルド） |
| 合体 | アッセンブル！ | `parts-studio/` | Vite（`_src/` でビルド） |

- 各アプリはタブの中で開いたまま。切り替えても作業中の状態は消えない。
- 「保持」：外枠がそのアプリの書き出しを走らせ、ダウンロードされるはずのGLBを横取りして IndexedDB（`charaStudio` / `parts`、キー `head`・`body`）に保存する。
- 「合体」：保持した体→頭の順に、アッセンブルへドロップと同じ形で渡す。
- 各アプリは単体でも開け、書き出しボタンもそのまま使える。

## 改修の決まり（コストを抑えるため）

- **更新するのは統合版の部品だけ**：`chara-studio/`、`head-studio/`、`spare-body/`、`parts-studio/`。
- **凍結（直さない）**：`elena-head/`（顔）、`hair-studio/`（髪型）。どちらも統合済み。ただし次の共有部品は「頭」が使っているので、**中身の形（関数名・引数）を変えない**：
  - `hair-studio/anime-gen.js`（アニメ髪の生成）
  - `elena-head/hairgen.js`（`HairGen.assemble`：顔GLBに髪を足す）
  - `elena-head/pasteface.js`（正面の絵を貼る）
  - `elena-head/prompt.txt`（ChatGPT用プロンプト）、`elena-head/faces/paste.glb`・`paste-old.glb`（貼り付け用の頭 新・旧）
- 改修は**1つのタブ（アプリ）に閉じる**。下の「つなぎ目」を変えない限り、ほかのアプリは読まなくてよい。
- 一覧（GALLERY）の更新日は「３Dキャラクター制作」1件にまとめて出る（台帳 `data/works.json` の `historyPaths`）。頭・スペアボディ・アッセンブルは統合表示（灰色）。

## 素材の条件

- **正面の絵（頭に貼る画像）**：真正面・髪なし・影なし・無地の背景。**背景は肌の色から離れた色**（青・緑など）にする。白やベージュの背景だと目や顔の輪郭を見つけられず、貼れない。PNG か JPEG、長辺1024〜2048px 程度（貼るときに長辺1536pxへ縮小する）。作り方は `elena-head/prompt.txt`（ChatGPT用プロンプト）。
- **頭のモデル**：`elena-head/faces/` に置き、`faces.json` に登録する。頭タブで選べるのは id が `paste` と `paste-old` のものだけ（`head-studio/index.html` の `initFaces`）。貼り付け用の頭は GLB の extras に `paste_head`（目・口・あご先の位置）が必要。

## つなぎ目（ここを変えたら外枠も直す）

外枠の `EXPORT` と `$('merge').onclick` が、次の3つだけに頼っています。

1. **頭**：iframe の `window.exportCombined()`（`head-studio/index.html` のトップレベル関数）を呼ぶと、`<a download="…_完成.glb">` で髪つき合体GLBを書き出す。
2. **体**：ボタンの文字が「**傀儡用に書き出す**」を含むボタンを押すと、`<a download="spare_body.glb">` でGLBを書き出す（`spare-body/_src/src/main.ts` の `glbBtn`）。**ボタンの文字を変えると保持が止まる**。
3. **合体**：アッセンブルの `window` に `drop` イベント（`DataTransfer` にGLBの `File`）を送ると読み込む（`parts-studio/_src/src/ui.ts` の `drop` ハンドラ）。

書き出しは「`download` 属性つきの `<a>` を `click()` し、`href` が `blob:`」であれば横取りできます。この形を変える場合は外枠の `captureDownload` も直してください。

## 確認（公開前に1回）

リポジトリ直下で：

```bash
python3 -I chara-studio/tests/smoke.py
```

PASS / FAIL が7行出ます（頭タブ・絵を貼る・頭を保持・体を保持・合体2部品・再読み込み後の保持・エラー0件）。three.js r128 をCDNから読めない環境では、`THREE_DIR=<node_modules/three の場所>` を付けて実行します。

小さな改修では、直したタブだけ単体で開いて確かめれば十分です。重い通し確認は公開前だけ。

## 公開・更新日

- `main` に push すると、GitHub Actions（`.github/workflows/update-history.yml`）が `data/history.json` を自動で集計し直してコミットします。**手で `build_history.py` を回す必要はありません**。
- そのため push 直後に `main` が1コミット進むことがあります。次の push が拒否されたら `git pull --rebase` してから push し直してください。

## 改修後の報告の形（別のAIが改修したとき）

push できないAIは、リポジトリ直下の `AGENTS.md` の「納品のしかた」（zip＋改修報告.md）に従ってください。push できる場合も、報告の中身は同じです。

全ファイルの再出力はいりません（読む側も書く側もコストがかかるため）。中身は git に残っているので、**次の短い報告だけ**を返してください。

```
【改修報告】
- コミット: <ハッシュ>（ブランチ main / push 済みか）
- 触ったタブ: 頭 / 体 / 合体 / 外枠
- 変えたファイル: <パス>（1行で何を変えたか）
- つなぎ目の変更: なし / あり（あれば上の1〜3のどれを、どう変えたか）
- 凍結・共有部品への変更: なし / あり（あれば理由）
- 確認: smoke.py の結果（PASS 7 / FAIL 0 など）。単体確認だけならその旨
- 残っている問題・未確認: <あれば>
```

受け取った側は、この報告と `git show <ハッシュ> --stat`（必要なら該当ファイルの差分だけ）を見れば追えます。このメモ（HANDOFF.md）に書いた決まりやつなぎ目が変わったときは、メモも一緒に直してください。

## 調整待ち（2026-12-01 時点）

- 合体で、首と頭の間に約55mmの隙間が出る（アッセンブルの警告）。
- スペアボディとアッセンブルはPC向けの画面。スマホでは窮屈。
