/* =====================================================================
   アニメ髪の生成（共通部品）  AnimeHair
   髪型アプリ（hair-studio/index.html）と顔作成ツール（elena-head/）の両方が使う。
   - build(cfg, head, M)   … 設定から毛束メッシュ・髪飾りを作る（髪の空間：頭の高さ≒2.97）
   - materials() / applyUniforms(M,P,COL) … セル塗り＋天使の輪＋輪郭線のシェーダー
   - headTable(positions)  … 顔GLBの頭メッシュの頂点から頭の形の表を作る
   - bake(res, M, cfg, {C,s}, withOutline) … GLB用の配列（メートル・頭と同じ原点）に変換
   ===================================================================== */
(function(root){'use strict';
const TAU=Math.PI*2,H=[.9,1.05,1];
const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const lerp=(a,b,t)=>a+(b-a)*t;
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2]),nrm=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const madd=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const vmix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const dirA=(th,ph)=>[-Math.cos(ph)*Math.sin(th),Math.cos(th),Math.sin(ph)*Math.sin(th)];
const dFront=ph=>Math.abs(((ph-Math.PI/2+3*Math.PI)%TAU)-Math.PI);
const UP=[0,1,0];

/* ---------------- 既定値・プリセット ---------------- */
const PDEF={
 amt:['後ろ髪の束数',30,140,1,78],blen:['後ろ髪の長さ（下ろす髪型）',.9,5.2,.05,3.6],flare:['毛先の広がり',0,1,.01,.35],curl:['毛先（−外ハネ／＋内巻き）',-1,1,.01,.25],vol:['頭のふくらみ',0,1,.01,.45],
 tieH:['結び目の高さ（上↔下）',.55,2,.01,1.2],step:['段の深さ（表の層を短く）',0,1,.01,.25],inner:['内側の層の暗さ',0,.8,.01,.35],line:['束の線（髪の内側の線）',0,1,.01,.6],split:['毛先の割れ',0,1,.01,.45],hts:['裾の毛先のとがり（長く細く）',0,1,.01,.46],bell:['下のふくらみ（頬〜あご）',0,1,.01,.5],root:['根元を頭頂に寄せる',0,1,.01,0],tuck:['裾の内入れ',0,1,.01,.4],puff:['ふんわり感（束が途中でふくらむ）',0,1,.01,.45],rlift:['根元の立ち上がり',0,1,.01,.4],messy:['毛先の散り（向きのばらつき）',0,1,.01,.15],stray:['はみ出す束',0,1,.01,0],bgsub:['前髪のまとまり（1つの束の毛先の数）',1,3,1,2],bgvol:['前髪の浮き・ふくらみ',0,1,.01,.45],bgin:['前髪の毛先の向き（−外／＋内）',-1,1,.01,.35],bggap:['前髪のすき間',0,1,.01,.3],sdin:['触覚の内巻き（頬を囲む）',0,1,.01,.2],edge:['影の境目の色帯',0,1,.01,.6],ring2:['2本目の天使の輪',0,1,.01,.45],fsh:['前髪の落ち影（長さ）',0,.2,.005,.07],loose:['後れ毛',0,8,1,0],tlift:['テールの跳ね上がり',0,1,.01,.5],hsplit:['上で結ぶ範囲（ハーフアップ）',.8,1.6,.01,1.2],ornS:['髪飾りの大きさ',.5,2,.01,1],sdw:['触覚の幅',.5,1.8,.01,1],tieW:['結び目の左右（ツインは間隔）',-1.4,1.4,.01,0],tlen:['テールの長さ',.8,5.5,.05,3.4],tamt:['テールの束数',12,80,1,42],tflare:['テールの広がり',0,1,.01,.45],tcurl:['テールの反り・カール',0,1,.01,.35],tieR:['結び目の太さ',.06,.3,.005,.13],
 bglen:['前髪の長さ',1.05,1.65,.01,1.36],bgn:['前髪の束数',5,19,1,11],bgpart:['分け目',-.7,.7,.01,.12],bgflow:['流れ',0,1,.01,.35],bgjag:['ギザギザ（長短の差）',0,1,.01,.55],bgw:['前髪の幅',.6,1.6,.01,1],
 sdlen:['触覚（顔横の毛）の長さ',0,3.2,.05,1.9],sdn:['触覚の束数',0,4,1,2],aho:['アホ毛',0,3,1,1],
 lw:['束の太さ',.6,1.7,.01,1],lt:['束の厚み（平たさ）',.2,.9,.01,.42],twist:['ねじれ',0,1,.01,.3],
 tipA:['毛先グラデーション',0,1,.01,.35],sh1:['影の濃さ',0,1,.01,.5],shCool:['影の色味（暖↔寒）',0,1,.01,.6],soft:['影の境目のやわらかさ',0,.2,.005,.03],sh2:['2段目の影（光に関係なく奥に固定）',0,1,.01,.6],
 grp:['影のまとまり（大きい塊で塗る）',1,7,.1,3.6],det:['束ごとの立体感',0,.8,.01,.2],blade:['束のふちの影（刃のような束）',0,1,.01,.3],strand:['毛筋（細い線）',0,1,.01,0],aok:['奥の髪の暗さ',0,1,.01,.55],
 rs:['天使の輪の強さ',0,1,.01,.85],rp:['天使の輪の位置',.05,.85,.01,.42],rw:['天使の輪の幅',.02,.3,.005,.09],rj:['天使の輪のギザギザ',0,1,.01,.6],
 rim:['リム光（縁の明かり）',0,1,.01,.35],ow:['輪郭線の太さ',0,5,.1,1.8],lh:['光の向き（左右）',-1.5,1.5,.01,-.45],lv:['光の高さ',-.3,1.3,.01,.6]};
const COL0={col:'#7a4a3a',tip:'#d9a07e',olc:'#3a1c1c',orn:'#2a2a33'};
const ODEF={bang:'std',orn:'band',pin:0,hemCut:0,sdCut:0};
const STYLES={
 lowtwin:{name:'低めツインテール',short:'低めツイン',mode:'tie',tails:2,o:{bang:'std',orn:'band'},col:{col:'#d9bfae',tip:'#f3e2d6',orn:'#7a5b8c'},
  v:{tieH:1.82,tieW:1.25,tieR:.1,tlen:3.7,tamt:34,tflare:.25,tcurl:.35,tlift:0,amt:84,vol:.35,bglen:1.38,bgn:11,bgjag:.35,bgflow:.25,sdlen:2.3,sdn:2,sdw:1.1,aho:1,loose:4}},
 pony:{name:'高めポニーテール＋長い触覚',short:'高めポニテ',mode:'tie',tails:1,o:{bang:'std',orn:'band'},col:{col:'#2e2f45',tip:'#5d6390',orn:'#1c1c24'},
  v:{tieH:.82,tieW:0,tieR:.12,tlen:3.7,tamt:48,tflare:.5,tcurl:.35,tlift:1,amt:84,vol:.4,bglen:1.36,bgn:10,bgjag:.7,bgflow:.4,sdlen:2.5,sdn:1,sdw:.85,aho:1,loose:4}},
 hime:{name:'姫カット',short:'姫カット',mode:'hang',tails:0,o:{bang:'pattsun',orn:'none',hemCut:1,sdCut:1},col:{col:'#3b3652',tip:'#5a5478',orn:'#c43b55'},
  v:{blen:4,amt:104,flare:.04,curl:0,vol:.28,bglen:1.33,bgn:17,bgw:1.05,bgflow:0,sdlen:1.3,sdn:3,sdw:1.3,aho:0,tipA:.15,step:0}},
 bob:{name:'丸ボブ（重め前髪）',short:'丸ボブ',mode:'hang',tails:0,o:{bang:'std',orn:'none'},col:{col:'#5a3a33',tip:'#9a6a58',orn:'#c43b55'},
  v:{blen:1.12,amt:96,flare:.08,curl:.9,vol:.55,step:.12,split:.35,bglen:1.46,bgn:13,bgw:1.2,bgjag:.35,bgflow:.1,bgvol:.6,bgin:.55,bggap:.35,bgsub:3,sdlen:1.05,sdn:2,sdw:1.45,sdin:.75,aho:0,loose:0}},
 layer:{name:'肩丈レイヤー（流し前髪）',short:'肩丈レイヤー',mode:'hang',tails:0,o:{bang:'side',orn:'none'},col:{col:'#c79a6c',tip:'#ecc79c',orn:'#2b3a6e'},
  v:{blen:2.05,amt:92,flare:.4,curl:-.45,vol:.5,step:.55,split:.6,bglen:1.4,bgn:11,bgpart:.35,bgflow:.7,bgjag:.5,bgvol:.5,bgin:.2,bggap:.25,bgsub:2,sdlen:1.7,sdn:2,sdw:1.15,sdin:.3,aho:1,loose:0}},
 halfup:{name:'ハーフアップ',short:'ハーフアップ',mode:'half',tails:1,o:{bang:'std',orn:'ribbon'},col:{col:'#8a5a44',tip:'#d8a886',orn:'#c43b55'},
  v:{tieH:1.15,tieW:0,tieR:.08,tlen:1.7,tamt:16,tflare:.3,tcurl:.3,tlift:.35,hsplit:1.2,blen:3.6,amt:96,flare:.22,curl:.3,vol:.45,bglen:1.36,bgn:11,bgjag:.45,sdlen:1.7,sdn:1,sdw:1,aho:1,ornS:1.15,loose:2,step:.3}},
 sbob:{name:'ドームボブ',short:'ドームボブ',mode:'hang',tails:0,front:.22,o:{bang:'std',orn:'none'},col:{col:'#7a5442',tip:'#a87c66',orn:'#c43b55'},
  v:{blen:1.05,amt:130,flare:0,curl:.22,vol:1,puff:.45,rlift:.2,messy:.05,stray:0,step:.15,split:.25,hts:1,lw:1.2,det:.6,line:.8,blade:.75,rs:.55,aok:.75,bglen:1.6,bgn:14,bgw:1.3,bgjag:.5,bgflow:.08,bgvol:.2,bgin:.3,bggap:.3,bgsub:2,sdlen:1.4,sdn:2,sdw:1.3,sdin:.35,aho:0,loose:0}},
 bob2:{name:'ストレートボブ',short:'ストレートボブ',mode:'hang',tails:0,bell:1,front:.22,o:{bang:'std',orn:'none'},col:{col:'#7a5442',tip:'#a87c66',orn:'#c43b55'},
  v:{blen:1.05,amt:230,vol:.6,bell:.6,tuck:.45,hts:.9,split:0,lw:.72,lt:.38,det:.6,line:.8,blade:1,inner:.6,aok:.9,rs:.55,bglen:1.6,bgn:19,bgw:1.3,bgjag:.5,bgflow:.08,bgvol:.2,bgin:.3,bggap:.3,bgsub:2,sdlen:1.4,sdn:2,sdw:1.3,sdin:.35,aho:0,loose:0}},
 bob2s:{name:'ストレートボブ（毛筋入り）',short:'ボブ毛筋',mode:'hang',tails:0,bell:1,front:.22,o:{bang:'std',orn:'none'},col:{col:'#7a5442',tip:'#a87c66',orn:'#c43b55'},
  v:{strand:.45,blen:1.05,amt:230,vol:.6,bell:.6,tuck:.45,hts:.9,split:0,lw:.72,lt:.38,det:.6,line:.8,blade:1,inner:.6,aok:.9,rs:.55,bglen:1.6,bgn:19,bgw:1.3,bgjag:.5,bgflow:.08,bgvol:.2,bgin:.3,bggap:.3,bgsub:2,sdlen:1.4,sdn:2,sdw:1.3,sdin:.35,aho:0,loose:0}},
 midi:{name:'さらっとストレートミディアム（流し前髪）',short:'ストレートミディアム',mode:'hang',tails:0,o:{bang:'side',orn:'none'},col:{col:'#5a3b2e',tip:'#8d6450',orn:'#2b3a6e'},
  v:{blen:2.0,amt:120,flare:.25,curl:0,vol:1,puff:1,rlift:.75,hts:.4,messy:.1,stray:0,step:.3,split:.2,bglen:1.62,bgn:12,bgpart:.45,bgflow:.95,bgjag:.45,bgvol:.55,bgin:.3,bggap:.3,bgsub:2,sdlen:2.45,sdn:2,sdw:1.2,sdin:.3,aho:0,loose:0}}};

/* ドーム方式のサンプル20種（髪型・長さ・前髪・色を変えたもの） */
{const C=[['#2b2230','#5a4a70'],['#7a5442','#a87c66'],['#c8c9d4','#eef0f6'],['#3b2a22','#6e5042'],['#a86a3c','#d9a06a'],['#e2c9a0','#f6e8c8'],['#1d2a3c','#46628a'],['#8a3b45','#c4707a'],['#5a4a3a','#8a7460'],['#b9a0d6','#e4d6f4']];
 const V=[
 ['ミニボブ',{blen:.75,bell:.4,tuck:.3,bglen:1.58}],['ベーシックボブ',{blen:1.05,bell:.6,tuck:.45}],['ロングボブ',{blen:1.7,bell:.7,tuck:.4}],['ふんわりボブ',{blen:1.1,bell:1,tuck:.7,vol:1}],['内巻きボブ',{blen:1.1,bell:.5,tuck:1,hts:.3}],
 ['外ハネボブ',{blen:1.1,bell:.6,tuck:-.4,hts:.6}],['ぱっつんボブ',{blen:1.05,bell:.6,tuck:.45},{bang:'pattsun'}],['流し前髪ボブ',{blen:1.1,bell:.6,tuck:.45,bgflow:.9,bgpart:.4},{bang:'side'}],['センター分けボブ',{blen:1.15,bell:.65,tuck:.4,bgpart:0},{bang:'center'}],['シースルーボブ',{blen:1.05,bell:.6,tuck:.45},{bang:'see'}],
 ['細束ボブ',{blen:1.05,bell:.6,tuck:.45,amt:300,lw:.55,bgn:22}],['太束ボブ',{blen:1.05,bell:.6,tuck:.45,amt:150,lw:1.2,bgn:12}],['毛筋ボブ',{blen:1.05,bell:.6,tuck:.45,strand:.5}],['ストレートロング',{blen:3.4,bell:.25,tuck:.1,hts:.8,front:.2}],['肩丈ストレート',{blen:2.1,bell:.35,tuck:.2,hts:.7}],
 ['肩丈ゆるふわ',{blen:2.1,bell:.9,tuck:.2,vol:1,puff:.8,messy:.3}],['あごラインボブ',{blen:.95,bell:.5,tuck:.6,front:.45}],['前下がりボブ',{blen:1.0,bell:.6,tuck:.45,front:.8}],['ひし形ボブ',{blen:1.2,bell:1,tuck:.9,vol:.8}],['タイトボブ',{blen:1.1,bell:.15,tuck:.1,vol:.2,sdlen:1.6}]];
 V.forEach((v,i)=>{const c=C[i%C.length],id='dome'+String(i+1).padStart(2,'0');
  STYLES[id]={name:'ドーム'+String(i+1).padStart(2,'0')+'：'+v[0],short:'ド'+String(i+1).padStart(2,'0')+v[0],mode:'hang',tails:0,dome:1,front:.22,o:Object.assign({bang:'std',orn:'none'},v[2]||{}),col:{col:c[0],tip:c[1],orn:'#c43b55'},
   v:Object.assign({blen:1.05,amt:230,vol:.6,bell:.6,tuck:.45,hts:.9,split:0,lw:.72,lt:.38,det:.6,line:.8,blade:1,inner:.6,aok:.9,rs:.55,bglen:1.6,bgn:19,bgw:1.3,bgjag:.5,bgflow:.08,bgvol:.2,bgin:.3,bggap:.3,bgsub:2,sdlen:1.4,sdn:2,sdw:1.3,sdin:.35,aho:0,loose:0},v[1])}})}

