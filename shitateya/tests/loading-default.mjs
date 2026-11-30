import {chromium} from '../_src/node_modules/playwright/index.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const bodyFile=process.env.USER_BODY_GLB||process.argv[2];if(!bodyFile)throw Error('Specify USER_BODY_GLB to verify the embedded standard model.');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),embedded=Buffer.from(html.match(/id="body-b64">([\s\S]*?)<\/script>/)[1].trim(),'base64'),body=readFileSync(bodyFile);
assert.equal(createHash('sha256').update(embedded).digest('hex'),createHash('sha256').update(body).digest('hex'));assert(!html.includes('内蔵の女性素体'));
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1400,height:1000},acceptDownloads:true}),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.stack);});
const out=new URL('./output/loading-default/',import.meta.url);mkdirSync(out,{recursive:true});
await page.addInitScript(()=>{
 window.progressHistory=[];window.observedBody=null;
 const observe=()=>{const p=document.getElementById('progress'),bar=p?.querySelector('[role="progressbar"]');if(p&&bar){const entry={hidden:p.hidden,value:Number(bar.getAttribute('aria-valuenow')),text:p.innerText,busy:document.getElementById('viewport').getAttribute('aria-busy')};const last=window.progressHistory.at(-1);if(JSON.stringify(last)!==JSON.stringify(entry))window.progressHistory.push(entry);}};
 new MutationObserver(observe).observe(document,{subtree:true,childList:true,attributes:true,characterData:true});
});
await page.route('**/assets/accessories.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text())+`\n{const install=window.installShitateyaAccessories;window.installShitateyaAccessories=api=>{window.loadingTestApi=api;return install(api);};}`});});
const ready=()=>page.waitForFunction(()=>!document.getElementById('export').disabled&&document.getElementById('progress').hidden,null,{timeout:180000});
try{
 await page.goto(process.env.TAILOR_URL||'http://127.0.0.1:5197/shitateya/',{waitUntil:'domcontentloaded'});
 await page.locator('#progress').waitFor({state:'visible'});assert.match(await page.locator('#progress').innerText(),/読み込み中/);assert.equal(await page.locator('#viewport').getAttribute('aria-busy'),'true');
 await page.screenshot({path:new URL('desktop-loading.png',out).pathname});await ready();
 let model=await page.evaluate(()=>{const b=window.loadingTestApi.getBody();return {count:b.count,bones:b.names.length,images:b.g.js.images?.length,positions:b.P.slice(0,9)};});assert.equal(model.count,5342);assert.equal(model.bones,59);assert.equal(model.images,1);
 let history=await page.evaluate(()=>window.progressHistory);assert(history.some(p=>p.value>=15&&p.value<=80&&!p.hidden));assert(history.some(p=>p.value===85&&!p.hidden&&/体型に合わせています/.test(p.text)));assert(history.some(p=>p.value===100&&!p.hidden));assert(history.filter(p=>!p.hidden).every(p=>p.busy==='true'));assert.equal(await page.locator('#viewport').getAttribute('aria-busy'),'false');
 await page.screenshot({path:new URL('standard-body.png',out).pathname});console.log('PASS exact standard torso, texture, complete loading stages, hidden only after fitting');
 if(!process.argv.includes('--switch-only')){
 // A new clothing calculation must show the bar immediately and retain it during final fitting.
 await page.getByRole('tab',{name:'型・素体',exact:true}).click();await page.getByRole('button',{name:'町娘',exact:true}).click();await page.locator('#progress').waitFor({state:'visible'});await ready();
 // Finish and export use the same loading indicator and still produce the real torso.
 const downloadP=page.waitForEvent('download',{timeout:240000});await page.locator('#export').click();await page.locator('#progress').waitFor({state:'visible'});const download=await downloadP;await download.saveAs(new URL('outfit.glb',out).pathname);await ready();
 assert((await page.evaluate(()=>window.progressHistory)).some(p=>/GLBを書き出しています/.test(p.text)));
 // An invalid upload clears the indicator and leaves the existing standard model usable.
 await page.locator('#open-body').setInputFiles({name:'invalid.glb',mimeType:'model/gltf-binary',buffer:Buffer.from('invalid')});await page.waitForFunction(()=>document.getElementById('progress').hidden&&document.getElementById('status').classList.contains('warn'));assert.equal(await page.locator('#viewport').getAttribute('aria-busy'),'false');
 await page.getByRole('button',{name:'旅の巫女',exact:true}).click();await ready();
 }
 // Open a different existing fixture, then restore the new standard through its visible button.
 const other=new URL('./output/body-fit/assembled.glb',import.meta.url);await page.locator('#open-body').setInputFiles(other.pathname);await page.getByRole('button',{name:'町娘',exact:true}).click();await ready();assert((await page.evaluate(()=>window.loadingTestApi.getBody().g.js.meshes.length))>1);
 await page.getByRole('button',{name:'標準の胴体',exact:true}).click();await ready();assert.equal(await page.evaluate(()=>window.loadingTestApi.getBody().count),5342);
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'町娘',exact:true}).click();await page.locator('#progress').waitFor({state:'visible'});const rect=await page.locator('#progress').boundingBox();assert(rect.x>=0&&rect.x+rect.width<=390&&rect.y>=0&&rect.y+rect.height<=844);await page.screenshot({path:new URL('mobile-loading.png',out).pathname});await ready();
 assert.deepEqual(errors,[]);history=await page.evaluate(()=>window.progressHistory);writeFileSync(new URL('results.json',out),JSON.stringify({ok:true,standardHash:createHash('sha256').update(body).digest('hex'),model,checks:['startup','clothing-change','final-fitting','export','invalid-upload','restore-standard','mobile'],errors,history},null,2));console.log('PASS outfit changes, export, failed upload recovery, standard reset, mobile loading bar, no errors');
}finally{await browser.close();}
