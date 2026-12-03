#!/bin/bash
# オンライン対戦サーバーを起動する（Mac でダブルクリック）
# ・スリープしないようにして（caffeinate）サーバーを動かす
# ・Tailscale Funnel で、招待URLをスマホから直接開けるようにする
# 止めるとき：管理画面の「サーバーを止める」か、このウィンドウで Ctrl+C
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
TS=""
for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale /opt/homebrew/bin/tailscale /usr/local/bin/tailscale; do
  if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then TS="$c"; break; fi
done
PORT=$("$NODE" -e "try{console.log(require('../server-data/config.json').port||3000)}catch(e){console.log(3000)}")
if [ -n "$TS" ]; then
  echo "Tailscale Funnel を有効にします（ポート $PORT → https）"
  "$TS" funnel --bg "$PORT" || echo "※ Funnel を有効にできませんでした。管理画面の説明（HANDOFF.md）を見てください。"
else
  echo "※ Tailscale が見つかりません。同じWi-Fiの中だけで試すか、Tailscale を入れてください。"
fi
echo ""
echo "★ このウィンドウは閉じないでください（閉じるとサーバーが止まります。じゃまなら最小化）"
echo "★ 止めるときは、管理画面の「サーバーを止める」"
echo ""
# 管理画面は最初の1回だけ自動で開く。キャラが1人もいなければ見本を2人登録する
# 思わぬ失敗で止まったら、3秒後に起動し直す（「サーバーを止める」と Ctrl+C では起動し直さない）
trap 'STOP=1' INT
FIRST=1; STOP=0
while true; do
  OF_SEED_SAMPLES=1 OF_OPEN_ADMIN=$FIRST caffeinate -i "$NODE" server.js
  CODE=$?
  FIRST=0
  if [ "$STOP" = "1" ] || [ "$CODE" = "0" ] || [ "$CODE" = "130" ]; then break; fi
  echo "サーバーが止まりました（理由は server-data/logs に記録）。3秒後に起動し直します…"
  sleep 3
done
if [ -n "$TS" ]; then
  echo "Funnel を止めます"
  "$TS" funnel --https=443 off || true
fi