/* 頭頂からさらに上（ほぼ真上の一点）から曲面を描く方式：頂点サンプル10種（ドーム20をもとに） */
{const C=[['#2b2230','#5a4a70'],['#7a5442','#a87c66'],['#1d2a3c','#46628a'],['#c8c9d4','#eef0f6'],['#3b2a22','#6e5042'],['#8a3b45','#c4707a'],['#a86a3c','#d9a06a'],['#5a4a3a','#8a7460'],['#b9a0d6','#e4d6f4'],['#e2c9a0','#f6e8c8']];
 const V=[
 ['タイトボブ',{}],['ゆるい丸み',{bell:.4,tuck:.25,vol:.4}],['しっかり丸み',{bell:.7,tuck:.5,vol:.7}],['ミニ',{blen:.8,bell:.35,tuck:.3}],['ロングボブ',{blen:1.7,bell:.4,tuck:.3}],
 ['ぱっつん',{bell:.4,tuck:.3},{bang:'pattsun'}],['流し前髪',{bell:.4,tuck:.3,bgflow:.9,bgpart:.4},{bang:'side'}],['前下がり',{bell:.4,tuck:.3,front:.8}],['細束',{amt:320,lw:.5,bgn:22,bell:.4,tuck:.3}],['肩丈ストレート',{blen:2.1,bell:.25,tuck:.15,hts:.75}]];
 V.forEach((v,i)=>{const c=C[i],id='top'+String(i+1).padStart(2,'0');
  STYLES[id]={name:'頂点'+String(i+1).padStart(2,'0')+'：'+v[0],short:'頂'+String(i+1).padStart(2,'0')+v[0],mode:'hang',tails:0,dome:1,front:.22,o:Object.assign({bang:'std',orn:'none'},v[2]||{}),col:{col:c[0],tip:c[1],orn:'#c43b55'},
   v:Object.assign({blen:1.1,amt:230,vol:.2,bell:.15,tuck:.1,root:1,hts:.9,split:0,lw:.72,lt:.38,det:.6,line:.8,blade:1,inner:.6,aok:.9,rs:.55,bglen:1.6,bgn:19,bgw:1.3,bgjag:.5,bgflow:.08,bgvol:.2,bgin:.3,bggap:.3,bgsub:2,sdlen:1.6,sdn:2,sdw:1.3,sdin:.35,aho:0,loose:0},v[1])}})}

/* 設定JSON → {style, seed, P, OPT, COL}（足りない値は既定値とプリセットで補う） */
/* =====================================================================
   グループ方式（v4）：髪を「グループ」の組み合わせで作る。
   グループ = 根元の範囲（生え方）＋流れ（頭皮の上の進み方）＋外形（頭から離れた後の形）＋束の形。
   ===================================================================== */
const D2R=Math.PI/180,phOf=deg=>Math.PI/2+deg*D2R;
const GDEF={
 n:['束の数',1,400,1,120],layers:['層の数（奥・中・表）',1,3,1,3],
 rT0:['上端（0=頭頂）',0,2.2,.01,0],rT1:['下端',0,2.2,.01,1.9],rPh:['中心の向き（0=正面・180=後ろ）',-180,180,1,180],rW:['幅（度）',0,360,1,250],
 fDown:['下へ向かう',0,1,.01,1],fWhorl:['つむじから放射',0,1,.01,.4],fSweep:['横へ流す（＋＝正面から見て右）',-1,1,.01,0],fPart:['分け目で分かれる',0,1,.01,.5],
 exit:['頭から離れる高さ（大きいほど下）',.2,2.3,.01,1.35],lift:['根元の立ち上がり',0,1,.01,.3],vol:['頭からの浮き',0,1,.01,.6],
 len:['長さ（裾の高さ。0≒目の高さ）',-1.2,5,.01,1.1],front:['前下がり（－で前上がり）',-1,1,.01,.2],
 bulge:['ふくらみ',0,1,.01,.5],bulgeAt:['ふくらむ位置（小さいほど上）',.1,1,.01,.45],tuck:['毛先：内巻き（＋）／外ハネ（－）',-1,1,.01,.3],
 wave:['うねり',0,1,.01,0],tipVar:['毛先の長さのばらつき',0,1,.01,.4],tipSharp:['毛先のとがり',0,1,.01,.7],sub:['毛先を割る本数',1,4,1,1],messy:['毛先の散り',0,1,.01,.1],
 curve:['まっすぐ（0）↔ 曲線（1）',0,1,.01,.7],bangW:['前髪の幅（度。0=前髪なし）',0,200,1,0],lenF:['前の長さ（前髪）',-1.2,3,.01,-.22],bangSoft:['前髪から横へのつながりの幅（度）',5,120,1,35],bangSub:['前髪の毛先を割る本数',1,4,1,1],bangWm:['前髪の束の太さ（倍）',.5,2,.01,1],bangPart:['前髪の分け目の効き',0,1,.01,1],sideW:['サイドの広がり（－ですぼめる）',-1,1,.01,0],crownR:['頭頂の丸み（外形の曲線）',0,1,.01,.5],bangSideL:['前髪の両端の長さ（足し引き）',-.6,1,.01,0],bangSideFlow:['前髪の両端を外へ流す',0,1,.01,0],tAdd:['触角（前髪と横の境目）の長さ（足し引き）',-1,2,.01,0],tVol:['触角のふくらみ',0,1,.01,0],tHug:['触角を肌に沿わせる',0,1,.01,0],tFwd:['触角を前へずらす',0,1,.01,0],bangClump:['前髪のまとまり具合（0=均等）',0,1,.01,0],bangCN:['前髪のまとまりの数',3,9,1,5],bangDisp:['前髪のばらつき',0,1,.01,0],sideFwd:['サイドを顔側へ寄せる',0,1,.01,0],w:['束の太さ',.02,.45,.005,.18],t:['束の厚み',.15,1,.01,.38],split:['毛先の割れ',0,1,.01,.2],
 tieTh:['結び目の高さ（0=頭頂）',.3,2.3,.01,1.9],tiePh:['結び目の向き（180=後ろ）',-180,180,1,180],tieR:['結び目の太さ',.04,.25,.005,.1],
 tlen:['テールの長さ',.5,5,.01,2.2],tamt:['テールの束の数',4,60,1,24],tflare:['テールの広がり',0,1,.01,.3],tcurl:['テールのカール',-1,1,.01,.2],tlift:['テールの持ち上がり',0,1,.01,.3],
 aho:['本数',1,3,1,1]};
/* 種類ごとの既定値と、使う項目 */
const GK={root:['n','layers','rT0','rT1','rPh','rW'],flow:['fDown','fWhorl','fSweep','fPart','exit','lift','vol'],shape:['curve','bangW','lenF','bangSoft','bangSub','bangWm','bangPart','sideW','sideFwd','crownR','bangSideL','bangSideFlow','tAdd','tVol','tHug','tFwd','bangClump','bangCN','bangDisp','len','front','bulge','bulgeAt','tuck','wave','tipVar','tipSharp','sub','messy'],lock:['w','t','split'],tie:['tieTh','tiePh','tieR','tlen','tamt','tflare','tcurl','tlift']};
const GTYPES={
 hang:{name:'下ろす髪',sec:['root','flow','shape','lock'],d:{}},
 bangs:{name:'前髪',sec:['root','flow','shape','lock'],d:{n:16,layers:2,rT0:.12,rT1:.8,rPh:0,rW:110,fWhorl:.2,fPart:.45,exit:.95,lift:.35,vol:.5,len:-.22,front:0,bulge:.15,bulgeAt:.3,tuck:.25,tipVar:.45,tipSharp:.75,sub:2,w:.2,split:.1}},
 side:{name:'触覚・顔まわり',sec:['root','flow','shape','lock'],d:{n:2,layers:1,rMode:'edge',mirror:1,rT0:.7,rT1:.95,rPh:62,rW:14,fWhorl:0,fPart:0,exit:1.35,lift:.1,vol:.5,len:1.2,front:0,bulge:.1,bulgeAt:.4,tuck:.2,tipVar:.2,tipSharp:.7,w:.13,split:0}},
 tie:{name:'結ぶ髪（テール）',sec:['root','tie','lock'],d:{n:100,rT0:0,rT1:2.2,rPh:180,rW:360,vol:.5,w:.15,split:.2,orn:'band'}},
 ahoge:{name:'アホ毛',sec:[],d:{aho:1,w:.07}}};
const GOPT={rMode:'fill',mirror:0,cut:0,orn:'none',on:1,layBang:0,prof:0,tBoth:0};
const GGDEF={wTh:['つむじの位置（頭頂からの角度）',0,1.4,.01,.35],wPh:['つむじの向き（180=後ろ）',-180,180,1,180],
 partPh:['分け目の位置（0=中央・＋＝正面から見て右）',-60,60,1,0],partStr:['分け目の強さ',0,1,.01,.35],partEnd:['分け目の長さ',.2,1.4,.01,.8],
 blend:['段差の補正（なじませ）',0,1,.01,.6],smooth:['線のなめらかさ',0,1,.01,.6],seg:['断面の細かさ（角の数）',8,16,2,12],cull:['見えない部分を削る（まわりから見えない束・根元を消す）',0,1,1,0],crown:['頭頂のふた',0,1,1,1],capVol:['ふたの浮き',0,1,.01,.6],amt:['全体の量（倍率）',.3,2,.01,1]};
const gNew=(type,o)=>{const g={type,name:GTYPES[type].name};for(const k in GDEF)g[k]=GDEF[k][4];Object.assign(g,GOPT,GTYPES[type].d,o||{});g.tipOff=(o&&o.tipOff)||[0,0,0];return g};
const gGlob=o=>{const G={};for(const k in GGDEF)G[k]=GGDEF[k][4];for(const k in (o||{}))if(k in GGDEF&&Number.isFinite(+o[k]))G[k]=+o[k];return G};
function normGroups(a){return(a||[]).filter(g=>g&&GTYPES[g.type]).map(g=>{const o={};for(const k in g){if(k in GDEF){if(Number.isFinite(+g[k]))o[k]=+g[k]}else o[k]=g[k]}
 const t=Array.isArray(g.tipOff)&&g.tipOff.length===3?g.tipOff.map(v=>+v||0):[0,0,0];return Object.assign(gNew(g.type,o),{tipOff:t})})}
/* 始めの形（ここから自由に作り替える） */
/* 始めの形。頭頂から生やす1つのグループ（DOME）を土台に、長さ・外形・前髪を変えて作る */
const DOME={layBang:1,rMode:'point',rT0:.02,rT1:.2,rPh:180,rW:360,fWhorl:0,fPart:.12,n:130,bangW:110,lenF:.05,bangSoft:35,bangPart:0,bangSub:2,bangWm:1.3,prof:1,bulgeAt:.7,crownR:.6,front:.35,tuck:.55,bulge:.8,vol:1,len:1.75,sideW:.35,tipVar:.5,tipSharp:.8};
const dome=o=>Object.assign({},DOME,o);
/* 結ぶ髪型の前髪・触角：頭頂の1点から前へ扇形に生やす */
const FRONT=o=>dome(Object.assign({name:'前髪・触角',rPh:0,rW:170,n:60,len:1.5,bulge:.3,tuck:.2,sideW:0,front:0},o));
const TEMPLATES={
 bob:{name:'ボブ',glob:{},groups:[['hang',dome({name:'全体（前髪つき）'})]]},
 sbob:{name:'ショートボブ',glob:{},groups:[['hang',dome({name:'全体（前髪つき）',len:1.3,bulge:.7,tuck:.6,bulgeAt:.65,front:.45,tipVar:.4})]]},
 semi:{name:'セミロング（外ハネ）',glob:{},groups:[['hang',dome({name:'全体（前髪つき）',len:2.6,bulge:.55,bulgeAt:.55,tuck:-.6,front:.2,sideW:.2,tipVar:.55,tVol:.4})]]},
 long:{name:'ロングストレート',glob:{},groups:[['hang',dome({name:'全体（前髪つき）',len:3.8,bulge:.3,bulgeAt:.45,tuck:.1,front:.1,sideW:0,crownR:.55,tipVar:.45,tVol:.3,tHug:.5,tBoth:1})]]},
 hime:{name:'姫カット',glob:{},groups:[['hang',dome({name:'全体（前髪つき）',len:3.8,bulge:.25,bulgeAt:.45,tuck:.05,front:0,sideW:0,cut:1,tipVar:.04,bangSub:1,bangWm:1.6,tAdd:-1.6,tVol:.5,bangSoft:20,lenF:0})]]},
 pony:{name:'ポニーテール',glob:{},groups:[['tie',{name:'結ぶ髪',rT0:0,rT1:2.2,rPh:180,rW:250,n:110,tieTh:1.15,tlen:2.2,tamt:24,tflare:.3,tcurl:.25,tieR:.1,orn:'band'}],['hang',FRONT({len:1.6})]]},
 twin:{name:'ツインテール',glob:{},groups:[['tie',{name:'結ぶ髪',rT0:0,rT1:2.2,rPh:180,rW:250,n:110,mirror:1,tieTh:1.35,tiePh:115,tlen:2.6,tamt:18,tflare:.35,tcurl:.3,tieR:.09,orn:'band'}],['hang',FRONT({len:1.5})]]},
 blank:{name:'空（下地だけ）',glob:{},groups:[]}};
