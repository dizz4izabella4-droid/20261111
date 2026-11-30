/* 制作: dizz（損益通算・繰越控除 事務所シミュレーター）動き。画面の流れ・演出・保存・キーボード・効果音はここ。
   計算と案件データは engine.js（index.html から自動生成）を使う。先に engine.js を読み込むこと。 */
/* ===== シミュレーター本体 ===== */
const $=id=>document.getElementById(id);
const SK="sonneki_office_v1";
let SAVE={done:{},fee:0};
try{Object.assign(SAVE,JSON.parse(localStorage.getItem(SK)||"{}"))}catch(e){}
const persist=()=>{try{localStorage.setItem(SK,JSON.stringify(SAVE))}catch(e){}};
const KEYS=Object.keys(CASES);
const MONTH={"基本":["1月　年明けの相談","まずは基本の案件から"],"応用":["2月　申告準備","判断の難しい案件が増える時期"],"追加論点":["3月　申告期限直前","複数の論点が重なる案件"]};
const GR=["","B","A","S"],FIND=[0,2,1,0],RATE={"基本":15000,"応用":25000,"追加論点":40000};
const yenF=n=>"¥"+n.toLocaleString();
const pid=nm=>"p_"+nm[0];
const shortName=k=>k.replace(/^\d+\s/,"");
let Q=null;
function av(id,ini){return `<span class="av">${ini}<img src="game/img/${id}.jpg" alt="" onerror="this.style.display='none'"></span>`}
function bub(w,t,id,ini,boss){return `<div class="bub ${boss?"boss":""}">${av(id,ini)}<div class="bt"><div class="bw">${w}</div><span class="tx">${t.replace(/\n/g,"<br>")}</span></div></div>`}
function hud(){const d=Object.keys(SAVE.done).length;$("hg").textContent=`${d}/${KEYS.length}件　${yenF(SAVE.fee)}`}
function stage(h,cls){const e=$("stage");e.innerHTML=h;e.classList.remove("sh");if(cls){void e.offsetWidth;e.classList.add(cls)}hud();window.scrollTo(0,0);playBubbles()}
function resetAll(){if(confirm("記録を消しますか？")){SAVE={done:{},fee:0};persist();showBoard()}}
const gauge=n=>`<span class="bar">所長の指摘 <b>${3-n}</b>／3件</span>`;

function showBoard(){
  Q=null;let n=0;const next=KEYS.find(k=>!SAVE.done[k]);
  let h=`<div class="win"><div class="wt"><span>受付</span><span>令和8年分 確定申告</span></div><img class="hero" src="game/img/bg_office.jpg" alt="" onload="this.style.display='block'"><div class="wb"><h2>案件ボード</h2>${status()}<div class="row2" style="margin-bottom:8px"><button onclick="journal()">業務日誌</button><button onclick="manual(1)">事務所の手引き</button></div><p class="sub">新人スタッフとして、来客の依頼を順に担当します。面談で状況を聞き、所長の指示に沿って損益通算・繰越控除を処理してください。</p></div></div>`;
  Object.keys(MONTH).forEach(g=>{
    const ks0=KEYS.filter(k=>CASES[k].grp===g),dn=ks0.filter(k=>SAVE.done[k]);
    h+=`<div class="sec">${MONTH[g][0]}<small>${dn.length?"完了 "+dn.length+"／"+ks0.length+"　指摘計 "+dn.reduce((a,k)=>a+FIND[SAVE.done[k]],0)+"件":MONTH[g][1]}</small></div><div class="grid">`;
    KEYS.filter(k=>CASES[k].grp===g).forEach(k=>{const i=KEYS.indexOf(k),open=i===0||SAVE.done[KEYS[i-1]]||SAVE.done[k],d=SAVE.done[k];
      h+=`<button style="animation-delay:${(n++)*35}ms" class="fd ${k===LAST?"just ":""}${d?"done":open?(k===next?"next":""):"lock"}" ${open?`onclick="startCase('${k}')"`:"disabled"}><span class="no">案件 ${k.slice(0,2)}　${d?"完了":open?"未着手":"受付前"}</span>${shortName(k)}<span class="bd">${d?"指摘"+FIND[d]+"件":""}</span></button>`});
    h+=`</div>`});
  stage(h);LAST=null;
}

