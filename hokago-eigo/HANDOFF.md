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

- 音楽室の挿絵とミオの小窓は添付画像を切り分けた WebP（`assets/scenes/`・`assets/portraits/`）。その他の場面と、二本のギターなどを区別する見取り図はインラインSVG（`js/art.js`）。効果音は Web Audio で合成（`js/sfx.js`）。
- 添付10枚を51点に分割し、4点を使用・47点を保管。元画像は `assets/archive/originals/`、未使用の分割画像は `assets/archive/panels/`。アプリは保管画像を読み込まない。
- `assets/manifest.json` に元画像名・SHA256・切り出し座標・採用状況・理由を記録。詳細は `assets/README.md`。
- ミオはギター演奏画像に合わせて紫の服・オレンジ色の髪の子を採用。小窓の `idle/listen/shy` は通常顔、`talk/surprised` は問いかけ顔、`smile` は笑顔を使う。素材のない表情を口形として捏造しない。
- 収録音声は `audio/<会話id>.mp3`（64kbps モノラル、30秒で約240KB）。

## 確認用スクリプト

- `python3 hokago-eigo/tools/check_content.py`（教材の検査）
- `node hokago-eigo/tests/smoke.cjs`（ヘッドレス Chromium で通し確認。合成音声は偽物に差し替え、収録音声の経路は ffmpeg の試験音で確かめる）
- iPhone Safari の実機確認は `DESIGN.md` 4章の表を使う。

## 追加部品（addons/、2026-12-05 に追加）

- `addons/parent.html`：保護者・先生ページ（記録の保存・復元、学習のようす）。`backup.js`・`report.js` を使う。
- `addons/episode-editor.html`：会話一本の JSON を作るフォーム。出力後は `tools/check_content.py` を通す。
- `addons/art/`：画像の依頼文づくりと取り込み（`art-studio.html`）、点検（`art_check.py`）。
- `js/art.js` は `assets/art-index.json` を読む（`addons/art/wire_art.py` で接続済み）。無い画像は従来の画像・SVG にもどる。
- 会話は e01〜e20。e17〜e20（中3の文法）は英語の段階・自然さを人が確認していない。e05〜e20 の収録音声はない（合成音声）。

## 音声（Kokoro、2026-12-05）

- `tools/build_voices.py`：アプリが読み上げる英文（約400）を一文ずつ MP3 にし、`audio/clips.json` に対応表を書く。配役は中の `VOICES`。手順は冒頭の説明。
- `addons/voice-fix/`：一文ずつ試聴して読みを直すツール（自分のパソコンで動かす）。直した内容は `content/voice-fixes.json` に保存し、`build_voices.py` が読む。
- アプリ側（`js/player.js` が clips.json を引く）はまだ組み込んでいない。
