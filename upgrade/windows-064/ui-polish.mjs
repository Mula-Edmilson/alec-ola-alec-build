// Applied to the pinned, migrated native source after native-acceptance.mjs.
// Fail closed if a source anchor changes; do not silently patch a different core.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
const [root, receipt] = process.argv.slice(2);
if (!root || !receipt) throw Error('Usage: ui-polish.mjs <upstream> <receipt>');
const here=path.dirname(fileURLToPath(import.meta.url));
const files = new Map();
function get(file) {
  if(!files.has(file)) { const raw=fs.readFileSync(path.join(root,file),'utf8'); files.set(file,raw.replaceAll('\r\n','\n')); }
  return files.get(file);
}
function replace(file,from,to) {
  const s=get(file);if(s.split(from).length!==2)throw Error('Expected one anchor in '+file+': '+from.slice(0,140));
  files.set(file,s.replace(from,to));
}
function append(file,s){files.set(file,get(file)+'\n'+s+'\n');}
const jarvis='showcase/roamies/jarvis.js', panel='showcase/panel/panel.js', host='showcase/roamies/host.js', dither='showcase/roamies/10-dither.js', sidekick='showcase/tauri/sidecar/sidekick.mjs';
const normalization=`function normalizeOrbAppearance(value){
  const style=value?.style==='gyro'?'gyro':'original';
  const color=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)?c.toLowerCase():'auto';
  return {style,colors:{original:color(value?.colors?.original),gyro:color(value?.colors?.gyro)}};
}`;
replace(jarvis,"root.alecOrb={revision:'ALEC_ORB_EVOLUTION_V1',paint};","root.alecOrb={revision:'ALEC_ORB_EVOLUTION_V1',paint};\n  root.alecOriginalOrb=root.alecOrb;");
replace(jarvis,"const rgba=(c,a)=>'rgba('+c+','+clamp(a,0,1)+')';","const rgba=(c,a)=>'rgba('+(st.tintRGB&&mode!=='error'?st.tintRGB(c):c)+','+clamp(a,0,1)+')';");
replace(jarvis,"const mint='#b68aff',teal='#9154e6',ice='#f3e6ff',dark='#57318b',deep='#7545bd',tau=TAU;","const [mint,teal,ice,dark,deep]=st.palette||['#b68aff','#9154e6','#f3e6ff','#57318b','#7545bd'],tau=TAU;");
replace(jarvis,"look:[0,0],happy:0},false);","look:[0,0],happy:0,palette:st.palette},false);");
append(jarvis,`(() => {
  const root=window.Roamie, original=root.alecOriginalOrb, gyro=root.alecOrb;
  if(original?.revision!=='ALEC_ORB_EVOLUTION_V1'||gyro?.revision!=='ALEC_ORB_GYROSCOPE_V064')throw Error('Missing ALEC orbital renderer');
  ${normalization}
  let active=normalizeOrbAppearance();
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  const mix=(c,other,w)=>c.map((x,i)=>Math.round(x*(1-w)+other[i]*w));
  const hex=c=>'#'+c.map(x=>x.toString(16).padStart(2,'0')).join('');
  root.alecOrb=Object.freeze({
    revision:'ALEC_ORB_DUAL_V1',
    variants:Object.freeze({original:original.revision,gyro:gyro.revision}),
    appearance:()=>normalizeOrbAppearance(active),
    setAppearance:value=>{active=normalizeOrbAppearance(value);},
    paint(ctx,x,y,r,st={}){
      const a=st.appearance?normalizeOrbAppearance(st.appearance):active;
      const color=a.colors[a.style];
      const renderer=a.style==='gyro'?gyro:original;
      if(color==='auto'||st.mode==='error')return renderer.paint(ctx,x,y,r,st);
      const c=rgb(color), white=[255,255,255], black=[0,0,0];
      const tintRGB=input=>{
        const old=input.split(',').map(Number);
        if(old.length!==3||old.some(n=>!Number.isFinite(n)))return input;
        const saturation=Math.max(...old)-Math.min(...old);
        const lift=saturation<30?.78:Math.min(.55,Math.min(...old)/255*.5);
        return mix(c,white,lift).join(',');
      };
      return renderer.paint(ctx,x,y,r,{...st,tintRGB,palette:[hex(mix(c,white,.32)),hex(c),hex(mix(c,white,.82)),hex(mix(c,black,.58)),hex(mix(c,black,.28))]});
    }
  });
})();`);
replace(sidekick,"const SIZES = [['default', 'Default'], ['small', 'Small'], ...(POINTER_OK ? [['cursor', 'Cursor']] : [])];",normalization+"\nconst SIZES = [['small', 'Pequeno'], ['default', 'Normal'], ['large', 'Grande'], ['xl', 'Extra grande'], ...(POINTER_OK ? [['cursor', 'Cursor']] : [])];");
replace(sidekick,"look: config.look ?? 'classic', looks: LOOKS.filter", "alecOrbAppearance:normalizeOrbAppearance(config.alecOrbAppearance),\n    look: config.look ?? 'classic', looks: LOOKS.filter");
replace(sidekick,"else if (id.startsWith('look:')) setLook(id.slice(5));",`else if(id.startsWith('look:orb-style:')||id.startsWith('look:orb-color:')){
    const a=normalizeOrbAppearance(config.alecOrbAppearance), value=id.slice(id.lastIndexOf(':')+1);
    if(id.startsWith('look:orb-style:')){if(!['original','gyro'].includes(value))return;a.style=value;}
    else{if(value!=='auto'&&!/^#[0-9a-f]{6}$/i.test(value))return;a.colors[a.style]=value.toLowerCase();}
    config.alecOrbAppearance=normalizeOrbAppearance(a);saveConfig();
    ui({kind:'alec_orb_appearance',appearance:config.alecOrbAppearance});menu();
  }
  else if (id.startsWith('look:')) setLook(id.slice(5));`);