function startCase(k){
  S=Object.assign({},DEF,CASES[k].d);R=calc();
  const c=CASES[k].cl,nm=c.nm.split("　")[0],ini=nm[0];
  Q={k,hp:3,gates:[1,2,3,4,5,6].filter(n=>QUIZ[n]&&!QUIZ[n].sk(R.g)),i:0,nm,ini,miss:0,missed:[]};
  const dl=daysLeft(k),tel=Math.random()<.25&&Object.keys(SAVE.done).length>1;if(tel)setTimeout(()=>snd("tel"),200);
  snd("chime");
  notify(`${av(pid(nm),ini)}<div><b>受付より　${dateStr(k)}</b>${c.nm.replace(/　/g," ")}さんがお見えです。<br><small>${tel?"事務所の電話が鳴っている。":flavor(k)}　<span class="${dl<=14?"hot":""}">申告期限まであと${dl}日</span></small></div>`,4200);
  stage(`${crumb(0)}<div class="win"><div class="wt"><span>面談室　${dateStr(k)}</span><span>案件 ${k.slice(0,2)}</span></div><img class="hero" src="game/img/bg_room.jpg" alt="" onload="this.style.display='block'"><div class="wb">
  <div class="form"><div class="fh">受付票　No.${rno(k)}</div><div class="r"><span>来所日時</span><span>${dateStr(k)}</span></div><div class="r"><span>担当</span><span>新人スタッフ（所長確認）</span></div><div class="r"><span>お名前</span><span>${c.nm.replace(/　/g," ")}</span></div><div class="r"><span>家族</span><span>${c.fm}</span></div></div>
  ${bub(nm+"（来客）",c.st+"\n"+c.rs,pid(nm),ini)}
  ${bub("所長",`状況は把握できたね。処理の指示は次のとおりだ。\n${c.in}\n\nまず、確認項目をひとつずつ詰めていこう。`,"shocho","所",1)}
  <button class="pri opt" style="text-align:center" onclick="docsView()">預かり資料を確認する</button></div></div>`);
}
function snd(n){if(SAVE.mute)return;try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();const w=AC.currentTime;const T={ok:[[900,0,.05]],ng:[[300,0,.09]],msg:[[620,0,.07]],tel:[[1000,0,.14],[800,.16,.14],[1000,.5,.14],[800,.66,.14]],chime:[[784,0,.35],[988,.28,.5]],stamp:[[90,0,.14],[60,.02,.2]],done:[[523,0,.3]]}[n];T.forEach(([f,s,d])=>{const o=AC.createOscillator(),g=AC.createGain();o.type="sine";o.frequency.value=f;g.gain.setValueAtTime(.0001,w+s);g.gain.exponentialRampToValueAtTime(n==="ng"?.08:n==="msg"?.04:n==="tel"?.07:.15,w+s+.02);g.gain.exponentialRampToValueAtTime(.0001,w+s+d);o.connect(g);g.connect(AC.destination);o.start(w+s);o.stop(w+s+d+.05)})}catch(e){}}
let AC=null,SC=null,LAST=null,PLAY=0;
function toggleSnd(a){SAVE.mute=!SAVE.mute;persist();a.textContent="効果音: "+(SAVE.mute?"切":"入");if(SAVE.mute)amb(0);else{snd("ok");if(SAVE.amb)amb(1)}}
let NT=null;
function notify(h,ms){const e=$("notice");e.innerHTML=h;e.classList.add("show");clearTimeout(NT);NT=setTimeout(()=>e.classList.remove("show"),ms)}
const rno=k=>{const d=dateObj(k);return `R9-${String(d.getMonth()+1).padStart(2,"0")}${String(d.getDate()).padStart(2,"0")}-${String(KEYS.indexOf(k)+1).padStart(2,"0")}`};
const srcDoc=l=>/給与/.test(l)?"源泉徴収票":/事業/.test(l)?"収支内訳書／決算書":/不動産/.test(l)?"収支内訳書":/配当/.test(l)?"支払通知書":/先物/.test(l)?"取引報告書":/繰越|純損失/.test(l)?"前年の申告書（控）":/上場|株式|譲渡|口座/.test(l)?"年間取引報告書等":"";
function scene(a,b,ms,img,x){const e=$("scene");$("sc").innerHTML=`${img?'<div class="sp">'+img+'</div>':""}<div class="s0">来客あり</div><div class="s1">${a}</div><div class="s2">${b}</div>${x||""}${ms?"":'<div class="s3">タップしてはじめる</div>'}`;e.style.display="flex";e.classList.remove("out");void e.offsetWidth;if(ms){snd("chime");clearTimeout(SC);SC=setTimeout(sceneOff,ms)}}
function sceneOff(){const e=$("scene");if(e.style.display==="none")return;e.classList.add("out");clearTimeout(SC);if(!SAVE.intro){SAVE.intro=1;persist();snd("chime")}setTimeout(()=>{if(e.classList.contains("out"))e.style.display="none"},500)}
const SPD=["標準","速い","即時"];
function toggleSpd(a){SAVE.speed=((SAVE.speed||0)+1)%3;persist();a.textContent="文字速度: "+SPD[SAVE.speed]}
function stepName(n){return n==="b"?"申告書の記入":(STEPDEF[n-1]?STEPDEF[n-1].nm:"")}
function recMiss(n){SAVE.miss=SAVE.miss||{};SAVE.miss[n]=(SAVE.miss[n]||0)+1;Q.missed.push(stepName(n));persist()}
document.addEventListener("keydown",e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 const ae=document.activeElement;if(ae&&ae.tagName==="INPUT"&&e.key!=="Enter")return;
 const m=$("man");if(m.style.display==="block"){if(e.key==="Escape")manual(0);return}
 const sc=$("scene");if(sc.style.display==="flex"&&!sc.classList.contains("out")){if(e.key==="Enter"||e.key===" "){e.preventDefault();sceneOff()}return}
 const st=$("stage"),ok=x=>!x.disabled&&x.style.visibility!=="hidden";
 if(/^[1-9]$/.test(e.key)){const b=[...st.querySelectorAll(".opt:not(.pri)")].filter(ok)[+e.key-1];if(b)b.click();return}
 if(e.key==="Enter"||e.key===" "){if(document.activeElement&&document.activeElement.tagName==="BUTTON")return;
  if(st.onclick){e.preventDefault();st.onclick();return}
  const b=[...st.querySelectorAll(".pri")].find(ok);if(b){e.preventDefault();b.click()}}
});
function playBubbles(){const id=++PLAY,st=$("stage"),bs=[...st.querySelectorAll(".bub")];if(!bs.length)return;
 const ui=[...st.querySelectorAll(".opt,.row2,.lnk")];ui.forEach(e=>e.style.visibility="hidden");
 let skip=(SAVE.speed||0)===2;const t00=Date.now();st.onclick=()=>{if(Date.now()-t00>450)skip=true};
 const wait=ms=>new Promise(r=>{const t0=Date.now();(function f(){if(skip||id!==PLAY||Date.now()-t0>=ms)return r();setTimeout(f,12)})()});
 (async()=>{while($("scene").style.display==="flex"&&!$("scene").classList.contains("out")&&id===PLAY)await new Promise(r=>setTimeout(r,80));
  for(const b of bs){if(id!==PLAY)return;const tx=b.querySelector(".tx"),boss=b.classList.contains("boss"),html=tx.innerHTML,plain=!/<(?!br\s*\/?>)/i.test(html);
   b.classList.add("on");snd("msg");
   if(plain){const tmp=document.createElement("div");tmp.innerHTML=html.replace(/<br\s*\/?>/gi,"\n");const s=tmp.textContent;tx.style.whiteSpace="pre-line";tx.textContent="";
     if(!skip){const d=document.createElement("span");d.className="dots";d.textContent="●●●";tx.before(d);await wait(boss?650:350);d.remove()}
     for(let i=1;i<=s.length&&!skip&&id===PLAY;i++){tx.textContent=s.slice(0,i);await wait([14,5,0][SAVE.speed||0])}
     tx.textContent=s}
   else await wait(boss?550:300);
   await wait(260)}
  if(id!==PLAY)return;ui.forEach(e=>e.style.visibility="");st.onclick=null})()}
