#!/usr/bin/env python3
"""会話を一本足す下準備：ひな形をコピーして目次（catalog.json）の最後に登録する。

    python3 hokago-eigo/tools/new_episode.py e05-practice-time

このあと content/episodes/e05-practice-time.json を書き、
    python3 hokago-eigo/tools/check_content.py
でエラーが 0 になるまで直す。手順の全体は hokago-eigo/HANDOFF.md の「教材を一話追加する」。
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    if len(sys.argv) != 2 or not re.fullmatch(r'[a-z0-9][a-z0-9-]*', sys.argv[1]):
        sys.exit('使い方：new_episode.py <英小文字・数字・ハイフンの id>（例 e05-practice-time）')
    eid = sys.argv[1]
    dst = os.path.join(ROOT, 'content', 'episodes', f'{eid}.json')
    if os.path.exists(dst):
        sys.exit(f'{dst} はすでにあります')
    with open(os.path.join(ROOT, 'tools', 'episode_template.json'), encoding='utf-8') as f:
        text = f.read().replace('EPISODE_ID', eid)
    with open(dst, 'w', encoding='utf-8') as f:
        f.write(text)
    cat_path = os.path.join(ROOT, 'content', 'catalog.json')
    with open(cat_path, encoding='utf-8') as f:
        cat = json.load(f)
    if eid not in cat['episodes']:
        if cat['episodes']:
            # ひな形の unlock.after を、直前の会話にしておく
            ep = json.loads(text)
            ep['unlock'] = {'after': [cat['episodes'][-1]]}
            with open(dst, 'w', encoding='utf-8') as f:
                json.dump(ep, f, ensure_ascii=False, indent=2)
                f.write('\n')
        # 目次は手で整えた書式のまま、episodes の最後の行だけ足す
        with open(cat_path, encoding='utf-8') as f:
            src = f.read()
        m = re.search(r'("episodes"\s*:\s*\[)(.*?)(\s*\])', src, re.S)
        body = m.group(2).rstrip()
        indent = re.search(r'\n(\s*)"', body).group(1) if '\n' in body else '    '
        new_body = (body + ',' if body.strip() else body) + f'\n{indent}"{eid}"'
        src = src[:m.start(2)] + new_body + src[m.end(2):]
        json.loads(src)  # 壊していないか確認
        with open(cat_path, 'w', encoding='utf-8') as f:
            f.write(src)
    print(f'作成：content/episodes/{eid}.json（catalog.json の最後に登録）')


if __name__ == '__main__':
    main()
