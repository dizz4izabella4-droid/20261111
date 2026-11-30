import * as THREE from '../_src/node_modules/three/build/three.module.js';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from '../_src/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {analyzeBody} from '../_src/body-analysis.js';
import {createChestEnvelope} from '../_src/surface.js';
import {api,parseGLB,readAccessor} from './glb-utils.mjs';
const file=process.env.USER_BODY_GLB||process.argv[2];if(!file)throw Error('Specify USER_BODY_GLB or a torso GLB path.');
const bytes=readFileSync(file),body=analyzeBody(bytes,api),out=new URL('./output/user-body/',import.meta.url);mkdirSync(out,{recursive:true});
console.log('BODY',JSON.stringify({vertices:body.count,bones:body.names.length,neck:body.J.neck,headBone:body.J.head,headSource:body.headFit.source,front:body.zmax}));
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1400,height:1000},acceptDownloads:true}),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack);});
await page.route('**/assets/accessories.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text())+`\n{const install=window.installShitateyaAccessories;window.installShitateyaAccessories=api=>{window.testAPI=api;const set=api.setParts;api.setParts=fn=>set((...args)=>{const parts=fn(...args);window.testParts=parts;return parts;});const result=install(api);window.testCore=result;return result;};}`});});
const ready=()=>page.waitForFunction(()=>!document.getElementById('export').disabled&&document.getElementById('progress').hidden,null,{timeout:180000});
try{
 await page.goto(process.env.TAILOR_URL||'http://127.0.0.1:5197/shitateya/');await ready();await page.locator('#open-body').setInputFiles(file);await ready();
 // A short sleeve and no cape make the actual torso/garment fit visible from the side.
 await page.getByRole('tab',{name:'型・素体',exact:true}).click();await page.getByRole('button',{name:'町娘',exact:true}).click();await ready();
 await page.getByRole('tab',{name:'上衣',exact:true}).click();await page.getByRole('button',{name:'上半身',exact:true}).click();await page.getByRole('button',{name:'斜め',exact:true}).click();await page.screenshot({path:new URL('actual-torso-fit.png',out).pathname});
 const diagnostic=await page.evaluate(()=>{const bounds=positions=>{const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let k=0;k<positions.length;k++){min[k%3]=Math.min(min[k%3],positions[k]);max[k%3]=Math.max(max[k%3],positions[k]);}return {min,max};};const body=window.testAPI.getBody();return {bodyJ:body.J,headFit:body.headFit,parts:window.testParts.map(p=>({name:p.name,...bounds(p.prims.flatMap(q=>Array.from(q.position)))}))};});writeFileSync(new URL('diagnostic.json',out),JSON.stringify(diagnostic,null,2));const topBounds=diagnostic.parts.find(p=>p.name==='cloth_top');assert(topBounds.max[0]-topBounds.min[0]<.7,'wide collar exploded');assert(topBounds.max[2]-topBounds.min[2]<.7,'open-neck SDF must not stretch the collar');console.log('PASS measured neck and bounded collar',topBounds);
 const input=page.getByLabel('胸まわりの余裕',{exact:true});await input.fill('.018');await input.dispatchEvent('change');await ready();
 const sampled=await page.evaluate(()=>{const body=window.testAPI.getBody(),parts=window.testParts.filter(p=>p.kind==='top');return {layerParts:window.testParts.filter(p=>p.kind==='tabard'&&!p.name.endsWith('back')).map(p=>({prims:p.prims.map(q=>({position:Array.from(q.position),index:Array.from(q.index)}))})),bodyCount:body.count,parts:parts.map(p=>({name:p.name,prims:p.prims.map(q=>({position:Array.from(q.position),index:Array.from(q.index)}))})),saved:window.testAPI.getDesign().top.clearance};});
 assert.equal(sampled.bodyCount,body.count);assert.equal(sampled.saved,.018);
 // Independent Three.js raycasts against this file's real torso surface.
 const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(body.torsoTriangles.flatMap(t=>t.points.flat()),3)),mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mesh.updateMatrixWorld();const ray=new THREE.Raycaster();let checked=0,worst=-Infinity;
 const candidates=[];for(const part of sampled.parts)for(const p of part.prims)for(let t=0;t<p.index.length;t+=3){const ids=p.index.slice(t,t+3),q=[0,1,2].map(a=>ids.reduce((s,i)=>s+p.position[i*3+a],0)/3);if(q[1]>body.J.spine[1]+.01&&q[1]<body.J.neck[1]-.01)candidates.push(q);}
 for(let k=0;k<candidates.length;k+=Math.max(1,Math.floor(candidates.length/1500))){const q=candidates[k],dx=q[0]-body.J.spine[0],dz=q[2]-body.J.spine[2],r=Math.hypot(dx,dz),dir=new THREE.Vector3(dx/r,0,dz/r);ray.set(new THREE.Vector3(body.J.spine[0],q[1],body.J.spine[2]).addScaledVector(dir,2),dir.clone().negate());const hits=ray.intersectObject(mesh);if(hits.length){checked++;worst=Math.max(worst,2-hits[0].distance+.018-r);}}
 assert(checked>100);assert(worst<.001,'torso penetrates shirt: '+worst);
 const shirtMesh=new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(sampled.parts.flatMap(p=>p.prims.flatMap(q=>q.index.flatMap(i=>q.position.slice(i*3,i*3+3)))),3)),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));shirtMesh.updateMatrixWorld();let layers=0,layerWorst=-Infinity;
 for(const part of sampled.layerParts)for(const p of part.prims)for(let t=0;t<p.index.length;t+=9){const ids=p.index.slice(t,t+3);if(ids.length<3)continue;const q=[0,1,2].map(a=>ids.reduce((s,i)=>s+p.position[i*3+a],0)/3);if(q[1]<=body.J.spine[1]+.015||q[1]>=body.J.neck[1]-.015)continue;const dx=q[0]-body.J.spine[0],dz=q[2]-body.J.spine[2],r=Math.hypot(dx,dz),dir=new THREE.Vector3(dx/r,0,dz/r);ray.set(new THREE.Vector3(body.J.spine[0],q[1],body.J.spine[2]).addScaledVector(dir,2),dir.clone().negate());const hit=ray.intersectObject(shirtMesh)[0];if(hit){layers++;layerWorst=Math.max(layerWorst,2-hit.distance+.002-r);}}
 assert(layers>20);assert(layerWorst<.001,'tabard intersects fitted shirt: '+layerWorst);console.log('PASS ordered garment layers',{layers,layerWorst});

 await page.getByRole('button',{name:'横',exact:true}).click();await page.screenshot({path:new URL('actual-torso-side.png',out).pathname});
 const downloadP=page.waitForEvent('download',{timeout:240000});await page.locator('#export').click();const download=await downloadP,fileOut=new URL('fitted.glb',out);await download.saveAs(fileOut.pathname);const glb=parseGLB(readFileSync(fileOut));assert(glb.js.images?.length===parseGLB(bytes).js.images.length);assert(glb.js.nodes.some(n=>n.name==='cloth_top'));assert.deepEqual(errors,[]);
 // Check finite data and preserved UV/image attributes in the original body.
 const main=glb.js.nodes[body.nodeIndex];assert(glb.js.meshes[main.mesh].primitives[0].attributes.TEXCOORD_0!==undefined);for(const node of glb.js.nodes.filter(n=>n.mesh!==undefined&&n.name?.startsWith('cloth_')))for(const p of glb.js.meshes[node.mesh].primitives)assert(Array.from(readAccessor(glb,p.attributes.POSITION)).every(Number.isFinite));
 await page.reload();await ready();await page.getByRole('tab',{name:'上衣',exact:true}).click();assert.equal(Number(await page.getByLabel('胸まわりの余裕').inputValue()),.018);
 const result={ok:true,bodyVertices:body.count,independentRaySamples:checked,worstPenetration:worst,layerSamples:layers,layerWorstPenetration:layerWorst,preservedUVAndImage:true,errors};writeFileSync(new URL('results.json',out),JSON.stringify(result,null,2));console.log('PASS actual supplied torso',result);
}finally{await browser.close();}
