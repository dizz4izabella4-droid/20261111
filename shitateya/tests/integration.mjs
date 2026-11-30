import {chromium} from '../_src/node_modules/playwright/index.mjs';
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1400,height:1000},acceptDownloads:true});const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.stack);});
const out=new URL('./output/',import.meta.url);mkdirSync(out,{recursive:true});
async function ready(){await page.waitForFunction(()=>!document.getElementById('export').disabled&&document.getElementById('progress').hidden,null,{timeout:120000});}
try{
 await page.goto(process.env.TAILOR_URL||'http://127.0.0.1:5197/shitateya/');await ready();
 console.log('START',await page.locator('#status').textContent());
 await page.getByRole('tab',{name:'帽子',exact:true}).click();await page.getByRole('button',{name:'冒険者帽',exact:true}).click();await ready();
 await page.getByRole('tab',{name:'靴',exact:true}).click();await page.getByRole('button',{name:'魔法使いの靴',exact:true}).click();await ready();
 assert.equal(await page.getByLabel('素材の作成元').inputValue(),'boushi');
 await page.getByLabel('つま先の反り').fill('0.7');await page.getByLabel('つま先の反り').dispatchEvent('change');
 await page.screenshot({path:new URL('desktop.png',out).pathname});
 await page.reload();await ready();await page.getByRole('tab',{name:'靴',exact:true}).click();assert.equal(Number(await page.getByLabel('つま先の反り').inputValue()),.7);
 console.log('PASS preset, sliders, persistence');
 const pack={format:'boushiya-attach-v1',parameters:{hat:{height:2.1,crownR:.45,col:'#123456',band:'#abcdef'},shoe:{shaftH:1.3,col:'#654321',soleCol:'#111111'},fit:{hatScale:1.2,hatUp:.1,hatFwd:.2,shoeScale:1.1}}};
 await page.getByRole('tab',{name:'型・素体',exact:true}).click();const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'attach.json を読み込む'}).click()]);await chooser.setFiles({name:'attach.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});await ready();
 await page.getByRole('tab',{name:'帽子',exact:true}).click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('shitateya.design.v1')).accessories.hat.fit.scale),1.2);assert.equal(await page.getByLabel('帽子の地').inputValue(),'#123456');
 await page.getByRole('button',{name:'元に戻す',exact:true}).click();await ready();assert.equal(await page.getByLabel('帽子の地').inputValue(),'#2f6b3a');
 console.log('PASS attach.json import and undo');
 await page.getByRole('tab',{name:'フード',exact:true}).click();const hood=page.getByRole('checkbox',{name:'フードを付ける'});await hood.check();await page.getByLabel('状態',{exact:true}).selectOption('up');await ready();
 await page.getByRole('tab',{name:'帽子',exact:true}).click();assert.match(await page.locator('#sheet').innerText(),/帽子は表示していません/);
 await page.getByRole('tab',{name:'フード',exact:true}).click();await page.getByLabel('状態',{exact:true}).selectOption('down');await ready();
 const downloadP=page.waitForEvent('download',{timeout:180000});await page.locator('#export').click();const download=await downloadP;const file=new URL('outfit.glb',out).pathname;await download.saveAs(file);
 const bytes=readFileSync(file),length=bytes.readUInt32LE(12),g=JSON.parse(bytes.subarray(20,20+length).toString());
 const names=g.nodes.map(n=>n.name||'');assert(names.includes('cloth_boushi_hat'));assert(names.includes('cloth_boushi_shoe_l'));assert(names.includes('cloth_boushi_shoe_r'));
 const binOffset=28+length;
 const attrs=(id)=>{const a=g.accessors[id],v=g.bufferViews[a.bufferView],len=a.type==='VEC4'?4:a.type==='VEC3'?3:1,off=binOffset+(v.byteOffset||0)+(a.byteOffset||0);return {a,v,len,off};};
 for(const node of g.nodes.filter(n=>n.name?.startsWith('cloth_boushi'))){assert.equal(node.skin,0);for(const p of g.meshes[node.mesh].primitives){const {a,v,len,off}=attrs(p.attributes.POSITION);for(let k=0;k<a.count;k++)for(let j=0;j<len;j++)assert(Number.isFinite(bytes.readFloatLE(off+k*(v.byteStride||12)+j*4)));const w=attrs(p.attributes.WEIGHTS_0);for(let k=0;k<w.a.count;k++)assert.equal(bytes.readFloatLE(w.off+k*16),1);}}
 console.log('PASS GLB contains finite, bone-bound hat and both shoes');
 await page.getByRole('tab',{name:'型・素体',exact:true}).click();const saved=page.waitForEvent('download');await page.getByRole('button',{name:'型を保存',exact:true}).click();const d=await saved;await d.saveAs(new URL('design.json',out).pathname);const design=JSON.parse(readFileSync(new URL('design.json',out)));assert.equal(design.accessories.hat.parameters.feather,.8);assert.equal(design.accessories.shoes.parameters.curl,.7);
 await page.setViewportSize({width:390,height:844});await page.getByRole('tab',{name:'靴',exact:true}).click();await page.screenshot({path:new URL('mobile.png',out).pathname});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.getByLabel('素材の作成元').selectOption('tailor');await ready();assert.equal(await page.getByLabel('形',{exact:true}).inputValue(),'boots');
 assert.deepEqual(errors,[]);console.log('PASS design save, mobile layout, original materials, no page errors');
 writeFileSync(new URL('results.json',out),JSON.stringify({ok:true,checks:['presets','sliders','persistence','attach-import','undo','hood','GLB-skinning','design-save','mobile','original-materials'],errors},null,2));
}finally{await browser.close();}