replace(sidekick,"ui({ kind: 'look', look: config.look ?? 'classic' });","ui({ kind: 'look', look: config.look ?? 'classic' });\n    ui({kind:'alec_orb_appearance',appearance:normalizeOrbAppearance(config.alecOrbAppearance)});");
replace(host,"if (m.kind === 'size') {","if (m.kind === 'alec_orb_appearance') { Roamie.alecOrb?.setAppearance(m.appearance); return; }\n    if (m.kind === 'size') {");
replace(dither,"['small', 'cursor'].includes(f)","['small', 'cursor', 'large', 'xl'].includes(f)");
replace(dither,"R = vector ? (form === 'cursor' ? 13 : form === 'small' ? 22 : 44) : form === 'cursor' ? 26 : clamp(S * 0.15, 28, look==='jarvis'?72:140) * (form === 'small' ? 0.5 : 1);", "const scale=({small:.5,large:1.5,xl:2})[form]||1;\n          R = vector ? (form === 'cursor' ? 13 : 44*scale) : form === 'cursor' ? 26 : clamp(S * 0.15, 28, look==='jarvis'?72:140)*scale;\n          if(form==='large'||form==='xl')R=Math.min(R,Math.max(28,Math.min(env.w,env.h)/5));");
replace(panel,"  function appearancePage() {",`  ${normalization}
  function orbCards(a){
    const cards=el('div',{className:'alec-orb-choices',role:'radiogroup','aria-label':'Modelo do Orb'});
    for(const [id,label,desc] of [['original','Orb original','Esfera de plasma'],['gyro','Orb giroscópico','Anéis e partículas']]){
      const canvas=el('canvas',{width:180,height:180,'aria-hidden':'true'});
      const b=el('button',{type:'button',className:'alec-orb-choice',role:'radio','aria-checked':String(a.style===id),'data-k':'orb-'+id,on:{click:()=>act('look:orb-style:'+id)}},canvas,el('strong',{textContent:label}),el('small',{textContent:desc}));
      cards.append(b);
      requestAnimationFrame(()=>{if(!canvas.isConnected)return;const ctx=canvas.getContext?.('2d');if(ctx)window.Roamie?.alecOrb?.paint(ctx,90,90,58,{mode:'idle',t:1,reduced:true,appearance:{...a,style:id}});});
    }
    return cards;
  }
  function appearancePage() {`);