function fromTemplate(id){const T=TEMPLATES[id]||TEMPLATES.bob;return{glob:gGlob(T.glob),groups:T.groups.map(([t,o])=>gNew(t,o))}}
function normCfg(o){o=o||{};if(Array.isArray(o.groups)){const P={},OPT={},COL={};for(const k in PDEF)P[k]=PDEF[k][4];for(const k in (o.params||{}))if(k in PDEF&&Number.isFinite(+o.params[k]))P[k]=+o.params[k];
  Object.assign(OPT,ODEF,o.options||{});Object.assign(COL,COL0,o.colors||{});return{style:'custom',seed:Number.isFinite(+o.seed)?(+o.seed|0):11,P,OPT,COL,groups:normGroups(o.groups),glob:gGlob(o.global)}}
 const style=STYLES[o.style]?o.style:'pony',st=STYLES[style],P={},OPT={},COL={};
 for(const k in PDEF)P[k]=PDEF[k][4];Object.assign(P,st.v);for(const k in (o.params||{}))if(k in PDEF&&Number.isFinite(+o.params[k]))P[k]=+o.params[k];
 Object.assign(OPT,ODEF,st.o||{},o.options||{});Object.assign(COL,COL0,st.col||{},o.colors||{});
 return{style,seed:Number.isFinite(+o.seed)?(+o.seed|0):11,P,OPT,COL}}
const isCfg=o=>!!o&&typeof o==='object'&&o.mode==='anime'&&(o.params||o.style||o.groups)!==undefined;

/* ---------------- 頭の形の表（顔GLBの頭メッシュの頂点から） ---------------- */
const TNT=64,TNP=128;
function headTable(pos){let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];const n=pos.length/3,g=(i,c)=>pos[i*3+c];
 for(let i=0;i<n;i++)for(let c=0;c<3;c++){const v=g(i,c);if(v<mn[c])mn[c]=v;if(v>mx[c])mx[c]=v}
 const h=mx[1]-mn[1],s=2.97/h,C=[0,mn[1]+.556*h,mn[2]+.46*(mx[2]-mn[2])],T=new Float32Array(TNT*TNP);
 for(let i=0;i<n;i++){const x=(g(i,0)-C[0])*s,y=(g(i,1)-C[1])*s,z=(g(i,2)-C[2])*s,r=Math.hypot(x,y,z);if(r<1e-6)continue;
  const th=Math.round(Math.acos(y/r)/Math.PI*(TNT-1));let ph=Math.atan2(z,-x);if(ph<0)ph+=TAU;const k=th*TNP+Math.round(ph/TAU*TNP)%TNP;if(r>T[k])T[k]=r}
 for(let it=0;it<60;it++){let miss=0;for(let a=0;a<TNT;a++)for(let b=0;b<TNP;b++){const k=a*TNP+b;if(T[k]>0)continue;miss++;let su=0,c=0;
  for(const[da,db]of[[-1,0],[1,0],[0,-1],[0,1]]){const aa=a+da;if(aa<0||aa>=TNT)continue;const v=T[aa*TNP+(b+db+TNP)%TNP];if(v>0){su+=v;c++}}if(c)T[k]=su/c}if(!miss)break}
 const O=T.slice();for(let a=0;a<TNT;a++)for(let b=0;b<TNP;b++)T[a*TNP+b]=.25*O[a*TNP+(b+TNP-1)%TNP]+.5*O[a*TNP+b]+.25*O[a*TNP+(b+1)%TNP];
 const ny=(mn[1]-C[1])*s;return{TAB:T,C,s,top:[0,mx[1],0],pivot:[(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2],neckY:ny-.25,torsoY:ny-.95}}
function makeSurf(TAB){return d=>{if(!TAB)return[d[0]*H[0],d[1]*H[1],d[2]*H[2]];
 const l=Math.hypot(d[0],d[1],d[2])||1,y=Math.max(-1,Math.min(1,d[1]/l));
 const th=Math.acos(y)/Math.PI*(TNT-1);let ph=Math.atan2(d[2],-d[0]);if(ph<0)ph+=TAU;ph=ph/TAU*TNP;
 const t0=Math.min(TNT-2,th|0),ft=th-t0,p0=Math.min(TNP-1,ph|0),fp=ph-p0,p1=(p0+1)%TNP,g=(a,b)=>TAB[a*TNP+b];
 const R=(g(t0,p0)*(1-fp)+g(t0,p1)*fp)*(1-ft)+(g(t0+1,p0)*(1-fp)+g(t0+1,p1)*fp)*ft;
 return[d[0]/l*R,d[1]/l*R,d[2]/l*R]}}

