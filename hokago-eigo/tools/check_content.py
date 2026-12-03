#!/usr/bin/env python3
"""教材データの検査（Python 標準ライブラリのみ）。

    python3 hokago-eigo/tools/check_content.py

調べること
- 目次（catalog.json）の会話ファイルがそろっているか、id が重複していないか
- 台詞：話者・英文・和訳があるか、items の参照先が学習マップにあるか、marks の語が英文にあるか
- 既習・復習扱いの表現が、それより前の会話で導入済み（または preKnown）か
- 新出が一つの会話に二つ以上ないか（警告）
- 参加（interact）・ヒントの参照（refer.toLine / object）・確かめ（check）・オマケの参照先
- 収録音声：ファイルがあるか、全台詞に開始・終了時刻があり、順に並んでいるか
- 小窓の会話：参照している会話・フラグ・段階が存在するか
エラーがあれば終了コード 1。
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content')
KINDS = ('new', 'known', 'set', 'review')

errors, warns = [], []


def err(where, msg):
    errors.append(f'[NG] {where}: {msg}')


def warn(where, msg):
    warns.append(f'[注意] {where}: {msg}')


def load(path):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        err(os.path.relpath(path, ROOT), 'ファイルがありません')
    except json.JSONDecodeError as e:
        err(os.path.relpath(path, ROOT), f'JSON の書き方が正しくありません（{e}）')
    return None


def main():
    catalog = load(os.path.join(CONTENT, 'catalog.json'))
    mp = load(os.path.join(CONTENT, 'map.json'))
    if not catalog or not mp:
        return finish()
    chars = catalog.get('characters', {})
    items = {i['id']: i for i in mp['items']}
    grammar = {g['id'] for g in mp['grammar']}
    cando = {c['id'] for c in mp['canDo']}
    for g in mp['grammar']:
        if g.get('canDo') not in cando:
            err(f"map.json {g['id']}", f"canDo「{g.get('canDo')}」がありません")
    for i in mp['items']:
        if i.get('grammar') and i['grammar'] not in grammar:
            err(f"map.json {i['id']}", f"grammar「{i['grammar']}」がありません")
        for p in i.get('prereq', []):
            if p not in items:
                err(f"map.json {i['id']}", f'前提「{p}」がありません')

    introduced = {k for k, v in items.items() if v.get('preKnown')}
    seen_ids = set()
    episodes = {}
    flags = set()
    for eid in catalog['episodes']:
        ep = load(os.path.join(CONTENT, 'episodes', f'{eid}.json'))
        if not ep:
            continue
        where = f'{eid}.json'
        if ep.get('id') != eid:
            err(where, f"中の id「{ep.get('id')}」がファイル名と違います")
        if eid in seen_ids:
            err(where, 'id が重複しています')
        seen_ids.add(eid)
        episodes[eid] = ep
        for k in ('title', 'titleEn', 'scene', 'focus', 'lines', 'canDoToday'):
            if k not in ep:
                err(where, f'「{k}」がありません')
        line_ids = [l.get('id') for l in ep.get('lines', [])]
        if len(set(line_ids)) != len(line_ids):
            err(where, '台詞の id が重複しています')
        objs = set((ep.get('scene') or {}).get('objects', {}).keys())

        # フォーカスの参照
        focus = ep.get('focus', {})
        for k in KINDS:
            for i in focus.get(k, []):
                if i not in items:
                    err(where, f'focus.{k} の「{i}」が学習マップにありません')
        if len(focus.get('new', [])) > 1:
            warn(where, f"新出が {len(focus['new'])} 個あります（一つを目安に）")

        new_here = set()
        for l in ep.get('lines', []):
            lw = f"{where} {l.get('id')}"
            if l.get('speaker') not in chars:
                err(lw, f"話者「{l.get('speaker')}」が catalog.json の characters にありません")
            if not (l.get('en') or '').strip():
                err(lw, '英文がありません')
            if not (l.get('ja') or '').strip():
                err(lw, '和訳がありません')
            for k, ids in (l.get('items') or {}).items():
                if k not in KINDS:
                    err(lw, f'items の種類「{k}」は使えません（{"/".join(KINDS)}）')
                for i in ids:
                    if i not in items:
                        err(lw, f'items.{k} の「{i}」が学習マップにありません')
                    if k in ('new', 'set'):
                        new_here.add(i)
                    if k in ('known', 'review') and i not in introduced:
                        err(lw, f'「{i}」は{ "既習" if k == "known" else "復習" }扱いですが、前の会話で導入されていません')
                    if i in items and k not in ('new',) and items[i].get('planned'):
                        warn(lw, f'「{i}」は未収録（planned）の表現です')
            for m in l.get('marks', []):
                if m.get('text') not in l.get('en', ''):
                    err(lw, f"marks の「{m.get('text')}」が英文にありません")
                if m.get('item') not in items:
                    err(lw, f"marks の表現「{m.get('item')}」が学習マップにありません")
            for o in l.get('show', []):
                if o not in objs:
                    err(lw, f'show の「{o}」が scene.objects にありません')
            h = l.get('help') or {}
            ref = h.get('refer')
            if ref:
                if ref.get('toLine') and ref['toLine'] not in line_ids:
                    err(lw, f"help.refer.toLine「{ref['toLine']}」がありません")
                if ref.get('object') and ref['object'] not in objs:
                    err(lw, f"help.refer.object「{ref['object']}」が scene.objects にありません")
            if h.get('omake') and h['omake'] not in (ep.get('omake') or {}):
                err(lw, f"help.omake「{h['omake']}」が omake にありません")
            if h.get('chunks') and ' '.join(h['chunks']).replace('  ', ' ') != l.get('en'):
                warn(lw, '意味のまとまり（chunks）をつなげても英文と一致しません')
            if not l.get('items') and not h:
                warn(lw, 'items も help もありません')
        introduced |= new_here

        # 新出・復習が台詞にも付いているか
        tagged = set()
        for l in ep.get('lines', []):
            for ids in (l.get('items') or {}).values():
                tagged |= set(ids)
        for k in ('new', 'review'):
            for i in focus.get(k, []):
                if i not in tagged:
                    err(where, f'focus.{k} の「{i}」が、どの台詞の items にも付いていません')

        # 参加
        it = ep.get('interact')
        if it:
            if it.get('line') not in line_ids:
                err(where, f"interact.line「{it.get('line')}」がありません")
            kinds = [o.get('kind') for o in it.get('options', [])]
            if 'target' not in kinds:
                err(where, 'interact に kind:"target" の選択肢がありません')
            for n, o in enumerate(it.get('options', [])):
                ow = f'{where} interact.options[{n}]'
                if not o.get('en') or not o.get('ja'):
                    err(ow, '英文か和訳がありません')
                for r in o.get('reply') or []:
                    if r.get('speaker') not in chars:
                        err(ow, f"返事の話者「{r.get('speaker')}」がありません")
                if o.get('reply') and o.get('next') not in ('retry', 'continue'):
                    err(ow, '返事のある選択肢は next を retry か continue にしてください')
                flags |= set(o.get('flags', []))
        # 確かめ
        c = ep.get('check')
        if c:
            if c.get('audioLine') not in line_ids:
                err(where, f"check.audioLine「{c.get('audioLine')}」がありません")
            if not (0 <= c.get('answer', -1) < len(c.get('options', []))):
                err(where, 'check.answer が選択肢の範囲外です')
            if c.get('item') not in items:
                err(where, f"check.item「{c.get('item')}」がありません")
        # 先に聞く決まり文句
        for p in ep.get('preHear', []):
            if p.get('speaker') not in chars:
                err(where, f"preHear の話者「{p.get('speaker')}」がありません")
            if p.get('item') and p['item'] not in items:
                err(where, f"preHear の表現「{p['item']}」がありません")
        # 出てくる条件
        u = ep.get('unlock') or {}
        for a in u.get('after', []):
            if a not in catalog['episodes'] or catalog['episodes'].index(a) >= catalog['episodes'].index(eid):
                err(where, f'unlock.after「{a}」はこれより前の会話にしてください')
        for i in u.get('introduced', []):
            if i not in introduced - new_here and not items.get(i, {}).get('preKnown'):
                err(where, f'unlock.introduced「{i}」は前の会話で導入されていません')
        # 収録音声
        a = ep.get('audio')
        if a and a.get('src'):
            path = os.path.join(ROOT, a.get('base', '') + a['src'])
            if not os.path.isfile(path):
                err(where, f"音声ファイル {a['src']} がありません")
            segs = a.get('segments') or {}
            prev = -1
            for lid in line_ids:
                s = segs.get(lid)
                if not s or len(s) != 2:
                    err(where, f'音声の区間がない台詞：{lid}')
                    continue
                if not (s[0] < s[1]) or s[0] < prev:
                    err(where, f'音声の区間が順に並んでいません：{lid} {s}')
                prev = s[1]
        # 小窓の会話
        if ep.get('afterChat'):
            pass  # 下でまとめて調べる

    chat = load(os.path.join(CONTENT, catalog.get('chat', 'chat.json')))
    if chat:
        talk_ids = set()
        levels = len(chat.get('levels', []))
        for t in chat.get('talks', []):
            for o in t.get('options', []):
                flags |= set(o.get('flags', []))
        for t in chat.get('talks', []):
            tw = f"chat.json {t.get('id')}"
            if t.get('id') in talk_ids:
                err(tw, 'id が重複しています')
            talk_ids.add(t.get('id'))
            w = t.get('when') or {}
            if w.get('afterEpisode') and w['afterEpisode'] not in episodes:
                err(tw, f"afterEpisode「{w['afterEpisode']}」がありません")
            if w.get('minLevel') is not None and not (0 <= w['minLevel'] < levels):
                err(tw, 'minLevel が段階の範囲外です')
            for f in (w.get('flagDaysAgo') or {}):
                if f not in flags:
                    err(tw, f'フラグ「{f}」を立てる選択肢がどこにもありません')
            if not t.get('say', {}).get('en'):
                err(tw, '相手の一言（say.en）がありません')
            for n, o in enumerate(t.get('options', [])):
                if not (o.get('reply') or {}).get('en'):
                    err(f'{tw} options[{n}]', '相手の反応（reply.en）がありません')
        for eid, ep in episodes.items():
            if ep.get('afterChat') and ep['afterChat'] not in talk_ids:
                err(f'{eid}.json', f"afterChat「{ep['afterChat']}」が chat.json にありません")

    return finish(len(episodes))


def finish(n=0):
    for w in warns:
        print(w)
    for e in errors:
        print(e)
    print(f"会話 {n} 本を検査：エラー {len(errors)} / 注意 {len(warns)}")
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
