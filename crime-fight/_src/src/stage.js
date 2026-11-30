/* ===== ステージ：事件現場（crime-scene/index.html の部屋づくりをそのまま流用。crime-scene 本体は変更しない） ===== */
/* ---- 設計メモ: 光の二重構造 = 机の暖色ランプ(現場の中心) + 窓の冷たい月光(影を落とす) ---- */
const M=(c,r=0.8,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
function box(w,h,d,mat,x,y,z,p){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;(p||S).add(m);return m}

const brass=M(0xb08d3c,.25,.9);
const MAXA=R.capabilities.getMaxAnisotropy();
const SURFACE_NORMAL_CACHE={};
function tex(n,rx,ry,isColor){const t=new THREE.Texture();t.encoding=isColor?THREE.sRGBEncoding:THREE.LinearEncoding;const im=new Image();im.onload=()=>{t.image=im;t.needsUpdate=true;if(!t.materials||!t.materials.length)return;let base=SURFACE_NORMAL_CACHE[n];if(!base){base=deriveNormalMap(im);SURFACE_NORMAL_CACHE[n]=base}const normal=base.clone();normal.wrapS=normal.wrapT=THREE.RepeatWrapping;normal.repeat.set(rx,ry);normal.anisotropy=MAXA;normal.needsUpdate=true;t.surfaceNormal=normal;t.materials.forEach(m=>{m.normalMap=normal;m.normalScale.set(t.normalStrength,t.normalStrength);m.needsUpdate=true})};im.src=TX[n];t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=MAXA;return t}
function deriveNormalMap(image){const size=256,c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');x.drawImage(image,0,0,size,size);const src=x.getImageData(0,0,size,size).data,lum=new Float32Array(size*size);for(let i=0;i<lum.length;i++)lum[i]=(src[i*4]*.2126+src[i*4+1]*.7152+src[i*4+2]*.0722)/255;const normal=document.createElement('canvas');normal.width=normal.height=size;const nx=normal.getContext('2d'),ni=nx.createImageData(size,size);function L(px,py){return lum[((py+size)%size)*size+(px+size)%size]}for(let py=0;py<size;py++)for(let px=0;px<size;px++){const i=(py*size+px)*4,gx=-L(px-1,py-1)+L(px+1,py-1)-2*L(px-1,py)+2*L(px+1,py)-L(px-1,py+1)+L(px+1,py+1),gy=-L(px-1,py-1)-2*L(px,py-1)-L(px+1,py-1)+L(px-1,py+1)+2*L(px,py+1)+L(px+1,py+1),vx=-gx*5,vy=gy*5,vz=1,inv=1/Math.sqrt(vx*vx+vy*vy+vz*vz);ni.data[i]=Math.round((vx*inv*.5+.5)*255);ni.data[i+1]=Math.round((vy*inv*.5+.5)*255);ni.data[i+2]=Math.round((vz*inv*.5+.5)*255);ni.data[i+3]=255}nx.putImageData(ni,0,0);return new THREE.CanvasTexture(normal)}
function pbr(n,rx,ry,col,rough,bump){const t=tex(n,rx,ry,true),m=new THREE.MeshStandardMaterial({map:t,color:col,roughness:rough});t.normalStrength=(bump||1)*.35;t.materials=[m];if(t.surfaceNormal){m.normalMap=t.surfaceNormal;m.normalScale.set(t.normalStrength,t.normalStrength)}return m}
const rustM=pbr('metal',1,1,0xb0a090,.45,1.5);rustM.metalness=.7;
function lathe(pts,mat){const m=new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),48),mat);m.castShadow=m.receiveShadow=true;return m}
// 床(板目テクスチャ)
function woodTex(){const k=document.createElement('canvas');k.width=k.height=1024;const g=k.getContext('2d');g.scale(2,2);
 for(let i=0;i<8;i++){g.fillStyle=`hsl(25,${30+Math.random()*10}%,${14+Math.random()*7}%)`;g.fillRect(0,i*64,512,64);
  for(let j=0;j<60;j++){g.fillStyle=`rgba(0,0,0,${Math.random()*.12})`;g.fillRect(Math.random()*512,i*64+Math.random()*64,40+Math.random()*120,1)}
  g.fillStyle='rgba(0,0,0,.6)';g.fillRect(0,i*64,512,2);}
 const t=new THREE.CanvasTexture(k);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=R.capabilities.getMaxAnisotropy();t.repeat.set(3,2.5);return t}
const floor=new THREE.Mesh(new THREE.PlaneGeometry(9,7),pbr('floor',6,4.5,0xb59a82,.42,2));
floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;S.add(floor);