/* ---------------- シェーダー ---------------- */
function materials(){
const U={uBase:{value:new THREE.Color()},uTip:{value:new THREE.Color()},uS1:{value:new THREE.Color()},uS2:{value:new THREE.Color()},uRingC:{value:new THREE.Color()},uRimC:{value:new THREE.Color()},
 uL:{value:new THREE.Vector3(.4,.7,.6)},uLr:{value:new THREE.Vector3(-.6,.3,-.6)},uTipA:{value:.35},uSoft:{value:.03},uT1:{value:.5},uT2:{value:.3},uAOk:{value:.5},uDet:{value:.28},uBlade:{value:.3},uInner:{value:.35},uLine:{value:.6},uEdge:{value:.6},uEdgeC:{value:new THREE.Color()},uR2:{value:.45},
 uRS:{value:.85},uRP:{value:.42},uRW:{value:.09},uRJ:{value:.6},uRim:{value:.35},uOW:{value:1.8},uRes:{value:new THREE.Vector2(1,1)},uOC:{value:new THREE.Color()}};
const hairVS=`attribute vec3 sn;attribute vec3 aux;uniform float uDet;varying vec3 vN,vW,vA;varying vec2 vU;varying float vY;
void main(){vY=position.y;vec4 wp=modelMatrix*vec4(position,1.);vW=wp.xyz;vN=normalize(mat3(modelMatrix)*normalize(mix(sn,normal,uDet)));vU=uv;vA=aux;gl_Position=projectionMatrix*viewMatrix*wp;}`;
const hairFS=`uniform vec3 uEdgeC,uOC,uBase,uTip,uS1,uS2,uRingC,uRimC,uL,uLr;varying float vY;uniform float uBlade,uEdge,uR2,uLine,uInner,uTipA,uSoft,uT1,uT2,uAOk,uRS,uRP,uRW,uRJ,uRim;varying vec3 vN,vW,vA;varying vec2 vU;
void main(){vec3 n=normalize(vN),V=normalize(cameraPosition-vW);
 float ao=vA.y*(1.-uInner*vA.z);
 float v=dot(n,normalize(uL))*.5+.5-(1.-ao)*uAOk;
 vec3 base=mix(uBase,uTip,uTipA*smoothstep(.4,1.,vU.x));
 float lit=smoothstep(uT1-uSoft,uT1+uSoft,v);
 vec3 c=mix(base*uS1,base,lit);
 float band=smoothstep(uT1-.07-uSoft,uT1-.07+uSoft,v)*(1.-lit);c=mix(c,base*uEdgeC,band*uEdge);
 float bl=smoothstep(.3,1.,abs(vU.y))*step(.001,vU.x)*uBlade;c=mix(c,c*uS1*.92,bl);
 float fixd=1.-smoothstep(.3,.55,ao-.25*vA.z);c=mix(c,base*uS2,fixd*(.35+.65*(1.-lit)));
 vec3 nv=normalize((viewMatrix*vec4(n,0.)).xyz);
 float ac=1.-abs(vU.y),off=(fract(vA.x*7.31)-.5)*uRJ*.12,rr=nv.y-(uRP+off);
 float top=uRW*.45,bot=-uRW*(.45+uRJ*2.2*ac*ac*(.6+.8*fract(vA.x*3.7))),e=.012;
 float ring=smoothstep(top+e,top,rr)*smoothstep(bot-e,bot,rr)*smoothstep(.05,.3,nv.z)*smoothstep(uT2,uT1+.1,v)*(1.-smoothstep(.7,.9,vU.x))*smoothstep(-.45,-.05,vY)*uRS;
 c=mix(c,uRingC,ring);
 float r2=nv.y-(uRP+.14+off*.6),h2=uRW*.3;float ring2=smoothstep(h2+e,h2,abs(r2))*smoothstep(.05,.3,nv.z)*lit*(1.-smoothstep(.6,.85,vU.x))*smoothstep(-.3,.1,vY)*uR2*uRS;
 c=mix(c,mix(c,uRingC,.6),ring2);
 float ln=smoothstep(.8,.97,abs(vU.y))*(1.-smoothstep(.88,1.,vU.x))*step(.001,vU.x);c=mix(c,uOC,ln*uLine*.85);
 float fr=1.-max(0.,dot(n,V));c+=uRimC*smoothstep(.6,.85,fr)*smoothstep(-.1,.5,dot(n,normalize(uLr)))*uRim*ao;
 gl_FragColor=vec4(c,1.);}`;
const hairMat=new THREE.ShaderMaterial({uniforms:U,vertexShader:hairVS,fragmentShader:hairFS});
/* 輪郭線：束ごとの法線で画面上に一定幅だけ押し出した裏面 */
const olVS=`attribute vec3 aux;uniform float uOW;uniform vec2 uRes;void main(){vec4 wp=modelMatrix*vec4(position,1.);vec4 c=projectionMatrix*viewMatrix*wp;
 vec4 c2=projectionMatrix*viewMatrix*(wp+vec4(normalize(mat3(modelMatrix)*normal)*.05,0.));vec2 d=c2.xy/c2.w-c.xy/c.w;float l=length(d);d=l>1e-6?d/l:vec2(0.);
 float k=(1.-.55*smoothstep(.75,1.,uv.x))*(1.-.55*aux.z)*(.15+.85*smoothstep(.02,.18,uv.x));c.xy+=d*uOW*k*2./uRes*c.w;c.z+=.0004*c.w;gl_Position=c;}`;
const olMat=new THREE.ShaderMaterial({uniforms:U,vertexShader:olVS,fragmentShader:`uniform vec3 uOC;void main(){gl_FragColor=vec4(uOC,1.);}`,side:THREE.BackSide});
const headOlMat=new THREE.ShaderMaterial({uniforms:{uOW:U.uOW,uRes:U.uRes,uOC:{value:new THREE.Color(.25,.13,.12)}},vertexShader:olVS,fragmentShader:`uniform vec3 uOC;void main(){gl_FragColor=vec4(uOC,1.);}`,side:THREE.BackSide});
const GM=new THREE.DataTexture(new Uint8Array([150,150,150,255,205,205,205,255,235,235,235,255]),3,1,THREE.RGBAFormat);GM.minFilter=GM.magFilter=THREE.NearestFilter;GM.needsUpdate=true;
const GMF=new THREE.DataTexture(new Uint8Array([200,200,200,255,228,228,228,255,245,245,245,255]),3,1,THREE.RGBAFormat);GMF.minFilter=GMF.magFilter=THREE.NearestFilter;GMF.needsUpdate=true;
 const fsMat=new THREE.MeshBasicMaterial({color:new THREE.Color(.94,.84,.86),blending:THREE.MultiplyBlending,transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
 return{U,hairMat,olMat,headOlMat,GM,GMF,fsMat}}
function updateColors(U,P,COL){const b=new THREE.Color(COL.col),t=new THREE.Color(COL.tip),hsl={};b.getHSL(hsl);
 U.uBase.value.copy(b);U.uTip.value.copy(t);
 const cool=P.shCool,k1=1-.42*P.sh1,k2=k1*(1-.38*P.sh2);
 const tint=(k,amt)=>new THREE.Color(k*(1-.12*amt*cool+.06*(1-cool)),k*(1-.16*amt*cool),k*(1+.2*amt*cool-.08*(1-cool)));
 U.uS1.value.copy(tint(k1,1));U.uS2.value.copy(tint(k2,1.6));U.uEdgeC.value.setRGB(k1*1.28,k1*.98,k1*(1.02+.12*cool));
 const rh={};b.getHSL(rh);U.uRingC.value.setHSL(rh.h,Math.min(1,rh.s*1.05+.08),Math.min(.93,rh.l+.32+.15*(1-rh.l)));U.uRimC.value.copy(b).lerp(new THREE.Color(1,.95,1),.6).multiplyScalar(.6);
 U.uOC.value.copy(new THREE.Color(COL.olc))}
function applyUniforms(M,P,COL){const U=M.U;U.uTipA.value=P.tipA;U.uSoft.value=P.soft;U.uT1.value=.5;U.uT2.value=.5-.22*(.4+P.sh2);U.uAOk.value=P.aok*.6;U.uDet.value=P.det;U.uBlade.value=P.blade;U.uInner.value=P.inner;U.uLine.value=P.line;U.uEdge.value=P.edge;U.uR2.value=P.ring2;
 U.uRS.value=P.rs;U.uRP.value=P.rp;U.uRW.value=P.rw;U.uRJ.value=P.rj;U.uRim.value=P.rim;U.uOW.value=P.ow;updateColors(U,P,COL)}


/* カメラに合わせて光を回す（光の向き lh/lv はカメラから見た向き） */
function followLight(M,P,cam,target){const az=Math.atan2(cam.position.x-target.x,cam.position.z-target.z),L=new THREE.Vector3(Math.sin(P.lh)*Math.cos(P.lv),Math.sin(P.lv),Math.cos(P.lh)*Math.cos(P.lv));
 L.applyAxisAngle(new THREE.Vector3(0,1,0),az);M.U.uL.value.copy(L);M.U.uLr.value.set(-L.x,.25,-L.z).normalize();return L}

/* ---------------- 生成 ---------------- */
function build(cfg,head,M){const{style,seed,P,OPT,COL,groups,glob}=normCfg(cfg),st=groups?{mode:'groups',tails:0}:STYLES[style],olMat=M.olMat,GM=M.GM;
 const surf=makeSurf(head&&head.TAB);
 const neck={position:{y:head?head.neckY:-1.3,z:-.05}},torso={position:{x:0,y:head?head.torsoY:-2.55,z:-.05},scale:{x:1.5,y:.75,z:.62}};
 const headPt=(th,ph,off)=>{const d=dirA(th,ph),s=surf(d);return madd(s,d,off)};
 function pushOut(p,clr){let q=p;
  if(q[1]>-.95){const l=len(q)||1,d=mul(q,1/l),R=len(surf(d))+clr;if(l<R)q=mul(d,R)}
  const ny=neck.position.y;if(q[1]<ny+.75&&q[1]>ny-.75){const dx=q[0],dz=q[2]-neck.position.z,r=Math.hypot(dx,dz),R=.47+clr;if(r<R){const k=R/(r||1);q=[dx*k,q[1],neck.position.z+dz*k]}}
  const t=torso,cx=t.position.x,cy=t.position.y,cz=t.position.z,dx=q[0]-cx,dy=q[1]-cy,dz=q[2]-cz,k=Math.hypot(dx/t.scale.x,dy/t.scale.y,dz/t.scale.z),K=1+clr*1.6;
  if(k<K&&k>1e-4)q=[cx+dx/k*K,cy+dy/k*K,cz+dz/k*K];return q}
const hairline=ph=>{const d=dFront(ph);return .8+.47*sm(.25,1.35,d)+.72*sm(1.45,2.45,d)+.38*sm(2.45,3.05,d)};

const headCtr=(i,p)=>[0,Math.min(.15,p[1]),-.05];
function tiePoints(st){const n=st.tails;if(!n)return[];
 const mk=ph=>{const d=dirA(P.tieH,ph);return{p:madd(surf(d),d,.05+P.tieR*.4),ph}};
 return n===1?[mk(1.5*Math.PI+P.tieW*.6)]:[-1,1].map(s=>mk(1.5*Math.PI+s*Math.max(.35,Math.abs(P.tieW))))}
/* 頭皮の根元を均等に配る（フィボナッチ球＋ゆらぎ） */
function scalpRoots(n,r,salt,thMax){const out=[],N=Math.round(n/.47);salt=salt||0;
 for(let i=0;i<N;i++){const y=1-2*(i+.5)/N,th=Math.acos(y)+(r()-.5)*.05,ph=(i*2.39996+seed*.37+salt+(r()-.5)*.08)%TAU;
  const hl=hairline(ph);if(th<hl-.04&&(!thMax||th<thMax))out.push([th,ph,hl])}return out}
/* 層：in=内側（幅広・頭に近い・暗い）／mid=中間／out=表（太め・外側・天使の輪とシルエット担当） */
const LY={in:{w:1.5,off:.5,bul:.5,dark:.85},mid:{w:1,off:1,bul:1,dark:.3},out:{w:1.25,off:1,bul:1.35,dark:0,add:.035}};
const trimY=(pts,y)=>{for(let i=1;i<pts.length;i++)if(pts[i][1]<y){const a=pts[i-1],b=pts[i],k=(a[1]-y)/((a[1]-b[1])||1);return pts.slice(0,i).concat([vmix(a,b,k)])}return pts};
/* 根元 → 結び目へ集まる束 */
function tieLock(L,th0,ph0,hl,T,r,extra,ly){const Y=LY[ly||'mid'];const d0=dirA(th0,ph0),tp=T.p,dt=nrm(tp),rnd=r(),M=22,pts=[],ga=r()*TAU,gr=Math.sqrt(r())*P.tieR*.7;
 const sd=nrm(cross(dt,UP)),disk=madd(mul(sd,Math.cos(ga)*gr),UP,Math.sin(ga)*gr*.8),lay=(.012+.035*(1-th0/2.2)*(.5+.5*rnd))*Y.off+(extra||0)+(Y.add||0)*(1+P.vol);
 for(let i=0;i<=M;i++){const q=i/M,dd=nrm(vmix(d0,dt,q));let p=madd(surf(dd),dd,lay+(.025+.07*P.vol+.05*P.puff)*Y.bul*Math.sin(Math.PI*q)*(1-q*.4)+P.rlift*.06*Math.sin(Math.PI*Math.min(1,q*2.2))*(1-th0/2.4));p=vmix(p,add(tp,disk),sm(.82,1,q));pts.push(p)}
 L.push({part:'back',pts,w:.15*Y.w*P.lw*(1.1-.25*th0/2),t:P.lt,tip:'gather',ctr:headCtr,layer:Y.dark,rnd,bulge:.15})}
/* 根元 → 頭に沿って下ろす束（裾を切りそろえることもできる） */
function hangLock(L,th0,ph0,hl,r,front,ly){const Y=LY[ly||'mid'],rnd=r(),cut=!!OPT.hemCut,dd=((ph0-Math.PI/2+3*Math.PI)%TAU)-Math.PI,sg=dd>=0?1:-1,ad=Math.abs(dd);
 /* 厚みは高さだけで決める（全束で共通）→ 外形がなめらかな一枚の塊になる */
 const lv=ly==='in'?.4:ly==='out'?1.12:.8,offAt=th=>.012+(.025+.2*P.vol)*lv*(.55+.45*sm(.1,1.4,th))+(Y.add||0)*(.5+P.vol);
 const phE=ad<1.3?Math.PI/2+sg*(1.3+.06*rnd):ph0,thE=Math.max(1.6,th0+.08),PA=12,pts=[];
 for(let i=0;i<=PA;i++){const q=i/PA,th=lerp(th0,thE,q);pts.push(headPt(th,lerp(ph0,phE,sm(0,1,q)),.012+(offAt(th)-.012)*(.25+.75*sm(0,.2,th-th0))+P.rlift*.06*Math.sin(Math.PI*Math.min(1,q*1.8))*(1-th0/2.2)))}
 const E=pts[PA],hd=nrm([E[0],0,E[2]]),wF=1-dFront(phE)/Math.PI;
 const bl=P.blen*(ly==='out'?1-.45*P.step:ly==='in'?.98:1),hem=-(bl+front*(wF-.5)*2)-(cut?.015*rnd:(.06+.16*P.hts)*rnd*(1+P.messy)),Ls=Math.max(.3,E[1]-hem),PT=Math.max(8,Math.round(Ls/.1));
 const sk=Math.abs(hd[0])*sm(.6,1.6,E[1]-hem),sx=Math.sign(E[0])||1,tg=[-hd[2],0,hd[0]],md=(r()-.5)*P.messy,mo=(r()-.5)*P.messy,Lc=Math.min(Ls,1.6);
 for(let j=1;j<=PT;j++){const u=j/PT;
  /* 全束共通の外形：ふくらみ（中ほど）→ 毛先で内巻き／外ハネ */
  const out=P.flare*Lc*.2*sm(0,.8,u)+P.puff*.2*lv*Math.sin(Math.PI*Math.min(1,u*.85))-P.curl*Lc*.2*sm(.55,1,u)*sm(.55,1,u);
  const tip=sm(.75,1,u),o2=out+mo*.06*tip,lt=md*.07*tip,back=sk*sm(0,.5,u)*.55,inw=sk*.2*sm(0,.6,u),up=P.curl>0?P.curl*.08*sm(.8,1,u)*Lc:0;
  pts.push(pushOut([E[0]+hd[0]*o2-sx*inw+tg[0]*lt,E[1]-Ls*u+up,E[2]+hd[2]*o2-back+tg[2]*lt],.03+offAt(1.6)*.6))}
 L.push({part:'back',pts,w:.17*Y.w*P.lw,t:P.lt*.85,tip:cut?'cut':'point',ts:cut?1:.95-.5*P.hts,ctr:headCtr,layer:Y.dark,rnd,bulge:.06,cres:.8})}
/* ベル形の下ろし髪（新ボブ）：髪全体の外形（高さごとの半径）を決め、全束がその面に沿って落ちる。
   頬〜あごの高さで外へふくらみ（bell）、裾で内へ入る（tuck） */
function bellLock(L,th0,ph0,hl,r,front,ly){const Y=LY[ly||'mid'],rnd=r(),dd=((ph0-Math.PI/2+3*Math.PI)%TAU)-Math.PI,sg=dd>=0?1:-1,ad=Math.abs(dd);
 const lv=ly==='in'?.8:ly==='out'?1.04:.93,o0=(.03+.16*P.vol)*lv;
 const phE=ad<1.3?Math.PI/2+sg*(1.06+.2*rnd):ph0,thE=Math.max(1.3,th0+.08),PA=12,pts=[];
 for(let i=0;i<=PA;i++){const q=i/PA,th=lerp(th0,thE,q);pts.push(headPt(th,lerp(ph0,phE,sm(0,1,q)),.012+o0*lerp((.5+.5*sm(0,1.1,th))*(.3+.7*sm(0,.2,th-th0)),.3+.7*sm(0,1.25,th),P.root)))}
 const E=pts[PA],hd=nrm([E[0],0,E[2]]),rE=Math.hypot(E[0],E[2]),wF=1-dFront(phE)/Math.PI;
 const hem=-(P.blen+front*(wF-.5)*2)-(.05+.18*P.hts)*rnd-(ly==='in'?.04:0);
 const Ls=Math.max(.3,E[1]-hem),PT=Math.max(10,Math.round(Ls/.08)),side=nrm(cross(UP,hd)),la=(r()-.5)*.06;
 /* 半径の上乗せ：ふくらみ（頬〜あご）− 裾の内入れ */
 const add=y=>{const t=Math.min(1,Math.max(0,(E[1]-y)/(Ls*.6))),k=Math.min(1,Math.max(0,(y-hem)/(Ls*.4)));return P.bell*.42*lv*(1-.55*sm(.5,.7,wF))*(1-(1-t)*(1-t))-P.tuck*.3*(1-k)*(1-k)*(.85+.3*rnd)};
 for(let j=1;j<=PT;j++){const u=j/PT,y=E[1]-Ls*u,R=rE+add(y),b=la*sm(0,.4,u);
  pts.push(pushOut([hd[0]*R+side[0]*b,y+P.tuck*.06*sm(.85,1,u),hd[2]*R+side[2]*b+(E[2]-hd[2]*rE)],.03))}
 L.push({part:'back',pts,w:(ly==='out'?.21:.18)*P.lw,t:P.lt,tip:'point',ts:.95-.5*P.hts,ctr:headCtr,layer:Y.dark,rnd,bulge:.05,cres:.9})}
const LAYERS=[['in',.45,1.3,0],['mid',.75,0,0],['out',.3,2.1,1.3]];
function genScalpTie(L,st,ties,r){for(const[ly,k,salt,tm]of LAYERS)for(const[th0,ph0,hl]of scalpRoots(P.amt*k,r,salt,tm)){let T=ties[0];if(ties.length>1)T=ties[(dirA(th0,ph0)[0]>0)===(ties[1].p[0]>0)?1:0];tieLock(L,th0,ph0,hl,T,r,0,ly)}}
/* 頭頂から全部伸ばす方式（ドーム）：根元はすべて頭頂付近。経線に沿って降り、生え際の段差が出ない */
function genDome(L,st,r){for(const[ly,k,salt]of LAYERS){const n=Math.max(8,Math.round(P.amt*k*.9));
  for(let i=0;i<n;i++){const ph=((i+.5)/n*TAU+salt*.37+(r()-.5)*.5/n*TAU)%TAU;if(ly!=='in'&&dFront(ph)<.5)continue;
   bellLock(L,lerp(.05+.14*r(),.004+.02*r(),P.root),ph,hairline(ph),r,st.front||0,ly)}}}
function genScalpHang(L,st,r){if(st.dome)return genDome(L,st,r);for(const[ly,k,salt,tm]of LAYERS)for(const[th0,ph0,hl]of scalpRoots(P.amt*k,r,salt,tm)){const fz=th0>.22&&dFront(ph0)<.62;if(fz&&ly==='out')continue;(st.bell?bellLock:hangLock)(L,th0,ph0,hl,r,st.front||0,fz?'in':ly)}}
/* ハーフアップ：上の範囲は結び目へ、下は下ろす。結ぶ束は下ろす束の上に重ねる */
function genScalpHalf(L,st,ties,r){for(const[ly,k,salt]of LAYERS)for(const[th0,ph0,hl]of scalpRoots(P.amt*k,r,salt)){if(th0<P.hsplit)tieLock(L,th0,ph0,hl,ties[0],r,.03,ly);else hangLock(L,th0,ph0,hl,r,0,ly==='out'?'mid':ly)}}
/* テール：結び目から出る束。中心軸（3次ベジェ）に沿って、断面内の位置を広げてから毛先でまとめる */
function bez(a,b,c,d,t){const u=1-t;return[0,1,2].map(k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k])}
function genTail(L,T,r,idx){const tp=T.p,o=nrm([tp[0],0,tp[2]]),Lt=P.tlen,c=P.tcurl,f=P.tflare,lf=P.tlift;
 const bk=Math.abs(o[0]),A=[tp,madd(madd(tp,o,Lt*(.12+.18*lf)),UP,Lt*(-.14+.27*lf)),add(madd(madd(tp,o,Lt*(.22+.12*lf+.1*f)),UP,-Lt*(.42-.05*lf)),[0,0,-Lt*.16*bk]),add(madd(madd(tp,o,Lt*(.1+.06*lf+.12*f-.22*c)),UP,-Lt*.93),[0,0,-Lt*.3*bk])];
 const NS=40,AX=[],FR=[];for(let i=0;i<=NS;i++)AX.push(pushOut(bez(...A,i/NS),.2));
 let e1=nrm(cross(nrm(sub(AX[1],AX[0])),[o[0],.3,o[2]]));
 for(let i=0;i<=NS;i++){const t=nrm(sub(AX[Math.min(NS,i+1)],AX[Math.max(0,i-1)]));e1=nrm(sub(e1,mul(t,dot(e1,t))));FR.push([t,e1,cross(t,e1)])}
 const axAt=u=>{const x=Math.min(NS-1e-4,Math.max(0,u*NS)),i=x|0,k=x-i;return[vmix(AX[i],AX[i+1],k),FR[i]]};
 const n=Math.round(P.tamt);
 for(let s=0;s<n;s++){const rnd=r(),ta=r()*TAU,tm=P.messy*(.2+.4*r()),a=s*2.39996+r()*.3,rr=Math.sqrt((s+.5)/n),Ls=1-.3*r()*r()-.12*rr*r(),M=30,pts=[],cs=[];
  for(let i=0;i<=M;i++){const u=i/M*Ls,[c0,[,e1_,e2_]]=axAt(u),spread=P.tieR*(1+f*3.2*Math.sin(Math.PI*Math.min(1,u/.9)))*(1-.7*sm(.5,1,u))*rr,aa=a+P.twist*1.6*u;
   const dv=tm*.22*Lt*.12*sm(.6,1,u/Ls)*Math.max(.3,rr);pts.push(madd(madd(c0,e1_,Math.cos(aa)*spread+Math.cos(ta)*dv),e2_,Math.sin(aa)*spread+Math.sin(ta)*dv));cs.push(c0)}
  L.push({part:'tail',pts,w:.14*P.lw*(1.15-.3*rr),t:P.lt,tip:'point',ts:.45,ctr:i=>cs[i],layer:.8*(1-rr),rnd,bulge:.55})}
 return{AX,o}}
/* 前髪：種類ごとに作り分け（標準の束／ぱっつん／シースルー／センター分け／流し） */
/* 前髪は2層：奥（幅広・頭寄り・少し短く暗い）→ 手前（とがった束）。シースルーは奥を作らない */
function genBangs(L,r){if(OPT.bang!=='see')bangPass(L,r,'back');bangPass(L,r,'front')}
function bangPass(L,r,pass){const ty=OPT.bang,bk=pass==='back';let n=Math.round(P.bgn*(bk?.6:1)),pt=P.bgpart,spread=2.25,wM=bk?1.35:1,flow=P.bgflow;
 if(ty==='pattsun'){spread=1.9;flow=0}if(ty==='see'){n=Math.max(4,Math.round(n*.6));wM=.6}if(ty==='center')pt=0;
 const sw=Math.sign(pt)||1,cutY=headPt(P.bglen,Math.PI/2,0)[1]+(bk?.03:0),thB=bk?-.06:0,dB=bk?-.014:0;
 /* 手前の層は「まとまり」で作る：大きい束を並べ、束ごとに毛先を S 本に割って長さに差をつける */
 const chunk=!bk&&ty!=='pattsun'&&ty!=='see'&&P.bgsub>1,S=chunk?Math.round(P.bgsub):1,nc=chunk?Math.max(3,Math.round(n/(S*.7))):n,span=spread/nc;
 for(let k=0;k<nc;k++){const rnd=r();let dph=((k+.5)/nc-.5)*spread;if(ty==='center')dph=(Math.sign(dph)||1)*(.28+Math.abs(dph)*.8);
  const side=dph>=0?1:-1,ad=Math.abs(dph),M=26,th0=(.32+.1*r())*(1-.45*sm(.5,1,P.vol));let thE,ph1,tip='point';
  const ph0=Math.PI/2+pt+dph*.5;ph1=Math.PI/2+pt+dph*(1+.12*ad)+side*flow*.22;
  if(ty==='std'){thE=P.bglen-.07+.1*sm(.2,.75,ad)+.18*sm(.8,1.12,ad)+P.bgjag*((k%2?-.07:.03)+(r()-.5)*.06)}
  else if(ty==='pattsun'){thE=P.bglen+.5;tip='cut'}
  else if(ty==='see'){thE=P.bglen+.02+P.bgjag*(r()-.5)*.08+.12*sm(.8,1.1,ad)}
  else if(ty==='center'){thE=P.bglen-.06+.25*sm(.3,1.15,ad)+P.bgjag*(r()-.5)*.05;ph1+=side*(.25+.35*flow)}
  else{const dw=-sw;/* 分け目から離れる向きへ流し、流れる先ほど長く（片目にかかる） */
   thE=P.bglen-.18+.28*sm(-1.1,1.1,dw*dph)+P.bgjag*(r()-.5)*.06;ph1=Math.PI/2+pt+dph*(1+.1*ad)+dw*(.3+.55*flow)}
  thE+=thB;const lead=Math.floor(r()*S);
  for(let s=0;s<S;s++){const sf=S>1?s/(S-1)-.5:0,dep=.03+.016*(k%2)+.01*rnd+dB+.004*s;
   const tE=thE+(S>1?(s===lead?.03:-.05-.07*r())*(.6+.6*P.bgjag):0),pR=ph0+sf*span*.3,pT=ph1+sf*span*(.75+.5*P.bggap),inw=-(ty==='side'?sw:side)*P.bgin*.09,md=ty==='pattsun'?0:(r()-.5)*P.messy*.04;
   let pts=[];
   for(let i=0;i<=M;i++){const q=i/M,qq=q*q,lift=(.02+.04*P.vol+.07*P.bgvol)*Math.sin(Math.PI*Math.min(1,q*1.15))*(1-.25*q);
    const thq=lerp(th0,tE,q),vo=.012+(.025+.2*P.vol)*1.12*(.55+.45*sm(.1,1.4,thq))*(.25+.75*sm(0,.25,thq-th0)),hg=st.mode!=='tie';
    pts.push(headPt(lerp(th0,tE,q),lerp(pR,pT,qq)+(ty==='pattsun'?0:Math.sin(q*Math.PI)*flow*.08*side)+(inw+md)*sm(.6,1,q),(hg?lerp(vo,dep+.035*Math.sqrt(q)+lift,sm(.2,.85,q)):dep+.035*Math.sqrt(q)+lift)-(ty==='pattsun'?0:.022*sm(.78,1,q))))}
   if(tip==='cut')pts=trimY(pts,cutY+(r()-.5)*.012+P.bgjag*((k%3===1)?.03:0)*(r()<.6?1:0));
   const wBase=chunk?span*.62*(1-.45*P.bggap)/S*1.35:.2*(1-.25*ad/1.12)*(ty==='pattsun'?.95:1);
   L.push({part:'bangs',pts,w:wBase*P.bgw*P.lw*wM*(chunk?1:1),t:P.lt*.9,tip,ts:(chunk?.32:.4)+.4*(1-P.bgjag)*(1-P.bgjag),ctr:headCtr,layer:bk?.6:0,rnd:(rnd+s*.37)%1,bulge:ty==='pattsun'?.05:.22,cres:1.1})}}}
/* 後れ毛：うなじと耳の前に細い毛 */
function genLoose(L,r){const n=Math.round(P.loose);for(let k=0;k<n;k++){const rnd=r(),nape=k%2===0,s=(k>>1)%2?1:-1;
 const ph=nape?1.5*Math.PI+s*(.25+.35*r()):Math.PI/2+s*(1.32+.08*r()),th=nape?2.05+.1*r():1.32+.06*r(),b=headPt(th,ph,.02),o=nrm([b[0],0,b[2]]),Ls=(nape?.45:.75)+.35*r(),pts=[];
 for(let i=0;i<=14;i++){const u=i/14;pts.push(pushOut(madd(madd(b,UP,-Ls*u),o,.05*Math.sin(Math.PI*u*1.2)+.03*u),.03))}
 L.push({part:'side',pts,w:.042*P.lw,t:.6,tip:'point',ts:.15,ctr:headCtr,layer:.3,rnd,bulge:.2})}}
/* 触覚：こめかみから耳の前を通って垂れる。切りそろえると姫毛になる */
function genSide(L,r){const n=Math.round(P.sdn);if(!n||P.sdlen<.05)return;const cut=!!OPT.sdCut,yCut=headPt(1.45,Math.PI/2+1.1,.05)[1]-P.sdlen;
 for(const side of[1,-1])for(let k=0;k<n;k++){const rnd=r(),ph0=Math.PI/2+side*(.88+.13*k+.04*rnd),ph1=Math.PI/2+side*(1.1+.1*k),th0=.72+.05*k,th1=1.45,pts=[];
  for(let i=0;i<=8;i++){const q=i/8;pts.push(headPt(lerp(th0,th1,q),lerp(ph0,ph1,q),.045+.02*q+.012*k))}
  const E=pts[8],Ls=cut?Math.max(.2,E[1]-yCut):P.sdlen*(1-.18*k)*(.9+.2*rnd),PT=Math.max(6,Math.round(Ls/.12)),fw=nrm([E[0],0,E[2]]);
  for(let j=1;j<=PT;j++){const u=j/PT,ci=P.sdin*sm(.35,1,u);pts.push(pushOut([E[0]*(1-.3*ci)-fw[0]*.08*Math.sin(Math.PI*u),E[1]-Ls*u,E[2]+.12*Math.sin(Math.PI*u*.8)*(1-.5*u)+fw[2]*.05*u+.32*ci],.04+.012*k))}
  L.push({part:'side',pts,w:.13*P.sdw*P.lw*(1-.12*k),t:P.lt*.85,tip:cut?'cut':'point',ts:.35,ctr:headCtr,layer:.1,rnd,bulge:cut?.05:.25})}}
function genAhoge(L,r){for(let k=0;k<P.aho;k++){const rnd=r(),ph=Math.PI/2+(k-.5*(P.aho-1))*.55+(r()-.5)*.3,th=.12+.08*k,b=headPt(th,ph,.03),fw=dirA(Math.PI/2,ph),s=.75+.3*rnd,pts=[];
  for(let i=0;i<=16;i++){const u=i/16,a=u*Math.PI*1.15;pts.push(madd(madd(b,UP,Math.sin(a)*.38*s+.06*u),fw,(1-Math.cos(a))*.3*s))}
  L.push({part:'ahoge',pts,w:.07*P.lw,t:.5,tip:'point',ts:.2,ctr:headCtr,layer:0,rnd,bulge:.35})}}

/* ---------------- 髪飾り（ゴム／留め具／リボン／ヘアピン） ---------------- */
const ornGroup=new THREE.Group();ornGroup.name='hair_ornaments';
function oMesh(g,color){const m=new THREE.Mesh(g,new THREE.MeshToonMaterial({color:new THREE.Color(color),gradientMap:GM}));const ol=new THREE.Mesh(g,olMat);ol.userData.ol=true;m.add(ol);return m}
function framed(X,Y,Z,pos){const G=new THREE.Group();G.matrixAutoUpdate=false;G.matrix.makeBasis(new THREE.Vector3(...X),new THREE.Vector3(...Y),new THREE.Vector3(...Z));G.matrix.setPosition(new THREE.Vector3(...pos));ornGroup.add(G);return G}
function ornAtTie(T,t,o){const S=P.ornS,R=P.tieR,col=COL.orn;let X=nrm(cross(t,o));if(len(X)<1e-3)X=[1,0,0];const G=framed(X,cross(t,X),t,T.p);
 if(OPT.orn==='band')G.add(oMesh(new THREE.TorusGeometry(R*1.02,R*.32*Math.min(1.4,S),14,40),col));
 if(OPT.orn==='clasp'){const c=new THREE.CylinderGeometry(R*1.18,R*1.08,.24*S,28);c.rotateX(Math.PI/2);c.translate(0,0,.09*S);G.add(oMesh(c,col));
  for(const z of[-.03,.21]){const g=new THREE.TorusGeometry(R*1.2,.02,8,32);g.translate(0,0,z*S);G.add(oMesh(g,col))}}}
function ribbonAt(pos,Z,S,col){const X=nrm(cross(UP,Z)),G=framed(X,cross(Z,X),Z,pos);
 for(const s of[-1,1]){const g=new THREE.SphereGeometry(1,20,14);g.scale(.27*S,.17*S,.06*S);g.rotateZ(s*.32);g.translate(s*.25*S,.04*S,0);G.add(oMesh(g,col));
  const b=new THREE.BoxGeometry(.1*S,.46*S,.025*S,1,4,1);b.translate(0,-.23*S,0);b.rotateZ(s*.28);b.translate(s*.04*S,-.02*S,-.015);G.add(oMesh(b,col))}
 const k=new THREE.SphereGeometry(.075*S,16,12);k.scale(1,1,.7);G.add(oMesh(k,col))}
function hairpins(){const s=-(Math.sign(P.bgpart)||1),d=dirA(.9,Math.PI/2+s*.78),Z=d,X0=nrm(cross(UP,Z)),Y0=cross(Z,X0),G=framed(X0,Y0,Z,madd(surf(d),d,.1));
 for(const a of[-.55,.55]){const b=new THREE.BoxGeometry(.03,.34,.022);b.rotateZ(a);G.add(oMesh(b,COL.orn))}}

/* 毛先の割れ：束の後半から細い枝を分けて、毛先を2つに割る */
function splitEnds(L,r){const add=[];for(const lk of L){if(lk.tip!=='point'||!['back','tail','bangs','side'].includes(lk.part)||lk.w<.06)continue;const r0=r();if(r()>P.split)continue;
 const pts=lk.pts,n=pts.length;if(n<6)continue;const i0=Math.floor(n*(lk.part==='bangs'?.55:.58+.12*r())),sgn=r()<.5?-1:1,main=[],child=[];
 for(let i=0;i<n;i++){const p=pts[i],T=nrm(sub(pts[Math.min(n-1,i+1)],pts[Math.max(0,i-1)])),O=sub(p,lk.ctr(i,p)),S=nrm(cross(T,O)),u=i<i0?0:(i-i0)/Math.max(1,n-1-i0),sp=lk.w*(1+.7*r0)*u*u;
  main.push(madd(p,S,-sgn*sp*.35));if(i>=i0-1)child.push(madd(p,S,sgn*sp))}
 const cut=Math.floor(child.length*.15*r());lk.pts=main;const off=i0-1,pc=lk.ctr;
 add.push(Object.assign({},lk,{pts:child.slice(0,child.length-cut),w:lk.w*.55,rnd:(lk.rnd*7.13)%1,ctr:(j,p)=>pc(j+off,p)}))}
 L.push(...add)}
/* 前髪の落ち影：前髪・触覚の形を少し下にずらして顔に写す（乗算で暗くする。表示用） */
function faceShadow(L){if(P.fsh<=0)return null;const pos=[],idx=[];
 for(const lk of L){if(lk.part!=='bangs'&&lk.part!=='side')continue;const pts=lk.pts,n=pts.length;let prev=-1;
  for(let i=0;i<n;i++){const u=i/(n-1),q=[pts[i][0],pts[i][1]-P.fsh,pts[i][2]];if(q[1]<-.8||q[2]<-.1){prev=-1;continue}
   const d=nrm(q),c=madd(surf(d),d,.006),sd=nrm(cross(UP,d)),w=lk.w*(lk.tip==='point'?1-.85*sm(.4,1,u):1)*.95,b=pos.length/3;
   pos.push(...madd(c,sd,-w),...madd(c,sd,w));if(prev>=0)idx.push(prev,b,prev+1,prev+1,b,b+1);prev=b}}
 if(!idx.length)return null;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);return g}
let K=8;
function resample(pts,step){const d=[0];for(let i=1;i<pts.length;i++)d.push(d[i-1]+len(sub(pts[i],pts[i-1])));
 const Lt=d[d.length-1],M=Math.max(10,Math.min(step<.08?90:44,Math.round(Lt/step))),out=[],src=[];let j=0;
 for(let i=0;i<=M;i++){const s=Lt*i/M;while(j<pts.length-2&&d[j+1]<s)j++;const k=(s-d[j])/((d[j+1]-d[j])||1);out.push(vmix(pts[j],pts[j+1],k));src.push(j+k)}return{out,src,Lt}}
function wprof(lk,u){const root=.72+.28*sm(0,.12,u),body=1+lk.bulge*Math.sin(Math.PI*Math.min(1,u/.85));
 if(lk.tip==='gather')return root*body*(1-.55*sm(.45,1,u));if(lk.tip==='cut')return root*body;const ts=lk.ts||.5;return root*body*(u<ts?1:Math.pow(Math.max(0,1-(u-ts)/(1-ts)),.9))}
/* 根元側を割合 a まで削る（長さの割合で切る） */
function cutRoot(pts,a){const d=[0];for(let i=1;i<pts.length;i++)d.push(d[i-1]+len(sub(pts[i],pts[i-1])));const L0=d[d.length-1]*a;let j=0;while(j<pts.length-2&&d[j+1]<L0)j++;
 const k=(L0-d[j])/((d[j+1]-d[j])||1);return[vmix(pts[j],pts[j+1],k)].concat(pts.slice(j+1))}
function buildLock(lk,B){const{out:P0,src}=resample(lk.pts,lk.ly?.06:.1),M=P0.length-1,base=B.pos.length/3,FR=[];
 let Nprev=null;
 for(let i=0;i<=M;i++){const u=(lk.u0||0)+i/M*(1-(lk.u0||0)),p=P0[i],T=nrm(sub(P0[Math.min(M,i+1)],P0[Math.max(0,i-1)]));
  const c=lk.ctr(Math.round(src[i]),p);let O=sub(p,c);O=sub(O,mul(T,dot(O,T)));if(len(O)<1e-5)O=Nprev||[0,0,1];O=nrm(O);
  if(Nprev&&dot(O,Nprev)<0)O=mul(O,-1);Nprev=O;
  const tw=(lk.rnd-.5)*P.twist*1.2*u,ct=Math.cos(tw),st=Math.sin(tw);let N=O,Bn=cross(T,O);
  N=nrm(add(mul(O,ct),mul(Bn,st)));Bn=cross(T,N);
  const w=lk.w*wprof(lk,u),t=w*lk.t;FR.push([p,N,Bn,w,t]);
  for(let k=0;k<K;k++){const a=k/K*TAU,x=Math.cos(a),y=Math.sin(a),ys=Math.sign(y)*Math.pow(Math.abs(y),.85);
   const q=madd(madd(madd(p,Bn,x*w),N,ys*t),N,-.35*w*x*x*(lk.cres===undefined?.5:lk.cres));
   B.pos.push(...q);const ln=nrm(add(mul(Bn,x/(w||1)),mul(N,y/(t||1))));B.nor.push(...ln);B.uv.push(u,x);B.aux.push(lk.rnd,1,lk.layer)}
  if(i<M)for(let k=0;k<K;k++){const a=base+i*K+k,b=base+i*K+(k+1)%K,c2=a+K,d=b+K;B.idx.push(a,c2,b,b,c2,d)}}
 {const T=nrm(sub(P0[0],P0[1])),c=B.pos.length/3;B.pos.push(...P0[0]);B.nor.push(...T);B.uv.push(0,0);B.aux.push(lk.rnd,1,lk.layer);
  const v=k=>B.pos.slice((base+k)*3,(base+k)*3+3),nn=cross(sub(v(1),v(0)),sub(P0[0],v(0))),fl=dot(nn,T)<0;
  for(let k=0;k<K;k++){const a=base+k,b=base+(k+1)%K;fl?B.idx.push(b,a,c):B.idx.push(a,b,c)}}
 if(P.strand>0&&G.strand&&['back','bangs','side','tail'].includes(lk.part))strandsOn(lk,FR,G.strand);
 if(lk.tip==='cut'){const T=nrm(sub(P0[M],P0[M-1])),c=B.pos.length/3,lr=base+M*K;B.pos.push(...P0[M]);B.nor.push(...T);B.uv.push(1,0);B.aux.push(lk.rnd,1,lk.layer);
  const v=k=>B.pos.slice((lr+k)*3,(lr+k)*3+3),nn=cross(sub(v(1),v(0)),sub(P0[M],v(0))),fl=dot(nn,T)<0;
  for(let k=0;k<K;k++){const a=lr+k,b=lr+(k+1)%K;fl?B.idx.push(b,a,c):B.idx.push(a,b,c)}}}
/* 毛筋：束の表面に細い線を何本か乗せる（イラストの髪の線。リアル系の毛の描写を取り入れたもの） */
function strandsOn(lk,FR,B){const M=FR.length-1,n=Math.max(1,Math.round(P.strand*5*Math.min(1.6,lk.w/.17))),cr=lk.cres===undefined?.5:lk.cres;let sd=(lk.rnd*9301+49297)%233280;
 const rr=()=>(sd=(sd*9301+49297)%233280)/233280;
 for(let k=0;k<n;k++){const f=(rr()*2-1)*.75,s0=rr()*.35,e0=.55+.45*rr(),h=.004+.005*rr(),lv=.86+.1*rr(),base=B.pos.length/3;let cnt=0;
  for(let i=0;i<=M;i++){const u=i/M;if(u<s0||u>e0)continue;const[p,N,Bn,w,t]=FR[i],ys=Math.pow(Math.max(0,1-f*f),.425),o=ys*t-.35*w*f*f*cr+.003,hh=h*Math.min(1,w/.05);
   const c=madd(madd(p,Bn,f*w),N,o);B.pos.push(...madd(c,Bn,hh),...madd(c,Bn,-hh));B.nor.push(...N,...N);const uu=(u-s0)/Math.max(.01,e0-s0);B.uv.push(.4*uu,lv,.4*uu,-lv);B.aux.push(lk.rnd,1,lk.layer,lk.rnd,1,lk.layer);
   if(cnt>0){const a=base+(cnt-1)*2,b=a+1,c2=a+2,d=a+3;B.idx.push(a,c2,b,b,c2,d)}cnt++}}}
/* 頭皮を覆う下地（すき間から地肌が見えないように） */
/* 頭頂のふた：束の根元が集まる頭頂をなめらかに覆い、へこみと根元の飛び出しを隠す（下ろす髪型のみ） */
function buildCrown(B){const NT=10,NP=64,base=B.pos.length/3,oc=.012+(.025+.2*P.vol)*.85*.55;
 for(let j=0;j<=NP;j++){const ph=j/NP*TAU;for(let i=0;i<=NT;i++){const th=.55*i/NT,d=dirA(Math.max(th,1e-3),ph),o=.012+(oc-.012)*(1-sm(.28,.55,th));B.pos.push(...madd(surf(d),d,o));B.nor.push(...d);B.uv.push(0,0);B.aux.push(.5,1,.15)}}
 for(let j=0;j<NP;j++)for(let i=0;i<NT;i++){const a=base+j*(NT+1)+i,b=a+NT+1;B.idx.push(a,a+1,b,a+1,b+1,b)}}
function buildShell(B){const NT=18,NP=72,base=B.pos.length/3;
 for(let j=0;j<=NP;j++){const ph=j/NP*TAU,hl=hairline(ph)-.02;for(let i=0;i<=NT;i++){const th=hl*i/NT,d=dirA(Math.max(th,1e-3),ph),p=madd(surf(d),d,.012);B.pos.push(...p);B.nor.push(...d);B.uv.push(0,0);B.aux.push(.5,1,.25)}}
 for(let j=0;j<NP;j++)for(let i=0;i<NT;i++){const a=base+j*(NT+1)+i,b=a+NT+1;B.idx.push(a,a+1,b,a+1,b+1,b)}}

/* ---------------- 体積場：髪全体の塊からなめらかな法線と奥の暗さを作る ---------------- */
function volumeField(groups,grp){const h=.07;let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
 for(const B of groups){const p=B.pos;for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],p[i+k]);mx[k]=Math.max(mx[k],p[i+k])}}
 mn=mn.map(v=>v-.6);mx=mx.map(v=>v+.6);const nx=Math.ceil((mx[0]-mn[0])/h)+1,ny=Math.ceil((mx[1]-mn[1])/h)+1,nz=Math.ceil((mx[2]-mn[2])/h)+1,N=nx*ny*nz;
 let D=new Float32Array(N);const id=(x,y,z)=>(z*ny+y)*nx+x;
 for(const B of groups){const p=B.pos;for(let i=0;i<p.length;i+=3){const fx=(p[i]-mn[0])/h,fy=(p[i+1]-mn[1])/h,fz=(p[i+2]-mn[2])/h,x=fx|0,y=fy|0,z=fz|0,ax=fx-x,ay=fy-y,az=fz-z;
  for(let c=0;c<8;c++){const dx=c&1,dy=c>>1&1,dz=c>>2&1;D[id(x+dx,y+dy,z+dz)]+=(dx?ax:1-ax)*(dy?ay:1-ay)*(dz?az:1-az)}}}
 let s=0,n=0;for(let i=0;i<N;i++)if(D[i]>0){s+=D[i];n++}const avg=n?s/n:1;
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const q=[mn[0]+x*h,mn[1]+y*h,mn[2]+z*h];if(q[1]<-.9)continue;const l=len(q);if(l<1e-4){D[id(x,y,z)]+=avg*1.6;continue}
  const R=len(surf(mul(q,1/l)));if(l<R*.97)D[id(x,y,z)]+=avg*1.6}
 const sg=grp,rad=Math.ceil(sg*2),W=[];let ws=0;for(let i=-rad;i<=rad;i++){const w=Math.exp(-i*i/(2*sg*sg));W.push(w);ws+=w}for(let i=0;i<W.length;i++)W[i]/=ws;
 const T=new Float32Array(N),st=[1,nx,nx*ny],dims=[nx,ny,nz];
 for(let ax=0;ax<3;ax++){const S=st[ax],nd=dims[ax];T.fill(0);
  for(let i=0;i<N;i++){const v=D[i];if(!v)continue;const c=ax===0?i%nx:ax===1?((i/nx)|0)%ny:(i/(nx*ny))|0;
   for(let k=-rad;k<=rad;k++){const cc=c+k;if(cc<0||cc>=nd)continue;T[i+k*S]+=v*W[k+rad]}}D.set(T)}
 const smp=(x,y,z)=>{const fx=(x-mn[0])/h,fy=(y-mn[1])/h,fz=(z-mn[2])/h;if(fx<0||fy<0||fz<0||fx>=nx-1||fy>=ny-1||fz>=nz-1)return 0;const X=fx|0,Y=fy|0,Z=fz|0,ax=fx-X,ay=fy-Y,az=fz-Z;let v=0;
  for(let c=0;c<8;c++){const dx=c&1,dy=c>>1&1,dz=c>>2&1;v+=D[id(X+dx,Y+dy,Z+dz)]*(dx?ax:1-ax)*(dy?ay:1-ay)*(dz?az:1-az)}return v};
 for(const B of groups){const p=B.pos,sn=new Float32Array(p.length),A=B.aux;
  for(let i=0,v=0;i<p.length;i+=3,v++){const x=p[i],y=p[i+1],z=p[i+2],e=h*.8;
   let g=[smp(x+e,y,z)-smp(x-e,y,z),smp(x,y+e,z)-smp(x,y-e,z),smp(x,y,z+e)-smp(x,y,z-e)];
   let n0=[-g[0],-g[1],-g[2]];if(len(n0)<1e-9)n0=[B.nor[i],B.nor[i+1],B.nor[i+2]];n0=nrm(n0);sn[i]=n0[0];sn[i+1]=n0[1];sn[i+2]=n0[2];
   const here=smp(x,y,z)||1e-6,outv=smp(x+n0[0]*.3,y+n0[1]*.3,z+n0[2]*.3);A[v*3+1]=1-sm(.4,1.05,outv/here)}
  B.sn=sn}}


