#!/usr/bin/env python3
"""読み上げ手直しツール（voice-fix）のサーバー。

    python3 hokago-eigo/addons/voice-fix/server.py --models <モデルのフォルダ>
    → http://localhost:8765/ を開く

声の作り方は tools/build_voices.py（本番）と同じ：VOICES・SPEED はそこから読み込み、
Kokoro で合成 → WAV → ffmpeg（24000Hz・モノラル・48kbps の MP3）。
手直しは hokago-eigo/content/voice-fixes.json に保存する（本番の build_voices.py が読む）。

--stub を付けるとモデルなしで動く（声の代わりに短い正弦波。画面の確認用）。
"""
import argparse
import collections
import hashlib
import json
import math
import os
import subprocess
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.dont_write_bytecode = True                         # リポジトリに __pycache__ を作らない

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(os.path.dirname(HERE))           # hokago-eigo/
sys.path.insert(0, os.path.join(APP, 'tools'))
sys.path.insert(0, HERE)
import build_voices  # noqa: E402  VOICES・SPEED・collect()・key() をそのまま使う
import validate_fixes as vf  # noqa: E402

FIXES_PATH = build_voices.FIXES                        # hokago-eigo/content/voice-fixes.json
CACHE_MAX = 600                                        # 覚えておく MP3 の数（1つ 10〜40KB）


class Engine:
    """本番（build_voices.py）と同じ手順で MP3 を作る。"""

    def __init__(self, models, stub=False):
        from kokoro_onnx.config import DEFAULT_VOCAB, MAX_PHONEME_LENGTH
        self.vocab = set(DEFAULT_VOCAB)
        self.max_len = MAX_PHONEME_LENGTH
        self.stub = stub
        self.lock = threading.Lock()
        if stub:
            from kokoro_onnx.tokenizer import Tokenizer
            self.k = None
            self.tokenizer = Tokenizer()
            self.styles = {}
        else:
            from kokoro_onnx import Kokoro
            self.k = Kokoro(os.path.join(models, 'kokoro-v1.0.onnx'), os.path.join(models, 'voices-v1.0.bin'))
            self.tokenizer = self.k.tokenizer
            self.styles = {sp: sum(w * self.k.get_voice_style(n) for n, w in spec)
                           for sp, spec in build_voices.VOICES.items()}

    def phonemize(self, text):
        with self.lock:
            return self.tokenizer.phonemize(text, 'en-us')

    def create(self, speaker, text, fix):
        """(音声, サンプリング周波数)。build_voices.main() の合成部分と同じ分岐。"""
        fx = fix or {}
        sp_ = build_voices.SPEED * fx.get('speedScale', 1.0)
        if self.stub:
            return self._sine(speaker, fx.get('phonemes') or fx.get('sayAs') or text, sp_)
        with self.lock:
            if fx.get('phonemes'):
                return self.k.create(fx['phonemes'], voice=self.styles[speaker], speed=sp_, is_phonemes=True)
            return self.k.create(fx.get('sayAs') or text, voice=self.styles[speaker], speed=sp_, lang='en-us')

    def _sine(self, speaker, s, speed):
        import numpy as np
        sr = 24000
        sec = min(4.0, 0.3 + 0.05 * len(s)) / speed
        f = {'you': 220, 'mio': 330, 'sora': 262, 'brown': 294}.get(speaker, 440)
        t = np.arange(int(sr * sec)) / sr
        return (0.2 * np.sin(2 * math.pi * f * t)).astype('float32'), sr

    def mp3(self, speaker, text, fix):
        """MP3 のバイト列。エンコードは build_voices.py と同じ ffmpeg の引数。"""
        import soundfile as sf
        audio, sr = self.create(speaker, text, fix)
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, 'x.wav')
            path = os.path.join(tmp, 'x.mp3')
            sf.write(wav, audio, sr)
            r = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', wav, '-ar', '24000', '-ac', '1', '-b:a', '48k', path])
            if r.returncode:
                raise RuntimeError(f'ffmpeg に失敗：{text}')
            with open(path, 'rb') as f:
                return f.read()


