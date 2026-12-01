#!/usr/bin/env python3
"""キャラ診断の確認（ヘッドレス Chromium）。リポジトリ直下で：
  THREE_DIR=<node_modules/three> python3 -I chara-check/tests/smoke.py [GLB ...]
three r128 を CDN から読めない環境では THREE_DIR を付ける。GLB を渡すとそれも診断する。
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

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('**/*', route)
    pg.goto(f'http://127.0.0.1:{port}/chara-check/')
    pg.click('#sample')
    pg.wait_for_function("CC_DEBUG.last", timeout=20000)
    L = pg.evaluate("({sum: document.getElementById('sum').innerText, rows: CC_DEBUG.last.rows.map(r => [r.lv, r.item, String(r.val)]), s: {size: CC_DEBUG.last.s.size, facing: CC_DEBUG.last.s.facing, arm: CC_DEBUG.last.s.armDeg}})")
    print('  ', L['sum']); [print('   ', *r) for r in L['rows']]
    ok('◎' in L['sum'] or '△' in L['sum'], '見本を診断できる（直すところなし）')
    ok(L['s']['facing'] == '+Z' and 1.3 < L['s']['size'][1] < 1.7, f"大きさ・向きを測れる {L['s']}")
    for f in sys.argv[1:]:
        pg.set_input_files('#file', f)
        pg.wait_for_function(f"CC_DEBUG.last && CC_DEBUG.last.name === {json.dumps(os.path.basename(f))}", timeout=60000)
        if os.environ.get('SHOT'): pg.wait_for_timeout(1500); pg.locator('#view').screenshot(path=os.environ['SHOT'].replace('.png', '_' + os.path.basename(f) + '.png'))
        print('  ', pg.inner_text('#sum')); [print('   ', *r) for r in pg.evaluate("CC_DEBUG.last.rows.map(r => [r.lv, r.item, String(r.val)])")]
    # 壊れたファイル
    bad = os.path.join('/tmp', 'cc_bad.glb'); open(bad, 'wb').write(b'glTF\x02\x00\x00\x00' + b'\x00' * 30)
    pg.set_input_files('#file', bad)
    pg.wait_for_function("document.getElementById('sum').innerText.includes('読めません')", timeout=5000)
    ok(True, '壊れたファイルは「読めません」と出る')
    pg.click('#sample'); pg.wait_for_function("CC_DEBUG.last && CC_DEBUG.last.name.includes('見本')")
    if os.environ.get('SHOT'): pg.screenshot(path=os.environ['SHOT'], full_page=True)
    pg.evaluate("document.getElementById('b2').click()")
    pg.wait_for_function("document.getElementById('benchRes').innerText.includes('fps')", timeout=40000)
    ok(True, '性能測定が最後まで動く：' + pg.inner_text('#benchRes'))
    ok(pg.evaluate("JSON.parse(localStorage.getItem('charaCheck.bench')).length") == 1, '測定の記録が残る')
    ok(not errs, '画面のエラーなし' + (f'：{errs[:3]}' if errs else ''))
    b.close()
print('ALL PASS' if all(res) else f'FAIL {res.count(False)}')
sys.exit(0 if all(res) else 1)
