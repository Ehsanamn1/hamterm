(() => {
  const mascots=[...document.querySelectorAll('[data-mascot]')];
  if(!mascots.length)return;
  const media=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
  const motionToggle=document.getElementById('motion-toggle');
  let blinkTimer=null,blinkEndTimer=null,rafPending=false,pointer={x:0,y:0};
  function motionAllowed(){return !media.matches&&!document.body.classList.contains('reduce-motion')&&(!motionToggle||motionToggle.checked);}
  function stateForDom(value){return value==='ready'?'idle':value;}
  function setState(value){const next=stateForDom(value||'idle');mascots.forEach(m=>{m.dataset.state=next;});if(!motionAllowed()||document.hidden)mascots.forEach(m=>m.classList.remove('is-blinking'));}
  function clearBlink(){window.clearTimeout(blinkTimer);window.clearTimeout(blinkEndTimer);blinkTimer=null;blinkEndTimer=null;mascots.forEach(m=>m.classList.remove('is-blinking'));}
  function scheduleBlink(){clearBlink();if(!motionAllowed()||document.hidden)return;blinkTimer=window.setTimeout(()=>{mascots.forEach(m=>m.classList.add('is-blinking'));blinkEndTimer=window.setTimeout(()=>{mascots.forEach(m=>m.classList.remove('is-blinking'));scheduleBlink();},135);},3200+Math.round(Math.random()*2100));}
  function syncMotion(){if(motionAllowed())scheduleBlink();else clearBlink();}
  document.addEventListener('hamterm:mascot-state',e=>setState(e.detail?.state||'idle'));
  motionToggle?.addEventListener('change',syncMotion);
  if(media.addEventListener)media.addEventListener('change',syncMotion);else if(media.addListener)media.addListener(syncMotion);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearBlink();else scheduleBlink();});
  document.addEventListener('pointermove',e=>{if(!motionAllowed()||e.pointerType==='touch'||rafPending)return;pointer={x:e.clientX,y:e.clientY};rafPending=true;window.requestAnimationFrame(()=>{rafPending=false;mascots.forEach(m=>{const r=m.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,dx=Math.max(-2.2,Math.min(2.2,(pointer.x-cx)/42)),dy=Math.max(-1.6,Math.min(1.6,(pointer.y-cy)/58));m.style.setProperty('--gaze-x',dx.toFixed(2)+'px');m.style.setProperty('--gaze-y',dy.toFixed(2)+'px');});});},{passive:true});
  window.addEventListener('blur',()=>mascots.forEach(m=>{m.style.setProperty('--gaze-x','0px');m.style.setProperty('--gaze-y','0px');}));
  document.getElementById('companion-dock')?.addEventListener('click',()=>{setState('excited');window.setTimeout(()=>{if(document.body.dataset.activeView==='assistant')document.getElementById('chat-input')?.focus({preventScroll:true});},220);window.setTimeout(()=>{if(document.body.dataset.activeView==='assistant')setState('idle');},1500);});
  mascots.forEach(m=>m.addEventListener('pointerdown',()=>{if(!motionAllowed())return;m.dataset.state='excited';window.setTimeout(()=>{if(m.dataset.state==='excited')m.dataset.state='idle';},850);},{passive:true}));
  window.HamTermMascot={setState,refreshMotion:syncMotion};setState('idle');syncMotion();
})();
