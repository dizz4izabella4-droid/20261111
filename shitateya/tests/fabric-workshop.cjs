const {chromium}=require('/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});try{
 const page=await browser.newPage({viewport:{width:1400,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5287/shitateya/');await page.waitForFunction(()=>document.querySelector('#progress').hidden&&!document.querySelector('#export').disabled,null,{timeout:120000});
 await page.getByRole('tab',{name:'生地',exact:true}).click();await page.getByRole('button',{name:'凸凹工房で生地を作る'}).click();
 const f=await (await page.locator('#fabric-workshop iframe').elementHandle()).contentFrame();await f.waitForSelector('#info');await f.waitForFunction(()=>document.querySelector('#info')?.textContent.includes('1024×1024')&&document.querySelector('#msg')?.textContent==='');
 await f.locator('#file').setInputFiles('procedural/samples/cloth/source.png');await f.waitForFunction(()=>document.querySelector('#info').textContent.startsWith('source / ')&&document.querySelector('#msg').textContent==='');
 await f.getByRole('button',{name:'この生地を仕立て屋へ追加'}).click();await page.waitForFunction(()=>!document.querySelector('#fabric-workshop').open,{timeout:90000});assert.equal(await page.getByLabel('作成した生地').locator('option').count(),1);
 await page.getByLabel('生地を貼る部位').selectOption('sleeve');await page.getByRole('button',{name:'選んだ部位に生地を貼る',exact:true}).click();await page.waitForTimeout(500);
 await page.getByRole('tab',{name:'上衣',exact:true}).click();await page.getByLabel('胸まわりの余裕').fill('0.02');await page.getByLabel('胸まわりの余裕').dispatchEvent('change');await page.waitForTimeout(500);
 await page.getByRole('tab',{name:'型・素体',exact:true}).click();const download=page.waitForEvent('download');await page.getByRole('button',{name:'型を保存',exact:true}).click();const saved=await download;await saved.saveAs('/tmp/tailor-fabric-design.json');const data=require('/tmp/tailor-fabric-design.json');assert(data.fabric.bindings.sleeve);assert.equal(data.fabric.materials.length,1);
 await page.setViewportSize({width:390,height:844});await page.getByRole('tab',{name:'生地',exact:true}).click();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'/tmp/tailor-fabric-mobile.png'});assert.deepEqual(errors,[]);console.log('PASS workshop, body adjustment, design save, mobile',errors);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
