# とんとん格ゲー S（ドライブ）— 引き継ぎメモ

2026-12-05 に `crime-fight/` から分けた3本のうちの1本。**1対1の格闘ゲーム（S の対戦）**。今は派生の遊び方はない。面白くするための独自進化はしてよい（ほかの2本に合わせる必要はない）。

- 公開URL：`crime-fight/s/`
- 台帳の id：`crime-fight-s`
- 分ける前の記録（2026-12-04 まで）：`../HANDOFF.md`・`../DESIGN.md`。分けた時点の中身はここに書いてあるとおり。以後はこの作品のメモを正にする

## 担当の範囲（ここだけ直す）

| 直してよい | 中身 |
|---|---|
| `crime-fight/s/_src/` | 戦う仕組み（fighter.js・sf.js・game.js ほか）、タイトル（head.html・screens.js・arcade.js）。組み立てると `crime-fight/s/index.html` |
| `crime-fight/s/manual.html` | この作品の説明書。遊び方・数値を変えたら同じコミットで直し、更新履歴の先頭に1行足す |
| `crime-fight/s/HANDOFF.md` | このメモ |

**直さない（共有・凍結）**：`crime-fight/assets/`・`crime-fight/tex/`（素材）、`crime-fight/_src/`・`crime-fight/index.html`（入口）、`crime-fight/g/`・`crime-fight/t/`（ほかの2本）、`data/works.json`。必要なら改修報告の「残っている問題」に書いて、push できる担当に頼む。

## 分けたときの形

- 戦い方は S に固定（`screens.js` で `MODE = 'S'`）。戦い方の選択欄（`#secModes`）は CSS で隠している。G・T の処理は**まだ中に残っている**（テストの一部が使う）。要らなければこの作品の中で消してよい（消したら `_src/tests/` も合わせる）
- ベルト・ダンジョンの読み込み（arcade.js）は消した。戦う仕組みの窓口 `window.CF_CORE` は残してある（使う物はない）
- 素材は1つ上を読む：`../assets/`（効果音・エフェクトの絵・BGM・見本の体・見本の技）、`../tex/`
- キャラは入口と共通：IndexedDB `crimeFight`、localStorage `crimeFight.pick.*`・`crimeFight.face.*`。**この名前は変えない**（入口・ほかの2本と共有）
- ランキング・設定（`crimeFight.ranking`・`crimeFight.crt` など）も今は3本で同じ名前。この作品だけのものにしたいときは、新しい名前 `crimeFightS.<項目>` を使う（古い名前は消さない）
- `index.html` には基本設計ブロック（IZ-GAME-BASE）が入っている。組み立て直しても引き継がれる

## 組み立てと確認

```
python3 crime-fight/s/_src/build.py          # crime-fight/s/index.html を作る
# リポジトリ直下で python3 -m http.server 8765 を立ててから（THREE_DIR は three r128 の node_modules/three/）
THREE_DIR=... python3 crime-fight/s/_src/tests/sf6sys.py  # S の戦うシステム（分けた時点で PASS 34）
THREE_DIR=... python3 crime-fight/s/_src/tests/frames.py  # S の技のフレーム・判定（PASS 56）
```
- `_src/tests/` のほかのテストは分ける前からの物。動かない物があるのは分ける前から（`../HANDOFF.md` の「基本の攻防の改良」）