// 壁・天井
const wallM=pbr('wallpaper',3.75,1.3,0x8d9282,.9,1.5);const wallS=pbr('wallpaper',2.9,1.3,0x8d9282,.9,1.5);
box(9,3.2,.2,wallM,0,1.6,-3.5);            // 奥
box(.2,3.2,7,wallS,4.5,1.6,0);             // 右
box(.2,3.2,7,wallS,-4.5,1.6,0);            // 左
const ceil=box(9,.2,7,pbr('plaster',3,2.3,0x6a6a68,.95,1),0,3.2,0);         // 天井
box(9,.12,.1,M(0x15100c,.6),0,.06,-3.4);
const wnB=pbr('wainscot',7.5,.7,0xc8b8a8,.6,1.5),wnS=pbr('wainscot',5.8,.7,0xc8b8a8,.6,1.5);
box(9,.85,.04,wnB,0,.425,-3.38);box(.04,.85,7,wnS,4.38,.425,0);box(.04,.85,7,wnS,-4.38,.425,0);
box(9,.04,.07,M(0x1a0f0a,.5),0,.87,-3.37);box(.07,.04,7,M(0x1a0f0a,.5),4.37,.87,0);box(.07,.04,7,M(0x1a0f0a,.5),-4.37,.87,0);   // 幅木

// 左壁の窓(月光)
box(.1,1.5,1.8,M(0x8fb2ff,.2),-4.38,1.7,-.2).material.emissive=new THREE.Color(0x24407a);
[[.12,1.6,.08,0],[.12,.08,1.9,.75],[.12,.08,1.9,-.75],[.12,.08,1.9,0]].forEach(f=>box(f[0],f[1],f[2],M(0x15100c),-4.34,1.7,-.2+(f[3]*(f[2]>1?0:1))+(f[2]>1?0:0))); 
box(.14,.08,1.9,M(0x15100c),-4.34,2.45,-.2);box(.14,.08,1.9,M(0x15100c),-4.34,.95,-.2);
const curM=pbr('cloth',.6,1.5,0xb04a50,.95,1);
for(let s=-1;s<=1;s+=2)for(let i=0;i<9;i++)box(.1+(i%2)*.06,2.5,.07,curM,-4.28+(i%2)*.03,1.55,-.2+s*(1.2+i*.05));
box(.04,.04,2.9,brass,-4.28,2.82,-.2);

