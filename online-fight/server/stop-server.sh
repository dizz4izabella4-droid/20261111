#!/bin/bash
# 格闘オンラインのサーバーを止める（アプリを終了したときに呼ばれる）
# 管理画面の「サーバーを止める」と同じ。止まらなければ、起動し直しの見張りごと止める
cd "$(dirname "$0")"
NODE=""
for c in node /usr/local/bin/node /opt/homebrew/bin/node; do
  if command -v "$c" >/dev/null 2>&1; then NODE="$(command -v "$c")"; break; fi
done
if [ -z "$NODE" ] && [ -x "/Applications/Visual Studio Code.app/Contents/MacOS/Code" ]; then
  NODE="/Applications/Visual Studio Code.app/Contents/MacOS/Code"; export ELECTRON_RUN_AS_NODE=1
fi
PORT=$("$NODE" -e "try{console.log(require('../server-data/config.json').port||3000)}catch(e){console.log(3000)}")
TOKEN=$("$NODE" -e "try{console.log(require('../server-data/config.json').adminToken||'')}catch(e){console.log('')}")
curl -s -m 3 -X POST -H "X-Admin-Token: $TOKEN" "http://localhost:$PORT/api/admin/stop" >/dev/null 2>&1
for i in 1 2 3 4 5 6; do
  curl -s -m 1 "http://localhost:$PORT/api/info" >/dev/null 2>&1 || exit 0
  sleep 0.5
done
# まだ動いている：見張り（起動し直すループ）とサーバーを止める
if [ -f ../server-data/server.pid ]; then kill "$(cat ../server-data/server.pid)" 2>/dev/null; fi
for p in $(lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null); do kill "$p" 2>/dev/null; done
exit 0
