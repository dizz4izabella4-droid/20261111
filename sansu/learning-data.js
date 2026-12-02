// 型を明示した教材。既存の問題本文から型や手順を推測しない。
const LearningMath = (() => {
  const gcd = (a,b) => b ? gcd(b,a%b) : Math.abs(a);
  const lcm = (a,b) => a/gcd(a,b)*b;
  const r = (a,b) => a+Math.floor(Math.random()*(b-a+1));
  const sign = n => n<0?'−'+(-n):String(n);
  const sg = n => '('+(n<0?'−':'+')+Math.abs(n)+')';
  const frac = (n,d) => {const g=gcd(n,d); return n/g+'/'+d/g};
  const step = (id,text,conceptId) => ({id,text,conceptId});
  function finish(q,a,s,h,params,templateId,steps,p) {
    return {q,a,s,h,e:steps.map((s,i)=>(i+1)+'. '+s.text).join('\n'),p,
      learning:{templateId,conceptIds:[...new Set(steps.map(s=>s.conceptId))],params,steps}};
  }
  function fraction(v) {
    const {n1,d1,n2,d2,op='add',format='value'}=v, d=lcm(d1,d2), A=n1*d/d1,B=n2*d/d2,n=op==='add'?A+B:A-B;
    const sym=op==='add'?'+':'−', params={n1,d1,n2,d2,op,format};
    const steps=[step('equivalent',`${n1}/${d1} = ${A}/${d}。分母と分子を同じ ${d/d1} 倍にしても量は同じ。`,'frac.equivalent'),
      step('align',`${n2}/${d2} = ${B}/${d}。分け方を ${d} 分の形にそろえる。`,'frac.commonDenominator'),
      step('calculate',`${A}/${d} ${sym} ${B}/${d} = ${n}/${d} = ${frac(n,d)}。${format==='numerator'?'□に入る分子は '+n+'。':''}`,'frac.numerator')];
    return finish(`${n1}/${d1} ${sym} ${n2}/${d2} = ${format==='numerator'?'□/'+d:'?（分数で入力）'}`,format==='numerator'?n:n/d,format==='numerator'?String(n):frac(n,d),
      '分母は分け方。分け方をそろえてから、分子を計算しよう。',params,'frac.'+op+'.unlike',steps);
  }
  function signed(v) {
    const {a,d,sub=false}=v, expr=sg(a)+(sub?' − '+sg(-d):' + '+sg(d));
    const steps=[];
    if(sub)steps.push(step('rewrite',`${expr} = ${sg(a)} + ${sg(d)}。ひく数の符号を反対にしたたし算に直す。`,'signed.direction'));
    steps.push(step('position',`数直線で ${sign(a)} の位置から出発する。`,'signed.position'),
      step('direction',`${sg(d)} をたすと ${d>0?'右':'左'}へ ${Math.abs(d)} マス進む。`,'signed.direction'),
      step('arrive',`到着位置は ${sign(a+d)}。`,'signed.move'));
    return finish(expr+' = ?',a+d,String(a+d),'正の数をたすと右へ、負の数をたすと左へ。ひき算は符号を反対にしたたし算に直そう。',
      {a,d,sub},sub?'signed.subtract':'signed.add',steps,{t:'nl',a,d,expr,note:sub?'ひく数の符号を反対にしたたし算に直します。':''});
  }
  function equation(v) {
    const {a,b,x,box=false}=v,c=a*x+b, sym=b<0?' − ':' + ',symbol=box?'□':'x';
    const steps=[step('balance',`等式はつり合い。両辺に同じ操作をすると、等しい関係を保てる。`,'eq.balance'),
      step('subtract',`両辺${b>0?'から '+b+' を引く':'に '+(-b)+' をたす'}。${a}${symbol} = ${sign(c)} ${b>0?'−':'+'} ${Math.abs(b)} = ${sign(a*x)}。`,'eq.sameOperation'),
      step('divide',`両辺を ${a} で割る。${symbol} = ${sign(a*x)} ÷ ${a} = ${sign(x)}。`,'eq.divide'),
      step('check',`確かめ: ${a} × (${sign(x)}) ${sym} ${Math.abs(b)} = ${sign(c)}。`,'eq.divide')];
    return finish(`${a}${box?' × □':'x'}${sym}${Math.abs(b)} = ${sign(c)}`,x,String(x),'両辺に同じ操作をしよう。数の項を取り除いたあと、両辺を係数で割る。',
      {a,b,x,box},'eq.ax+b=c',steps,!box&&x>0&&b>0&&c<=60?{t:'lin',a,b,x}:undefined);
  }
  const registry=Object.assign(Object.create(null),{
    'frac.add.unlike':{name:'異分母分数のたし算',k:'frac',L:3,build:fraction},
    'frac.subtract.unlike':{name:'異分母分数のひき算',k:'frac',L:3,build:fraction},
    'signed.add':{name:'正負の数のたし算',k:'calc',L:1,build:signed},
    'signed.subtract':{name:'正負の数のひき算',k:'calc',L:1,build:signed},
    'eq.ax+b=c':{name:'一次方程式 ax+b=c',k:'alg',L:1,build:equation}
  });
  function variant(p) {
    const m=p.learning, entry=m&&registry[m.templateId]; if(!entry)return null;
    const v=m.params;
    for(let i=0;i<20;i++) {
      let n;
      if(m.templateId.startsWith('frac.')) {
        // 元の分母の関係（倍数/互いに素/共通因数あり）と分子回答形式を保つ。
        const relation=(a,b)=>a%b===0||b%a===0?'multiple':gcd(a,b)===1?'coprime':'shared';
        const rel=relation(v.d1,v.d2), pairs=[];
        for(let a=2;a<=8;a++)for(let b=2;b<=8;b++)if(a!==b&&relation(a,b)===rel&&Math.sign(a-b)===Math.sign(v.d1-v.d2))pairs.push([a,b]);
        const [d1,d2]=pairs[r(0,pairs.length-1)];
        n=fraction({...v,d1,d2});
      } else if(m.templateId.startsWith('signed.')) {
        const pairs=[]; for(let a=1;a<=9;a++)for(let d=1;d<=9;d++) {
          const A=Math.sign(v.a)*a,D=Math.sign(v.d)*d;
          if(Math.abs(A+D)<=10 && Math.sign(A+D)===Math.sign(v.a+v.d))pairs.push([A,D]);
        }
        const [a,d]=pairs[r(0,pairs.length-1)]; n=signed({...v,a,d});
      } else {
        const triples=[],xs=v.x===0?[0]:Array.from({length:v.box?11:9},(_,i)=>Math.sign(v.x)*(i+(v.box?2:1)));
        for(let a=2;a<=6;a++)for(let j=1;j<=(v.box?15:12);j++)for(const x of xs) {
          const b=Math.sign(v.b)*j;
          if(Math.sign(a*x+b)===Math.sign(v.a*v.x+v.b))triples.push({a,b,x});
        }
        if(!triples.length)return null;
        n=equation({...v,...triples[r(0,triples.length-1)]});
      }
      if(n.q!==p.q)return n;
    }
    return null;
  }
  const item=(conceptId,title,explain,q,answer,solution,choices)=>({conceptId,title,explain,q,answer,solution,choices});
  function basics(p) {
    const v=p.learning.params,id=p.learning.templateId;
    if(id.startsWith('frac.')) {
      const d=lcm(v.d1,v.d2),A=v.n1*d/v.d1,B=v.n2*d/v.d2,op=v.op==='subtract'?'−':'+',n=v.op==='subtract'?A-B:A+B;
      return [item('frac.equivalent','同じ量の分数','分母は分け方。分母と分子を同じ数だけ倍にすると量は変わりません。',`${v.n1}/${v.d1} = □/${d}。□は？`,A,`${v.n1} × ${d/v.d1} = ${A}。`),
        item('frac.commonDenominator','分母をそろえる','分け方をそろえると、同じ大きさの1個分として数えられます。',`${v.n2}/${v.d2} = □/${d}。□は？`,B,`${v.n2} × ${d/v.d2} = ${B}。`),
        item('frac.numerator','分子の加減算','分母がそろったら、分母はそのまま分子を計算します。',`${A}/${d} ${op} ${B}/${d} = □/${d}。□は？`,n,`${A} ${op} ${B} = ${n}。分母は ${d} のまま。`)];
    }
    if(id.startsWith('signed.'))return [
      item('signed.position','数直線上の位置','0より右は正、左は負です。位置と移動を分けて考えましょう。',`${sign(v.a)} は0のどちら側？`,v.a>0?'右':'左',`${sign(v.a)} は0の${v.a>0?'右':'左'}側。`,['左','右']),
      item('signed.direction','符号と移動方向',v.sub?'ひき算は、ひく数の符号を反対にしたたし算に直します。':'正の数をたすと右、負の数をたすと左に進みます。',`${v.sub?sg(v.a)+' − '+sg(-v.d)+' = ':''}${sg(v.a)} + ${sg(v.d)}。どちらへ進む？`,v.d>0?'右':'左',`${sg(v.d)} をたすので${v.d>0?'右':'左'}へ ${Math.abs(v.d)}。`,['左','右']),
      item('signed.move','到着位置','出発点から、向きを決めて数の大きさだけ進みます。',`${sign(v.a)} から${v.d>0?'右':'左'}へ ${Math.abs(v.d)}。到着位置は？`,v.a+v.d,`${sign(v.a)} + (${sign(v.d)}) = ${sign(v.a+v.d)}。`)];
    const c=v.a*v.x+v.b;
    return [item('eq.balance','等式のつり合い','等号の左右は同じ値です。片側だけ変えるとつり合いが崩れます。',`左辺から ${Math.abs(v.b)} を引いたら、右辺には？`,`${Math.abs(v.b)}を引く`,`両辺から同じ ${Math.abs(v.b)} を引くと等しいまま。`,[`${Math.abs(v.b)}を引く`,`${Math.abs(v.b)}をたす`,'何もしない']),
      item('eq.sameOperation','両辺に同じ加減算','数の項をなくすには、両辺に同じ逆の計算をします。',`${p.q}。両辺${v.b>0?'から '+v.b+' を引いた':'に '+(-v.b)+' をたした'}右辺は？`,v.a*v.x,`${sign(c)} ${v.b>0?'−':'+'} ${Math.abs(v.b)} = ${sign(v.a*v.x)}。`),
      item('eq.divide','係数で割る','xの何倍かが分かったら、両辺を同じ係数で割ります。',`${v.a}x = ${sign(v.a*v.x)}。xは？`,v.x,`両辺を ${v.a} で割って x = ${sign(v.x)}。`)];
  }
  function probes(p) {const b=basics(p);return p.learning.templateId.startsWith('eq.')?b.slice(1):p.learning.templateId.startsWith('signed.')?b.slice(1):[b[0],b[2]]}
  function value(s) {
    s=String(s).trim().replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/[−－]/g,'-').replace(/／/g,'/').replace(/．/g,'.');
    const m=s.match(/^([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)$/);
    if(m)return Number(m[2])?Number(m[1])/Number(m[2]):NaN;
    return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)?Number(s):NaN;
  }
  const correct=(s,a)=>typeof a==='number'?Number.isFinite(value(s))&&Math.abs(value(s)-a)<1e-6:String(s)===a;
  return {registry,fraction,signed,equation,variant,basics,probes,value,correct};
})();
