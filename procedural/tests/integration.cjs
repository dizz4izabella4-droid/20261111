const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.PROPERTY_URL||'http://127.0.0.1:8137';
const artifacts=process.env.PROPERTY_ARTIFACTS||'/tmp/property-workshop-test';
const browserType=process.env.PROPERTY_WEBKIT?webkit:chromium;
const options=process.env.PROPERTY_WEBKIT?(process.env.WEBKIT_PATH?{executablePath:process.env.WEBKIT_PATH}:{}):{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'};
async function main(){
 await fs.mkdir(artifacts,{recursive:true});
 const browser=await browserType.launch({headless:true,...options});
 try{
  const page=await browser.newPage(process.env.PROPERTY_WEBKIT?{...devices['iPhone 13'],acceptDownloads:true}:{viewport:{width:1440,height:1000},acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/procedural/');await page.waitForFunction(()=>window.propertyWorkshop&&LAST.length>0);
  await page.locator('#tpl button').filter({hasText:'簡易建物'}).click();
  const count=await page.evaluate(()=>LAST.length);assert(count>100);
  await page.locator('#open-workshop').click();
  const frame=await (await page.locator('#texture-workshop').elementHandle()).contentFrame();await frame.waitForURL(/deboko/);await frame.waitForSelector('#info');
  await frame.waitForFunction(()=>document.querySelector('#info')?.textContent.includes('1024×1024')&&document.querySelector('#msg')?.textContent==='');
  const image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=32;const g=c.getContext('2d');for(const [color,x,y] of [['#ff0000',0,0],['#00ff00',32,0],['#0000ff',0,16],['#ffff00',32,16]]){g.fillStyle=color;g.fillRect(x,y,32,16);}return c.toDataURL().split(',')[1];});
  await frame.locator('#file').setInputFiles({name:'test-wall.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
  await frame.waitForFunction(()=>document.querySelector('#info').textContent.includes('64×32')&&document.querySelector('#msg').textContent==='');
  await frame.locator('#ydir').evaluate(e=>e.closest('details').open=true);
  await frame.locator('#ydir').selectOption('dx');
  await frame.locator('#send-property').click();
  await page.waitForFunction(()=>!document.querySelector('#workshop-dialog').open,{timeout:120000});
  assert.equal(await frame.locator('#ydir').inputValue(),'dx');
  console.log('material transferred');await page.locator('#apply-all').click();
  let info=await page.evaluate(()=>({count:LAST.length,mapped:root.children.every(m=>!!m.material.normalMap&&!!m.material.aoMap),orm:root.children.every(m=>m.material.roughnessMap===m.material.metalnessMap),uv2:root.children.every(m=>!!m.geometry.attributes.uv2),white:root.children.every(m=>m.instanceColor.array.every(x=>x===1))}));
  assert.equal(info.count,count);assert(info.mapped&&info.orm&&info.uv2&&info.white);
  await page.locator('#material-repeat').fill('2.5');await page.locator('#material-repeat').dispatchEvent('change');
  await page.locator('#material-strength').fill('1.5');await page.locator('#material-strength').dispatchEvent('input');
  assert.deepEqual(await page.evaluate(()=>[root.children[0].material.map.repeat.x,root.children[0].material.normalScale.y]),[2.5,1.5]);
  // Pick a visible instance using the same camera and hit-testing as a user click.
  await page.locator('#cv').scrollIntoViewIfNeeded();
  const point=await page.evaluate(()=>{const r=cv.getBoundingClientRect();for(const y of [.5,.4,.6,.3,.7])for(const x of [.5,.4,.6,.3,.7]){const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),cam);if(ray.intersectObjects(root.children,false).length)return {x:r.left+r.width*x,y:r.top+r.height*y};}throw Error('No visible part');});
  await (process.env.PROPERTY_WEBKIT?page.touchscreen.tap(point.x,point.y):page.mouse.click(point.x,point.y));await page.locator('#clear-part').click();
  assert(await page.evaluate(()=>root.children.some(m=>!m.material.map)));
  await (process.env.PROPERTY_WEBKIT?page.touchscreen.tap(point.x,point.y):page.mouse.click(point.x,point.y));await page.locator('#apply-part').click();
  assert(await page.evaluate(()=>root.children.every(m=>!!m.material.map)));
  await (process.env.PROPERTY_WEBKIT?page.touchscreen.tap(point.x,point.y):page.mouse.click(point.x,point.y));await page.locator('#clear-part').click();
  const cleared=await page.evaluate(()=>LAST.filter(p=>!propertyWorkshop.materialId(p)).map(p=>p.workshopKey));assert.equal(cleared.length,1);
  // Dimension edits retain the selected generated part's material assignment.
  await page.evaluate(()=>{V.spacing+=.1;ui();build(false);});
  assert.deepEqual(await page.evaluate(()=>LAST.filter(p=>!propertyWorkshop.materialId(p)).map(p=>p.workshopKey)),cleared);
  console.log('part assignment and edits passed');const download=page.waitForEvent('download');await page.locator('#save-project').click();const file=await download;
  const projectPath=path.join(artifacts,'project.json');await file.saveAs(projectPath);const project=JSON.parse(await fs.readFile(projectPath));
  assert.equal(project.materials.length,1);assert.equal(project.materials[0].metadata.normal.format,'OpenGL');
  assert.equal(project.materials[0].repeat,2.5);assert.equal(project.materials[0].strength,1.5);
  await page.locator('#clear-all').click();assert(await page.evaluate(()=>root.children.every(m=>!m.material.map)));
  await page.locator('#project-file').setInputFiles(projectPath);await page.waitForFunction(()=>document.querySelector('#material-state').textContent.includes('読み込みました'));
  assert.deepEqual(await page.evaluate(()=>LAST.filter(p=>!propertyWorkshop.materialId(p)).map(p=>p.workshopKey)),cleared);
  assert(await page.evaluate(()=>root.children.some(m=>!!m.material.normalMap)));
  await page.locator('#project-file').setInputFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{"app":"property-workshop","version":1}')});
  await page.waitForFunction(()=>document.querySelector('#material-state').textContent.includes('読み込めませんでした'));
  assert.equal(await page.evaluate(()=>LAST.length),count);
  assert(await page.evaluate(()=>root.children.some(m=>!!m.material.normalMap)));
  console.log('project round trip passed');const glbDownload=page.waitForEvent('download');await page.locator('#export-glb').click();const glb=await glbDownload;
  const glbPath=path.join(artifacts,'property.glb');await glb.saveAs(glbPath);const bytes=await fs.readFile(glbPath);assert.equal(bytes.readUInt32LE(0),0x46546c67);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  const material=json.materials.find(m=>m.normalTexture);assert(material);assert(material.pbrMetallicRoughness.baseColorTexture);assert(material.pbrMetallicRoughness.metallicRoughnessTexture);assert(material.occlusionTexture);assert.equal(material.normalTexture.scale,1.5);
  assert.deepEqual(material.pbrMetallicRoughness.baseColorTexture.extensions.KHR_texture_transform.scale,[2.5,2.5]);
  assert(json.images.every(i=>i.bufferView!==undefined));
  // Read the exported GLB with the existing loader and check all attached PBR maps.
  await page.addScriptTag({url:base+'/texture-app/vendor/GLTFLoader.js'});
  const parsed=await page.evaluate(async b64=>{const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const gltf=await new Promise((resolve,reject)=>new THREE.GLTFLoader().parse(bytes.buffer,'',resolve,reject));let count=0,textured=0;gltf.scene.traverse(o=>{if(o.isMesh){count++;if(o.material.normalMap&&o.material.map&&o.material.roughnessMap)textured++;}});return {count,textured};},bytes.toString('base64'));
  assert.equal(parsed.count,count);assert.equal(parsed.textured,count-1);
  await page.screenshot({path:path.join(artifacts,'integrated.png'),fullPage:true});
  if(!process.env.PROPERTY_WEBKIT){await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(artifacts,'mobile.png'),fullPage:true});}
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.goto(base+'/deboko/');await page.waitForURL('**/procedural/?workshop=1');await page.waitForFunction(()=>document.querySelector('#workshop-dialog')?.open);
  await page.goto(base+'/lab-3d/');await page.waitForFunction(()=>document.querySelector('#grid')?.textContent.includes('オブジェクト生成'));
  assert.equal(await page.locator('a[href$="/deboko/"].merged').count(),1);
  for(const title of ['凸凹工房','物件']){const card=page.locator('a.card').filter({has:page.locator('.title',{hasText:new RegExp('^'+title+'$')})});assert.equal(await card.count(),1);assert(await card.evaluate(e=>e.classList.contains('merged')));assert.equal(await card.locator('.b.stop').textContent(),'統合');}
  assert.deepEqual(errors,[]);console.log(JSON.stringify({browser:process.env.PROPERTY_WEBKIT?'webkit mobile':'chromium',parts:count,exportBytes:bytes.length,roundTrip:parsed,errors,artifacts}));
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exit(1);});