function toast(m,c){const e=document.createElement("div");e.className="toast "+c;e.textContent=m;document.body.appendChild(e);setTimeout(()=>e.remove(),1500)}
function fx(ok){if(ok){Q.combo=(Q.combo||0)+1;if(Q.combo>=2)toast(Q.combo+"問連続正解","g")}else{Q.combo=0;toast("信頼度 −1","r");try{if(!SAVE.mute&&navigator.vibrate)navigator.vibrate(70)}catch(e){}}}
function mark(ok){const w=$("stage").querySelector(".win");if(!w)return;const m=document.createElement("div");m.className="mk "+(ok?"o":"x");m.textContent=ok?"○":"×";w.appendChild(m);w.classList.remove("fo","fx");void w.offsetWidth;w.classList.add(ok?"fo":"fx")}
function countUp(el,to){if(!el)return;const t0=performance.now();(function f(t){const p=Math.min(1,(t-t0)/900);el.textContent=yenF(Math.round(to*p));if(p<1)requestAnimationFrame(f)})(t0)}
const GSTART={"基本":[0,5,2],"応用":[1,1,2],"追加論点":[2,1,1]};
function dateObj(k){const g=CASES[k].grp,j=KEYS.filter(x=>CASES[x].grp===g).indexOf(k),[m,d0,st]=GSTART[g];let d=new Date(2027,m,d0),n=j*st;while(n>0){d.setDate(d.getDate()+1);if(d.getDay()%6)n--}return d}
const daysLeft=k=>Math.round((new Date(2027,2,15)-dateObj(k))/864e5);
const FLV={"基本":["年が明けて、資料を抱えた来客が増えてきた。","暖房の効いた事務所に、コピー機の音が響いている。","窓の外は冷たい風。年始の相談が続く。"],"応用":["申告書の提出が始まった。事務所は朝から慌ただしい。","机の上の書類の山が、少しずつ高くなってきた。","電子申告の相談も増えてきた時期だ。"],"追加論点":["期限が迫り、事務所は夜まで明かりがついている。","電話もメールも鳴りやまない。もう一息だ。","提出前の最終確認が続く。気を抜けない。"]};
const flavor=k=>{const a=FLV[CASES[k].grp];return a[KEYS.indexOf(k)%a.length]};
const rnd=a=>a[Math.floor(Math.random()*a.length)];
const OKS=["その通り。","正解だ。よく見ているね。","うん、その判断で合っている。","いいね、順序が頭に入っているね。"],NGS=["違うね。","惜しい。ここは確認が必要だ。","慌てないで。","そこは要注意だよ。"];
function crumb(i){return `<div class="crumb">${["面談","資料","確認","記入","納品"].map((s,j)=>`<span class="${j===i?"on":j<i?"dn":""}">${s}</span>`).join("")}</div>`}
let AMB=null;
function amb(on){try{if(on&&!AMB){AC=AC||new (window.AudioContext||window.webkitAudioContext)();const n=AC.sampleRate*2,buf=AC.createBuffer(1,n,AC.sampleRate),d=buf.getChannelData(0);let l=0;for(let i=0;i<n;i++){l=(l+.02*(Math.random()*2-1))/1.02;d[i]=l*3}const s=AC.createBufferSource();s.buffer=buf;s.loop=true;const f=AC.createBiquadFilter();f.type="lowpass";f.frequency.value=420;const g=AC.createGain();g.gain.value=.05;s.connect(f);f.connect(g);g.connect(AC.destination);s.start();AMB={s}}else if(!on&&AMB){AMB.s.stop();AMB=null}}catch(e){}}
function toggleAmb(a){SAVE.amb=!SAVE.amb;persist();a.textContent="環境音: "+(SAVE.amb?"入":"切");amb(SAVE.amb&&!SAVE.mute)}
document.addEventListener("click",()=>{if(SAVE.amb&&!SAVE.mute&&!AMB)amb(1)});
function dateStr(k){const g=CASES[k].grp,j=KEYS.filter(x=>CASES[x].grp===g).indexOf(k),[m,d0,st]=GSTART[g];let d=new Date(2027,m,d0),n=j*st;while(n>0){d.setDate(d.getDate()+1);if(d.getDay()%6)n--}return `${d.getMonth()+1}月${d.getDate()}日（${"日月火水木金土"[d.getDay()]}）${["10:00","13:30","15:00"][KEYS.indexOf(k)%3]}`}
function rankOf(){const n=Object.keys(SAVE.done).length;return n<4?"見習いスタッフ":n<10?"アシスタント":n<17?"担当スタッフ":n<24?"ベテラン担当":"事務所の頼れる戦力"}
function status(){const d=Object.values(SAVE.done),c=g=>d.filter(x=>x===g).length;return `<div class="form"><div class="fh">あなたの立場</div><div class="r"><span>役職</span><b>${rankOf()}</b></div><div class="r"><span>所長レビュー</span><span>指摘なし ${c(3)}　軽微 ${c(2)}　要修正 ${c(1)}</span></div>${weak()}</div>`}
function weak(){const m=Object.entries(SAVE.miss||{}).sort((a,b)=>b[1]-a[1]).slice(0,3);return m.length?`<div class="r" style="background:#fff6e5"><b>見直しポイント</b><span style="font-size:12px;color:var(--dim)">間違えた回数</span></div>`+m.map(([k,c])=>`<div class="r"><span>${stepName(k)}</span><span>${c}回</span></div>`).join(""):""}
function docs(){let h="";INGRP.forEach(g=>{const hit=g.f.some(k=>!SELF.includes(k)&&S[k]!==DEF[k]);const rows=g.f.filter(k=>S[k]!==DEF[k]||(hit&&SELF.includes(k))).map(k=>`<div class="r"><span>${FIELDS[k]}${srcDoc(FIELDS[k])?`<small class="src">${srcDoc(FIELDS[k])}</small>`:""}</span><span>${DISP[k]?DISP[k][S[k]]:yen(S[k])}</span></div>`);if(rows.length)h+=`<div class="form"><div class="fh">${g.t}</div>${rows.join("")}</div>`});return h||`<div class="form"><div class="r"><span>特記すべき資料はありません</span></div></div>`}
function docsView(){const c=CASES[Q.k].cl;stage(`${crumb(1)}<div class="win"><div class="wt"><span>預かり資料</span><span>案件 ${Q.k.slice(0,2)}　${c.nm.split("　")[0]}</span></div><div class="wb">${bub("所長","預かった資料を整理しておいた。金額と課税方式をよく見ておくんだよ。","shocho","所",1)}${docs()}<p class="sub">金額の単位は万円です。△は赤字（損失）を表します。</p><button class="pri opt" style="text-align:center" onclick="gate()">確認項目へ進む</button><button class="lnk" onclick="manual(1)">▶ 事務所の手引きを開く</button></div></div>`)}
function manual(on){const m=$("man");if(!on){m.style.display="none";return}
 m.innerHTML=`<div class="win"><div class="wt"><span>事務所の手引き</span><button onclick="manual(0)" style="padding:2px 10px;font-size:12px">閉じる</button></div><div class="wb"><div class="sec" style="margin-top:0">案件処理の流れ</div><div class="form">${STEPDEF.map((s,i)=>`<div class="r"><span><b>${i+1}. ${s.nm}</b>　${s.aim}</span></div>`).join("")}</div>
 <div class="sec">事務所の取り決め</div><div class="form"><div class="r"><span>報酬（税別）</span><span>基本 15,000円／応用 25,000円／追加論点 40,000円</span></div><div class="r"><span>所長レビュー</span><span>指摘3件で差し戻し・再作業</span></div><div class="r"><span>所長への相談</span><span>1回につき作業時間 +20分</span></div><div class="r"><span>申告期限</span><span>令和9年3月15日（令和8年分）</span></div></div>
 <div class="sec">総合課税の通算の順序</div><div class="form"><div class="r"><span><b>第1次</b>　同じグループの中で相殺（経常所得／譲渡・一時）</span></div><div class="r"><span><b>第2次</b>　経常所得と譲渡・一時のグループ間で相殺</span></div><div class="r"><span><b>第3次</b>　山林・退職など、残りのグループとの相殺</span></div></div>
 <p class="sub">繰越控除は、その年の通算が終わった後に引きます。株式・先物などの分離課税は、同じグループの中でだけ相殺します。くわしくは研修モードで確認できます。</p>
 <div class="sec">申告で使う書類</div><div class="form">${FORMS.map(f=>`<div class="r"><span><b>${f.i}</b></span><span style="text-align:right">${f.f}</span></div>`).join("")}</div></div></div>`;m.style.display="block"}
