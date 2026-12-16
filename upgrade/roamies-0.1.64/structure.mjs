import {createHash} from 'node:crypto';
const signatures={
 'showcase/panel/index.html':'7eef42b5d8ee46f6,a96609b89101d12e,e8227c1c61c87dbc',
 'showcase/tauri/src-tauri/src/main.rs':'91e73b1fce723040,fcc595c3e818bd15,b10b786def257d71,1760ebd5e9b28404'
};
const replace=(s,a,b)=>{if(s.split(a).length!==2)throw Error('anchor_changed: '+a.slice(0,100));return s.replace(a,()=>b);};
export function reconcileStructure(path,input){
 const expected=signatures[path]?.split(',');if(!expected)return null;
 let n=0,valid=true;
 let text=input.replace(/\r\n/g,'\n').replace(/^<<<<<<<[^\n]*\n(.*?)^\|\|\|\|\|\|\|[^\n]*\n(.*?)^=======\n(.*?)^>>>>>>>[^\n]*\n/gms,(all,o,b,t)=>{
  const i=n++;if(createHash('sha256').update([o,b,t].join('\0')).digest('hex').slice(0,16)!==expected[i]){valid=false;return all;}
  if(path.endsWith('index.html')){
   if(i===0)return t.replace('Roamies</h1>','ALEC</h1>').replace('<h1 id="title">ALEC</h1>','<div class="who"><span class="led" id="led" aria-hidden="true"></span><h1 id="title">ALEC</h1><span class="ver" id="ver"></span></div>').replace('Default chat model','Modelo de conversa').replace('Sign in on Model','Ligar conta');
   if(i===1)return '<p class="by sr-only" id="by">PERSONAL INTELLIGENCE</p>\n';
   const custom=o.split('\n').filter(l=>/id="nav-(conversations|vision|remote|settings)"/.test(l)).join('\n');
   return t.replace('class="navi"','class="px navi"').replaceAll('class="navi"','class="px navi"')+custom+'\n';
  }
  if(i===0)return t;
  if(i===1)return o;
  if(i===2)return t.replace('.min(aw - 2.0 * margin)','.min((aw - 2.0 * margin).max(240.0))');
  return replace(o,'panel_hide, alec_orb_open, esc_watch','panel_hide, panel_scale, alec_orb_open, esc_watch');
 });
 if(!valid||n!==expected.length||/^(?:<<<<<<<|\|\|\|\|\|\|\||>>>>>>>)/m.test(text))return null;
 if(path.endsWith('index.html')){
  text=replace(text,'  <button type="button" id="head-close"','  <button class="link alec-window-tool" type="button" id="alec-nav-back" aria-label="Voltar" title="Voltar" disabled>←</button>\n  <button class="link alec-window-tool" type="button" id="alec-sidebar-toggle" aria-label="Menu de navegação" title="Menu de navegação" aria-expanded="false">☰</button>\n  <button type="button" id="head-close"');
  text=text.replace('aria-label="Quit Roamies"','aria-label="Sair do ALEC"').replace('>Quit</span>','>Sair</span>').replace('>Confirm</span>','>Confirmar</span>');
  const ids=[...text.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);if(new Set(ids).size!==ids.length)throw Error('duplicate_panel_id');
  for(const id of ['head-model','model-picker','model-name','status-text','head-accounts','head-quit','alec-nav-back','alec-sidebar-toggle','nav-conversations','nav-vision','nav-remote','nav-settings','pane-conversations','pane-vision','pane-remote','pane-settings'])if(!ids.includes(id))throw Error('missing_panel_hook:'+id);
 }else{
  text=replace(text,'            if alec_folder_picker_owns_focus() { return; }','            if alec_folder_picker_owns_focus() { return; }\n            #[cfg(target_os = "linux")]\n            if linux::panel_dropdown_open(&app2) { return; }');
  for(const id of ['fn create_alec_panel','fn panel_scale','fn alec_orb_open','alec_pick_folders','alec_native_live_send','PANEL_FROM.lock()'])if(!text.includes(id))throw Error('native_hook_missing:'+id);
 }
 return {text,rule:'reviewed_structure_'+n};
}
