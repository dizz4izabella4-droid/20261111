# G（5ボタン・ガトリング・最速5F・D投げ・3ボタンRC）と T（4ボタン・同時押し投げ）の確認。frames.py の道具（__F）を使う
import asyncio, os, re
from playwright.async_api import async_playwright
NM = os.environ.get('THREE_DIR', 'node_modules/three/')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
THREE = open(NM + 'build/three.min.js', 'rb').read(); GL = open(NM + 'examples/js/loaders/GLTFLoader.js', 'rb').read()
JS = re.search(r'JS = r"""(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'frames.py'), encoding='utf-8').read(), re.S).group(1)
async def open_mode(b, mode, errs):
    pg = await (await b.new_context(viewport={'width': 960, 'height': 540})).new_page()
    pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
    await pg.add_init_script("try{localStorage.setItem('crimeFight.hideHello','1')}catch(e){}")
    await pg.route('**/three.min.js', lambda r: r.fulfill(body=THREE, content_type='application/javascript'))
    await pg.route('**/GLTFLoader.js', lambda r: r.fulfill(body=GL, content_type='application/javascript'))
    await pg.goto('http://localhost:8765/crime-fight/'); await pg.wait_for_function("document.getElementById('c2card').textContent.indexOf('読み込み中')<0", timeout=180000)
    await pg.evaluate(f"document.querySelector('#modes button[data-m={mode}]').click();document.getElementById('train').click()")
    await pg.wait_for_function('CF_DEBUG.P1 && CF_DEBUG.game.mode=="training"', timeout=90000); await pg.wait_for_timeout(500)
    await pg.evaluate("window.NORMALS_S = () => CF_DEBUG.P1.normals(); window.__press = CF_DEBUG.press; 0"); await pg.evaluate(JS)
    return pg
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    ok = ng = 0
    def chk(label, cond, info=''):
      nonlocal ok, ng
      if cond: ok += 1
      else: ng += 1
      print(('PASS ' if cond else 'FAIL ') + label + (' ' + str(info) if info else ''), flush=True)
    pg = await open_mode(b, 'G', errs)
    print('== G：5ボタン（P・K・S・HS・D）')
    for btn, want in [('P', '5P'), ('HP', '5K'), ('LK', '5S'), ('K', '5HS'), ('D', '5D（中段・浮かせ）')]:
      r = await pg.evaluate("(b)=>__F.measure(b,'',.6,'stand')", btn); chk(f'{btn} → {want}', r['name'] == want, r)
    r = await pg.evaluate("__F.measure('P','',.6,'stand')"); chk('最速の技（5P）の発生 5F', r['startup'] == 5, r)
    print('== G：ガトリング P→K→S→HS→D（当たったときだけ）')
    r = await pg.evaluate("""(()=>{__F.setup(.6,'stand');const D=CF_DEBUG,P2=D.P2,seq=['P','HP','LK','K','D'],names=[];let k=0,mc=0;__F.press(seq[0],'');
      for(let i=0;i<120&&k<seq.length;i++){D.step();if(i===0)__F.clear();const a=D.P1.atk;if(a&&D.P1.state==='attack'&&names[names.length-1]!==a.def.name)names.push(a.def.name);if(a&&a.contact&&names.length===k+1){k++;if(k<seq.length)D.IN.buf[seq[k]]=8}mc=Math.max(mc,P2.combo)}
      __F.clear();return{names,combo:mc}})()""")
    chk('5P→5K→5S→5HS→5D と5つつながる', len(r['names']) == 5 and r['combo'] >= 4, r)
    r = await pg.evaluate("""(()=>{__F.setup(.6,'stand');const D=CF_DEBUG;__F.press('K','');let names=[];for(let i=0;i<40;i++){D.step();if(i===0)__F.clear();if(i===14)D.IN.buf.P=8;const a=D.P1.atk;if(a&&D.P1.state==='attack'&&names[names.length-1]!==a.def.name)names.push(a.def.name)}__F.clear();return names})()""")
    chk('5HS→5P（逆向き）はつながらない', r == ['5HS'], r)
    print('== G：投げ（前＋D）・RC（P＋K＋S 同時）')
    r = await pg.evaluate("""(()=>{__F.setup(.6,'stand');const D=CF_DEBUG;__F.press('D','f');let s=false;for(let i=0;i<30;i++){D.step();if(i===0)__F.clear();if(D.P2.state==='thrown'){s=true;break}}__F.clear();return s})()""")
    chk('前＋D で投げ', r is True, r)
    r = await pg.evaluate("""(()=>{__F.setup(.6,'stand');const D=CF_DEBUG,I=D.IN,P1=D.P1;P1.tension=100;__F.press('K','');for(let i=0;i<14;i++){D.step();if(i===0)__F.clear()}window.__press(I,'P');window.__press(I,'HP');window.__press(I,'LK');let low=100;for(let i=0;i<14;i++){D.step();low=Math.min(low,P1.tension)}__F.clear();return{t:low,state:P1.state}})()""")
    chk('P＋K＋S の同時押しで RC（テンション50消費）', r['t'] <= 55, r)
    await pg.close()
    pg = await open_mode(b, 'T', errs)
    print('== T：4ボタン（左P・右P・左K・右K）・投げ（左P＋左K／右P＋右K）')
    for btn, want in [('P', 'ジャブ'), ('HP', 'ストレート'), ('LK', '前蹴り'), ('K', '上段回し蹴り')]:
      r = await pg.evaluate("(b)=>__F.measure(b,'',.6,'stand')", btn); chk(f'{btn} → {want}', r['name'] == want, r)
    for pair in [('P', 'LK'), ('HP', 'K')]:
      r = await pg.evaluate("""([a,b])=>{__F.setup(.6,'stand');const D=CF_DEBUG,I=D.IN;window.__press(I,a);window.__press(I,b);let s=false;for(let i=0;i<30;i++){D.step();if(D.P2.state==='thrown'){s=true;break}}__F.clear();return s}""", list(pair))
      chk(f'{pair[0]}＋{pair[1]} 同時で投げ', r is True, r)
    print(f'結果: PASS {ok} / FAIL {ng}', 'エラー:', errs[:5] or 'なし'); await b.close()
asyncio.run(main())