/* ---------------- グループ方式の生成 ---------------- */
function withP(o,fn){const sv={};for(const k in o){sv[k]=P[k];P[k]=o[k]}try{return fn()}finally{Object.assign(P,sv)}}
const toTP=d=>[Math.acos(Math.max(-1,Math.min(1,d[1]))),Math.atan2(d[2],-d[0])];
const tang=(v,d)=>sub(v,mul(d,dot(v,d)));
const LSET={1:[['mid',1,0]],2:[['in',.5,1.3],['mid',.85,0]],3:[['in',.45,1.3],['mid',.75,0],['out',.3,2.1]]},LV={in:.82,mid:.93,out:1.05},LWm={in:1.25,mid:1,out:1.1};
/* 頭皮の上の流れ：下へ・つむじから放射・横流れ・分け目 */
function flowAt(d,g,s,prev,F){let v=[0,0,0];const dn=tang([0,-1,0],d),dl=len(dn),dnn=dl>.04?mul(dn,1/dl):(prev||F.hp);
 v=madd(v,dnn,g.fDown);
 const wv=tang(sub(d,F.W),d),wl=len(wv),wd=Math.acos(Math.max(-1,Math.min(1,dot(d,F.W))));if(wl>1e-4)v=madd(v,wv,g.fWhorl*1.6*(1-sm(.25,1.3,wd))/wl);
 if(g._pc){const pv=tang(sub(d,g._pc),d),pl=len(pv),pd=Math.acos(Math.max(-1,Math.min(1,dot(d,g._pc))));if(pl>1e-5)v=madd(v,pv,2.5*(1-sm(.5,1.4,pd))/pl)}
 const lat=nrm(cross(d,dnn));v=madd(v,lat,s*g.fSweep*1.2);
 if(g.fPart>0&&F.ps>0){const dp=dot(d,F.n),dh=nrm([d[0],0,d[2]]),fr=sm(-.2,.3,dot(dh,F.hp))*(1-sm(F.pe-.15,F.pe+.15,toTP(d)[0]));
  v=madd(v,F.n,(dp>=0?1:-1)*g.fPart*F.ps*2.2*(g.bangW>0?g.bangPart:1)*Math.exp(-(dp/.16)*(dp/.16))*fr)}
 const vl=len(tang(v,d));return vl>1e-5?mul(tang(v,d),1/vl):dnn}
