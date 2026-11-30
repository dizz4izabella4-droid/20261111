const {chromium,devices}=require('/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});try{
 const page=await browser.newPage({viewport:{width:1400,height:1000},acceptDownloads:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.workerInputs=[];const Base=Worker;window.Worker=class extends Base{postMessage(d,...args){workerInputs.push({type:d.type,job:d.job,known:d.known});return super.postMessage(d,...args);}};});
 await page.route('**/assets/accessories.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text())+'\n{const install=window.installShitateyaAccessories;window.installShitateyaAccessories=api=>{window.testAPI=api;window.visibleStages=[];const set=api.setBodyReader;api.setBodyReader=fn=>set(bytes=>{window.bodyReads=(window.bodyReads||0)+1;return fn(bytes);});const result=install(api);api.afterRefresh(()=>{visibleStages.push({busy:!document.querySelector("#progress").hidden,parts:api.getParts().map(p=>p.name)});});return result;};}'});});
 const ready=()=>page.waitForFunction(()=>document.querySelector('#progress').hidden&&!document.querySelector('#export').disabled,null,{timeout:180000});
 await page.goto(process.env.TAILOR_URL||'http://127.0.0.1:5287/shitateya/');await ready();
 const stages=await page.evaluate(()=>visibleStages.map(s=>s.parts.length));assert(stages.length>1);assert(stages[0]<stages.at(-1));assert(await page.evaluate(()=>visibleStages.some(s=>s.busy&&s.parts.length>0)));
 await page.evaluate(()=>{window.bodyRef=testAPI.getBody();window.meshRef=testAPI.bodyMeshes()[0];});
 const html=await (await page.request.get(process.env.TAILOR_URL||'http://127.0.0.1:5287/shitateya/')).text();const body=Buffer.from(html.match(/id="body-b64">([^<]+)/)[1].trim(),'base64');
 await page.locator('#open-body').setInputFiles({name:'same-body.glb',mimeType:'model/gltf-binary',buffer:body});await ready();assert(await page.evaluate(()=>bodyReads===1&&testAPI.getBody()===bodyRef&&testAPI.bodyMeshes()[0]===meshRef));assert.equal(await page.evaluate(()=>workerInputs.filter(i=>i.type==='body').length),1);
 await page.getByRole('button',{name:'魔術師',exact:true}).click();await ready();assert(await page.evaluate(()=>bodyReads===1&&testAPI.bodyMeshes()[0]===meshRef));
 await page.evaluate(()=>{window.oldMeshData=new Map(testAPI.garmentMeshes().map(m=>[m.userData.tailorKey,{mesh:m,geometry:m.geometry}]));});
 await page.getByRole('tab',{name:'帽子',exact:true}).click();await page.getByRole('button',{name:'冒険者帽',exact:true}).click();await ready();

 assert(await page.evaluate(()=>testAPI.garmentMeshes().filter(m=>['cloth_top','cloth_skirt','cloth_sleeve_l'].includes(m.name)).every(m=>oldMeshData.get(m.userData.tailorKey)?.mesh===m&&oldMeshData.get(m.userData.tailorKey)?.geometry===m.geometry)));
 assert(await page.evaluate(()=>workerInputs.filter(i=>i.type==='run').at(-1).known.top));
 await page.getByRole('tab',{name:'型・素体',exact:true}).click();await page.getByRole('button',{name:'旅の巫女',exact:true}).click();await page.getByRole('button',{name:'魔女',exact:true}).click();await ready();assert.equal(await page.locator('#name').inputValue(),'魔女');assert(await page.evaluate(()=>testAPI.getDesign().name==='魔女'));
 const promise=page.waitForEvent('download',{timeout:180000});await page.locator('#export').click();const saved=await promise;await saved.saveAs('/tmp/tailor-progressive.glb');const bytes=fs.readFileSync('/tmp/tailor-progressive.glb'),g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));assert(g.nodes.some(n=>n.name==='cloth_top'));assert(g.nodes.some(n=>n.name==='cloth_skirt'));assert.equal(await page.getByLabel('表示の軽さ').inputValue(),'fine');
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await page.screenshot({path:'/tmp/tailor-progressive-mobile.png'});
 console.log(JSON.stringify({stages,bodyReads:await page.evaluate(()=>bodyReads),bodyMessages:await page.evaluate(()=>workerInputs.filter(i=>i.type==='body').length),cachedUnchangedGarments:true,latestDesign:'魔女',exportNodes:g.nodes.length,errors}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
