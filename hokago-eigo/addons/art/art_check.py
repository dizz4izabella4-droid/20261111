#!/usr/bin/env python3
# 放課後えいご 画像の点検と未済の洗い出し / 制作: dizz
# art-index.json の参照先が実在するか、寸法が正方形か。未済の枠（まだ画像がない表情・場面）も表示。参照切れがあれば終了コード1。
import json, os, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
J = lambda p: json.load(open(os.path.join(R, p), encoding='utf-8'))
try: from PIL import Image
except ImportError: Image = None
slots, cat = J('addons/art/slots.json'), J('content/catalog.json')
try: idx = J('assets/art-index.json')
except FileNotFoundError: idx = {}
ports, scenes = idx.get('portraits', {}), idx.get('scenes', {})
bad = []
for kind, d in [('表情', {f'{c}/{k}': p for c, m in ports.items() for k, p in m.items()}), ('場面', scenes)]:
    for k, p in d.items():
        f = os.path.join(R, 'assets', p)
        if not os.path.exists(f): bad.append(f'{kind} {k}: ファイルがありません {p}'); continue
        if Image:
            w, h = Image.open(f).size
            if kind == '表情' and w != h: bad.append(f'{kind} {k}: 正方形ではありません {w}x{h}')
todo = []
for fs in slots['faceSets']:
    app = slots['characters'][fs['char']]['app']
    for k, ja, _ in fs['faces']:
        if k not in ports.get(fs['char'], {}): todo.append(f"{'' if app else '（任意）'}表情 {fs['char']}/{k}（{ja}）")
seen = set()
for eid in cat['episodes']:
    e = J(f'content/episodes/{eid}.json'); a = e['scene']['art']
    if a not in scenes and a not in seen: todo.append(f"場面 {a}（{e['title']}）"); seen.add(a)
print('参照切れ・不正:', *(bad or ['なし']), sep='\n  ')
print('未済の枠:', *(todo or ['なし']), sep='\n  ')
sys.exit(1 if bad else 0)
