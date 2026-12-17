// Overlay receives only bounded sidecar events. Controls never follow the pointer.
(() => {
 'use strict';
 const R=window.Roamie ||= {};
 const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const button=(label,fn)=>{const b=node('button','',label);b.type='button';b.addEventListener('click',fn);return b;};
 const stateNames={ready:'Pronta',pending:'Pendente',running:'Em execução',paused:'Pausada',verified:'Verificado',completed:'Concluído',failed:'Falhou',cancelled:'Cancelado',uncertain:'Não confirmado'};
 const stateText=s=>stateNames[s]||'Não confirmado';
 const validId=x=>typeof x==='string'&&x.length>0&&x.length<=90;
 const safeText=(x,max=180)=>typeof x==='string'?x.slice(0,max):'';
 const raster=s=>typeof s==='string'&&s.length<=1_000_064&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
 const source=s=>{try{const u=new URL(s);return u.origin==='https://commons.wikimedia.org'&&!u.username&&!u.password&&u.pathname.startsWith('/wiki/')?u.href:'';}catch{return '';}};
 let hidden=true,collapsed=false,expanded=false,blocked=false,tab='process',lastSeq=0,epoch='';
 let operations=new Map(),missions=[],seenMissions=new Set(),dismissed=new Set(),images=[],imageId=null,ackedImage=null,capture=null,captureVisible=false;
 let root,card,content,chip,processTab,imageTab,expandBtn;
 function mount(){
  if(root)return;
  root=node('aside');root.id='alec-visual';root.setAttribute('aria-label','ALEC Live Visual Intelligence');root.hidden=true;
  card=node('section','av-card');const head=node('header','av-head');head.append(node('div','av-heading','ALEC · Visual Intelligence'));
  expandBtn=button('Expandir',()=>{expanded=!expanded;layout();});
  const collapse=button('Ocultar',()=>{collapsed=true;layout();});
  const close=button('Fechar',()=>{for(const m of missions)dismissed.add(m.id);while(dismissed.size>100)dismissed.delete(dismissed.values().next().value);operations.clear();missions=[];images=[];imageId=null;capture=null;captureVisible=false;hidden=true;collapsed=false;content.replaceChildren();layout();});
  head.append(expandBtn,collapse,close);card.append(head);
  const tabs=node('div','av-tabs');tabs.setAttribute('role','tablist');
  processTab=button('Processos',()=>{tab='process';render();});imageTab=button('Imagens',()=>{tab='images';render();});for(const b of [processTab,imageTab])b.setAttribute('role','tab');tabs.append(processTab,imageTab);
  content=node('div','av-content');content.setAttribute('role','tabpanel');card.append(tabs,content);
  chip=button('ALEC · Mostrar actividade',()=>{collapsed=false;render();});chip.className='av-chip';root.append(card,chip);document.body.append(root);layout();
 }
 function layout(){if(!root)return;root.hidden=hidden||blocked;root.classList.toggle('alec-visual-expanded',expanded&&!collapsed);root.classList.toggle('alec-visual-chip',collapsed);card.hidden=collapsed;chip.hidden=!collapsed;expandBtn.textContent=expanded?'Reduzir':'Expandir';}
 function line(label,state){const l=node('div','av-line');const s=node('span','av-status',stateText(state));s.dataset.state=state;l.append(node('span','',label),s);return l;}
 function render(){
  mount();layout();processTab.setAttribute('aria-selected',String(tab==='process'));imageTab.setAttribute('aria-selected',String(tab==='images'));
  if(hidden||collapsed)return;
  const scroll=content.scrollTop;content.replaceChildren();
  if(tab==='process'){
   if(!missions.length&&!operations.size)content.append(node('p','av-muted','Nenhuma operação recente.'));
   for(const m of missions){const box=node('section','av-mission');const status=node('div','av-line');status.append(node('strong','','Missão em segundo plano'),node('span','av-status',stateText(m.state)));status.lastChild.dataset.state=m.state;box.append(status);if(m.total>0){const p=node('progress');p.max=m.total;p.value=m.verified;p.setAttribute('aria-label','Passos verificados');box.append(p,node('div','av-muted',m.verified+' de '+m.total+' passos verificados'));}
    for(const s of m.steps)box.append(line(s.label,s.state));if(m.steps.length<m.total)box.append(node('div','av-muted','Mais passos no painel de missões.'));box.append(button('Abrir missões',()=>R.alecVisual.openMissions?.()));content.append(box);}
   if(operations.size){content.append(node('div','av-muted','Eventos reais · Normal / Live'));for(const op of [...operations.values()].reverse())content.append(line(op.mode+' · '+op.label,op.state));}
  }else{
   if(images.length){content.append(node('div','av-muted','Imagens da Wikimedia Commons · fontes e licenças'));const grid=node('div','av-images');for(const i of images){const fig=node('figure'),img=node('img');img.alt=i.title;const id=imageId;img.onload=()=>{if(id&&imageId===id&&ackedImage!==id&&!root.hidden&&tab==='images'&&!collapsed&&img.isConnected&&img.naturalWidth>0){ackedImage=id;R.alecVisual.ack?.({epoch,id,rendered:true});}};img.src=i.src;const caption=node('figcaption','',i.title);caption.append(node('div','av-muted',i.artist+' · '+i.license));if(i.source){const url=node('div','av-source',i.source);caption.append(url);const copy=button('Copiar fonte',async()=>{try{await navigator.clipboard.writeText(i.source);copy.textContent='Copiado';}catch{copy.textContent='Selecciona o endereço acima';}});caption.append(copy);}fig.append(img,caption);grid.append(fig);}content.append(grid);}
   if(capture){const section=node('section','av-mission');section.append(node('strong','','Captura local real'),node('p','av-muted','A imagem pode conter informação privada.'));section.append(button(captureVisible?'Ocultar captura':'Mostrar captura',()=>{captureVisible=!captureVisible;render();}));if(captureVisible){const img=node('img');img.src=capture;img.alt='Captura local';section.append(img);}content.append(section);}
   if(!capture&&!images.length)content.append(node('p','av-muted','Pede ao ALEC imagens de um tema ou uma captura do ecrã.'));
  }
  content.scrollTop=scroll;
 }
 function receive(e){
  if(!e||!validId(e.epoch)||!Number.isSafeInteger(e.seq))return;
  if(epoch!==e.epoch){epoch=e.epoch;lastSeq=0;operations.clear();missions=[];seenMissions.clear();images=[];imageId=null;ackedImage=null;capture=null;captureVisible=false;hidden=true;collapsed=false;}
  if(e.seq<=lastSeq)return;lastSeq=e.seq;
  if(e.kind==='operation'&&validId(e.id)&&['Normal','Live','Fundo'].includes(e.mode)&&Object.hasOwn(stateNames,e.state)){if(e.state!=='running'&&!operations.has(e.id))return;const fresh=!operations.has(e.id);operations.set(e.id,{mode:e.mode,label:safeText(e.label),state:e.state});while(operations.size>12)operations.delete(operations.keys().next().value);if(fresh&&hidden){hidden=false;tab='process';collapsed=e.mode!=='Fundo';}}
  else if(e.kind==='missions'&&Array.isArray(e.missions)){const next=e.missions.slice(0,3).filter(m=>m&&validId(m.id)&&!dismissed.has(m.id)&&Object.hasOwn(stateNames,m.state)&&Number.isSafeInteger(m.total)&&m.total>=0&&Number.isSafeInteger(m.verified)&&m.verified>=0&&m.verified<=m.total&&Array.isArray(m.steps)).map(m=>({...m,steps:m.steps.slice(0,40).filter(s=>s&&Object.hasOwn(stateNames,s.state)).map(s=>({label:safeText(s.label),state:s.state}))}));const fresh=next.some(m=>!seenMissions.has(m.id));for(const m of next)seenMissions.add(m.id);while(seenMissions.size>100)seenMissions.delete(seenMissions.values().next().value);missions=next;if(fresh){hidden=false;tab='process';collapsed=false;}}
  else if(e.kind==='images'&&validId(e.id)&&Array.isArray(e.images)){const next=e.images.slice(0,3).filter(i=>i&&raster(i.src)&&source(i.source)).map(i=>({src:i.src,source:source(i.source),title:safeText(i.title),artist:safeText(i.artist),license:safeText(i.license,100)}));if(!next.length)return;images=next;imageId=e.id;hidden=false;collapsed=false;tab='images';}
  else if(e.kind==='capture'&&validId(e.id)&&raster(e.src)){capture=e.src;captureVisible=false;if(hidden){hidden=false;collapsed=true;tab='images';}}
  else return;
  render();
 }
 R.alecVisual={receive,suspend(on){const was=blocked;blocked=!!on;layout();if(was&&!blocked&&!hidden&&!collapsed&&tab==='images'&&imageId!==ackedImage)render();},rects(){if(!root||hidden||blocked)return [];const r=root.getBoundingClientRect();return r.width&&r.height?[[r.left,r.top,r.width,r.height]]:[];},hit(x,y){return this.rects().some(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h);}};
})();
