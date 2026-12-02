const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');let seed=20261202;
const math=Object.create(Math);math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
const ctx=vm.createContext({Math:math});vm.runInContext(fs.readFileSync(path.join(root,'learning-data.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'gen.js'),'utf8')+'\nthis.api={LearningMath,G,GE,G0};',ctx);
const {LearningMath:M,G,GE,G0}=ctx.api;
const samples=[M.fraction({n1:1,d1:2,n2:1,d2:4}),M.fraction({n1:1,d1:3,n2:1,d2:5,op:'subtract'}),M.fraction({n1:1,d1:2,n2:1,d2:6,format:'numerator'}),M.signed({a:-3,d:5}),M.signed({a:3,d:-5,sub:true}),M.equation({a:3,b:4,x:5}),M.equation({a:4,b:-9,x:-3}),M.equation({a:2,b:5,x:6,box:true})];
const gcd=(a,b)=>b?gcd(b,a%b):Math.abs(a);
const relation=(a,b)=>a%b===0||b%a===0?'multiple':gcd(a,b)===1?'coprime':'shared';
let tested=0;
for(const original of samples)for(let i=0;i<100;i++){
 const p=M.variant(original);assert(p);assert.notEqual(p.q,original.q);assert.equal(p.learning.templateId,original.learning.templateId);assert(Number.isFinite(p.a));assert(!/NaN|Infinity/.test(p.e));
 const v=p.learning.params,o=original.learning.params;let expected;
 if(p.learning.templateId.startsWith('frac.')) {assert(v.d1&&v.d2&&v.d1!==v.d2);assert.equal(relation(v.d1,v.d2),relation(o.d1,o.d2));assert.equal(Math.sign(v.d1-v.d2),Math.sign(o.d1-o.d2));const d=v.d1/gcd(v.d1,v.d2)*v.d2;expected=v.n1*d/v.d1+(v.op==='add'?1:-1)*v.n2*d/v.d2;if(v.format!=='numerator')expected/=d;}
 else if(p.learning.templateId.startsWith('signed.')){expected=v.a+v.d;assert.equal(Math.sign(v.a),Math.sign(o.a));assert.equal(Math.sign(v.d),Math.sign(o.d));assert.equal(Math.sign(expected),Math.sign(o.a+o.d))}
 else {expected=v.x;assert.equal(Math.sign(v.a*v.x+v.b),Math.sign(o.a*o.x+o.b));assert(p.e.replace(/−/g,'-').includes(String(v.a*v.x)));assert(p.q.includes(String(Math.abs(v.a*v.x+v.b))))}
 assert(Math.abs(p.a-expected)<1e-9);assert(M.correct(p.s,p.a));
 const rebuilt=M.registry[p.learning.templateId].build(v);assert.equal(rebuilt.q,p.q);assert.equal(rebuilt.e,p.e);assert.equal(rebuilt.a,p.a);
 assert(M.basics(p).length<=3);for(const b of M.basics(p)){assert(b.explain&&b.solution&&b.conceptId);assert(M.correct(String(b.answer),b.answer))}tested++;
}
for(const k of Object.keys(G))for(let L=1;L<=3;L++)for(let i=0;i<100;i++){const p=G[k](L);assert(typeof p.q==='string'&&p.q);assert(Number.isFinite(p.a));assert(p.e&&p.h)}
assert.equal(GE.frac(1).learning,undefined);assert.equal(GE.frac(2).learning,undefined);assert.equal(GE.eq(2).learning,undefined);
for(const s of ['1/0','0/0','NaN','Infinity','2+3',''])assert(!M.correct(s,0));assert(M.correct('２／４',.5));assert(M.correct('6/8',.75));
// A deterministic source that can only reproduce the current question must stop at 20 tries.
for(const p of [M.fraction({n1:1,d1:2,n2:1,d2:4}),M.signed({a:-1,d:2}),M.equation({a:2,b:1,x:1})]) {
 let calls=0;math.random=()=>{calls++;return 0};assert.equal(M.variant(p),null);assert(calls<=20);
}
console.log(`PASS: 同型 ${tested}例（8条件×100・固定seed）、既存14単元×3Lv×100例、分数同値・不正入力`);
