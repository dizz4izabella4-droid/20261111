# オンライン対戦（online-fight）— 引き継ぎメモ・導入手順

最終更新：2026-12-01

自作キャラクターを持ち寄り、友人とスマホで1対1の格闘をするための**道具一式**です。
計画書「自作キャラクター・オンライン対戦格闘ゲーム 統合開発計画」（2026-12-01）の段階2〜5を実装し、段階3の「四角形2体」で通しを確かめた状態です。3Dキャラの表示（段階6）はまだです。

**スマホ側の操作は「招待URLを開く → キャラを選ぶ → 準備OK」だけ**にしています（名前入力・ホーム画面追加・回線測定・入力ディレイは任意か自動）。Tailscale を入れるのは Mac だけです。

## 中身

| 場所 | 役割 |
|---|---|
| `index.html` | 遊ぶ画面（スマホ・PC）。招待URLで開くと対戦ルーム、URLなしだと練習・擬似回線 |
| `js/core.js` | 対戦ロジック。**整数だけ・固定長の Int32Array 1本**で決定論。60Hz固定 |
| `js/rollback.js` | ロールバック（予測・復元・再計算・状態ハッシュ照合・時間合わせ）。通信路に依存しない |
| `js/net.js` | 通信。制御は Mac への WebSocket、入力は WebRTC DataChannel（順序なし・再送なし）、つながらなければ Mac 経由 |
| `js/assets.js` | キャラ素材の差分取得・SHA-256照合・IndexedDB 保存 |
| `js/sha256.js` | SHA-256（http でも照合できるように） |
| `js/app.js` | 画面・入力（タッチ・キー・ゲームパッド）・描画・CPU・試合の進行 |
| `sw.js`・`manifest.webmanifest` | PWA。基本パックを端末に保存。新しい版は試合の外でだけ切り替え |
| `server/server.js` | 自宅Mac用サーバー（**依存なし**。Node.js 18以上）。配信・招待・ルーム・WebRTC仲介・中継・ログ |
| `server/ws.js` | 依存なしの小さな WebSocket |
| `server/pack.js` | キャラの梱包・検証・保管（コマンドとしても使える） |
| `server/admin.html` | 管理画面（Mac 本体からだけ開ける） |
| `server/start.command` | Mac でダブルクリックして起動（スリープ防止＋Funnel） |
| `tests/` | 確認用（下記） |
| `server-data/` | 設定・キャラ・原本・ログ。**git に入れない**（`.gitignore`） |

## 初回導入（Mac だけ）

1. Node.js（LTS）を入れる：https://nodejs.org/
2. Tailscale を Mac に入れてログイン：https://tailscale.com/download
3. Tailscale の管理画面で、この Mac の **Funnel を許可**する（初回だけ。`tailscale funnel` を実行すると許可の案内が出ます）
4. リポジトリの `online-fight/server/start.command` をダブルクリック
   - 初回は「開発元を確認できない」と出たら、右クリック→「開く」
   - ターミナルに **管理画面のURL**（`http://localhost:3000/admin#token=…`）が出るので、Mac の Safari/Chrome で開く
5. 管理画面の「キャラクター」で、格闘（crime-fight）で計量した `.fighter.glb`（15MB以下）を登録
6. 「ルームを作る」→ 招待URLが自動でコピーされるので、LINE などで友人に送る

公開URL（招待URLの頭）は Tailscale から自動で入ります。入らなければ管理画面の「設定」に `https://（Macの名前）.（tailnet名）.ts.net` を入れて保存。

### 友人のスマホ
- 招待URLを開く → キャラを選ぶ → 「準備OK」。2人とも押すと始まります
- 2回目以降は、前回のキャラを自動で選び、素材も端末に残っているので取り直しません
- 試合が終わったら「もう一度」ひとつで再戦

## 日常運用

1. Mac を起動（できれば有線LAN）→ `start.command` をダブルクリック（スリープしません）
2. 管理画面でルームを作り、招待URLを送る（期限は既定12時間。設定で変更）
3. 対戦の様子（直接／Mac経由、往復・揺らぎ・欠落、戻りの深さ、待ち、ズレ、fps、送受信量）は管理画面に2秒ごとに出ます
4. 終わったら管理画面の「サーバーを止める」（ターミナルを閉じてもよい）。Funnel も止まります
5. 試合のログは `server-data/logs/日付.jsonl`

## 守っていること（計画書との対応）