function ending(){const d=Object.values(SAVE.done);if(d.length<KEYS.length)return showBoard();const c=g=>d.filter(x=>x===g).length;
 stage(`<div class="win"><div class="wt"><span>3月15日　申告期限</span><span>令和8年分</span></div><div class="wb"><h2>すべての案件を期限内に提出しました</h2><div class="rec">提出完了<small>令和9年3月15日</small></div>${bub("所長",c(3)>=18?"ほとんど直しがなかったね。来期は、もっと難しい案件も任せたい。":"全員分、無事に期限内に出せたね。指摘の多かった案件は、見直すと力がつくよ。","shocho","所",1)}<div class="form"><div class="fh">今期の成績</div><div class="r"><span>役職</span><b>${rankOf()}</b></div><div class="r"><span>所長レビュー</span><span>指摘なし ${c(3)}　軽微 ${c(2)}　要修正 ${c(1)}</span></div><div class="r"><span>報酬合計（税別）</span><span>${yenF(SAVE.fee)}</span></div></div><p class="sub" style="margin:8px 0 0">案件ごとの所長の指摘件数</p><div class="cells">${KEYS.map((k,i)=>`<span class="cl cl${SAVE.done[k]}" style="animation-delay:${.7+i*.05}s">${FIND[SAVE.done[k]]}</span>`).join("")}</div><p class="sub">指摘のあった案件は、案件ボードから何度でもやり直せます。</p><button class="pri opt" style="text-align:center" onclick="showBoard()">案件ボードへ</button></div></div>`);setTimeout(()=>snd("done"),450)}