class State:
    def __init__(self, engine):
        self.engine = engine
        items, where = build_voices.collect()
        self.items = []
        for sp, t in items:
            k = build_voices.key(sp, t)
            self.items.append({
                'id': f"{sp}-{hashlib.sha1(k.encode('utf-8')).hexdigest()[:8]}",
                'speaker': sp, 'key': k, 'text': t,
                'default_phonemes': engine.phonemize(t),
                'used_at': '; '.join(where[k]),
            })
        self.by_key = {it['key']: it for it in self.items}
        self.keys = [it['key'] for it in self.items]
        self.cache = collections.OrderedDict()
        self.cache_lock = threading.Lock()
        self.save_lock = threading.Lock()

    def load_fixes(self):
        try:
            with open(FIXES_PATH, encoding='utf-8') as f:
                return json.load(f).get('fixes', {})
        except FileNotFoundError:
            return {}

    def list_items(self):
        fixes = self.load_fixes()
        return [dict(it, fix=fixes.get(it['key'])) for it in self.items]

    def render(self, body):
        key = body.get('key')
        it = self.by_key.get(key)
        if not it:
            raise BadRequest(f'一覧にないキーです：{key!r}')
        fix = {f: body[f] for f in ('phonemes', 'sayAs', 'speedScale') if body.get(f) not in (None, '')}
        errs = vf.check_fix(fix, self.engine.vocab, self.engine.max_len)
        if errs:
            raise BadRequest('；'.join(errs))
        ck = hashlib.sha1(json.dumps([key, fix], sort_keys=True, ensure_ascii=False).encode('utf-8')).hexdigest()
        with self.cache_lock:
            if ck in self.cache:
                self.cache.move_to_end(ck)
                return self.cache[ck]
        data = self.engine.mp3(it['speaker'], it['text'], fix)
        with self.cache_lock:
            self.cache[ck] = data
            while len(self.cache) > CACHE_MAX:
                self.cache.popitem(last=False)
        return data

    def save(self, obj):
        errs = vf.validate_obj(obj, self.keys, self.engine.vocab, self.engine.max_len)
        if errs:
            raise BadRequest('；'.join(errs[:20]))
        text = vf.canonical(obj, self.keys)
        errs = vf.validate_text(text, self.keys, self.engine.vocab, self.engine.max_len)
        if errs:
            raise BadRequest('；'.join(errs[:20]))
        d = os.path.dirname(FIXES_PATH)
        with self.save_lock:
            fd, tmp = tempfile.mkstemp(prefix='.voice-fixes.', suffix='.tmp', dir=d)
            try:
                with os.fdopen(fd, 'w', encoding='utf-8', newline='\n') as f:
                    f.write(text)
                os.replace(tmp, FIXES_PATH)
            except BaseException:
                if os.path.exists(tmp):
                    os.remove(tmp)
                raise
        return len(obj['fixes'])


class BadRequest(Exception):
    pass


def make_handler(state):
    class H(BaseHTTPRequestHandler):
        def log_message(self, fmt, *a):
            if os.environ.get('VOICE_FIX_LOG'):
                super().log_message(fmt, *a)

        def send(self, code, data, ctype='application/json; charset=utf-8'):
            if not isinstance(data, bytes):
                data = json.dumps(data, ensure_ascii=False).encode('utf-8')
            self.send_response(code)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            p = self.path.split('?')[0]
            if p in ('/', '/index.html'):
                with open(os.path.join(HERE, 'index.html'), 'rb') as f:
                    return self.send(200, f.read(), 'text/html; charset=utf-8')
            if p == '/api/items':
                return self.send(200, state.list_items())
            if p == '/api/config':
                e = state.engine
                return self.send(200, {'vocab': ''.join(sorted(e.vocab)), 'maxPhonemeLength': e.max_len,
                                       'speed': build_voices.SPEED, 'voices': build_voices.VOICES, 'stub': e.stub})
            self.send(404, {'error': 'not found'})

        def do_POST(self):
            p = self.path.split('?')[0]
            try:
                n = int(self.headers.get('Content-Length') or 0)
                body = json.loads(self.rfile.read(n).decode('utf-8') or 'null')
                if p == '/api/render':
                    if not isinstance(body, dict):
                        raise BadRequest('本文はオブジェクトにしてください')
                    return self.send(200, state.render(body), 'audio/mpeg')
                if p == '/api/phonemize':
                    if not isinstance(body, dict) or not isinstance(body.get('text'), str):
                        raise BadRequest('text を送ってください')
                    return self.send(200, {'phonemes': state.engine.phonemize(body['text'])})
                if p == '/api/save':
                    return self.send(200, {'saved': state.save(body), 'path': os.path.relpath(FIXES_PATH, os.path.dirname(APP))})
                self.send(404, {'error': 'not found'})
            except BadRequest as e:
                self.send(400, {'error': str(e)})
            except ValueError as e:
                self.send(400, {'error': f'JSON として読めません：{e}'})
            except Exception as e:  # noqa: BLE001
                self.send(500, {'error': f'{type(e).__name__}: {e}'})
    return H


def main():
    ap = argparse.ArgumentParser(description='読み上げ手直しツール')
    ap.add_argument('--models', default=os.environ.get('KOKORO_DIR', ''), help='kokoro-v1.0.onnx と voices-v1.0.bin のフォルダ')
    ap.add_argument('--port', type=int, default=8765)
    ap.add_argument('--host', default='127.0.0.1')
    ap.add_argument('--stub', action='store_true', help='モデルなしで動かす（声の代わりに正弦波。画面の確認用）')
    a = ap.parse_args()
    missing = sorted({sp for sp, _ in build_voices.collect()[0] if sp not in build_voices.VOICES})
    if missing:
        sys.exit(f'VOICES に声がない話者：{missing}')
    if not a.stub:
        for n in ('kokoro-v1.0.onnx', 'voices-v1.0.bin'):
            if not os.path.isfile(os.path.join(a.models, n)):
                sys.exit(f'モデルが見つかりません：{os.path.join(a.models, n)}（--models か KOKORO_DIR で指定）')
    print('読み込み中…', flush=True)
    state = State(Engine(a.models, stub=a.stub))
    srv = ThreadingHTTPServer((a.host, a.port), make_handler(state))
    print(f'{len(state.items)} 文。http://localhost:{a.port}/ を開いてください'
          + ('（--stub：本物の声ではありません）' if a.stub else ''), flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
