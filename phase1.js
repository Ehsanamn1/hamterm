(() => {
 'use strict';
 const svg = `<svg class="ht-avatar-svg" viewBox="0 0 160 160" role="presentation" aria-hidden="true">
 <defs>
  <linearGradient id="ht-skin" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#9bb2ff"/><stop offset=".52" stop-color="#7869e8"/><stop offset="1" stop-color="#5545b8"/></linearGradient>
  <radialGradient id="ht-glow" cx=".28" cy=".18" r=".9"><stop stop-color="#a9c2ff"/><stop offset=".42" stop-color="#7188f5"/><stop offset="1" stop-color="#6756d0"/></radialGradient>
  <linearGradient id="ht-shine" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <clipPath id="ht-clip"><path d="M80 13C43 13 19 39 19 78c0 39 25 68 61 68s61-29 61-68C141 39 117 13 80 13Z"/></clipPath>
 </defs>
 <g class="ht-blob">
  <path d="M80 13C43 13 19 39 19 78c0 39 25 68 61 68s61-29 61-68C141 39 117 13 80 13Z" fill="url(#ht-glow)" stroke="#a9b5ff" stroke-opacity=".48" stroke-width="2"/>
  <path d="M34 59C39 31 62 20 85 21c-18 6-29 19-33 38-4 17-2 34 3 48-15-10-25-28-21-48Z" fill="url(#ht-shine)" opacity=".34"/>
  <ellipse cx="80" cy="135" rx="40" ry="9" fill="#40369b" opacity=".12"/>
  <g clip-path="url(#ht-clip)">
   <ellipse class="ht-cheek" cx="47" cy="102" rx="13" ry="7"/><ellipse class="ht-cheek" cx="113" cy="102" rx="13" ry="7"/>
   <g class="ht-eyes">
    <ellipse class="ht-eye-white" cx="58" cy="78" rx="13" ry="17"/><ellipse class="ht-eye-white" cx="102" cy="78" rx="13" ry="17"/>
    <ellipse class="ht-pupil" cx="60" cy="80" rx="7" ry="10" fill="#26234f"/><ellipse class="ht-pupil" cx="104" cy="80" rx="7" ry="10" fill="#26234f"/>
    <circle cx="63" cy="75" r="3.6" fill="#fff"/><circle cx="107" cy="75" r="3.6" fill="#fff"/>
    <path class="ht-eye-lid" d="M44 76q14-19 28 0v7q-14 17-28 0Z M88 76q14-19 28 0v7q-14 17-28 0Z"/>
   </g>
   <path class="ht-mouth" d="M67 111q13 13 26 0"/>
   <path class="ht-smile-open" d="M64 108q16 24 32 0q-2 20-16 20t-16-20Z" fill="#2b255f" opacity="0"/>
   <path class="ht-shimmer" d="M-15 20h20l120 130h-20Z" fill="#fff" opacity="0"/>
  </g>
  <g class="ht-particles" fill="#ffd28c"><circle cx="24" cy="47" r="3"/><circle cx="139" cy="50" r="2.5"/><circle cx="31" cy="117" r="2"/><circle cx="132" cy="118" r="3"/><circle cx="55" cy="12" r="2"/><circle cx="111" cy="13" r="2.5"/></g>
  <g class="ht-thought" fill="#8d82ee" opacity="0"><circle cx="128" cy="28" r="3"/><circle cx="138" cy="18" r="4"/><circle cx="149" cy="7" r="2.5"/></g>
 </g></svg>`;
 const busy = new Set(['thinking','working','listening','speaking']);
 let current='idle',lastActivity=Date.now(),sleepTimer=0,blinkTimer=0,blinkEnd=0,raf=false,pointer={x:0,y:0};
 const nodes=()=>[...document.querySelectorAll('[data-mascot]')];
 const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.body.classList.contains('reduce-motion')&&(!document.getElementById('motion-toggle')||document.getElementById('motion-toggle').checked);
 const aliases={ready:'idle',calm:'listening',sad:'error',wink:'success',excited:'success',surprised:'curious',peek:'curious',stretch:'idle',speaking:'speaking'};
 function mount(node){if(!node.querySelector('.ht-avatar-svg'))node.innerHTML=svg;}
 function setState(value){const next=aliases[value]||value||'idle';current=next;nodes().forEach(n=>{mount(n);n.dataset.state=next;});if(next!=='idle')wake();scheduleBlink();}
 function wake(){lastActivity=Date.now();if(current==='sleeping')setState('idle');clearTimeout(sleepTimer);sleepTimer=setTimeout(()=>{if(Date.now()-lastActivity>=180000&&!busy.has(current))setState('sleeping');},180000);}
 function scheduleBlink(){clearTimeout(blinkTimer);clearTimeout(blinkEnd);if(!motion()||document.hidden||current==='sleeping')return;blinkTimer=setTimeout(()=>{nodes().forEach(n=>n.classList.add('is-blinking'));blinkEnd=setTimeout(()=>{nodes().forEach(n=>n.classList.remove('is-blinking'));scheduleBlink();},150);},2900+Math.random()*2600);}
 function pointerMove(e){if(!motion()||e.pointerType==='touch'||raf)return;pointer={x:e.clientX,y:e.clientY};raf=true;requestAnimationFrame(()=>{raf=false;nodes().forEach(n=>{const r=n.getBoundingClientRect();if(!r.width)return;const x=Math.max(-4,Math.min(4,(pointer.x-(r.left+r.width/2))/r.width*9));const y=Math.max(-4,Math.min(4,(pointer.y-(r.top+r.height/2))/r.height*8));n.style.setProperty('--gaze-x',x.toFixed(1)+'px');n.style.setProperty('--gaze-y',y.toFixed(1)+'px');});});}
 function ensureHero(){const messages=document.getElementById('chat-messages');if(!messages)return;let hero=document.getElementById('ht-chat-hero');if(!hero){hero=document.createElement('div');hero.id='ht-chat-hero';hero.className='ht-chat-hero';hero.innerHTML='<span class="mascot mascot--hero" data-mascot data-state="idle" role="img" aria-label="چهرهٔ زندهٔ هم‌ترم"></span><h1>سلام، من هم‌ترمم <span class="ht-hero-glint">✦</span></h1><p>هم‌دانشگاهی هوشمندت؛ بگو امروز چی رو با هم جلو ببریم.</p>';messages.parentNode.insertBefore(hero,messages);}const hasUser=!!messages.querySelector('.message.user');hero.hidden=hasUser;messages.querySelectorAll('.message-avatar').forEach(a=>{if(a.querySelector('img'))a.innerHTML=svg;});if(!hasUser){const first=messages.querySelector('.message.agent');if(first)first.hidden=true;}else{messages.querySelectorAll('.message.agent').forEach(m=>m.hidden=false);}nodes().forEach(mount);}
 document.addEventListener('hamterm:mascot-state',e=>setState(e.detail?.state||'idle'));
 document.addEventListener('hamterm:agent-run-started',()=>setState('working'));
 document.addEventListener('hamterm:tool-executed',()=>setState('working'));
 document.addEventListener('hamterm:agent-run-finished',()=>setState('success'));
 document.addEventListener('hamterm:cloud-ready',()=>{if(!busy.has(current))setState('idle');});
 document.addEventListener('focusin',e=>{if(e.target.matches('#chat-input')){wake();setState('listening');}});
 document.addEventListener('input',e=>{if(e.target.matches('#chat-input')){wake();if(!busy.has(current))setState('listening');}});
 document.addEventListener('focusout',e=>{if(e.target.matches('#chat-input')&&current==='listening')setState('idle');});
 document.addEventListener('submit',e=>{if(e.target.matches('#chat-form')){wake();setState('thinking');}});
 document.addEventListener('pointerdown',e=>{const m=e.target.closest('[data-mascot]');if(!m)return;wake();setState('wave');setTimeout(()=>{if(current==='wave')setState('idle');},900);});
 document.addEventListener('pointermove',pointerMove,{passive:true});
 document.addEventListener('pointerover',e=>{const m=e.target.closest('[data-mascot]');if(m&&current==='idle')setState('curious');},{passive:true});
 document.addEventListener('pointerout',e=>{const m=e.target.closest('[data-mascot]');if(m&&!m.contains(e.relatedTarget)&&current==='curious')setState('idle');},{passive:true});
 document.addEventListener('keydown',wake,{passive:true});
 document.addEventListener('pointerdown',wake,{passive:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){wake();scheduleBlink();}else{clearTimeout(blinkTimer);clearTimeout(blinkEnd);}});
 const observer=new MutationObserver(()=>ensureHero());
 function init(){nodes().forEach(mount);ensureHero();const messages=document.getElementById('chat-messages');if(messages)observer.observe(messages,{childList:true,subtree:true});setState('idle');wake();}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
 window.HamTermMascot={setState,refreshMotion:scheduleBlink};
})();