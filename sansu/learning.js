// 支援は元画面のDOM・問題・入力・キューに触れず、1つのモーダル内で行う。
// 既存の recordAnswer / touchDay / ごほうび関数は呼ばない。
const LearningStore = (() => {
  const KEY='sansu.learning', blank=()=>({schemaVersion:1,templates:{},recent:[]});
  const date=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  function profileOK(id,v) {
    if(!LearningMath.registry[id]||!v||typeof v!=='object')return false;
    const nums=id.startsWith('frac.')?['n1','d1','n2','d2']:id.startsWith('signed.')?['a','d']:['a','b','x'];
    if(!nums.every(k=>Number.isInteger(v[k])&&Math.abs(v[k])<=100))return false;
    if(id.startsWith('frac.'))return v.d1>0&&v.d2>0&&v.d1!==v.d2&&v.n1>0&&v.n2>0&&v.op===(id==='frac.add.unlike'?'add':'subtract')&&['value','numerator'].includes(v.format);
    if(id.startsWith('signed.'))return v.a!==0&&v.d!==0&&typeof v.sub==='boolean'&&v.sub===(id==='signed.subtract');
    return v.a>0&&v.b!==0&&typeof v.box==='boolean';
  }
  function read() {
    const out=blank();
    try {
      const raw=JSON.parse(localStorage.getItem(KEY)||'null');
      if(!raw||raw.schemaVersion!==1)return out;
      for(const [id,t] of Object.entries(raw.templates||{})) {
        if(!t||!profileOK(id,t.params))continue;
        const p=LearningMath.registry[id].build(t.params),concepts=LearningMath.basics(p).map(b=>b.conceptId);
        out.templates[id]={params:p.learning.params,k:typeof t.k==='string'?t.k:LearningMath.registry[id].k,L:[1,2,3].includes(t.L)?t.L:LearningMath.registry[id].L,
          lastAt:typeof t.lastAt==='string'?t.lastAt:'',lastOutcome:typeof t.lastOutcome==='string'?t.lastOutcome:'',needsCheck:!!t.needsCheck,
          reviewDue:typeof t.reviewDue==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(t.reviewDue)?t.reviewDue:null,
          unresolved:concepts.filter(c=>Array.isArray(t.unresolved)&&t.unresolved.includes(c))};
      }
      out.recent=(Array.isArray(raw.recent)?raw.recent:[]).filter(e=>e&&LearningMath.registry[e.templateId]&&typeof e.at==='string').slice(-200).map(e=>({
        attemptId:String(e.attemptId||'').slice(0,100),templateId:e.templateId,kind:e.kind,outcome:e.outcome,firstTryCorrect:!!e.firstTryCorrect,hintUsed:!!e.hintUsed,solutionSeen:!!e.solutionSeen,
        selfReportedCause:e.selfReportedCause||null,checkedConceptId:e.checkedConceptId||null,at:e.at}));
    } catch(e) { /* 新キーが壊れても既存記録を読める */ }
    return out;
  }
  let data=read();
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){}};
  function record(ctx,fields) {
    const m=ctx.p.learning,id=m&&m.templateId;if(!m||!LearningMath.registry[id])return;
    const now=new Date().toISOString();
    const prev=data.templates[id]||{unresolved:[],needsCheck:true,reviewDue:null};
    const t=data.templates[id]={...prev,params:m.params,k:ctx.k,L:ctx.L,lastAt:now,lastOutcome:fields.outcome};
    if(fields.kind==='explanation'||fields.kind==='self_report'||fields.kind==='confirm')t.needsCheck=true;
    if(['probe','basic'].includes(fields.kind)&&fields.checkedConceptId) {
      if(fields.outcome==='incorrect')t.unresolved=[...new Set([...t.unresolved,fields.checkedConceptId])];
      if(fields.outcome==='independent_correct')t.unresolved=t.unresolved.filter(c=>c!==fields.checkedConceptId);
      t.needsCheck=true;
    }
    if(fields.kind==='confirm') {
      if(fields.outcome==='independent_correct'){t.needsCheck=t.unresolved.length>0;t.reviewDue=date(1)}
      else t.reviewDue=null;
    }
    data.recent.push({attemptId:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2),templateId:id,kind:fields.kind,outcome:fields.outcome,
      firstTryCorrect:false,hintUsed:false,solutionSeen:false,selfReportedCause:null,checkedConceptId:null,...fields,at:now});
    data.recent=data.recent.slice(-200);save();LearningUI.renderRecommendations();
  }
  function candidates() {
    return Object.entries(data.templates).map(([id,t])=> {
      if(t.unresolved.length) {
        const name=LearningMath.basics(LearningMath.registry[id].build(t.params)).find(b=>b.conceptId===t.unresolved[0])?.title||'基礎';
        return {id,t,priority:0,reason:'「'+name+'」の短い確認で止まったので、ここだけ確かめましょう。',basic:true};
      }
      if(t.needsCheck)return {id,t,priority:1,reason:'解説後の初回・助けなしの確認がまだです。同じ型を1問ためしましょう。'};
      if(t.reviewDue&&t.reviewDue<=date())return {id,t,priority:2,reason:'前にその場で解けた型です。翌日以降の確認として別の1問をためしましょう。'};
      return null;
    }).filter(Boolean).sort((a,b)=>a.priority-b.priority||b.t.lastAt.localeCompare(a.t.lastAt)).slice(0,3);
  }
  return {record,candidates,date,profileOK,read,reset(){data=blank();try{localStorage.removeItem(KEY)}catch(e){}LearningUI.renderRecommendations()},snapshot:()=>JSON.parse(JSON.stringify(data))};
})();