replace(panel,"updateAfter(active.parentElement, composer.querySelector('.quick'));","updateAfter(active.parentElement);");
replace(panel,"const mac = state.os === 'mac', disabled = state.busy || !!pending;","const disabled = state.busy || !!pending;");
replace(panel,`    const quick = (name, label, id = name, away = true, off = false) =>
      el('button', { type: 'button', 'data-k': id, disabled: off, on: { click: () => act(id, away) } }, icon(name), label);
`,'');
replace(panel,"title:'Mostrar lista',className:'alec-tool-btn'","title:'Mostrar lista','data-k':'list',className:'alec-tool-btn'");
replace(panel,"title:'Seleccionar área do ecrã',className:'alec-tool-btn'","title:'Seleccionar área do ecrã','data-k':'snap',className:'alec-tool-btn'");
replace(panel,"title:'Nova conversa',className:'alec-tool-btn'","title:'Nova conversa','data-k':'new',className:'alec-tool-btn'");
replace(panel,"title:'Mostrar ALEC',className:'alec-tool-btn'","title:'Mostrar ALEC','data-k':'show',className:'alec-tool-btn'");
const oldPage=`    const tabs = [['look', 'Personagem'], ['size', 'Tamanho']], t = pageTab('appearance', tabs);
    const head = el('div', { className: 'mhead' }, tabRow('Aparência', 'look-panel', tabs, t, (id) => { ui.tabs.appearance = id; }));
    return [head, tabPanel('look-panel', t, t === 'look'
      ? group(null, 'Cada personagem tem nome e voz próprios.', null, lookTiles())
      : group(null, 'Tamanho do assistente no ecrã.', null, picks('Tamanho', state.sizes.map(([id,label])=>[id,({default:'Normal',small:'Pequeno',cursor:'Cursor'})[id]||label]), state.size, (x) => act(\`size:\${x}\`), 'size', SIZE_TIPS)))];`;
replace(panel,oldPage,`    const a=normalizeOrbAppearance(state.alecOrbAppearance);
    const defaultColor=a.style==='original'?'#64b9ff':'#b68aff';
    const current=a.colors[a.style];
    const picker=el('input',{type:'color',id:'alec-orb-color',value:current==='auto'?defaultColor:current,'aria-label':'Cor personalizada do Orb',on:{change:e=>act('look:orb-color:'+e.target.value)}});
    return [alecPageTitle('Aparência','Escolhe o Orb, a cor e o tamanho. As definições são guardadas no dispositivo.'),
      group('Modelo','O Orb original e o novo Orb mantêm as mesmas capacidades do ALEC.',null,orbCards(a)),
      group('Tamanho','Aplica-se ao painel e ao Orb flutuante.',null,picks('Tamanho',state.sizes.map(([id,label])=>[id,({default:'Normal',small:'Pequeno',large:'Grande',xl:'Extra grande',cursor:'Cursor'})[id]||label]),state.size,x=>act('size:'+x),'size',SIZE_TIPS)),
      group('Cor','Cada Orb conserva a sua própria cor.',null,
        el('div',{className:'alec-color-control'},el('label',{htmlFor:'alec-orb-color',textContent:'Cor personalizada'}),picker,el('span',{className:'alec-color-value',textContent:current==='auto'?'Original':current}),
          btn('Repor cor',()=>act('look:orb-color:auto'),{k:'orb-color-reset'})))];`);
