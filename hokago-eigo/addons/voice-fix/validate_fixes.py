#!/usr/bin/env python3
"""content/voice-fixes.json（読みの手直し）を検査する。

    python3 hokago-eigo/addons/voice-fix/validate_fixes.py            # 既定の場所を検査
    python3 hokago-eigo/addons/voice-fix/validate_fixes.py 別のファイル.json

検査すること（SPEC §1.3 の規則 1〜6）
1. fix の中の項目はすべて省略可。知らない項目は不可。
2. phonemes：kokoro_onnx.config.DEFAULT_VOCAB にある文字だけ、長さ 510 以下。
3. sayAs：文字列。
4. speedScale：数値で 0.8〜1.2。
5. status："ok" か "fix"。
6. キーは一覧（build_voices.collect()）の順。字下げ 1、UTF-8（\\u エスケープなし）、最後に改行。
あわせて、すべてのキーが一覧にあることも確かめる。
エラーが 0 なら終了コード 0。server.py もこのファイルの関数で保存前に検査する。
"""
import json
import os
import sys

sys.dont_write_bytecode = True                         # リポジトリに __pycache__ を作らない

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(os.path.dirname(HERE))          # hokago-eigo/
TOOLS = os.path.join(APP, 'tools')
DEFAULT_PATH = os.path.join(APP, 'content', 'voice-fixes.json')

FIELDS = ('phonemes', 'sayAs', 'speedScale', 'note', 'status')   # 書き出すときの項目の順
SPEED_MIN, SPEED_MAX = 0.8, 1.2
STATUSES = ('ok', 'fix')


def kokoro_vocab():
    """(使える文字の集合, 最大の長さ)。kokoro-onnx の値をそのまま使う。"""
    from kokoro_onnx.config import DEFAULT_VOCAB, MAX_PHONEME_LENGTH
    return set(DEFAULT_VOCAB), MAX_PHONEME_LENGTH


def inventory_keys():
    """build_voices.collect() の順に並んだキーの一覧。"""
    if TOOLS not in sys.path:
        sys.path.insert(0, TOOLS)
    import build_voices
    items, _ = build_voices.collect()
    return [build_voices.key(sp, t) for sp, t in items]


def check_phonemes(p, vocab, max_len):
    """phonemes 一つの検査。問題があれば日本語の説明、なければ None。"""
    if not isinstance(p, str):
        return 'phonemes は文字列にしてください'
    bad = sorted({c for c in p if c not in vocab})
    if bad:
        return '使えない文字があります：' + ' '.join(repr(c) for c in bad)
    if len(p) > max_len:
        return f'phonemes が長すぎます（{len(p)} 文字、上限 {max_len}）'
    return None


def check_fix(fix, vocab, max_len):
    """fix 一件の検査。エラーの一覧を返す。"""
    errs = []
    if not isinstance(fix, dict):
        return ['fix はオブジェクトにしてください']
    for f in fix:
        if f not in FIELDS:
            errs.append(f'知らない項目：{f}')
    if 'phonemes' in fix:
        e = check_phonemes(fix['phonemes'], vocab, max_len)
        if e:
            errs.append(e)
    for f in ('sayAs', 'note'):
        if f in fix and not isinstance(fix[f], str):
            errs.append(f'{f} は文字列にしてください')
    if 'speedScale' in fix:
        s = fix['speedScale']
        if isinstance(s, bool) or not isinstance(s, (int, float)) or not (SPEED_MIN <= s <= SPEED_MAX):
            errs.append(f'speedScale は {SPEED_MIN}〜{SPEED_MAX} の数にしてください（{s!r}）')
    if 'status' in fix and fix['status'] not in STATUSES:
        errs.append(f'status は ok か fix にしてください（{fix["status"]!r}）')
    return errs


def validate_obj(obj, keys, vocab, max_len):
    """voice-fixes の中身（dict）を検査。エラーの一覧を返す（規則 1〜5 とキーの存在）。"""
    errs = []
    if not isinstance(obj, dict):
        return ['一番外側はオブジェクトにしてください']
    if obj.get('version') != 1:
        errs.append('version は 1 にしてください')
    extra = set(obj) - {'version', 'fixes'}
    if extra:
        errs.append(f'知らない項目：{sorted(extra)}')
    fixes = obj.get('fixes')
    if not isinstance(fixes, dict):
        return errs + ['fixes はオブジェクトにしてください']
    known = set(keys)
    for k, fx in fixes.items():
        if k not in known:
            errs.append(f'{k}: 一覧にないキーです')
        errs += [f'{k}: {e}' for e in check_fix(fx, vocab, max_len)]
    return errs


def canonical(obj, keys):
    """規則 6 の形の文字列（キーは一覧の順、項目は FIELDS の順）。"""
    order = {k: i for i, k in enumerate(keys)}
    fixes = obj.get('fixes', {})
    out = {}
    for k in sorted(fixes, key=lambda k: order.get(k, len(order))):
        out[k] = {f: fixes[k][f] for f in FIELDS if f in fixes[k]}
    return json.dumps({'version': 1, 'fixes': out}, ensure_ascii=False, indent=1) + '\n'


def validate_text(text, keys, vocab, max_len):
    """ファイルの中身（文字列）を検査。エラーの一覧を返す（規則 1〜6）。"""
    try:
        obj = json.loads(text)
    except ValueError as e:
        return [f'JSON として読めません：{e}']
    errs = validate_obj(obj, keys, vocab, max_len)
    if errs:
        return errs
    order = {k: i for i, k in enumerate(keys)}
    pos = [order[k] for k in obj['fixes']]
    if pos != sorted(pos):
        errs.append('キーが一覧の順に並んでいません')
    if not text.endswith('\n'):
        errs.append('最後に改行がありません')
    if '\\u' in text:
        errs.append('\\u エスケープがあります（ensure_ascii=False で書いてください）')
    # 字下げ 1 の確認：同じ順のまま字下げ 1 で書き直したものと一致するか
    if json.dumps(obj, ensure_ascii=False, indent=1) + '\n' != text:
        errs.append('字下げ 1 の形になっていません')
    return errs


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_PATH
    with open(path, 'rb') as f:
        raw = f.read()
    try:
        text = raw.decode('utf-8')
    except UnicodeDecodeError as e:
        sys.exit(f'UTF-8 として読めません：{e}')
    vocab, max_len = kokoro_vocab()
    keys = inventory_keys()
    errs = validate_text(text, keys, vocab, max_len)
    n = len(json.loads(text).get('fixes', {})) if not any(e.startswith('JSON') for e in errs) else 0
    for e in errs:
        print('エラー：', e)
    print(f'{os.path.relpath(path)}：{n} 件、エラー {len(errs)}')
    sys.exit(1 if errs else 0)


if __name__ == '__main__':
    main()