// ラグ: 固定シードの波・しわ・縁のゆがみで、平面と直線を崩す
function makeRugGeometry(w,h,layer){
 let state=1337;const rnd=()=>{state=(state+0x6D2B79F5)|0;let t=state;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};
 const a=rnd()*Math.PI*2,b=rnd()*Math.PI*2,c=rnd()*Math.PI*2;
 const smooth=(lo,hi,x)=>{const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));return t*t*(3-2*t)};
 const g=new THREE.PlaneGeometry(w,h,48,36),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),u=x/(w*.5),v=y/(h*.5),edge=Math.max(Math.abs(u),Math.abs(v)),e=smooth(.80,.99,edge);
  const edgeX=e*Math.sign(u)*(.014*Math.sin(v*9+a)+.005*Math.sin(v*21+c));
  const edgeY=e*Math.sign(v)*(.014*Math.sin(u*8+b)+.005*Math.sin(u*19+c));
  const fold=.0022*Math.sin(u*7+v*3+a)+.0018*Math.sin(v*11-u*4+b)+.0014*Math.sin((u+v)*17+c);
  const crease1=.004*Math.sin((u*.45+v*.9)*12+a)*Math.exp(-((u+.18)*(u+.18)+(v-.08)*(v-.08))*5);
  const crease2=.003*Math.sin((u*.8-v*.35)*10+b)*Math.exp(-((u-.24)*(u-.24)+(v+.18)*(v+.18))*6);
  const corner=smooth(.82,1,Math.abs(u))*smooth(.82,1,Math.abs(v));
  const curl=e*(.002+.009*(.5+.5*Math.sin(u*12+a)*Math.sin(v*10+b)))+corner*(.008+.012*(.5+.5*Math.cos(u*14+b)));
  p.setXYZ(i,x+edgeX,y+edgeY,.008+fold+crease1+crease2+curl+layer*.003);
 }
 p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function seededSurfaceRandom(seed){return()=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function makeRugWeaveTexture(){
 const size=512,c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),img=g.createImageData(size,size),r=seededSurfaceRandom(1337);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,edge=Math.min(x,y,size-1-x,size-1-y),wave=5*Math.sin(x*.035)+4*Math.sin(y*.027+1.4),wear=Math.max(0,1-(edge+wave)/42),cloud=Math.sin(x*.025+y*.011)*3+Math.sin(y*.019-x*.008)*4,n=(r()-.5)*13;img.data[i]=Math.max(0,Math.min(255,69+cloud+n-wear*13));img.data[i+1]=Math.max(0,Math.min(255,31+cloud*.55+n*.65-wear*8));img.data[i+2]=Math.max(0,Math.min(255,36+cloud*.6+n*.7-wear*7));img.data[i+3]=255}
 g.putImageData(img,0,0);
 for(let i=0;i<24;i++){const x=r()*size,y=r()*size,rad=18+r()*58,gr=g.createRadialGradient(x,y,1,x,y,rad),dark=r()>.5;gr.addColorStop(0,dark?'rgba(14,9,11,.24)':'rgba(174,115,96,.13)');gr.addColorStop(1,'rgba(30,16,18,0)');g.fillStyle=gr;g.fillRect(x-rad,y-rad,rad*2,rad*2)}
 for(let i=0;i<1800;i++){const x=r()*size,y=r()*size,len=3+r()*13;g.strokeStyle=r()>.52?'rgba(178,129,111,.13)':'rgba(19,11,14,.16)';g.lineWidth=.4+r()*.8;g.beginPath();g.moveTo(x,y);if(r()>.5)g.lineTo(x+len,y+(r()-.5)*1.5);else g.lineTo(x+(r()-.5)*1.5,y+len);g.stroke()}
 const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=MAXA;return t;
}
function makeAgedPaperTexture(seed,mode){
 const size=512,c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),img=g.createImageData(size,size),r=seededSurfaceRandom(seed);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,n=(r()-.5)*15,cloud=4*Math.sin(x*.016+y*.009)+3*Math.sin(y*.021-x*.013);img.data[i]=Math.max(0,Math.min(255,211+n+cloud));img.data[i+1]=Math.max(0,Math.min(255,199+n+cloud*.8));img.data[i+2]=Math.max(0,Math.min(255,172+n*.8+cloud*.55));img.data[i+3]=255}
 g.putImageData(img,0,0);
 for(let i=0;i<15;i++){const x=r()*size,y=r()*size,rad=18+r()*70,gr=g.createRadialGradient(x,y,1,x,y,rad);gr.addColorStop(0,'rgba(111,75,43,.14)');gr.addColorStop(.35,'rgba(111,75,43,.07)');gr.addColorStop(1,'rgba(111,75,43,0)');g.fillStyle=gr;g.fillRect(x-rad,y-rad,rad*2,rad*2)}
 if(mode===2){g.strokeStyle='rgba(92,111,126,.18)';g.lineWidth=1.5;for(let y=92;y<size-34;y+=38){g.beginPath();g.moveTo(35,y);g.lineTo(size-32,y);g.stroke()}g.strokeStyle='rgba(149,74,59,.2)';g.beginPath();g.moveTo(76,28);g.lineTo(76,size-28);g.stroke()}
 else {g.fillStyle='rgba(65,48,37,.58)';g.font='italic 22px Georgia,serif';g.fillText(mode===0?'3:17':'…',42,60);for(let row=0;row<(mode===0?10:5);row++){let x=42,y=108+row*34;while(x<465){const len=5+r()*24,amp=1+r()*3;g.strokeStyle=`rgba(62,46,37,${.22+r()*.25})`;g.lineWidth=.8+r()*1.1;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+len*.45,y+(r()-.5)*amp,x+len,y+(r()-.5)*amp);g.stroke();x+=len+7+r()*12}}}
 g.strokeStyle='rgba(91,68,47,.12)';g.lineWidth=2;g.beginPath();g.moveTo(35,40);g.lineTo(480,472);g.stroke();g.strokeStyle='rgba(255,246,218,.2)';g.beginPath();g.moveTo(38,38);g.lineTo(483,470);g.stroke();
 const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=MAXA;return t;
}
function makePaperGeometry(w,h,seed){
 const r=seededSurfaceRandom(seed),a=r()*6.28,b=r()*6.28,smooth=(lo,hi,x)=>{const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));return t*t*(3-2*t)};
 const g=new THREE.PlaneGeometry(w,h,18,14),p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),u=x/(w*.5),v=y/(h*.5),e=smooth(.72,.99,Math.max(Math.abs(u),Math.abs(v)));const dx=e*Math.sign(u)*(.0035*Math.sin(v*13+a)+.0018*Math.sin(v*29+b)),dy=e*Math.sign(v)*(.0035*Math.sin(u*12+b)+.0015*Math.sin(u*25+a));const fold=.0011*Math.sin(u*8+v*5+a)+.0007*Math.sin(v*13-u*3+b),curl=e*.0015*Math.max(0,Math.sin(u*10+a)*Math.sin(v*9+b));p.setXYZ(i,x+dx,y+dy,.002+fold+curl)}
 p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function makePaper(w,h,seed,mode,x,y,z,angle){const mat=new THREE.MeshStandardMaterial({map:makeAgedPaperTexture(seed,mode),color:0xffffff,roughness:.98,side:THREE.DoubleSide});const m=new THREE.Mesh(makePaperGeometry(w,h,seed),mat);const flat=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2),yaw=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle);m.quaternion.copy(yaw).multiply(flat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;S.add(m);return m}
const rug=new THREE.Mesh(makeRugGeometry(3.6,2.6,0),new THREE.MeshStandardMaterial({map:makeRugWeaveTexture(),color:0xffffff,roughness:.98}));rug.rotation.x=-Math.PI/2;rug.position.set(.2,.002,.4);rug.castShadow=rug.receiveShadow=true;S.add(rug);
const rug2=new THREE.Mesh(makeRugGeometry(3.2,2.2,1),pbr('cloth',2.2,1.5,0xd08080,1,1.5));rug2.rotation.x=-Math.PI/2;rug2.position.set(.2,.002,.4);rug2.castShadow=rug2.receiveShadow=true;S.add(rug2);

