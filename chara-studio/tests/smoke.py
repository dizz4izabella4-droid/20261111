"""３Dキャラクター制作 の確認スクリプト（公開前に1回だけ走らせる）。

使い方（リポジトリ直下で）:
    python3 -I chara-studio/tests/smoke.py
    THREE_DIR=/path/to/node_modules/three python3 -I chara-studio/tests/smoke.py   # three.js r128 をCDNの代わりに手元から読む

確かめること（PASS / FAIL を1行ずつ表示。最後に FAIL の数で終了コード）:
  1. 外枠と「頭」タブが開く
  2. 頭：正面の絵を貼れる（テスト画像を自動生成）
  3. 頭を保持できる（髪つき合体GLB）
  4. 体を保持できる（スペアボディの傀儡用GLB）
  5. 合体：アッセンブルに体と頭の2部品が入る
  6. 再読み込み後も保持データが残る
  7. ページのエラーが0件
必要なもの: pip の playwright（chromium）、Pillow。
ヘッドレスの描画は遅いので、頭アプリの描画だけ止めて操作する（アプリの中身は変えない）。
"""
import functools, http.server, os, re, sys, tempfile, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
THREE = os.environ.get('THREE_DIR')
PORT = 8790
fails = 0


def check(name, ok, info=''):
    global fails
    print(('PASS ' if ok else 'FAIL ') + name + ('  ' + str(info) if info else ''))
    if not ok:
        fails += 1


def test_image():
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (1024, 1024), (120, 160, 220)); d = ImageDraw.Draw(im)
    d.ellipse((262, 150, 762, 900), fill=(240, 200, 175))
    for x in (400, 624):
        d.ellipse((x - 45, 430, x + 45, 480), fill=(255, 255, 255)); d.ellipse((x - 18, 435, x + 18, 475), fill=(60, 40, 40))
    d.ellipse((440, 650, 584, 700), fill=(190, 90, 100))
    p = os.path.join(tempfile.mkdtemp(), 'front.png'); im.save(p); return p


def route(r):
    m = re.search(r'three(?:\.js/r128|@0\.128\.0)/(.*)$', r.request.url)
    if THREE and m:
        p = os.path.join(THREE, m.group(1) if m.group(1).startswith('examples') else 'build/' + m.group(1).split('/')[-1])
        if os.path.exists(p):
            return r.fulfill(path=p, content_type='application/javascript')
    r.continue_()


def main():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
    errs = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx = b.new_context(viewport={'width': 1400, 'height': 900}); ctx.route('**/*', route)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        idle = lambda t=180000: pg.wait_for_function("!document.getElementById('busy').classList.contains('on')", timeout=t)
        pg.goto(f'http://127.0.0.1:{PORT}/chara-studio/'); pg.wait_for_timeout(9000)
        hf = next((f for f in pg.frames if 'head-studio' in f.url), None)
        check('1 外枠と頭タブ', bool(hf) and hf.evaluate('typeof exportCombined') == 'function')
        hf.evaluate('renderer.render=()=>{}')
        hf.click('#tabs button:nth-child(4)')
        with hf.page.expect_file_chooser() as fc:
            hf.click('#tabHold .tab.on button:has-text("画像を選んで貼る")')
        fc.value.set_files(test_image()); pg.wait_for_timeout(3000)
        check('2 頭：絵を貼る', hf.evaluate('!!(FP.paste&&FP.paste.canvas)'), hf.evaluate('FPUI.stat.textContent'))
        pg.click('#hold'); idle()
        check('3 頭を保持', '保持しました' in pg.inner_text('#msg'), pg.inner_text('#msg'))
        pg.click('#tabs button[data-k=body]'); pg.wait_for_timeout(12000)
        pg.click('#hold'); idle()
        check('4 体を保持', '保持しました' in pg.inner_text('#msg'), pg.inner_text('#msg'))
        pg.click('#tabs button[data-k=asm]'); pg.wait_for_timeout(9000)
        pg.click('#merge'); idle(); pg.wait_for_timeout(5000)
        af = next(f for f in pg.frames if 'parts-studio' in f.url)
        left = af.evaluate("document.getElementById('left').innerText")
        check('5 合体（2部品）', '2 部品' in left, re.sub(r'\s+', ' ', left)[-60:])
        pg.reload(); pg.wait_for_timeout(3000)
        held = pg.inner_text('#heldList')
        check('6 再読み込み後も保持', '頭' in held and '体' in held)
        check('7 ページのエラー0件', not errs, errs[:3])
        b.close()
    print('FAIL', fails, '件' if fails else '')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
