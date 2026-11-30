// Bridge into the original single-file tailor, without changing its cloth solver.
const {getDesign,setDesign,getBody,refresh,ui,originalNormalize,originalParts,originalExport,parseGLB,packGLB,readAccessor}=api;
let cache=null;
function generated(body,design){
 const key=JSON.stringify([design.accessories,design.hat.on,design.shoes.on,design.cape.on,design.hood]);
 if(!cache||cache.body!==body||cache.key!==key)cache={body,key,...generate(body,design)};
 return cache;
}
api.setNormalize(input=>{const design=originalNormalize(input);design.accessories=normalize(input?.accessories);return design;});
api.setParts((body,fit,parts,design,weak)=>{
 const result=originalParts(body,fit,parts,design,weak).filter(p=>!(design.accessories?.hat&&['hat','veil'].includes(p.kind))&&!(design.accessories?.shoes&&['shoes','strap'].includes(p.kind)));
 return result.concat(generated(body,design).parts);
});
api.setExport((body,parts)=>{
 const bytes=originalExport(body,parts),boxes=generated(body,getDesign()).boxes;
 if(!boxes.length)return bytes;
 const glb=parseGLB(bytes);
 for(const node of glb.js.nodes){
  if(node.mesh===undefined||String(node.name||'').startsWith('cloth_'))continue;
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
  const g=mesh.geometry;if(!g.index)return;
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
for(const kind of ['hat','shoes'])api.extendPanel(kind,original=>{
 const design=getDesign(),state=design.accessories?.[kind];
 const source=ui.el('select',{'aria-label':'素材の作成元'});
 for(const [value,label] of [['tailor','仕立て屋'],['boushi','帽子屋と靴屋']])source.append(ui.el('option',{value},label));
 source.value=state?'boushi':'tailor';source.onchange=()=>choose(kind,source.value==='boushi'?{parameters:{...(kind==='hat'?DEF:SD)},fit:{scale:1,up:0,forward:0}}:null);
 const sourceRow=ui.el('div',{class:'field'},ui.el('span',{},'素材'),source);
 const presetRow=ui.el('div',{class:'row'},...Object.entries(presets[kind]).map(([name,parameters])=>ui.button(name,()=>choose(kind,{parameters:{...parameters},fit:{scale:1,up:0,forward:0}}))));
 if(!state)return [sourceRow,...original(),ui.heading('帽子屋と靴屋の見本'),presetRow];
 const out=[sourceRow,ui.wear(kind),ui.heading('帽子屋と靴屋の見本'),presetRow];
 if(!design[kind].on)return out;
 if(kind==='hat'&&design.cape.on&&design.hood.on&&design.hood.pose==='up')out.push(ui.note('フードをかぶっているので、帽子は表示していません。'));
 out.push(ui.heading('形・飾り'),...sliders[kind].map(([key,label,min,max,step])=>slider(kind,key,label,min,max,step)));
 out.push(ui.heading('色'));
 for(const [key,label] of kind==='hat'?[['col','帽子の地'],['band','帯']]:[['col','靴の地'],['soleCol','靴底・折り返し']]){
  const color=ui.el('input',{type:'color','aria-label':label});color.value=state.parameters[key];color.oninput=()=>{state.parameters[key]=color.value;refresh();};color.onchange=()=>api.commit();
  out.push(ui.el('label',{class:'row'},label,color));
 }
 out.push(ui.heading('試着位置'),...fitSliders[kind].map(([key,label,min,max,step])=>slider(kind,key,label,min,max,step,true)));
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
return {normalize,generate,fromPack,hideFeet};
