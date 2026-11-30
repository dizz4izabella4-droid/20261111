// Exact front surface queries in XY, indexed spatially; no breast-size search limit.
export function createChestEnvelope(body){
 const cell=Math.max(.008,body.H*.01),bins=new Map(),ybins=new Map(),triangles=body.torsoTriangles||[],minY=Math.min(body.J.spine[1]-.025,body.J.hips?.[1]??Infinity),maxY=body.J.neck[1]+.015;
 for(const tri of triangles){const p=tri.points;if(Math.max(...p.map(v=>v[1]))<minY||Math.min(...p.map(v=>v[1]))>maxY)continue;
  for(let y=Math.floor(Math.min(...p.map(v=>v[1]))/cell);y<=Math.floor(Math.max(...p.map(v=>v[1]))/cell);y++){if(!ybins.has(y))ybins.set(y,[]);ybins.get(y).push(tri);}
  const den=(p[1][1]-p[2][1])*(p[0][0]-p[2][0])+(p[2][0]-p[1][0])*(p[0][1]-p[2][1]);if(Math.abs(den)<1e-12)continue;
  const t={...tri,den};
  for(let y=Math.floor(Math.min(...p.map(v=>v[1]))/cell);y<=Math.floor(Math.max(...p.map(v=>v[1]))/cell);y++)for(let x=Math.floor(Math.min(...p.map(v=>v[0]))/cell);x<=Math.floor(Math.max(...p.map(v=>v[0]))/cell);x++){
   const key=x+','+y;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(t);
  }
 }
 const front=(x,y)=>{
  if(y<minY||y>maxY)return -Infinity;let front=-Infinity;
  for(const t of bins.get(Math.floor(x/cell)+','+Math.floor(y/cell))||[]){const [a,b,c]=t.points,u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/t.den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/t.den,w=1-u-v;
   if(u>=-1e-6&&v>=-1e-6&&w>=-1e-6)front=Math.max(front,u*a[2]+v*b[2]+w*c[2]+(t.offset||0));
  }
  return front;
 };
 front.centerX=body.J.spine[0];front.centerZ=body.J.spine[2];
 front.radial=(x,y,z)=>{
  if(y<minY||y>maxY)return -Infinity;
  const vx=x-front.centerX,vz=z-front.centerZ,len=Math.hypot(vx,vz);if(len<1e-9)return -Infinity;const dx=vx/len,dz=vz/len;let radius=-Infinity;
  for(const t of ybins.get(Math.floor(y/cell))||[]){
   const points=[];
   for(let k=0;k<3;k++){const a=t.points[k],b=t.points[(k+1)%3];if(y<Math.min(a[1],b[1])-1e-8||y>Math.max(a[1],b[1])+1e-8)continue;
    if(Math.abs(b[1]-a[1])<1e-10){points.push([a[0],a[2]],[b[0],b[2]]);continue;}
    const f=(y-a[1])/(b[1]-a[1]),p=[a[0]+(b[0]-a[0])*f,a[2]+(b[2]-a[2])*f];if(!points.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<1e-8))points.push(p);
   }
   if(points.length<2)continue;const [a,b]=points,ex=b[0]-a[0],ez=b[1]-a[1],den=dx*ez-dz*ex;if(Math.abs(den)<1e-12)continue;
   const ax=a[0]-front.centerX,az=a[1]-front.centerZ,r=(ax*ez-az*ex)/den,u=(ax*dz-az*dx)/den;
   if(r>0&&u>=-1e-6&&u<=1+1e-6)radius=Math.max(radius,r+(t.offset||0));
  }
  return radius;
 };
 return front;
}
