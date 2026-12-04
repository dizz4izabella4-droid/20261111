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

## 組み立てと確認

```
python3 crime-fight/g/_src/build.py          # crime-fight/g/index.html を作る
# リポジトリ直下で python3 -m http.server 8765 を立ててから（THREE_DIR は three r128 の node_modules/three/）
THREE_DIR=... python3 crime-fight/g/_src/tests/ggsys.py   # 対戦の G（分けた時点で PASS 37）
THREE_DIR=... python3 crime-fight/g/_src/tests/modes.py   # G と T の入力（PASS 24）
THREE_DIR=... python3 crime-fight/g/belt/tests/check.py   # ベルト（PASS 99）
```
- `_src/tests/` のほかのテストは分ける前からの物。動かない物があるのは分ける前から（`../HANDOFF.md` の「基本の攻防の改良」）
