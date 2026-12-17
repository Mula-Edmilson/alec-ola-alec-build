import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditPane} from './panel-geometry.mjs';

function fixture({collision=false,footerOverlap=false,blocked=false}={}){
 const make=(id,x,y,w,h,parent=null,opts={})=>{
  const n={id,dataset:{},tagName:'DIV',innerText:'label',textContent:id,children:[],parentElement:parent,scrollLeft:0,scrollTop:0,clientLeft:0,clientTop:0,clientWidth:w,clientHeight:h,scrollHeight:opts.scrollHeight??h,hidden:false,disabled:false,
   style:{overflowX:opts.clip?'hidden':'visible',overflowY:opts.clip?'auto':'visible',visibility:'visible',display:'block',opacity:'1',pointerEvents:'auto'},
   classList:{contains:s=>opts.className===s},
   getBoundingClientRect(){let dy=0;for(let p=this.parentElement;p;p=p.parentElement)dy+=p.scrollTop;return{left:x,right:x+w,top:y-dy,bottom:y-dy+h,width:w,height:h};},
   contains(q){for(let p=q;p;p=p.parentElement)if(p===this)return true;return false;},getAttribute:()=>null,closest:()=>null,
   scrollIntoView(){for(let p=this.parentElement;p;p=p.parentElement)if(p.style.overflowY==='auto'){const a=this.getBoundingClientRect(),b=p.getBoundingClientRect();p.scrollTop=Math.max(0,Math.min(p.scrollHeight-p.clientHeight,p.scrollTop+(a.top+a.bottom-b.top-b.bottom)/2));}},
  };if(parent)parent.children.push(n);return n;
 };
 const root=make('root',0,0,300,300),pane=make('pane-memory',0,0,300,300,root);
 const scroller=make('scrollport',0,0,300,footerOverlap?245:200,pane,{clip:true,scrollHeight:550});
 const footer=make('footer',0,210,300,50,pane,{className:'pfoot'});
 scroller.nextElementSibling=footer;
 const a=make('memory-add',10,218,100,30,scroller);
 const b=make('forget-all',10,218,100,30,footer);
 const controls=[a,b];
 if(collision)controls.push(make('another-field',20,222,100,30,scroller));
 pane.querySelector=s=>s==='.page-body'?scroller:null;pane.querySelectorAll=()=>controls;
 globalThis.innerWidth=300;globalThis.innerHeight=300;
 globalThis.getComputedStyle=n=>n.style;
 globalThis.document={querySelector:()=>pane,elementFromPoint(x,y){
  if(blocked)return root;
  for(const n of controls.slice().reverse()){const r=n.getBoundingClientRect();
   if(x<r.left||x>r.right||y<r.top||y>r.bottom)continue;
   if(scroller.contains(n)){const s=scroller.getBoundingClientRect();if(y<s.top||y>s.bottom)continue;}
   return n;
  }
  return root;
 }};
 return {pane,scroller,footer};
}
test('raw intersection of offscreen content and fixed footer is clipped, all controls reachable',()=>{
 const {scroller}=fixture();const report=auditPane('memory');
 assert.deepEqual(report.errors,[]);assert.equal(report.reachable,2);assert.equal(report.hitChecked,2);
 assert.ok(report.clippedPairs.includes('forget-all / memory-add'));assert.equal(scroller.scrollTop,0);
});
test('collision below the fold is caught after scrolling',()=>{
 fixture({collision:true});const report=auditPane('memory');
 assert.ok(report.errors.some(s=>s.includes('Visible control overlap another-field / memory-add')),JSON.stringify(report));
});
test('genuine scrollport/footer overlap fails',()=>{
 fixture({footerOverlap:true});const report=auditPane('memory');assert.ok(report.errors.includes('Scrollport overlaps fixed pagination footer'));
});
test('an element covered by a different layer fails pointer reachability',()=>{
 fixture({blocked:true});const report=auditPane('memory');assert.ok(report.errors.some(s=>s.includes('Control blocked at pointer hit-test')));
});
