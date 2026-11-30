import * as THREE from '../_src/node_modules/three/build/three.module.js';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {analyzeBody} from '../_src/body-analysis.js';
import {createChestEnvelope} from '../_src/surface.js';
import {fitChestPrimitive,normalizeHatFit} from '../_src/garment-fit.js';
import {parseGLB,packGLB,readAccessor,api} from './glb-utils.mjs';
export const out=new URL('./output/body-fit/',import.meta.url);mkdirSync(out,{recursive:true});
const path=process.env.ASSEMBLED_GLB||process.argv[2];if(!path)throw Error('Specify ASSEMBLED_GLB or a combined character GLB path.');
const bytes=readFileSync(path),body=analyzeBody(bytes,api);
assert.equal(body.headFit.source,'assembled-head');assert(body.headFit.top>body.J.head[1]+.1);assert(body.headFit.height>.1);assert(body.headFit.radiusX>.03);assert(body.headFit.radiusZ>.03);
writeFileSync(new URL('assembled.glb',out),bytes);
const wrapped=parseGLB(bytes),root=wrapped.js.nodes.length,roots=wrapped.js.scenes[wrapped.js.scene||0].nodes;wrapped.js.nodes.push({name:'WholeCharacter',children:roots,translation:[.4,.2,-.15],rotation:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),.3).toArray(),scale:[1.3,1.3,1.3]});wrapped.js.scenes[wrapped.js.scene||0].nodes=[root];const transformed=packGLB(wrapped),measuredWrapped=analyzeBody(transformed,api);assert(Math.abs(measuredWrapped.headFit.top-body.headFit.top)<1e-5);writeFileSync(new URL('root-transformed.glb',out),transformed);

