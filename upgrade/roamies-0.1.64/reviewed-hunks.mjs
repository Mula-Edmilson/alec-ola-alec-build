// Exact conflict-hunk reconciliation, derived from run 49740522984.
// Each reviewed hunk is content-pinned; unexpected inputs remain unresolved.
// No broad ours/theirs checkout and no weakening of acceptance gates.
import {createHash} from 'node:crypto';
import {palette} from './reconcile.mjs';
const hash=(...parts)=>createHash('sha256').update(parts.join('\0')).digest('hex').slice(0,16);
const signatures={
 'showcase/tauri/sidecar/local.mjs':'a50625ec49ec672d,d3bf77263cce4d6b,565835ae23d78452',
 'showcase/tauri/src-tauri/Cargo.toml':'4d27be4de886209a,b4d6c3330df6484e,b4aa8fe13632442f',
 'showcase/tauri/src-tauri/Cargo.lock':'4d27be4de886209a',
 'showcase/tauri/sidecar/tools.mjs':'6ac36f545e294ab9,47a1bf366f7d17f2,13c45adf155e8ea8,4dbde758338c0942,23ad97931af8cebc',
 'showcase/tauri/src-tauri/src/voice.rs':'2f8e1fa6a95caa40',
 'showcase/tauri/sidecar/speaker.mjs':'a0b3fddf219c826d,039cb7659b5bf2d4,4f624df42ab01dc1,162c627650781830,9334171aff4132e5,ef7982eeeb78d650,ef0b718a22bb0fc9',
 'showcase/tauri/sidecar/package-lock.json':'ce7257b6391c06da',
 'showcase/tauri/sidecar/test/prompt.test.mjs':'4efbde086f3c9b7d',
 'showcase/roamies/notch.js':'82adedc655ca0403,a1ed3046a60f3020,b50a514dbb5d2e34',
 'showcase/roamies/10-dither.js':'35d1f3ec80eaad1a,087d6e3dd54eb1d5,c49b8441e706c964',
 'showcase/panel/panel.css':'f808e9a544729af8,3086f5e4feb2b05e,8ecc3e1f634c5dbd,454c2cd4089b7df9,35a855cc88f7d4da,113ddc8d2493e5f5,d6cd0a936f6060af,3e4a315dc37ff16a,8db03bee0a214023'
};
const replaceOnce=(s,a,b)=>{if(s.split(a).length!==2)throw Error('reviewed_hunk_anchor_changed: '+a.slice(0,80));return s.replace(a,()=>b);};
function resolve(path,i,o,b,t){
 if(path.endsWith('/local.mjs')){
  if(i===0)return o+t;
  if(i===1)return replaceOnce(t,'const usable = toolModels([{ ...p, models: merged }], windows), models = usable.filter((m) => m.supportsImages);','const usable = conversation ? alecChatModels([{ ...p, models: merged }], windows) : toolModels([{ ...p, models: merged }], windows), models = conversation ? usable : usable.filter(m => m.supportsImages);');
  return replaceOnce(o,'all: p.models.length','all: merged.length');
 }
 if(path.endsWith('/Cargo.toml'))return i===0?o:'sha2 = "=0.10.9"\n'+t;
 if(path.endsWith('/Cargo.lock'))return o;
 if(path.endsWith('/package-lock.json'))return replaceOnce(t,'"zod": "4.6.7"','"zod": "4.6.7",\n        "@modelcontextprotocol/server": "2.4.0",\n        "@modelcontextprotocol/node": "2.1.2"');
 if(path.endsWith('/tools.mjs')){
  if(i===0)return t; // Same function, with upstream explanatory comments.
  if(i===1){
   let s=replaceOnce(t,'{ timeout: 120_000, onLine }','{ timeout: 120_000, onLine, signal }');
   return replaceOnce(s,'    // The helper always ends','    if (signal?.aborted) throw new Error(\'cancelled\');\n    if (signal && r.err && !r.stdout.trim()) throw new Error(\'hands_helper_failed\');\n    // The helper always ends');
  }
  return o; // Preserve protected readPath and precise target/command contracts.
 }
 if(path.endsWith('/voice.rs')){
  // Upstream now routes through a pure Option-returning mapper. Preserve every
  // ALEC activation event, panel mic level and final timing field in that API.
  return [
   '        Some("state") => Some(json!({"type":"voice_state","state":msg.get("state"),"mode":msg.get("mode")})),',
   '        Some("live_voice_start") => Some(json!({"type":"voice_activation_start","text":msg.get("text")})),',
   '        Some("live_voice_stop") => Some(json!({"type":"voice_activation_stop","session":msg.get("session")})),',
   '        Some("live_voice_released") => Some(json!({"type":"voice_activation_released","session":msg.get("session")})),',
   '        Some("live_voice_probe") => Some(json!({"type":"voice_activation_probe_result","match":msg.get("match")})),',
   '        Some("wake_live") => Some(json!({"type":"voice_wake_live","text":msg.get("text")})),',
   '        Some("partial") => None,',
   '        Some("level") => Some(json!({"type":"alec_panel_mic_level","level":msg.get("v")})),',
   '        Some("final") => Some(json!({"type":"voice","text":msg.get("text"),"area":msg.get("area"),"ms":msg.get("ms"),"via":msg.get("via"),"turnId":msg.get("turnId"),"endpointMs":msg.get("endpointMs"),"finalQueueMs":msg.get("finalQueueMs")})),',
   '        Some("error") => renamed("voice_error"),',''
  ].join('\n');
 }
 if(path.endsWith('/speaker.mjs')){
  if(i===0)return t.trimEnd()+' alecSpeechOrigin(id);\n';
  if(i===1)return replaceOnce(t,'        mark(s); said.push(s);','        alecSay(id,s); mark(s); said.push(s);');
  if(i===2)return replaceOnce(t,'      tries++; onModel = m;\n      const mine = legs, base = legBase, gone = () => done || mine !== legs;','      const generation=++tries; onModel = m;\n      const mine = legs, base = legBase, gone = () => done || mine !== legs || generation!==tries;');
  if(i===6)return replaceOnce(t,'if (gone()) return;','if (gone() || legHeard) return;');
  return t;
 }
 if(path.endsWith('/prompt.test.mjs'))return o; // ALEC-specific manual is still authoritative.
 if(path.endsWith('/notch.js')){
  if(i<2)return palette(t);
  return replaceOnce(t,'    look?.body({ ctx: gctx }, center, center, center * .94, jst);',[
   '    if((st.look===\'jarvis\'||!st.look)&&R.alecOrb){',
   '      R.alecOrb.paint(gctx,center,center,center*.69,{t:jst.t,mode:jst.mode||\'idle\',level:playing?jst.voice:jst.heard,reduced:jst.reduced});',
   '    }else look?.body({ ctx: gctx }, center, center, center * .94, jst);'
  ].join('\n'));
 }
 if(path.endsWith('/10-dither.js')){
  if(i===0)return t.split('\n')[0]+'\n'+o;
  if(i===1)return replaceOnce(t,'clamp(S * 0.15, 28, 140)','clamp(S * 0.15, 28, look===\'jarvis\'?72:140)');
  return replaceOnce(o,'if (clear && pd','if (!vector && clear && pd');
 }
 if(path.endsWith('/panel.css'))return i===8?o+t:palette(t);
 throw Error('unreviewed_hunk');
}
export function reconcileReviewedHunks(path,input){
 const expected=signatures[path]?.split(',');if(!expected)return null;
 let n=0,valid=true;
 const text=input.replace(/\r\n/g,'\n').replace(/^<<<<<<<[^\n]*\n(.*?)^\|\|\|\|\|\|\|[^\n]*\n(.*?)^=======\n(.*?)^>>>>>>>[^\n]*\n/gms,(all,o,b,t)=>{
  const i=n++;if(hash(o,b,t)!==expected[i]){valid=false;return all;}
  return resolve(path,i,o,b,t);
 });
 if(!valid||n!==expected.length||/^(?:<<<<<<<|\|\|\|\|\|\|\||>>>>>>>)/m.test(text))return null;
 let final=text;
 if(path.endsWith('/10-dither.js')){
  // The new vector path must not also draw the original Jarvis underneath the
  // shared ALEC gyroscope. The existing final painter owns that body.
  final=replaceOnce(final,'            J.body({ctx}, 0, 0, R, jst);','            if (!(look===\'jarvis\' && window.Roamie.alecOrb)) J.body({ctx}, 0, 0, R, jst);');
 }
 if(path.endsWith('/notch.js')||path.endsWith('/panel.css'))final=palette(final);
 if(path.endsWith('/package-lock.json'))JSON.parse(final);
 return {text:final,rule:'reviewed_content_pinned_hunks_'+n};
}
