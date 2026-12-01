#!/usr/bin/env python3
"""スマホ用の軽量化（light.html）の確認（ヘッドレス Chromium）。リポジトリ直下で：
  THREE_DIR=<node_modules/three> python3 -I chara-check/tests/light.py [GLB ...]
GLB を渡さなければ見本（スペアボディ）で試す。three r128 を CDN から読めない環境では THREE_DIR を付ける。
"""
import os, sys, json, threading, http.server, functools, socketserver
from playwright.sync_api import sync_playwright
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
THREE = os.environ.get('THREE_DIR')
res = []
def ok(c, n): res.append(bool(c)); print(('PASS  ' if c else 'FAIL  ') + n, flush=True)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=REPO))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

def route(r):
    u = r.request.url
    if THREE:
        if 'three.min.js' in u: return r.fulfill(path=os.path.join(THREE, 'build', 'three.min.js'))
        if '/examples/js/' in u: return r.fulfill(path=os.path.join(THREE, 'examples', 'js', u.split('/examples/js/')[1]))
        if '/examples/jsm/' in u: return r.fulfill(path=os.path.join(THREE, 'examples', 'jsm', u.split('/examples/jsm/')[1]), headers={'Content-Type': 'text/javascript', 'Access-Control-Allow-Origin': '*'})
        if 'three.module.js' in u: return r.fulfill(path=os.path.join(THREE, 'build', 'three.module.js'), headers={'Content-Type': 'text/javascript', 'Access-Control-Allow-Origin': '*'})
    return r.continue_()

def run(pg, label, preset, expect_small):
    pg.goto(f'http://127.0.0.1:{port}/chara-check/light.html')
    pg.click('#sample'); pg.wait_for_function("document.getElementById('go').disabled === false", timeout=10000)
    pg.click('#' + preset); pg.click('#go')
    pg.wait_for_function("document.getElementById('res').style.display !== 'none' || document.getElementById('log').innerText.includes('できません')", timeout=240000)
    if 'できません' in pg.inner_text('#log'):
        ok(False, f'{label}：失敗 ' + pg.inner_text('#log')); return None
    sizes = pg.evaluate("[...document.querySelectorAll('#rows tr')][0].innerText")
    out = pg.evaluate("CHARA_LIGHT.result.glb.byteLength"); inp = pg.evaluate("CHARA_LIGHT.result ? 1 : 0")
    print('  ', label, pg.inner_text('#resSum').replace('\n', ' '), '|', pg.inner_text('#steps'))
    ok(out > 1000, f'{label}：書き出せた（{out:,} bytes）')
    return out

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
    pg.route('**/*', route)
    src_size = os.path.getsize(os.path.join(REPO, 'crime-fight/assets/spare-body-sample.glb'))
    a = run(pg, '格闘で使う用', 'p1', True)
    ok(a and a < src_size, f'格闘で使う用：元 {src_size:,} より小さい')
    if os.environ.get('SHOT'): pg.screenshot(path=os.environ['SHOT'], full_page=True)
    # 診断ページへ渡して読めるか（格闘と同じ r128 で読める形式）
    pg.click('#check'); pg.wait_for_url('**/index.html', timeout=10000)
    pg.wait_for_function("window.CC_DEBUG && CC_DEBUG.last && CC_DEBUG.last.name.includes('.light.glb')", timeout=30000)
    print('  診断：', pg.inner_text('#sum'))
    ok(pg.evaluate("CC_DEBUG.last.rows.every(r => r.lv !== 'ng')"), '診断ページで読めた（渡せた・✕なし）')
    ok(pg.evaluate("CC_DEBUG.last.s.size[1]") > 1.3, '軽くした後も身長が保たれている')
    # 配布用（KTX2＋メッシュ圧縮）
    c = run(pg, '配布・表示用', 'p2', True)
    ok(c and a and c < a, f'配布・表示用：さらに小さい（{c:,}）' if c else '配布・表示用')
    pg.click('#check'); pg.wait_for_url('**/index.html', timeout=10000)
    pg.wait_for_function("window.CC_DEBUG && CC_DEBUG.last && CC_DEBUG.last.name.includes('.light.glb')", timeout=60000)
    print('  診断：', pg.inner_text('#sum'))
    ok(pg.evaluate("CC_DEBUG.last.s.size[1]") > 1.3, '配布・表示用も診断ページで表示できる（身長が正しい）')
    # 診断 → 軽量化へ渡す
    pg.click('#toLight'); pg.wait_for_url('**/light.html', timeout=10000)
    pg.wait_for_function("document.getElementById('go').disabled === false", timeout=10000)
    ok('.light.glb' in pg.inner_text('#src'), '診断ページから軽量化ページへ渡せる')
    # 壊れたファイル
    bad = '/tmp/cc_bad2.glb'; open(bad, 'wb').write(b'glTF\x02\x00\x00\x00' + b'\x00' * 30)
    pg.set_input_files('#file', bad); pg.click('#go')
    pg.wait_for_function("document.getElementById('log').innerText.includes('できません')", timeout=10000)
    ok(True, '壊れたファイルは「できませんでした」と出る')
    for f in sys.argv[1:]:
        pg.set_input_files('#file', f); pg.click('#go')
        pg.wait_for_function("document.getElementById('res').style.display !== 'none' || document.getElementById('log').innerText.includes('できません')", timeout=240000)
        print('  ', os.path.basename(f), pg.inner_text('#resSum').replace('\n', ' ') if pg.is_visible('#res') else pg.inner_text('#log'))
    ok(not [e for e in errs if 'favicon' not in e and 'Missing required GLB' not in e], '画面のエラーなし' + (f'：{errs[:3]}' if errs else ''))
    b.close()
print('ALL PASS' if all(res) else f'FAIL {res.count(False)}')
sys.exit(0 if all(res) else 1)
