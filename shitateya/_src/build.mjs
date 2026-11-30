import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const root=new URL('.',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const three=new URL('./node_modules/three/',root);
let geometry='';
for(const name of ['LatheGeometry','CylinderGeometry','ConeGeometry','SphereGeometry','BoxGeometry']){
 geometry+=readFileSync(new URL('src/geometries/'+name+'.js',three),'utf8').replace(/^import .*;\n/gm,'').replace(/^export .*;\n?/gm,'').replace(/\/\*\*[\s\S]*?\*\//g,'');
}
const prelude=`const {BufferGeometry,BufferAttribute,Vector3,Mesh,MeshStandardMaterial}=api;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class Vector2{constructor(x=0,y=0){this.x=x;this.y=y;}}
class Float32BufferAttribute extends BufferAttribute{constructor(a,n){super(new Float32Array(a),n);}}
class Shape{constructor(){this.points=[];}moveTo(x,y){this.points.push([x,y]);}lineTo(x,y){this.points.push([x,y]);}}
class ExtrudeGeometry extends BufferGeometry{constructor(shape=new Shape(),{depth=0}={}){super();const p=shape.points,N=p.length,pos=[],idx=[];for(const z of [0,depth])for(const [x,y] of p)pos.push(x,y,z);for(let j=0;j<N;j++){const k=(j+1)%N;idx.push(j,k,j+N,k,k+N,j+N);}for(let j=1;j<N-1;j++)idx.push(0,j+1,j,N,N+j,N+j+1);this.setAttribute('position',new Float32BufferAttribute(pos,3));this.setIndex(idx);this.computeVertexNormals();}}
`;
const source=read('accessories.js').replace("import * as THREE from 'three';",'').replace(/^export /gm,'');
const helpers=['body-analysis.js','surface.js','garment-fit.js'].map(p=>read(p).replace(/^export /gm,'')).join('\n');
const adapter=read('adapter.js');
const out=read('loading.js')+'\n// Built by _src/build.mjs. Three.js geometry helpers: MIT; see THREE-LICENSE.txt.\nwindow.installShitateyaAccessories=function(api){\n'+prelude+geometry+'\nconst THREE={BufferGeometry,Float32BufferAttribute,Vector2,Vector3,Mesh,MeshStandardMaterial,LatheGeometry,CylinderGeometry,ConeGeometry,SphereGeometry,BoxGeometry,Shape,ExtrudeGeometry};\n'+source+'\n'+helpers+'\n'+adapter+'\n};\n';
mkdirSync(new URL('../assets/',root),{recursive:true});writeFileSync(new URL('../assets/accessories.js',root),out);
writeFileSync(new URL('../assets/THREE-LICENSE.txt',root),readFileSync(new URL('LICENSE',three)));

await import('./patch-worker.mjs');
// A new HTML build must request its matching script even in previously opened browsers.
const htmlUrl=new URL('../index.html',root),version=createHash('sha256').update(out).digest('hex').slice(0,12);
writeFileSync(htmlUrl,readFileSync(htmlUrl,'utf8').replace(/src="assets\/accessories\.js(?:\?v=[^"]*)?"/,'src="assets/accessories.js?v='+version+'"'));

writeFileSync(new URL('../assets/fabric.js',root),read('fabric.js'));
const fabricVersion=createHash('sha256').update(read('fabric.js')).digest('hex').slice(0,12);
writeFileSync(htmlUrl,readFileSync(htmlUrl,'utf8').replace(/src="assets\/fabric\.js(?:\?v=[^"]*)?"/,'src="assets/fabric.js?v='+fabricVersion+'"'));