// 机
const wood=pbr('wood',1,1,0x6b4a33,.5,1.5);
box(2.4,.06,1.1,wood,1.2,.79,-2.7);box(2.46,.025,1.16,M(0x2a1a10,.4),1.2,.755,-2.7);
box(.9,.008,.55,M(0x1b2a22,.7),1.0,.826,-2.55);
const ink=new THREE.Mesh(new THREE.CylinderGeometry(.04,.05,.07,18),new THREE.MeshStandardMaterial({color:0x0a0a10,roughness:.05,metalness:.3,transparent:true,opacity:.85}));ink.position.set(.4,.86,-2.95);ink.castShadow=true;S.add(ink);
[[-1,-.45],[1,-.45],[-1,.45],[1,.45]].forEach(p=>{const l=lathe([[.05,0],[.056,.03],[.04,.08],[.052,.15],[.032,.24],[.046,.32],[.036,.46],[.052,.6],[.064,.68],[.05,.76]],wood);l.position.set(1.2+p[0]*1.1,.01,-2.7+p[1]);S.add(l)});
box(2.2,.5,.9,M(0x2d1c12,.6),1.2,.45,-2.75);
[-.72,0,.72].forEach(x=>{box(.66,.4,.03,M(0x3a2619,.45),1.2+x,.45,-2.285);box(.54,.3,.012,M(0x2e1d12,.5),1.2+x,.45,-2.268);box(.1,.03,.01,M(0xb08d3c,.25,.9),1.2+x,.37,-2.262);const kn=new THREE.Mesh(new THREE.SphereGeometry(.025,12,10),M(0xb08d3c,.25,.9));kn.position.set(1.2+x,.45,-2.26);S.add(kn)});
// 机上: ノート・ランプ
const notebook=box(.5,.02,.35,new THREE.MeshStandardMaterial({map:makeAgedPaperTexture(711,2),color:0xffffff,roughness:.96}),.7,.83,-2.65);notebook.rotation.y=.2;
const lampBase=lathe([[0,0],[.1,0],[.1,.02],[.07,.035],[.05,.06],[.035,.09],[.04,.12],[.03,.14],[.014,.15]],rustM);lampBase.position.set(1.9,.82,-2.9);S.add(lampBase);
const stem=new THREE.Mesh(new THREE.CylinderGeometry(.015,.015,.4,8),M(0x7a5a2a,.3,.8));stem.position.set(1.9,1.04,-2.9);S.add(stem);
const shade=new THREE.Mesh(new THREE.ConeGeometry(.17,.2,20,1,true),new THREE.MeshStandardMaterial({color:0x2e6b4a,emissive:0x000000,side:THREE.DoubleSide}));shade.position.set(1.9,1.3,-2.9);S.add(shade);
const lamp=new THREE.PointLight(0xffb361,2.6,14,1.3);lamp.position.set(1.9,1.2,-2.85);lamp.castShadow=true;lamp.shadow.mapSize.set(2048,2048);lamp.shadow.bias=-.0006;lamp.shadow.radius=3;S.add(lamp);
const bulb=new THREE.Mesh(new THREE.SphereGeometry(.04,10,10),new THREE.MeshBasicMaterial({color:0xffd9a0}));bulb.position.copy(lamp.position);S.add(bulb);
function glow(x,y,z,sz,col,op){const k=document.createElement('canvas');k.width=k.height=128;const g=k.getContext('2d');const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.35)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,128,128);const m=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(k),color:col,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false}));m.scale.set(sz,sz,1);m.position.set(x,y,z);S.add(m);return m}
const lampGlow=glow(1.9,1.2,-2.9,1.6,0xffb361,.85);
const lcone=new THREE.Mesh(new THREE.ConeGeometry(.85,1.1,40,1,true),new THREE.MeshBasicMaterial({color:0xffb361,transparent:true,opacity:.05,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));lcone.position.set(1.9,.65,-2.9);S.add(lcone);
const cLight=new THREE.PointLight(0xff9040,.9,6,1.5);cLight.position.set(.2,1.1,-2.95);S.add(cLight);
const cGlow=glow(.2,1.05,-2.95,.45,0xffc060,.9);
lamp.visible=false;bulb.visible=false;lampGlow.visible=false;lcone.visible=false;cLight.visible=false;cGlow.visible=false; // 室内光源は全て消灯
const rim=new THREE.Mesh(new THREE.TorusGeometry(.17,.008,8,32),brass);rim.rotation.x=Math.PI/2;rim.position.set(1.9,1.2,-2.9);S.add(rim);
const finial=new THREE.Mesh(new THREE.SphereGeometry(.025,12,10),brass);finial.position.set(1.9,1.41,-2.9);S.add(finial);
const b2=new THREE.Mesh(new THREE.CylinderGeometry(.055,.09,.06,24),brass);b2.position.set(1.9,.89,-2.9);S.add(b2);
const cs=lathe([[0,0],[.06,0],[.06,.015],[.025,.03],[.02,.08],[.035,.1],[.03,.12]],brass);cs.position.set(.2,.82,-2.95);S.add(cs);
const cd=new THREE.Mesh(new THREE.CylinderGeometry(.02,.022,.18,14),M(0xe3d9bd,.6));cd.position.set(.2,.93,-2.95);cd.castShadow=true;S.add(cd);
const fl=new THREE.Mesh(new THREE.SphereGeometry(.014,10,10),new THREE.MeshBasicMaterial({color:0xffc060}));fl.scale.y=1.8;fl.position.set(.2,1.05,-2.95);fl.visible=false;S.add(fl);

// 本棚
const shelfM=pbr('wainscot',1,1,0xb0a090,.65,1.5);
box(2.6,2.4,.35,shelfM,-2.6,1.2,-3.3);box(2.74,.1,.42,shelfM,-2.6,2.45,-3.27);box(2.74,.08,.42,shelfM,-2.6,.04,-3.27);
for(let r=0;r<4;r++){box(2.5,.04,.36,shelfM,-2.6,.45+r*.55,-3.3);
 let x=-3.8;while(x<-1.5){const w=.05+Math.random()*.06,h=.28+Math.random()*.15;
  const bk=box(w,h,.22,M(new THREE.Color().setHSL(Math.random(),.35,.2+Math.random()*.12),.8),x,.47+r*.55+h/2,-3.25);
  if(Math.random()<.12){bk.rotation.z=.18;bk.position.y-=.01}
  box(w+.004,.012,.222,brass,x,.47+r*.55+h*.8,-3.25);box(w+.004,.012,.222,brass,x,.47+r*.55+h*.25,-3.25);x+=w+.01}}
// 壁の時計(3:17で停止)
const ck=document.createElement('canvas');ck.width=ck.height=256;const cg=ck.getContext('2d');
cg.fillStyle='#a89e86';cg.beginPath();cg.arc(128,128,120,0,7);cg.fill();cg.strokeStyle='#201510';cg.lineWidth=8;cg.stroke();
for(let i=0;i<12;i++){const a=i*Math.PI/6;cg.beginPath();cg.moveTo(128+Math.sin(a)*100,128-Math.cos(a)*100);cg.lineTo(128+Math.sin(a)*112,128-Math.cos(a)*112);cg.lineWidth=5;cg.stroke()}
function hand(a,l,w){cg.lineWidth=w;cg.beginPath();cg.moveTo(128,128);cg.lineTo(128+Math.sin(a)*l,128-Math.cos(a)*l);cg.stroke()}
hand((3+17/60)*Math.PI/6,60,9);hand(17*Math.PI/30,92,5);
{const gr=cg.createRadialGradient(128,128,60,128,128,124);gr.addColorStop(0,'rgba(40,28,10,0)');gr.addColorStop(1,'rgba(40,28,10,.55)');cg.fillStyle=gr;cg.beginPath();cg.arc(128,128,120,0,7);cg.fill();for(let i=0;i<120;i++){cg.fillStyle=`rgba(40,25,10,${Math.random()*.25})`;cg.fillRect(Math.random()*256,Math.random()*256,2+Math.random()*6,2+Math.random()*6)}}
const clock=new THREE.Mesh(new THREE.CircleGeometry(.3,32),new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(ck),color:0xc8c0b0,roughness:.85}));clock.position.set(.2,2.3,-3.38);S.add(clock);
const cr=new THREE.Mesh(new THREE.TorusGeometry(.3,.025,12,40),rustM);cr.position.set(.2,2.3,-3.37);S.add(cr);
{const k=document.createElement('canvas');k.width=128;k.height=160;const g=k.getContext('2d');g.fillStyle='#1c1612';g.fillRect(0,0,128,160);g.fillStyle='#34281d';g.beginPath();g.ellipse(64,62,26,34,0,0,7);g.fill();g.beginPath();g.ellipse(64,150,50,42,0,0,7);g.fill();g.fillStyle='#0c0907';g.fillRect(50,56,8,6);g.fillRect(70,56,8,6);
const pf=new THREE.Group();box(.66,.86,.05,M(0x2a1a0c,.4),0,0,0,pf);const pc=new THREE.Mesh(new THREE.PlaneGeometry(.54,.74),new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(k),roughness:.7}));pc.position.z=.03;pf.add(pc);pf.position.set(2.9,1.9,-3.36);pf.rotation.z=.07;S.add(pf)}
box(.015,.4,.008,brass,.2,1.85,-3.37);const pb=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.015,24),brass);pb.rotation.x=Math.PI/2;pb.position.set(.2,1.62,-3.37);S.add(pb);

