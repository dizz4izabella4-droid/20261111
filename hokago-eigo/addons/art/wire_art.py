#!/usr/bin/env python3
# 放課後えいご 画像の接続（js/art.js が assets/art-index.json を読むようにする） / 制作: dizz
# 初回に一度だけ実行する。何度実行しても同じ（済みなら何もしない）。一箇所でも合わなければ何も書かずに止まる。
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', '..', 'js', 'art.js')
s = open(path, encoding='utf-8').read()
if 'artFile(' in s:
    print('すでに接続済みです:', path); sys.exit(0)
R = [
 ("  smile: assetURL('portraits/mio-laugh.webp')\n};\n",
  "  smile: assetURL('portraits/mio-laugh.webp')\n};\n"
  "// assets/art-index.json（art-studio が書き出す）。無い・読めないときは従来の画像とSVGのまま。\n"
  "const ART = await fetch(assetURL('art-index.json')).then(r => r.ok ? r.json() : {}).catch(() => ({}));\n"
  "const artFile = (kind, a, b) => { const p = kind === 'face' ? ART.portraits?.[a]?.[b] : ART.scenes?.[a]; return p ? assetURL(p) : null; };\n"),
 ("  const key = face === 'talk' || face === 'surprised' ? 'talk' : face === 'smile' ? 'smile' : 'idle';\n",
  "  const key = face === 'talk' || face === 'surprised' ? 'talk' : face === 'smile' ? 'smile' : 'idle';\n"
  "  const src = artFile('face', 'mio', face) || portraits[key];\n"),
 ('src="${portraits[key]}"', 'src="${src}"'),
 ("  if (name !== 'musicRoom') return diagram;\n",
  "  const photo = artFile('scene', name) || (name === 'musicRoom' ? musicImage : null);\n  if (!photo) return diagram;\n"),
 ('src="${musicImage}" alt="音楽室でギターを弾くミオ"',
  'src="${photo}" alt="${name === \'musicRoom\' ? \'音楽室でギターを弾くミオ\' : \'場面の挿絵\'}"'),
]
for a, _ in R:
    if s.count(a) != 1:
        print('接続できません（js/art.js の形が変わっています）。次の部分が1か所だけ見つかる必要があります:\n' + a)
        print('→ 手で直す場合：assets/art-index.json を読み、表情は artFile("face","mio",face)、場面は artFile("scene",name) があればそれを使う。'); sys.exit(1)
for a, b in R: s = s.replace(a, b)
open(path, 'w', encoding='utf-8').write(s)
print('接続しました:', path)
