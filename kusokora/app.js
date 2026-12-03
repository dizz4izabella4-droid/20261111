'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('composition'), ctx = canvas.getContext('2d');
  const stage = $('stage'), wrap = $('canvas-wrap');
  const mask = document.createElement('canvas'), maskCtx = mask.getContext('2d');
  const topSurface = document.createElement('canvas'), topCtx = topSurface.getContext('2d');
  const MAX_SIZE = 2048, MAX_HISTORY = 35;
  let top = null, bottom = null, strokes = [], selected = 'top', mode = 'move';
  let board = { w: 1000, h: 1000 }, view = { zoom: 1, x: 0, y: 0 };
  let undo = [], redo = [], activeStroke = null, actionBefore = null, gesture = null;
  let maskDirty = true, surfaceDirty = true, scheduled = false, preview = false, busy = false;
  let sliderBefore = null, revision = 0, savedRevision = 0, persistQueue = Promise.resolve();
  let toastTimer, dbPromise, dbAvailable = true, booting = true;
  let heicDecoderPromise;
  const pointers = new Map();
  const layer = () => selected === 'top' ? top : bottom;
  const cloneTransform = l => l && ({ x:l.x, y:l.y, scale:l.scale, rotation:l.rotation, brightness:l.brightness, contrast:l.contrast, blur:l.blur });
  const snapshot = () => ({ top:cloneTransform(top), bottom:cloneTransform(bottom), strokes:strokes.slice() });
  const sameState = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  function remember(before) {
    if (!before || sameState(before,snapshot())) return;
    undo.push(before); if (undo.length > MAX_HISTORY) undo.shift(); redo = []; updateHistory();
    changed();
  }
  function applySnapshot(s) {
    if (top && s.top) Object.assign(top,s.top);
    if (bottom && s.bottom) Object.assign(bottom,s.bottom);
    strokes = s.strokes.slice(); maskDirty = surfaceDirty = true;
    syncControls(); drawSoon(); changed();
  }
  function updateHistory() { $('undo').disabled = !undo.length; $('redo').disabled = !redo.length; }
  function clearHistory() { undo = []; redo = []; updateHistory(); }
  function undoAction() { finishAction(); if (!undo.length) return; redo.push(snapshot()); applySnapshot(undo.pop()); updateHistory(); }
  function redoAction() { finishAction(); if (!redo.length) return; undo.push(snapshot()); applySnapshot(redo.pop()); updateHistory(); }
  function notify(message) { $('toast').textContent=message; $('toast').hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('toast').hidden=true,4200); }
  function status(text,ok=false) { $('save-status').textContent=text; $('save-status').classList.toggle('saved',ok); }
  function getDb() {
    if (!dbPromise) dbPromise = new Promise((resolve,reject)=>{
      const req=indexedDB.open('kusokora.template.v1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('template');
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
      req.onblocked=()=>reject(new Error('保存領域を開けませんでした'));
    });
    return dbPromise;
  }
  async function dbOp(kind,value) {
    const db=await getDb();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('template',kind==='read'?'readonly':'readwrite');
      const store=tx.objectStore('template'); let result;
      const req=kind==='read'?store.get('current'):kind==='delete'?store.delete('current'):store.put(value,'current');
      req.onsuccess=()=>{result=req.result;}; tx.oncomplete=()=>resolve(result);
      tx.onerror=()=>reject(tx.error); tx.onabort=()=>reject(tx.error||new Error('保存できませんでした'));
    });
  }
  function changed() {
    revision++;
    if (!top) return;
    status('くり抜きを保存中…');
    const rev=revision;
    // Queue complete records so an older asynchronous write can never overwrite a newer one.
    const record={version:1,blob:top.blob,name:top.name,transform:cloneTransform(top),strokes:structuredClone(strokes),updatedAt:Date.now()};
    persistQueue=persistQueue.catch(()=>{}).then(()=>dbOp('write',record)).then(()=>{
      savedRevision=Math.max(savedRevision,rev); dbAvailable=true;
      if (rev===revision) status('くり抜き保存済み',true);
    }).catch(()=>{
      dbAvailable=false; status('保存できませんでした');
      notify('端末への自動保存に失敗しました。空き容量やブラウザの保存設定をご確認ください。');
    });
  }
  const toBlob = c => new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('画像の処理に失敗しました')),'image/png'));
  async function decode(blob) {
    const url=URL.createObjectURL(blob);
    try { const img=new Image(); img.src=url; await img.decode(); return img; }
    finally { URL.revokeObjectURL(url); }
  }
  async function isHeic(file) {
    if (/^image\/(heic|heif)(-sequence)?$/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) return true;
    const header=new TextDecoder().decode(await file.slice(4,12).arrayBuffer());
    return /^ftyp(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(header);
  }
  function loadHeicDecoder() {
    if (!heicDecoderPromise) {
      heicDecoderPromise=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/iife/heic-to.js';
        script.integrity='sha384-f0j56i/85T2+bZ9Y5sSaw7lvxHImEr3LuncAm2tNkfvJdhfcNBPj7ES//QWvXCYC';
        script.crossOrigin='anonymous';
        const failed=()=>{
          script.remove();
          reject(new Error('HEIC変換機能を読み込めませんでした。通信状況を確認して、もう一度お試しください。'));
        };
        script.onload=()=>typeof window.HeicTo==='function'?resolve(window.HeicTo):failed();
        script.onerror=failed;
        document.head.append(script);
      }).catch(error=>{
        heicDecoderPromise=undefined;
        throw error;
      });
    }
    return heicDecoderPromise;
  }
  async function decodeUpload(file) {
    try { return await decode(file); }
    catch {
      if (!await isHeic(file)) throw new Error('写真を読み込めませんでした。別の画像でお試しください。');
    }
    notify('HEIC・HEIFの写真を読み込み中…');
    const heicTo=await loadHeicDecoder();
    try { return await heicTo({blob:file,type:'bitmap'}); }
    catch { throw new Error('このHEIC・HEIFの写真を読み込めませんでした。別の画像でお試しください。'); }
  }
  async function prepare(file) {
    const image=await decodeUpload(file);
    const width=image.naturalWidth??image.width, height=image.naturalHeight??image.height;
    const ratio=Math.min(1,MAX_SIZE/Math.max(width,height));
    const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(width*ratio)); c.height=Math.max(1,Math.round(height*ratio));
    try { c.getContext('2d').drawImage(image,0,0,c.width,c.height); }
    finally { image.close?.(); }
    const blob=await toBlob(c);
    return {image:c,blob,name:file.name||'写真',x:0,y:0,scale:1,rotation:0,brightness:100,contrast:100,blur:0};
  }
  const baseScale = l => l ? Math.min(board.w/l.image.width,board.h/l.image.height) : 1;
  function centerLayer(l) { if (!l) return; l.x=board.w/2; l.y=board.h/2; l.scale=baseScale(l); l.rotation=0; }
  async function confirmAction(title,text) {
    $('confirm-title').textContent=title; $('confirm-text').textContent=text;
    const d=$('confirm-dialog'); d.returnValue='cancel'; d.showModal();
    return new Promise(resolve=>d.addEventListener('close',()=>resolve(d.returnValue==='confirm'),{once:true}));
  }
  async function loadFile(file,which) {
    if (!file || busy || booting) return;
    finishAction(); busy=true;
    try {
      const image=await prepare(file);
      if (which==='top' && top && !await confirmAction('上の写真を差し替えますか？','今のくり抜きは、新しい写真に置き換わります。')) return;
      if (which==='top') {
        top=image; board={w:top.image.width,h:top.image.height}; strokes=[]; centerLayer(top); centerLayer(bottom); maskDirty=surfaceDirty=true;
      } else { bottom=image; if (!top) board={w:bottom.image.width,h:bottom.image.height}; centerLayer(bottom); }
      selected=which; mode=which==='bottom'?'move':'erase'; view={zoom:1,x:0,y:0};
      clearHistory(); syncUI(); drawSoon(); changed();
      notify(which==='top'?'「消す」でなぞると、下の写真が見えます。':'下の写真をドラッグして、穴に顔を合わせよう。');
    } catch(e) { notify(e.message || '写真を読み込めませんでした。別の画像でお試しください。'); }
    finally { busy=false; }
  }
  function stamp(stroke,x,y) {
    const r=stroke.size/2, soft=stroke.softness/100;
    maskCtx.save(); maskCtx.globalCompositeOperation=stroke.tool==='erase'?'destination-out':'source-over';
    if (soft>0) { const g=maskCtx.createRadialGradient(x,y,r*(1-soft),x,y,r); g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(1,'rgba(255,255,255,0)');maskCtx.fillStyle=g; }
    else maskCtx.fillStyle='#fff';
    maskCtx.beginPath(); maskCtx.arc(x,y,r,0,Math.PI*2); maskCtx.fill(); maskCtx.restore();
  }
  function segment(stroke,a,b) {
    const distance=Math.hypot(b.x-a.x,b.y-a.y), steps=Math.max(1,Math.ceil(distance/Math.max(1,stroke.size*.12)));
    for(let i=1;i<=steps;i++) stamp(stroke,a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps);
  }
  function rebuildMask() {
    if (!top) return;
    mask.width=top.image.width; mask.height=top.image.height;
    maskCtx.fillStyle='#fff'; maskCtx.fillRect(0,0,mask.width,mask.height);
    for(const stroke of strokes) { if(!stroke.points.length) continue; stamp(stroke,stroke.points[0].x,stroke.points[0].y); for(let i=1;i<stroke.points.length;i++) segment(stroke,stroke.points[i-1],stroke.points[i]); }
    maskDirty=false; surfaceDirty=true;
  }
  function filter(l) { return `brightness(${l.brightness}%) contrast(${l.contrast}%) blur(${l.blur}px)`; }
  function renderLayer(l,image,filtered=true) {
    ctx.save(); ctx.translate(l.x,l.y);ctx.rotate(l.rotation*Math.PI/180);ctx.scale(l.scale,l.scale);
    ctx.filter=filtered?filter(l):'none';ctx.drawImage(image,-image.width/2,-image.height/2);ctx.restore();
  }
  function draw() {
    scheduled=false;
    if(canvas.width!==board.w||canvas.height!==board.h) {canvas.width=board.w;canvas.height=board.h;}
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(bottom) renderLayer(bottom,bottom.image);
    if(top) {
      if(maskDirty) rebuildMask();
      if(surfaceDirty) {
        topSurface.width=top.image.width; topSurface.height=top.image.height;
        topCtx.filter=filter(top);topCtx.drawImage(top.image,0,0);topCtx.filter='none';
        topCtx.globalCompositeOperation='destination-in';topCtx.drawImage(mask,0,0);topCtx.globalCompositeOperation='source-over';
        surfaceDirty=false;
      }
      renderLayer(top,topSurface,false);
    }
    layoutCanvas();
  }
  function drawSoon() { if(!scheduled) {scheduled=true;requestAnimationFrame(draw);} }
  function layoutCanvas() {
    const pad=preview?0:44;
    const fit=Math.min(Math.max(1,stage.clientWidth-pad)/board.w,Math.max(1,stage.clientHeight-pad)/board.h);
    wrap.style.width=`${board.w*fit}px`;wrap.style.height=`${board.h*fit}px`;
    wrap.style.transform=preview?'none':`translate(${view.x}px,${view.y}px) scale(${view.zoom})`;
    $('view-zoom').value=Math.round(view.zoom*100); $('zoom-output').textContent=`${Math.round(view.zoom*100)}%`;
  }
  function syncControls() {
    const l=layer();
    for(const name of ['scale','rotation','brightness','contrast','blur']) {
      const val=l?(name==='scale'?l.scale/baseScale(l)*100:l[name]):(name==='scale'||name==='brightness'||name==='contrast'?100:0);
      $(name).value=val; $(name).disabled=!l;
      $(name+'-output').textContent=`${name==='blur'?Number(val).toFixed(1).replace('.0',''):Math.round(val)}${name==='rotation'?'°':name==='blur'?' px':'%'}`;
    }
    $('retouch-target').textContent=`${selected==='top'?'上':'下'}の写真に適用`;
    $('center-image').disabled=!l;
    document.querySelectorAll('[data-nudge]').forEach(b=>b.disabled=!l);
  }
  function syncUI() {
    $('canvas-wrap').hidden=!(top||bottom); $('empty-state').hidden=!!(top||bottom);
    $('missing-bottom').hidden=!top||!!bottom; $('stage-tag').hidden=!(top||bottom);
    $('clear-button').disabled=!top; $('preview-button').disabled=!(top||bottom);
    for(const which of ['top','bottom']) {
      const l=which==='top'?top:bottom;
      $(which+'-card').classList.toggle('selected',selected===which);$('select-'+which).setAttribute('aria-pressed',selected===which);
      $(which+'-name').textContent=l?l.name:which==='top'?'穴をあける写真':'穴から見せる顔など';
      $('upload-'+which).innerHTML=(l?'写真を差し替える':'写真を選ぶ')+' <span aria-hidden="true">＋</span>';
      const thumb=$(which+'-thumb');
      if(l) { thumb.style.backgroundImage=`url("${l.image.toDataURL('image/jpeg',.35)}")`;thumb.textContent=''; }
      else {thumb.style.backgroundImage='none';thumb.textContent='▧';}
    }
    const moving=mode==='move';
    document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-pressed',b.dataset.mode===mode);if(b.dataset.mode!=='move') b.disabled=!top;});
    $('move-settings').hidden=!moving; $('brush-settings').hidden=moving;
    $('settings-title').textContent=moving?'位置を合わせる':mode==='erase'?'いらない部分を消す':'消した部分を戻す';
    $('settings-description').textContent=moving?'写真をドラッグして移動できます。':'上の写真をなぞって編集できます。';
    $('tool-symbol').textContent=moving?'✥':mode==='erase'?'◩':'◧';
    $('stage-tag').textContent=`${selected==='top'?'上':'下'}の写真 · ${moving?'位置調整':mode==='erase'?'消す':'戻す'}`;
    $('hint').textContent=!top&&!bottom?'まずは、穴をあけたい写真を選ぼう。':moving?'ドラッグで写真を移動。2本指で写真を拡大・縮小。':'なぞって編集。2本指で表示を拡大・移動。';
    canvas.style.cursor=moving?'grab':'crosshair';
    $('brush-cursor').hidden=true; syncControls();
  }
  function setMode(next) { finishAction(); mode=next; if(mode!=='move') selected='top';syncUI(); }
  function boardPoint(e) { const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*board.w,y:(e.clientY-r.top)/r.height*board.h}; }
  function imagePoint(e) {
    const p=boardPoint(e),dx=p.x-top.x,dy=p.y-top.y,a=-top.rotation*Math.PI/180;
    return{x:(dx*Math.cos(a)-dy*Math.sin(a))/top.scale+top.image.width/2,y:(dx*Math.sin(a)+dy*Math.cos(a))/top.scale+top.image.height/2};
  }
  function updateCursor(e) {
    const cursor=$('brush-cursor');
    if(preview||mode==='move'||!top||e.pointerType==='touch') {cursor.hidden=true;return;}
    const r=canvas.getBoundingClientRect(), size=Number($('brush-size').value)*top.scale*r.width/board.w;
    cursor.hidden=false;cursor.style.left=e.clientX+'px';cursor.style.top=e.clientY+'px';cursor.style.width=size+'px';cursor.style.height=size+'px';
  }
  function pair() { const p=[...pointers.values()];return{distance:Math.max(1,Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y)),x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2}; }
  function startGesture() {
    if(activeStroke) {strokes.pop();activeStroke=null;maskDirty=surfaceDirty=true;drawSoon();}
    const p=pair();gesture={...p,view:{...view},layer:cloneTransform(layer()),before:actionBefore||snapshot()};
  }
  function finishAction() {
    if(actionBefore) remember(actionBefore);
    activeStroke=null;actionBefore=null;gesture=null;pointers.clear();canvas.style.cursor=mode==='move'?'grab':'crosshair';
  }
  stage.addEventListener('pointerdown',e=>{
    if(preview){document.body.classList.toggle('clean');return;}
    if(e.target.closest('button') || !top&&!bottom || busy || booting || (e.pointerType==='mouse'&&e.button!==0)) return;
    stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2) {startGesture();return;}
    if(pointers.size>2) return;
    actionBefore=snapshot();
    if(mode==='move') {const l=layer();if(!l)return;gesture={single:true,start:boardPoint(e),x:l.x,y:l.y};canvas.style.cursor='grabbing';}
    else if(top) {
      if(maskDirty) rebuildMask();
      activeStroke={tool:mode,size:Number($('brush-size').value),softness:Number($('softness').value),points:[imagePoint(e)]};
      strokes.push(activeStroke);stamp(activeStroke,activeStroke.points[0].x,activeStroke.points[0].y);surfaceDirty=true;drawSoon();
    }
  });
  stage.addEventListener('pointermove',e=>{
    updateCursor(e);if(!pointers.has(e.pointerId)||preview)return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size>=2&&gesture&&!gesture.single) {
      const p=pair(),ratio=p.distance/gesture.distance;
      if(mode==='move'&&layer()&&gesture.layer) {
        const l=layer(),rect=canvas.getBoundingClientRect(),factor=board.w/rect.width;
        l.scale=Math.max(baseScale(l)*.05,Math.min(baseScale(l)*5,gesture.layer.scale*ratio));
        // Keep the same image point under the two-finger midpoint while scaling.
        const pivot=boardPoint({clientX:gesture.x,clientY:gesture.y}),actual=l.scale/gesture.layer.scale;
        l.x=pivot.x+(gesture.layer.x-pivot.x)*actual+(p.x-gesture.x)*factor;
        l.y=pivot.y+(gesture.layer.y-pivot.y)*actual+(p.y-gesture.y)*factor;syncControls();
      } else {
        view.zoom=Math.max(1,Math.min(4,gesture.view.zoom*ratio));
        const rect=stage.getBoundingClientRect(),ox=gesture.x-rect.left-rect.width/2,oy=gesture.y-rect.top-rect.height/2,r=view.zoom/gesture.view.zoom;
        view.x=ox+(gesture.view.x-ox)*r+p.x-gesture.x;view.y=oy+(gesture.view.y-oy)*r+p.y-gesture.y;
      }
      drawSoon();return;
    }
    if(gesture?.single&&mode==='move'&&layer()) {const p=boardPoint(e);layer().x=gesture.x+p.x-gesture.start.x;layer().y=gesture.y+p.y-gesture.start.y;drawSoon();}
    else if(activeStroke) {
      const events=e.getCoalescedEvents?.()||[e];
      for(const sample of events.length?events:[e]) {const p=imagePoint(sample),prev=activeStroke.points.at(-1);segment(activeStroke,prev,p);activeStroke.points.push(p);}
      surfaceDirty=true;drawSoon();
    }
  });
  function pointerEnd(e) {
    if(!pointers.has(e.pointerId))return;
    // End the whole gesture after either finger lifts, preventing an accidental brush stroke.
    if(pointers.size>=2) {if(gesture?.before) actionBefore=gesture.before;finishAction();return;}
    finishAction();
  }
  stage.addEventListener('pointerup',pointerEnd);stage.addEventListener('pointercancel',pointerEnd);
  stage.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))pointerEnd(e);});
  stage.addEventListener('pointerleave',()=>$('brush-cursor').hidden=true);
  stage.addEventListener('wheel',e=>{
    if(preview||!top&&!bottom)return;e.preventDefault();
    if(e.shiftKey){view.x-=e.deltaX||e.deltaY;view.y-=e.deltaX?e.deltaY:0;}
    else view.zoom=Math.max(1,Math.min(4,view.zoom*Math.exp(-e.deltaY*.002)));
    drawSoon();
  },{passive:false});
  for(const which of ['top','bottom']) {
    $('upload-'+which).onclick=()=>$(which+'-file').click();
    $(which+'-file').onchange=async e=>{await loadFile(e.target.files[0],which);e.target.value='';};
    $('select-'+which).onclick=()=>{finishAction();selected=which;if(which==='bottom')mode='move';syncUI();};
  }
  $('start-button').onclick=()=>$('top-file').click();$('choose-face').onclick=()=>$('bottom-file').click();
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
  $('undo').onclick=undoAction;$('redo').onclick=redoAction;
  for(const name of ['scale','rotation','brightness','contrast','blur']) {
    const input=$(name);
    input.addEventListener('input',()=>{
      if(!layer())return;if(!sliderBefore)sliderBefore=snapshot();
      layer()[name==='scale'?'scale':name]=Number(input.value)*(name==='scale'?baseScale(layer())/100:1);
      if(selected==='top'&&['brightness','contrast','blur'].includes(name))surfaceDirty=true;
      syncControls();drawSoon();
    });
    input.addEventListener('change',()=>{if(sliderBefore)remember(sliderBefore);sliderBefore=null;});
    input.addEventListener('blur',()=>{if(sliderBefore)remember(sliderBefore);sliderBefore=null;});
  }
  $('center-image').onclick=()=>{if(!layer())return;const s=snapshot();centerLayer(layer());remember(s);syncControls();drawSoon();};
  document.querySelectorAll('[data-nudge]').forEach(b=>b.onclick=()=>{if(!layer())return;const s=snapshot(),[x,y]=b.dataset.nudge.split(',').map(Number);layer().x+=x;layer().y+=y;remember(s);drawSoon();});
  function brushSettings() {
    $('brush-output').textContent=$('brush-size').value+' px';$('softness-output').textContent=$('softness').value+'%';
    const size=Math.min(62,Math.max(8,Number($('brush-size').value)/2));$('brush-example').style.width=size+'px';$('brush-example').style.height=size+'px';$('brush-example').style.filter=`blur(${Number($('softness').value)/15}px)`;
  }
  $('brush-size').oninput=brushSettings;$('softness').oninput=brushSettings;
  $('view-zoom').oninput=()=>{view.zoom=Number($('view-zoom').value)/100;drawSoon();};
  $('fit-view').onclick=()=>{view={zoom:1,x:0,y:0};drawSoon();};
  function togglePreview(on) {
    finishAction();preview=on;document.body.classList.toggle('preview',on);document.body.classList.remove('clean');
    $('exit-preview').hidden=!on;$('preview-help').hidden=!on;$('brush-cursor').hidden=true;
    if(on) { $('exit-preview').focus(); } else $('preview-button').focus();
    requestAnimationFrame(()=>{drawSoon();});
  }
  $('preview-button').onclick=()=>togglePreview(true);$('exit-preview').onclick=e=>{e.stopPropagation();togglePreview(false);};
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&preview){togglePreview(false);return;}
    if(e.target.matches('input,textarea')||$('confirm-dialog').open)return;
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)redoAction();else undoAction();}
    if(!preview&&e.key.toLowerCase()==='e'&&top)setMode('erase');
    if(!preview&&e.key.toLowerCase()==='r'&&top)setMode('restore');
    if(!preview&&e.key.toLowerCase()==='v')setMode('move');
  });
  $('clear-button').onclick=async()=>{
    if(busy||booting||!top)return;finishAction();
    if(!await confirmAction('保存したくり抜きを削除しますか？','上の写真と穴の形を、このブラウザから削除します。この操作は取り消せません。'))return;
    busy=true;
    try {await persistQueue;await dbOp('delete');top=null;strokes=[];maskDirty=surfaceDirty=true;clearHistory();selected='top';mode='move';view={zoom:1,x:0,y:0};if(bottom)board={w:bottom.image.width,h:bottom.image.height};syncUI();drawSoon();status('くり抜きを自動保存');notify('保存した上の写真とくり抜きを削除しました。');}
    catch{notify('削除できませんでした。もう一度お試しください。');}
    finally{busy=false;}
  };
  async function sample() {
    if(busy||booting)return;finishAction();busy=true;
    try {
      if(top&&!await confirmAction('サンプルに切り替えますか？','現在保存されている上の写真とくり抜きは、サンプルに置き換わります。'))return;
      const c=document.createElement('canvas');c.width=900;c.height=1100;const g=c.getContext('2d');
      g.fillStyle='#d8e8d7';g.fillRect(0,0,900,1100);g.fillStyle='#204b3f';g.fillRect(45,45,810,1010);
      g.fillStyle='#c6f47b';g.beginPath();g.ellipse(450,410,270,310,0,0,Math.PI*2);g.fill();
      g.fillStyle='#f1eee2';g.beginPath();g.ellipse(450,410,165,220,0,0,Math.PI*2);g.fill();
      g.strokeStyle='#204b3f';g.lineWidth=3;g.setLineDash([12,10]);g.stroke();g.setLineDash([]);
      g.textAlign='center';g.fillStyle='#204b3f';g.font='bold 24px sans-serif';g.fillText('ここを「消す」でなぞってみよう',450,415);
      g.fillStyle='#c6f47b';g.font='900 83px sans-serif';g.fillText('HELLO,',450,850);g.fillText('NEW FACE.',450,950);
      const topBlob=await toBlob(c);top={image:c,blob:topBlob,name:'サンプル：くり抜く写真',x:450,y:550,scale:1,rotation:0,brightness:100,contrast:100,blur:0};
      const b=document.createElement('canvas');b.width=900;b.height=1100;const h=b.getContext('2d');
      h.fillStyle='#f6ad85';h.fillRect(0,0,900,1100);h.fillStyle='#5776aa';h.beginPath();h.ellipse(450,1010,340,430,0,0,Math.PI*2);h.fill();
      h.fillStyle='#edb889';h.fillRect(395,540,110,190);h.fillStyle='#ffdbb4';h.beginPath();h.ellipse(450,410,160,215,0,0,Math.PI*2);h.fill();
      h.fillStyle='#303e35';h.beginPath();h.ellipse(450,245,162,90,0,Math.PI,Math.PI*2);h.fill();h.fillRect(290,240,320,52);
      for(const x of [390,510]){h.beginPath();h.arc(x,407,11,0,Math.PI*2);h.fill();}
      h.strokeStyle='#a75b47';h.lineWidth=8;h.lineCap='round';h.beginPath();h.arc(450,478,48,.15*Math.PI,.85*Math.PI);h.stroke();
      bottom={image:b,blob:await toBlob(b),name:'サンプル：下から見せる顔',x:450,y:550,scale:1,rotation:0,brightness:100,contrast:100,blur:0};
      board={w:900,h:1100};strokes=[];selected='top';mode='erase';view={zoom:1,x:0,y:0};maskDirty=surfaceDirty=true;clearHistory();syncUI();drawSoon();changed();
      notify('中央の白い部分を「消す」でなぞってみてください。');
    }finally{busy=false;}
  }
  $('sample-button').onclick=sample;$('empty-sample').onclick=sample;
  new ResizeObserver(()=>layoutCanvas()).observe(stage);
  window.addEventListener('beforeunload',e=>{if(top&&dbAvailable&&savedRevision<revision){e.preventDefault();e.returnValue='';}});
  async function boot() {
    status('くり抜きを読み込み中…');
    document.querySelectorAll('input[type=file]').forEach(e=>e.disabled=true);
    try {
      const record=await dbOp('read');
      if(record?.version===1&&record.blob) {
        const img=await decode(record.blob),c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);
        top={image:c,blob:record.blob,name:record.name,...record.transform};strokes=record.strokes||[];board={w:c.width,h:c.height};maskDirty=surfaceDirty=true;mode='move';
        status('くり抜き保存済み',true);notify('くり抜きを復元しました。下から見せる写真を選ぼう。');
      }else status('くり抜きを自動保存');
    }catch{dbAvailable=false;status('自動保存を利用できません');notify('このブラウザでは自動保存を利用できません。編集はできますが、次回は復元されません。');}
    finally{booting=false;document.querySelectorAll('input[type=file]').forEach(e=>e.disabled=false);syncUI();drawSoon();brushSettings();}
  }
  syncUI();boot();
})();