// 接地影(コンタクトシャドウ)
function ao(x,z,w,d,a){const k=document.createElement('canvas');k.width=k.height=128;const g=k.getContext('2d');const r=g.createRadialGradient(64,64,10,64,64,64);r.addColorStop(0,`rgba(0,0,0,${a})`);r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,128,128);
 const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(k),transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(x,.012,z);S.add(m)}
ao(1.2,-2.7,3.4,2.1,.75);ao(-2.6,-3.1,4,1.6,.8);ao(1.4,-1.4,1.3,1.3,.5);ao(0,-3.3,9.5,1.4,.6);ao(-4.3,0,1.4,7,.6);ao(4.3,0,1.4,7,.6);
function wao(x,y,z,w,h,a){const k=document.createElement('canvas');k.width=k.height=128;const g=k.getContext('2d');const r=g.createRadialGradient(64,64,20,64,64,64);r.addColorStop(0,`rgba(0,0,0,${a})`);r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,128,128);
 const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(k),transparent:true,depthWrite:false}));m.position.set(x,y,z);S.add(m)}
wao(.16,2.25,-3.39,1.1,1.1,.5);wao(2.86,1.84,-3.39,1.4,1.7,.45);
// 窓からの光の筋 + 舞う埃
const sk=document.createElement('canvas');sk.width=64;sk.height=256;{const g=sk.getContext('2d');const h=g.createLinearGradient(0,0,64,0);h.addColorStop(0,'rgba(120,150,255,0)');h.addColorStop(.5,'rgba(120,150,255,.9)');h.addColorStop(1,'rgba(120,150,255,0)');g.fillStyle=h;g.fillRect(0,0,64,256);g.globalCompositeOperation='destination-in';const v=g.createLinearGradient(0,0,0,256);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,1)');g.fillStyle=v;g.fillRect(0,0,64,256)}
const shaftM=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sk),transparent:true,opacity:.09,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
[[[-4.3,2.1,-.8],[-.4,0,-.3]],[[-4.3,1.3,.4],[.4,0,.6]]].forEach(([a,b])=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),L=A.distanceTo(B);const gr=new THREE.Group();gr.position.copy(A).add(B).multiplyScalar(.5);gr.lookAt(B);
 [0,Math.PI/2].forEach(r=>{const g=new THREE.PlaneGeometry(.9,L);g.rotateX(Math.PI/2);const m=new THREE.Mesh(g,shaftM);m.rotation.z=r;gr.add(m)});S.add(gr)});
