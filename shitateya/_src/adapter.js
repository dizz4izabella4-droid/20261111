// Bridge into the original single-file tailor, without changing its cloth solver.
const {getDesign,setDesign,getBody,refresh,ui,originalNormalize,originalParts,originalExport,parseGLB,packGLB,readAccessor}=api;
api.setBodyReader(bytes=>analyzeBody(bytes,api));
const envelopes=new WeakMap(),fittingCache=new WeakMap(),layerEnvelopes=new WeakMap();
function fitGarments(body,design,parts){
 if(!envelopes.has(body))envelopes.set(body,createChestEnvelope(body));
 let front=envelopes.get(body),surface=body.torsoTriangles||[];
 const output=new Map();
 // Fit each layer over the already fitted inner layer, avoiding coincident cloth faces.
 for(const kind of ['top','vest','tabard']){
  const group=parts.filter(part=>part.kind===kind&&!(kind==='tabard'&&part.name.endsWith('back'))),supports=[];
  for(const part of group){const clearance=kind==='top'?design.top.clearance||.01:.002;
   const prims=part.prims.map(p=>{
    let saved=fittingCache.get(p.position);
    if(!saved||saved.body!==body||saved.clearance!==clearance||saved.front!==front){saved={body,clearance,front,fitted:fitChestPrimitive(p,body,front,clearance,api)};fittingCache.set(p.position,saved);}
    supports.push(saved.fitted.prim);return recolorFitted(saved.fitted,p);
   });output.set(part,{...part,prims});
  }
  if(!supports.length)continue;
  const key=supports[supports.length-1].position;let layer=layerEnvelopes.get(key);
  if(!layer){const triangles=[];for(const p of supports)for(let k=0;k<p.index.length;k+=3){const points=[p.index[k],p.index[k+1],p.index[k+2]].map(i=>Array.from(p.position.subarray(i*3,i*3+3)));triangles.push({points,offset:0});}
   surface=surface.concat(triangles);layer={surface,front:createChestEnvelope({...body,torsoTriangles:surface})};layerEnvelopes.set(key,layer);
  }
  front=layer.front;surface=layer.surface;
 }
 return parts.map(part=>output.get(part)||part);
}
let cache=null;
function generated(body,design){
 const key=JSON.stringify([design.accessories,design.hat.on,design.shoes.on,design.cape.on,design.hood]);
 if(!cache||cache.body!==body||cache.key!==key)cache={body,key,...generate(body,design)};
 return cache;
}
api.setNormalize(input=>{const design=originalNormalize(input);design.accessories=normalize(input?.accessories);design.hatFit=normalizeHatFit(input?.hatFit);design.top.clearance=Number.isFinite(input?.top?.clearance)?Math.max(.004,Math.min(.05,input.top.clearance)):.01;return design;});
api.setParts((body,fit,parts,design,weak)=>{
 const result=originalParts(body,fit,parts,design,weak).filter(p=>!(design.accessories?.hat&&['hat','veil'].includes(p.kind))&&!(design.accessories?.shoes&&['shoes','strap'].includes(p.kind)));
 return fitGarments(body,design,moveHat(result,body,design,api,true).concat(moveHat(generated(body,design).parts,body,design,api)));
});
api.setExport((body,parts)=>{
 const bytes=originalExport(body,parts),boxes=generated(body,getDesign()).boxes;
 const glb=parseGLB(bytes);
 // New garment vertices share the primary body mesh's frame and skin, including assembled GLBs.
 for(const node of glb.js.nodes)if(node.mesh!==undefined&&String(node.name||'').startsWith('cloth_')){node.skin=body.skinIndex??0;if(body.bodyMatrix)node.matrix=body.bodyMatrix;}
 if(!boxes.length)return packGLB(glb.js,glb.bin);
 for(const node of glb.js.nodes){
  if(node.mesh===undefined||String(node.name||'').startsWith('cloth_')||node.skin!==body.skinIndex)continue;
  for(const prim of glb.js.meshes[node.mesh].primitives){
   if(prim.indices===undefined)continue;
   const position=readAccessor(glb,prim.attributes.POSITION),index=readAccessor(glb,prim.indices),masked=hideFeet(position,index,boxes);
   const a=glb.js.accessors[prim.indices],view=glb.js.bufferViews[a.bufferView],size=index.BYTES_PER_ELEMENT,stride=view.byteStride||size,offset=(view.byteOffset||0)+(a.byteOffset||0),data=new DataView(glb.bin.buffer,glb.bin.byteOffset);
   for(let k=0;k<masked.length;k++)data[size===4?'setUint32':size===2?'setUint16':'setUint8'](offset+k*stride,masked[k],true);
  }
 }
 return packGLB(glb.js,glb.bin);
});
api.afterRefresh(()=>{
 const body=getBody();if(!body)return;
 const boxes=generated(body,getDesign()).boxes;
 api.bodyMeshes().forEach(mesh=>{
  const g=mesh.geometry;if(!g.index||mesh.name!==body.g.js.nodes[body.nodeIndex].name)return;
  if(!g.userData.tailorOriginalIndex)g.userData.tailorOriginalIndex=g.index.array.slice();
  g.index.array.set(hideFeet(g.attributes.position.array,g.userData.tailorOriginalIndex,boxes));g.index.needsUpdate=true;
 });
});
function choose(kind,value){
 const design=JSON.parse(JSON.stringify(getDesign()));design.accessories??=normalize(null);
 design.accessories[kind]=value;design[kind].on=true;setDesign(design);
}
function slider(kind,key,label,min,max,step,fit=false){
 const state=getDesign().accessories[kind],params=fit?state.fit:state.parameters;
 const row=ui.el('div',{class:'field'}),input=ui.el('input',{type:'range',min,max,step,'aria-label':label}),output=ui.el('output',{});
 input.value=params[key];output.textContent=Number(params[key]).toFixed(step===1?0:2);
 input.oninput=()=>{params[key]=+input.value;output.textContent=Number(input.value).toFixed(step===1?0:2);refresh();};
 input.onchange=()=>api.commit();row.append(ui.el('span',{},label),input,output);return row;
}
function hatControls(){
 const design=getDesign(),fit=design.hatFit;
 if(!design.hat.on)return [];
 const fields=[['scale','大きさ',.4,2.5,.01],['x','左右',-.3,.3,.001],['y','上下',-.3,.3,.001],['z','前後',-.3,.3,.001],['rx','傾き（前後）',-90,90,1],['ry','向き',-90,90,1],['rz','傾き（左右）',-90,90,1]];
 return [ui.heading('帽子の位置・角度'),ui.button('頭の上へ自動配置',()=>{const d=JSON.parse(JSON.stringify(getDesign()));d.hatFit=normalizeHatFit(null);if(d.accessories?.hat)d.accessories.hat.fit={scale:1,up:0,forward:0};setDesign(d);}),ui.note(getBody()?.headFit?.estimated?'このデータには頭の形状がないため、位置を推定しています。頭を合体したGLBを開くと、その形状に合わせます。':'読み込んだ頭の位置と大きさに自動で合わせます。必要に応じて微調整できます。'),...fields.map(([key,label,min,max,step])=>{
  const row=ui.el('div',{class:'field'}),input=ui.el('input',{type:'range',min,max,step,'aria-label':label}),output=ui.el('output',{}),format=v=>key==='scale'?Number(v).toFixed(2):key.length===2?Math.round(v)+'°':(v*100).toFixed(1)+' cm';input.value=fit[key];output.textContent=format(fit[key]);input.oninput=()=>{fit[key]=+input.value;output.textContent=format(fit[key]);refresh();};input.onchange=()=>api.commit();row.append(ui.el('span',{},label),input,output);return row;
 })];
}
api.extendPanel('top',original=>{
 const d=getDesign(),input=ui.el('input',{type:'range',min:.004,max:.05,step:.001,'aria-label':'胸まわりの余裕'}),output=ui.el('output',{});input.value=d.top.clearance;output.textContent=(d.top.clearance*100).toFixed(1)+' cm';input.oninput=()=>{d.top.clearance=+input.value;output.textContent=(d.top.clearance*100).toFixed(1)+' cm';refresh();};input.onchange=()=>api.commit();
 return [...original(),ui.heading('体型へのフィット'),ui.el('div',{class:'field'},ui.el('span',{},'胸まわりの余裕'),input,output),ui.note('胸の張り出しに合わせ、服の網目と面の食い込みを自動補正します。動かしたときに触れる場合は余裕を増やしてください。')];
});
for(const kind of ['hat','shoes'])api.extendPanel(kind,original=>{
 const design=getDesign(),state=design.accessories?.[kind];
 const source=ui.el('select',{'aria-label':'素材の作成元'});
 for(const [value,label] of [['tailor','仕立て屋'],['boushi','帽子屋と靴屋']])source.append(ui.el('option',{value},label));
 source.value=state?'boushi':'tailor';source.onchange=()=>choose(kind,source.value==='boushi'?{parameters:{...(kind==='hat'?DEF:SD)},fit:{scale:1,up:0,forward:0}}:null);
 const sourceRow=ui.el('div',{class:'field'},ui.el('span',{},'素材'),source);
 const presetRow=ui.el('div',{class:'row'},...Object.entries(presets[kind]).map(([name,parameters])=>ui.button(name,()=>choose(kind,{parameters:{...parameters},fit:{scale:1,up:0,forward:0}}))));
 if(!state)return [sourceRow,...original(),...(kind==='hat'?hatControls():[]),ui.heading('帽子屋と靴屋の見本'),presetRow];
 const out=[sourceRow,ui.wear(kind),ui.heading('帽子屋と靴屋の見本'),presetRow];
 if(!design[kind].on)return out;
 if(kind==='hat'&&design.cape.on&&design.hood.on&&design.hood.pose==='up')out.push(ui.note('フードをかぶっているので、帽子は表示していません。'));
 out.push(ui.heading('形・飾り'),...sliders[kind].map(([key,label,min,max,step])=>slider(kind,key,label,min,max,step)));
 out.push(ui.heading('色'));
 for(const [key,label] of kind==='hat'?[['col','帽子の地'],['band','帯']]:[['col','靴の地'],['soleCol','靴底・折り返し']]){
  const color=ui.el('input',{type:'color','aria-label':label});color.value=state.parameters[key];color.oninput=()=>{state.parameters[key]=color.value;refresh();};color.onchange=()=>api.commit();
  out.push(ui.el('label',{class:'row'},label,color));
 }
 if(kind==='hat')out.push(...hatControls());else out.push(ui.heading('試着位置'),...fitSliders[kind].map(([key,label,min,max,step])=>slider(kind,key,label,min,max,step,true)));
 return out;
});
const input=ui.el('input',{type:'file',accept:'.json,application/json',hidden:true});document.body.append(input);
input.onchange=async()=>{
 const file=input.files[0];input.value='';if(!file)return;
 try{const accessories=fromPack(JSON.parse(await file.text())),design=JSON.parse(JSON.stringify(getDesign()));design.accessories=accessories;
  for(const kind of ['hat','shoes'])if(accessories[kind])design[kind].on=true;
  setDesign(design);api.status('帽子・靴の設定を読み込みました：'+file.name);
 }catch(error){api.status(error.message,true);}
};
api.extendPanel('design',original=>[...original(),ui.heading('帽子屋と靴屋の素材'),ui.button('attach.json を読み込む',()=>input.click()),ui.note('書き出しパックのZIPを展開し、attach.json を選ぶと、作成した帽子・靴の形、色、試着位置を引き継げます。')]);
return {normalize,generate,fromPack,hideFeet,analyzeBody,createChestEnvelope,fitChestPrimitive,normalizeHatFit,moveHat};
