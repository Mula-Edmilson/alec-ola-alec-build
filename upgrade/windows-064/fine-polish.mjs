// Second acceptance adapter, applied strictly after the verified dual-Orb/UI adapter.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const [root,receipt]=process.argv.slice(2);
if(!root||!receipt)throw Error('Usage: fine-polish.mjs <upstream> <receipt>');
const here=path.dirname(fileURLToPath(import.meta.url)), files=new Map();
const get=f=>{if(!files.has(f))files.set(f,fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n'));return files.get(f);};
function replace(f,a,b){const s=get(f);if(s.split(a).length!==2)throw Error('Expected one anchor '+f+': '+a.slice(0,130));files.set(f,s.replace(a,b));}
const append=(f,s)=>files.set(f,get(f)+'\n'+s+'\n');
const dither='showcase/roamies/10-dither.js',agent='showcase/roamies/agent.js',notch='showcase/roamies/notch.js',panel='showcase/panel/panel.js',sidekick='showcase/tauri/sidecar/sidekick.mjs';
// One normalization rule for all user and temporary forms. The previous release only updated setForm,
// not morph(), which converted 'large' and 'xl' back to normal after releasing a tool.
replace(dither,"      let userForm = form;","      const normalizeForm=f=>['default','small','cursor','large','xl'].includes(f)?f:'default';\n      form=normalizeForm(form);\n      let userForm = form;");
replace(dither,"const f = ['small', 'cursor'].includes(to) ? to : 'default';","const f = normalizeForm(to);");
replace(dither,"        if (mo.instant) return;","        if (mo.instant) { swapForm(f); mo=null; res(); return; }");
replace(dither,"const swapForm = (f) => { form = f; if (lastEnv) self.resize(lastEnv); };","const swapForm = (f) => { form = normalizeForm(f); if (lastEnv) self.resize(lastEnv); };\n      const cancelMorph=()=>{if(mo){const resolve=mo.res;mo=null;resolve();}};\n      const restoreUserForm=()=>{cancelMorph();if(form!==userForm)swapForm(userForm);};");
replace(dither,"setForm(f) { userForm = ['small', 'cursor', 'large', 'xl'].includes(f) ? f : 'default'; if (!plug?.ghost?.()) swapForm(userForm); },","setForm(f) { userForm=normalizeForm(f); if (!plug?.ghost?.()) restoreUserForm(); },\n        restoreUserForm,");
replace(agent,"        if (pen.held) penRelease();\n        if (b) close(b);","        if (pen.held) penRelease(); k.restoreUserForm?.();\n        if (b) close(b);");
// kit is the creature adapter exposed to agentPlugin; expose restoration there as well.
replace(dither,"        morph: (to) => morph(to),","        morph: (to) => morph(to),\n        restoreUserForm: () => restoreUserForm(),");
// No valid saved preference is lost in the one-time migration either.
replace(sidekick,"if(!config.alecOrbV2){config.look='jarvis';config.size='default';config.alecOrbV2=true;}","if(!config.alecOrbV2){config.look='jarvis';if(!SIZES.some(([s])=>s===config.size))config.size='default';config.alecOrbV2=true;}");
// Rateable speech becomes a stable screen-space card. It does not hold permissions open or grant anything.
replace(agent,"      if (followHold(p)) fol.hold = now + 0.2;","      if (b?.rate && !b.closing) { fol.on=false; m.drive=null; return; }\n      if (followHold(p)) fol.hold = now + 0.2;");
replace(agent,"        b.rate = { labels: ['Yes', 'No'], hover: -1, sel: -1, down: -1, rects: [], said: '', onRate };\n        b.dwell = 0;","        if(b.rate)return false; // a duplicate done event must never re-arm a rated answer\n        b.rate = { labels: ['Yes', 'No'], hover: -1, sel: -1, down: -1, rects: [], said: '', onRate, lock:null };\n        // Show the complete answer before enabling the buttons; no growth or reflow while approaching them.\n        b.shown=b.text.length;b.wait=0;b.revealed.resolve();b.dwell=0;\n        fol.on=false;m.drive=null;m.vx=m.vy=0;m.mode='rest';m.rest=1;\n        station.moving=station.rush=false;station.flee=0;station.quietUntil=now+2;\n        if(!pinSpot){const previous=station.byCursor;setStation(m.x,m.y,previous);}\n        b.ax=m.x;b.ay=m.y;");
replace(agent,"    const rateW = (bb) => (bb.rate.said ? G.textW(bb.rate.said, HINT_F)\n      : G.textW(RATE_Q, HINT_F) + RATE_GAP + bb.rate.labels.reduce((s, l, i) => s + G.chipW(l) + (i ? CHOICE_GAP : 0), 0));","    const rateChipsW=bb=>bb.rate.labels.reduce((s,l,i)=>s+G.chipW(l)+(i?CHOICE_GAP:0),0);\n    const rateW=bb=>bb.rate.said?G.textW(bb.rate.said,HINT_F):bb.rateStack?Math.max(G.textW(RATE_Q,HINT_F),rateChipsW(bb)):G.textW(RATE_Q,HINT_F)+RATE_GAP+rateChipsW(bb);");
replace(agent,"    const footH = (bb) => (bb.input?.choices || bb.rate ? CHOICE_TOP + G.CHIP_H + 4 : hintH(bb));","    const footH = (bb) => (bb.input?.choices || bb.rate ? CHOICE_TOP + G.CHIP_H + 4 + (bb.rateStack&&!bb.rate?.said?HINT_H:0) : hintH(bb));");
replace(agent,"      const maxRows = bb.kind === 'thought' ? THINK_LINES : bb.expanded ? Math.max(MAX_LINES, Math.floor((H * 0.62) / (CH * t))) : MAX_LINES;","      let maxRows = bb.kind === 'thought' ? THINK_LINES : bb.expanded ? Math.max(MAX_LINES, Math.floor((H * 0.62) / (CH * t))) : MAX_LINES;\n      if(bb.rate){const room=bounds().b-bounds().t-2*(k.P*2+4)-2*padY(bb)-footH(bb);maxRows=Math.max(1,Math.min(maxRows,Math.floor(room/(CH*t))));}");
replace(agent,"      const inner = innerSize(bb);","      if(bb.rate){const S=bounds(),available=Math.max(90,S.r-S.l-2*(P*2+4)-2*padX(bb));\n        const cols=Math.max(4,Math.min(bb.expanded?72:MAX_COLS,Math.floor(available/colW(T()))));\n        bb.rateStack=G.textW(RATE_Q,HINT_F)+RATE_GAP+rateChipsW(bb)>available;\n        if(bb.ratingCols!==cols){bb.ratingCols=cols;bb.lines=wrap(bb.text,cols);}\n      }\n      const inner = innerSize(bb);");
replace(agent,"if (ch === bb.rate) { G.typed(ctx, RATE_Q, x, mid, HINT_F, G.DIM); x = f.x + f.w - padX(bb) - (rateW(bb) - G.textW(RATE_Q, HINT_F) - RATE_GAP); }","if (ch === bb.rate) { G.typed(ctx, RATE_Q, x, mid-(bb.rateStack?HINT_H:0), HINT_F, G.DIM); x = f.x + f.w - padX(bb) - rateChipsW(bb); }");
replace(agent,"      spring(bb.w, tw, sk, sc, dt); spring(bb.h, thh, sk, sc, dt);","      if(bb.rate&&!bb.closing){bb.w.x=tw;bb.h.x=thh;bb.w.v=bb.h.v=0;}\n      else {spring(bb.w, tw, sk, sc, dt); spring(bb.h, thh, sk, sc, dt);}");
replace(agent,"if (bb.ax == null || m.drive || Math.hypot(m.x - bb.ax, m.y - bb.ay) > k.R * 0.6)","if (bb.ax == null || (!bb.rate && (m.drive || Math.hypot(m.x - bb.ax, m.y - bb.ay) > k.R * 0.6)))");
replace(agent,"      if (!bb.side || bb.order !== order[0] || !fits(bb.side, P * 2)) {","      if (!bb.rate?.lock && (!bb.side || bb.order !== order[0] || !fits(bb.side, P * 2))) {");
replace(agent,"} else if (bb.side !== order[0] && fits(order[0], -P * 6)) bb.side = order[0];","} else if (!bb.rate?.lock && bb.side !== order[0] && fits(order[0], -P * 6)) bb.side = order[0];");
replace(agent,"      if (m.drive && bb.mx != null) {","      if (!bb.rate && m.drive && bb.mx != null) {");
replace(agent,"      spring(bb.x, clamp(tgt.x, L0, maxX), 70, 17, dt); spring(bb.y, clamp(tgt.y, T0, maxY), 70, 17, dt);","      if(bb.rate&&!bb.closing){\n        const lock=bb.rate.lock??={x:clamp(bb.x.x,L0,maxX),y:clamp(bb.y.x,T0,maxY)};\n        // Only actual work-area changes can re-clamp the position. Cursor and Orb movement cannot shift it.\n        bb.x.x=clamp(lock.x,L0,maxX);bb.y.x=clamp(lock.y,T0,maxY);bb.x.v=bb.y.v=0;\n      }else{spring(bb.x, clamp(tgt.x, L0, maxX), 70, 17, dt); spring(bb.y, clamp(tgt.y, T0, maxY), 70, 17, dt);}");
replace(agent,"const pop = clamp(bb.pop.x, 0, 1.08), beside","const pop = bb.rate&&!bb.closing ? 1 : clamp(bb.pop.x, 0, 1.08), beside");
replace(agent,"        if (!bb.hover && !bb.expanded && !R.voiceOut?.playing()) bb.dwell += dt;","        if (!bb.hover && !bb.expanded && !R.voiceOut?.playing() && !(bb.rate&&!bb.rate.said)) bb.dwell += dt;");
replace(agent,"if (bb.pop.x > 0.6 && !bb.closing) {","if ((bb.rate||bb.pop.x > 0.6) && !bb.closing) {");
replace(agent,"if (!pinSpot && !held && env.mouse && !pen.held && !station.byCursor) {","if (!b?.rate && !pinSpot && !held && env.mouse && !pen.held && !station.byCursor) {");
replace(agent,"          bb.x.x += dx; bb.y.x += dy; bb.tail.x.x += dx; bb.tail.y.x += dy;\n          if (bb.mx != null) { bb.mx += dx; bb.my += dy; }\n          if (bb.ax != null) { bb.ax += dx; bb.ay += dy; }","          if(!bb.rate){bb.x.x += dx; bb.y.x += dy;\n            if (bb.mx != null) { bb.mx += dx; bb.my += dy; }\n            if (bb.ax != null) { bb.ax += dx; bb.ay += dy; }\n          }\n          bb.tail.x.x += dx; bb.tail.y.x += dy;");
replace(agent,"          if (i >= 0) { rt.said = i ? 'Noted. Tell me what to fix.' : 'Thanks, noted.'; rt.rects = []; b.dwell = 0; k.S('tick'); rt.onRate?.(i === 0); return; }","          if (i >= 0) { rt.said = i ? 'Noted. Tell me what to fix.' : 'Thanks, noted.'; rt.rects = []; b.dwell = 0; k.S('tick'); const callback=rt.onRate;rt.onRate=null;callback?.(i === 0); return; }\n          // A near miss does not dismiss the unclassified answer. Scrolling and explicit expand still work.\n          if(!b.overflow&&!b.expanded)return;\n          rt.lock=null;");
replace(notch,"      else if (now - st.lingerAt > st.linger) close();","      else if (!st.rate && now - st.lingerAt > st.linger) close();");
// Actual conversation failure (recentList() is an Element, not an iterable). Keep empty states and activity.
replace(panel,"      ...recentList(),usageGroup()];","      recentList(),usageGroup()];");
// Preserve the previous pager contracts while defensively handling empty/missing footer, and keep its scroll
// independent from the content.
replace(panel,"    const footer = area.nextElementSibling, nav = footer.querySelector('.pager');","");
replace(panel,"    const key = box.dataset.pager, pin = Number(box.dataset.pin);","    const footer = area.nextElementSibling, nav = footer?.querySelector('.pager');\n    if(!footer||!nav)return;\n    const key = box.dataset.pager, pin = Number(box.dataset.pin);");
replace(panel,"    if (changed) { t.classList.remove('ping'); void t.offsetWidth; t.classList.add('ping'); }","    if (changed) { t.classList.remove('ping'); void t.offsetWidth; t.classList.add('ping'); if(t.getClientRects?.().length)t.scrollIntoView?.({block:'nearest',inline:'nearest'}); }");
replace(panel,"quitB.setAttribute('aria-label', 'Quit Roamies');","quitB.setAttribute('aria-label', 'Sair do ALEC');quitB.title='Sair do ALEC';");
replace(panel,"quitB.setAttribute('aria-label', 'Confirm: quit Roamies');","quitB.setAttribute('aria-label', 'Confirmar saída do ALEC');quitB.title='Confirmar saída do ALEC';");
replace(panel,"  let quitTimer = 0;","  quitB.title='Sair do ALEC';\n  let quitTimer = 0;");
replace(panel,"    if(q.has('alec-layout-test')){","    if(q.has('alec-layout-test'))s.alecConversation=[{role:'user',text:'Teste de apresentação da conversa.'},{role:'assistant',text:'Resposta de teste com texto comprido e referência sem espaços: '+('CAMINHO_DE_TESTE_'.repeat(24))+'\\nSegunda linha para verificar a quebra do texto.'}];\n    if(q.has('alec-layout-test')){");
append('showcase/panel/alec-theme.css',fs.readFileSync(path.join(here,'fine-polish.css'),'utf8'));
for(const [file,s] of files)fs.writeFileSync(path.join(root,file),s);
fs.mkdirSync(path.dirname(receipt),{recursive:true});
fs.writeFileSync(receipt,JSON.stringify({revision:'ALEC_FINE_POLISH_V1',base:'ce4a0166c20e201e2e842383b37a4a7c5c0af95a',files:[...files].map(([file,s])=>({file,sha256:crypto.createHash('sha256').update(s).digest('hex')}))},null,2));
