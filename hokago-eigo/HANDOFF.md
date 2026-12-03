# 放課後えいご 引き継ぎ

中学英語に苦手意識がある子向けの、会話を聞いて学ぶWebアプリ（試作）。設計の全体は `DESIGN.md`。

## 動かし方

リポジトリ直下で `python3 -m http.server 8000` → http://localhost:8000/hokago-eigo/
（ファイルを直接開くと教材の JSON を読めない）

## 改修してよい範囲

- このフォルダの中だけで完結している。サイト共通の `common/`・`shared/` は使っていない。
- 教材を増やす・直すだけなら `content/` の JSON だけを触る（コードの変更は不要）。

## つなぎ目（形を変えるときは使っている側も直す）

| つなぎ目 | 使っている所 |
|---|---|
| 会話 JSON の項目（`DESIGN.md` 3章の表） | `js/app.js`・`js/store.js`・`tools/check_content.py` |
| `map.json` の item id | 会話 JSON の `items`・`marks`・`focus`、`chat.json` |
| `catalog.json` の `characters` のキー（you/mio/sora/brown） | 会話 JSON の `speaker`、`tools/build_audio.py` の `SAY_VOICES` |
| 挿絵の名前（`scene.art`）と `data-obj` | `js/art.js` の `scenes`（新しい場面を足すならここ） |
| 効果音の名前（`sfx`） | `js/sfx.js` の `PRESETS` |
| 保存キー `hokagoEigo.state` | `js/store.js`。名前を変えると利用者の記録が消えるので変えない |

## 教材を一話追加する

1. `python3 hokago-eigo/tools/new_episode.py e05-xxxx`
2. `content/episodes/e05-xxxx.json` を書く（新しい表現は `content/map.json` の items にも）
3. `python3 hokago-eigo/tools/check_content.py` → エラー 0
4. 人の確認（英語の自然さ・段階・*it* の指す物・話者の交代）
5. 音声：Mac で `python3 hokago-eigo/tools/build_audio.py e05-xxxx`（または `--rec フォルダ`）→ `audio/e05-xxxx.mp3` と区間が入る
6. `node hokago-eigo/tests/smoke.cjs`

## 素材

- 挿絵・表情はインラインSVG（`js/art.js`）、効果音は Web Audio で合成（`js/sfx.js`）。画像・音声ファイルは今のところ無い。
- 収録音声は `audio/<会話id>.mp3`（64kbps モノラル、30秒で約240KB）。

## 確認用スクリプト

- `python3 hokago-eigo/tools/check_content.py`（教材の検査）
- `node hokago-eigo/tests/smoke.cjs`（ヘッドレス Chromium で通し確認。合成音声は偽物に差し替え、収録音声の経路は ffmpeg の試験音で確かめる）
- iPhone Safari の実機確認は `DESIGN.md` 4章の表を使う。
