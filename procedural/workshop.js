/* 物件と凸凹工房の接続。生成器は Part[] のまま、材質単位でインスタンスを分ける。 */
(()=>{
 'use strict';
 const panel=$('material-panel');
 panel.innerHTML=`<h2>凸凹素材を貼る</h2>
 <button id="open-workshop" class="primary">凸凹工房で素材を作る</button>
 <p>画像から素材を作成し、物件の全体やクリックしたパーツへ貼れます。</p>
 <details class="texture-samples" open><summary>サンプル素材（16点）</summary><p>選んだ素材を追加して、全体やパーツに貼れます。</p><div id="property-samples" class="texture-sample-grid"></div></details>
 <select id="material-list" aria-label="作成した素材"><option value="">素材を追加してください</option></select>
 <button id="edit-sample" hidden>このサンプルを工房で調整</button>
 <img id="material-preview" alt="選択中の素材" hidden>
 <label>模様の繰り返し<input id="material-repeat" type="number" min="0.25" max="32" step="0.25" value="1"></label>
 <label>凹凸の強さ<input id="material-strength" type="range" min="0" max="3" step="0.05" value="1"><output id="strength-value">1</output></label>
 <p id="part-selection">パーツ未選択：物件をクリックして選択</p>
 <div class="btns"><button id="apply-all">全体に貼る</button><button id="apply-part">選択パーツに貼る</button></div>
 <div class="btns"><button id="clear-part">選択パーツを元の色に</button><button id="clear-all">全体を元の色に</button></div>
 <p id="material-state" role="status" aria-live="polite">素材はまだありません。</p>
 <h2>物件と素材を保存</h2><div class="btns"><button id="save-project">制作データを保存</button><button id="export-glb">素材つきGLB</button></div>
 <label>制作データを開く<input id="project-file" type="file" accept=".json,application/json"></label>
 <p>制作データには形状設定・素材画像・貼り分けを含みます。凹凸は法線マップで表現します。</p>`;
 const dialog=document.createElement('dialog');dialog.id='workshop-dialog';
 dialog.innerHTML='<div class="workshop-toolbar"><h2>凸凹工房 — オブジェクトの素材制作</h2><button id="close-workshop">物件に戻る</button></div><iframe id="texture-workshop" title="凸凹工房"></iframe>';
 document.body.append(dialog);
 const frame=$('texture-workshop'),library=new Map(),sampleCatalog=window.PROPERTY_TEXTURE_SAMPLES||[];let bindings={},selected=-1,highlight=null,serial=0,loading=false,frameReady=false,pendingSample=null;
 const status=t=>$('material-state').textContent=t;
 const key=p=>p.workshopKey;
 const state=()=>bindings[ti]||(bindings[ti]={all:'',parts:{}});
 function materialId(p){const s=state(),k=key(p);return Object.hasOwn(s.parts,k)?s.parts[k]:s.all;}
 function makeMaterial(id){
  const item=library.get(id);if(!item)return null;
  const t=item.textures,m=item.metadata;
  return new THREE.MeshStandardMaterial({color:0xffffff,map:t.albedo,normalMap:t.normal,
   normalScale:new THREE.Vector2(item.strength,item.strength*(m.normal?.format==='DirectX'?-1:1)),
   aoMap:t.orm,aoMapIntensity:m.ao?.intensity??1,roughnessMap:t.orm,roughness:1,
   metalnessMap:t.orm,metalness:1,transparent:!!m.alpha?.transparent,alphaTest:m.alpha?.transparent ? .01 : 0,
   flatShading:flat,side:THREE.DoubleSide});
 }
 function rebuilt(){
  selected=-1;if(highlight){scene.remove(highlight);highlight.material.dispose();highlight=null;}
  $('part-selection').textContent='パーツ未選択：物件をクリックして選択';dirty=true;buttons();
 }
 function buttons(){const has=library.has($('material-list').value);
  $('apply-all').disabled=!has||loading;$('apply-part').disabled=!has||selected<0||loading;
  $('clear-part').disabled=selected<0||loading;
  $('property-samples').querySelectorAll('button').forEach(b=>b.disabled=loading);
 }
 window.propertyWorkshop={materialId,makeMaterial,rebuilt};
 // AO は第2UVを使う。共有ジオメトリを複製せず同一座標を設定する。
 const ensureUVs=()=>Object.values(GEO).forEach(g=>{if(g.attributes.uv&&!g.attributes.uv2)g.setAttribute('uv2',g.attributes.uv.clone());});
 const originalBuild=build;build=function(fit){ensureUVs();originalBuild(fit);ensureUVs();};
 ren.outputEncoding=THREE.sRGBEncoding;
 function sendSample(){if(frameReady&&pendingSample){frame.contentWindow.postMessage({type:'property-open-sample',id:pendingSample},location.origin);pendingSample=null;}}
 function openWorkshop(sampleId){pendingSample=sampleId||null;if(!frame.src)frame.src='../deboko/?embedded=1&v=object-generation';dialog.showModal();sendSample();}
 $('open-workshop').onclick=()=>openWorkshop();$('close-workshop').onclick=()=>dialog.close();
 $('edit-sample').onclick=()=>openWorkshop(library.get($('material-list').value)?.sampleId);
 const dataURL=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
 function release(item){Object.values(item.textures).forEach(t=>t.dispose());}
 async function loadItem(record){
  if(!record||typeof record.name!=='string'||!record.maps||!record.metadata)throw Error('素材データが不正です。');
  const item={id:record.id,name:record.name.slice(0,100),maps:{},textures:{},metadata:record.metadata,sampleId:sampleCatalog.some(s=>s.id===record.sampleId)?record.sampleId:undefined,
   repeat:Math.min(32,Math.max(.25,+record.repeat||1)),strength:Math.min(3,Math.max(0,Number.isFinite(record.strength)?record.strength:1))};
  try{
   for(const k of ['albedo','normal','orm']){
    let src=record.maps[k];if(src instanceof Blob)src=await dataURL(src);
    if(typeof src!=='string'||!src.startsWith('data:image/png;base64,')||src.length>24*1024*1024)throw Error('素材のPNGが見つかりません。');
    item.maps[k]=src;const tex=await new THREE.TextureLoader().loadAsync(src);item.textures[k]=tex;
    tex.encoding=k==='albedo'?THREE.sRGBEncoding:THREE.LinearEncoding;tex.flipY=true;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(item.repeat,item.repeat);
    tex.anisotropy=Math.min(4,ren.capabilities.getMaxAnisotropy());
    if(record.metadata.uv?.pixel){tex.magFilter=THREE.NearestFilter;tex.minFilter=THREE.NearestMipmapNearestFilter;}
   }
   return item;
  }catch(error){release(item);throw error;}
 }
 function refreshLibrary(id){
  $('material-list').replaceChildren(...[...library.values()].map(m=>new Option(m.name,m.id)));
  if(!library.size)$('material-list').append(new Option('素材を追加してください',''));
  if(id)$('material-list').value=id;showItem();
 }
 function showItem(){const item=library.get($('material-list').value);$('material-preview').hidden=!item;
  $('edit-sample').hidden=!item?.sampleId;
  if(item){$('material-preview').src=item.maps.albedo;$('material-repeat').value=item.repeat;$('material-strength').value=item.strength;$('strength-value').value=item.strength;}
  buttons();
 }
 $('material-list').onchange=showItem;
 async function sampleResponse(url){const r=await fetch(url);if(!r.ok)throw Error('サンプルを読み込めません。');return r;}
 async function useSample(sample){
  if(loading)return;const id='sample-'+sample.id;
  if(library.has(id)){refreshLibrary(id);status('サンプル「'+sample.name+'」を選びました。');return;}
  if(library.size>=24){status('素材は24個までです。');return;}
  loading=true;buttons();status('サンプル「'+sample.name+'」を読み込み中…');
  try{
   const folder='samples/'+sample.id+'/',metadata=await (await sampleResponse(folder+'material.json')).json();
   const maps=Object.fromEntries(await Promise.all(['albedo','normal','orm'].map(async k=>[k,await (await sampleResponse(folder+metadata.maps[k])).blob()])));
   const item=await loadItem({id,sampleId:sample.id,name:sample.name,metadata,maps,repeat:1,strength:1});
   library.set(id,item);refreshLibrary(id);status('サンプル「'+sample.name+'」を追加しました。貼る場所を選んでください。');
  }catch(error){status('追加できませんでした：'+error.message);}
  finally{loading=false;buttons();}
 }
 for(const sample of sampleCatalog){const button=document.createElement('button'),img=new Image(),label=document.createElement('span');button.type='button';button.dataset.sampleId=sample.id;img.src='samples/'+sample.thumbnail;img.alt='';img.loading='lazy';img.width=144;img.height=144;label.textContent=sample.name;button.append(img,label);button.onclick=()=>useSample(sample);$('property-samples').append(button);}
 addEventListener('message',async e=>{
  if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.type==='property-workshop-ready'){frameReady=true;sendSample();return;}
  if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=='property-material'||e.data.version!==1||loading)return;
  if(library.size>=24){status('素材は24個までです。制作データを保存してから、新しい制作を始めてください。');return;}
  loading=true;buttons();status('素材を読み込み中…');
  try{const item=await loadItem({...e.data,id:'material-'+(++serial),repeat:e.data.metadata?.uv?.repeat?.[0]||1,strength:1});library.set(item.id,item);refreshLibrary(item.id);dialog.close();status('素材「'+item.name+'」を追加しました。全体、または選択したパーツに貼ってください。');}
  catch(error){status('追加できませんでした：'+error.message);}
  finally{loading=false;buttons();}
 });
 function adjust(){const item=library.get($('material-list').value);if(!item)return;
  item.repeat=Math.min(32,Math.max(.25,+$('material-repeat').value||1));$('material-repeat').value=item.repeat;
  item.strength=+$('material-strength').value;$('strength-value').value=item.strength;
  Object.values(item.textures).forEach(t=>t.repeat.set(item.repeat,item.repeat));
  root.children.forEach(mesh=>{if(mesh.material.map===item.textures.albedo)mesh.material.normalScale.set(item.strength,item.strength*(item.metadata.normal?.format==='DirectX'?-1:1));});dirty=true;
 }
 $('material-repeat').onchange=adjust;$('material-strength').oninput=adjust;
 $('apply-all').onclick=()=>{state().all=$('material-list').value;state().parts={};build(false);status('物件全体に素材を貼りました。');};
 $('apply-part').onclick=()=>{if(selected<0)return;state().parts[key(LAST[selected])]=$('material-list').value;build(false);status('選択パーツに素材を貼りました。');};
 $('clear-all').onclick=()=>{state().all='';state().parts={};build(false);status('物件全体を元の色に戻しました。');};
 $('clear-part').onclick=()=>{if(selected<0)return;state().parts[key(LAST[selected])]='';build(false);status('選択パーツを元の色に戻しました。');};
 let pointerStart=null,multiple=false;
 view.addEventListener('pointerdown',e=>{if(pointerStart)multiple=true;else{pointerStart=[e.clientX,e.clientY];multiple=false;}});
 view.addEventListener('pointercancel',()=>pointerStart=null);
 view.addEventListener('pointerup',e=>{
  const start=pointerStart;pointerStart=null;if(!start||multiple||Math.hypot(e.clientX-start[0],e.clientY-start[1])>6)return;
  const rect=cv.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2),cam);
  root.updateMatrixWorld(true);const hit=ray.intersectObjects(root.children,false)[0];rebuilt();if(!hit)return;
  selected=hit.object.userData.partIndices[hit.instanceId];const p=LAST[selected];
  highlight=new THREE.Mesh(GEO[p.g],new THREE.MeshBasicMaterial({color:0xffa800,wireframe:true,depthTest:false,transparent:true,opacity:.55}));highlight.matrix.copy(p.m);highlight.matrixAutoUpdate=false;highlight.renderOrder=10;scene.add(highlight);
  $('part-selection').textContent='選択中：パーツ '+(selected+1)+'（'+p.g+'）';buttons();dirty=true;
 });
 function saveBlob(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 function project(){return {app:'property-workshop',version:1,shape:{ti,V:{...V},seed,hue,rule:$('lrule').value,pf:PF,ms:MS},bindings,materials:[...library.values()].map(({id,name,maps,metadata,repeat,strength,sampleId})=>({id,name,maps,metadata,repeat,strength,sampleId}))};}
 $('save-project').onclick=()=>{saveBlob(new Blob([JSON.stringify(project())],{type:'application/json'}),'オブジェクト生成.json');status('形状・素材・貼り分けを制作データに保存しました。');};
 $('project-file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file||loading)return;const staged=new Map();loading=true;buttons();
  try{
   if(file.size>128*1024*1024)throw Error('制作データは128MB以下で開いてください。');
   const doc=JSON.parse(await file.text());
   if(doc.app!=='property-workshop'||doc.version!==1||!Number.isInteger(doc.shape?.ti)||!T[doc.shape.ti]||!doc.shape.V||!Array.isArray(doc.materials)||doc.materials.length>24||!doc.bindings)throw Error('オブジェクト生成の制作データを選んでください。');
   const s=doc.shape,params={};
   for(const [k,q] of Object.entries(T[s.ti].p))params[k]=Math.min(q[2],Math.max(q[1],Number.isFinite(s.V[k])?s.V[k]:q[3]));
   for(const [k,min,max,def] of [['g_twist',-60,60,0],['g_taper',0,.95,0],['g_noise',0,1.5,0],['g_copies',1,12,1],['g_scale',.3,2,1]])params[k]=Math.min(max,Math.max(min,Number.isFinite(s.V[k])?s.V[k]:def));
   if(!Array.isArray(s.pf)||s.pf.length<3||s.pf.length>200||s.pf.some(p=>!Array.isArray(p)||p.length!==2||p.some(x=>!Number.isFinite(x))))throw Error('断面データが不正です。');
   for(const record of doc.materials){if(typeof record.id!=='string'||staged.has(record.id))throw Error('素材IDが不正です。');staged.set(record.id,await loadItem(record));}
   const nextBindings={};
   for(const [i,b] of Object.entries(doc.bindings)){
    if(!T[+i]||!b||typeof b.all!=='string'||!b.parts||typeof b.parts!=='object')throw Error('貼り分けデータが不正です。');
    const parts={};for(const [k,v] of Object.entries(b.parts)){if(typeof v!=='string'||v&&!staged.has(v))throw Error('貼り分け先の素材がありません。');parts[k]=v;}
    if(b.all&&!staged.has(b.all))throw Error('全体の素材がありません。');nextBindings[i]={all:b.all,parts};
   }
   const normalized={...s,V:params,seed:Math.min(999,Math.max(1,s.seed|0||1)),hue:Math.min(.5,Math.max(-.5,+s.hue||0)),ms:normMS(Array.isArray(s.ms)?s.ms:[])};
   // 読み込みが完了するまで、編集中の制作とGPU素材を保持する。
   const previous=[...library.values()];library.clear();staged.forEach((v,k)=>library.set(k,v));bindings=nextBindings;
   serial=Math.max(0,...[...library.keys()].map(k=>+k.split('-').pop()||0));restore(normalized);hist=[];hp=-1;snap();previous.forEach(release);refreshLibrary();status('形状・素材・貼り分けを読み込みました。');
  }catch(error){staged.forEach(release);status('読み込めませんでした：'+error.message);}
  finally{loading=false;buttons();}
 };
 $('export-glb').onclick=()=>{
  if(LAST.length>20000){status('GLB出力は2万パーツまでです。形状の個数を減らしてください。');return;}
  const group=new THREE.Group(),materials=new Map();ensureUVs();
  try{
   LAST.forEach(p=>{const id=materialId(p),c=mono?GR:hue?p.c.clone().offsetHSL(hue,0,0):p.c,k=id||c.getHexString();
    if(!materials.has(k)){const material=makeMaterial(id)||mat.clone();if(!id)material.color.copy(c);materials.set(k,material);}
    const mesh=new THREE.Mesh(GEO[p.g],materials.get(k));p.m.decompose(mesh.position,mesh.quaternion,mesh.scale);group.add(mesh);
   });
   $('export-glb').disabled=true;status('素材つきGLBを書き出し中…');
   new THREE.GLTFExporter().parse(group,result=>{saveBlob(new Blob([result],{type:'model/gltf-binary'}),'物件.glb');materials.forEach(m=>m.dispose());$('export-glb').disabled=false;status('素材つきGLBを書き出しました。');},{binary:true});
  }catch(error){materials.forEach(m=>m.dispose());$('export-glb').disabled=false;status('GLBを書き出せませんでした：'+error.message);}
 };
 build(false);buttons();
 if(new URLSearchParams(location.search).has('workshop'))openWorkshop();
})();
