"""Chrome integration checks. Optional dependency: Playwright Python.
Run a static server at repo root; MATHI_URL defaults to http://127.0.0.1:18766/math-i/.
Uses a fresh browser profile and never reads a personal Chrome profile.
"""
import json, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright
URL=os.environ.get('MATHI_URL','http://127.0.0.1:18766/math-i/')
CHROME=os.environ.get('MATHI_CHROME','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
checks=[]; errors=[]
def check(name,ok=True):
 assert ok,name
 checks.append(name);print('PASS:',name,flush=True)
def ev(code):return page.evaluate(code)
def panel():return page.locator('#mathi-quadratic')
def action(name):return panel().locator('[data-action="'+name+'"]').last

def chapter(i,step=0):
 ev(f'()=>{{li={i};si={step};home=0;draw()}}')

def open_scene(id):
 if not panel().count():
  chapter(4);page.locator('.q-entry [data-scene="points"]').click()
 if not panel().locator('.q-scenes').get_attribute('open') is not None:panel().locator('.q-scenes summary').click()
 panel().locator('nav [data-scene="'+id+'"]').click()

def finish():
 action('confirm').click()
 for _ in range(12):
  if panel().locator('.q-question-list').count():return
  action('next').click()
 raise AssertionError('conversation did not finish')

def answer(id,i):panel().locator('[data-question="'+id+'"] [data-action="answer"][data-answer="'+str(i)+'"]').click()
def record(id):return ev('JSON.parse(localStorage.getItem("mathI.quadratic.v1")).questions['+json.dumps(id)+']')
def legacy():return ev('Object.fromEntries(Object.entries(localStorage).filter(([k])=>k!=="mathI.quadratic.v1"))')
def overflow():return ev('document.documentElement.scrollWidth<=window.innerWidth+1')
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=CHROME,headless=True)
 ctx=browser.new_context(viewport={'width':1100,'height':900},reduced_motion='reduce')
 page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.set_default_timeout(7000)
 page.goto(URL);page.wait_for_timeout(200)
 check('旧ホームと10単元が起動',page.locator('.gal .gc').count()==10 and not errors)
 original_lengths=ev('L.map(l=>l.s.length)')
 chapter(4);base=legacy();page.locator('.q-entry [data-scene="points"]').click()
 check('2次関数開始から同じ画面に1つ開く',panel().count()==1 and '式・表・グラフ' in panel().inner_text())
 panel().locator('.q-prediction input').last.check();finish()
 check('分からないの予想から式・表・曲線・問題へ進行',panel().locator('table').count()==1 and panel().locator('.q-curve').count()==1 and panel().locator('[data-question="P03"]').count()==1)
 answer('P02',1);check('符号に対応した誤答説明','符号' in panel().locator('[data-question="P02"] .q-feedback').inner_text())
 answer('P02',0);check('誤答後の正解と初回の誤答を区別',record('P02')['firstCorrect'] is False and record('P02')['lastCorrect'] is True and record('P02')['attempts']==2)
 answer('P03',2);panel().locator('[data-question="P03"] [data-action="support"]').click()
 check('誤答から負の数の補足に寄り道','負の数を2乗' in panel().locator('h2').inner_text())
 action('return').click();check('補足から回答状態を保って復帰',panel().locator('[data-question="P03"] .q-feedback').inner_text()!='')
 panel().locator('[data-question="P03"] [data-action="hint"]').click();answer('P03',0)
 check('ヒント使用の保存',record('P03')['hintUsed'] is True)
 for id in ['prereq','points','coefficient','shift','square-area','square-vertex','square-factor','domain','roots','forms','inequality']:
  open_scene(id)
  check(id+': 予想と初期の図',panel().locator('.q-prediction input').count()>=3 and panel().locator('.q-conversation').get_attribute('data-view-id') is not None)
  action('confirm').click()
  observed=[];views=[];rises=[]
  for _ in range(12):
   observed.append(panel().locator('.q-conversation').get_attribute('data-line-id'));views.append(panel().locator('.q-conversation').get_attribute('data-view-id'))
   if id=='coefficient':rises.append(panel().locator('.q-rise').count())
   if panel().locator('.q-question-list').count():break
   action('next').click()
  check(id+': 会話・図と操作を最後まで表示',len(observed)>=3 and not panel().locator('.q-controls').is_disabled())
  if id=='coefficient':
   check('増加量1・3・5の補助線を順に表示',rises[:3]==[1,2,3])
   panel().locator('[data-key="a"][data-val="2"]').click()
   check('係数の比較は同縮尺、0を除く',panel().locator('.q-baseline').count()==1 and panel().locator('[data-key="a"][data-val="0"]').count()==0)
   panel().locator('[data-key="a"][data-val="-1"]').click();check('負の係数の向き','上に凸' in panel().locator('.q-visual').inner_text())
  if id=='shift':
   panel().locator('[data-key="axis"][data-val="p"]').click();slider=panel().locator('[data-value="p"][type="range"]');slider.focus();before=ev('({li,si,ln})');page.keyboard.press('ArrowRight');page.keyboard.press('Space')
   check('スライダーのキーで既存章が進まない',ev('({li,si,ln})')==before)
   check('p操作時はqを0に固定','q＝0' in panel().locator('.q-controls').inner_text())
   panel().locator('[data-key="axis"][data-val="q"]').click();check('q操作時はpを2に固定','p＝2' in panel().locator('.q-controls').inner_text())
  if id=='square-area':
   panel().locator('[data-value="areaX"][type="number"]').fill('4');check('面積図の辺と面積の一致','16＋24＋9＝49＝7²' in panel().locator('.q-visual').inner_text())
  if id=='square-vertex':
   panel().locator('[data-action="row"][data-delta="-1"]').click();check('平方完成の途中式を手動で戻せる',panel().locator('.q-equations li').count()==4)
   panel().locator('[data-scene="square-factor"][data-action="support"]').click();action('close').click();check('係数2の補足を閉じて元へ','平方完成すると' in panel().locator('h2').inner_text())
  if id=='domain':
   panel().locator('[data-key="domain"][data-val="0,4"]').click();check('両端の最大値とxを表示','x＝0, 4' in panel().locator('.q-extrema').inner_text())
   panel().locator('[data-key="domain"][data-val="3,5"]').click();sec=panel().locator('[data-question="P08"]');sec.locator('select[name="y"]').select_option('0');sec.locator('select[name="x"]').select_option('2');sec.get_by_role('button',name='回答を確かめる',exact=True).click();check('表にないxとyの組でも範囲を先に確認','範囲' in sec.locator('.q-feedback').inner_text())
  if id=='roots':
   check('共有点2個から1個を経て0個へ進む',views.index('roots-two')<views.index('roots-touch')<views.index('roots-none'))
   panel().locator('[data-key="c"][data-val="4"]').click();check('D=0の根を一重描画',panel().locator('.q-visual .q-point').count()==2 and '共有点：(2,0)' in panel().locator('.q-visual').inner_text())
   # The second dot is the independent moving point at x=3, not a repeated root.
   panel().locator('[data-key="c"][data-val="5"]').click();check('D<0の実数解なし','共有点：なし' in panel().locator('.q-visual').inner_text())
  if id=='forms':
   panel().locator('[data-key="form"][data-val="2"]').click();check('同じグラフで因数分解形の交点強調','(1,0),(3,0)' in panel().locator('.q-visual').inner_text())
  if id=='inequality':
   check('上向きの等号を確認してから下向きと比較',views.index('inclusive')<views.index('reverse'))
   for example,expect in [('positive','解なし'),('tangent','解なし')]:
    panel().locator('[data-key="example"][data-val="'+example+'"]').click();panel().locator('[data-key="op"][data-val="<"]').click();check('不等式別例 '+example,panel().locator('.q-answer-range').inner_text()==expect)
   panel().locator('[data-key="op"][data-val="≥"]').click();check('x²≥0は全実数',panel().locator('.q-answer-range').inner_text()=='すべての実数')
  check(id+': デスクトップで横はみ出しなし',overflow())
 # Reasons, independent answer, shown solution and preserving old records.
 open_scene('shift');finish();panel().locator('.q-reason summary').click();answer('R-shift',0);check('理由問題の採点',record('R-shift')['firstCorrect'] is True)
 open_scene('square-vertex');finish();sec=panel().locator('[data-question="S02"]');check('S02の途中式は最初に隠す',sec.locator('.q-hint,.q-solution').count()==0);sec.locator('[data-action="solution"]').click();answer('S02',0);check('解答閲覧後の正解を記録',record('S02')['solutionSeen'] is True)
 # Store snapshot unchanged by the new questions (chapter navigation itself uses existing seen/habit).
 base=legacy();answer('S01',0);check('新問題は旧章別正解数・継続記録を更新しない',legacy()==base)
 panel().locator('.q-scenes summary').click();action('review').click();check('復習は支援の必要な問題を優先して解答を隠す',panel().locator('[data-question="P02"]').count()==1 and panel().locator('.q-solution,.q-hint').count()==0)
 answer('P02',0);check('復習しても過去の初回記録が消えない',record('P02')['firstCorrect'] is False)
 action('end-review').click();action('replay').click();check('もう一度で予想に戻る',panel().locator('.q-prediction').count()==1)
 action('confirm').click();action('next').click();last=ev('JSON.parse(localStorage.getItem("mathI.quadratic.v1")).last');action('close').click()
 check('閉じると入口にフォーカス復帰',ev('document.activeElement.closest(".q-entry")!==null'))
 page.reload();chapter(4);page.locator('.q-entry [data-action="resume"]').click();check('再読込して保存した発言から再開',panel().locator('.q-conversation').get_attribute('data-line-id')==last['scene']+'-'+str(last['line']+1))
 page.locator('#bt').click();check('ミミOFFでも必要な問いは残りパネル重複なし',panel().count()==1 and '🐰' not in panel().locator('.q-speaker').inner_text() and panel().locator('.q-line').inner_text()!='')
 page.locator('#tabs button').nth(5).click();check('別章に移動するとパネル破棄',panel().count()==0)
 # Both mapped inequality entry points.
 for heading in ['グラフで符号を見る','解の読み方']:
  step=ev('L[8].s.findIndex(s=>s[0]=='+json.dumps(heading)+')');chapter(8,step);page.locator('.q-entry [data-scene="inequality"]').click();check('二次不等式の直接入口 '+heading,panel().locator('.q-conversation').get_attribute('data-view-id')=='roots-only');action('close').click()
 check('既存章配列の段階数を変更していない',ev('L.map(l=>l.s.length)')==original_lengths)
 # Mobile width including all scenes in explore mode.
 page.set_viewport_size({'width':375,'height':812})
 for id in ['points','coefficient','shift','square-area','square-vertex','domain','roots','forms','inequality']:
  open_scene(id);finish();check(id+': 375pxで横はみ出しなし',overflow())
 # Capture one representative mobile and desktop state when explicitly requested by env.
 if os.environ.get('MATHI_SHOT_DIR'):
  path=Path(os.environ['MATHI_SHOT_DIR']);path.mkdir(parents=True,exist_ok=True);panel().screenshot(path=str(path/'mobile.png'))
  page.set_viewport_size({'width':1100,'height':900});open_scene('domain');finish();panel().screenshot(path=str(path/'desktop.png'))
 # Corrupt / denied storage, file:// and reduced motion.
 ev('localStorage.setItem("mathI.quadratic.v1","{bad")');page.reload();chapter(4);page.locator('.q-entry [data-scene="points"]').click();finish();check('不正JSONでも教材が動く',panel().locator('.q-question-list').count()==1)
 denied=browser.new_context(viewport={'width':375,'height':812});denied.add_init_script('Object.defineProperty(window,"localStorage",{get(){throw new DOMException("denied","SecurityError")}})');p2=denied.new_page();p2.on('pageerror',lambda e:errors.append(str(e)));p2.goto(URL);p2.evaluate('()=>{li=4;si=0;home=0;draw()}');p2.locator('.q-entry [data-scene="points"]').click();check('保存拒否でも記憶内で続けられる','保存できない' in p2.locator('#mathi-quadratic').inner_text());denied.close()
 # Existing reset includes and deletes only its own application keys.
 action('close').click();page.locator('#hm').click();page.once('dialog',lambda d:d.accept());page.get_by_role('button',name='記録をリセット',exact=True).click();check('全記録リセットで新キーも削除',ev('localStorage.getItem("mathI.quadratic.v1")') is None)
 check('ブラウザ未処理エラーなし',not errors)
 print(json.dumps({'checks':len(checks),'errors':errors},ensure_ascii=False));browser.close()
