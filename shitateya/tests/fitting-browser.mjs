import {chromium} from '../_src/node_modules/playwright/index.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
let auto=null;
const out=new URL('./output/body-fit/',import.meta.url);mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1400,height:1000},acceptDownloads:true}),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.stack);});
await page.route('**/assets/accessories.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text())+`\n{const install=window.installShitateyaAccessories;window.installShitateyaAccessories=api=>{window.testAPI=api;const set=api.setParts;api.setParts=fn=>set((...args)=>{const parts=fn(...args);window.testParts=parts;return parts;});const result=install(api);window.testCore=result;return result;};}`});});
const ready=()=>page.waitForFunction(()=>!document.getElementById('export').disabled&&document.getElementById('progress').hidden,null,{timeout:180000});
const upload=async name=>{await page.getByRole('tab',{name:'型・素体',exact:true}).click();await page.locator('#open-body').setInputFiles(new URL(name,out).pathname);await ready();};
const hatBounds=()=>page.evaluate(()=>{const part=window.testParts.find(p=>p.name==='cloth_boushi_hat');const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const p of part.prims)for(let k=0;k<p.position.length;k++) {const a=k%3;min[a]=Math.min(min[a],p.position[k]);max[a]=Math.max(max[a],p.position[k]);}return {min,max,head:window.testAPI.getBody().headFit};});
 const change=async(label,value)=>{await page.getByLabel(label,{exact:true}).fill(String(value));await page.getByLabel(label,{exact:true}).dispatchEvent('change');};
try{
 await page.goto(process.env.TAILOR_URL||'http://127.0.0.1:5197/shitateya/');await ready();
 if(!process.argv.includes('--chest-only')){
 await upload('headless-assembled.glb');await page.getByRole('tab',{name:'帽子',exact:true}).click();await page.getByRole('button',{name:'冒険者帽',exact:true}).click();await ready();
 auto=await hatBounds();assert.equal(auto.head.source,'assembled-head');assert(auto.min[1]>auto.head.top-.08,'hat must sit on actual head, above neck');assert(Math.abs((auto.min[0]+auto.max[0])/2-auto.head.centerX)<.1);
 await page.getByRole('button',{name:'上半身',exact:true}).click();await page.screenshot({path:new URL('assembled-hat.png',out).pathname});
 await change('左右',.03);await change('上下',.02);await change('前後',-.015);const moved=await hatBounds();for(const [a,delta] of [[0,.03],[1,.02],[2,-.015]])assert(Math.abs(moved.min[a]-auto.min[a]-delta)<1e-5);
 await change('傾き（前後）',12);await change('向き',-15);await change('傾き（左右）',8);await change('大きさ',1.1);
 await page.reload();await ready();await page.getByRole('tab',{name:'帽子',exact:true}).click();assert.equal(Number(await page.getByLabel('上下',{exact:true}).inputValue()),.02);assert.equal(Number(await page.getByLabel('向き',{exact:true}).inputValue()),-15);
 // Reload restores the design; open the same body to restore its geometry too.
 await upload('headless-assembled.glb');await page.getByRole('tab',{name:'帽子',exact:true}).click();await page.getByRole('button',{name:'頭の上へ自動配置',exact:true}).click();await ready();const reset=await hatBounds();for(let a=0;a<3;a++)assert(Math.abs(reset.min[a]-auto.min[a])<1e-5);
 // Built-in hats get the same automatic measurement and manual placement controls.
 await page.getByLabel('素材の作成元').selectOption('tailor');await ready();assert(await page.getByLabel('左右',{exact:true}).isVisible());const built=await page.evaluate(()=>{const p=window.testParts.find(p=>p.name==='cloth_hat');return Math.max(...p.prims[0].position.filter((_,i)=>i%3===1));});assert(built>auto.head.top);
 await upload('root-transformed.glb');const matrix=await page.evaluate(()=>{const body=window.testAPI.getBody();return window.testAPI.bodyMeshes().find(m=>m.name===body.g.js.nodes[body.nodeIndex].name).matrixWorld.elements;});for(let i=0;i<16;i++)assert(Math.abs(matrix[i]-(i%5===0?1:0))<1e-5);
 console.log('PASS assembled/headless/transformed head, manual XYZ and rotations, persistence, reset, built-in hat, transformed scene normalization');
 }
 await upload('large-chest.glb');await page.getByRole('tab',{name:'上衣',exact:true}).click();await change('胸まわりの余裕',.018);await ready();
 const check=await page.evaluate(()=>{const body=window.testAPI.getBody(),front=window.testCore.createChestEnvelope(body);let deficit=-Infinity,checked=0,worst=null;for(const part of window.testParts.filter(p=>['top','vest','tabard'].includes(p.kind)))for(const prim of part.prims)for(let t=0;t<prim.index.length;t+=3){const ids=Array.from(prim.index.subarray(t,t+3)),p=[0,1,2].map(a=>ids.reduce((s,i)=>s+prim.position[i*3+a],0)/3);if(p[1]>body.J.spine[1]&&p[1]<body.J.neck[1]&&p[2]>body.J.spine[2]){const z=front.radial(p[0],p[1],p[2]),radius=Math.hypot(p[0]-front.centerX,p[2]-front.centerZ);if(Number.isFinite(z)){if(z+.018-radius>deficit){deficit=z+.018-radius;worst={name:part.name,p,z,vertices:ids.map(i=>Array.from(prim.position.subarray(i*3,i*3+3)))};}checked++;}}}return {deficit,checked,worst};});console.log('CHEST',JSON.stringify(check));await page.screenshot({path:new URL('chest-debug.png',out).pathname});assert(check.checked>100);assert(check.deficit<.001,JSON.stringify(check));
 await page.getByRole('button',{name:'上半身',exact:true}).click();await page.getByRole('button',{name:'横',exact:true}).click();await page.screenshot({path:new URL('large-chest-side.png',out).pathname});
 const downloaded=page.waitForEvent('download',{timeout:240000});await page.locator('#export').click();const download=await downloaded;await download.saveAs(new URL('fitted-character.glb',out).pathname);
 const bytes=readFileSync(new URL('fitted-character.glb',out)),n=bytes.readUInt32LE(12),g=JSON.parse(bytes.subarray(20,20+n));assert(g.nodes.some(n=>n.name==='Head'));const clothes=g.nodes.filter(n=>n.name?.startsWith('cloth_')&&n.mesh!==undefined);assert(clothes.length);assert(clothes.every(n=>n.skin===0&&n.matrix?.length===16));
 await page.getByRole('combobox',{name:'ポーズ'}).selectOption('歩く');await page.waitForTimeout(500);assert.deepEqual(errors,[]);
 console.log('PASS large chest triangle clearance, manual room, exported head and skin transforms, walking preview',check);
 writeFileSync(new URL('browser-results.json',out),JSON.stringify({ok:true,auto,check,errors},null,2));
}finally{await browser.close();}
