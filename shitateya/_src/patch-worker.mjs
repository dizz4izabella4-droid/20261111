import {readFileSync,writeFileSync} from 'node:fs';
const html=new URL('../index.html',import.meta.url),text=readFileSync(html,'utf8');
let worker=text.match(/<script type="text\/plain" id="worker-src">([\s\S]*?)<\/script>/)[1];
if(!worker.includes('// tailor-fit-v2')){
 worker=worker.replace('Qt=Ht(a.bytes)','Qt=a.analysis||Ht(a.bytes)');
 worker=worker.replace('[-o,-.04,-.88*b],[o,u.H+.07,.62*b]','[-o,-.04,Math.min(-.88*b,u.zmin-.06*b)],[o,u.H+.07,Math.max(.62*b,u.zmax+.06*b)]');
 worker=worker.replace('A=M(z=>z==="head")||','A=u.headFit?{mn:[u.headFit.centerX-u.headFit.radiusX,u.headFit.bottom,u.headFit.centerZ-u.headFit.radiusZ],mx:[u.headFit.centerX+u.headFit.radiusX,u.headFit.top,u.headFit.centerZ+u.headFit.radiusZ]}:M(z=>z==="head")||');
 worker=worker.replace('hx:Math.max(-A.mn[0],A.mx[0])','hx:(A.mx[0]-A.mn[0])/2');
 const original='C=(z,U,I,N=.35)=>{let g=.01;for(;g<N&&_.at(z[0]+U[0]*g,z[1]+U[1]*g,z[2]+U[2]*g)<I;)g+=.0015;return g}';
 const improved='frontSurface=createChestEnvelope(u),C=(z,U,I,N=.35)=>{let g=.01;N=N>=.25?Math.max(N,(u.zmax-u.zmin)+.05):N;for(;g<N&&_.at(z[0]+U[0]*g,z[1]+U[1]*g,z[2]+U[2]*g)<I;)g+=.0015;if(U[2]>.05&&z[1]>m.spine[1]-.03&&z[1]<m.neck[1]){const limit=Math.min(1.2,Math.max(N,(u.zmax-z[2]+.04)/U[2]));for(let d=limit;d>g;d-=.006)if(z[2]+U[2]*d<=frontSurface(z[0]+U[0]*d,z[1]+U[1]*d)+I){g=d+.006;break;}}return g}';
 if(!worker.includes(original))throw Error('Cloth worker march hook changed');worker=worker.replace(original,improved);
 worker=worker.replace('self.onmessage=async',readFileSync(new URL('surface.js',import.meta.url),'utf8').replace(/^export /gm,'')+'\n// tailor-fit-v2\nself.onmessage=async');
 writeFileSync(html,text.replace(/(<script type="text\/plain" id="worker-src">)[\s\S]*?(<\/script>)/,(_,a,b)=>a+worker+b));
}

// Keep the shared surface query synchronized when its source changes.
const current=readFileSync(html,'utf8'),surface=readFileSync(new URL('surface.js',import.meta.url),'utf8').replace(/^export /gm,'');
writeFileSync(html,current.replace(/\/\/ Exact front surface queries in XY,[\s\S]*?\/\/ tailor-fit-v2/,surface+'\n// tailor-fit-v2'));

const latest=readFileSync(html,'utf8');
const fixed=latest.replace('N=Math.max(N,(u.zmax-u.zmin)+.05);','N=N>=.25?Math.max(N,(u.zmax-u.zmin)+.05):N;').replace('i=C([0,p+.025*b,P],[1,0,0],0,.12),f=C([0,p+.025*b,P],[0,0,1],0,.12)','i=u.neckFit?.radiusX||C([0,p+.025*b,P],[1,0,0],0,.12),f=u.neckFit?.radiusZ||C([0,p+.025*b,P],[0,0,1],0,.12)');
writeFileSync(html,fixed);
