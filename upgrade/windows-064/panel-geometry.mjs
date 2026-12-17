// Executed in the real browser. Geometry uses the painted scrollport, not the raw
// bounding rectangles of children which intentionally extend behind a fixed footer.
export function auditPane(route){
 const pane=document.querySelector('#pane-'+route),errors=[];
 if(!pane||pane.hidden)return {errors:['Route did not open']};
 const rect=e=>e.getBoundingClientRect(),box=rect(pane);
 const id=e=>e.id||e.dataset.k||e.getAttribute('aria-label')||e.textContent.trim().slice(0,45)||e.tagName;
 const ancestors=e=>{const list=[];for(let n=e.parentElement;n;n=n.parentElement)list.push(n);return list;};
 const styleCache=new Map();
 const style=e=>{if(!styleCache.has(e))styleCache.set(e,getComputedStyle(e));return styleCache.get(e);};
 const visible=e=>{const r=rect(e);return r.width>2&&r.height>2&&[e,...ancestors(e)].every(n=>{const s=style(n);return !n.hidden&&s.display!=='none'&&s.visibility!=='hidden'&&s.visibility!=='collapse'&&Number(s.opacity)!==0;});};
 const clipAxes=e=>{const s=style(e);return [s.overflowX!=='visible',s.overflowY!=='visible'];};
 const port=e=>{const r=rect(e);return {left:r.left+e.clientLeft,top:r.top+e.clientTop,right:r.left+e.clientLeft+e.clientWidth,bottom:r.top+e.clientTop+e.clientHeight};};
 const clip=(r,p,x=true,y=true)=>({left:x?Math.max(r.left,p.left):r.left,right:x?Math.min(r.right,p.right):r.right,top:y?Math.max(r.top,p.top):r.top,bottom:y?Math.min(r.bottom,p.bottom):r.bottom});
 const positive=r=>r.right-r.left>2&&r.bottom-r.top>2;
 const overlap=(a,b)=>positive(a)&&positive(b)&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>3&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>3;
 const viewport={left:0,top:0,right:innerWidth,bottom:innerHeight};
 if(!pane.innerText.trim()||!pane.children.length)errors.push('Blank route '+route);
 const controls=[...pane.querySelectorAll('button,input:not([type=hidden]),select,textarea,a[href],summary,[role=button]')].filter(visible);
 const chains=new Map(controls.map(e=>[e,ancestors(e).map(n=>[n,...clipAxes(n)]).filter(([,x,y])=>x||y)]));
 const painted=e=>{let r=clip(rect(e),viewport);for(const [n,x,y] of chains.get(e))r=clip(r,port(n),x,y);return r;};
 const names=new Set(),clippedPairs=new Set();
 function pair(a,b){
  if(a.contains(b)||b.contains(a))return;
  const ar=rect(a),br=rect(b);
  if(!overlap(ar,br))return;
  const name=[id(a),id(b)].sort().join(' / ');
  if(overlap(painted(a),painted(b)))names.add(name);
  else clippedPairs.add(name);
 }
 let reachable=0,hitChecked=0;
 // Retain the original raw horizontal geometry requirement; vertical scroll is intentional.
 for(const a of controls){
  const r=rect(a);
  if(r.left<box.left-3||r.right>box.right+3)errors.push('Control outside pane '+id(a));
 }
 for(let i=0;i<controls.length;i++)for(const b of controls.slice(i+1))pair(controls[i],b);
 const scroller=pane.querySelector('.page-body')||pane;
 const footer=scroller===pane?null:scroller.nextElementSibling;
 if(scroller.scrollHeight>scroller.clientHeight+3&&!['auto','scroll'].includes(style(scroller).overflowY))errors.push('Content clipped without vertical scroll');
 if(footer?.classList.contains('pfoot')){
  if(overlap(rect(scroller),rect(footer)))errors.push('Scrollport overlaps fixed pagination footer');
  if(scroller.clientHeight<24)errors.push('Pagination footer leaves no usable scrollport');
 }
 // Scroll each control into reach and repeat the real geometry and hit test. This
 // catches collisions farther down the page without counting clipped offscreen rows.
 const allScroll=new Set([pane,scroller,...ancestors(pane)]);
 for(const e of controls)for(const [n] of chains.get(e))allScroll.add(n);
 const saved=[...allScroll].map(n=>[n,n.scrollLeft,n.scrollTop]);
 const footerBefore=footer?rect(footer):null;
 const hit=e=>{
  const r=painted(e);if(!positive(r))return false;
  const label=e.closest('label');
  for(const fx of [.5,.25,.75])for(const fy of [.5,.25,.75]){
   const top=document.elementFromPoint(r.left+(r.right-r.left)*fx,r.top+(r.bottom-r.top)*fy);
   if(top&&(top===e||e.contains(top)||(label?.control===e&&label.contains(top))))return true;
  }
  return false;
 };
 try{
  for(const a of controls){
   a.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   const r=painted(a);
   if(!positive(r)){errors.push('Unreachable control '+id(a));continue;}
   reachable++;
   for(const b of controls)if(b!==a)pair(a,b);
   if(!a.disabled&&a.getAttribute('aria-disabled')!=='true'&&style(a).pointerEvents!=='none'){
    hitChecked++;
    if(!hit(a))errors.push('Control blocked at pointer hit-test '+id(a));
   }
  }
  if(footerBefore){
   scroller.scrollTop=scroller.scrollHeight;
   const after=rect(footer);
   if(Math.abs(after.top-footerBefore.top)>2||overlap(rect(scroller),after))errors.push('Scrolling content moves or covers the pagination footer');
  }
 }finally{for(const [n,x,y] of saved){n.scrollLeft=x;n.scrollTop=y;}}
 for(const name of names)errors.push('Visible control overlap '+name);
 if(route==='conversations'&&pane.querySelectorAll('.alec-history article').length!==2)errors.push('Missing rendered conversation fixture');
 return {controls:controls.length,reachable,hitChecked,clippedPairs:[...clippedPairs].sort(),scrollHeight:scroller.scrollHeight,clientHeight:scroller.clientHeight,errors:[...new Set(errors)]};
}