replace(panel,"alecPanelStateKey=key;state=m.state;","alecPanelStateKey=key;state=m.state;\n      window.Roamie?.alecOrb?.setAppearance?.(state.alecOrbAppearance);\n      $('frame').dataset.orbSize=state.size||'default';");
replace(panel,"size: 'default', sizes: [['default', 'Normal'], ['small', 'Pequeno'], ['cursor', 'Cursor']],","alecOrbAppearance:normalizeOrbAppearance(), size: 'default', sizes: [['small', 'Pequeno'], ['default', 'Normal'], ['large','Grande'], ['xl','Extra grande'], ['cursor', 'Cursor']],");
replace(panel,"if (id.startsWith('look:')) { s.look = id.slice(5);","if(id.startsWith('look:orb-style:')||id.startsWith('look:orb-color:')){const a=normalizeOrbAppearance(s.alecOrbAppearance),v=id.slice(id.lastIndexOf(':')+1);if(id.startsWith('look:orb-style:'))a.style=v;else a.colors[a.style]=v;s.alecOrbAppearance=normalizeOrbAppearance(a);setTimeout(()=>window.__panel({kind:'state',state:s}),120);}\n      else if (id.startsWith('look:')) { s.look = id.slice(5);");
replace(panel,"settings:['gear','Definições','Personalizar o ALEC'],about:['info','Sobre','Versão do core']","settings:['gear','Definições','Personalizar o ALEC'],about:['info','Sobre','Versão do core'],\n    model:['spark','IA e modelos','Contas e modelos'],appearance:['eye','Aparência','Orbs, tamanho e cor'],\n    speaking:['mic','Voz','Síntese de voz'],listening:['mic','Escuta','Microfone e modo Live'],\n    shortcuts:['scan','Atalhos','Atalhos do teclado'],general:['gear','Geral','Preferências do sistema'],whatsnew:['clock','Novidades','Histórico de versões']");
replace(panel,"textContent: navi(t).textContent, selected: t === tab","textContent: alecMenuMeta[t]?.[1]||navi(t).textContent, selected: t === tab");
replace(panel,"el('span',{textContent:'Ask'})","el('span',{textContent:'Perguntar'})");
replace(panel,"state.snap?el('button',{type:'button',title:'Seleccionar área do ecrã'","(state.snap??state.os==='mac')?el('button',{type:'button',title:'Seleccionar área do ecrã'");
replace(panel,`icon('send'))),
        el('div', { className: 'quick' },
          (state.snap ?? mac) ? quick('snap', 'Ask about an area') : null,
          quick('list', 'Show list'),
          state.busy ? quick('stop', 'Stop', 'stop', false) : quick('plus', 'New chat', 'new', false, !state.canNew),
          mac ? null : quick('screen', \`Show \${state.name}\`, 'show'))),`,`icon('send')))),`);
replace(panel,"placeholder: state.busy ? state.status.text : \`Ask \${state.name}…\`, 'aria-label': \`Ask \${state.name}\`,","placeholder: state.busy ? state.status.text : \`Pergunta ao \${state.name}…\`, 'aria-label': \`Perguntar ao \${state.name}\`,");
replace(panel,"const a=capture(0,'idle',0),b=capture(2,'idle',0),d=capture(0,'talk',1);",`const a=capture(0,'idle',0),b=capture(2,'idle',0),d=capture(0,'talk',1);
    const samples=['original','gyro'].map(style=>{pc.clearRect(0,0,120,120);renderer.paint(pc,60,60,40,{mode:'talk',level:.6,t:1,appearance:{style,colors:{original:'auto',gyro:'auto'}}});return pc.getImageData(0,0,120,120).data;});
    let variantDifference=0;const variantLit=[0,0];
    for(let i=0;i<samples[0].length;i+=4){for(let k=0;k<2;k++)if(samples[k][i+3]>25)variantLit[k]++;if(Math.abs(samples[0][i+3]-samples[1][i+3])+Math.abs(samples[0][i+2]-samples[1][i+2])>15)variantDifference++;}
    const variantsVerified=variantLit.every(n=>n>100)&&variantDifference>100&&renderer.variants?.original==='ALEC_ORB_EVOLUTION_V1'&&renderer.variants?.gyro==='ALEC_ORB_GYROSCOPE_V064';
    if(!variantsVerified){diagnostic('orb-variants',{variantLit,variantDifference});return;}`);
