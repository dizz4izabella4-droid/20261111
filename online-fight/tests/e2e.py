#!/usr/bin/env python3
"""ブラウザ2台（ヘッドレス Chromium）で、招待URL→キャラ選択→準備OK→対戦（直接／Mac経由）を通しで確かめる。
使い方（リポジトリ直下で）：python3 -I online-fight/tests/e2e.py   ※ playwright と Node.js 18+ が必要
SHOTS=出力フォルダ を付けると画面写真を保存する。
"""
import json, os, subprocess, sys, tempfile, time, urllib.request, shutil
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
OF = os.path.dirname(HERE)
REPO = os.path.dirname(OF)
PORT = 3917
SHOTS = os.environ.get('SHOTS')
results = []


def ok(c, name):
    results.append(bool(c))
    print(('PASS  ' if c else 'FAIL  ') + name, flush=True)


def api(method, path, token, body=None, ctype='application/json'):
    req = urllib.request.Request(f'http://localhost:{PORT}{path}', method=method, data=body,
                                 headers={'X-Admin-Token': token, 'Content-Type': ctype})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())


def main():
    data = tempfile.mkdtemp(prefix='of-e2e-')
    env = dict(os.environ, OF_DATA=data, OF_PORT=str(PORT), OF_NO_TS='1', OF_QUIET='1')
    srv = subprocess.Popen(['node', os.path.join(OF, 'server', 'server.js')], env=env, stdout=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(f'http://localhost:{PORT}/api/info'); break
            except Exception:
                time.sleep(0.1)
        token = json.load(open(os.path.join(data, 'config.json')))['adminToken']
        glb = open(os.path.join(REPO, 'crime-fight', 'assets', 'spare-body-sample.glb'), 'rb').read()
        a = api('POST', '/api/admin/chars?name=%E3%81%82%E3%81%8A', token, glb, 'application/octet-stream')['manifest']
        b = api('POST', '/api/admin/chars?name=%E3%81%82%E3%81%8B', token, glb, 'application/octet-stream')['manifest']
        api('POST', f"/api/admin/chars/{b['id']}/combat", token, json.dumps({'color': '#ff5050', 'stats': {}}).encode())

        with sync_playwright() as pw:
            br = pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
            ctxs = [br.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, device_scale_factor=2),
                    br.new_context(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True, device_scale_factor=2)]
            for mode in ('auto', 'relay'):
                api('POST', '/api/admin/config', token, json.dumps({'netMode': mode, 'publicUrl': f'http://127.0.0.1:{PORT}'}).encode())
                room = api('POST', '/api/admin/rooms', token, json.dumps({'rule': 'look'}).encode())
                pages, errs = [], []
                for i, c in enumerate(ctxs):
                    pg = c.new_page()
                    pg.on('pageerror', lambda e, i=i: errs.append(f'{i}: {e}'))
                    pg.on('console', lambda m, i=i: errs.append(f'{i}: {m.text}') if m.type == 'error' else None)
                    pg.goto(room['invite'])
                    pages.append(pg)
                for i, pg in enumerate(pages):
                    pg.wait_for_selector('#lChars .ch', timeout=8000)
                    pg.locator('#lChars .ch').nth(i).tap()
                try:
                    for pg in pages:
                        pg.wait_for_function("!document.getElementById('lReady').disabled", timeout=20000)
                except Exception:
                    for pg in pages:
                        print('  状態:', pg.inner_text('#lStatus'), pg.evaluate("JSON.stringify(OF_DEBUG.onl.room)"), errs[:5])
                    raise
                if SHOTS:
                    pages[0].screenshot(path=os.path.join(SHOTS, f'lobby_{mode}.png'))
                path0 = pages[0].evaluate('OF_DEBUG.online.path')
                ok(path0 == ('direct' if mode == 'auto' else 'relay'), f'[{mode}] 通信路が決まる（{path0}）')
                for pg in pages:
                    pg.locator('#lReady').tap()
                for pg in pages:
                    pg.wait_for_selector('#game.on', timeout=8000)
                ok(True, f'[{mode}] 2台とも準備OKひとつで対戦が始まる')
                # 1P はキーボード、2P はタッチの P ボタンを押し続ける
                pages[0].keyboard.down('ArrowRight'); time.sleep(1.6); pages[0].keyboard.up('ArrowRight')
                t0 = time.time()
                seq = ['KeyJ', 'KeyK', 'ArrowRight', 'KeyJ', 'ArrowDown', 'KeyK', 'ArrowUp']
                i = 0
                while time.time() - t0 < 9:
                    k = seq[i % len(seq)]; i += 1
                    pages[0].keyboard.down(k); time.sleep(0.12); pages[0].keyboard.up(k)
                    if i % 3 == 0:
                        pages[1].dispatch_event('.tb[data-b="K"]', 'pointerdown'); time.sleep(0.05)
                        pages[1].dispatch_event('.tb[data-b="K"]', 'pointerup')
                if SHOTS:
                    pages[0].screenshot(path=os.path.join(SHOTS, f'game_portrait_{mode}.png'))
                    pages[1].screenshot(path=os.path.join(SHOTS, f'game_landscape_{mode}.png'))
                st = [pg.evaluate('''(() => { const s = OF_DEBUG.onl.session; return { frame: s.frame, stats: s.stats, hashes: s.confirmedHashes.slice(-40), hp: [OF.core.view(s.state,0).hp, OF.core.view(s.state,1).hp] }; })()''') for pg in pages]
                h0 = {f: h for f, h in st[0]['hashes']}
                common = [(f, h) for f, h in st[1]['hashes'] if f in h0]
                ok(all(s['frame'] > 400 for s in st), f'[{mode}] 60Hzで進む（{st[0]["frame"]}F / {st[1]["frame"]}F・約9秒）')
                ok(len(common) >= 5 and all(h0[f] == h for f, h in common) and all(s['stats']['desyncs'] == 0 for s in st),
                   f'[{mode}] 両者の確定状態が一致（照合{len(common)}件・戻り最大{st[0]["stats"]["maxRollback"]}/{st[1]["stats"]["maxRollback"]}F）')
                ok(st[0]['hp'] != [1000, 1000] or st[1]['hp'] != [1000, 1000], f'[{mode}] 入力が届いて攻撃が当たる（体力 {st[0]["hp"]}）')
                if mode == 'relay' and os.environ.get('FULL', '1') == '1':
                    # 最後まで（CPU に任せて）→ 結果の照合 → もう一度
                    for pg in pages:
                        pg.evaluate('OF_DEBUG.autoplay = true')
                    for pg in pages:
                        pg.wait_for_selector('#ov.on', timeout=300000)
                    txt = [pg.inner_text('#ovBig') + ' ' + pg.inner_text('#ovText') for pg in pages]
                    ok(all('一致しました' in t for t in txt) and ('YOU WIN' in txt[0]) != ('YOU WIN' in txt[1]) or all('DRAW' in t for t in txt), f'[{mode}] 試合が最後まで進み、勝敗が一致：{txt}')
                    for pg in pages:
                        pg.locator('#ovBtns button').nth(0).tap()
                    for pg in pages:
                        pg.wait_for_function("OF_DEBUG.onl.session && OF_DEBUG.onl.session.frame > 60", timeout=15000)
                    ok(True, f'[{mode}] 「もう一度」ひとつで再戦が始まる')
                    for pg in pages:
                        pg.evaluate('OF_DEBUG.autoplay = false')
                # 1P がやめる → 2P に中断が伝わり、ルームへ戻れる
                pages[0].on('dialog', lambda d: d.accept())
                pages[0].click('#back')
                pages[1].wait_for_selector('#ov.on', timeout=5000)
                ok('やめました' in pages[1].inner_text('#ovText'), f'[{mode}] やめたことが相手に伝わる')
                pages[1].locator('#ovBtns button').nth(1).tap()
                pages[1].wait_for_selector('#scr-lobby.on', timeout=3000)
                ok(not [e for e in errs if 'favicon' not in e], f'[{mode}] 画面のエラーなし' + (f'：{errs[:3]}' if errs else ''))
                # 2回目は素材を取り直さない
                if mode == 'relay':
                    reused = pages[1].evaluate("Object.values(OF_DEBUG.onl.assets).every(a => a.bytes.got === 0)")
                    ok(reused, '[relay] 2回目のルームでは素材を取り直さない（端末に保存済み）')
                for pg in pages:
                    pg.close()
            # 協力：ルームの中で「協力」に切り替え → 準備OK → 最後まで → 結果一致
            api('POST', '/api/admin/config', token, json.dumps({'netMode': 'auto', 'publicUrl': f'http://127.0.0.1:{PORT}'}).encode())
            room = api('POST', '/api/admin/rooms', token, json.dumps({'rule': 'look', 'mode': 'versus'}).encode())
            pages, errs = [], []
            for i, c in enumerate(ctxs):
                pg = c.new_page()
                pg.on('pageerror', lambda e, i=i: errs.append(f'{i}: {e}'))
                pg.on('console', lambda m, i=i: errs.append(f'{i}: {m.text}') if m.type == 'error' else None)
                pg.goto(room['invite'])
                pages.append(pg)
            for i, pg in enumerate(pages):
                pg.wait_for_selector('#lChars .ch', timeout=8000)
                pg.locator('#lChars .ch').nth(i).tap()
            pages[0].locator('#lModes button[data-m="coop"]').tap()
            for pg in pages:
                pg.wait_for_function("OF_DEBUG.onl.room && OF_DEBUG.onl.room.mode === 'coop'", timeout=5000)
            ok(all('協力' in pg.inner_text('#lRoom') for pg in pages), '[協力] ルームの中で協力に切り替わり、2台に伝わる')
            for pg in pages:
                pg.wait_for_function("!document.getElementById('lReady').disabled", timeout=20000)
            for pg in pages:
                pg.locator('#lReady').tap()
            for pg in pages:
                pg.wait_for_selector('#game.on', timeout=8000)
            ok(all(pg.evaluate("OF_DEBUG.onl.match.mode") == 'coop' for pg in pages), '[協力] 協力の試合が始まる')
            time.sleep(4)
            for pg in pages:
                pg.evaluate('OF_DEBUG.autoplay = true')
            time.sleep(8)
            if SHOTS:
                pages[0].screenshot(path=os.path.join(SHOTS, 'coop_portrait.png'))
                pages[1].screenshot(path=os.path.join(SHOTS, 'coop_landscape.png'))
            st = [pg.evaluate('''(() => { const s = OF_DEBUG.onl.session; return { frame: s.frame, stats: s.stats, hashes: s.confirmedHashes.slice(-40), enemies: [2,3,4,5,6,7].filter(i => OF.core.view(s.state,i).active).length }; })()''') for pg in pages]
            h0 = {f: h for f, h in st[0]['hashes']}
            common = [(f, h) for f, h in st[1]['hashes'] if f in h0]
            ok(len(common) >= 5 and all(h0[f] == h for f, h in common) and all(x['stats']['desyncs'] == 0 for x in st),
               f'[協力] 敵がいる状態でも両者の確定状態が一致（照合{len(common)}件・敵{st[0]["enemies"]}体・戻り最大{st[0]["stats"]["maxRollback"]}/{st[1]["stats"]["maxRollback"]}F）')
            if os.environ.get('FULL', '1') == '1':
                for pg in pages:
                    pg.wait_for_selector('#ov.on', timeout=420000)
                txt = [pg.inner_text('#ovBig') + ' ' + pg.inner_text('#ovText') for pg in pages]
                same = txt[0].split(' ')[0] == txt[1].split(' ')[0]
                ok(all('一致しました' in t for t in txt) and same and ('MISSION CLEAR' in txt[0] or 'GAME OVER' in txt[0]), f'[協力] 最後まで進み、結果が一致：{txt}')
            ok(not [e for e in errs if 'favicon' not in e], '[協力] 画面のエラーなし' + (f'：{errs[:3]}' if errs else ''))
            for pg in pages:
                pg.close()
            for c in ctxs:
                c.close()
            # 練習・擬似回線
            c = br.new_context(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True)
            pg = c.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(f'http://localhost:{PORT}/')
            pg.click('#mSim')
            pg.evaluate("document.getElementById('sRtt').value=150; document.getElementById('sJit').value=20; document.getElementById('sLoss').value=3; document.getElementById('sRtt').dispatchEvent(new Event('input'))")
            pg.select_option('#sDelay', '2')
            t0 = time.time()
            while time.time() - t0 < 6:
                pg.keyboard.down('ArrowRight'); time.sleep(0.2); pg.keyboard.up('ArrowRight'); pg.keyboard.press('KeyJ'); pg.keyboard.press('KeyK')
            txt = pg.inner_text('#sStats')
            if SHOTS:
                pg.screenshot(path=os.path.join(SHOTS, 'sim.png'))
            ok('ズレ0' in txt and not errs, f'擬似回線（往復150ms・欠落3%）でズレなし：{txt}')
            c.close()
            # 協力の練習（CPUの相棒と）：必殺・投げも押してみる
            c = br.new_context(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True)
            pg = c.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(f'http://localhost:{PORT}/')
            pg.click('#mCoop')
            t0 = time.time()
            while time.time() - t0 < 10:
                pg.keyboard.down('ArrowRight'); time.sleep(0.15); pg.keyboard.up('ArrowRight')
                pg.keyboard.press('KeyL'); pg.keyboard.press('KeyJ')
                pg.dispatch_event('.tb[data-b="S"]', 'pointerdown'); time.sleep(0.05); pg.dispatch_event('.tb[data-b="S"]', 'pointerup')
            info = pg.evaluate("(() => { const st = OF_DEBUG.readInput; return true; })()")
            if SHOTS:
                pg.screenshot(path=os.path.join(SHOTS, 'coop_practice.png'))
            ok(not errs, '協力の練習が動き、画面のエラーなし' + (f'：{errs[:3]}' if errs else ''))
            c.close()
            br.close()
    finally:
        srv.terminate()
        shutil.rmtree(data, ignore_errors=True)
    fails = results.count(False)
    print(f'FAIL {fails} / PASS {results.count(True)}' if fails else f'ALL PASS ({len(results)})')
    sys.exit(1 if fails else 0)


main()
