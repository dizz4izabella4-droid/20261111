// Refine and fit actual rendered/exported triangles, after cloth interpolation.
export function fitChestPrimitive(input,body,front,clearance,api,simple=false){
 if(simple){const position=input.position.slice(),margin=clearance+.006*body.H/1.533,min=Math.min(body.J.spine[1]-.015,(body.J.hips?.[1]??Infinity)+.015),max=body.J.neck[1]+.012;for(let i=0;i<position.length;i+=3){const x=position[i]-front.centerX,z=position[i+2]-front.centerZ,r=Math.hypot(x,z),y=position[i+1];if(!r||y<min||y>max)continue;const target=front.radial(position[i],y,position[i+2])+margin;if(Number.isFinite(target)&&r<target){position[i]=front.centerX+x*target/r;position[i+2]=front.centerZ+z*target/r;}}const g=new api.BufferGeometry();g.setAttribute('position',new api.BufferAttribute(position,3));g.setIndex(new api.BufferAttribute(input.index,1));g.computeVertexNormals();const normal=g.attributes.normal.array.slice();g.dispose();return {prim:{...input,position,normal},parents:[],originalCount:position.length/3};
 }
 const uv=input.uv?Array.from(input.uv):null;
 const originalCount=input.position.length/3,position=Array.from(input.position),color=Array.from(input.color),normal=Array.from(input.normal),joints=Array.from(input.joints),weights=Array.from(input.weights),maxDist=Array.from(input.maxDist),soft=input.soft?.map(a=>Array.from(a)),parents=[];
 let index=Array.from(input.index);
 const unit=body.H/1.533,margin=clearance+.003*unit,minY=Math.min(body.J.spine[1]-.015*unit,(body.J.hips?.[1]??Infinity)+.015*unit),maxY=body.J.neck[1]+.012*unit;
 const eligible=v=>position[v*3+1]>minY&&position[v*3+1]<maxY;
 const append=ids=>{
  const v=position.length/3;parents.push(ids);
  for(const [arr,size] of [[position,3],[normal,3],[color,3],[maxDist,1],...(uv?[[uv,2]]:[]),...(soft||[]).map(a=>[a,1])])for(let k=0;k<size;k++)arr.push(ids.reduce((s,i)=>s+arr[i*size+k],0)/ids.length);
  const influences=new Map();for(const i of ids)for(let k=0;k<4;k++){const joint=joints[i*4+k];influences.set(joint,(influences.get(joint)||0)+weights[i*4+k]/ids.length);}
  const best=[...influences].sort((a,b)=>b[1]-a[1]).slice(0,4),total=best.reduce((s,p)=>s+p[1],0)||1;
  for(let k=0;k<4;k++){joints.push(best[k]?.[0]||0);weights.push((best[k]?.[1]||0)/total);}return v;
 };
 for(let pass=0;pass<3;pass++){
  const split=new Map(),key=(a,b)=>a<b?a+','+b:b+','+a;
  for(let t=0;t<index.length;t+=3){const ids=index.slice(t,t+3);if(!ids.some(eligible))continue;
   for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],dx=position[a*3]-position[b*3],dy=position[a*3+1]-position[b*3+1];
    if(dx*dx+dy*dy>(.014*unit)**2)split.set(key(a,b),[a,b]);}
  }
  if(!split.size||position.length/3+split.size+index.length/3>60000)break;
  for(const [k,ids] of split)split.set(k,append(ids));
  const refined=[];
  for(let t=0;t<index.length;t+=3){const ids=index.slice(t,t+3),boundary=[];let changed=false;
   for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3];boundary.push(a);const mid=split.get(key(a,b));if(mid!==undefined){boundary.push(mid);changed=true;}}
   if(!changed){refined.push(...ids);continue;}const center=append(ids);for(let j=0;j<boundary.length;j++)refined.push(center,boundary[j],boundary[(j+1)%boundary.length]);
  }
  index=refined;
 }
 const count=position.length/3;
 const neighbors=Array.from({length:count},()=>new Set()),edgeCounts=new Map();
 for(let t=0;t<index.length;t+=3)for(let j=0;j<3;j++){const a=index[t+j],b=index[t+(j+1)%3],key=a<b?a+','+b:b+','+a;neighbors[a].add(b);neighbors[b].add(a);edgeCounts.set(key,(edgeCounts.get(key)||0)+1);}
 const boundary=new Set();for(const [key,n] of edgeCounts)if(n===1)key.split(',').forEach(v=>boundary.add(+v));
 // Remove interpolation folds before projecting to the measured silhouette.
 for(let pass=0;pass<3;pass++){const next=position.slice();for(let i=0;i<count;i++)if(eligible(i)&&!boundary.has(i)&&neighbors[i].size){for(let a=0;a<3;a++){let sum=0;for(const j of neighbors[i])sum+=position[j*3+a];next[i*3+a]=position[i*3+a]*.65+sum/neighbors[i].size*.35;}}for(let k=0;k<position.length;k++)position[k]=next[k];}
 const direction=i=>{const x=position[i*3]-front.centerX,z=position[i*3+2]-front.centerZ,r=Math.hypot(x,z)||1;return [x/r,z/r,r];};
 for(let i=0;i<count;i++)if(eligible(i)){const target=front.radial(position[i*3],position[i*3+1],position[i*3+2])+margin,[dx,dz,r]=direction(i);if(Number.isFinite(target)&&r<target){position[i*3]=front.centerX+dx*target;position[i*3+2]=front.centerZ+dz*target;}}
 // Smooth radial dents without pulling any vertex back through the body.
 for(let pass=0;pass<4;pass++){const radius=new Float32Array(count);for(let i=0;i<count;i++)radius[i]=direction(i)[2];for(let i=0;i<count;i++)if(eligible(i)&&!boundary.has(i)&&neighbors[i].size){let sum=0;for(const j of neighbors[i])sum+=radius[j];const r=Math.max(radius[i],radius[i]*.5+sum/neighbors[i].size*.5),[dx,dz]=direction(i);position[i*3]=front.centerX+dx*r;position[i*3+2]=front.centerZ+dz*r;}}
 // Check triangle interiors as well as vertices, and lift shared vertices together.
 const samples=[[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.5,0,.5],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6]];
 for(let pass=0;pass<8;pass++){
  const lift=new Float32Array(count);let worst=0;
  for(let t=0;t<index.length;t+=3){const ids=index.slice(t,t+3);if(!ids.every(eligible))continue;let deficit=0;
   for(const w of samples){const p=[0,1,2].map(a=>ids.reduce((s,v,k)=>s+position[v*3+a]*w[k],0));deficit=Math.max(deficit,front.radial(p[0],p[1],p[2])+margin-Math.hypot(p[0]-front.centerX,p[2]-front.centerZ));}
   if(deficit>.00005){worst=Math.max(worst,deficit);for(const v of ids)lift[v]=Math.max(lift[v],deficit+.0002*unit);}
  }
  if(!worst)break;for(let i=0;i<count;i++)if(lift[i]){const [dx,dz]=direction(i);position[i*3]+=dx*lift[i];position[i*3+2]+=dz*lift[i];}
 }
 const geometry=new api.BufferGeometry();geometry.setAttribute('position',new api.BufferAttribute(new Float32Array(position),3));geometry.setIndex(index);geometry.computeVertexNormals();const normals=geometry.attributes.normal.array.slice();geometry.dispose();
 const prim={...input,uv:uv?new Float32Array(uv):undefined,position:new Float32Array(position),normal:normals,color:new Float32Array(color),joints:new Uint16Array(joints),weights:new Float32Array(weights),maxDist:new Float32Array(maxDist),soft:soft?.map(a=>new Float32Array(a))||null,index:new Uint16Array(index)};
 return {prim,parents,originalCount};
}
export function recolorFitted(fitted,input){
 const color=new Float32Array(fitted.prim.position.length);color.set(input.color);
 fitted.parents.forEach((ids,k)=>{const v=fitted.originalCount+k;for(let a=0;a<3;a++)color[v*3+a]=ids.reduce((s,i)=>s+color[i*3+a],0)/ids.length;});
 return {...fitted.prim,color};
}
export function normalizeHatFit(value){const fit={scale:1,x:0,y:0,z:0,rx:0,ry:0,rz:0};for(const key in fit)if(Number.isFinite(value?.[key]))fit[key]=Math.max(key==='scale'?.4:key.length===2?-90:-.3,Math.min(key==='scale'?2.5:key.length===2?90:.3,value[key]));return fit;}
export function moveHat(parts,body,design,api,builtin=false){
 const fit=normalizeHatFit(design.hatFit),head=body.headFit;if(!head)return parts;
 const pivot=new api.Vector3(head.centerX,head.top-head.height*.1,head.centerZ),rotation=new api.Quaternion().setFromEuler(new api.Euler(fit.rx*Math.PI/180,fit.ry*Math.PI/180,fit.rz*Math.PI/180));
 return parts.map(part=>{
  if(!['hat','veil'].includes(part.kind)&&!part.name.startsWith('cloth_hat'))return part;
  return {...part,prims:part.prims.map(p=>{const position=p.position.slice(),normal=p.normal.slice(),v=new api.Vector3();for(let i=0;i<position.length;i+=3){v.fromArray(position,i);if(builtin)v.x+=head.centerX;v.sub(pivot).multiplyScalar(fit.scale).applyQuaternion(rotation).add(pivot);v.x+=fit.x;v.y+=fit.y;v.z+=fit.z;v.toArray(position,i);v.fromArray(normal,i).applyQuaternion(rotation).toArray(normal,i);}return {...p,position,normal};})};
 });
}
