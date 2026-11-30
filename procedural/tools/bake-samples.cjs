// 既存の工房で一度だけサンプルのPBRを作る。入力が同じなら成果物を再利用。
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),samples=path.join(root,'samples'),base=process.env.PROPERTY_URL||'http://127.0.0.1:8137';
const hash=buffer=>crypto.createHash('sha256').update(buffer).digest('hex');
(async()=>{
 const ctx={window:{}};vm.runInNewContext(await fs.readFile(path.join(samples,'catalog.js'),'utf8'),ctx);const catalog=ctx.window.PROPERTY_TEXTURE_SAMPLES;
 const pipeline=hash(await fs.readFile(path.join(root,'../deboko/index.html')));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try{
  const page=await browser.newPage();page.on('pageerror',e=>{throw e;});
  await page.addInitScript(()=>{
   window.samplePackets=[];
   addEventListener('message',async e=>{
    if(e.source!==document.querySelector('#texture-workshop')?.contentWindow||e.data?.type!=='property-material')return;
    e.stopImmediatePropagation();
    const dataURL=b=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(b);});
    const packet={...e.data,maps:{}};for(const [k,blob] of Object.entries(e.data.maps))packet.maps[k]=await dataURL(blob);window.samplePackets.push(packet);
   });
  });
  await page.goto(base+'/procedural/?workshop=1');
  const frame=await (await page.locator('#texture-workshop').elementHandle()).contentFrame();await frame.waitForURL(/deboko/);
  await frame.waitForFunction(()=>document.querySelector('#info')?.textContent.includes('1024×1024')&&document.querySelector('#msg')?.textContent==='');
  await frame.locator('#texture-samples').evaluate(e=>e.closest('details').open=true);
  for(const sample of catalog){
   const folder=path.join(samples,sample.id),stamp=hash(Buffer.concat([await fs.readFile(path.join(samples,sample.source)),Buffer.from(JSON.stringify(sample.settings)+pipeline)]));
   try{const saved=JSON.parse(await fs.readFile(path.join(folder,'bake.json')));if(saved.stamp===stamp){await Promise.all(['albedo.png','normal.png','orm.png','material.json'].map(p=>fs.access(path.join(folder,p))));console.log('reused',sample.id);continue;}}catch{}
   await frame.locator('[data-texture-sample="'+sample.id+'"]').click();
   await frame.waitForFunction(name=>document.querySelector('#info').textContent.startsWith(name+' / ')&&document.querySelector('#msg').textContent==='',sample.name,{timeout:90000});
   await frame.locator('#outsize').selectOption('512',{force:true});
   await page.evaluate(()=>window.samplePackets=[]);
   await frame.locator('#send-property').click();
   await page.waitForFunction(()=>window.samplePackets.length===1,{timeout:90000});const packet=await page.evaluate(()=>window.samplePackets[0]);
   const maps={};for(const [k,data] of Object.entries(packet.maps)){maps[k]=k+'.png';await fs.writeFile(path.join(folder,maps[k]),Buffer.from(data.split(',')[1],'base64'));}
   await fs.writeFile(path.join(folder,'material.json'),JSON.stringify({...packet.metadata,maps},null,2)+'\n');
   await fs.writeFile(path.join(folder,'bake.json'),JSON.stringify({stamp,source:sample.source,resolution:packet.metadata.resolution},null,2)+'\n');console.log('baked',sample.id,packet.metadata.resolution);
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
