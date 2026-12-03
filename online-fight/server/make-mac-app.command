#!/bin/bash
# Mac のアプリ「格闘オンライン」を作って、ドックに入れる（1回だけダブルクリック）
# ・アプリを開く → サーバーが裏で動き出し、管理画面が開く（動いていれば管理画面を開くだけ）
# ・アプリを終了する（ドックで右クリック →「終了」か ⌘Q）→ サーバーも止まる
# ・管理画面の「サーバーを止める」で止めると、アプリも閉じる
cd "$(dirname "$0")"
HERE="$(pwd)"
APP="$HOME/Applications/格闘オンライン.app"
mkdir -p "$HOME/Applications"
SRC="$(mktemp -t ofapp).applescript"
cat > "$SRC" <<AS
property srv : "$HERE"
property misses : 0
on run
	do shell script quoted form of (srv & "/run-background.sh") & " > /dev/null 2>&1"
	set misses to 0
end run
on reopen
	do shell script quoted form of (srv & "/run-background.sh") & " > /dev/null 2>&1"
end reopen
on idle
	-- サーバーが（管理画面の「止める」などで）止まったら、アプリも閉じる。起動し直しの間は待つ
	try
		do shell script "curl -s -m 2 http://localhost:\$(cd " & quoted form of srv & " && (node -e \"try{console.log(require('../server-data/config.json').port||3000)}catch(e){console.log(3000)}\" 2>/dev/null || echo 3000))/api/info > /dev/null"
		set misses to 0
	on error
		set misses to misses + 1
		if misses ≥ 3 then quit
	end try
	return 5
end idle
on quit
	try
		do shell script quoted form of (srv & "/stop-server.sh") & " > /dev/null 2>&1"
	end try
	continue quit
end quit
AS
rm -rf "$APP"
osacompile -s -o "$APP" "$SRC" || { echo "アプリを作れませんでした"; exit 1; }
rm -f "$SRC"
# アイコン（ゲームのアイコンから作る）
SET="$(mktemp -d)/applet.iconset"; mkdir -p "$SET"
for s in 16 32 128 256 512; do
  sips -z $s $s ../icon-512.png --out "$SET/icon_${s}x${s}.png" >/dev/null 2>&1
  d=$((s*2)); sips -z $d $d ../icon-512.png --out "$SET/icon_${s}x${s}@2x.png" >/dev/null 2>&1
done
iconutil -c icns "$SET" -o "$APP/Contents/Resources/applet.icns" 2>/dev/null && touch "$APP"
# ドックに入れる（まだ入っていなければ）
if ! defaults read com.apple.dock persistent-apps 2>/dev/null | grep -q "格闘オンライン.app"; then
  defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>file://$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$APP")/</string><key>_CFURLStringType</key><integer>15</integer></dict></dict></dict>"
  killall Dock
fi
echo "アプリ「格闘オンライン」を作って、ドックに入れました。"
