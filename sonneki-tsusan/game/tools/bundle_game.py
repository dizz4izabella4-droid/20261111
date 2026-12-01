#!/usr/bin/env python3
# 制作: dizz（損益通算・繰越控除 事務所シミュレーター）
"""index.html + game/game.css + game/engine.js + game/game.js を1つの HTML に固める。

使い方（game/tools/ で）:  python3 bundle_game.py     → ../../game-single.html ができる
実用の部屋の作品は「単一HTML」が決まりのため、公開用に必要なときに使う。
画像は固めない（game/img/ を横に置く必要がある）。tax-warning.js も外部のまま。
編集は分割ファイル側で行い、game-single.html は手で直さない（生成物）。
"""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
r = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read()
h = r('index.html')
h = h.replace('<link rel="stylesheet" href="game/game.css">', '<style>\n' + r('game/game.css') + '</style>')
for f in ('game/engine.js', 'game/game.js'):
    tag = '<script src="%s"></script>' % f
    assert tag in h, 'index.html に %s の読み込みがありません' % f
    h = h.replace(tag, '<script>\n' + r(f).replace('</script>', '<\\/script>') + '\n</script>')
open(os.path.join(ROOT, 'game-single.html'), 'w', encoding='utf-8').write(h)
print('OK: game-single.html（%d バイト）' % len(h.encode('utf-8')))
