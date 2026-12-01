#!/bin/bash
# オンライン対戦サーバーを起動する（Mac でダブルクリック）
# ・スリープしないようにして（caffeinate）サーバーを動かす
# ・Tailscale Funnel で、招待URLをスマホから直接開けるようにする
# 止めるとき：管理画面の「サーバーを止める」か、このウィンドウで Ctrl+C
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js が見つかりません。https://nodejs.org/ から LTS 版を入れてください。"; read -r; exit 1
fi
TS=""
for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale /opt/homebrew/bin/tailscale /usr/local/bin/tailscale; do
  if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then TS="$c"; break; fi
done
PORT=$(node -e "try{console.log(require('../server-data/config.json').port||3000)}catch(e){console.log(3000)}")
if [ -n "$TS" ]; then
  echo "Tailscale Funnel を有効にします（ポート $PORT → https）"
  "$TS" funnel --bg "$PORT" || echo "※ Funnel を有効にできませんでした。管理画面の説明（HANDOFF.md）を見てください。"
else
  echo "※ Tailscale が見つかりません。同じWi-Fiの中だけで試すか、Tailscale を入れてください。"
fi
caffeinate -i node server.js
if [ -n "$TS" ]; then
  echo "Funnel を止めます"
  "$TS" funnel --https=443 off || true
fi
