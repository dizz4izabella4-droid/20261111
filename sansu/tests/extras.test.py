"""Focused Mac Chrome checks for clipboard, draft restoration, nested support and file:// fallback."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright
URL=os.environ.get('SANSU_URL','http://127.0.0.1:18765/sansu/')
CHROME=os.environ.get('SANSU_CHROME','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
checks=[]
def check(name,ok):assert ok,name;checks.append(name);print('PASS:',name,flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=CHROME,headless=False)
 c=b.new_context(viewport={'width':1280,'height':900},permissions=['clipboard-read','clipboard-write'])
 p=c.new_page();p.set_default_timeout(6000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(URL)
 p.evaluate('bnClose();setMode("L");cur="alg";REV=[{...LearningMath.equation({a:3,b:4,x:5}),k:"alg",L:1}];RM=true;next()')
 p.locator('#in').fill('2');p.locator('#lk').click()
 check('問題別ミニ授業の閲覧後も同型確認へ進める',p.locator('#qcard').get_by_role('button',name='解説を閉じて1問ためす',exact=True).is_visible())
 p.locator('#qcard').get_by_role('button',name='この問題をAIに質問',exact=True).click()
 check('ミニ授業は表示した範囲だけを質問文に含める',p.locator('#say').inner_text() in p.locator('#learningPrompt').input_value() and '【アプリの答え】' not in p.locator('#learningPrompt').input_value())
 p.locator('.learning-head button').click();p.locator('#go').click()
 root=p.locator('#qcard');root.get_by_role('button',name='この問題をAIに質問',exact=True).click();d=p.locator('#learningDialog')
 d.get_by_label('解説の行',exact=True).select_option('subtract');d.get_by_label('試したこと（任意）',exact=True).fill('両辺から4を引きました')
 d.get_by_label('質問箇所・引用（自由に編集）',exact=True).fill('<img src=x onerror="window.injected=1"> この操作を教えて')
 check('入力をHTMLとして実行しない',p.evaluate('!window.injected') and p.locator('#learningPrompt').input_value().find('<img')>=0)
 text=p.locator('#learningPrompt').input_value();p.locator('#learningPrompt').fill(text+'\n追記');text=p.locator('#learningPrompt').input_value()
 d.get_by_role('button',name='質問文をコピー',exact=True).click();p.wait_for_timeout(150)
 check('Mac Chromeの実Clipboard APIでコピー','コピーしました。' in d.inner_text() and p.evaluate('navigator.clipboard.readText()')==text)
 p.locator('.learning-head button').click();root.get_by_role('button',name='解説を閉じて1問ためす',exact=True).click();p.locator('.learning-head button').click()
 root.get_by_role('button',name='この問題をAIに質問',exact=True).click()
 check('寄り道後も選んだ解説行・入力・編集文を復元',d.get_by_label('解説の行',exact=True).input_value()=='subtract' and p.locator('#learningPrompt').input_value()==text)
 p.locator('.learning-head button').click();root.get_by_role('button',name='解説を閉じて1問ためす',exact=True).click()
 q=d.locator('.learning-question').inner_text();d.get_by_role('textbox',name='確認問題の答え',exact=True).fill('12')
 d.get_by_role('button',name='どこで止まった？',exact=True).click();d.get_by_role('button',name='計算',exact=True).click()
 # Complete both probes using the original equation parameters, then return to the same confirm problem.
 for answer in ['15','5']:
  d.get_by_role('textbox',name='確認問題の答え',exact=True).fill(answer);d.get_by_role('button',name='答える',exact=True).click();d.get_by_role('button',name='次へ',exact=True).click()
 d.get_by_role('button',name='確認問題に戻る',exact=True).click()
 check('確認→つまずき→確認も1段の支援で入力を保持',d.locator('.learning-question').inner_text()==q and d.get_by_role('textbox',name='確認問題の答え',exact=True).input_value()=='12')
 # The same confirm problem has used assistance after this detour.
 d.get_by_role('button',name='答え・解説を見る',exact=True).click();p.locator('.learning-head button').click()
 p.set_viewport_size({'width':390,'height':844});root.get_by_role('button',name='この問題をAIに質問',exact=True).click()
 out=Path(os.environ.get('SANSU_TEST_OUTPUT','/tmp/sansu-test-output'));out.mkdir(parents=True,exist_ok=True)
 p.screenshot(path=str(out/'mobile-viewport.png'));d.get_by_role('button',name='文章をすべて選択',exact=True).click()
 check('390px: スクロールして下部のコピー操作へ到達',p.locator('#learningPrompt').evaluate('(e)=>e.selectionEnd===e.value.length'))
 p.locator('.learning-head button').click();p.set_viewport_size({'width':1280,'height':900});root.get_by_role('button',name='どこで止まった？',exact=True).click();p.screenshot(path=str(out/'desktop-support.png'))
 p.locator('.learning-head button').click()
 # No Clipboard API also keeps the editable text. file origin is tested in another isolated context.
 local=b.new_context();f=local.new_page();f.goto(Path(__file__).resolve().parents[1].joinpath('index.html').as_uri());f.evaluate('bnClose();setMode("L");Object.defineProperty(navigator,"clipboard",{configurable:true,value:undefined})')
 f.locator('#qcard').get_by_role('button',name='この問題をAIに質問',exact=True).click();fd=f.locator('#learningDialog');fd.get_by_role('button',name='質問文をコピー',exact=True).click()
 check('file://・Clipboard API非対応時に手動コピーを残す','自動コピーできません' in fd.inner_text() and bool(f.locator('#learningPrompt').input_value()))
 check('追加操作のJavaScriptエラーなし',not errors)
 (out/'extras-results.json').write_text(json.dumps({'checks':checks,'errors':errors,'browser':b.version,'headless':False},ensure_ascii=False,indent=2))
 print('PASS',len(checks),'/ FAIL 0',flush=True);b.close()
