// Measure every visible body/head part in the primary body's coordinate frame.
// The original GLB is retained for rendering/export; measurement does not move the user's parts.
export function analyzeBody(bytes,api){
 const g=api.parseGLB(bytes),js=g.js,nodes=js.nodes||[],parents=new Map(),world=new Map();
 const {Matrix4,Quaternion,Vector3}=api;
 nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parents.set(c,i)));
 function matrix(i){
  if(world.has(i))return world.get(i);
  const n=nodes[i],local=n.matrix?new Matrix4().fromArray(n.matrix):new Matrix4().compose(new Vector3(...n.translation||[0,0,0]),new Quaternion(...n.rotation||[0,0,0,1]),new Vector3(...n.scale||[1,1,1]));
  const m=parents.has(i)?matrix(parents.get(i)).clone().multiply(local):local;world.set(i,m);return m;
 }
 const required=['hips','spine','chest','neck','head','upperarm_l','forearm_l','hand_l','upperarm_r','forearm_r','hand_r','thigh_l','shin_l','foot_l','thigh_r','shin_r','foot_r'];
 const active=new Set();function visit(i){if(nodes[i]?.extras?.partsStudio?.visible===false)return;active.add(i);for(const c of nodes[i]?.children||[])visit(c);}
 for(const i of js.scenes?.[js.scene||0]?.nodes||[])visit(i);
 const valid=nodes.map((n,i)=>({n,i,skin:js.skins?.[n.skin]})).filter(({n,i,skin})=>active.has(i)&&n.mesh!==undefined&&!String(n.name||'').startsWith('cloth_')&&skin&&required.every(name=>skin.joints.some(j=>nodes[j].name===name)));
 valid.sort((a,b)=>js.meshes[b.n.mesh].primitives.reduce((s,p)=>s+js.accessors[p.attributes.POSITION].count,0)-js.meshes[a.n.mesh].primitives.reduce((s,p)=>s+js.accessors[p.attributes.POSITION].count,0));
 const main=valid[0];if(!main)throw Error('スペアボディの骨格を持つ素体が見つかりません。');
 const inverse=matrix(main.i).clone().invert(),names=main.skin.joints.map(i=>nodes[i].name),J={};
 for(const i of main.skin.joints)J[nodes[i].name]=new Vector3().setFromMatrixPosition(inverse.clone().multiply(matrix(i))).toArray();
 function role(i){let n=nodes[i],type=n.extras?.partType||n.extras?.partsStudio?.type;if(type)return type;
  if(/^hair|髪/i.test(n.name||''))return 'hair';
  if(/^face|^head$|顔/i.test(n.name||'')&&n.mesh!==undefined)return 'face';
  return parents.has(i)?role(parents.get(i)):null;
 }
 const P=[],JN=[],W=[],dom=[],tris=[],soft=[[],[],[]],headPoints=[],fallbackHead=[],torsoTriangles=[];
 const scaleWeights=(a,index)=>js.accessors[index]?.normalized&&!(a instanceof Float32Array)?(a instanceof Uint8Array?1/255:1/65535):1;
 for(const i of active){
  const n=nodes[i];if(n.mesh===undefined||String(n.name||'').startsWith('cloth_')||role(i)==='garment')continue;
  const mesh=js.meshes[n.mesh],skin=js.skins?.[n.skin],type=role(i),isBody=i===main.i||(skin&&type!=='face'&&type!=='hair'&&required.every(name=>skin.joints.some(j=>nodes[j].name===name)));
  const isHead=type==='face'&&!/ear|eye|lash|brow|teeth|tongue|hair|髪|耳/i.test(n.name||'');
  if(!isBody&&!isHead)continue;
  const transform=inverse.clone().multiply(matrix(i)),v=new Vector3();
  for(const prim of mesh.primitives){
   const a=prim.attributes;if(a.POSITION===undefined||prim.mode!==undefined&&prim.mode!==4)continue;
   const raw=api.readAccessor(g,a.POSITION),pos=raw.slice(),count=pos.length/3;
   const morph=n.weights||mesh.weights||[];
   for(let t=0;t<(prim.targets?.length||0);t++)if(morph[t]&&prim.targets[t].POSITION!==undefined){const delta=api.readAccessor(g,prim.targets[t].POSITION);for(let k=0;k<pos.length;k++)pos[k]+=morph[t]*delta[k];}
   for(let k=0;k<count;k++){v.fromArray(pos,k*3).applyMatrix4(transform);pos.set(v.toArray(),k*3);}
   const index=prim.indices===undefined?Uint32Array.from({length:count},(_,k)=>k):api.readAccessor(g,prim.indices),used=new Set(index);
   if(isHead){for(const k of used)headPoints.push(Array.from(pos.subarray(k*3,k*3+3)));}
   if(!isBody)continue;
   const j=a.JOINTS_0===undefined?null:api.readAccessor(g,a.JOINTS_0),w=a.WEIGHTS_0===undefined?null:api.readAccessor(g,a.WEIGHTS_0),factor=w?scaleWeights(w,a.WEIGHTS_0):1;
   const attrs=['_SOFTNESS','_MAX_OFFSET','_DAMPING'].map(key=>a[key]===undefined?null:api.readAccessor(g,a[key]));
   const base=P.length/3;
   for(let k=0;k<count;k++){
    P.push(pos[k*3],pos[k*3+1],pos[k*3+2]);let strongest=-1,dominant='chest';
    for(let b=0;b<4;b++){const weight=w?w[k*4+b]*factor:b===0?1:0,name=j?nodes[skin.joints[j[k*4+b]]]?.name:'chest',joint=names.indexOf(name);JN.push(joint<0?names.indexOf('chest'):joint);W.push(weight);if(weight>strongest){strongest=weight;dominant=name;}}
    dom.push(dominant);for(let b=0;b<3;b++)soft[b].push(attrs[b]?.[k]||0);
    if(used.has(k)&&dominant==='head')fallbackHead.push([pos[k*3],pos[k*3+1],pos[k*3+2]]);
   }
   for(let k=0;k<index.length;k+=3){const ids=[index[k],index[k+1],index[k+2]];if(ids[0]===ids[1]||ids[1]===ids[2]||ids[0]===ids[2])continue;
    const tri=ids.map(v=>Array.from(pos.subarray(v*3,v*3+3)));tris.push(tri);
    if(ids.every(v=>/^(chest|spine|neck|hips|upperarm)/.test(dom[base+v]))&&ids.some(v=>/^(chest|spine|neck|hips)/.test(dom[base+v])))torsoTriangles.push({points:tri,offset:Math.max(...ids.map(v=>soft[1][base+v]))});
   }
  }
 }
 let skull=headPoints.length?headPoints:fallbackHead;
 let estimatedHead=false;
 const estimatedSkull=()=>{const h=Math.max(.16,Math.abs(J.head[1]-J.neck[1])*2.6),points=[];for(const x of [-.065,.065])for(const y of [0,h])for(const z of [-.085,.085])points.push([J.head[0]+x,J.head[1]+y,J.head[2]+z]);return points;};
 if(!skull.length){estimatedHead=true;skull=estimatedSkull();}
 const bounds=points=>{const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const p of points)for(let a=0;a<3;a++){min[a]=Math.min(min[a],p[a]);max[a]=Math.max(max[a],p[a]);}return {min,max};};
 const rawSkull=bounds(skull);
 if(!headPoints.length&&(rawSkull.max[1]<J.head[1]+.04||rawSkull.max[1]-rawSkull.min[1]<.10)){
  estimatedHead=true;skull=estimatedSkull();
 }
 const skullBox=bounds(skull),height=Math.max(.08,skullBox.max[1]-skullBox.min[1]),upper=skull.filter(p=>p[1]>skullBox.min[1]+height*.55),cap=bounds(upper.length?upper:skull);
 const headFit={centerX:(cap.min[0]+cap.max[0])/2,centerZ:(cap.min[2]+cap.max[2])/2,top:skullBox.max[1],bottom:skullBox.min[1],height,radiusX:Math.max(.025,(cap.max[0]-cap.min[0])/2),radiusZ:Math.max(.025,(cap.max[2]-cap.min[2])/2),estimated:estimatedHead,source:headPoints.length?'assembled-head':estimatedHead?'estimated-head':'body-head'};
 // Slice the real neck surface; open necks cannot be measured reliably from an SDF sign.
 let neckFit=null;
 for(const offset of [.01,0,-.01]){const y=J.neck[1]+offset,points=[];for(const tri of tris)for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3];if(y<Math.min(a[1],b[1])||y>Math.max(a[1],b[1])||Math.abs(b[1]-a[1])<1e-9)continue;const t=(y-a[1])/(b[1]-a[1]),x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t;if(Math.abs(x-J.neck[0])<.13&&Math.abs(z-J.neck[2])<.15)points.push([x,y,z]);}
  if(points.length>5){neckFit={radiusX:Math.max(.015,...points.map(p=>Math.abs(p[0]-J.neck[0]))),radiusZ:Math.max(.015,...points.map(p=>Math.abs(p[2]-J.neck[2])))};break;}
 }
 const all=bounds(tris.flat());return {g,nodeIndex:main.i,skinIndex:main.n.skin,bodyMatrix:matrix(main.i).toArray(),names,J,P,JN,W,dom,tris,torsoTriangles,headFit,neckFit,soft,count:P.length/3,H:Math.max(headFit.top,all.max[1]),xmax:Math.max(Math.abs(all.min[0]),Math.abs(all.max[0])),zmin:all.min[2],zmax:all.max[2]};
}