replace(panel,"report:{navigationVerified:alecNavigationVerified,revision:","report:{variantsVerified,navigationVerified:alecNavigationVerified,revision:");
replace(sidekick,"const safe={navigationVerified:q.navigationVerified===true,revision:","const safe={variantsVerified:q.variantsVerified===true,navigationVerified:q.navigationVerified===true,revision:");
replace(sidekick,"safe.navigationVerified&&safe.revision==='ALEC_ORB_GYROSCOPE_V064'","safe.variantsVerified&&safe.navigationVerified&&safe.revision==='ALEC_ORB_DUAL_V1'");
const ask='showcase/roamies/ask-bar.js', notch='showcase/roamies/notch.js';
replace(ask,"document.head.appendChild(style);","style.textContent += \n    '.ab{--ink:#edf3ff;--ink-2:#b5c5da;--ink-3:#879bb8;--accent:#9abaff;--line-hi:#304762;--line-hot:#648bc2;border-radius:12px;clip-path:none;padding:1px}.ab-in{clip-path:none;border-radius:11px;background:#101b2b;align-items:flex-start;padding:9px 11px}.ab-mark{border-radius:50%}.ab-in .ab-text{font-family:Segoe UI,Roamies Arabic,sans-serif;font-size:13px}';\n  document.head.appendChild(style);");
replace(notch,"style.textContent = css;","style.textContent = css + \n    '.nc{font-family:Segoe UI,Roamies Arabic,sans-serif}.nc .nc-row,.nc.drop .nc-row{gap:8px;padding-inline:12px}.nc .nc-mark,.nc .nc-status{min-width:0;overflow:hidden;text-overflow:ellipsis}.nc .nc-content{overflow-wrap:anywhere;box-sizing:border-box}.nc .nc-content button{max-width:100%;white-space:normal;overflow-wrap:anywhere}';");
append('showcase/onboarding/onboarding.css',`
/* ALEC setup window: readable at narrow Windows zoom and long labels. */
.shell{grid-template-columns:minmax(140px,34%) minmax(0,1fr)}
.shell .panel{min-width:0;min-height:0;padding:24px 22px 18px 12px}
.shell .step{min-width:0;max-width:100%;overflow-x:hidden;overflow-wrap:anywhere}
.shell .row{min-width:0;max-width:100%;gap:8px;grid-template-columns:minmax(0,1fr) auto}
.shell .row p{white-space:normal;overflow-wrap:anywhere;text-overflow:clip}
.shell .row .btn{max-width:100%;white-space:normal}
.shell .nav,.shell .chords,.shell .kline{flex-wrap:wrap;min-width:0;gap:8px}
@media(max-width:520px){.shell{grid-template-columns:minmax(0,1fr)}.shell .stage{display:none}.shell .panel{padding:18px 14px}.shell .row{grid-template-columns:minmax(0,1fr)}}
`);
append('showcase/panel/alec-theme.css',fs.readFileSync(path.join(here,'ui-polish.css'),'utf8'));
for(const [f,s] of files) fs.writeFileSync(path.join(root,f),s);
fs.mkdirSync(path.dirname(receipt),{recursive:true});
fs.writeFileSync(receipt,JSON.stringify({revision:'ALEC_ORB_DUAL_V1',default:'original',routes:15,files:[...files].map(([file,s])=>({file,sha256:crypto.createHash('sha256').update(s).digest('hex')}))},null,2));