function head(l){return `<div class="wt"><span>${l}</span>${gauge(Q.hp)}</div>`}
function gate(){
  if(Q.i>=Q.gates.length)return boss();
  const n=Q.gates[Q.i],q=QUIZ[n];Q.cur={n,done:false};
  stage(`${crumb(2)}<div class="win">${head("確認 "+(Q.i+1)+"／"+Q.gates.length+"　"+stepName(n))}<div class="wb"><div class="bub boss">${av("shocho","所")}<div class="bt"><div class="bw">所長</div><span class="tx">${q.q}</span></div></div>
  ${q.o.filter(o=>o[0]!=="?").map((o,i)=>`<button class="opt" onclick="pick('${o[0]}')"><b class="kn">${i+1}</b>${o[1]}</button>`).join("")}<button class="lnk" onclick="manual(1)">▶ 事務所の手引きを開く</button><div id="fb"></div></div></div>`);
}
function pick(val){
  if(Q.cur.done)return;Q.cur.done=true;
  const n=Q.cur.n,q=QUIZ[n],ans=q.a(),ok=val===ans,cT=q.o.find(o=>o[0]===ans)[1];
  if(!ok){Q.hp--;Q.miss++;recMiss(n)}
  snd(ok?"ok":"ng");
  const dead=Q.hp<=0;
  $("stage").querySelectorAll(".opt").forEach(b=>b.disabled=true);
  $("fb").innerHTML=`<div class="fb ${ok?"ok":"ng"}"><span class="v">${ok?rnd(OKS):rnd(NGS)+"正しくは「"+cT+"」"}</span>${QEXP[n]}</div>
  ${dead?`<div class="fb ng"><span class="v">指摘が3件に達したため、所長が案件を引き取りました。手順を見直して、もう一度作成しましょう。</span></div><div class="row2"><button onclick="startCase('${Q.k}')">再作業する</button><button onclick="showBoard()">案件ボードへ</button></div>`
  :`<button class="pri opt" style="text-align:center" onclick="Q.i++;gate()">${Q.i+1<Q.gates.length?"次の確認項目へ":"申告書の記入へ"}</button>`}`;
  if(!ok){const e=$("stage");e.classList.remove("sh");void e.offsetWidth;e.classList.add("sh")}
  $("stage").querySelector(".bar").outerHTML=gauge(Q.hp);
  mark(ok);fx(ok);if(!ok)$("stage").querySelector(".bar").classList.add("pulse");
}

