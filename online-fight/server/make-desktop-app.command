#!/bin/bash
# デスクトップに「格闘オンライン」のアイコンを作る（1回だけダブルクリック）
# アイコンをダブルクリックすると、サーバーが裏で動き出して管理画面が開く
cd "$(dirname "$0")"
HERE="$(pwd)"
APP="$HOME/Desktop/格闘オンライン.app"
rm -rf "$APP"
osacompile -o "$APP" -e "do shell script quoted form of \"$HERE/run-background.sh\" & \" > /dev/null 2>&1\""
if [ -d "$APP" ]; then echo "デスクトップに「格闘オンライン」を作りました。ダブルクリックで始まります。"; else echo "作れませんでした。"; fi
