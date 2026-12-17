// Fast tests against the actual generated JS; no fake claim of native rendering.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const root=path.resolve(process.argv[2]||'upstream');
const read=f=>fs.readFileSync(path.join(root,'showcase',f),'utf8');
const window={Roamie:{}};
const js=read('roamies/jarvis.js');
vm.runInNewContext(js.slice(js.lastIndexOf('(() => {',js.indexOf('  const root = window.Roamie'))),{window});
const orb=window.Roamie.alecOrb;
assert.equal(orb.revision,'ALEC_ORB_DUAL_V1');
assert.equal(orb.variants.original,'ALEC_ORB_EVOLUTION_V1');
assert.equal(orb.variants.gyro,'ALEC_ORB_GYROSCOPE_V064');
assert.equal(orb.appearance().style,'original');
function draw(style,color,mode='idle',time=1){
 const log=[],gradient={addColorStop:(...x)=>log.push(['stop',...x])};
 const ctx=new Proxy({}, {get(_o,k){return k==='createRadialGradient'||k==='createLinearGradient'?()=>gradient:(...args)=>log.push([k,...args]);},set(o,k,v){log.push([k,v]);o[k]=v;return true;}});
 orb.paint(ctx,90,90,45,{t:time,mode,level:.7,reduced:false,appearance:{style,colors:{[style]:color}}});
 return JSON.stringify(log);
}
for(const style of ['original','gyro']){
 const base=draw(style,'auto'),red=draw(style,'#ff0000'),green=draw(style,'#00ff00');
 assert.ok(base.length>1000);
 assert.notEqual(base,red);assert.notEqual(red,green);
 assert.notEqual(base,draw(style,'auto','talk',2));
 assert.equal(draw(style,'invalid'),base);
}
assert.notEqual(draw('original','auto'),draw('gyro','auto'));
orb.setAppearance({style:'gyro',colors:{gyro:'#FF00AA',original:'#123456'}});
assert.equal(orb.appearance().colors.gyro,'#ff00aa');
assert.equal(orb.appearance().colors.original,'#123456');
orb.setAppearance({style:'bad',colors:{gyro:'bad'}});
assert.equal(orb.appearance().style,'original');assert.equal(orb.appearance().colors.gyro,'auto');
const sidekick=read('tauri/sidecar/sidekick.mjs'),panel=read('panel/panel.js'),dither=read('roamies/10-dither.js'),host=read('roamies/host.js');
assert.match(sidekick,/config\.alecOrbAppearance=normalizeOrbAppearance\(a\);saveConfig\(\)/);
assert.match(sidekick,/kind:'alec_orb_appearance',appearance:normalizeOrbAppearance\(config\.alecOrbAppearance\)/);
assert.match(sidekick,/\['large', 'Grande'\], \['xl', 'Extra grande'\]/);
assert.match(host,/alecOrb\?\.setAppearance\(m\.appearance\)/);
assert.match(dither,/small:\.5,large:1\.5,xl:2/);
assert.match(panel,/window\.Roamie\?\.alecOrb\?\.setAppearance/);
assert.match(panel,/variantsVerified,navigationVerified/);
assert.match(sidekick,/safe\.variantsVerified&&safe\.navigationVerified/);
console.log('Both renderers, individual colour validation, animation, persistence wiring and size wiring passed');