function boss(){
  Q.bdone=false;
  Q.carry=[["nextStock","上場株式等の譲渡損失（翌年繰越）"],["nextFut","先物取引の損失（翌年繰越）"],["nextPure","純損失（翌年繰越）"]].filter(x=>R[x[0]]>0);
  stage(`${crumb(3)}<div class="win">${head("申告書の記入")}<div class="wb"><div class="bub boss">${av("shocho","所")}<div class="bt"><div class="bw">所長</div><span class="tx">通算が終わったね。預かり資料から計算して、申告書に記入する金額を入れてください。単位は万円、小数点以下は1桁まで。</span></div></div>
  <details><summary>預かり資料を開く</summary>${docs()}</details>
  <div class="form"><div class="fh">確定申告書 第一表（抜粋）</div>
  <div class="r"><label for="in_t">総所得金額（山林・退職を除く総合課税の所得）</label><span><input id="in_t" type="number" step="0.1" inputmode="decimal"> 万円</span></div>
  ${Q.carry.map((c,i)=>`<div class="r"><label for="in_c${i}">${c[1]}</label><span><input id="in_c${i}" type="number" step="0.1" inputmode="decimal"> 万円</span></div>`).join("")}</div>
  <button class="pri opt" id="sub" style="text-align:center" onclick="bossSubmit()">この内容で提出する</button>
  <button class="lnk" onclick="askBoss()">所長に相談する（途中経過を見せてもらう・作業時間 +20分）</button><div id="ask"></div><div id="fb"></div></div></div>`);
}
function copyCalc(){const L=["損益の通算の計算書　案件"+Q.k.slice(0,2)+"　"+dateStr(Q.k)];R.trace.forEach(t=>{L.push("■"+t.s+"（"+t.o+"）");t.r.forEach(x=>L.push("　"+x[0]+"　"+x[1]))});L.push("総合課税の所得　"+yen(R.totalIncome));
  try{navigator.clipboard.writeText(L.join("\n")).then(()=>toast("計算書をコピーしました","g"),()=>toast("コピーできませんでした","r"))}catch(e){toast("コピーできませんでした","r")}}