const dk=document.createElement('canvas');dk.width=dk.height=32;{const g=dk.getContext('2d');const r=g.createRadialGradient(16,16,0,16,16,16);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,32,32)}
const dp=[];for(let i=0;i<1500;i++)dp.push((Math.random()-.5)*8,.1+Math.random()*2.9,(Math.random()-.5)*6);
const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.Float32BufferAttribute(dp,3));
const dust=new THREE.Points(dg,new THREE.PointsMaterial({size:.025,map:new THREE.CanvasTexture(dk),transparent:true,opacity:.3,depthWrite:false,color:0xaabbdd,blending:THREE.AdditiveBlending}));S.add(dust);
// 月光
const moon=new THREE.DirectionalLight(0x6f8dff,1.0);moon.position.set(-8,5,-1);moon.target.position.set(0,0,0);moon.castShadow=true;
moon.shadow.camera.left=-6;moon.shadow.camera.right=6;moon.shadow.camera.top=6;moon.shadow.camera.bottom=-6;moon.shadow.mapSize.set(4096,4096);moon.shadow.normalBias=.02;S.add(moon,moon.target);
S.add(new THREE.HemisphereLight(0x223048,0x120c08,.5));
const spot=new THREE.SpotLight(0xff7a5a,.9,8,.55,.9,1.2);spot.position.set(-.5,3,.9);spot.target.position.set(-.55,0,.78);spot.castShadow=true;spot.shadow.mapSize.set(1024,1024);S.add(spot,spot.target);spot.visible=false;

// 倒れた椅子
const chair=new THREE.Group();const cm=pbr('wood',1,1,0x4a3020,.6,1.5);
box(.5,.05,.5,cm,0,0,0,chair);const cu=new THREE.Mesh(new THREE.SphereGeometry(.26,48,24),pbr('burlap',1.2,1.2,0x7a3a3a,.95,1));cu.scale.set(.85,.28,.85);cu.position.y=.05;cu.castShadow=true;chair.add(cu);
[[-.1,-.1],[.1,-.1],[-.1,.1],[.1,.1]].forEach(p=>{const bt=new THREE.Mesh(new THREE.SphereGeometry(.012,8,8),M(0xb08d3c,.3,.9));bt.position.set(p[0],.11,p[1]);chair.add(bt)});
[[-.22,-.22],[.22,-.22],[-.22,.22],[.22,.22]].forEach(p=>{const l=lathe([[.015,0],[.022,.05],[.016,.12],[.028,.2],[.02,.3],[.026,.38],[.026,.44]],cm);l.position.set(p[0],-.48,p[1]);chair.add(l)});
box(.46,.025,.02,cm,0,-.3,-.22,chair);box(.46,.025,.02,cm,0,-.3,.22,chair);
[-.22,.22].forEach(x=>box(.04,.62,.04,cm,x,.33,.25,chair));box(.5,.07,.05,cm,0,.62,.25,chair);[-.22,.22].forEach(x=>{const f=new THREE.Mesh(new THREE.SphereGeometry(.03,12,10),cm);f.position.set(x,.67,.25);chair.add(f)});for(let i=-2;i<=2;i++)box(.03,.4,.02,cm,i*.08,.4,.25,chair);
[-.25,.25].forEach(x=>{box(.04,.04,.4,cm,x,.25,.04,chair);box(.03,.2,.03,cm,x,.15,-.14,chair)});
chair.position.set(1.4,.27,-1.4);chair.rotation.set(Math.PI/2*.92,.5,.3);S.add(chair);

