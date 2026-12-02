'use strict';
const assert=require('node:assert/strict');
const q=require('../quadratic.js');
let checks=0;function check(name,fn){fn();checks++;console.log('PASS',name);}
check('11 scenes / 9 main / 17 fixed questions / 3 reasons',()=>{
 assert.equal(q.SCENES.length,11);assert.equal(q.MAIN.length,9);assert.equal(q.QUESTIONS.length,17);assert.equal(q.REASONS.length,3);
 assert.equal(new Set(q.QUESTIONS.map(p=>p.id)).size,17);
 for(const s of q.SCENES){assert(s.prediction);assert(s.predictionOptions.includes('分からない'));for(const line of s.lines){assert(line.id);assert(line.view);assert(line.text);}}
});
check('Equivalent forms at negative, zero, positive and fractional x',()=>{
 for(const x of [-5,-2,-.5,0,1,2,3,4,7.5]){assert.equal(x*x-4*x+3,(x-2)**2-1);assert((x-1)*(x-3)===(x-2)**2-1);assert.equal(2*x*x-8*x+5,2*(x-2)**2-3);}
});
check('Area model including allowed positive sides and algebraic negative x',()=>{
 for(const x of [-4,-3,-1,0,1,2,3,4])assert.equal(x*x+6*x+9,(x+3)**2);
 for(const x of [1,2,3,4]){assert(x>0);assert.equal(x*x+3*x+3*x+9,(x+3)**2);}
});
check('All four domain extrema, including tied endpoints',()=>{
 assert.deepEqual(q.extrema(null,null),{min:-1,minX:[2],max:null,maxX:[]});
 assert.deepEqual(q.extrema(0,3),{min:-1,minX:[2],max:3,maxX:[0]});
 assert.deepEqual(q.extrema(3,5),{min:0,minX:[3],max:8,maxX:[5]});
 assert.deepEqual(q.extrema(0,4),{min:-1,minX:[2],max:3,maxX:[0,4]});
});
check('Discriminant and unique tangent root',()=>{
 assert.deepEqual(q.roots(3),{d:4,x:[1,3]});assert.deepEqual(q.roots(4),{d:0,x:[2]});assert.deepEqual(q.roots(5),{d:-4,x:[]});
});
check('Inequalities with two roots, sign and equality',()=>{
 const known={
 '1,<':['1＜x＜3',[[1,3]],[]], '1,≤':['1≦x≦3',[[1,3]],[1,3]],
 '1,>':['x＜1 または x＞3',[[-Infinity,1],[3,Infinity]],[]], '1,≥':['x≦1 または x≧3',[[-Infinity,1],[3,Infinity]],[1,3]],
 '-1,<':['x＜1 または x＞3',[[-Infinity,1],[3,Infinity]],[]], '-1,≤':['x≦1 または x≧3',[[-Infinity,1],[3,Infinity]],[1,3]],
 '-1,>':['1＜x＜3',[[1,3]],[]], '-1,≥':['1≦x≦3',[[1,3]],[1,3]]};
 for(const [key,[text,intervals,points]]of Object.entries(known)){const [a,op]=key.split(','),r=q.inequality('roots',+a,op);assert.equal(r.text,text);assert.deepEqual(r.intervals,intervals);assert.deepEqual(r.points,points);}
 assert.deepEqual(q.inequality('roots',-1,'=').points,[1,3]);
});
check('No roots / one root inequality exceptions',()=>{
 for(const [example,texts]of [['positive',['解なし','解なし','すべての実数','すべての実数']],['tangent',['解なし','x＝0','x≠0','すべての実数']]])for(const [i,op]of ['<','≤','>','≥'].entries())assert.equal(q.inequality(example,1,op).text,texts[i]);
 const test=q.inequality('tangent',1,'>');assert(!test.test(0));assert(test.test(1));
});
check('Every fixed answer and incorrect candidate combination is handled',()=>{
 const expected={P01:0,P02:0,P03:0,P04:0,P05:0,P06:0,P07:0,P08:['0','3'],P09:0,P10:0,P11:0,P12:0,P13:['−1','2'],S01:0,S02:0,D01:['−1','2'],D02:['3','0と4']};
 for(const p of q.QUESTIONS){assert.deepEqual(p.a,expected[p.id]);assert(q.answerFeedback(p,expected[p.id]).ok);if(p.o)p.o.forEach((o,i)=>{const result=q.answerFeedback(p,i);assert.equal(result.ok,i===p.a);assert(result.message);});else for(const y of p.ys)for(const x of p.xs){const r=q.answerFeedback(p,[y,x]);assert.equal(r.ok,y===p.a[0]&&x===p.a[1]);assert(r.message);}}
 assert.match(q.answerFeedback(q.QUESTIONS.find(p=>p.id==='P02'),1).message,/符号/);
 assert.match(q.answerFeedback(q.QUESTIONS.find(p=>p.id==='P03'),1).message,/順番/);
});
check('First answer survives retries, hints, solution and review priority',()=>{
 const s=q.readStore({getItem:()=>null});q.record(s,'P02','answer',false,'first');q.record(s,'P02','answer',true,'second');q.record(s,'P03','hint');q.record(s,'P04','solution');
 assert.equal(s.questions.P02.firstCorrect,false);assert.equal(s.questions.P02.lastCorrect,true);assert.equal(s.questions.P02.attempts,2);assert.equal(s.questions.P03.hintUsed,true);assert.equal(s.questions.P03.attempts,0);assert.equal(s.questions.P04.solutionSeen,true);
 assert.deepEqual(q.reviewOrder(s).slice(0,3),['P02','P03','P04']);
});
check('Storage validation / denied / corrupt / unknown / clamped position',()=>{
 for(const value of [null,'{bad','null','[]','{"version":2}','{"version":1,"last":{"scene":"bogus","line":2}}'])assert.equal(q.readStore({getItem:()=>value}).last,null);
 assert.equal(q.readStore({getItem(){throw Error('denied')}}).version,1);
 const r=q.readStore({getItem:()=>JSON.stringify({version:1,last:{scene:'points',line:999,phase:'explore'},questions:{P01:{attempts:-2,firstCorrect:'yes',hintUsed:true},Unknown:{attempts:6}}})});
 assert.equal(r.last.line,5);assert.equal(r.questions.P01.attempts,0);assert.equal(r.questions.P01.firstCorrect,null);assert(!r.questions.Unknown);
});
console.log(`${checks} groups passed`);