const wtS=wm=>wm>=60?Math.floor(wm/60)+"時間"+(wm%60?wm%60+"分":""):wm+"分";
function journal(){const m=$("man"),ks=KEYS.filter(k=>SAVE.log&&SAVE.log[k]),L=ks.map(k=>SAVE.log[k]);
  const sum=(f)=>L.reduce((a,l)=>a+f(l),0);
  m.innerHTML=`<div class="win"><div class="wt"><span>業務日誌</span><button onclick="manual(0)" style="padding:2px 10px;font-size:12px">閉じる</button></div><div class="wb">${ks.length?`<div class="form"><div class="fh">案件ごとの記録</div>${ks.map(k=>`<div class="r"><span>${SAVE.log[k].no}　${shortName(k)}</span><span style="text-align:right;font-size:12px">指摘${SAVE.log[k].find}件　${wtS(SAVE.log[k].wm)}　${yenF(SAVE.log[k].fee)}</span></div>`).join("")}</div>
  <div class="form"><div class="fh">合計</div><div class="r"><span>完了件数</span><span>${ks.length}件</span></div><div class="r"><span>作業時間</span><span>${wtS(sum(l=>l.wm))}</span></div><div class="r"><span>指摘件数</span><span>${sum(l=>l.find)}件</span></div><div class="r"><span>報酬（税別）</span><span>${yenF(sum(l=>l.fee))}</span></div></div>`:`<p class="sub">まだ記録がありません。案件を完了すると、ここに記録されます。</p>`}</div></div>`;m.style.display="block"}
function askBoss(){Q.asked=(Q.asked||0)+1;
  const tr=R.trace.map(t=>`<div class="r" style="background:#f4f7f9"><b>${t.s}</b><span style="font-size:12px;color:var(--dim)">${t.o}</span></div>${t.r.map(x=>`<div class="r"><span>${x[0]}</span><span>${x[1]}</span></div>`).join("")}`).join("");
  $("ask").innerHTML=`<div class="form"><div class="fh">所長の途中経過メモ（相談${Q.asked}回目・作業時間 +20分）</div>${tr||`<div class="r"><span>通算の対象となる処理はありません</span><span></span></div>`}</div>`}