/* 根元の配置 */
function gRoots(g,n,salt,r){const out=[],c=phOf(g.rPh),W=g.rW*D2R,t0=Math.min(g.rT0,g.rT1),t1=Math.max(g.rT0+.005,g.rT1),c0=Math.cos(t0),c1=Math.cos(t1);
 if(g.rMode==='point'){const p0=dirA(Math.max(.002,t0),c);let e1=tang([0,-1,0],p0);if(len(e1)<.05)e1=[-Math.cos(c),0,Math.sin(c)];e1=nrm(e1);const e2=cross(p0,e1),rho=Math.max(.02,(t1-t0)*.25);
  for(let i=0;i<n;i++){const a=(W>=359?(i+.5)/n*TAU:((i+.5)/n-.5)*W)+(r()-.5)*W/n*.6,rr=rho*(.4+.6*r()),d=nrm(madd(p0,add(mul(e1,Math.cos(a)),mul(e2,Math.sin(a))),rr));const[th,ph]=toTP(d);if(th<hairline(ph)-.02)out.push([th,ph])}return out}
 if(g.rMode==='edge'){for(let i=0;i<n;i++){const ph=c+(n>1?((i+.5)/n-.5)*W:0)+(r()-.5)*.04,th=Math.min(t1+(r()-.5)*.03,hairline(ph)-.03);out.push([th,ph])}return out}
 for(let i=0;i<n;i++){const u=(i+.5+(r()-.5)*.7)/n,v=((i*.6180339+salt*.37)%1)+(r()-.5)*.5/Math.sqrt(n),th=Math.acos(lerp(c0,c1,Math.min(1,Math.max(0,u)))),ph=c+(v-.5)*W;
  if(th<hairline(ph)-.02)out.push([th,ph])}return out}