const LearningUI = (() => {
  let dialog,body,origin,session=null,aiBack=null;
  const drafts=new WeakMap();
  const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
  const button=(text,fn,cls='s')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
  const label=(text,control)=>{control.setAttribute('aria-label',text);const l=el('label');l.append(el('span',text),control);return l};
  const supported=c=>!!LearningMath.registry[c.p.learning?.templateId];
  const title=c=>c.label||((typeof MODS!=='undefined'?MODS.find(m=>m[0]===c.k)?.[1]:'')||'学習問題')+(c.L?' ・ Lv'+c.L:'');
  function ensure() {
    if(dialog)return;
    dialog=el('dialog',null,'learning-dialog');dialog.id='learningDialog';dialog.setAttribute('aria-labelledby','learningTitle');
    const head=el('div',null,'learning-head');const h=el('h2','学習の手助け');h.id='learningTitle';
    head.append(h,button('元の問題に戻る',()=>close()));body=el('div',null,'learning-body');dialog.append(head,body);document.body.append(dialog);
    dialog.addEventListener('cancel',e=>{e.preventDefault();if(aiBack)return backFromAI();close()});
    dialog.addEventListener('keydown',e=>e.stopPropagation());
  }
  function start(c) {ensure();if(dialog.open)close();origin=document.activeElement;session={ctx:c,attempt:null};dialog.showModal()}
  function page(name) {body.replaceChildren();document.getElementById('learningTitle').textContent=name;dialog.scrollTop=0}
  function focus() {body.querySelector('input,select,textarea,button')?.focus()}
  function logSkip() {const a=session?.attempt;if(a&&!a.recorded){a.recorded=true;LearningStore.record(session.ctx,{kind:a.kind,outcome:'skipped',hintUsed:a.hint,solutionSeen:a.solution,checkedConceptId:a.item?.conceptId||null})}}
  function close() {logSkip();aiBack=null;session=null;if(dialog?.open)dialog.close();if(origin?.isConnected)origin.focus();else document.querySelector('#learningRecommendations summary')?.focus()}
  function contextQuestion(c) {body.append(el('p',title(c),'meta'),el('p',c.p.q,'learning-question'))}
  function observe(c) {if(supported(c))LearningStore.record(c,{kind:'explanation',outcome:'needs_check',hintUsed:!!c.hints?.length,solutionSeen:!!c.revealed})}
  function mount(target,get,options={}) {
    const root=typeof target==='string'?document.getElementById(target):target;if(!root)return;
    root.querySelector(':scope > .learning-actions')?.remove();
    const c=get(),row=el('div',null,'learning-actions');
    row.append(button('この問題をAIに質問',()=>ai(get())));
    if(supported(c)) {
      if(c.revealed||c.hints?.length)row.append(button('解説を閉じて1問ためす',()=>confirm(get())));
      row.append(button('どこで止まった？',()=>diagnose(get())));
    } else row.append(button('元の解説・授業を確かめる',()=>overview(get())));
    root.append(row);if(options.observe)observe(c);
  }
  function rows(target,contexts) {
    const root=typeof target==='string'?document.getElementById(target):target;
    const details=el('details',null,'learning-results');details.append(el('summary','各問題を確認・AIに質問'));
    contexts.forEach(c=>{const card=el('details',null,'wk');card.append(el('summary',c.p.q+' ／ あなたの回答: '+answer(c)));
      card.append(el('p','答え: '+(c.p.s??c.p.a)),el('p',c.p.e||'','learning-text'));
      details.append(card);mount(card,()=>c);let noted=false;card.addEventListener('toggle',()=>{if(card.open&&!noted){noted=true;observe(c)}})});root.append(details);
  }
  function answer(c) {return c.status==='passed'?('パス'+(c.answer?'（入力: '+c.answer+'）':'')):c.status==='unanswered'?(String(c.answer||'').trim()||'未回答'):(String(c.answer||'').trim()||'未回答')}
  function overview(c) {
    start(c);page('この問題を確かめる');contextQuestion(c);
    if(c.revealed)body.append(el('p','答え: '+(c.p.s??c.p.a)),el('p',c.p.e||'','learning-text'));
    else body.append(el('p','まだ答えは表示していません。元の画面のヒント・解説を使えます。'));
    body.append(el('p','この型の個別の基礎教材は準備中です。元の画面の解説・ミニ授業も利用できます。'),button('この問題をAIに質問',()=>ai(c)),button('元の解説・授業に戻る',close));focus();
  }
  function prompt(c,question,quote,tried) {
    const hints=(c.hints||[]).filter(Boolean).join('\n');
    return '算数・数学の学び直しをしています。\n【単元・レベル】'+title(c)+'\n【問題】'+c.p.q+'\n【私の回答】'+answer(c)+
      (c.revealed?'\n【アプリの答え】'+(c.p.s??c.p.a):'')+
      (hints||c.revealed?'\n【アプリのヒント・解説】'+[hints,c.revealed?c.p.e:''].filter(Boolean).join('\n'):'')+
      '\n【質問したい箇所】'+question+(quote?'\n'+quote:'')+(tried?'\n【試したこと】'+tried:'')+
      '\n\n選んだ箇所から、やさしい言葉で一段階ずつ説明してください。\nまだ解答を見ていない場合は、最初は答えを出さず小さなヒントをください。\n私の途中式がない場合、間違えた原因を断定せず確認してください。';
  }
  function backFromAI() {
    if(!aiBack)return close();const b=aiBack;aiBack=null;body.replaceChildren(...b.nodes);document.getElementById('learningTitle').textContent=b.title;b.focus?.focus();
  }
  function ai(c) {
    ensure();
    if(dialog.open) {if(aiBack)return;aiBack={nodes:[...body.childNodes],title:document.getElementById('learningTitle').textContent,focus:document.activeElement}}
    else start(c);
    page('AIへの質問文');contextQuestion(c);
    const options=['問題文の意味がわからない','最初に何をすればいいかわからない','この途中式がわからない','自分の答えが違う理由を知りたい','別の説明・図で教えてほしい','自由入力'];
    let draft=drafts.get(c.p);
    if(!draft||(!c.revealed&&draft.revealed))draft={};
    draft.revealed=!!c.revealed;drafts.set(c.p,draft);
    const fingerprint=JSON.stringify([c.answer,c.status,c.revealed,c.hints]);
    const select=el('select');options.forEach(t=>select.append(el('option',t)));select.value=draft.question||options[0];body.append(label('質問したいこと',select));
    const quote=el('textarea');quote.rows=3;quote.value=draft.quote||'';quote.placeholder='表示済みの説明を引用・編集できます';
    const steps=c.revealed?c.p.learning?.steps:null;
    if(steps?.length) {
      const lines=el('select'),none=el('option','質問したい解説行を選ぶ（任意）');none.value='';lines.append(none);
      steps.forEach(s=>{const o=el('option',s.text);o.value=s.id;lines.append(o)});
      lines.value=draft.lineId||'';lines.onchange=()=>{draft.lineId=lines.value;quote.value=steps.find(s=>s.id===lines.value)?.text||'';update()};body.append(label('解説の行',lines));
    }
    body.append(label('質問箇所・引用（自由に編集）',quote));
    const tried=el('textarea');tried.rows=2;tried.value=draft.tried||'';body.append(label('試したこと（任意）',tried));
    const text=el('textarea');text.rows=13;text.id='learningPrompt';body.append(label('コピーする文章（編集できます）',text));
    const msg=el('p','内容を確認してコピーし、使いたいAIへ自分で貼り付けてください。','knote');msg.setAttribute('role','status');
    function update(){draft.question=select.value;draft.quote=quote.value;draft.tried=tried.value;draft.customText=null;draft.fingerprint=fingerprint;text.value=prompt(c,select.value,quote.value,tried.value)}
    const custom=draft.fingerprint===fingerprint?draft.customText:null;
    select.onchange=quote.oninput=tried.oninput=update;update();if(custom!=null){text.value=custom;draft.customText=custom}
    text.oninput=()=>{draft.customText=text.value;draft.fingerprint=fingerprint};
    const copy=button('質問文をコピー',async()=> {
      try {if(!navigator.clipboard?.writeText)throw Error('unavailable');await navigator.clipboard.writeText(text.value);msg.textContent='コピーしました。'}
      catch(e){msg.textContent='自動コピーできませんでした。下の文章を選択して手動でコピーしてください。';text.focus();text.select()}
    },'p');
    body.append(copy,button('文章をすべて選択',()=>{text.focus();text.select()}),msg,button(aiBack?'支援に戻る':'元の問題に戻る',backFromAI));focus();
  }
  function confirm(c) {
    if(!dialog?.open)start(c);else {logSkip();session.ctx=c}
    const p=LearningMath.variant(c.p);
    if(!p){page('確認問題');body.append(el('p','別の数値の同型問題を作れませんでした。元の問題に戻れます。'));return}
    const a={kind:'confirm',p,tries:0,hint:false,solution:false,recorded:false,done:false,input:''};session.attempt=a;
    drawAttempt(a);
  }
  function attemptContext(a) {return {p:a.p||{q:a.item.q,a:a.item.answer,e:a.item.solution,h:a.item.explain},k:session.ctx.k,L:session.ctx.L,label:a.item?a.item.title:title(session.ctx),answer:a.input,status:a.input?'answered':'unanswered',revealed:a.solution||a.done,hints:a.hint||a.kind==='basic'?[a.p?.h||a.item.explain]:[]}}
  function drawAttempt(a) {
    page(a.kind==='confirm'?'解説を閉じて1問ためす':a.kind==='probe'?'短いつまずき確認':'ここだけ確かめる');
    body.append(el('p',a.kind==='confirm'?'同じ型・別の数値の問題です。まず助けを使わずに考えてみましょう。':'確認 '+(a.index+1)+' / '+a.items.length,'knote'));
    if(a.kind==='basic')body.append(el('h3',a.item.title),el('p',a.item.explain));
    body.append(el('p',a.p?.q||a.item.q,'learning-question'));
    const input=el('input');input.type='text';input.autocomplete='off';input.value=a.input;input.setAttribute('aria-label','確認問題の答え');input.placeholder='答え（分数は 3/4）';
    const controls=el('div',null,'learning-actions');
    const feedback=el('p','','learning-text');feedback.setAttribute('role','status');
    function submit(v) {
      if(a.done)return;a.input=v??input.value;if(!String(a.input).trim())return;
      const expected=a.p?.a??a.item.answer;
      if(typeof expected==='number'&&!Number.isFinite(LearningMath.value(a.input))){feedback.textContent='数字で入力してください（分数は 3/4）。';return}
      a.tries++;const ok=LearningMath.correct(a.input,expected),independent=ok&&a.tries===1&&!a.hint&&!a.solution;
      LearningStore.record(session.ctx,{kind:a.kind,outcome:ok?(independent?'independent_correct':'assisted_correct'):'incorrect',firstTryCorrect:ok&&a.tries===1,hintUsed:a.hint,solutionSeen:a.solution,checkedConceptId:a.item?.conceptId||null});a.recorded=true;
      if(!ok){a.failed=true;a.solution=true;feedback.textContent='まだ合っていません。解説を見て、もう一度ためせます。\n答え: '+(a.p?.s??a.p?.a??a.item.answer)+'\n'+(a.p?.e||a.item.solution);return}
      a.done=true;feedback.textContent=(a.kind==='confirm'?(independent?'その場で自力で解けた（初回・助けなし）。長期の定着は後日の確認で確かめましょう。':'助け・再回答を使って解けた。初回自力の成功とは分けて記録しました。'):'この確認は通りました。')+'\n'+(a.p?.e||a.item.solution);complete();
    }
    if(a.item?.choices) {a.item.choices.forEach(t=>controls.append(button(t,()=>submit(t))))}
    else {controls.append(input,button('答える',()=>submit(),'p'));input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit()}};input.oninput=()=>a.input=input.value}
    const hint=button('ヒント',()=>{a.hint=true;feedback.textContent=a.p?.h||a.item.explain});
    const solution=button('答え・解説を見る',()=>{a.solution=true;feedback.textContent='答え: '+(a.p?.s??a.p?.a??a.item.answer)+'\n'+(a.p?.e||a.item.solution)});
    controls.append(hint,solution);body.append(controls,feedback);
    const nav=el('div',null,'learning-actions');body.append(nav);
    function advance() {
      if(a.kind==='confirm')return;
      if(a.failed)session.failedConcepts.push(a.item.conceptId);
      if(a.index+1<a.items.length)beginItems(a.kind,a.items,a.index+1);
      else if(a.kind==='probe')diagnosticEnd();else basicEnd();
    }
    function complete() {
      controls.querySelectorAll('input,button').forEach(b=>b.disabled=true);
      if(a.kind!=='confirm')nav.prepend(button('次へ',advance,'p'));
    }
    nav.append(button('今回は飛ばす',()=>{logSkip();if(a.kind==='confirm'){a.done=true;page('確認は保留しました');body.append(el('p','必要なときにまた確かめられます。'),button('元の問題に戻る',close),button('今日は終える',close))}else {a.failed=true;advance()}}));
    if(a.kind==='confirm')nav.append(button('どこで止まった？',()=>{a.hint=true;logSkip();session.confirmAttempt=a;diagnose(session.ctx,true)}));
    nav.append(button('この問題をAIに質問',()=>ai(attemptContext(a))),button('元の問題に戻る',close),button('今日は終える',close));
    if(a.solution&&!a.done)feedback.textContent='答え: '+(a.p?.s??a.p?.a??a.item.answer)+'\n'+(a.p?.e||a.item.solution);
    else if(a.hint&&!a.done)feedback.textContent=a.p?.h||a.item.explain;
    if(a.done){feedback.textContent='この確認は回答済みです。\n'+(a.p?.e||a.item.solution);complete()}focus();
  }
  function diagnose(c,inside=false) {
    if(!inside)start(c);page('どこで止まった？');contextQuestion(c);
    body.append(el('p','自分で選んだつまずきと、短い確認の結果を分けて記録します。'));
    ['問題文','式の立て方','計算','途中式の理由','まだわからない'].forEach(cause=>body.append(button(cause,()=>{
      LearningStore.record(c,{kind:'self_report',outcome:'self_reported',selfReportedCause:cause});
      session.failedConcepts=[];beginItems('probe',LearningMath.probes(c.p),0);
    })));
    focus();
  }
  function beginItems(kind,items,index) {
    const a={kind,items,index,item:items[index],tries:0,hint:false,solution:false,recorded:false,done:false,input:''};session.attempt=a;drawAttempt(a);
  }
  function diagnosticEnd() {
    session.attempt=null;page('確認したこと');
    const failed=session.failedConcepts;
    body.append(el('p',failed.length?'未確認・誤答の基礎をここだけ確かめよう。今回の確認だけで、つまずきの原因は断定しません。':'今回の短い確認は通りました。元の解説やAI相談で、その先の疑問を確かめられます。'));
    if(failed.length)body.append(button('ここだけ確かめる',()=>startBasics(session.ctx,failed[0]),'p'));
    body.append(button('この問題をAIに質問',()=>ai(session.ctx)),button('元の問題に戻る',close));
    if(session.confirmAttempt)body.append(button('確認問題に戻る',()=>{session.attempt=session.confirmAttempt;drawAttempt(session.attempt)}));focus();
  }
  function startBasics(c,concept) {
    if(!dialog?.open)start(c);
    const all=LearningMath.basics(c.p),i=Math.max(0,all.findIndex(b=>b.conceptId===concept));
    session.failedConcepts=[];beginItems('basic',all.slice(i,i+3),0);
  }
  function basicEnd() {
    session.attempt=null;page('基礎の確認を終えました');
    body.append(el('p',session.failedConcepts.length?'解けていない項目は次の学習候補に残しました。元の問題と入力はそのままです。':'ここまで確認できました。元の問題に戻って、続きを考えてみましょう。'));
    body.append(button('元の問題に戻る',close,'p'),button('この問題をAIに質問',()=>ai(session.ctx)));
    if(session.confirmAttempt)body.append(button('確認問題に戻る',()=>{session.attempt=session.confirmAttempt;drawAttempt(session.attempt)}));focus();
  }
  function renderRecommendations() {
    const root=document.getElementById('learningRecommendations');if(!root)return;root.replaceChildren();
    root.append(el('summary','次に確かめること'));
    const candidates=LearningStore.candidates();
    if(!candidates.length)root.append(el('p','確認が必要になった型を、ここから選べます。','knote'));
    candidates.forEach(x=> {
      const p=LearningMath.registry[x.id].build(x.t.params),c={p,k:x.t.k,L:x.t.L,answer:'',status:'unanswered',revealed:false,hints:[]};
      const card=el('div',null,'wk');card.append(el('b',LearningMath.registry[x.id].name),el('span',x.reason),button(x.basic?'ここだけ確かめる':'別の1問をためす',()=>x.basic?startBasics(c,x.t.unresolved[0]):confirm(c)));
      root.append(card);
    });
  }
  return {mount,rows,observe,ai,confirm,diagnose,prompt,close,renderRecommendations,init:renderRecommendations};
})();
