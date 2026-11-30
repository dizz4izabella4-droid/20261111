// A single progress indicator covers model loading, cloth calculation and final fitting.
window.createTailorLoading=function(){
 const panel=document.getElementById('progress'),viewport=document.getElementById('viewport'),bar=panel.querySelector('[role="progressbar"]'),fill=panel.querySelector('i'),percent=panel.querySelector('output'),detail=panel.querySelector('.progress-detail');
 let busy=true;
 return {
  get busy(){return busy;},
  setStreaming(value){panel.classList.toggle("streaming",value);},
  show(value,message){
   const progress=Math.max(0,Math.min(100,Math.round(value)));busy=true;panel.hidden=false;viewport.setAttribute('aria-busy','true');bar.setAttribute('aria-valuenow',String(progress));bar.setAttribute('aria-valuetext',progress+'% '+message);fill.style.width=progress+'%';percent.textContent=progress+'%';detail.textContent=message;
  },
  hide(){busy=false;panel.classList.remove("streaming");panel.hidden=true;viewport.setAttribute('aria-busy','false');},
  // Yield through a paint before a synchronous geometry operation starts.
  paint(){return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));}
 };
};