- **通信**：入力は WebRTC 直接（STUN は既定で Google の公開サーバー）。7秒でつながらなければ Mac 経由の WebSocket 中継。直接が途中で切れても自動で中継に切り替え（受信は両方の道を受け付ける）
- **ロールバック**：入力ディレイは回線測定（往復＋揺らぎ×2）から 1〜3F を自動で決定（45ms以下→1F、110ms以下→2F、それ以上→3F）。予測・戻りは最大8F、履歴は120F。入力パケットは未確認ぶんをまとめて送るので、欠落は次のパケットで埋まる
- **相手待ち**：8F より先は進まず「通信待ち」を表示（黙って遅くしない）。3秒で「途切れています」、15秒で中断
- **時間合わせ**：片方だけ先に進みすぎたら1Fだけ待つ（GGPO と同じ考え方）
- **同期ずれ検出**：確定したフレームの状態ハッシュを30Fごとに照合。ずれたら中断してログへ。試合結果も両者の要約ハッシュをサーバーで照合
- **素材**：manifest（SHA-256・大きさ）で足りない分だけ取得、ハッシュ照合して IndexedDB に保存。開始前にサーバーが「両者の手元の版＝登録中の版」を確認。試合中は素材の転送も版の切り替えもしない
- **演出の重複防止**：効果音・火花は（フレーム・種類・誰）で1回だけ。戻り直しで同じ演出が再生されない
- **安全**：Funnel で公開するのは遊ぶ画面だけ。キャラ一覧・素材・WebSocket は招待キーが必要。管理画面・管理APIは「Mac 本体から（中継ヘッダなし）＋合言葉」のときだけ。登録時に GLB の構造・大きさ・外部URI・拡張・スクリプトらしき文字列を検証。zip はパス・ファイル名・個数・展開後の大きさ・ハッシュを検証。WebSocket は64KB超・毎秒400通超を拒否
- **キャラの性能**（計画書で未決定の点）：ルームごとに「見た目だけ（全員同じ強さ）」と「性能も反映」を選べる。性能は `combat.json` の `stats`（体力800〜1200・歩く速さ・ジャンプ・攻撃％85〜115・防御％85〜115 など）で、範囲外は登録時に拒否。管理画面の「性能」ボタンで編集

## キャラクターの規格（online-fight-char-v1）

```
<ID>/manifest.json   {format, id, name, author, version, gameCore, depends:["base-1"], weightKg, triangles, moves, color, files:[{name, sha256, size}]}
<ID>/model.glb       格闘（crime-fight）の .fighter.glb をそのまま（15MB以下）
<ID>/combat.json     {format:"online-fight-combat-v1", name, color, stats:{...}, moves:[1..6]}
<ID>/thumbnail.png|jpg  任意（512KBまで）
```

- 同じIDで登録し直すと版が上がる。原本は `server-data/originals/` に残す
- 受け渡し用 zip は同じ中身（管理画面の「zip」、または `node server/pack.js export <ID>`）
- コマンド：`node online-fight/server/pack.js add|check|list|remove|export`（使い方はファイル先頭）

## 確認のしかた

```bash
node online-fight/tests/netsim.js              # 仮想時計で2端末：往復0〜200ms・揺らぎ・欠落5%・2秒/5秒切断・開始ずれ・約10分。決定論と保存復元も
node online-fight/tests/server.test.js         # サーバー：管理の守り・不正ファイル拒否・入室・版の照合・Mac経由の中継で状態一致・結果照合・再接続（Node 22 以上）
python3 -I online-fight/tests/e2e.py           # ヘッドレス Chromium 2台：招待URL→選択→準備OK→対戦（直接・Mac経由）→最後まで→結果一致→再戦→やめる・素材の再利用・擬似回線
FULL=0 python3 -I online-fight/tests/e2e.py    # 「最後まで」を省いて短く
```

## つなぎ目（ここを変えたら両側を直す）

- **対戦ロジックの版**：`js/core.js` の `VERSION`。動きを変えたら必ず上げる。サーバーと端末の版が違うと、端末は新しい版を読み込み直す。`sw.js` の `VERSION` も上げる（基本パックの入れ替え）
- **入力パケット**：`rollback.js` の `_sendInputs`／`onPacket`（24バイトの頭＋入力1バイト×n）
- **キャラ規格**：`pack.js` の `SPEC`・`FILE_NAMES`・`checkCombat` と、`core.js` の `STAT_RANGE`
- **保存の名前**：IndexedDB `onlineFight`（`files`・`manifests`）、localStorage `onlineFight.*`（`name`・`lastChar`・`cid.<ルーム>`・`adminToken`）

## わかっている問題・次の段階

- **実機（Mac・iPhone・Android・別回線・モバイル回線）では未確認**。ヘッドレス Chromium と仮想回線でだけ確かめた。Funnel 越しの WebSocket と、携帯回線どうしの WebRTC 直接接続は実機で確認が必要（つながらなければ Mac 経由で続く）
- **段階6（3Dキャラの表示）は未着手**。いまは四角形＋キャラの色。model.glb は取得・照合・保存まで。表示は格闘（crime-fight）の `rig.js` の考え方を使い、判定は `core.js` のまま見た目だけ差し替えるのが次の一歩
- 技は共通の6つ（立ち・しゃがみ・ジャンプの P/K）だけ。格闘の「トレーニングで覚えた技」は manifest に名前を載せているだけで、まだ使っていない
- 管理画面の「性能」編集は入力欄の連続（簡易）。TURN サーバーは未設定（必要なら `server-data/config.json` の `iceServers` に足す）
- GitHub Pages では「練習」「擬似回線」だけ動く（オンラインは Mac から開いたときだけ）