// 遺体の位置を示すチョーク線(人体の輪郭)
const chalk=new THREE.LineBasicMaterial({color:0xe8e6df});
function loop(pts,ox,oz,rot){const v=pts.map(p=>{const c=Math.cos(rot),s=Math.sin(rot);return new THREE.Vector3(ox+p[0]*c-p[1]*s,.014,oz+p[0]*s+p[1]*c)});
 const l=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(v),chalk)}
function rect(l,w){return[[0,-w/2],[l,-w/2],[l,w/2],[0,w/2]]}
function circ(r,n=24){return Array.from({length:n},(_,i)=>[Math.cos(i/n*6.283)*r,Math.sin(i/n*6.283)*r])}
const BX=-.2,BZ=.6,BR=-.25;
function part(pts,dx,dz){const c=Math.cos(BR),s=Math.sin(BR);loop(pts,BX+dx*c-dz*s,BZ+dx*s+dz*c,BR)}
part(circ(.12),-.15,0);            // 頭
part(rect(.62,.44),0,0);           // 胴
part(rect(.95,.15),.62,-.12);      // 右脚
part(rect(.98,.15),.62,.14);       // 左脚
part([[0,0],[.45,-.1],[.55,-.28],[.45,-.3],[.28,-.18],[0,-.12]],.05,-.2); // 右腕(曲げ)
part(rect(.6,.12),.05,.34);        // 左腕

// 血痕の跡(ゲーム向けに抑えた表現: 暗い染みのみ)
const stainM=(()=>{const k=document.createElement('canvas');k.width=k.height=128;const g=k.getContext('2d');const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'#fff');r.addColorStop(.5,'#fff');r.addColorStop(1,'#000');g.fillStyle=r;g.fillRect(0,0,128,128);return new THREE.MeshStandardMaterial({color:0x3a0508,alphaMap:new THREE.CanvasTexture(k),transparent:true,roughness:.8,metalness:0,envMapIntensity:.2,emissive:0x000000,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})})();
function stain(x,z,r,sx=1,sz=1){const m=new THREE.Mesh(new THREE.CircleGeometry(r,28),stainM);m.rotation.x=-Math.PI/2;m.scale.set(sx,sz,1);m.position.set(x,.016,z);m.receiveShadow=true;S.add(m)}
stain(-.55,.78,.3,1.3,.9);stain(-.9,.6,.12);stain(-1.15,.45,.07);stain(-.3,1.1,.06);

// 壁の血飛沫アート: 中心の大きな飛散 + 弧を描く振り飛沫 + 垂れ跡
(function(){const k=document.createElement('canvas');k.width=2048;k.height=1024;const g=k.getContext('2d');g.scale(2,2);
 g.fillStyle='#3d0509';
 function drop(x,y,r,a,len){g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.ellipse(0,0,r*len,r,0,0,7);g.fill();g.restore()}
 // 中心の飛散(外側ほど小さく、放射方向に細長く)
 for(let i=0;i<130;i++){const a=Math.random()*6.283,d=Math.pow(Math.random(),1.5)*170;
  drop(500+Math.cos(a)*d*1.5,190+Math.sin(a)*d,Math.max(1.5,15-d*.07+Math.random()*4),a,1+d/55)}
 g.beginPath();g.ellipse(500,190,38,30,0,0,7);g.fill();
 // 振り飛沫の弧
 for(let i=0;i<70;i++){const t=i/69,x=110+800*t,y=400-300*Math.sin(t*1.6),a=Math.atan2(-300*1.6*Math.cos(t*1.6),800);
  drop(x+(Math.random()-.5)*14,y+(Math.random()-.5)*14,2+Math.random()*(5-t*2.5),a,2+Math.random()*2)}
 // 垂れ跡
 [[470,36],[500,26],[525,44],[445,30],[560,20],[600,16]].forEach(([x,w])=>{const len=60+Math.random()*190;
  g.fillRect(x-w/10,200,w/5,len);g.beginPath();g.arc(x,200+len,w/7+2,0,7);g.fill()});
 const m=new THREE.Mesh(new THREE.PlaneGeometry(2.6,1.3),(()=>{const k2=document.createElement('canvas');k2.width=2048;k2.height=1024;const g2=k2.getContext('2d');const tt=document.createElement('canvas');tt.width=512;tt.height=256;tt.getContext('2d').drawImage(k,0,0,512,256);g2.globalAlpha=.7;g2.drawImage(tt,0,0,2048,1024);g2.globalAlpha=1;g2.drawImage(k,0,0);return new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(k2),bumpMap:tex('wallpaper',1.08,.53),bumpScale:1.5,color:0xd8c8c0,transparent:true,roughness:.55,metalness:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})})());
 m.position.set(-.65,1.5,-3.395);m.receiveShadow=true;S.add(m);
 // 壁際の床に落ちた滴
 for(let i=0;i<9;i++)stain(-.9+Math.random()*.6,-3.2+Math.random()*.25,.015+Math.random()*.03);
 for(let i=0;i<30;i++){const t=i/29;stain(-.55-.1*t+Math.sin(t*6)*.08,.78-t*3.9,.07*(1-t*.5),1,2.4)}
})();

