const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.PROPERTY_URL||'http://127.0.0.1:8137',artifacts=process.env.PROPERTY_ARTIFACTS||'/tmp/property-samples-test';
(async()=>{
 await fs.mkdir(artifacts,{recursive:true});
 const type=process.env.PROPERTY_WEBKIT?webkit:chromium;
 const browser=await type.launch({headless:true,executablePath:process.env.PROPERTY_WEBKIT?process.env.WEBKIT_PATH:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try{
  const page=await browser.newPage(process.env.PROPERTY_WEBKIT?{...devices['iPhone 13'],acceptDownloads:true}:{viewport:{width:1440,height:1000},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/procedural/');await page.waitForFunction(()=>window.propertyWorkshop);
  const catalog=await page.evaluate(()=>window.PROPERTY_TEXTURE_SAMPLES);assert.equal(catalog.length,16);
  assert.equal(await page.locator('#property-samples button').count(),16);
  const loadedBefore=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>/\/(albedo|normal|orm)\.png/.test(r.name)).length);assert.equal(loadedBefore,0);
  for(const sample of catalog){
   await page.locator('[data-sample-id="'+sample.id+'"]').click();await page.waitForFunction(id=>document.querySelector('#material-list').value==='sample-'+id&&!document.querySelector('#apply-all').disabled,sample.id);
   await page.locator('#apply-all').click();
   assert(await page.evaluate(()=>root.children.every(m=>m.material.map&&m.material.normalMap&&m.material.aoMap)));
   const metadata=JSON.parse(await fs.readFile(path.join(__dirname,'../samples',sample.id,'material.json')));assert.equal(metadata.normal.format,'OpenGL');assert.equal(metadata.resolution.width,512);
   for(const k of ['albedo','normal','orm']){const png=await fs.readFile(path.join(__dirname,'../samples',sample.id,metadata.maps[k]));assert.equal(png.readUInt32BE(16),metadata.resolution.width);assert.equal(png.readUInt32BE(20),metadata.resolution.height);}
  }
  console.log('16 samples loaded and applied');
  await page.locator('[data-sample-id="ivy"]').click();assert.equal(await page.locator('#material-list option').count(),16);
  await page.locator('#edit-sample').click();const frame=await (await page.locator('#texture-workshop').elementHandle()).contentFrame();await frame.waitForURL(/deboko/);
  await frame.waitForFunction(()=>document.querySelector('#info')?.textContent.startsWith('蔦の葉 / ')&&document.querySelector('#msg')?.textContent==='',null,{timeout:90000});
  assert.equal(await frame.locator('#texture-samples button').count(),16);
  await frame.locator('#strength').fill('12');await frame.locator('#strength').dispatchEvent('input');await page.waitForTimeout(250);
  await frame.waitForFunction(()=>document.querySelector('#msg').textContent==='');
  await frame.locator('#send-property').click();await page.waitForFunction(()=>!document.querySelector('#workshop-dialog').open,{timeout:90000});
  assert.equal(await page.locator('#material-list option').count(),17);
  await page.locator('#apply-all').click();
  const download=page.waitForEvent('download');await page.locator('#save-project').click();const data=await download;const saved=path.join(artifacts,'samples-project.json');await data.saveAs(saved);const project=JSON.parse(await fs.readFile(saved));assert.equal(project.materials.length,17);assert.equal(project.materials.at(-1).sampleId,'ivy');assert.equal(project.materials.at(-1).metadata.normal.strength,12);
  await page.locator('#project-file').setInputFiles(saved);await page.waitForFunction(()=>document.querySelector('#material-state').textContent.includes('読み込みました'));
  await page.locator('#material-list').selectOption('sample-metal-rust');await page.locator('#apply-all').click();
  await page.locator('#cv').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(artifacts,'samples.png'),fullPage:true});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
  const provenance=JSON.parse(await fs.readFile(path.join(__dirname,'../samples/sources.json')));
  for(const sample of catalog){const source=await fs.readFile(path.join(__dirname,'../samples',sample.source));assert.equal(crypto.createHash('sha256').update(source).digest('hex'),provenance.find(x=>x.id===sample.id).sha256);}
  console.log(JSON.stringify({browser:process.env.PROPERTY_WEBKIT?'webkit mobile':'chromium',samples:16,editedSample:'ivy',restoredMaterials:17,errors,artifacts}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
