(() => {
  const mascots=[...document.querySelectorAll('[data-mascot]')];
  if(!mascots.length)return;
  const media=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
  const motionToggle=document.getElementById('motion-toggle');
  let blinkTimer=null,blinkEndTimer=null,idleTimer=null,idleEndTimer=null,rafPending=false,pointer={x:0,y:0};
  function motionAllowed(){return !media.matches&&!document.body.classList.contains('reduce-motion')&&(!motionToggle||motionToggle.checked);}
  function stateForDom(value){return value==='ready'?'idle':value;}
  function setState(value){const next=stateForDom(value||'idle');mascots.forEach(m=>{m.dataset.state=next;});if(!motionAllowed()||document.hidden)mascots.forEach(m=>m.classList.remove('is-blinking'));}
  function clearBlink(){window.clearTimeout(blinkTimer);window.clearTimeout(blinkEndTimer);blinkTimer=null;blinkEndTimer=null;mascots.forEach(m=>m.classList.remove('is-blinking'));}
  function scheduleBlink(){clearBlink();if(!motionAllowed()||document.hidden)return;blinkTimer=window.setTimeout(()=>{mascots.forEach(m=>m.classList.add('is-blinking'));blinkEndTimer=window.setTimeout(()=>{mascots.forEach(m=>m.classList.remove('is-blinking'));scheduleBlink();},135);},3200+Math.round(Math.random()*2100));}
  function syncMotion(){if(motionAllowed()){scheduleBlink();scheduleIdleActivity();}else{clearBlink();window.clearTimeout(idleTimer);window.clearTimeout(idleEndTimer);}}
  document.addEventListener('hamterm:mascot-state',e=>setState(e.detail?.state||'idle'));
  motionToggle?.addEventListener('change',syncMotion);
  if(media.addEventListener)media.addEventListener('change',syncMotion);else if(media.addListener)media.addListener(syncMotion);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearBlink();else scheduleBlink();});
  document.addEventListener('pointermove',e=>{if(!motionAllowed()||e.pointerType==='touch'||rafPending)return;pointer={x:e.clientX,y:e.clientY};rafPending=true;window.requestAnimationFrame(()=>{rafPending=false;mascots.forEach(m=>{const r=m.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,dx=Math.max(-2.2,Math.min(2.2,(pointer.x-cx)/42)),dy=Math.max(-1.6,Math.min(1.6,(pointer.y-cy)/58));m.style.setProperty('--gaze-x',dx.toFixed(2)+'px');m.style.setProperty('--gaze-y',dy.toFixed(2)+'px');});});},{passive:true});
  window.addEventListener('blur',()=>mascots.forEach(m=>{m.style.setProperty('--gaze-x','0px');m.style.setProperty('--gaze-y','0px');}));
  function scheduleIdleActivity(){
    window.clearTimeout(idleTimer);
    if(!motionAllowed()||document.hidden)return;
    idleTimer=window.setTimeout(()=>{
      const busy=[...mascots].some(m=>['thinking','working','listening','speaking'].includes(m.dataset.state));
      if(!busy){
        const activity=['stretch','wave','peek'][Math.floor(Math.random()*3)];
        mascots.forEach(m=>m.dataset.state=activity);
        idleEndTimer=window.setTimeout(()=>{mascots.forEach(m=>{if(m.dataset.state===activity)m.dataset.state='idle';});scheduleIdleActivity();},1500+Math.random()*800);
      }else scheduleIdleActivity();
    },12000+Math.round(Math.random()*10000));
  }
  mascots.forEach(m=>m.addEventListener('pointerdown',()=>{
    if(!motionAllowed())return;
    const next=['surprised','excited','thinking'][Math.floor(Math.random()*3)];
    mascots.forEach(node=>node.dataset.state=next);
    window.setTimeout(()=>{if(m.dataset.state===next)mascots.forEach(node=>{if(node.dataset.state===next)node.dataset.state='idle';});},900);
  },{passive:true}));
  window.HamTermMascot={setState,refreshMotion:syncMotion};setState('idle');syncMotion();
})();