/* 1本の束：頭皮の上を流れに沿って進み、離れる高さから外形に沿って下りる */
function bangWt(g,th0,ph0,s,F){if(!(g.bangW>0))return 0;let q=dirA(th0,ph0),pv=null;for(let i=0;i<60&&toTP(q)[0]<.9;i++){const v=flowAt(q,g,s,pv,F);pv=v;q=nrm(madd(q,v,.035))}
 return 1-sm(g.bangW/2,g.bangW/2+g.bangSoft,dFront(toTP(q)[1])/D2R)}
function bangInfo(g,th0,ph0,s,F){if(!(g.bangW>0))return[0,2,0,0];const az=headAz(g,th0,ph0,s,F),dF=dFront(az)/D2R,rel=((az-Math.PI/2+3*Math.PI)%TAU)-Math.PI;
 return[1-sm(g.bangW/2,g.bangW/2+g.bangSoft,dF),dF/Math.max(1,g.bangW/2),rel,sm(-5,10,dF-g.bangW/2)*(1-sm(g.bangSoft+10,g.bangSoft+45,dF-g.bangW/2))]}
const bangLen=(g,bw,bc)=>lerp(g.len,g.lenF+g.bangSideL*sm(.45,1,bc),sm(.4,.85,bw))+g.tAdd*sm(.03,.25,bw)*(1-sm(.4,.75,bw));
/* 触角の束の調整：肌に沿わせる（頭・顔の表面へ寄せる）／前へずらす */
function tbAdj(pts,g,tb,pf){if(!tb||!(g.tHug>0&&!pf||g.tFwd>0))return;const n=pts.length;for(let i=1;i<n;i++){const u=i/(n-1);let p=pts[i];
  if(g.tFwd>0){const k=g.tFwd*tb*sm(.1,1,u);p=[p[0]*(1-.18*k),p[1],p[2]+.32*k]}
  if(g.tHug>0&&!pf){const k=g.tHug*tb*sm(0,.3,u)*.55;p=[p[0]*(1-k),p[1],-.05+(p[2]+.05)*(1-k)]}
  pts[i]=pushOut(p,.018)}}
function headAz(g,th0,ph0,s,F){let q=dirA(th0,ph0),pv=null;for(let i=0;i<60&&toTP(q)[0]<.9;i++){const v=flowAt(q,g,s,pv,F);pv=v;q=nrm(madd(q,v,.035))}return toTP(q)[1]}
/* 外形の曲線から作る束：向きごとに「頭頂→いちばん広い高さ→裾」の輪郭を1本の曲線で決め、束をそれに沿わせる。頭は当たり判定だけ */
function profLock(L,g,th0,ph0,s,ly,r,F,part,sb,bw){const Y=LY[ly],lv=LV[ly],rnd=r(),az=headAz(g,th0,ph0,s,F),AZ=-.05;
 const gl=bangLen(g,bw,sb&&sb.bc!==undefined?sb.bc:2),dF=dFront(az)/D2R,wF=1-dF/180,sk=sm(35,70,dF)*(1-sm(115,160,dF))*(1-bw);
 const hem=-gl-g.front*(wF-.5)*1.2*(1-bw)-g.tipVar*(bw?lerp(.3,.12,bw):.3)*r()-(sb?sb.dl:0)+(ly==='in'?.03:0);
 const top=surf([0,1,0])[1]+.02+.12*g.vol*lv,eq=surf(dirA(Math.PI/2,az)),hr=Math.hypot(eq[0],eq[2]-AZ);
 const ext=(.04+.2*g.vol+g.bulge*.3+g.sideW*.35*sk)*lv*(1-.75*bw),tb=sb&&sb.tb||0,hk=g.tBoth&&!(sb&&sb.hug)?0:g.tHug*tb,Rm=hr+ext*(1-.85*hk)-.06*sm(0,.3,bw)*lv+g.tVol*.22*tb*lv*(1-hk),yM=lerp(top,hem,Math.min(.95,g.bulgeAt)),Rh=Rm-g.tuck*.3*Math.min(1,top-hem)*(1-.5*bw),p=lerp(1,2.6,g.crownR);
 const r0=dirA(th0,ph0),y0=Math.min(top-.02,surf(r0)[1]),mo=(r()-.5)*g.messy,md=(r()-.5)*g.messy,wo=r()*6,off=g.tipOff.slice();off[0]*=s;const Q=[];
 /* 上の部分：超楕円の4分の1（頭頂→いちばん広い所） */
 const tS=Math.asin(Math.pow(Math.max(0,Math.min(1,(y0-yM)/Math.max(.05,top-yM))),p/2));
 for(let i=0;i<=22;i++){const t=lerp(tS,0,i/22),y=yM+(top-yM)*Math.pow(Math.sin(t),2/p),rr=Rm*Math.pow(Math.cos(t),2/p);Q.push([rr,y])}
 /* 下の部分：いちばん広い所→裾（内入れ） */
 const nl=Math.max(4,Math.round((yM-hem)/.07));for(let j=1;j<=nl;j++){const k=j/nl,y=yM-(yM-hem)*k,rr=lerp(Rm-(Rm-Rh)*k*k,hr*.7,hk*sm(0,.6,k));Q.push([rr,y+Math.abs(g.tuck)*.06*sm(.8,1,k)])}
 if(Q.length<3||yM<=hem+.02&&Q.length<6){}
 const n=Q.length,iM=23,A=Q[iM]||Q[n-1],B=Q[n-1],pts=[];
 for(let i=0;i<n;i++){const u=i/(n-1),[rr0,y]=Q[i],ph=az+s*g.fSweep*.35*u+g.wave*.05*Math.sin(u*9+wo)*sm(0,.3,u);let rr=rr0;
  if(i>iM){const k=(i-iM)/Math.max(1,n-1-iM),sr=lerp(A[0],B[0],k);rr=lerp(sr,rr0,g.curve)}
  const hd=[-Math.cos(ph),0,Math.sin(ph)],sdv=nrm(cross(UP,hd)),tk=sm(.75,1,u),kk=Math.pow(u,1.5);
  pts.push(pushOut([hd[0]*(rr+mo*.08*tk)+sdv[0]*md*.08*tk+off[0]*kk,y+off[1]*kk,AZ+hd[2]*(rr+mo*.08*tk)+sdv[2]*md*.08*tk+off[2]*kk],.02+.02*lv))}
 pts.unshift(madd(surf(r0),r0,.01));
 if(sb&&sb.so){const m=pts.length,q=pts.map(p=>p.slice());for(let i=0;i<m;i++){const T=nrm(sub(q[Math.min(m-1,i+1)],q[Math.max(0,i-1)])),O=nrm(q[i]),Sd=nrm(cross(T,O));pts[i]=pushOut(madd(q[i],Sd,sb.so*sm(.25,1,i/(m-1))),.02)}}
 tbAdj(pts,g,tb,1);
 L.push({ly,part,pts,w:F.hs*(1+.7*g.tVol*tb)*g.w*LWm[ly]*P.lw*(sb?sb.wm:1)*lerp(1,g.bangWm,sm(0,.45,bw))*(1+.25*sm(.05,.3,bw)*(1-sm(.5,.9,bw))),t:g.t,tip:g.cut?'cut':'point',ts:g.cut?1:.95-.6*g.tipSharp,ctr:headCtr,layer:Y.dark,rnd,bulge:.05+.25*g.tVol*tb,cres:.9})}
function gLock(L,g,th0,ph0,s,ly,r,F,part,sb){if(g.prof){const bw=sb&&sb.bw!==undefined?sb.bw:bangWt(g,th0,ph0,s,F);if(bw<.45){if(g.layBang&&ly!=='mid'&&r()>bw*2.2)return;profLock(L,g,th0,ph0,s,ly,r,F,part,sb,bw);if(bw<.12)return}}const Y=LY[ly],lv=LV[ly],rnd=r(),pts=[];
 const bw=sb&&sb.bw!==undefined?sb.bw:bangWt(g,th0,ph0,s,F);if(g.layBang&&ly!=='mid'&&r()>bw*2.2)return;const ex=lerp(g.exit,.95,bw)+(rnd-.5)*.08,bc=sb&&sb.bc!==undefined?sb.bc:2,gl=bangLen(g,bw,bc);let d=dirA(th0,ph0),lam=0,prev=null;
 for(let i=0;i<140;i++){const th=toTP(d)[0];
  const o=.012+(.02+.17*g.vol)*lv*(.35+.65*sm(0,1.2,th))*(.25+.75*sm(0,.18,lam))+g.lift*.07*lv*Math.sin(Math.PI*Math.min(1,lam/.6));
  if(i%2===0||th>=ex||lam>ex*1.8+.6)pts.push(madd(surf(d),d,o));if(th>=ex||lam>ex*1.8+.6)break;
  const v=flowAt(d,g,s,prev,F);prev=v;d=nrm(madd(d,v,.035));lam+=.035}
 const E=pts[pts.length-1],hd=nrm([E[0],0,E[2]]),sd=nrm(cross(UP,hd)),rE=Math.hypot(E[0],E[2]),wF=1-dFront(Math.atan2(E[2],-E[0]))/Math.PI;
 const hem=-gl-g.front*(wF-.5)*1.2*(1-bw)-g.tipVar*(bw?lerp(.3,.12,bw):.3)*r()-(sb?sb.dl:0)+(ly==='in'?.03:0),Ls=E[1]-hem;
 const lt=pts.length>1?nrm(sub(E,pts[pts.length-2])):hd,latK=dot(lt,sd),mo=(r()-.5)*g.messy,md=(r()-.5)*g.messy,wo=r()*6;
 if(Ls>.05){const PT=Math.max(8,Math.round(Ls/.08)),bA=g.bulgeAt,fr=(part==='back'?1-.5*sm(.5,.75,wF):1)*(1-.85*bw),Lc=Math.min(1.2,Ls),off=mul(g.tipOff,1);off[0]*=s;
  const HH=[];for(let j=1;j<=PT;j++){const t=j/PT,y0=E[1]-Ls*t,b=(1-Math.pow(1-Math.min(1,t/bA),2))*(1-.5*sm(bA,1,t)),tk=sm(.55,1,t);
   const dF=dFront(Math.atan2(E[2],-E[0]))/D2R,sk=sm(35,70,dF)*(1-sm(115,160,dF))*(1-bw),R=rE+g.bulge*.4*lv*b*fr+g.sideW*.35*lv*sk*Math.sin(Math.PI*Math.min(1,t*1.1))-lerp(g.tuck,.3,bw)*.25*tk*tk*Lc+mo*.08*sm(.7,1,t),y=y0+Math.abs(g.tuck)*.08*sm(.8,1,t)*Lc;
   const lat=(Math.sign(E[0])||1)*g.bangSideFlow*.22*sm(.45,1,bc)*bw*Ls*t+latK*.3*Ls*t*(1-.5*t)+s*g.fSweep*.25*Ls*t+g.wave*.07*Math.sin(t*Ls*5+wo)*sm(0,.2,t)+md*.08*sm(.7,1,t),k=Math.pow(t,1.5);
   const fw=g.sideFwd*sk*(.25+.35*sm(0,.6,t))*Lc,fz=[0,0,1];HH.push([hd[0]*R+sd[0]*lat+off[0]*k-hd[0]*fw*.35,y+off[1]*k,hd[2]*R+sd[2]*lat+off[2]*k+fw]);if(0)HH.push([hd[0]*R+sd[0]*lat+off[0]*k,y+off[1]*k,hd[2]*R+sd[2]*lat+off[2]*k])}
  const T1=HH[HH.length-1];HH.forEach((q,j)=>{const t=(j+1)/PT;pts.push(pushOut(vmix(vmix(E,T1,t),q,g.curve),.03))})}
 if(pts.length<3)return;
 if(sb&&sb.so){const n=pts.length,q=pts.map(p=>p.slice());for(let i=0;i<n;i++){const T=nrm(sub(q[Math.min(n-1,i+1)],q[Math.max(0,i-1)])),O=nrm(q[i]),Sd=nrm(cross(T,O)),u=i/(n-1);pts[i]=pushOut(madd(q[i],Sd,sb.so*sm(.25,1,u)),.02)}}
 tbAdj(pts,g,g.tBoth&&!(sb&&sb.hug)?0:sb&&sb.tb||0);
 L.push({ly,part,pts,w:F.hs*g.w*LWm[ly]*P.lw*(sb?sb.wm:1)*lerp(1,g.bangWm,sm(0,.45,bw))*(1+.25*sm(.05,.3,bw)*(1-sm(.5,.9,bw))),t:g.t,tip:g.cut?'cut':'point',ts:g.cut?1:.95-.6*g.tipSharp,ctr:headCtr,layer:Y.dark,rnd,bulge:.05,cres:.9})}
function gHang(L,g,r,F,info){const part=g.type==='bangs'?'bangs':g.type==='side'?'side':'back',S=Math.max(1,Math.round(g.sub)),sides=g.mirror?[1,-1]:[1];
 for(const[ly,k,salt]of LSET[Math.max(1,Math.min(3,Math.round(g.layers)))])for(const s of sides){const gg=Object.assign({},g,s<0?{rPh:-g.rPh}:{});if(g.rMode==='point')gg._pc=dirA(Math.max(.002,gg.rT0),phOf(gg.rPh));
  for(const[th0,ph0]of gRoots(gg,Math.max(1,Math.round(g.n*k*F.amt)),salt,r)){const n0=L.length;
   const[bw,bc,rel,tb]=bangInfo(gg,th0,ph0,s,F),cw=g.bangW*D2R/Math.max(1,g.bangCN),cl=bw>.5?-(Math.round(rel/cw)*cw-rel)*.95*g.bangClump+(r()-.5)*g.bangDisp*.16:0,dd=g.bangDisp*.14*(r()-.5)*sm(.5,1,bw),S2=bw>.12?Math.max(1,Math.round(g.bangSub)):S;
   if(g.tBoth&&g.tHug>0&&tb>.05&&ly==='mid')gLock(L,gg,th0,ph0,s,ly,rng(r()*1e9|0),F,'side',{wm:.85,dl:dd,bw,bc,tb,so:cl,hug:1});
   if(S2===1)gLock(L,gg,th0,ph0,s,ly,r,F,part,{wm:1,dl:dd,bw,bc,tb,so:cl});
   else{const lead=Math.floor(r()*S2),sd=r()*1e9|0;const ek=sm(.35,.75,bw);for(let q=0;q<S2;q++)gLock(L,gg,th0,ph0,s,ly,rng(sd),F,part,{wm:lerp(1,1.35/S2,ek),dl:dd+(q===lead?-.03:(bw>.5?.02+.06*r():.05+.1*r())),bw,bc,tb,so:cl+(ly==='in'?0:(q-(S2-1)/2)*g.w*lerp(1,g.bangWm,bw)*.5*ek)})}
   if(s>0)for(let i=n0;i<L.length;i++){const p=L[i].pts;info.tip=add(info.tip,p[p.length-1]);info.root=add(info.root,p[0]);info.c++}}}}
