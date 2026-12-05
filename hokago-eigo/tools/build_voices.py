#!/usr/bin/env python3
"""アプリが読み上げる英文を、前もって音声ファイル（MP3）にする。

    python3 hokago-eigo/tools/build_voices.py --models <モデルのフォルダ>
    python3 hokago-eigo/tools/build_voices.py --models DIR --list   # 作る文の一覧だけ出す

できるもの
- hokago-eigo/audio/c/<番号>.mp3（一文ずつ。24kHz モノラル 48kbps）
- hokago-eigo/audio/clips.json（「話者|英文」→ ファイル名 の対応表）
アプリ（js/player.js）は、声を出すときにまずこの表を引き、あればそのファイルを再生する。
無い文は端末の合成音声で読む。設定の「合成音声のみ」にすると表を使わない。

声は Kokoro-82M（Apache-2.0）。声どうしを割合で混ぜて使う（下の VOICES）。
必要なもの：pip install kokoro-onnx soundfile、ffmpeg、モデル2つ
  kokoro-v1.0.onnx と voices-v1.0.bin
  （https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1。約350MB。リポジトリには入れない）
読みの手直しは content/voice-fixes.json（形式は DESIGN.md「音声」）。
同じ文・同じ声・同じ手直しのファイルがあれば作り直さない。声の配合を変えたら --all で作り直す。
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content')
OUT = os.path.join(ROOT, 'audio')

# 配役（2026-12-05 決定）。値は [声の名前, 割合] の並び。
VOICES = {
    'you':   [['am_adam', 1.0]],                          # あなた
    'mio':   [['af_bella', 0.7], ['jf_alpha', 0.3]],      # ミオ（絵A）
    'sora':  [['am_adam', 0.7], ['af_heart', 0.3]],       # ソラ
    'brown': [['af_jessica', 1.0]],                       # ブラウン先生
}
# まだ会話に出ていない配役（catalog.json の characters に足したら VOICES へ移す）
RESERVED = {
    'girlB': [['jf_nezumi', 0.5], ['jf_tebukuro', 0.5]],  # 絵B（黒髪・赤いリボン）
    'girlC': [['af_jessica', 0.3], ['jf_tebukuro', 0.7]], # 絵C（茶色の三つ編み）
    'adultF1': [['af_heart', 1.0]],                       # 大人の女性（候補）
    'adultF2': [['af_bella', 1.0]],                       # 大人の女性（候補）
}
SPEED = 0.95
FIXES = os.path.join(CONTENT, 'voice-fixes.json')  # 読みの手直し（別の道具で作る。無くてよい）


def load_fixes():
    try:
        with open(FIXES, encoding='utf-8') as f:
            return json.load(f).get('fixes', {})
    except FileNotFoundError:
        return {}


def key(speaker, text):
    return f'{speaker}|{text.strip()}'


def collect():
    """アプリが読み上げる（話者, 英文）をすべて集める。app.js の読み上げ箇所に合わせる。"""
    with open(os.path.join(CONTENT, 'catalog.json'), encoding='utf-8') as f:
        cat = json.load(f)
    out = []
    where = {}

    def add(sp, t, w=''):
        if not (t and t.strip()):
            return
        out.append((sp, t.strip()))
        where.setdefault(key(sp, t), []).append(w)
    for k, c in cat['characters'].items():
        add(k, f"Hi, I'm {c['en']}.", 'settings.voiceTest')                      # 設定の「声を試す」
    for eid in cat['episodes']:
        with open(os.path.join(CONTENT, 'episodes', f'{eid}.json'), encoding='utf-8') as f:
            ep = json.load(f)
        for l in ep['lines']:
            sp = l['speaker']
            add(sp, l['en'], f"{eid} {l['id']} line")
            h = l.get('help') or {}
            for c in h.get('chunks') or []:
                add(sp, c, f"{eid} {l['id']} help.chunks")
            for w in h.get('words') or []:
                add(sp, w.get('en'), f"{eid} {l['id']} help.words")
            for side in ('a', 'b'):
                add(sp, ((h.get('contrast') or {}).get(side) or {}).get('en'), f"{eid} {l['id']} help.contrast.{side}")
            for r in h.get('replies') or []:
                add('you', r.get('en'), f"{eid} {l['id']} help.replies")
        for p in ep.get('preHear') or []:
            add(p['speaker'], p['en'], f'{eid} preHear')
        for o in (ep.get('interact') or {}).get('options') or []:
            add('you', o['en'], f'{eid} interact.option')
            for r in o.get('reply') or []:
                add(r['speaker'], r['en'], f'{eid} interact.reply')
        for om in (ep.get('omake') or {}).values():
            for r in om.get('rows') or []:
                add('mio', r['en'], f'{eid} omake')
    with open(os.path.join(CONTENT, cat.get('chat', 'chat.json')), encoding='utf-8') as f:
        chat = json.load(f)
    for t in chat.get('talks', []):
        add('mio', (t.get('say') or {}).get('en'), f"chat {t['id']} say")
        for o in t.get('options', []):
            add('you', o.get('en'), f"chat {t['id']} option")
            add('mio', (o.get('reply') or {}).get('en'), f"chat {t['id']} reply")
    seen, uniq = set(), []
    for sp, t in out:
        if key(sp, t) not in seen:
            seen.add(key(sp, t))
            uniq.append((sp, t))
    return uniq, where


def name_for(speaker, text, fix=None):
    spec = json.dumps(VOICES[speaker], sort_keys=True)
    fx = json.dumps(fix or {}, sort_keys=True, ensure_ascii=False)
    h = hashlib.sha1(f'{spec}|{SPEED}|{fx}|{key(speaker, text)}'.encode('utf-8')).hexdigest()[:12]
    return f'c/{speaker}-{h}.mp3'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--models', default=os.environ.get('KOKORO_DIR', ''), help='kokoro-v1.0.onnx と voices-v1.0.bin のフォルダ')
    ap.add_argument('--all', action='store_true', help='すべて作り直す')
    ap.add_argument('--list', action='store_true', help='作る文の一覧を出すだけ')
    a = ap.parse_args()
    items, where = collect()
    fixes = load_fixes()
    missing_sp = sorted({sp for sp, _ in items if sp not in VOICES})
    if missing_sp:
        sys.exit(f'VOICES に声がない話者：{missing_sp}')
    if a.list:
        for sp, t in items:
            print(f"{sp}\t{t}\t{'; '.join(where[key(sp, t)])}")
        print(f'{len(items)} 文')
        return
    import soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(a.models, 'kokoro-v1.0.onnx'), os.path.join(a.models, 'voices-v1.0.bin'))
    styles = {sp: sum(w * k.get_voice_style(n) for n, w in spec) for sp, spec in VOICES.items()}
    os.makedirs(os.path.join(OUT, 'c'), exist_ok=True)
    clips, made = {}, 0
    with tempfile.TemporaryDirectory() as tmp:
        for sp, t in items:
            fx = fixes.get(key(sp, t))
            rel = name_for(sp, t, fx)
            clips[key(sp, t)] = rel
            path = os.path.join(OUT, rel)
            if os.path.isfile(path) and not a.all:
                continue
            fx = fx or {}
            sp_ = SPEED * fx.get('speedScale', 1.0)
            if fx.get('phonemes'):
                audio, sr = k.create(fx['phonemes'], voice=styles[sp], speed=sp_, is_phonemes=True)
            else:
                audio, sr = k.create(fx.get('sayAs') or t, voice=styles[sp], speed=sp_, lang='en-us')
            wav = os.path.join(tmp, 'x.wav')
            sf.write(wav, audio, sr)
            r = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', wav, '-ar', '24000', '-ac', '1', '-b:a', '48k', path])
            if r.returncode:
                sys.exit(f'ffmpeg に失敗：{t}')
            made += 1
    used = set(clips.values())
    stale = sorted(f'c/{n}' for n in os.listdir(os.path.join(OUT, 'c')) if f'c/{n}' not in used)
    with open(os.path.join(OUT, 'clips.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': 1, 'engine': 'Kokoro-82M v1.0 (Apache-2.0)', 'speed': SPEED, 'voices': VOICES, 'clips': clips},
                  f, ensure_ascii=False, indent=1)
        f.write('\n')
    size = sum(os.path.getsize(os.path.join(OUT, p)) for p in used)
    print(f'{len(items)} 文（新しく作った {made}）、合計 {size // 1024} KB')
    if stale:
        print('使われなくなったファイル（消してよい）：', *stale, sep='\n  ')


if __name__ == '__main__':
    main()
