"""Mac Chrome integration checks. Run local server in repo root, then:
PYTHONPATH=<playwright install> python3 sansu/tests/browser.test.py
No real user profile or records are used. SANSU_URL / SANSU_CHROME / SANSU_HEADED optional.
"""
import os,json,re,io,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
URL=os.environ.get('SANSU_URL','http://127.0.0.1:18765/sansu/')
CHROME=os.environ.get('SANSU_CHROME','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
checks=[];errors=[]
def check(name, condition=True):
 assert condition,name
 checks.append(name);print('PASS:',name,flush=True)
def ev(code):return page.evaluate(code)
def btn(text,root=None):return (root if root is not None else page).get_by_role('button',name=text,exact=True)
def dlg():return page.locator('#learningDialog')
def close():page.locator('.learning-head button').click()
def existing():return ev('Object.fromEntries(Object.entries(localStorage).filter(([k])=>k!=="sansu.learning"))')
def recent():return ev('LearningStore.snapshot().recent')
def fixture(kind='frac'):
 expr={'frac':"LearningMath.fraction({n1:1,d1:2,n2:1,d2:4,op:'add',format:'value'})",'signed':"LearningMath.signed({a:-3,d:5,sub:false})",'eq':"LearningMath.equation({a:3,b:4,x:5})"}[kind]
 k={'frac':'frac','signed':'calc','eq':'alg'}[kind];L=3 if kind=='frac' else 1
 ev(f'''()=>{{setMode('L');cur={json.dumps(k)};S[cur].L={L};REV=[{{...{expr},k:cur,L:{L}}}];RM=true;drawMods();next();loadLesson()}}''')
 return ev('JSON.parse(JSON.stringify(P))')
def support_answer():
 q=dlg().locator('.learning-question').inner_text();s=q.replace('−','-')
 if '分数で入力' in s or re.search(r'□/\d+',s):
  m=re.search(r'(\d+)/(\d+)\s*([+-])\s*(\d+)/(\d+)',s);a,b,op,c,d=m.groups();v=int(a)/int(b)+(1 if op=='+' else -1)*int(c)/int(d)
  if '□/' in s:v*=int(re.search(r'□/(\d+)',s)[1])
  return str(v)
 if 'x' in s or '× □' in s:
  m=re.search(r'(\d+)(?:x| × □)\s*([+-])\s*(\d+)\s*=\s*(-?\d+)',s);a,op,b,c=m.groups();return str((int(c)-(1 if op=='+' else -1)*int(b))/int(a))
 nums=re.findall(r'\(([+-]\d+)\)',s);assert len(nums)==2,q
 return str(int(nums[0])+(1 if ') + (' in s else -1)*int(nums[1]))
def answer_support(v):
 dlg().get_by_role('textbox',name='確認問題の答え',exact=True).fill(str(v));btn('答える',dlg()).click()
def ai_from(root):btn('この問題をAIに質問',root).click();return page.locator('#learningPrompt').input_value()
def question_snapshot():return ev('({q:P.q,input:$("in").value,done,HU,RM,rev:REV,LI,mode:MODE,cur,L:LPLevel,hint:$("hint").textContent,fb:$("fb").textContent,disabled:$("in").disabled})')
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=CHROME,headless=not bool(os.environ.get('SANSU_HEADED')))
 context=browser.new_context(viewport={'width':1280,'height':900},accept_downloads=True)
 page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.set_default_timeout(6000);page.goto(URL);page.wait_for_timeout(300);page.locator('#bnGet').click() if page.locator('#bnGet').is_visible() else None
 check('起動・稽古ホーム',page.locator('#kGo').is_visible() and not errors)
 original=fixture();page.locator('#in').fill('7/8');snap=question_snapshot();base=existing()
 text=ai_from(page.locator('#qcard'))
 check('未回答の質問文に現在の入力・問題だけを反映',original['q'] in text and '7/8' in text and '【アプリの答え】' not in text and original['e'] not in text)
 ev("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('denied'))}})")
 page.locator('#learningPrompt').fill(text+'\n編集しました');btn('質問文をコピー',dlg()).click()
 check('コピー拒否時は編集した文章を選択して残す','自動コピーできません' in dlg().inner_text() and page.locator('#learningPrompt').input_value().endswith('編集しました'))
 ev("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>{window.copied=t;return Promise.resolve()}}})")
 btn('質問文をコピー',dlg()).click();check('コピー成功を待って表示','コピーしました。' in dlg().inner_text() and ev('copied').endswith('編集しました'))
 page.keyboard.press('Escape');check('Escape・フォーカス復帰・元入力保持',not dlg().is_visible() and question_snapshot()==snap and ev('document.activeElement.textContent')=='この問題をAIに質問')
 # A correct independent confirmation leaves every legacy key unchanged.
 btn('ヒント',page.locator('#qcard')).click();base=existing();snap=question_snapshot();btn('解説を閉じて1問ためす',page.locator('#qcard')).click()
 check('同型別問題を解説なしで表示',dlg().locator('.learning-question').inner_text()!=original['q'] and '答え:' not in dlg().inner_text())
 text=ai_from(dlg().locator('.learning-body'));check('未回答の確認問題も正答・解説を漏らさない','【アプリの答え】' not in text and '【アプリのヒント・解説】' not in text)
 btn('支援に戻る',dlg()).click();answer_support(support_answer());check('初回・助けなし正解',recent()[-1]['outcome']=='independent_correct' and 'その場で自力で解けた' in dlg().inner_text())
 close();check('支援のみで既存記録・復習キュー・入力・授業状態が不変',existing()==base and question_snapshot()==snap)
 # Correct after wrong/hint/answer view and skip are distinguishable.
 for kind in ['retry','hint','solution','skip']:
  btn('解説を閉じて1問ためす',page.locator('#qcard')).click();ans=support_answer()
  if kind=='retry':answer_support('999');answer_support(ans)
  elif kind=='hint':btn('ヒント',dlg()).click();answer_support(ans)
  elif kind=='solution':btn('答え・解説を見る',dlg()).click();answer_support(ans)
  else:btn('今回は飛ばす',dlg()).click()
  r=recent()[-1]
  check('確認の結果を区別: '+kind,r['outcome']==('skipped' if kind=='skip' else 'assisted_correct') and (kind!='retry' or not r['firstTryCorrect']))
  close()
 # Full round-trip for all 3 families, with wrong probe and <=3 basics.
 for family in ['frac','signed','eq']:
  original=fixture(family);page.locator('#in').fill('17');snap=question_snapshot();base=existing()
  data=ev('({probes:LearningMath.probes(P),basics:LearningMath.basics(P)})')
  btn('どこで止まった？',page.locator('#qcard')).click();btn('計算',dlg()).click()
  for i,item in enumerate(data['probes']):
   if i==0:
    if item.get('choices'):btn(next(x for x in item['choices'] if x!=item['answer']),dlg()).click()
    else:answer_support(999)
   if item.get('choices'):btn(item['answer'],dlg()).click()
   else:answer_support(item['answer'])
   btn('次へ',dlg()).click()
  btn('ここだけ確かめる',dlg()).click()
  start=next(i for i,x in enumerate(data['basics']) if x['conceptId']==data['probes'][0]['conceptId'])
  for item in data['basics'][start:]:
   if item.get('choices'):btn(item['answer'],dlg()).click()
   else:answer_support(item['answer'])
   btn('次へ',dlg()).click()
  check(f'{family}: 短い確認→必要な基礎（最大3問）→復帰','基礎の確認を終えました' in dlg().inner_text());close()
  check(f'{family}: 元問題・提出前入力・復習位置・既存記録を保持',question_snapshot()==snap and existing()==base)
 # Submitted state, and no double count after returning.
 btn('わからない',page.locator('#qcard')).click();snap=question_snapshot();base=existing();btn('解説を閉じて1問ためす',page.locator('#qcard')).click();close();ev('check()')
 check('提出済みの状態復帰と二重加算の防止',question_snapshot()==snap and existing()==base)
 # Choice text (including the wrong answer) stays specific to each row.
 ev("setMode('C');checkStart()")
 q=ev('CS.list[CS.i].q[0]');wrong=ev('CS.ch.findIndex(c=>!c.ok)');chosen=ev(f'CS.ch[{wrong}].t');page.locator(f'.cc[data-j="{wrong}"]').click()
 text=ai_from(page.locator('#drill'));check('理解度: 選んだ誤答の本文を保持',q in text and chosen in text and '【アプリの答え】' not in text);close()
 while page.locator('#cDk').is_visible():
  page.locator('#cDk').click();page.locator('#cNx').click()
  if page.locator('#cAg').is_visible():break
 page.locator('.learning-results:visible > summary').click();card=page.locator('.learning-results:visible > details').first;card.locator('summary').click();text=ai_from(card)
 check('理解度結果: 各行の質問・選択本文・解説が一致',q in text and chosen in text and '【アプリの答え】' in text);close()
 # Timed drill has no support. Both correct and pass rows can be queried.
 ev("setMode('D');DCNT=2;drillStart()")
 check('時間計測中のドリルに支援ボタンなし',page.locator('#drill .learning-actions').count()==0 and not page.locator('#learningRecommendations').is_visible())
 dq=ev('DR.list[0].q');dv=str(ev('DR.list[0].a'));page.locator('#dIn').fill(dv);page.locator('#dAns').click();page.locator('#dPass').click()
 page.locator('.learning-results:visible > summary').click();cards=page.locator('.learning-results:visible > details');cards.nth(0).locator('summary').click();text=ai_from(cards.nth(0))
 check('ドリル結果: 正解の行にも質問機能',dq in text and dv in text);close();cards.nth(1).locator('summary').click();text=ai_from(cards.nth(1));check('ドリル結果: パスの区別','【私の回答】パス' in text);close()
 # Real keypad input in a keiko set, then end through the UI.
 ev("setMode('K');kStart({fix:'alg:1'})".replace("'alg:1'","skId('alg',1)"))
 check('稽古・えらんで練習のセット中に支援なし',page.locator('#keiko .learning-actions').count()==0)
 kq=ev('KS.cur.p.q');kv=str(ev('KS.cur.p.a'));page.keyboard.type(kv);page.wait_for_timeout(1100)
 page.locator('#kQuit').click();check('稽古の既存結果・ご褒美が起動',page.locator('#kAg').is_visible())
 page.locator('.learning-results:visible > summary').click();card=page.locator('.learning-results:visible > details').first;card.locator('summary').click();text=ai_from(card)
 check('稽古結果: 実際の問題・回答が一致',kq in text and kv in text);close()
 # Applied timing -> finish -> results; response stays on the correct problem.
 ev("setMode('A');ACNT=1;apStart()")
 aq=ev('AS.list[0].q');av=str(ev('AS.list[0].a'));check('応用の計測中に支援なし',page.locator('#drill .learning-actions').count()==0 and not page.locator('#learningRecommendations').is_visible())
 page.locator('#apIn').fill(av);page.locator('#apGo').click();text=ai_from(page.locator('#drill'))
 check('応用の解答直後: 問題・実入力が一致',aq in text and av in text);close();page.locator('#apNext').click()
 page.locator('.learning-results:visible > summary').click();card=page.locator('.learning-results:visible > details').first;card.locator('summary').click();text=ai_from(card);check('応用結果からも質問できる',aq in text and av in text);close()
 # Daily retained input and metadata in review.
 ev("setMode('D');drawDaily()")
 if page.locator('#dyIn').is_visible():
  page.locator('#dyIn').fill('321');text=ai_from(page.locator('#drill'));check('今日の一問: 未回答の入力・正答非公開','321' in text and '【アプリの答え】' not in text);close();page.locator('#dyDk').click()
  text=ai_from(page.locator('#drill'));check('今日の一問: 結果の入力を保持','321' in text and 'パス' in text);close()
 # Weak mode and shop continue to start.
 ev("setMode('W')");check('苦手克服が起動',page.locator('#drill').is_visible() and '苦手' in page.locator('#drill').inner_text())
 ev("setMode('K')");check('ご褒美ホームが起動',page.locator('#bnShopB').is_visible())
 # Recommendations priority, deduplication and due date.
 ev('LearningStore.reset()');fixture('frac');ev('LearningStore.record({p:P,k:cur,L:3},{kind:"confirm",outcome:"independent_correct",firstTryCorrect:true})')
 check('期日前の翌日確認は候補にしない',ev('LearningStore.candidates().length')==0)
 raw=ev('LearningStore.snapshot()');raw['templates']['frac.add.unlike']['reviewDue']='2000-01-01';ev('(v)=>localStorage.setItem("sansu.learning",JSON.stringify(v))') if False else None
 page.evaluate('(v)=>localStorage.setItem("sansu.learning",JSON.stringify(v))',raw);page.reload()
 check('翌日以降の確認に理由あり',ev('LearningStore.candidates()[0].priority')==2)
 for family in ['signed','eq']:fixture(family);ev('LearningStore.record({p:P,k:cur,L:LPLevel},{kind:"explanation",outcome:"needs_check"})')
 candidate=ev('LearningStore.candidates()');check('学習候補は最大3件・重複なし・理由つき',len(candidate)<=3 and len(set(x['id'] for x in candidate))==len(candidate) and all(x['reason'] for x in candidate))
 # Width390, focus trap, textarea edit and scrolling.
 page.set_viewport_size({'width':390,'height':844});fixture('eq');page.locator('#in').fill('42');btn('どこで止まった？',page.locator('#qcard')).click();btn('まだわからない',dlg()).click();ai_from(dlg().locator('.learning-body'))
 check('390px: 横はみ出しなし',ev('document.documentElement.scrollWidth<=390') and dlg().evaluate('(e)=>e.scrollWidth<=e.clientWidth'))
 page.keyboard.press('Shift+Tab');check('ダイアログ内にフォーカス保持',ev('!!document.activeElement.closest("dialog")'))
 out=Path(os.environ.get('SANSU_TEST_OUTPUT','/tmp/sansu-test-output'));out.mkdir(parents=True,exist_ok=True);page.screenshot(path=str(out/'mobile-ai.png'),full_page=True)
 page.keyboard.press('Escape');check('AIから支援へ戻る',dlg().is_visible() and '短いつまずき確認' in dlg().inner_text());page.keyboard.press('Escape');check('支援をEscapeで終了',not dlg().is_visible())
 # New / old export-import through the actual file controls; cancel is non-destructive.
 with page.expect_download() as download:page.locator('#exB').click()
 exported=json.loads(Path(download.value.path()).read_text());check('新バックアップに支援記録を同梱','sansu.learning' in exported['keys'])
 base=existing();support=ev('localStorage.getItem("sansu.learning")')
 def upload(data):page.locator('#imF').set_input_files({'name':'record.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
 upload(exported);page.locator('#imNo').click();check('読み込みキャンセルは記録不変',existing()==base and ev('localStorage.getItem("sansu.learning")')==support)
 upload(exported);page.locator('#imOk').click();page.wait_for_timeout(800);check('新バックアップの復元・再読み込み',ev('localStorage.getItem("sansu.learning")')==support)
 legacy=json.loads(json.dumps(exported));legacy['keys'].pop('sansu.learning');upload(legacy);page.locator('#imOk').click();page.wait_for_timeout(800)
 check('旧バックアップは支援キーなしでも起動',ev('LearningStore.candidates().length')==0 and page.locator('#kGo').is_visible())
 for bad in ['{bad','null',json.dumps({'schemaVersion':1,'templates':{'unknown':{'params':{}}},'recent':[None,{},'bad']})]:
  page.evaluate('(x)=>localStorage.setItem("sansu.learning",x)',bad);page.reload();check('破損・未知の支援記録でも起動',page.locator('#kGo').is_visible())
 fixture('frac');ev('LearningStore.record({p:P,k:cur,L:3},{kind:"explanation",outcome:"needs_check"})');page.locator('#rs').click();page.locator('#rs').click();check('リセットに支援履歴も含む',ev('localStorage.getItem("sansu.learning")') is None and not ev('LearningStore.snapshot().recent'))
 check('全操作でJavaScript実行エラーなし',not errors)
 (out/'browser-results.json').write_text(json.dumps({'checks':checks,'errors':errors,'browser':browser.version,'headless':not bool(os.environ.get('SANSU_HEADED'))},ensure_ascii=False,indent=2))
 print(f'PASS {len(checks)} / FAIL 0',flush=True);browser.close()