function gTie(L,g,r,F,info){const mk=deg=>{const d=dirA(g.tieTh,phOf(deg));return{p:madd(surf(d),d,.05+g.tieR*.4),ph:phOf(deg)}},ties=[mk(g.tiePh)];if(g.mirror)ties.push(mk(-g.tiePh));
 const ov={tieR:g.tieR*F.hs,tlen:g.tlen,tamt:g.tamt,tflare:g.tflare,tcurl:g.tcurl,tlift:g.tlift,vol:g.vol,lw:P.lw*g.w/.15*F.hs};
 withP(ov,()=>{for(const[ly,k,salt]of LSET[Math.max(1,Math.min(3,Math.round(g.layers)))])for(const[th0,ph0]of gRoots(g,Math.max(1,Math.round(g.n*k*F.amt)),salt,r)){let T=ties[0];
   if(ties.length>1)T=ties[(dirA(th0,ph0)[0]>0)===(ties[1].p[0]>0)?1:0];tieLock(L,th0,ph0,0,T,r,0,ly)}
  const o0=OPT.orn;OPT.orn=g.orn;ties.forEach((T,i)=>{const ax=genTail(L,T,r,i),t=nrm(sub(ax.AX[2],ax.AX[0]));
   if(OPT.orn==='ribbon')ribbonAt(madd(T.p,ax.o,P.tieR+.04),ax.o,P.ornS,COL.orn);else if(OPT.orn!=='none')ornAtTie(T,t,ax.o);if(!i)info.tip=ax.AX[ax.AX.length-1]});OPT.orn=o0});
 info.tie=ties[0].p;info.c=1}
/* 段差の補正：全束を包むなめらかな外形（頭からの高さの場）を作り、束をそこへ寄せる。奥の層は少し内側へ */
function envelope(L,k){if(k<=0)return;const NT=36,NP=72,N=NT*NP,mx=new Float32Array(N).fill(-9);
 const cell=d=>{const th=Math.acos(Math.max(-1,Math.min(1,d[1]))),ph=(Math.atan2(d[2],-d[0])+TAU)%TAU;return Math.min(NT-1,th/Math.PI*NT|0)*NP+Math.min(NP-1,ph/TAU*NP|0)};
 const hOf=p=>{const l=len(p)||1,d=mul(p,1/l);return[l-len(surf(d)),d,l]},act=lk=>lk.ly&&lk.part!=='tail';
 for(const lk of L)if(act(lk))for(const p of lk.pts){if(p[1]<-1.3)continue;const[h,d]=hOf(p),c=cell(d);if(h>mx[c])mx[c]=h}
 let v=Float32Array.from(mx,x=>x>-9?x:0),w=Float32Array.from(mx,x=>x>-9?1:0);
 const pass=(rt,rp)=>{const nv=new Float32Array(N),nw=new Float32Array(N);for(let i=0;i<NT;i++)for(let j=0;j<NP;j++){let a=0,b=0;
   for(let di=-rt;di<=rt;di++){const ii=i+di;if(ii<0||ii>=NT)continue;for(let dj=-rp;dj<=rp;dj++){const c=ii*NP+(j+dj+NP)%NP;a+=v[c]*w[c];b+=w[c]}}nv[i*NP+j]=b?a/b:0;nw[i*NP+j]=b?1:0}v=nv;w=nw};
 pass(2,3);pass(2,3);
 const GAP={in:.035,mid:.014,out:0};
 for(const lk of L){if(!act(lk))continue;const n=lk.pts.length;lk.pts=lk.pts.map((p,i)=>{if(!i)return p;const[h,d,l]=hOf(p),c=cell(d);if(!w[c])return p;
   const wt=k*sm(0,.2,i/n)*(1-sm(-1.1,-1.3,p[1])),t=v[c]-GAP[lk.ly];return mul(d,l+(lerp(h,t,wt)-h))})}}
/* 線のなめらかさ：等間隔に取り直して、根元と毛先を固定したままならす */
function smoothLocks(L,k){if(k<=0)return;const it=Math.round(2+k*10);for(const lk of L){if(!lk.ly)continue;let p=resample(lk.pts,.05).out;
  for(let s=0;s<it;s++){const q=p.map(x=>x.slice());for(let i=1;i<p.length-1;i++)q[i]=vmix(p[i],vmix(p[i-1],p[i+1],.5),.5);p=q}
  lk.pts=p.map((x,i)=>i?pushOut(x,.025):x)}}
function genGroups(L,r){let hsz=0;for(let k=0;k<24;k++){const e=surf(dirA(Math.PI/2,k/24*TAU));hsz+=Math.hypot(e[0],e[2]+.05)/24}hsz=Math.max(.8,hsz/.95);
 const pp=phOf(glob.partPh),hp=[-Math.cos(pp),0,Math.sin(pp)],F={W:dirA(Math.max(.001,glob.wTh),phOf(glob.wPh)),hp,n:nrm(cross(UP,hp)),ps:glob.partStr,pe:glob.partEnd,amt:glob.amt,hs:hsz},infos=[];
 groups.forEach((g,gi)=>{const info={tip:[0,0,0],root:[0,0,0],c:0,tie:null};infos.push(info);if(!g.on)return;const i0=L.length;
  if(g.type==='tie')gTie(L,g,r,F,info);else if(g.type==='ahoge')withP({aho:g.aho,lw:P.lw*g.w/.07},()=>genAhoge(L,r));else gHang(L,g,r,F,info);
  if(info.c&&g.type!=='tie'){info.tip=mul(info.tip,1/info.c);info.root=mul(info.root,1/info.c)}
  for(let i=i0;i<L.length;i++)L[i].gi=gi;
  if(g.split>0&&g.type!=='ahoge'){const sub_=L.splice(i0);withP({split:g.split},()=>splitEnds(sub_,r));L.push(...sub_)}});
 return infos}
 const r=rng(seed),L=[],TP=st.tails?tiePoints(st):[];let ginfo=null;
 if(groups){ginfo=genGroups(L,r);envelope(L,glob.blend);smoothLocks(L,glob.smooth)}else{
 if(st.mode==='tie')genScalpTie(L,st,TP,r);else if(st.mode==='half')genScalpHalf(L,st,TP,r);else genScalpHang(L,st,r);
 TP.forEach((T,i)=>{const ax=genTail(L,T,r,i),t=nrm(sub(ax.AX[2],ax.AX[0]));
  if(OPT.orn==='ribbon')ribbonAt(madd(T.p,ax.o,P.tieR+.04),ax.o,P.ornS,COL.orn);else if(OPT.orn!=='none')ornAtTie(T,t,ax.o)});
 if(OPT.pin)hairpins();
 genBangs(L,r);genSide(L,r);genAhoge(L,r);genLoose(L,r);splitEnds(L,r);}
 K=groups?Math.round(glob.seg/2)*2:8;
 const G={};PARTS.forEach(p=>G[p]={pos:[],nor:[],uv:[],aux:[],idx:[],lid:[]});const TRIM=cfg&&cfg.trim;
 buildShell(G.shell);if(groups?glob.crown:st.mode!=='tie')withP({vol:groups?glob.capVol:P.vol},()=>buildCrown(G.shell));L.forEach((lk,i)=>{const tr=TRIM&&TRIM[i];if(tr===0)return;if(tr&&tr>0&&lk.ctr===headCtr){const c=cutRoot(lk.pts,tr);lk.pts=c;lk.u0=tr}
  const B=G[lk.part];while(B.lid.length<B.pos.length/3)B.lid.push(-1);buildLock(lk,B);while(B.lid.length<B.pos.length/3)B.lid.push(i)});
 volumeField(PARTS.map(p=>G[p]).filter(B=>B.pos.length),P.grp);
 const geos=[];let tris=0;
 for(const p of PARTS){const B=G[p];if(!B.pos.length)continue;const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(B.pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(B.nor,3));g.setAttribute('sn',new THREE.BufferAttribute(B.sn,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(B.uv,2));g.setAttribute('aux',new THREE.Float32BufferAttribute(B.aux,3));while(B.lid.length<B.pos.length/3)B.lid.push(-1);g.setAttribute('lid',new THREE.Float32BufferAttribute(B.lid,1));g.setIndex(B.idx);g.computeBoundingSphere();
  geos.push({name:'hair_'+p,part:p,geo:g});tris+=B.idx.length/3}
 return{geos,orn:ornGroup,fshadow:faceShadow(L),locks:L.length,tris,style,P,OPT,COL,ginfo,groups,glob,L}}
const PARTS=['shell','bangs','side','back','tail','ahoge','strand'];

/* 表示用メッシュ（髪＋輪郭線）を作る */
function meshes(res,M){const hair=new THREE.Group(),ol=new THREE.Group();
 res.geos.forEach(({name,part,geo})=>{const m=new THREE.Mesh(geo,M.hairMat);m.name=name;m.frustumCulled=false;hair.add(m);if(part!=='shell'&&part!=='strand'){const o=new THREE.Mesh(geo,M.olMat);o.frustumCulled=false;ol.add(o)}});
 if(res.fshadow){const f=new THREE.Mesh(res.fshadow,M.fsMat);f.name='hair_face_shadow';f.frustumCulled=false;f.renderOrder=2;hair.add(f)}
 return{hair,ol}}

/* ---------------- GLB用に焼き込む（色は頂点カラー、法線はセル塗り用のなめらかな法線） ---------------- */
const lin=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
function bake(res,M,xf,withOutline){const{C,s}=xf,P=res.P,b=M.U.uBase.value,tp=M.U.uTip.value,out=[];
 res.geos.forEach(({name,part,geo})=>{const P0=geo.attributes.position.array,N0=geo.attributes.normal.array,S0=geo.attributes.sn.array,UV=geo.attributes.uv.array,A=geo.attributes.aux.array,n=P0.length/3;
  const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Uint8Array(n*3),uv=new Float32Array(UV),c=new THREE.Color();
  for(let i=0;i<n;i++){const k=i*3,nn=nrm(vmix([S0[k],S0[k+1],S0[k+2]],[N0[k],N0[k+1],N0[k+2]],P.det));
   pos[k]=P0[k]/s+C[0];pos[k+1]=P0[k+1]/s+C[1];pos[k+2]=P0[k+2]/s+C[2];nor[k]=nn[0];nor[k+1]=nn[1];nor[k+2]=nn[2];
   c.copy(b).lerp(tp,P.tipA*sm(.4,1,UV[i*2])).multiplyScalar((1-(1-A[k+1])*P.aok*.45)*(part==='strand'?1-.5*P.line:1));col[k]=Math.round(255*lin(Math.min(1,c.r)));col[k+1]=Math.round(255*lin(Math.min(1,c.g)));col[k+2]=Math.round(255*lin(Math.min(1,c.b)))}
  const I=new Uint32Array(geo.index.array);out.push({name,P:pos,N:nor,C:col,UV:uv,I,mat:'hair'});
  if(withOutline&&part!=='shell'&&part!=='strand'){const op=new Float32Array(n*3),w=.0025,fl=new Uint32Array(I.length);
   for(let i=0;i<n*3;i+=3){op[i]=pos[i]+N0[i]*w;op[i+1]=pos[i+1]+N0[i+1]*w;op[i+2]=pos[i+2]+N0[i+2]*w}
   for(let i=0;i<I.length;i+=3){fl[i]=I[i];fl[i+1]=I[i+2];fl[i+2]=I[i+1]}
   const on=new Float32Array(n*3);for(let i=0;i<n*3;i++)on[i]=-N0[i];
   out.push({name:name+'_outline',P:op,N:on,C:null,I:fl,mat:'outline',matDef:{name:'hair_outline',color:M.U.uOC.value.toArray(),unlit:true}})}});
 res.orn.updateMatrixWorld(true);let oi=0;res.orn.traverse(t=>{if(!t.isMesh||t.userData.ol)return;const g=t.geometry.clone();g.applyMatrix4(t.matrixWorld);
  const p=g.attributes.position,nv=g.attributes.normal,pos=new Float32Array(p.count*3),nor=new Float32Array(p.count*3);
  for(let k=0;k<p.count;k++){pos[k*3]=p.getX(k)/s+C[0];pos[k*3+1]=p.getY(k)/s+C[1];pos[k*3+2]=p.getZ(k)/s+C[2];nor[k*3]=nv.getX(k);nor[k*3+1]=nv.getY(k);nor[k*3+2]=nv.getZ(k)}
  const I=g.index?new Uint32Array(g.index.array):Uint32Array.from({length:p.count},(_,i)=>i);
  out.push({name:'hair_ornament_'+(oi++),P:pos,N:nor,C:null,I,mat:'orn',matDef:{name:'hair_ornament_'+t.material.color.getHexString(),color:t.userData.srgb||t.material.color.toArray()}});g.dispose()});
 return out}
function meta(res,xf,headName){return{schemaVersion:1,partType:'hair',hairMode:'anime',coordinateSystem:{up:'Y',forward:'Z',unit:'meter'},anchors:{headRoot:xf.C.slice()},source:{application:'Hair Studio',version:'3-anime',headModel:headName||''},hairstyle:res.style,groups:res.groups||undefined,global:res.glob||undefined,
 anime:{note:'法線は髪全体の塊から作ったなめらかな法線（セル塗り用）。uv.x=根元0→毛先1、uv.y=束の横位置-1〜1。*_outline は裏返しの輪郭線メッシュ',colors:res.COL,params:res.P,options:res.OPT}}}

root.AnimeHair={GDEF,GK,GTYPES,GOPT,GGDEF,TEMPLATES,gNew,gGlob,fromTemplate,PDEF,ODEF,COL0,STYLES,normCfg,isCfg,headTable,makeSurf,materials,applyUniforms,followLight,build,meshes,bake,meta,lin,H};
})(window);
