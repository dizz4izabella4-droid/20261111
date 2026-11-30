const {chromium,devices}=require('/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});try{
 const p=await b.newPage({viewport:{width:1400,height:1000},deviceScaleFactor:2,acceptDownloads:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const ready=()=>p.waitForFunction(()=>document.querySelector('#progress').hidden&&!document.querySelector('#export').disabled,null,{timeout:180000});
 const start=Date.now();await p.goto(process.env.TAILOR_URL||'http://127.0.0.1:5287/shitateya/');await ready();const simpleMs=Date.now()-start;assert.equal(await p.getByLabel('表示の軽さ').inputValue(),'simple');
 const simpleStatus=await p.locator('#status').textContent();assert(simpleStatus.startsWith('簡易表示'));const simpleTriangles=Number(simpleStatus.match(/[\d,]+/)[0].replaceAll(',',''));
 assert(await p.locator('#viewport canvas').evaluate(c=>c.width<=c.clientWidth+1));
 await p.getByLabel('表示の軽さ').selectOption('normal');await ready();const normalStatus=await p.locator('#status').textContent();assert(normalStatus.startsWith('通常表示'));const normalTriangles=Number(normalStatus.match(/[\d,]+/)[0].replaceAll(',',''));assert(simpleTriangles<normalTriangles*.5);
 await p.getByLabel('表示の軽さ').selectOption('simple');await ready();
 const download=p.waitForEvent('download',{timeout:180000});await p.locator('#export').click();const file=await download;await file.saveAs('/tmp/tailor-simple-export.glb');const bytes=fs.readFileSync('/tmp/tailor-simple-export.glb'),g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));assert.equal(await p.getByLabel('表示の軽さ').inputValue(),'fine');let triangles=0;for(const n of g.nodes)if(n.name?.startsWith('cloth_')&&n.mesh!==undefined)for(const prim of g.meshes[n.mesh].primitives)triangles+=g.accessors[prim.indices].count/3;assert(triangles>simpleTriangles*2);
 await p.getByLabel('表示の軽さ').selectOption('simple');await ready();await p.reload();await ready();assert.equal(await p.getByLabel('表示の軽さ').inputValue(),'simple');
 const mobile=await b.newPage({...devices['iPhone 13']});mobile.on('pageerror',e=>errors.push(e.message));await mobile.goto(process.env.TAILOR_URL||'http://127.0.0.1:5287/shitateya/');await mobile.waitForFunction(()=>document.querySelector('#progress').hidden&&!document.querySelector('#export').disabled,null,{timeout:180000});assert.equal(await mobile.getByLabel('表示の軽さ').inputValue(),'simple');assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await mobile.screenshot({path:'/tmp/tailor-simple-mobile.png'});assert.deepEqual(errors,[]);
 console.log(JSON.stringify({simpleMs,simpleTriangles,normalTriangles,exportTriangles:triangles,mobileDefault:'simple',errors}));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1)});