function bossSubmit(){
  if(Q.bdone)return;
  const g=id=>{const e=$(id);return e?e.value:""};
  const vt=g("in_t"),cv=Q.carry.map((c,i)=>g("in_c"+i));
  if(vt===""||cv.some(x=>x==="")){$("fb").innerHTML=`<div class="fb"><span class="v">未記入の欄があります。</span>すべての欄に金額を入れてください（ゼロの場合は 0）。</div>`;return}
  const val=parseFloat(vt),B=R.before,near=(a,b)=>Math.abs(a-b)<0.05;
  const okT=near(val,R.totalIncome),okC=Q.carry.every((c,i)=>near(parseFloat(cv[i]),R[c[0]])),ok=okT&&okC;
  if(ok){Q.bdone=true;document.querySelectorAll("#stage input").forEach(e=>e.disabled=true);$("sub").disabled=true;
    $("fb").innerHTML=`<div class="fb ok"><span class="v">計算書と一致しています。</span>転記ミスはありません。</div><button class="pri opt" style="text-align:center" onclick="result()">所長のレビューへ</button>`;snd("ok");return}
  Q.hp--;Q.miss++;recMiss("b");snd("ng");
  let msg;
  if(!okT){const c=[[R.keijou+R.jS+R.jL+R.ich,"長期譲渡・一時所得の「2分の1の算入」が漏れているようだ。"],[B.keijou+B.jS+B.jL/2+B.ich/2,"損益通算をせずに、黒字だけを合計しているようだ。"]].find(x=>near(val,x[0]));
    msg=(c?c[1]:"総所得金額が計算書と合わない。")+"通算の順序（第1次→第2次）に沿って、もう一度確認しよう。"}
  else msg="総所得金額は合っている。ただ、繰越額が違う。通算でも引ききれず、残った損失だけが翌年に繰り越せる。";
  $("stage").querySelector(".bar").outerHTML=gauge(Q.hp);
  $("fb").innerHTML=`<div class="fb ng"><span class="v">${rnd(NGS)}差し戻しです。</span>${msg}</div>${Q.hp<=0?`<div class="fb ng"><span class="v">指摘が3件に達したため、所長が案件を引き取りました。</span></div><div class="row2"><button onclick="startCase('${Q.k}')">再作業する</button><button onclick="showBoard()">案件ボードへ</button></div>`:""}`;
  if(Q.hp<=0){document.querySelectorAll("#stage input").forEach(e=>e.disabled=true);$("sub").disabled=true}
}
function result(){
  LAST=Q.k;const g=Math.max(1,Q.hp),first=!SAVE.done[Q.k],base=RATE[CASES[Q.k].grp]||15000,fee=base,wm=30+5*Q.gates.length+15*Q.miss+20*(Q.asked||0),wt=wm>=60?Math.floor(wm/60)+"時間"+(wm%60?wm%60+"分":""):wm+"分",d0=dateObj(Q.k),vd=`R9.${d0.getMonth()+1}.${d0.getDate()}`,verdict=["","修正のうえ承認","承認（軽微な修正あり）","承認（修正なし）"][g];
  SAVE.done[Q.k]=Math.max(SAVE.done[Q.k]||0,g);if(first)SAVE.fee+=fee;SAVE.log=SAVE.log||{};SAVE.log[Q.k]={wm,fee:base,find:FIND[g],no:rno(Q.k)};persist();
  const carry=[];if(R.nextStock>0)carry.push(["上場株式等の譲渡損失",yen(R.nextStock)]);if(R.nextFut>0)carry.push(["先物取引の損失",yen(R.nextFut)]);if(R.nextPure>0)carry.push(["純損失",yen(R.nextPure)]);
  const tr=R.trace.map(t=>`<div class="r" style="background:#f4f7f9"><b>${t.s}</b><span style="font-size:12px;color:var(--dim)">${t.o}</span></div>${t.r.map(x=>`<div class="r"><span>${x[0]}</span><span>${x[1]}</span></div>`).join("")}`).join("");
  const talk=["今回は修正が多かったね。次はもう一度、順序を確認してから進めよう。","よくできた。細かい点は見直しておこう。","完璧だ。このまま任せられるよ。"][g-1];
  const nx=KEYS[KEYS.indexOf(Q.k)+1];
  stage(`${crumb(4)}<div class="win"><div class="wt"><span>所長レビュー</span><span>案件 ${Q.k.slice(0,2)}</span></div><div class="wb"><div class="approve"><div class="seal">所長<small>${vd}</small></div><div><b>${verdict}</b><div class="sub" style="margin:0">指摘 ${FIND[g]}件　作業時間 ${wt}${Q.asked?`　相談 ${Q.asked}回`:""}</div></div></div>
  ${bub("所長",talk,"shocho","所",1)}${Q.missed.length?`<p class="sub">今回の見直し：${[...new Set(Q.missed)].join("、")}</p>`:""}
  <div class="form calc"><div class="fh">損益の通算の計算書（作成結果）</div>${tr||`<div class="r"><span>通算の対象となる処理はありません</span><span></span></div>`}
  <div class="r" style="background:#eef6ea"><b>総合課税の所得</b><b>${yen(R.totalIncome)}</b></div>
  ${carry.length?`<div class="r" style="background:#f4f7f9"><b>翌年への繰越</b><span></span></div>`+carry.map(x=>`<div class="r"><span>${x[0]}</span><span>${x[1]}</span></div>`).join(""):""}</div>
  <div class="form"><div class="fh">請求書（控）</div><div class="r"><span>請求No.</span><span>INV-${rno(Q.k).slice(1)}</span></div><div class="r"><span>報酬（税別）</span><span>${yenF(base)}</span></div><div class="r"><span>消費税（10%）</span><span>${yenF(Math.round(base*.1))}</span></div><div class="r"><b>請求額</b><b>${yenF(Math.round(base*1.1))}</b></div></div><div class="row2" style="margin-bottom:8px"><button onclick="window.print()">計算書を印刷</button><button onclick="copyCalc()">計算書をコピー</button></div><div class="row2">${nx?`<button class="pri" onclick="startCase('${nx}')">次の案件へ</button>`:`<button class="pri" onclick="ending()">締めくくりへ</button>`}<button onclick="showBoard()">案件ボードへ</button></div></div></div>`);
  setTimeout(()=>snd("stamp"),480);document.querySelectorAll("#stage .form.calc .r").forEach((r,i)=>{const d=1.1+i*.17;r.style.animationDelay=d+"s";if(i<10)setTimeout(()=>snd("msg"),d*1000)});if(first)setTimeout(()=>countUp($("cu"),fee),600);
}

$("ambl").textContent="環境音: "+(SAVE.amb?"入":"切");$("spdl").textContent="文字速度: "+SPD[SAVE.speed||0];$("sndl").textContent="効果音: "+(SAVE.mute?"切":"入");
function fx(){}function mark(){}
showBoard();