// 証拠: 割れたグラス/ペーパーナイフ/破れた手紙
const glassM=new THREE.MeshStandardMaterial({color:0xaed8ff,roughness:.05,transparent:true,opacity:.5});
for(let i=0;i<16;i++){const sh=new THREE.Shape();const a=.02+Math.random()*.04;sh.moveTo(0,0);sh.lineTo(a*(1+Math.random()),a*.3);sh.lineTo(a*.4,a*(1+Math.random()));
 const g=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.002,bevelEnabled:false}),glassM);g.rotation.x=-Math.PI/2+(Math.random()-.5)*.5;g.rotation.z=Math.random()*6;g.position.set(.8+Math.random()*.7,.006+Math.random()*.01,-.4+Math.random()*.7);g.castShadow=true;S.add(g)}
const gb=new THREE.Mesh(new THREE.CylinderGeometry(.04,.045,.02,20),glassM);gb.position.set(1.0,.012,-.1);S.add(gb);
const knife=new THREE.Group();
const bs=new THREE.Shape();bs.moveTo(0,-.016);bs.lineTo(.26,-.012);bs.quadraticCurveTo(.34,0,.36,.004);bs.lineTo(.26,.016);bs.lineTo(0,.016);
const blade=new THREE.Mesh(new THREE.ExtrudeGeometry(bs,{depth:.006,bevelEnabled:false}),M(0xc4c9d0,.15,1));blade.rotation.x=-Math.PI/2;blade.position.y=.006;blade.castShadow=true;knife.add(blade);
const hd=new THREE.Mesh(new THREE.CylinderGeometry(.016,.012,.12,14),M(0x2a1a10,.5));hd.rotation.z=Math.PI/2;hd.position.set(-.07,.014,0);hd.castShadow=true;knife.add(hd);
box(.015,.012,.06,brass,-.005,.012,0,knife);

const paper=makePaper(.3,.22,2025,0,.2,.009,-1.5,.4);
const paper2=makePaper(.14,.12,4242,1,.45,.012,-1.38,-.7);

/* ---------- ステージを明るくする ---------- */
S.fog=null;S.background=new THREE.Color(0x2a241e);
try{const k=document.createElement('canvas');k.width=256;k.height=128;const g=k.getContext('2d');const gr=g.createLinearGradient(0,0,0,128);gr.addColorStop(0,'#fff6ea');gr.addColorStop(.5,'#b8a898');gr.addColorStop(1,'#4a3c30');g.fillStyle=gr;g.fillRect(0,0,256,128);
 const t=new THREE.CanvasTexture(k);t.mapping=THREE.EquirectangularReflectionMapping;const pm=new THREE.PMREMGenerator(R);S.environment=pm.fromEquirectangular(t).texture;pm.dispose()}catch(e){}
moon.color.set(0xfff0e0);moon.intensity=.9;moon.castShadow=false;
lamp.visible=bulb.visible=lampGlow.visible=true;lamp.castShadow=false;lamp.intensity=1.4;lcone.visible=false;
S.add(new THREE.HemisphereLight(0xfff3e4,0x5c4838,1.05));
S.add(new THREE.AmbientLight(0xffffff,.2));
const key=new THREE.DirectionalLight(0xfff8f0,1.25);key.position.set(1.2,4.6,.75+4.2);key.target.position.set(0,0,.75-.4);
key.castShadow=true;const sc=key.shadow.camera;sc.left=-4.6;sc.right=4.6;sc.top=3.2;sc.bottom=-3.2;sc.near=.5;sc.far=14;
key.shadow.mapSize.set(MOBILE?1024:2048,MOBILE?1024:2048);key.shadow.bias=-.0004;key.shadow.normalBias=.02;S.add(key,key.target);
{const pl=new THREE.PointLight(0xfff0d8,1.1,11,1.3);pl.position.set(0,2.85,.6);S.add(pl);
 const fx=new THREE.Mesh(new THREE.CylinderGeometry(.28,.34,.06,24),new THREE.MeshBasicMaterial({color:0xfff4e0}));fx.position.set(0,3.08,.6);S.add(fx);
 const rod=new THREE.Mesh(new THREE.CylinderGeometry(.01,.01,.1,6),brass);rod.position.set(0,3.13,.6);S.add(rod)}
shaftM.opacity=.05;dust.material.opacity=.18;
// 明るくすると血痕がピンクに見えるので、色を暗く締める
stainM.color.set(0x0e0103);stainM.envMapIntensity=0;
S.traverse(o=>{const m=o.material;if(m&&m.transparent&&m.bumpMap&&m.map&&m.map.isCanvasTexture){m.map.encoding=THREE.sRGBEncoding;m.map.needsUpdate=true;m.needsUpdate=true}});