// Independently measure the transformed Head mesh; comparing raw POSITION used to fail here.
const g=parseGLB(bytes),headIndex=g.js.nodes.findIndex(n=>n.name==='Head');assert(headIndex>=0);
const parents=new Map();g.js.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parents.set(c,i)));
function world(i){const n=g.js.nodes[i],m=n.matrix?new THREE.Matrix4().fromArray(n.matrix):new THREE.Matrix4().compose(new THREE.Vector3(...n.translation||[0,0,0]),new THREE.Quaternion(...n.rotation||[0,0,0,1]),new THREE.Vector3(...n.scale||[1,1,1]));return parents.has(i)?world(parents.get(i)).multiply(m):m;}
const transform=world(body.nodeIndex).invert().multiply(world(headIndex)),position=readAccessor(g,g.js.meshes[g.js.nodes[headIndex].mesh].primitives[0].attributes.POSITION);let measured=-Infinity;for(let k=0;k<position.length;k+=3)measured=Math.max(measured,new THREE.Vector3().fromArray(position,k).applyMatrix4(transform).y);assert(Math.abs(measured-body.headFit.top)<1e-6);
// Enlarge the chest while keeping the same bones and assembled head.
const headless=parseGLB(bytes),bodyNode=headless.js.nodes[body.nodeIndex];
for(const prim of headless.js.meshes[bodyNode.mesh].primitives){const a=headless.js.accessors[prim.attributes.POSITION],bv=headless.js.bufferViews[a.bufferView],off=(bv.byteOffset||0)+(a.byteOffset||0),stride=bv.byteStride||12,view=new DataView(headless.bin.buffer),j=readAccessor(headless,prim.attributes.JOINTS_0),w=readAccessor(headless,prim.attributes.WEIGHTS_0);for(let i=0;i<a.count;i++){let strongest=0;for(let k=1;k<4;k++)if(w[i*4+k]>w[i*4+strongest])strongest=k;if(body.names[j[i*4+strongest]]==='head')view.setFloat32(off+i*stride+4,body.J.head[1]-.02,true);}}
const faceRoot=headless.js.nodes.find(n=>n.extras?.partsStudio?.attachedToBone==='head'&&n.extras?.partType==='face');assert(faceRoot);faceRoot.translation[0]+=.075;faceRoot.translation[1]+=.06;faceRoot.scale=faceRoot.scale.map(s=>s*1.15);
writeFileSync(new URL('headless-assembled.glb',out),packGLB(headless));
const node=g.js.nodes[body.nodeIndex];
for(const prim of g.js.meshes[node.mesh].primitives){const a=g.js.accessors[prim.attributes.POSITION],v=g.js.bufferViews[a.bufferView],view=new DataView(g.bin.buffer),offset=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||12;for(let i=0;i<a.count;i++){const off=offset+i*stride,x=view.getFloat32(off,true),y=view.getFloat32(off+4,true),z=view.getFloat32(off+8,true);if(z>.025&&y>body.J.spine[1]&&y<body.J.neck[1]){const dx=(Math.abs(x)-.085)/.085,dy=(y-1.13)/.07;view.setFloat32(off+8,z+.3*Math.exp(-dx*dx-dy*dy)*Math.min(1,(z-.025)/.025),true);}}}
const enlarged=packGLB(g),large=analyzeBody(enlarged,api);writeFileSync(new URL('large-chest.glb',out),enlarged);assert(large.zmax>body.zmax+.15);
const front=createChestEnvelope(large),vertices=large.torsoTriangles.flatMap(t=>t.points.flat()),geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(vertices,3)),mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mesh.updateMatrixWorld();const ray=new THREE.Raycaster();
for(const [x,y] of [[.085,1.13],[-.085,1.13],[.04,1.16]]){ray.set(new THREE.Vector3(x,y,2),new THREE.Vector3(0,0,-1));const hits=ray.intersectObject(mesh);assert(hits.length);const expected=hits[0].point.z;assert(front(x,y)>=expected-1e-6);assert(front(x,y)<expected+.05);}
for(const y of [1.08,1.13,1.19])for(let step=0;step<12;step++){const angle=step/12*Math.PI*2,direction=new THREE.Vector3(Math.sin(angle),0,Math.cos(angle)),origin=new THREE.Vector3(front.centerX,y,front.centerZ).addScaledVector(direction,2);ray.set(origin,direction.clone().negate());const hit=ray.intersectObject(mesh)[0];assert(hit);const expected=2-hit.distance,actual=front.radial(front.centerX+direction.x,y,front.centerZ+direction.z);assert(actual>=expected-1e-5);assert(actual<expected+.05);}
// A deliberately sparse shirt cutting straight through the enlarged chest.
const p=new Float32Array([-.22,1.02,.14,.22,1.02,.14,.22,1.25,.14,-.22,1.25,.14]),count=4,joints=new Uint16Array(count*4),weights=new Float32Array(count*4);for(let i=0;i<count;i++){joints[i*4]=large.names.indexOf('chest');weights[i*4]=1;}
const input={position:p,normal:new Float32Array(12),color:new Float32Array(12).fill(.5),joints,weights,maxDist:new Float32Array(4),soft:null,index:new Uint16Array([0,1,2,0,2,3]),mat:'cloth_double'};
const originalPositions=Array.from(input.position),fitted=fitChestPrimitive(input,large,front,.012,api).prim;assert(fitted.position.length>input.position.length);assert.deepEqual(Array.from(input.position),originalPositions);let worst=0,samples=0;
for(let t=0;t<fitted.index.length;t+=3){const ids=Array.from(fitted.index.subarray(t,t+3));for(const w of [[1/3,1/3,1/3],[.5,.5,0],[.2,.6,.2]]){const q=[0,1,2].map(a=>ids.reduce((s,i,k)=>s+fitted.position[i*3+a]*w[k],0));const direction=new THREE.Vector3(q[0]-front.centerX,0,q[2]-front.centerZ).normalize();ray.set(new THREE.Vector3(front.centerX,q[1],front.centerZ).addScaledVector(direction,2),direction.clone().negate());const hits=ray.intersectObject(mesh);if(hits.length){worst=Math.max(worst,2-hits[0].distance+.012-Math.hypot(q[0]-front.centerX,q[2]-front.centerZ));samples++;}}}
assert(worst<.001,'triangle interior chest penetration: '+worst);assert(Math.max(...fitted.index)<65535);assert.equal(normalizeHatFit({x:99,scale:-1}).x,.3);
console.log(JSON.stringify({ok:true,head:body.headFit,largeChestZ:large.zmax,refinedVertices:fitted.position.length/3,independentRaySamples:samples,worstPenetration:worst},null,2));
