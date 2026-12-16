import {createHash} from 'node:crypto';
const sig='ac5536532548facc,f7016128a8134adf,06b094607ff9e5bd,293caf3df93adbb6,041d01133145339f,8cc15b4dc2d67053,5dfcf5ac5825493f,22213d7a9858b6f0,1372bdef48c5fb77,4959c35661358241,cdafe120cc0a7562,96ce9dc32ddeeb43,6e14b1cf89786b48,4f062d926dc67dff,20aa719ca4e0cddc,93633b045328a7c1,6a427cdc185a436b,66c8e48e57130563,4f5d7d634f03ad67,b6e1fc2cbf962ae7,d232cbd6bb52a799,07cd38b547495738,e96e005e626dc7f5,1b83d5d1280afb9b,5104f4d1f5dbee16,2634f50fd97288cf,b04ef02a6427aaa7,b93594942c93e3d4,4158390c00f02d74,5b86b8a19a424902,0b7c0884b66404bb,7f919344020df19d,84ca29b3abccb1b4,1f70b1889081b5cd,a68301200e0066c1,3736f5e51f129581,8609370504b687b8,49f78d288f008d86,43c50f63bfdb1b1f,5e9d36a97530d3b2,9166805e701d4c53,353c8e5eb0a352a8,3c563dfbf8f13698,ae455108fa7ff1b7,ad26b11fc0129353,cd061e9bec75178b'.split(',');
const rep=(s,a,b)=>{if(s.split(a).length!==2)throw Error('panel_anchor:'+a.slice(0,90));return s.replace(a,()=>b);};
export function reconcilePanel(path,input){
 if(path!=='showcase/panel/panel.js')return null;
 let n=0,valid=true;
 let text=input.replace(/\r\n/g,'\n').replace(/^<<<<<<<[^\n]*\n(.*?)^\|\|\|\|\|\|\|[^\n]*\n(.*?)^=======\n(.*?)^>>>>>>>[^\n]*\n/gms,(all,o,b,t)=>{
  const i=n++;if(createHash('sha256').update([o,b,t].join('\0')).digest('hex').slice(0,16)!==sig[i]){valid=false;return all;}
  switch(i){
  case 0:case 2:case 8:case 9:case 10:case 14:case 15:case 16:case 17:case 20:case 21:case 23:case 25:case 26:case 30:case 31:case 32:case 33:case 37:case 42:return o;
  case 1:return rep(t.replaceAll('Roamies','ALEC'),'b.disabled = off;','b.disabled = off || !!state.busy;');
  case 3:return o+t;
  case 4:return rep(t,'      state.recentActivity === false ? null : recentList(),','      alecDashboard(),\n      state.recentActivity === false ? null : recentList(),');
  case 5:case 6:case 7:case 11:case 12:case 13:case 18:case 19:case 22:case 24:case 27:case 35:case 36:case 38:case 40:case 41:return t;
  case 28:return rep(o,"        v.autoListen && v.listenChoices ?", "        toggle('Conversação contínua', needs('Mantém a conversa normal por voz até uma despedida, Esc ou silêncio. Não utiliza o Gemini Live.'), v.liveVoice, () => act('livevoice'), 'livevoice'),\n        v.on && v.autoListen && v.listenChoices ?");
  case 29:return o+t.slice(t.indexOf('  const MOD_SYMBOL'));
  case 34:return o.slice(0,o.indexOf("      group('Sistema'"))+t;
  case 39:return o+t;
  case 43:return rep(o,'  alecApplyNavigation();',"  alecApplyNavigation();\n"+t.slice(0,t.indexOf('  for (const t of TABS) navi(t)')));
  case 44:return rep(o,'alecPanelStateKey=key;state=m.state;',"alecPanelStateKey=key;state=m.state;\n      if (m.state.mtab === 'facts' || m.state.mtab === 'commits') ui.mtab = m.state.mtab;");
  case 45:return o+t;
  default:valid=false;return all;
  }
 });
 if(!valid||n!==sig.length||/^(?:<<<<<<<|\|\|\|\|\|\|\||>>>>>>>)/m.test(text))return null;
 // The requested restored sidebar shows the original pages and all ALEC pages.
 text=rep(text,"const ALEC_TOP=['home','conversations','vision','memory','remote','abilities','settings','about'];", "const ALEC_TOP=['home','memory','abilities','model','appearance','speaking','listening','shortcuts','general','conversations','vision','remote','settings','about','whatsnew'];");
 text=rep(text,"if(!item){b.parentElement.hidden=true;continue;}","if(!item){b.parentElement.hidden=false;continue;}");
 text=rep(text,"const selected=ALEC_TOP.includes(tab)?tab:'settings';","const selected=ALEC_TOP.includes(tab)?tab:'home';");
 // Keep the native input composition and the original protection of all other forms.
 text=rep(text,"if (!typing && !focusKey && !animate && active?.tagName === 'INPUT' && active.closest('.pane'))", "if (!typing && !focusKey && !animate && ['INPUT','TEXTAREA','SELECT'].includes(active?.tagName) && active.closest('.pane'))");
 // Avoid assumptions about a pager on custom ALEC-only pages.
 text=rep(text,"const area = $('pane-' + tab).querySelector('.page-body');\n      area.scrollTop = area.scrollHeight > area.clientHeight ? area.querySelector('.pagebox').offsetTop : 0;", "const area = $('pane-' + tab).querySelector('.page-body');\n      if(area)area.scrollTop = area.scrollHeight > area.clientHeight ? (area.querySelector('.pagebox')?.offsetTop??0) : 0;");
 for(const required of ['model-picker','alecUniversalCard','alecDashboard()','alecMission','alecRemotePage','alecVisionPage','modelsForm','submitQuestion','alecFishReferenceField','voiceActivationCard','fishLongRows','alecApplyPanelState','alecCheckNativeNavigation','alec-nav-back'])if(!text.includes(required))throw Error('panel_hook_missing:'+required);
 return {text,rule:'reviewed_panel_46'};
}
