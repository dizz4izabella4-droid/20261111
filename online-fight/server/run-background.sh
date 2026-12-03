#!/bin/bash
# 格闘オンラインのサーバーを「裏で」動かして、管理画面を開く（Mac のアプリ「格闘オンライン」から呼ばれる）
# ・すでに動いていれば、管理画面を開くだけ
# ・ターミナルの窓は出ない。止めるのはアプリの終了か、管理画面の「サーバーを止める」
# ・思わぬ失敗で止まったら3秒後に起動し直す。画面に出る文字は server-data/server-out.log
cd "$(dirname "$0")"
NODE=""
for c in node /usr/local/bin/node /opt/homebrew/bin/node; do
  if command -v "$c" >/dev/null 2>&1; then NODE="$(command -v "$c")"; break; fi
done
if [ -z "$NODE" ] && [ -x "/Applications/Visual Studio Code.app/Contents/MacOS/Code" ]; then
  NODE="/Applications/Visual Studio Code.app/Contents/MacOS/Code"; export ELECTRON_RUN_AS_NODE=1
fi
if [ -z "$NODE" ]; then
  osascript -e 'display dialog "Node.js が見つかりません。https://nodejs.org/ から入れてください。" buttons {"OK"}' >/dev/null 2>&1; exit 1
fi
mkdir -p ../server-data
PORT=$("$NODE" -e "try{console.log(require('../server-data/config.json').port||3000)}catch(e){console.log(3000)}")
TOKEN=$("$NODE" -e "try{console.log(require('../server-data/config.json').adminToken||'')}catch(e){console.log('')}")
# もう動いている：管理画面を開くだけ
if curl -s -m 2 "http://localhost:$PORT/api/info" >/dev/null 2>&1; then
  open "http://localhost:$PORT/admin${TOKEN:+#token=$TOKEN}"; exit 0
fi
# Tailscale があれば、外の人用の https（Funnel）を開く
for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale /opt/homebrew/bin/tailscale /usr/local/bin/tailscale; do
  if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then TS="$c"; "$c" funnel --bg "$PORT" >/dev/null 2>&1; break; fi
done
export NODE TS
nohup bash -c '
  FIRST=1
  while true; do
    OF_SEED_SAMPLES=1 OF_OPEN_ADMIN=$FIRST caffeinate -i "$NODE" server.js
    CODE=$?; FIRST=0
    [ "$CODE" = "0" ] && break
    echo "サーバーが止まりました（$CODE）。3秒後に起動し直します"; sleep 3
  done
  [ -n "$TS" ] && "$TS" funnel --https=443 off >/dev/null 2>&1
' >> ../server-data/server-out.log 2>&1 &
echo $! > ../server-data/server.pid
exit 0
