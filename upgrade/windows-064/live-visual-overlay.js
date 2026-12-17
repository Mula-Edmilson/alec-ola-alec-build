// Independent, automatically presented local cards. The anchor stays fixed until both close.
(() => {
 'use strict';
 const R=window.Roamie ||= {};
 const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const button=(label,fn)=>{const b=node('button','',label);b.type='button';b.addEventListener('click',fn);return b;};
 const states={ready:'Pronta',pending:'Pendente',running:'Em execução',paused:'Pausada',verified:'Verificado',completed:'Concluído',failed:'Falhou',cancelled:'Cancelado',uncertain:'Não confirmado'};
 const validId=x=>typeof x==='string'&&x.length>0&&x.length<=90;
 const safeText=(x,max=180)=>typeof x==='string'?x.slice(0,max):'';
 const raster=s=>typeof s==='string'&&s.length<=2_800_064&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
 const source=s=>{try{const u=new URL(s);return u.origin==='https://commons.wikimedia.org'&&!u.username&&!u.password&&u.pathname.startsWith('/wiki/')?u.href:'';}catch{return '';}};
 let root,anchor,blocked=false,busy=false,epoch='',lastSeq=0,timer;
 const cards={},operations=new Map(),dismissed=new Set();let missions=[],seenMissions=new Set(),imageId=null,pendingAck=null;
 function mount(){
  if(root)return;root=node('aside');root.id='alec-visual';root.hidden=true;root.setAttribute('aria-label','ALEC Live Visual Intelligence');
  for(const [key,title] of [['process','ALEC · Em execução'],['images','ALEC · Resposta visual']]){
   const el=node('section','av-card');el.dataset.card=key;el.hidden=true;
   const head=node('header','av-head'),body=node('div','av-content'),foot=node('footer','av-foot');
   const pin=button('Fixar',()=>{c.pinned=!c.pinned;pin.textContent=c.pinned?'Desafixar':'Fixar';if(key==='process')schedule();});
   const close=button('×',()=>hide(key));close.setAttribute('aria-label',key==='process'?'Fechar actividade':'Fechar resposta visual');
   const expand=button('Expandir',()=>{c.expanded=!c.expanded;expand.textContent=c.expanded?'Reduzir':'Expandir';layout();});
   const c=cards[key]={el,body,foot,pin,expand,pinned:false,expanded:false,visible:false};
   head.append(node('strong','av-heading',title),pin,close);
   if(key==='process')foot.append(button('Gerir missões',()=>R.alecVisual.openMissions?.()));
   else foot.append(node('span','av-muted','Pesquisa de imagens / captura local'));
   foot.append(expand,button(key==='process'?'Ocultar':'Fechar',()=>hide(key)));
   el.append(head,body,foot);root.append(el);
  }
  document.body.append(root);
 }
 function hide(key){if(!root)return;cards[key].visible=false;cards[key].pinned=false;cards[key].pin.textContent='Fixar';if(key==='process'){for(const m of missions)dismissed.add(m.id);for(const id of operations.keys())dismissed.add(id);while(dismissed.size>160)dismissed.delete(dismissed.values().next().value);}else{imageId=null;pendingAck=null;}layout();}
 function layout(){if(!root)return;const active=Object.values(cards).filter(c=>c.visible);
  root.hidden=blocked||!active.length;if(!active.length){anchor=null;return;}
  for(const c of Object.values(cards))c.el.hidden=!c.visible;
  if(!anchor){const p=R.alecVisual.orbPosition?.();anchor={x:Number.isFinite(p?.x)?p.x:innerWidth*.87,y:Number.isFinite(p?.y)?p.y:innerHeight*.5};}
  const width=Math.min(active.some(c=>c.expanded)?680:Math.max(330,Math.min(545,innerWidth*.42)),innerWidth-24);
  const leftSpace=anchor.x-135,rightSpace=innerWidth-anchor.x-135;
  let x=leftSpace>=width?anchor.x-135-width:rightSpace>=width?anchor.x+135:Math.max(12,Math.min(innerWidth-width-12,anchor.x-width-110));
  if(innerWidth<760)x=12;
  root.style.width=width+'px';root.style.left=Math.max(12,Math.min(innerWidth-width-12,x))+'px';
  for(const c of active)c.el.style.maxHeight=Math.floor((innerHeight-24-(active.length-1)*12)/active.length)+'px';
  root.style.top='12px';const height=root.getBoundingClientRect().height;root.style.top=Math.max(12,Math.min(innerHeight-height-12,anchor.y-height/2))+'px';
  root.classList.toggle('av-busy',busy);
  acknowledge();
 }
 function show(key){mount();cards[key].visible=true;layout();}
 function line(label,state,preview){const l=node('div','av-line');const dot=node('span','av-dot',state==='verified'||state==='completed'?'✓':'');dot.dataset.state=state;const title=node('div','av-step',label);if(preview)title.append(node('pre','av-preview',preview));const status=node('span','av-status',states[state]);status.dataset.state=state;l.append(dot,title,status);return l;}
 function schedule(){clearTimeout(timer);if(!root||!cards.process.visible||cards.process.pinned||missions.some(m=>['running','paused'].includes(m.state))||[...operations.values()].some(o=>['running','paused'].includes(o.state)))return;timer=setTimeout(()=>{if(!cards.process.pinned)hide('process');},12000);}
 function renderProcess(){mount();const c=cards.process,scroll=c.body.scrollTop;c.body.replaceChildren();
  for(const m of missions.filter(m=>!dismissed.has(m.id))){const box=node('section','av-mission');box.append(node('strong','','Missão em segundo plano · '+states[m.state]));
   if(m.total){const p=node('progress');p.max=m.total;p.value=m.verified;p.setAttribute('aria-label','Passos verificados');box.append(p,node('div','av-muted',m.verified+' de '+m.total+' passos verificados · '+Math.floor(100*m.verified/m.total)+'%'));}
   for(const s of m.steps)box.append(line(s.label,s.state));if(m.state==='running')box.append(button('Pausar',()=>R.alecVisual.pauseMission?.(m.id)));c.body.append(box);}
  for(const [id,o] of [...operations].reverse())if(!dismissed.has(id))c.body.append(line(o.mode+' · '+o.label,o.state,o.preview));c.body.scrollTop=scroll;layout();schedule();}
 function acknowledge(){if(!pendingAck||!root||root.hidden||!cards.images.visible||pendingAck.some(i=>!i.done))return;const count=pendingAck.filter(i=>i.ok).length;pendingAck=null;if(count>0&&imageId)R.alecVisual.ack?.({epoch,id:imageId,rendered:true,count});}
 function renderImages(e){mount();const c=cards.images;c.body.replaceChildren();const grid=node('div','av-images');imageId=e.kind==='images'?e.id:null;pendingAck=null;
  if(e.kind==='capture'){const img=node('img');img.alt='Captura local autorizada';img.src=e.src;grid.append(img);}
  else{const items=e.images.slice(0,3).filter(i=>i&&raster(i.src)&&source(i.source));if(!items.length)return;pendingAck=items.map(()=>({done:false,ok:false}));const receipt=pendingAck;
   c.body.append(node('p','av-intro','Encontrei estas referências visuais.'));
   items.forEach((i,j)=>{const fig=node('figure'),img=node('img');img.alt=safeText(i.title);img.onload=()=>{if(pendingAck!==receipt)return;receipt[j]={done:true,ok:img.naturalWidth>0};acknowledge();};img.onerror=()=>{if(pendingAck!==receipt)return;receipt[j]={done:true,ok:false};fig.remove();acknowledge();};img.src=i.src;
    const cap=node('figcaption','',safeText(i.title));const details=node('details');details.append(node('summary','','Fonte e licença'),node('div','av-muted',safeText(i.artist)+' · '+safeText(i.license,100)),node('div','av-source',source(i.source)),button('Copiar fonte',()=>navigator.clipboard.writeText(source(i.source)).catch(()=>{})));cap.append(details);fig.append(img,cap);grid.append(fig);});}
  c.body.append(grid);show('images');}
 function receive(e){
  if(!e||!validId(e.epoch)||!Number.isSafeInteger(e.seq))return;
  if(epoch!==e.epoch){epoch=e.epoch;lastSeq=0;operations.clear();dismissed.clear();seenMissions.clear();missions=[];if(root){hide('process');hide('images');}}
  if(e.seq<=lastSeq)return;lastSeq=e.seq;
  if(e.kind==='operation'&&validId(e.id)&&['Normal','Live','Fundo'].includes(e.mode)&&Object.hasOwn(states,e.state)){if(e.state!=='running'&&!operations.has(e.id))return;const fresh=!operations.has(e.id);operations.set(e.id,{mode:e.mode,label:safeText(e.label),state:e.state,preview:safeText(e.preview,320)});while(operations.size>12)operations.delete(operations.keys().next().value);if(fresh&&!dismissed.has(e.id))show('process');if(cards.process?.visible)renderProcess();}
  else if(e.kind==='missions'&&Array.isArray(e.missions)){missions=e.missions.slice(0,3).filter(m=>m&&validId(m.id)&&Object.hasOwn(states,m.state)&&Number.isSafeInteger(m.total)&&m.total>=0&&Number.isSafeInteger(m.verified)&&m.verified>=0&&m.verified<=m.total&&Array.isArray(m.steps)).map(m=>({...m,steps:m.steps.slice(0,40).filter(s=>s&&Object.hasOwn(states,s.state)).map(s=>({label:safeText(s.label),state:s.state}))}));const fresh=missions.some(m=>!seenMissions.has(m.id)&&!dismissed.has(m.id));for(const m of missions)seenMissions.add(m.id);while(seenMissions.size>100)seenMissions.delete(seenMissions.values().next().value);if(fresh)show('process');if(cards.process?.visible)renderProcess();}
  else if(e.kind==='images'&&validId(e.id)&&Array.isArray(e.images)&&e.images.some(i=>i&&raster(i.src)&&source(i.source)))renderImages(e);
  else if(e.kind==='capture'&&validId(e.id)&&raster(e.src))renderImages(e);
 }
 R.alecVisual={receive,suspend(on,hands=false){blocked=!!on;busy=!!hands;layout();},rects(){if(!root||root.hidden||busy)return [];return Object.values(cards).filter(c=>c.visible).map(c=>{const r=c.el.getBoundingClientRect();return [r.left,r.top,r.width,r.height];});},hit(x,y){return this.rects().some(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h);}};
 window.addEventListener('resize',layout);
})();
