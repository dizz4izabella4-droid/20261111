#!/bin/bash
# 同じWi-Fiの中だけで試すとき用（Mac でダブルクリック）
# ・Tailscale は使いません。スマホは Mac と同じWi-Fiにつないでください
# ・キャラが未登録なら、見本のキャラを2人ぶん自動で登録します
# ・管理画面を自動で開きます。止めるとき：管理画面の「サーバーを止める」か、このウィンドウで Ctrl+C
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js が見つかりません。https://nodejs.org/ から LTS 版を入れてください。"; read -r; exit 1
fi
echo "同じWi-Fiで試すモードで起動します。"
echo "※ 初めてのときは「受信接続を許可しますか？」と出ることがあります。「許可」を押してください。"
OF_LAN=1 OF_SEED_SAMPLES=1 OF_OPEN_ADMIN=1 caffeinate -i node server.js
