// Adapt the pinned upstream gyroscope, retaining ALEC's paint(ctx,x,y,r,state) contract.
// Source attribution: KenKaiii/Roamies v0.1.64, AGPL-3.0-only. Keep upstream notices.
import vm from 'node:vm';
export function buildVioletGyroscope(upstream){
 const start=upstream.indexOf('  function gyro(c, x, y, radius, st, pen = false) {');
 const end=upstream.indexOf('  const TAU = Math.PI * 2;',start);
 if(start<0||end<0||upstream.indexOf('  function gyro(',start+1)!==-1)throw Error('upstream_gyro_anchor_changed');
 let gyro=upstream.slice(start,end);
 const once=(a,b)=>{if(gyro.split(a).length!==2)throw Error('upstream_gyro_anchor_changed: '+a);gyro=gyro.replace(a,()=>b);};
 once("mint='#78ffe2',teal='#28c4b8',ice='#e6fffa',dark='#061618',deep='#0e5c60'","mint='#b68aff',teal='#9154e6',ice='#f3e6ff',dark='#57318b',deep='#7545bd'");
 // Remove the opaque backing circle and central dark disk. Keep depth strokes,
 // luminous ring segments and nucleus, on the existing transparent overlay.
 once('c.rotate(axis);dot(0,0,rad*.98,dark);glow(0,0,rad,rad,.46,deep);','c.rotate(axis);glow(0,0,rad,rad,.13,deep);');
 once('dot(0,0,heart*1.18,dark);glow(0,0,heart*1.25,heart*1.25,.72);','glow(0,0,heart*1.25,heart*1.25,.36);');
 const source=`/* Roamies v0.1.64 gyroscope adapted for ALEC — AGPL-3.0-only. */
(() => {
 const root=window.Roamie=window.Roamie||{},TAU=Math.PI*2;
 ${gyro}
 function paint(ctx,cx,cy,r,st={}){
  if(!ctx||!Number.isFinite(r)||r<1)return;
  const reduced=st.reduced===true,t=reduced?0:Number.isFinite(st.t)?st.t:0;
  const mode=['idle','listen','talk','think','execute','error'].includes(st.mode)?st.mode:'idle';
  const voice=mode==='listen'||mode==='talk'?Math.max(0,Math.min(1,Number(st.level)||0)):.14;
  const spin=reduced?0:t*(mode==='think'||mode==='execute'?3.5:1.04);
  gyro(ctx,cx,cy,r,{reduced,t,spin,voice,heard:voice,mode:mode==='execute'?'think':mode,look:[0,0],happy:0},false);
 }
 const original=root.alecOrb;
 root.alecOrb=Object.freeze({...(original||{}),revision:'ALEC_ORB_GYROSCOPE_V064',paint});
})();\n`;
 new vm.Script(source);
 return source;
}
export function verifyVioletGyroscope(source){
 const window={Roamie:{alecOrb:{preserved:true}}};
 vm.runInNewContext(source,{window});
 const orb=window.Roamie.alecOrb;
 if(orb.revision!=='ALEC_ORB_GYROSCOPE_V064'||orb.preserved!==true)throw Error('orb_contract_invalid');
 function capture(mode,t,level,reduced){
  const ops=[];let depth=0;
  const record=(n)=>(...args)=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('orb_nonfinite');ops.push([n,...args]);};
  const ctx={save(){depth++},restore(){depth--},createRadialGradient(...args){record('gradient')(...args);return {addColorStop:record('stop')}}};
  for(const name of ['beginPath','arc','ellipse','translate','rotate','scale','fill','fillRect','moveTo','lineTo','stroke'])ctx[name]=record(name);
  const proxy=new Proxy(ctx,{set(o,k,v){if(k==='fillStyle'||k==='strokeStyle')ops.push([k,typeof v==='string'?v:'gradient']);o[k]=v;return true;}});
  orb.paint(proxy,60,60,40,{mode,t,level,reduced});
  if(depth!==0||ops.length<100)throw Error('orb_render_invalid');
  if(ops.some(o=>['fillStyle','strokeStyle'].includes(o[0])&&/^#(?:000(?:000)?|061618)$/i.test(o[1])))throw Error('orb_dark_background');
  return JSON.stringify(ops);
 }
 for(const mode of ['idle','listen','talk','think','execute','error'])capture(mode,1,.5,false);
 if(capture('idle',0,0,false)===capture('idle',1,0,false)||capture('talk',0,0,false)===capture('talk',0,1,false)||capture('idle',0,0,true)!==capture('idle',1,0,true))throw Error('orb_reactivity_invalid');
 return {renderer:orb.revision,transparentBacking:true,modes:6,reducedMotion:true,voiceReactive:true};
}
