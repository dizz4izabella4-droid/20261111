/* 数学I 二次関数の図と会話。外部通信・ビルド依存なし。 */
(function (root) {
'use strict';
const KEY = 'mathI.quadratic.v1';
const MAIN = ['points','coefficient','shift','square-area','square-vertex','domain','roots','forms','inequality'];
const SCENES = [
  {
    "id": "prereq",
    "title": "負の数を2乗すると？",
    "lines": [
      {
        "id": "prereq-1",
        "speaker": "ミミ",
        "text": "−2の2乗は、−4じゃないの？",
        "view": "negative-base"
      },
      {
        "id": "prereq-2",
        "speaker": "先生",
        "text": "括弧の中をひとかたまりとして、2回掛けてみよう。",
        "view": "multiply-negative"
      },
      {
        "id": "prereq-3",
        "speaker": "ミミ",
        "text": "(−2)×(−2)だから、4になるんだ。",
        "view": "positive-result"
      },
      {
        "id": "prereq-4",
        "speaker": "先生",
        "text": "そう。−2²と書いた場合は、2を2乗した後にマイナスを付ける。括弧があるかで、2乗する範囲が変わるんだ。",
        "view": "outside-minus"
      }
    ],
    "prediction": "(−2)²は？",
    "predictionOptions": [
      "4",
      "−4",
      "分からない"
    ]
  },
  {
    "id": "points",
    "title": "式・表・グラフは同じ関係",
    "lines": [
      {
        "id": "points-1",
        "speaker": "ミミ",
        "text": "式とグラフって、別々に覚えるものなの？",
        "view": "x2-formula"
      },
      {
        "id": "points-2",
        "speaker": "先生",
        "text": "同じ関係を、違う形で表しているんだ。まず、xに2を入れてみよう。",
        "view": "x2-substitute"
      },
      {
        "id": "points-3",
        "speaker": "ミミ",
        "text": "2の2乗だから、yは4。",
        "view": "x2-table"
      },
      {
        "id": "points-4",
        "speaker": "先生",
        "text": "そう。横に2、縦に4進んだ場所に点を置く。これが式とグラフのつながりだよ。",
        "view": "x2-point"
      },
      {
        "id": "points-5",
        "speaker": "ミミ",
        "text": "−2でも4になった。同じ高さだ！",
        "view": "negative-point"
      },
      {
        "id": "points-6",
        "speaker": "先生",
        "text": "左右の点を比べると、グラフの形が見えてくるね。",
        "view": "smooth"
      }
    ],
    "prediction": "x＝−2の点は、x＝2の点と同じ高さになる？",
    "predictionOptions": [
      "同じ",
      "違う",
      "分からない"
    ]
  },
  {
    "id": "coefficient",
    "title": "aは一定の傾きではない",
    "lines": [
      {
        "id": "coefficient-1",
        "speaker": "ミミ",
        "text": "aって、一次関数で習った傾き？",
        "view": "coefficient-start"
      },
      {
        "id": "coefficient-2",
        "speaker": "先生",
        "text": "二次関数では、同じ意味ではないんだ。y＝x²の高さを見てみよう。",
        "view": "rise0"
      },
      {
        "id": "coefficient-3",
        "speaker": "ミミ",
        "text": "0、1、4、9。増える量が違うね。",
        "view": "rise3"
      },
      {
        "id": "coefficient-4",
        "speaker": "先生",
        "text": "そう。一定の傾きで進む直線とは違う。aは、同じxでの高さや、開く向きに関わっているんだ。",
        "view": "rise5"
      },
      {
        "id": "coefficient-5",
        "speaker": "ミミ",
        "text": "aを2にすると、同じ場所で高さが2倍になるんだね。",
        "view": "double"
      },
      {
        "id": "coefficient-6",
        "speaker": "先生",
        "text": "aが負になると、今度は下に開く。上に開く形を『下に凸』、下に開く形を『上に凸』と呼ぶよ。",
        "view": "negative"
      }
    ],
    "prediction": "y＝x²でxを1ずつ増やすと、yも同じ量ずつ増える？",
    "predictionOptions": [
      "はい",
      "いいえ",
      "分からない"
    ]
  },
  {
    "id": "shift",
    "title": "なぜx−2で右へ動く？",
    "lines": [
      {
        "id": "shift-1",
        "speaker": "ミミ",
        "text": "xから2を引くなら、左へ動きそうなのに……。",
        "view": "shift-start"
      },
      {
        "id": "shift-2",
        "speaker": "先生",
        "text": "かっこの中が0になるのは、xがいくつのときかな？",
        "view": "zero-question"
      },
      {
        "id": "shift-3",
        "speaker": "ミミ",
        "text": "2。2−2で0になる。",
        "view": "zero-at2"
      },
      {
        "id": "shift-4",
        "speaker": "先生",
        "text": "その場所で、2乗した値も0になる。だから、いちばん低い点が右の2へ移るんだ。",
        "view": "right2"
      },
      {
        "id": "shift-5",
        "speaker": "ミミ",
        "text": "符号だけ覚えるより、0になる場所を探せばいいんだね。",
        "view": "right2"
      },
      {
        "id": "shift-6",
        "speaker": "先生",
        "text": "その通り。最後に＋qを付けると、それぞれの点の高さがqだけ変わるよ。",
        "view": "up-q"
      }
    ],
    "prediction": "y＝(x−2)²のいちばん低い所は？",
    "predictionOptions": [
      "x＝−2",
      "x＝2",
      "分からない"
    ]
  },
  {
    "id": "square-area",
    "title": "平方完成で補うもの",
    "lines": [
      {
        "id": "square-area-1",
        "speaker": "ミミ",
        "text": "どうして6を半分にするの？",
        "view": "area-start"
      },
      {
        "id": "square-area-2",
        "speaker": "先生",
        "text": "6xを3xずつに分けて、正方形の二つの辺に付けてみよう。",
        "view": "split"
      },
      {
        "id": "square-area-3",
        "speaker": "ミミ",
        "text": "角だけ、四角く空いている。",
        "view": "gap"
      },
      {
        "id": "square-area-4",
        "speaker": "先生",
        "text": "そこは3×3だから9。9を足すと、一辺がx＋3の正方形になる。",
        "view": "fill9"
      },
      {
        "id": "square-area-5",
        "speaker": "ミミ",
        "text": "でも、勝手に9を足していいの？",
        "view": "added9"
      },
      {
        "id": "square-area-6",
        "speaker": "先生",
        "text": "元の式を表すには、その9を引いておくんだ。だから、x²＋6x＝(x＋3)²−9になる。",
        "view": "subtract9"
      }
    ],
    "prediction": "正方形にするため、角に補う面積は？",
    "predictionOptions": [
      "3",
      "6",
      "9",
      "分からない"
    ]
  },
  {
    "id": "square-vertex",
    "title": "平方完成すると何が分かる？",
    "lines": [
      {
        "id": "square-vertex-1",
        "speaker": "ミミ",
        "text": "形は変わったけど、これで何が分かるの？",
        "view": "original"
      },
      {
        "id": "square-vertex-2",
        "speaker": "先生",
        "text": "(x−2)²は、どんな実数を入れても0以上になる。",
        "view": "expand"
      },
      {
        "id": "square-vertex-3",
        "speaker": "ミミ",
        "text": "いちばん小さいときが0？",
        "view": "subtract4"
      },
      {
        "id": "square-vertex-4",
        "speaker": "先生",
        "text": "そう。x＝2で0になる。そこから1を引くから、yのいちばん小さい値は−1なんだ。",
        "view": "keep3"
      },
      {
        "id": "square-vertex-5",
        "speaker": "ミミ",
        "text": "だから頂点が、横に2、縦に−1なんだ！",
        "view": "vertex"
      }
    ],
    "prediction": "(x−2)²がいちばん小さくなる値は？",
    "predictionOptions": [
      "−1",
      "0",
      "2",
      "分からない"
    ]
  },
  {
    "id": "square-factor",
    "title": "外側の係数も掛ける",
    "lines": [
      {
        "id": "square-factor-1",
        "speaker": "ミミ",
        "text": "外の2は、2乗の所だけに掛けるの？",
        "view": "factor-start"
      },
      {
        "id": "square-factor-2",
        "speaker": "先生",
        "text": "括弧の中全体に掛かるよ。−4にも2が掛かる。",
        "view": "both-terms"
      },
      {
        "id": "square-factor-3",
        "speaker": "ミミ",
        "text": "だから、2(x−2)²−8になるんだね。",
        "view": "times2"
      },
      {
        "id": "square-factor-4",
        "speaker": "先生",
        "text": "その通り。迷ったら括弧を残して、一つずつ掛けよう。",
        "view": "combine"
      }
    ],
    "prediction": "2{(x−2)²−4}で、−4にも2を掛ける？",
    "predictionOptions": [
      "はい",
      "いいえ",
      "分からない"
    ]
  },
  {
    "id": "domain",
    "title": "使ってよい部分の最大・最小",
    "lines": [
      {
        "id": "domain-1",
        "speaker": "ミミ",
        "text": "いちばん低い所は、いつでも頂点じゃないの？",
        "view": "all-real"
      },
      {
        "id": "domain-2",
        "speaker": "先生",
        "text": "グラフ全体ではそうだね。でも今回は、xが3から5までの部分だけを使うんだ。",
        "view": "restricted"
      },
      {
        "id": "domain-3",
        "speaker": "ミミ",
        "text": "頂点のx＝2は、使えない！",
        "view": "outside"
      },
      {
        "id": "domain-4",
        "speaker": "先生",
        "text": "だから、使える部分の中で低い所を探す。この場合は、左端のx＝3だよ。",
        "view": "left-end"
      },
      {
        "id": "domain-5",
        "speaker": "ミミ",
        "text": "最小値は3？",
        "view": "location"
      },
      {
        "id": "domain-6",
        "speaker": "先生",
        "text": "3は場所を表すx。そこでの高さyは0だから、『x＝3のとき、最小値0』と答えるんだ。",
        "view": "value"
      },
      {
        "id": "domain-7",
        "speaker": "ミミ",
        "text": "最大値は、画面のいちばん上？",
        "view": "screen-top"
      },
      {
        "id": "domain-8",
        "speaker": "先生",
        "text": "画面の外でもグラフは続く。この関数は上へどこまでも高くなるから、実数全体では最大値がないんだ。",
        "view": "no-maximum"
      }
    ],
    "prediction": "3≦x≦5で、頂点のx＝2を答えに使える？",
    "predictionOptions": [
      "使える",
      "使えない",
      "分からない"
    ]
  },
  {
    "id": "roots",
    "title": "方程式の解と、x軸との共有点",
    "lines": [
      {
        "id": "roots-1",
        "speaker": "ミミ",
        "text": "交点を探すとき、どうしてyを0にするの？",
        "view": "root-start"
      },
      {
        "id": "roots-2",
        "speaker": "先生",
        "text": "x軸の上にある点は、どれも高さが0だからだよ。",
        "view": "axis-zero"
      },
      {
        "id": "roots-3",
        "speaker": "ミミ",
        "text": "じゃあ、式の答えが0になるxを探しているんだ。",
        "view": "zero-solutions"
      },
      {
        "id": "roots-4",
        "speaker": "先生",
        "text": "そう。それが二次方程式を解くこととつながる。",
        "view": "roots-two"
      },
      {
        "id": "roots-touch",
        "speaker": "先生",
        "text": "c＝4では、D＝0。グラフがx軸に接して、共有点は(2,0)の1個になるよ。",
        "view": "roots-touch"
      },
      {
        "id": "roots-5",
        "speaker": "ミミ",
        "text": "グラフが上へ動くと、交点がなくなった！",
        "view": "roots-none"
      },
      {
        "id": "roots-6",
        "speaker": "先生",
        "text": "高さ0になる場所がなくなったね。この場合、方程式には実数の解がないんだ。",
        "view": "no-real-roots"
      }
    ],
    "prediction": "x軸の上にある点のyは？",
    "predictionOptions": [
      "0",
      "その点のxと同じ",
      "分からない"
    ]
  },
  {
    "id": "forms",
    "title": "同じグラフ、違う書き方",
    "lines": [
      {
        "id": "forms-1",
        "speaker": "ミミ",
        "text": "式が違うのに、グラフが変わらない！",
        "view": "general"
      },
      {
        "id": "forms-2",
        "speaker": "先生",
        "text": "同じ関数を、違う形で書いているからだよ。",
        "view": "same"
      },
      {
        "id": "forms-3",
        "speaker": "ミミ",
        "text": "どの形を使えばいいの？",
        "view": "vertex-form"
      },
      {
        "id": "forms-4",
        "speaker": "先生",
        "text": "頂点を知りたいなら2乗の形。x軸との交点を知りたいなら、掛け算の形が役立つ。この例では、知りたいことに合わせて選べるんだ。",
        "view": "factored"
      },
      {
        "id": "forms-5",
        "speaker": "ミミ",
        "text": "頂点が同じなら、同じグラフ？",
        "view": "compare-question"
      },
      {
        "id": "forms-6",
        "speaker": "先生",
        "text": "頂点が同じでも、aが違えば別の放物線になる。もう一つの点などを調べて、aも決める必要があるよ。",
        "view": "compare-a"
      }
    ],
    "prediction": "式の形を変えると、別のグラフになる？",
    "predictionOptions": [
      "なる",
      "ならない",
      "分からない"
    ]
  },
  {
    "id": "inequality",
    "title": "答えは点から範囲へ",
    "lines": [
      {
        "id": "inequality-1",
        "speaker": "ミミ",
        "text": "方程式では1と3が答えだったのに、今度は間も全部？",
        "view": "roots-only"
      },
      {
        "id": "inequality-2",
        "speaker": "先生",
        "text": "今度は『高さが0より低い場所』を探すからだよ。",
        "view": "below"
      },
      {
        "id": "inequality-3",
        "speaker": "ミミ",
        "text": "1と3の間では、線がx軸の下にあるね。",
        "view": "between"
      },
      {
        "id": "inequality-4",
        "speaker": "先生",
        "text": "だから、この例の答えは1＜x＜3になる。",
        "view": "strict"
      },
      {
        "id": "inequality-7",
        "speaker": "ミミ",
        "text": "≦に変えると、何が増えるの？",
        "view": "equal-question"
      },
      {
        "id": "inequality-8",
        "speaker": "先生",
        "text": "高さ0の点も含まれる。だから、境目の1と3も答えに入るんだ。",
        "view": "inclusive"
      },
      {
        "id": "inequality-5",
        "speaker": "ミミ",
        "text": "じゃあ、＜0ならいつでも間？",
        "view": "reverse-question"
      },
      {
        "id": "inequality-6",
        "speaker": "先生",
        "text": "開く向きが逆なら、下にあるのは外側になる。『間』と決める前に、グラフの上下を見よう。",
        "view": "reverse"
      }
    ],
    "prediction": "「＜0」の答えは、y＝0になる2点だけ？",
    "predictionOptions": [
      "2点だけ",
      "範囲になる",
      "分からない"
    ]
  }
];
const BY_SCENE = Object.fromEntries(SCENES.map(s => [s.id,s]));
const number = n => String(+Number(n).toFixed(3)).replace('-', '−');
const signed = n => n < 0 ? '−'+number(-n) : '＋'+number(n);
const vertexFormula = (a,p,q) => `y＝${a===1?'':a===-1?'−':number(a)}(x${signed(-p)})²${q?signed(q):''}`;
const f = x => (x-2)**2-1;
function extrema(lo, hi) {
  if (lo === null || hi === null) return {min:-1,minX:[2],max:null,maxX:[]};
  const xs = [...new Set([lo,hi,...(lo<=2 && hi>=2?[2]:[])])];
  const min=Math.min(...xs.map(f)),max=Math.max(...xs.map(f));
  return {min,minX:xs.filter(x=>f(x)===min),max,maxX:xs.filter(x=>f(x)===max)};
}
function roots(c) { const d=16-4*c;return {d,x:d<0?[]:d===0?[2]:[2-Math.sqrt(d)/2,2+Math.sqrt(d)/2]}; }
function inequality(example, sign, op) {
  const eq=op==='=',include=op==='≤'||op==='≥'||eq,negative=op==='<'||op==='≤';
  const test=y=>eq?Math.abs(y)<1e-8:op==='<'?y<-1e-8:op==='≤'?y<=1e-8:op==='>'?y>1e-8:y>=-1e-8;
  let intervals=[],points=[],text='';
  if(example==='positive') { if(test(1)){intervals=[[-Infinity,Infinity]];text='すべての実数';}else text='解なし'; }
  else if(example==='tangent') {
    if(eq||op==='≤'){points=[0];text='x＝0';}
    else if(op==='<')text='解なし';
    else if(op==='≥'){intervals=[[-Infinity,Infinity]];text='すべての実数';}
    else{intervals=[[-Infinity,0],[0,Infinity]];text='x≠0';}
  } else if(eq){points=[1,3];text='x＝1 または x＝3';}
  else {
    const inside=(sign===1&&negative)||(sign===-1&&!negative),le=include?'≦':'＜',ge=include?'≧':'＞';
    intervals=inside?[[1,3]]:[[-Infinity,1],[3,Infinity]];
    if(include)points=[1,3];
    text=inside?`1${le}x${le}3`:`x${le}1 または x${ge}3`;
  }
  return {intervals,points,text,include,test};
}
const QUESTIONS = [
{id:'P01',scene:'prereq',q:'(−3)² と −3² は？',o:['(9, −9)','(−9, −9)','(9, 9)'],a:0,h:['括弧があると −3 全体を2回掛ける。ないときは3²を先に計算。','(−3)×(−3) と −(3×3) に戻そう。'],e:'(−3)²＝9、−3²＝−9。2乗が掛かる範囲が違う。',wrong:['','【−3】²＝(−3)×(−3)。負×負の符号を確認しよう。','−【3²】＝−(3×3)。外のマイナスが残る。']},
{id:'P02',scene:'points',q:'x＝−1 のとき x²−4x＋3 は？',o:['8','0','−2'],a:0,h:['xを入れると (−1)²−4×(−1)＋3。','負×負は正。(−1)²＝1。'],e:'1＋4＋3＝8。負の数は括弧を付けて代入する。',wrong:['','−4×(−1) の符号を確認しよう。負×負は正。','(−1)² は (−1)×(−1)＝1。この部分を確認しよう。']},
{id:'P03',scene:'points',q:'y＝x² で x＝−2 の点は？',o:['(−2, 4)','(4, −2)','(−2, −4)'],a:0,h:['座標は（横のx, 縦のy）の順。','y＝(−2)²＝4。'],e:'横は−2、縦は4なので (−2,4)。',wrong:['','横がx、縦がy。座標の順番を確認しよう。','(−2)² の符号を確認しよう。「ここから確認」で括弧へ戻れる。'],support:'prereq'},
{id:'P04',scene:'coefficient',q:'y＝x² で x が1から2、2から3になるとき、yの増加は？',o:['(3, 5)','(1, 1)','(4, 9)'],a:0,h:['高さは1、4、9。前の高さとの差を取ろう。','4−1 と 9−4 を計算。'],e:'4−1＝3、9−4＝5。一定の傾きではない。',wrong:['','表の高さ1、4、9を比べよう。増加は同じ量にならない。','4と9はyの値。増加量は前のyとの差。']},
{id:'P05',scene:'shift',q:'y＝(x−2)² で、2乗部分が0になるxは？',o:['2','−2','0'],a:0,h:['括弧の中 x−2＝0 を考えよう。','候補を入れ、括弧の値が0になるか確かめよう。'],e:'x＝2 で (2−2)²＝0。最低点が右の2へ移る。',wrong:['','x＝−2 を代入すると (−2−2)²＝16。括弧が0になる数を探そう。','x＝0 では (0−2)²＝4。x−2＝0 を考えよう。']},
{id:'P06',scene:'square-area',q:'x²＋6x＝(x＋3)²＋□。□は？',o:['−9','9','−3'],a:0,h:['(x＋3)² を展開すると x²＋6x＋9。','補った角は3×3＝9。元の量に戻すには？'],e:'増えた9を引くので −9。(x＋3)²−9＝x²＋6x。',wrong:['','＋9だと補った面積を増やしたまま。元に戻すには引こう。','補ったのは長さ3ではなく面積3×3＝9。']},
{id:'P07',scene:'square-factor',q:'2{(x−2)²−4} の括弧を外すと？',o:['2(x−2)²−8','2(x−2)²−4','(2x−4)²−8'],a:0,h:['2は括弧の中の両方の項に掛かる。','2×(−4)＝−8。2乗全体に掛ける2は、2乗の中にそのまま入れない。'],e:'2×(x−2)²＋2×(−4)＝2(x−2)²−8。',wrong:['','−4にも外の2を掛けよう。','2を2乗の中に入れると4倍になる。2は2乗した後の値に掛ける。']},
{id:'P08',scene:'domain',q:'y＝(x−2)²−1、3≦x≦5 の最小値と、そのときのxは？',ys:['0','−1','3'],xs:['3','2','0'],a:['0','3'],h:['最初に x が3〜5の範囲にあるか確認。','頂点のx＝2は範囲外。左端x＝3の高さを計算。'],e:'x＝3 のとき y＝(3−2)²−1＝0。最小値0、そのときx＝3。'},
{id:'P09',scene:'roots',q:'y＝x²−4x＋3 の x軸との交点は？',o:['(1,0), (3,0)','(0,1), (0,3)','(2,−1)'],a:0,h:['x軸上では y＝0。','(x−1)(x−3)＝0 を解こう。'],e:'x＝1,3、どちらも高さ0なので (1,0),(3,0)。',wrong:['','x軸の点はy＝0。xとyを逆にしていないか確認しよう。','(2,−1)は頂点。交点では高さが0になる。']},
{id:'P10',scene:'inequality',q:'−(x−1)(x−3)＜0 の解は？',o:['x＜1 または x＞3','1＜x＜3','x≦1 または x≧3'],a:0,h:['前にマイナスがあるので下に開く。','x＝2 を入れると y＝1。低いのは外側。＜なので境目は含まない。'],e:'下に開くのでx軸より下は外側。高さ0の1,3を含まない。',wrong:['','開く向きを確認しよう。下に開く山の形では低いのは外側。','＜は等号を含まない。境目の1,3ではy＝0なので除く。']},
{id:'P11',scene:'inequality',q:'x²＋1＜0 の実数解は？',o:['なし','すべての実数','x＝0'],a:0,h:['実数の2乗は0以上。そこに1を足すと？','いちばん低いx＝0でも高さは1。'],e:'x²＋1≧1 なので0より低くならず、解なし。',wrong:['','グラフはいつもx軸より上。求めているのは下の部分。','x＝0 を代入するとy＝1。1＜0にはならない。']},
{id:'P12',scene:'forms',q:'頂点(2,−1)、点(3,1)を通る二次関数は？',o:['2(x−2)²−1','(x−2)²−1','2(x＋2)²−1'],a:0,h:['頂点から y＝a(x−2)²−1。','(3,1) を入れると1＝a−1。'],e:'a＝2。x＝3で2×1−1＝1、頂点も(2,−1)。',wrong:['','点(3,1)を入れてみよう。a＝1では高さ0になってしまう。','頂点の条件から括弧はx−2。x＝2で括弧が0になる。']},
{id:'P13',scene:'square-vertex',q:'y＝(x−2)²−1 の最小値と、そのときのxは？（実数全体）',ys:['−1','2','0'],xs:['2','−1'],a:['−1','2'],h:['最小値は高さy。そのときの場所xと分けよう。','2乗部分が最小の0になるのはx＝2。y全体からは1を引く。'],e:'2乗部分≧0で、x＝2のとき0。yの最小値は−1。'},
{id:'S01',scene:'square-vertex',q:'途中を埋めよう：x²−6x＋5＝(x−□)²−9＋5。□は？',o:['3','6','−3'],a:0,h:['(x−r)²＝x²−2rx＋r²。','−2r＝−6 になるrを探す。'],e:'3。(x−3)²＝x²−6x＋9 と展開して確かめられる。',wrong:['','6を入れるとxの項は−12x。半分の数を使う。','−3を入れると(x＋3)²で＋6xになる。']},
{id:'S02',scene:'square-vertex',q:'x²＋4x＋1 を平方完成すると？',o:['(x＋2)²−3','(x＋2)²＋1','(x−2)²−3'],a:0,h:['4xの係数の半分は2。','(x＋2)²−4＋1 と、増えた4を引く。'],e:'(x＋2)²−3＝x²＋4x＋4−3＝x²＋4x＋1。',wrong:['','展開すると定数が5になる。補った4を引いて調整しよう。','(x−2)²ではxの項が−4x。符号を展開で確認。']},
{id:'D01',scene:'domain',q:'y＝(x−2)²−1、0≦x≦3。候補(x,y)＝(0,3),(2,−1),(3,0)。最小値と、そのときのxは？',ys:['3','−1','0'],xs:['0','2','3'],a:['−1','2'],h:['候補の高さ3、−1、0のうち一番小さいのは？','高さ−1になる場所はx＝2。'],e:'x＝2 のとき最小値−1。頂点も範囲に含まれている。'},
{id:'D02',scene:'domain',q:'y＝(x−2)²−1、0≦x≦4。最大値と、そのときのxは？',ys:['3','4','−1'],xs:['0と4','2','4だけ'],a:['3','0と4'],h:['両端x＝0,4と頂点を比べよう。','f(0)＝3、f(4)＝3。両端が同じ高さ。'],e:'最大値3。そのときx＝0と4の両方。頂点は最小になる場所。'}
];
const REASONS=[
{id:'R-shift',scene:'shift',q:'なぜ右の2へ移る？',o:['x−2が0になるから','−が付いているから左へ行く','いつも原点になる'],a:0,h:['2乗部分が0になる場所を考える。'],e:'x＝2 で括弧が0。その点が一番低い。',wrong:['','符号の見た目だけでなく、x−2＝0を解いて確かめよう。','原点での高さは4。最低点は(2,0)。']},
{id:'R-square-vertex',scene:'square-vertex',q:'なぜ最小値は−1？',o:['2乗部分が0以上でx＝2のとき0だから','定数項が3だから','xが最小だから'],a:0,h:['場所xと高さyを分ける。'],e:'2乗部分の最小0から1を引くので、yの最小値は−1。',wrong:['','一般形の定数項3はy軸との交点の高さ。最小値とは限らない。','実数のxには最小がない。小さくするのはyの値。']},
{id:'R-domain',scene:'domain',q:'3≦x≦5で、なぜ頂点を使わない？',o:['頂点のx＝2が3〜5の範囲外だから','頂点はいつも最大だから','画面に見えないから'],a:0,h:['使ってよいxの範囲に注目。'],e:'定義域に入らない点は候補にできない。この区間ではx＝3を調べる。',wrong:['','この関数の頂点は最小。ただし今回は範囲外。','画面の見え方ではなく、定義域に含まれるかで決まる。']}
];
const ALL_Q=Object.fromEntries([...QUESTIONS,...REASONS].map(q=>[q.id,q]));
function answerFeedback(q,answer) {
  const ok=Array.isArray(q.a)?Array.isArray(answer)&&q.a.every((v,i)=>answer[i]===v):answer===q.a;
  if(ok)return {ok,message:q.e};
  if(q.ys){
    const [y,x]=answer||[];
    if(q.id==='P08' && !['3','5'].includes(x))return {ok,message:'最初にxが3〜5の範囲内かを確認しよう。頂点x＝2は範囲外。'};
    if(q.id==='D02' && x!=='0と4')return {ok,message:x==='4だけ'?'左端x＝0も同じ高さか計算しよう。最大になる場所は複数ある。':'x＝2は頂点で最小になる場所。両端の高さを比べよう。'};
    const xx=Number(String(x).replace('−','-')),yy=Number(String(y).replace('−','-'));
    if(f(xx)!==yy)return {ok,message:`場所x＝${x}での高さは ${number(f(xx))}。値yと場所xを別々に確認しよう。`};
    return {ok,message:'その点の高さは一致しているね。頂点と使える両端の高さを比べ、最大・最小のどちらかを確認しよう。'};
  }
  return {ok,message:q.wrong?.[answer]||q.h[0]};
}
const freshStore=()=>({version:1,last:null,questions:{}});
function readStore(storage) {
  const data=freshStore();
  try {
    const raw=JSON.parse(storage.getItem(KEY));
    if(!raw||raw.version!==1)return data;
    if(raw.last&&BY_SCENE[raw.last.scene]&&Number.isInteger(raw.last.line)){
      const s=BY_SCENE[raw.last.scene];data.last={scene:s.id,line:Math.max(0,Math.min(s.lines.length-1,raw.last.line)),phase:['predict','talk','explore'].includes(raw.last.phase)?raw.last.phase:'predict'};
    }
    if(raw.questions&&typeof raw.questions==='object')for(const id of Object.keys(ALL_Q)){
      const r=raw.questions[id];if(!r||typeof r!=='object')continue;
      data.questions[id]={attempts:Number.isSafeInteger(r.attempts)&&r.attempts>=0?r.attempts:0,firstCorrect:typeof r.firstCorrect==='boolean'?r.firstCorrect:null,hintUsed:!!r.hintUsed,solutionSeen:!!r.solutionSeen,lastCorrect:typeof r.lastCorrect==='boolean'?r.lastCorrect:null,lastAt:typeof r.lastAt==='string'?r.lastAt:null};
    }
  } catch (_) {}return data;
}
function record(store,id,kind,correct,at=new Date().toISOString()) {
  const r=store.questions[id]||(store.questions[id]={attempts:0,firstCorrect:null,hintUsed:false,solutionSeen:false,lastCorrect:null,lastAt:null});
  if(kind==='hint')r.hintUsed=true;
  if(kind==='solution')r.solutionSeen=true;
  if(kind==='answer'){if(!r.attempts)r.firstCorrect=correct;r.attempts++;r.lastCorrect=correct;}
  r.lastAt=at;return r;
}
function reviewOrder(store){return QUESTIONS.slice().sort((a,b)=>{
  const priority=q=>{const r=store.questions[q.id];return r&&(r.firstCorrect===false||r.lastCorrect===false||r.hintUsed||r.solutionSeen)?0:1;};return priority(a)-priority(b);
}).map(q=>q.id);}
const API={KEY,MAIN,SCENES,QUESTIONS,REASONS,extrema,roots,inequality,f,vertexFormula,answerFeedback,readStore,record,reviewOrder};
if(typeof module!=='undefined'&&module.exports)module.exports=API;
if(!root.document)return;
const doc=root.document;
let storage;try{storage=root.localStorage;}catch(_){}
let saved=readStore(storage),saveFailed=false,host=null,context=null,opener=null,state=null,animations=[];
const defaults=id=>({x:id==='points'?2:1,a:1,p:0,q:0,axis:'p',areaX:2,row:0,domain:'all',c:3,rootX:1,form:0,compare:false,example:'roots',sign:1,op:'='});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(text,action,extra='')=>`<button type="button" data-action="${action}" ${extra}>${text}</button>`;
const t=(x,y,text,attrs='')=>`<text x="${x}" y="${y}" ${attrs}>${esc(text)}</text>`;
const range=(key,label,min,max,value,step=1)=>`<label class="q-range"><span>${label}</span><input type="range" data-value="${key}" data-focus="${key}" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${value}"><output data-output="${key}">${number(value)}</output><input type="number" data-value="${key}" data-focus="${key}-number" aria-label="${label}を数値で指定" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
const options=(key,items,current)=>`<div class="q-options">${items.map(([value,label])=>button(esc(label),'value',`data-key="${key}" data-val="${esc(value)}" aria-pressed="${String(current)===String(value)}"`)).join('')}</div>`;
function persist(){
  if(state)saved.last={scene:state.scene,line:state.line,phase:state.phase};
  try{if(!storage)throw Error('no storage');storage.setItem(KEY,JSON.stringify(saved));saveFailed=false;}catch(_){saveFailed=true;}
}
function stopAnimations(){animations.forEach(a=>a.cancel());animations=[];}
function sceneState(id,last){return {scene:id,line:last?.line||0,phase:last?.phase||'predict',prediction:null,values:defaults(id),answers:{},review:null,question:null,returnTo:null};}
function viewState(){
 const s=BY_SCENE[state.scene],view=s.lines[state.line].view,v={...defaults(s.id)};
 if(state.phase==='explore')return {...state.values,view:state.values.view||s.lines[s.lines.length-1].view};
 switch(s.id){
 case 'points':v.x=['negative-point','smooth'].includes(view)?-2:2;break;
 case 'coefficient':v.a=view==='double'?2:view==='negative'?-1:1;v.x=view==='rise3'?2:view==='rise5'?3:1;break;
 case 'shift':v.p=['right2','up-q'].includes(view)?2:0;v.q=view==='up-q'?1:0;break;
 case 'square-vertex':v.row=state.line;break;
 case 'square-factor':v.row=state.line;break;
 case 'domain':v.domain=['all-real','screen-top','no-maximum'].includes(view)?'all':'3,5';break;
 case 'roots':v.c=view==='roots-touch'?4:['roots-none','no-real-roots'].includes(view)?5:3;v.rootX=state.line<2?1:3;break;
 case 'forms':v.form=['vertex-form'].includes(view)?1:['factored'].includes(view)?2:0;v.compare=view==='compare-a';break;
 case 'inequality':v.op=['roots-only'].includes(view)?'=':view==='inclusive'?'≤':'<';v.sign=view==='reverse'?-1:1;break;
 }
 return {...v,view};
}
function graph({fn,base,points=[],high,extra='',xmin=-4,xmax=6,ymin=-5,ymax=11,caption='',pathKind=''}){
 const W=360,H=300,L=36,R=18,T=20,B=32,px=x=>L+(x-xmin)/(xmax-xmin)*(W-L-R),py=y=>H-B-(y-ymin)/(ymax-ymin)*(H-T-B);
 const path=(fun,lo=xmin,hi=xmax)=>{let d='';for(let i=0;i<=240;i++){const x=lo+(hi-lo)*i/240,y=fun(x);if(Number.isFinite(y))d+=(d?'L':'M')+px(x).toFixed(2)+','+py(y).toFixed(2);}return d;};
 let axes='';
 const xstep=xmax-xmin>9?2:1,ystep=ymax-ymin>20?5:2;
 for(let x=Math.ceil(xmin/xstep)*xstep;x<=xmax;x+=xstep)axes+=`<line class="q-grid" x1="${px(x)}" x2="${px(x)}" y1="${T}" y2="${H-B}"/>`+(x===0?'':t(px(x),H-10,number(x)));
 for(let y=Math.ceil(ymin/ystep)*ystep;y<=ymax;y+=ystep)axes+=`<line class="q-grid" x1="${L}" x2="${W-R}" y1="${py(y)}" y2="${py(y)}"/>`+(y===0?'':t(L-10,py(y)+5,number(y),'class="q-y-tick"'));
 axes+=`<line class="q-axis" x1="${L}" x2="${W-R}" y1="${py(0)}" y2="${py(0)}"/><line class="q-axis" x1="${px(0)}" x2="${px(0)}" y1="${T}" y2="${H-B}"/>`+t(W-10,py(0)-9,'x')+t(px(0)+14,12,'y')+t(px(0)+12,py(0)+18,'O');
 let curves='';if(base)curves+=`<path class="q-baseline" d="${path(base)}"/>`;
 if(fn)curves+=`<path class="q-curve ${pathKind}" d="${path(fn)}"/>`;
 if(high)for(const [a,b] of high)if(Math.min(b,xmax)>Math.max(a,xmin))curves+=`<path class="q-selected-curve" d="${path(fn,Math.max(a,xmin),Math.min(b,xmax))}"/>`;
 let dots=points.map((p,i)=>`<circle data-point="${p.id||i}" class="q-point${p.open?' q-open':''}" cx="${px(p.x)}" cy="${py(p.y)}" r="5"/>${p.label?t(Math.min(W-36,Math.max(36,px(p.x))),Math.max(20,Math.min(H-38,py(p.y)+(p.below?24:-12))),p.label,'class="q-point-label"'):''}`).join('');
 return `<svg viewBox="0 0 360 300" role="img" aria-label="${esc(caption)}"><title>${esc(caption)}</title><defs><clipPath id="q-plot-clip"><rect x="${L}" y="${T}" width="${W-L-R}" height="${H-T-B}"/></clipPath></defs>${axes}<g clip-path="url(#q-plot-clip)">${curves}${typeof extra==='function'?extra(px,py):extra}${dots}</g></svg>`;
}
function numberLine(solution,xmin=-3,xmax=6){
 const px=x=>28+(x-xmin)/(xmax-xmin)*304;
 let s=`<line class="q-axis" x1="18" y1="42" x2="342" y2="42"/>`;
 for(let x=xmin;x<=xmax;x++)s+=`<line class="q-axis" x1="${px(x)}" x2="${px(x)}" y1="36" y2="48"/>`+t(px(x),72,x);
 for(const [lo,hi]of solution.intervals){s+=`<line class="q-selected-curve" x1="${px(Math.max(lo,xmin))}" x2="${px(Math.min(hi,xmax))}" y1="42" y2="42"/>`;if(lo===-Infinity)s+=t(19,28,'←');if(hi===Infinity)s+=t(341,28,'→');}
 const bounds=[...new Set(solution.intervals.flat().filter(Number.isFinite).concat(solution.points))];
 for(const x of bounds)s+=`<circle class="q-point${solution.points.includes(x)?'':' q-open'}" cx="${px(x)}" cy="42" r="6"/>`;
 return `<svg class="q-number-line" viewBox="0 0 360 84" role="img" aria-label="数直線：${esc(solution.text)}"><title>${esc(solution.text)}</title>${s}</svg>`;
}
function areaDiagram(v){
 const x=v.areaX,u=230/(x+3),x0=60,y0=35,side=x*u,b=3*u;
 const fill=['fill9','added9','subtract9'].includes(v.view)||state.phase==='explore';
 const split=v.view!=='area-start'||state.phase==='explore';
 const rect=(xx,yy,w,h,label,cls='')=>`<rect class="q-area ${cls}" x="${xx}" y="${yy}" width="${w}" height="${h}"/>`+t(xx+w/2,yy+h/2+5,label);
 let s=rect(x0,y0,side,side,`x²＝${x*x}`);
 if(split)s+=rect(x0+side,y0,b,side,`3x＝${3*x}`)+rect(x0,y0+side,side,b,`3x＝${3*x}`);
 if(fill)s+=rect(x0+side,y0+side,b,b,'9','q-added');else if(split)s+=`<rect class="q-gap" x="${x0+side}" y="${y0+side}" width="${b}" height="${b}"/>`+t(x0+side+b/2,y0+side+b/2+5,'？');
 s+=t(x0+side/2,23,`x＝${x}`)+t(x0+side+b/2,23,'3')+t(30,y0+side/2,`x＝${x}`)+t(30,y0+side+b/2,'3');
 return `<svg viewBox="0 0 360 300" role="img" aria-label="x＝${x}、x²の正方形と3xの長方形2枚、角の3×3の面積図"><title>辺と面積を同じxから計算</title>${s}</svg><p class="q-formula">${fill?'x²＋6x＋9＝(x＋3)²':'x²＋3x＋3x（角を補う前）'}</p><p>x＝${x}：${x*x}＋${6*x}${fill?'＋9':''}＝${x*x+6*x+(fill?9:0)}${fill?'＝'+(x+3)+'²':''}</p>${v.view==='subtract9'||state.phase==='explore'?'<p class="q-formula">x²＋6x＝(x＋3)²−9</p><p>展開すると x²＋6x＋9−9。図は正の長さで考えたけれど、この等式は負のxでも成り立つ。</p>':''}`;
}
const SQUARE_ROWS=['y＝x²−4x＋3','(x−2)²＝x²−4x＋4','x²−4x＝(x−2)²−4','y＝(x−2)²−4＋3','y＝(x−2)²−1'];
const FACTOR_ROWS=['2x²−8x＋5','2(x²−4x)＋5','2{(x−2)²−4}＋5','2(x−2)²−8＋5＝2(x−2)²−3'];
function visual(){
 const id=state.scene,v=viewState(),curve=fn=>graph({fn,caption:'二次関数のグラフ'});
 if(id==='prereq')return `<div class="q-sign-diagram"><p><span class="q-bracket">(−2)</span>²</p><p>${v.view==='negative-base'?'2乗するのは、括弧の中全体':'(−2)×(−2)＝4'}</p>${v.view==='outside-minus'||state.phase==='explore'?'<hr><p>−<span class="q-bracket">2²</span>＝−(2×2)＝−4</p><p>2乗の範囲を枠で確認しよう。</p>':''}</div>`;
 if(id==='square-area')return areaDiagram(v);
 if(id==='points'){
 if(v.questionGraph==='P02')return `<p class="q-formula">確認問題の式：y＝x²−4x＋3</p><p class="q-current">x＝−1： (−1)²−4×(−1)＋3＝1＋4＋3＝8</p>${graph({fn:f,points:[{x:-1,y:8,label:'(−1,8)'}],caption:'P02の代入式と点(−1,8)を対応させる'})}<p>スライダーを動かすと、場面の y＝x² に戻る。</p>`;
 const stages=['x2-formula','x2-substitute','x2-table','x2-point','negative-point','smooth'],i=state.phase==='explore'?5:stages.indexOf(v.view),x=v.x,y=x*x;
 return `<p class="q-formula">y＝x²　${i>=1?`(${number(x)})²＝${number(y)}`:''}</p><div class="q-table-wrap"><table><caption>xとyの対応（選んだ列を枠で表示）</caption><tbody><tr><th scope="row">x</th>${[-3,-2,-1,0,1,2,3].map(k=>`<td class="${k===x?'q-current':''}">${number(k)}</td>`).join('')}</tr><tr><th scope="row">y</th>${[-3,-2,-1,0,1,2,3].map(k=>`<td class="${k===x?'q-current':''}">${k*k}</td>`).join('')}</tr></tbody></table></div>${graph({fn:i>=5?k=>k*k:null,points:i>=3?[...new Set([2,x])].map(k=>({x:k,y:k*k,label:`(${number(k)},${k*k})`})) :[],caption:`y＝x²、x＝${x} の高さは${y}`})}<p>${i>=5?'整数以外のxにも点がある。点を直線で結ぶ折れ線ではなく、滑らかな曲線になる。':'代入式、表、点は同じ関係を表す。'}</p>`;
 }
 if(id==='coefficient')return `<p class="q-formula">y＝${v.a===1?'':number(v.a)}x²</p><div class="q-table-wrap"><table><caption>y＝x²：選んだxまで、増加を順に確かめる</caption><tbody><tr><th>x</th>${[0,1,2,3].map(x=>`<td class="${x===v.x?'q-current':''}">${x}</td>`).join('')}</tr><tr><th>y</th>${[0,1,2,3].map(x=>`<td class="${x===v.x?'q-current':''}">${x*x}</td>`).join('')}</tr></tbody></table></div>${graph({fn:x=>v.a*x*x,base:v.a===1?null:x=>x*x,xmin:-3,xmax:3,ymin:-10,ymax:20,points:(v.a===1&&state.phase!=='explore'?[v.x]:[1,2]).map(x=>({x,y:v.a*x*x,label:`(${x},${number(v.a*x*x)})`})),extra:(px,py)=>[0,1,2].filter(x=>state.phase==='explore'||x<v.x).map(x=>`<line class="q-rise" x1="${px(x+1)}" x2="${px(x+1)}" y1="${py(x*x)}" y2="${py((x+1)**2)}"/>`+t(px(x+1)-15,(py(x*x)+py((x+1)**2))/2,`＋${2*x+1}`)).join(''),caption:`y＝x²の高さ0、1、4、9。増加1、3、5。比較はa＝${v.a}。`})}<p>y＝x²：x＝0,1,2,3 で y＝0,1,4,9。<strong>増加は1、3、5</strong>。aは一定の傾きではない。</p><p>実線：選んだa。破線：y＝x²（比較中は同じ縮尺）。${v.a<0?'aが負なので下に開く「上に凸」。':'aが正なので上に開く「下に凸」。'}</p>`;
 if(id==='shift')return `<p class="q-formula">${vertexFormula(1,v.p,v.q)}</p>${graph({fn:x=>(x-v.p)**2+v.q,base:x=>x*x,xmin:-5,xmax:6,ymin:-4,ymax:10,points:[{id:'vertex',x:v.p,y:v.q,label:`(${number(v.p)},${number(v.q)})`,below:true}],extra:(px,py)=>`<path class="q-move" d="M${px(0)},${py(0)} L${px(v.p)},${py(0)} L${px(v.p)},${py(v.q)}"/>`,caption:`頂点(${v.p},${v.q})。元のy＝x²は破線。`})}<p>括弧が0：x${signed(-v.p)}＝0 → x＝${number(v.p)}。<strong>頂点 (${number(v.p)}, ${number(v.q)})</strong></p><p>破線は y＝x²。pで左右、qで上下を別々に変える。</p>`;
 if(id==='square-vertex')return `<ol class="q-equations">${SQUARE_ROWS.map((r,i)=>i<=v.row?`<li class="${i===v.row?'q-current':''}">${r}</li>`:'').join('')}</ol>${graph({fn:f,base:x=>x*x-4*x+3,points:[{x:2,y:-1,label:'(2,−1)',below:true}],caption:'同じ関数の式を書き換えても、原式と変形後のグラフは同じ場所に重なる。'})}<p>原式（破線）と変形後（実線）は同じ場所に重なる。<strong>平方完成は式の書き換え。</strong>${v.row===4?' 2乗部分≧0、x＝2で0。最小値−1。':''}</p>`;
 if(id==='square-factor')return `<ol class="q-equations">${FACTOR_ROWS.map((r,i)=>i<=v.row?`<li class="${i===v.row?'q-current':''}">${r}</li>`:'').join('')}</ol><div class="q-distribute"><strong>外の2</strong><span>↙ 2×(x−2)²</span><span>↘ 2×(−4)＝−8</span></div>${v.row>=3?'<p class="q-formula">−8＋5＝−3</p>':''}${curve(x=>2*(x-2)**2-3)}<p>括弧の中の両項に2を掛ける。2x²−8x＋5と同じグラフ。</p>`;
 if(id==='domain'){
 const pair=v.domain==='all'?[null,null]:v.domain.split(',').map(Number),[lo,hi]=pair,e=extrema(lo,hi),points=(lo===null?[2]:[...new Set([lo,hi,...(lo<=2&&hi>=2?[2]:[])])]).map(x=>({x,y:f(x),label:`(${x},${number(f(x))})`,below:x===2}));
 return `<p class="q-formula">y＝(x−2)²−1</p><p class="q-current">使える範囲：${lo===null?'実数全体':`${lo}≦x≦${hi}`}</p>${graph({fn:f,high:lo===null?null:[[lo,hi]],pathKind:lo===null?'':'q-faded',points,caption:`${lo===null?'実数全体':lo+'≦x≦'+hi}の最大・最小。定義域の端だけを黒丸で示す。`})}<dl class="q-extrema"><dt>最小値 y</dt><dd>${number(e.min)}（そのとき x＝${e.minX.map(number).join(', ')}）</dd><dt>最大値 y</dt><dd>${e.max===null?'なし（上へどこまでも続く）':number(e.max)+'（そのとき x＝'+e.maxX.map(number).join(', ')+'）'}</dd></dl><p>画面の端はグラフの終わりではない。${lo===3?'頂点x＝2は範囲外なので使えない。':lo===null?'実数全体に両端はない。':'この閉区間では頂点と両端を比べる。'}</p>`;
 }
 if(id==='roots'){
 const r=roots(v.c),xx=v.rootX,yy=xx*xx-4*xx+v.c;
 return `<p class="q-formula">y＝x²−4x＋${v.c}</p>${graph({fn:x=>x*x-4*x+v.c,points:[...r.x.map(x=>({x,y:0,label:`(${number(x)},0)`})),...(r.x.includes(xx)?[]:[{id:'moving',x:xx,y:yy,label:`(${number(xx)},${number(yy)})`}])],extra:(px,py)=>`<line class="q-height" x1="${px(xx)}" x2="${px(xx)}" y1="${py(0)}" y2="${py(yy)}"/>`,caption:`D＝${r.d}。x軸との共有点${r.x.length}個。`})}<p>点の場所 x＝${number(xx)}、符号付きの高さ y＝${number(yy)}。<strong>x軸の上ではy＝0。</strong></p><p class="q-formula">D＝16−4×${v.c}＝${r.d}</p><p>共有点：${r.x.length?r.x.map(x=>`(${number(x)},0)`).join('、'):'なし（関数は存在するが、高さ0になる実数のxがない）'}</p><p>D＞0は2個、D＝0は1個、D＜0は0個。実数解の個数を調べられる。</p>`;
 }
 if(id==='forms'){
 const labels=['y＝x²−4x＋3','y＝(x−2)²−1','y＝(x−1)(x−3)'],pts=v.compare?[{x:2,y:-1,label:'(2,−1)',below:true},{x:3,y:1,label:'(3,1)'}]:v.form===0?[{x:0,y:3,label:'(0,3)'}]:v.form===1?[{x:2,y:-1,label:'(2,−1)',below:true}]:[{x:1,y:0,label:'(1,0)'},{x:3,y:0,label:'(3,0)'}];
 return `<p class="q-formula">${labels[v.form]}</p>${graph({fn:f,base:v.compare?x=>2*f(x)+1:null,points:pts,extra:v.form===1?(px,py)=>`<line class="q-height" x1="${px(2)}" x2="${px(2)}" y1="${py(-5)}" y2="${py(11)}"/>`:'',caption:'同じグラフで、一般形はy切片、頂点形式は頂点と軸、因数分解形はx軸との交点を示す。'})}<p>${['一般形：y軸との交点 (0,3)。','頂点形式：頂点 (2,−1)、軸 x＝2。','因数分解形：x軸との交点 (1,0),(3,0)。'][v.form]}</p>${v.compare?'<p>実線：(x−2)²−1、破線：2(x−2)²−1。同じ頂点でもx＝3では高さ0と1。<strong>aも決めないとグラフ全体は決まらない。</strong></p>':'<p>この3形式は同じ関数。すべての二次関数が実数の一次式の積に因数分解できるわけではない。</p>'}`;
 }
 const sol=inequality(v.example,v.sign,v.op),fn=v.example==='positive'?x=>x*x+1:v.example==='tangent'?x=>x*x:x=>v.sign*(x-1)*(x-3),rs=v.example==='positive'?[]:v.example==='tangent'?[0]:[1,3],formula=v.example==='positive'?'x²＋1':v.example==='tangent'?'x²':(v.sign===-1?'−':'')+'(x−1)(x−3)';
 return `<p class="q-formula">${formula} ${esc(v.op.replace('≤','≦').replace('≥','≧'))} 0</p>${graph({fn,high:sol.intervals,pathKind:'q-faded',points:rs.map(x=>({x,y:0,open:!sol.test(0),label:`(${x},0)`})),caption:`${formula}の${v.op}0を満たす部分。${sol.text}`})}${numberLine(sol)}<p class="q-answer-range">${sol.text}</p><p>太線が条件を満たす部分。○は境目を含まない、●は含む。＝0は点だけ。${v.example==='positive'?'交点がなくても、＞0・≧0ならすべての実数。':v.example==='tangent'?'触れる点が1個でも、等号の有無で答えが変わる。':'開く向きと、x軸の上下を確かめよう。'}</p>`;
}
function controls(){
 const id=state.scene,v=state.values;
 let html='';
 if(id==='prereq')html=button('括弧の有無を比べる','value','data-key="view" data-val="outside-minus"');
 if(id==='points')html=range('x','x',-3,3,v.x);
 if(id==='coefficient')html=`<p>aを選ぶ（0は二次関数ではないので除く）</p>${options('a',[-2,-1,-.5,.5,1,2].map(a=>[a,number(a)]),v.a)}`;
 if(id==='shift')html=`${options('axis',[['p','左右の移動を確かめる'],['q','上下の移動を確かめる']],v.axis)}${v.axis==='p'?range('p','p（q＝0で固定）',-3,3,v.p):range('q','q（p＝2で固定）',-2,2,v.q)}`;
 if(id==='square-area')html=range('areaX','面積図のx（正の長さ）',1,4,v.areaX);
 if(id==='square-vertex'||id==='square-factor')html=`<p>途中式を一行ずつ確かめる</p>${button('前の式','row','data-delta="-1"')}${button('次の式','row','data-delta="1"')}`;
 if(id==='domain')html=options('domain',[['all','実数全体'],['0,3','0≦x≦3'],['3,5','3≦x≦5'],['0,4','0≦x≦4']],v.domain);
 if(id==='roots')html=`${options('c',[3,4,5].map(c=>[c,`c＝${c}`]),v.c)}${range('rootX','グラフ上の点のx',-1,5,v.rootX,.5)}`;
 if(id==='forms')html=`${options('form',[[0,'一般形'],[1,'頂点形式'],[2,'因数分解形']],v.form)}${button(v.compare?'aの比較を閉じる':'同じ頂点・異なるaを比べる','compare')}`;
 if(id==='inequality')html=`<p>例を選ぶ</p>${options('example',[['roots','根が1と3'],['positive','別例：y＝x²＋1'],['tangent','別例：y＝x²']],v.example)}${v.example==='roots'?options('sign',[[1,'上に開く（s＝1）'],[-1,'下に開く（s＝−1）']],v.sign):''}<p>求める条件</p>${options('op',(v.example==='roots'?['=','<','≤','>','≥']:['<','≤','>','≥']).map(o=>[o,o.replace('≤','≦').replace('≥','≧')+'0']),v.op)}`;
 return `<fieldset class="q-controls" ${state.phase==='explore'?'':'disabled'}><legend>自分で動かして確かめる</legend>${state.phase==='explore'?'':'<p>会話の「つづき」で説明を最後まで読むと操作できる。</p>'}${html}</fieldset>`;
}
function questionSession(id){return state.answers[id]||(state.answers[id]={attempts:0,hint:0,solution:false,answer:null,feedback:'',ok:null});}
function questionHTML(q){
 const session=questionSession(q.id),record=saved.questions[q.id];
 const correctLabel=session.ok?(session.attempts===1&&!session.hint&&!session.solution?'正解（今回の初回・ヒントなし）':'正解（確かめ直した）'):'';
 return `<section class="q-question" data-question="${q.id}" aria-labelledby="q-title-${q.id}"><h4 id="q-title-${q.id}">${q.id.startsWith('R-')?'理由を確認':esc(q.id)+' 確認問題'}</h4><p id="q-prompt-${q.id}">${esc(q.q)}</p>${q.ys?`<form data-answer-form="${q.id}"><label>値 y <select required name="y" aria-label="${q.id}の値y"><option value="">選んでください</option>${q.ys.map(a=>`<option value="${esc(a)}" ${session.answer?.[0]===a?'selected':''}>${esc(a)}</option>`).join('')}</select></label><label>そのときの x <select required name="x" aria-label="${q.id}のそのときのx"><option value="">選んでください</option>${q.xs.map(a=>`<option value="${esc(a)}" ${session.answer?.[1]===a?'selected':''}>${esc(a)}</option>`).join('')}</select></label><button type="submit">回答を確かめる</button></form>`:`<div class="q-options">${q.o.map((o,i)=>button(esc(o),'answer',`data-id="${q.id}" data-answer="${i}" aria-describedby="q-prompt-${q.id}"`)).join('')}</div>`}<div class="q-feedback" role="status">${session.feedback?`<strong>${correctLabel||'ここを確認しよう'}</strong><p>${esc(session.feedback)}</p>`:''}</div><div class="q-help">${button('ヒント','hint',`data-id="${q.id}"`)}${button('答えと考え方','solution',`data-id="${q.id}"`)}</div>${session.hint?`<p class="q-hint">ヒント：${q.h.slice(0,session.hint).map(esc).join(' ')}</p>`:''}${session.solution?`<p class="q-solution">${esc(q.e)}</p>`:''}${q.support&&session.ok===false?button('ここから確認：負の数の2乗','support',`data-scene="${q.support}"`):''}${record?`<small class="q-history">これまで：${record.attempts}回回答${record.hintUsed?'・ヒント使用':''}${record.solutionSeen?'・解答閲覧':''}。初回記録は復習しても保持。</small>`:''}</section>`;
}
function questions(){
 const list=state.question?[ALL_Q[state.question]]:QUESTIONS.filter(q=>q.scene===state.scene),reason=REASONS.find(q=>q.scene===state.scene);
 return `<div class="q-question-list"><h3>自分で確かめる</h3>${list.map(questionHTML).join('')}${reason&&!state.question?`<details class="q-reason"><summary>理由を確認</summary>${questionHTML(reason)}</details>`:''}${state.review?`<div class="q-review-nav"><p>復習 ${state.review.index+1} / ${state.review.ids.length}</p>${button('次の復習問題','next-review')}${button('場面の学習へ戻る','end-review')}</div>`:''}</div>`;
}
function render(){
 if(!host||!state)return;
 stopAnimations();const focus=doc.activeElement?.closest('.mathi-quadratic')?doc.activeElement.getAttribute('data-focus'):null;
 const scene=BY_SCENE[state.scene],line=scene.lines[state.line],mimi=context?.mimi!==false;
 host.innerHTML=`<header class="q-header"><div><p class="q-eyebrow">ミミとデカルト先生の二次関数</p><h2 id="q-heading" tabindex="-1">${esc(scene.title)}</h2></div>${button(state.returnTo?'補足を閉じて元へ':'閉じる','close')}</header><p class="q-goal">${esc(scene.prediction)}</p><details class="q-scenes"><summary>場面を選ぶ・復習する</summary><nav aria-label="二次関数の場面">${MAIN.concat(['prereq','square-factor']).map(id=>button(esc(BY_SCENE[id].title),'scene',`data-scene="${id}" aria-current="${id===state.scene?'step':'false'}"`)).join('')}</nav>${button('もう一度確かめる（17問の復習）','review')}</details>${state.returnTo?button('元の場面へ戻る','return'):''}<div class="q-conversation" data-line-id="${line.id}" data-view-id="${line.view}"><p class="q-progress">${state.phase==='predict'?'まず予想':state.phase==='explore'?'操作と確認問題':`会話 ${state.line+1} / ${scene.lines.length}`}</p><p class="q-speaker">${line.speaker==='ミミ'?(mimi?'🐰 ミミ':'確かめたいこと'):'🧭 デカルト先生'}</p><p class="q-line">${esc(line.text)}</p>${state.phase==='predict'?`<fieldset class="q-prediction"><legend>${esc(scene.prediction)}</legend>${scene.predictionOptions.map((o,i)=>`<label><input type="radio" name="q-prediction" value="${i}" ${state.prediction===i?'checked':''}> ${esc(o)}</label>`).join('')}</fieldset>${button('確かめる','confirm')}<p class="q-note">まだ分からなくても進める。予想は正解数に加算しない。</p>`:''}${state.phase==='talk'?button('つづき','next'):''}${state.phase==='explore'?'<p class="q-note">予想と図を比べたら、下の操作と問題を試そう。</p>':''}</div><figure class="q-visual" aria-label="会話に対応する図">${visual()}</figure>${controls()}${state.phase==='explore'?questions():''}${state.scene==='square-vertex'?button('補足：x²の前に2があるとき','support','data-scene="square-factor"'):''}<footer class="q-footer">${button('前へ','back')}${button('もう一度','replay')}${button('つづき','next')}</footer><p class="q-save-note" role="status">${saveFailed?'端末に保存できないため、この画面を開いている間だけ記録します。':'この教材の続きと回答は、このブラウザに保存します。'}</p>`;
 if(focus)host.querySelector(`[data-focus="${focus}"]`)?.focus({preventScroll:true});
}
function updateVisual(){
 const old=new Map([...host.querySelectorAll('[data-point]')].map(el=>[el.dataset.point,{x:+el.getAttribute('cx'),y:+el.getAttribute('cy')}]));
 stopAnimations();host.querySelector('.q-visual').innerHTML=visual();
 if(!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches)for(const el of host.querySelectorAll('[data-point]')){
  const p=old.get(el.dataset.point);if(p&&el.animate){const dx=p.x-+el.getAttribute('cx'),dy=p.y-+el.getAttribute('cy');if(dx||dy)animations.push(el.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'translate(0,0)'}],{duration:400,easing:'ease-out'}));}
 }
}
function explore(){state.values=viewState();if(state.scene==='shift')state.values.axis='q';state.phase='explore';}
function chooseScene(id,exploring=false){
 if(!BY_SCENE[id])return;
 const reviews=state?.review,returnTo=state?.returnTo;
 state=sceneState(id);
 if(exploring){state.line=BY_SCENE[id].lines.length-1;state.phase='talk';explore();}
 state.review=reviews;state.returnTo=returnTo;persist();render();host.querySelector('#q-heading')?.focus({preventScroll:true});
}
function next(){
 if(state.phase==='predict'){state.phase='talk';state.line=1;}
 else if(state.line<BY_SCENE[state.scene].lines.length-1){state.line++;if(state.line===BY_SCENE[state.scene].lines.length-1)explore();}
 else if(state.phase!=='explore')explore();
 else{
  if(state.returnTo){returnFromSupport();return;}
  const i=MAIN.indexOf(state.scene);if(i>=0&&i<MAIN.length-1){chooseScene(MAIN[i+1]);return;}
 }
 persist();render();
}
function focusQuestion(id){
 const v=state.values;
 if(id==='P02')v.questionGraph='P02';
 if(id==='P03'){v.questionGraph=null;v.x=-2;}
 if(id==='P05'){v.p=2;v.q=0;v.axis='p';}
 if(['P08','D01','D02'].includes(id))v.domain={P08:'3,5',D01:'0,3',D02:'0,4'}[id];
 if(id==='P09'){v.c=3;v.rootX=1;}
 if(id==='P10'){v.example='roots';v.sign=-1;v.op='<';}
 if(id==='P11'){v.example='positive';v.op='<';}
 if(id==='P12'){v.form=1;v.compare=true;}
 if(id==='P13')v.row=4;
 updateVisual();host.querySelector('.q-controls').outerHTML=controls();
}
function respond(id,answer){
 const q=ALL_Q[id],session=questionSession(id),feedback=answerFeedback(q,answer);
 session.answer=answer;session.attempts++;session.ok=feedback.ok;session.feedback=feedback.message;
 record(saved,id,'answer',feedback.ok);persist();focusQuestion(id);host.querySelector('.q-visual').classList.toggle('q-check-focus',!feedback.ok);
 // Only redraw this question, preserving all other answers and open reason details.
 const el=host.querySelector(`[data-question="${id}"]`);if(el){el.outerHTML=questionHTML(q);const fresh=host.querySelector(`[data-question="${id}"]`);fresh.querySelector('.q-feedback').tabIndex=-1;fresh.querySelector('.q-feedback').focus({preventScroll:true});}
}
function openReview(){const ids=reviewOrder(saved);state.review={ids,index:0};showReview();}
function showReview(){const review=state.review,q=ALL_Q[review.ids[review.index]];chooseScene(q.scene,true);state.review=review;state.question=q.id;state.answers[q.id]=null;render();}
function returnFromSupport(){if(!state.returnTo)return;state=state.returnTo;persist();render();host.querySelector('#q-heading')?.focus({preventScroll:true});}
function close(restoreFocus=true){
 if(state)persist();stopAnimations();host?.remove();host=null;state=null;
 const entry=doc.querySelector('.q-entry');
 if(entry&&saved.last&&!entry.querySelector('[data-action="resume"]'))entry.insertAdjacentHTML('beforeend',button('続きから（図と会話）','resume'));
 const target=opener?.isConnected?opener:[...doc.querySelectorAll('.q-entry button')].find(b=>b.dataset.action===opener?.dataset.action&&b.dataset.scene===opener?.dataset.scene);
 if(restoreFocus)target?.focus({preventScroll:true});opener=null;
}
function open(id,from,continuing=false){
 close(false);opener=from;state=sceneState(id,continuing?saved.last:null);if(continuing&&saved.last)state.scene=saved.last.scene;
 if(state.phase==='explore'){state.phase='talk';explore();}
 host=doc.createElement('section');host.className='mathi-quadratic';host.id='mathi-quadratic';host.setAttribute('aria-labelledby','q-heading');
 host.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();if(state.returnTo)returnFromSupport();else close();}});
 host.addEventListener('click',event=>{
 const b=event.target.closest('[data-action]');if(!b||!host.contains(b))return;
 const action=b.dataset.action;event.preventDefault();if(event.detail>1&&['next','confirm'].includes(action))return;
 if(action==='close'){if(state.returnTo)returnFromSupport();else close();return;}
 if(action==='confirm'||action==='next'){next();return;}
 if(action==='scene'){state.returnTo=null;state.review=null;chooseScene(b.dataset.scene);return;}
 if(action==='support'){const original=state;state=sceneState(b.dataset.scene);state.returnTo=original;persist();render();host.querySelector('#q-heading')?.focus({preventScroll:true});return;}
 if(action==='return'){returnFromSupport();return;}
 if(action==='back'){
  if(state.line>0){state.line--;state.phase=state.line?'talk':'predict';persist();render();}
  else if(state.returnTo)returnFromSupport();
  else{const i=MAIN.indexOf(state.scene);if(i>0)chooseScene(MAIN[i-1]);}return;
 }
 if(action==='replay'){const original=state.returnTo;const answers=state.answers;state=sceneState(state.scene);state.returnTo=original;state.answers=answers;persist();render();return;}
 if(action==='answer'){respond(b.dataset.id,+b.dataset.answer);return;}
 if(action==='hint'||action==='solution'){
  const id=b.dataset.id,q=ALL_Q[id],session=questionSession(id);
  if(action==='hint')session.hint=Math.min(q.h.length,session.hint+1);else session.solution=true;
  record(saved,id,action);persist();const el=host.querySelector(`[data-question="${id}"]`);el.outerHTML=questionHTML(q);host.querySelector(`[data-question="${id}"] [data-action="${action}"]`)?.focus({preventScroll:true});return;
 }
 if(action==='row'){state.values.row=Math.max(0,Math.min(state.scene==='square-vertex'?4:3,state.values.row+Number(b.dataset.delta)));updateVisual();persist();return;}
 if(action==='compare'){state.values.compare=!state.values.compare;updateVisual();b.textContent=state.values.compare?'aの比較を閉じる':'同じ頂点・異なるaを比べる';return;}
 if(action==='value'){
  let value=b.dataset.val,key=b.dataset.key;
  if(['a','p','q','c','form','sign'].includes(key))value=Number(value);
  state.values[key]=value;
  if(key==='axis'){if(value==='p'){state.values.q=0;state.values.p=0;}else{state.values.p=2;state.values.q=0;}}
  if(key==='example'&&value!=='roots'&&state.values.op==='=')state.values.op='<';
  updateVisual();const control=host.querySelector('.q-controls');control.outerHTML=controls();const target=[...host.querySelectorAll('[data-key]')].find(el=>el.dataset.key===key&&el.dataset.val===String(value));target?.focus({preventScroll:true});persist();return;
 }
 if(action==='review'){openReview();return;}
 if(action==='next-review'){state.review.index=(state.review.index+1)%state.review.ids.length;showReview();return;}
 if(action==='end-review'){state.question=null;state.review=null;render();return;}
 });
 host.addEventListener('change',e=>{if(e.target.name==='q-prediction')state.prediction=Number(e.target.value);});
 host.addEventListener('input',e=>{
 const key=e.target.dataset.value;if(!key)return;
 const n=Number(e.target.value),min=Number(e.target.min),max=Number(e.target.max),step=Number(e.target.step);
 if(e.target.value===''||!Number.isFinite(n)||n<min||n>max||Math.abs((n-min)/step-Math.round((n-min)/step))>1e-6)return;
 state.values[key]=n;if(key==='x')state.values.questionGraph=null;
 host.querySelectorAll(`[data-value="${key}"]`).forEach(input=>{if(input!==e.target)input.value=n;});host.querySelector(`[data-output="${key}"]`).textContent=number(n);updateVisual();persist();
 });
 host.addEventListener('submit',e=>{const form=e.target.closest('[data-answer-form]');if(!form)return;e.preventDefault();respond(form.dataset.answerForm,[form.elements.y.value,form.elements.x.value]);});
 doc.getElementById('quadratic-slot')?.append(host);persist();render();host.querySelector('#q-heading')?.focus({preventScroll:true});host.scrollIntoView({block:'start',behavior:'instant'});
}
const ENTRY_MAP={'放物線 y＝ax²':'coefficient','平方完成＝頂点を見つける':'shift','一番低い所を探せ':'domain','x軸との共有点':'roots','まとめ ✔':'forms','グラフで符号を見る':'inequality','解の読み方':'inequality'};
root.MathIQuadratic={
 beforeDraw(){if(host){stopAnimations();host.remove();}},
 mount(config){
  const previous=context;context=config;
  if(host&&(config.home||config.chapter!==previous?.chapter))close(false);
  if(config.home||![4,8].includes(config.chapter))return;
  const container=doc.getElementById('v'),entry=doc.createElement('div');entry.className='mathi-quadratic q-entry';
  entry.innerHTML=`${config.chapter===4&&config.step===0?button('図と会話で学ぶ','open','data-scene="points"'):''}${ENTRY_MAP[config.heading]&&!(config.chapter===8&&config.heading==='まとめ ✔')?button('図と会話で学ぶ：'+esc(BY_SCENE[ENTRY_MAP[config.heading]].title),'open',`data-scene="${ENTRY_MAP[config.heading]}"`):''}${saved.last?button('続きから（図と会話）','resume'):''}`;
  entry.addEventListener('click',e=>{const b=e.target.closest('button');if(b)open(b.dataset.scene||saved.last?.scene||'points',b,b.dataset.action==='resume');});
  const slot=doc.createElement('div');slot.id='quadratic-slot';
  const after=container.querySelector('.bub');if(after){after.after(entry);entry.after(slot);}else{container.prepend(entry,slot);}
  if(host){slot.append(host);render();}
 },
 reset(){close(false);saved=freshStore();try{storage?.removeItem(KEY);}catch(_){}},
};

})(typeof window!=='undefined'?window:globalThis);
