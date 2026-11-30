import * as THREE from '../_src/node_modules/three/build/three.module.js';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../assets/accessories.js',import.meta.url),'utf8'),window={};
const input={files:[],value:''};
const api={...THREE,setBodyReader:()=>{},originalNormalize:x=>x,originalParts:()=>[],originalExport:()=>null,setNormalize:()=>{},setParts:()=>{},setExport:()=>{},afterRefresh:()=>{},extendPanel:()=>{},getBody:()=>null,ui:{el:()=>input},getDesign:()=>({})};
runInNewContext(source,{window,document:{body:{append(){}}},console});const core=window.installShitateyaAccessories(api);
const body={H:1.533,J:{head:[0,1.36,0],foot_l:[.08,.025,0],foot_r:[-.08,.025,0]},names:['head','foot_l','foot_r'],P:[0,0,0,0,1.533,0]};
const design={hat:{on:true},shoes:{on:true},cape:{on:false},hood:{on:false,pose:'down'}};
const original=readFileSync(new URL('../../boushi-kutsu/index.html',import.meta.url),'utf8');
const defs=original.slice(original.indexOf('const DEF='),original.indexOf('const $=id=>')).replace('const P={...DEF};','')+'\n'+original.slice(original.indexOf('const SD='),original.indexOf('const P2='))+'\n'+original.slice(original.indexOf('const SPRE='),original.indexOf('for(const n in SPRE)'))+'\n({hat:PRE,shoes:SPRE});';
const presets=runInNewContext(defs,{});
let total=0;
for(const kind of ['hat','shoes'])for(const [name,parameters] of Object.entries(presets[kind])){
 const accessories=core.normalize({[kind]:{parameters,fit:{scale:1}}});
 for(const key of Object.keys(parameters).filter(k=>k!=='pair'))assert.equal(accessories[kind].parameters[key],parameters[key],`${name} preserves ${key}`);
 const {parts}=core.generate(body,{...design,accessories});assert.equal(parts.length,kind==='hat'?1:2);
 for(const part of parts)for(const p of part.prims){for(const attr of ['position','normal','color','weights'])assert(Array.from(p[attr]).every(Number.isFinite),name+' '+attr);assert(Math.max(...p.index)<p.position.length/3);assert(p.weights.filter((_,i)=>i%4===0).every(w=>w===1));total+=p.index.length/3;}
 console.log('PASS '+name);
}
const p=new Float32Array([0,0,0,.01,.01,0,-.01,0,0,1,1,1]),ix=new Uint16Array([0,1,2,0,1,3]),boxes=[{x:0,halfWidth:.1,ymax:.1,zmin:-.1,zmax:.1}];
assert.deepEqual(Array.from(core.hideFeet(p,ix,boxes)),[0,0,0,0,1,3]);assert.deepEqual(Array.from(ix),[0,1,2,0,1,3]);
assert.throws(()=>core.fromPack({format:'other'}));console.log('PASS foot masking and invalid pack; triangles checked: '+total);
