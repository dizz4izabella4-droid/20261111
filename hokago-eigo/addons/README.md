# 放課後えいご 追加部品 v2（制作: dizz）

本体（js/・content/・style.css）は一切変更しない。`hokago-eigo/addons/` に置くだけで使える。
本体の設計（ES モジュール・保存キー `hokagoEigo.state`・復習間隔・ヒント方針）に合わせて作り直した版。
（最初に渡した `he-*.js` 一式は本体と役割が重なるので使わない。）

| ファイル | 役目 |
|---|---|
| `parent.html` | 保護者・先生ページ。記録の保存／復元／元に戻す、学習のようすレポート（印刷・コピー） |
| `backup.js` / `report.js` | 上のページの部品（ES モジュール）。本体の記録画面から呼ぶこともできる |
| `episode-editor.html` | 会話一本の JSON をフォームで作る。簡単な点検つき |

## 使い方
リポジトリ直下で `python3 -m http.server 8000` → `http://localhost:8000/hokago-eigo/addons/parent.html`
（公開サイトなら `/hokago-eigo/addons/parent.html`。本体と同じサイトの中で開くこと。別の場所で開くと記録が見えない）

## 本体から呼びたいとき（任意・別AIの作業が落ち着いてから）
記録画面に「保存」ボタンを足すなら、`import { download } from '../addons/backup.js'` を1行足して呼ぶだけ。
レポートは `import * as R from '../addons/report.js'`（`load` → `build` → `html`）。

## 方針メモ
- レポートは点数・順位なし。ヒントは「確かめた印」として中立に表示（本体の気楽さ優先に合わせた）。
- エディタは `check_content.py` の代わりではない。出力後に必ず `check_content.py` を通す。
- 音声の「まねして言う」点数づけは入れていない（本体が自己申告・採点をしない設計のため）。入れるなら本体側の判断が先。
