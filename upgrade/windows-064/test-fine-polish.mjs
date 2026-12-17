// Execute the generated source's actual morph functions, with deterministic animation dependencies.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.join(process.argv[2]||'upstream','showcase');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const d=read('roamies/10-dither.js'),a=read('roamies/agent.js'),p=read('panel/panel.js');
function part(s,from,to){const i=s.indexOf(from),j=s.indexOf(to,i+from.length);assert.ok(i>=0&&j>i,from);return s.slice(i,j);}
const build=new Function('reduced',`
let form='default',userForm=form,mo=null,lastEnv={reduced},lastMorph='',pres={state:'shown'};
const MORPHS=['swirl','squash','jitter'],rand=(a,b)=>(a+b)/2,S=()=>{},sparks=()=>{},R=45,
sq={kick(){}},face={set(){}},self={resize(){}};
${part(d,'      const normalizeForm=', '      form=normalizeForm(form);')}
${part(d,'      const morphStep =', '      // { sx, sy')}
${part(d,'      const morph =', '      // A drawn look')}
${part(d,'      const swapForm =', '      const plug =')}
return {morph,step:morphStep,get form(){return form;},set(f,held=false){userForm=normalizeForm(f);if(!held)restoreUserForm();},restore:restoreUserForm,hide(){pres.state='hidden';}};
`);
for(const reduced of [false,true]){
 const k=build(reduced); const advance=()=>{for(let i=0;i<50;i++)k.step(.04);};
 for(const size of ['small','default','large','xl']){
  k.set(size);const take=k.morph('cursor');advance();await take;assert.equal(k.form,'cursor');
  const release=k.morph(size);advance();await release;assert.equal(k.form,size);
 }
 k.set('large');const take=k.morph('cursor');advance();await take;k.set('xl',true);
 const release=k.morph('xl');advance();await release;assert.equal(k.form,'xl');
 k.set('default');const stale=k.morph('large');k.set('xl');advance();await stale;assert.equal(k.form,'xl');
 const held=k.morph('cursor');advance();await held;k.restore();advance();assert.equal(k.form,'xl');
 k.hide();await k.morph('large');assert.equal(k.form,'large');await k.morph('xl');assert.equal(k.form,'xl');
}
// Run the actual geometry block and prove cursor-independent clamping and size changes.
const step=new Function('bb','L0','T0','maxX','maxY',`
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
${part(a,'      if(bb.rate&&!bb.closing){\n        const lock=', 'else{spring(bb.x') .trimEnd()}
return [bb.x.x,bb.y.x];
`);
// The literal extraction includes the opening branch and closing brace.
const b={rate:{lock:null},x:{x:120,v:4},y:{x:80,v:5},closing:false};
assert.deepEqual(step(b,10,10,600,400),[120,80]);
b.x.x=300;b.y.x=250;assert.deepEqual(step(b,10,10,600,400),[120,80]);
assert.deepEqual(step(b,10,10,90,60),[90,60]);
assert.match(a,/if\(b\.rate\)return false/);
assert.match(a,/rt\.onRate=null;callback\?\.\(i === 0\)/);
assert.match(p,/recentList\(\),usageGroup\(\)/);
assert.doesNotMatch(p,/\.\.\.recentList\(\)/);
console.log('Fine polish: 2 motion modes, all 4 sizes, cursor return, interruption, rating anchor and conversation source passed');
