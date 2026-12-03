#!/bin/bash
# 同じWi-Fiの中だけで試すとき用（Mac でダブルクリック）
# ・Tailscale は使いません。スマホは Mac と同じWi-Fiにつないでください
# ・キャラが未登録なら、見本のキャラを2人ぶん自動で登録します
# ・管理画面を自動で開きます。止めるとき：管理画面の「サーバーを止める」か、このウィンドウで Ctrl+C
cd "$(dirname "$0")"
# Node.js を探す（入っていなければ VS Code に入っている Node を使う）
NODE=""
for c in node /usr/local/bin/node /opt/homebrew/bin/node; do
  if command -v "$c" >/dev/null 2>&1; then NODE="$(command -v "$c")"; break; fi
done
if [ -z "$NODE" ]; then
  for c in "/Applications/Visual Studio Code.app/Contents/MacOS/Code" "/Applications/Visual Studio Code.app/Contents/MacOS/Electron"; do
    if [ -x "$c" ]; then NODE="$c"; export ELECTRON_RUN_AS_NODE=1; echo "（Node.js の代わりに VS Code に入っている Node を使います）"; break; fi
  done
fi
if [ -z "$NODE" ]; then
  echo "Node.js が見つかりません。https://nodejs.org/ から LTS 版を入れてください。"; read -r; exit 1
fi
# macOS のファイアウォールがオンなら、最初の「受信接続を許可」で必ず「許可」を
if /usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate 2>/dev/null | grep -qi "enabled"; then
  echo "※ ファイアウォールがオンです。「受信接続を許可しますか？」と出たら「許可」を押してください（家の Wi-Fi のスマホから入れなくなります）。"
fi
echo "同じWi-Fiで試すモードで起動します。"
echo "※ 初めてのときは「受信接続を許可しますか？」と出ることがあります。「許可」を押してください。"
OF_LAN=1 OF_SEED_SAMPLES=1 OF_OPEN_ADMIN=1 caffeinate -i "$NODE" server.js
