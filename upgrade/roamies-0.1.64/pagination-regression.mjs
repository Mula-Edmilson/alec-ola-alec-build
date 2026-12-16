// Exercise the actual generated fit and duplicate-state receiver branches,
// in a small DOM geometry fixture. The full panel DOM regression remains mandatory.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(process.argv[2],'utf8').replaceAll('\r\n','\n');
const a=source.indexOf('  const alecPageMeasurements = new WeakMap();');
const b=source.indexOf('  // ---------------------------------------------------------------- Memory',a);
const c=source.indexOf('      if(!first&&key===alecPanelStateKey&&(!target||target===tab)){');
const d=source.indexOf('      alecPanelStateKey=key;state=m.state;',c);
assert.ok(a>=0&&b>a&&c>=0&&d>c);
const rows=[50,120,50].map((height,index,heights)=>({offsetHeight:height,offsetTop:heights.slice(0,index).reduce((sum,x)=>sum+x,0)}));
const list={children:rows,replaceChildren(...items){this.children=items},getAttribute(){return 'facts'}};
const box={dataset:{pager:'facts',pin:'-1'},offsetTop:0,querySelector(){return list}};
const nav={replaceWith(){},remove(){}};
const area={clientWidth:300,clientHeight:205,querySelector(){return box},nextElementSibling:{querySelector(sel){return sel==='.pager'?nav:{childElementCount:1}},remove(){}}};
const ui={pg:{}};
let renders=0;
const ctx={ui,tab:'memory',$:()=>({querySelector:()=>area}),pager:()=>nav,first:false,key:'same',alecPanelStateKey:'same',target:null,deferredPanelState:false,alecApplyPanelState:()=>renders++};
vm.createContext(ctx);
vm.runInContext(source.slice(a,b)+'\nfunction sameState(){'+source.slice(c,d)+'}\nfit();',ctx);
assert.equal(list.children.length,2);
vm.runInContext('sameState()',ctx);assert.equal(renders,0);
area.clientHeight=110;
vm.runInContext('sameState()',ctx);assert.equal(renders,1);assert.equal(ctx.deferredPanelState,true);
// The full render reconstructs all rows before fit; simulate its DOM lifecycle.
list.children=rows;
vm.runInContext('fit()',ctx);assert.equal(list.children.length,1);
vm.runInContext('sameState()',ctx);assert.equal(renders,1);
area.clientWidth=280;
vm.runInContext('sameState()',ctx);assert.equal(renders,2);
console.log('PASS: actual generated fit and state deduplication, 205 -> 110px, 2 -> 1 rows, width changes, unchanged geometry no redraw');
