// Structural check of the actual migrated native code, not an OS keypress simulation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const root=process.argv[2];
if(!root)throw Error('Pass prepared upstream directory');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const side=read('showcase/tauri/sidecar/sidekick.mjs');
const host=read('showcase/roamies/host.js');
const shell=read('showcase/tauri/src-tauri/src/main.rs');
const panel=read('showcase/panel/panel.js');
assert.match(shell,/tap\.step\(chord, mods_down\(\), other_input_down/);
assert.match(shell,/"type": "write_tap"/);
assert.match(side,/m\.type === 'write_tap'\) onWriteTap\(\)/);
assert.match(side,/if \(barAsk\) barAsk\.abort\(\);\s*else typeToAsk\(\{ interrupt: true \}\)/);
assert.match(side,/else if\(!alecLiveTyped\(typed\)\)/);
assert.match(side,/if\(alecLiveLocked\)return alecLiveArea\(\)/);
assert.match(host,/alecNativeLiveSession&&!ask/);
assert.match(panel,/Repor Ctrl\+Shift/);
assert.match(side,/saveKeys\(\{\.\.\.keys\(\),write:pair\}\)/);
assert.match(side,/alecLiveActions=createDirectLiveActions\(\{core,context,authorize:authorized/);
assert.match(side,/createLiveAgentBridge\(\{agents:alecNativeAgents/);
assert.match(side,/function alecSharedTools\(\)/);
assert.match(side,/alecExtensionPermission\('Captar uma fotografia da webcam'/);
assert.match(shell,/alec_native_live_camera_result/);
assert.match(side,/alecLiveCameraPending/);
assert.match(side,/createLiveTranscript\(\{commit:alecLiveRecord\}\)/);
console.log('ALEC Live native wiring and hotkey routing structural assertions passed');

assert.match(side,/async function alecStartLive\(withActions,wakeText=''\)\{\s*if\(withActions!==true\)/);
assert.doesNotMatch(side,/alecStartLive\(\s*\)/);
assert.match(side,/createResilientLiveSession\(\{[^\n]+requireActions:true,actions:alecLiveActions/);
assert.match(side,/if\(m\.alecLocalPanel===true&&!alecContext\.getStore\(\)\)void alecStartLive\(true\)/);
assert.match(panel,/btn\('Activar Live',alecToggleLive/);
assert.match(side,/config\.alecLiveConsent=true;saveConfig\(\)/);
assert.match(panel,/focus\(\{preventScroll:true\}\)/);
assert.match(panel,/id:'alec-home-live'[^\n]+click:alecToggleLive/);
assert.match(panel,/ask,mic,live,state\.busy/);
assert.match(shell,/fn sidecar_send[\s\S]+?t=="voice_wake_live" \|\| t\.starts_with\("voice_activation_"\)[^\n]+\{ return; \}/);
assert.match(shell,/ALEC_LIVE_SESSION\.lock\(\)\.unwrap\(\)\.as_deref\(\)!=session/);
assert.match(read('showcase/tauri/src-tauri/src/voice.rs'),/Some\("live_voice_stop"\)[\s\S]+?"voice_activation_stop"/);
assert.match(shell,/Some\("alec_live_wake_preference"\)\s*\{\s*if window\.label\(\) != PANEL_LABEL/);
assert.match(read('showcase/tauri/src-tauri/src/voice.rs'),/Some\("wake_live"\)[\s\S]+?"type": "voice_wake_live"/);
assert.match(side,/if\(config\.alecWakeLive===true&&config\.voice&&config\.wakeWord&&WAKE_OK&&voiceReady\(\)&&!alecContext\.getStore\(\)\)/);
assert.doesNotMatch(panel,/btn\('Live \+ tarefas'/);
assert.doesNotMatch(panel,/\?\s*'alec_live_stop'\s*:\s*'alec_live_start'/);
console.log('Local panel and opt-in native wake route to the same authorised Live session.');

assert.match(side,/tools: textChat \? \[\] : alecSharedTools\(\)/);

assert.match(side,/async function alecRunUnifiedGoal\(goal,signal\)/);
assert.match(side,/await prompt\(goal,null,'',false,null,false\)/);
assert.match(side,/for await \(const e of agentEvents\(agent\.prompt\(content\)\)\)/);
assert.match(side,/if\(alecUnifiedOutput\(msg\)\)return/);
assert.match(side,/const voice = alecUnifiedTask \? null : VOICE_ON/);
assert.match(side,/const core=createLiveCore\(\{registry:alecSharedTools,nativePolicy:true/);
assert.doesNotMatch(side,/alecLiveActions=createUnifiedLiveActions/);
assert.match(side,/model:'gemini-3\.8-live',requireActions:true/);
assert.doesNotMatch(side,/alecLiveActions=createLiveActions/);
console.log('Desktop Live selects direct native tools; the previous goal adapter remains a regression fixture, not the active route.');

assert.match(side,/alecLiveTurnEnded=true/);
assert.match(side,/alecLiveState!=='ready'\?'think':alecLivePlayback/);
assert.match(read('showcase/tauri/sidecar/tools.mjs'),/const spoken = voicedCaptions.filter\(Boolean\)/);
console.log('Live Experience: real renderer state and native voiced-caption wiring present.');

const start=panel.indexOf('  let alecPanelStateKey=');
const end=panel.indexOf("  send({ type: 'alec_ui_diag',stage:'panel-script-ready' });",start);
assert.ok(start>=0&&end>start,'Panel state receiver found');
const events=new Map(),frames=[],renders=[];
const context=vm.createContext({
 window:{addEventListener:(name,fn)=>events.set(name,fn)},
 document:{addEventListener:(name,fn)=>events.set(name,fn)},
 state:null,tab:'home',
 requestAnimationFrame:fn=>frames.push(fn),
 render:()=>renders.push('render'),show:target=>renders.push(target)
});
vm.runInContext(panel.slice(start,end),context);
const sendState=(counter,tab)=>context.window.__panel({kind:'state',state:{counter,tab}});
sendState(1);
sendState(1);
assert.deepEqual(renders,['render']);
assert.equal(frames.length,0);
events.get('pointerdown')({pointerId:1,target:{closest:()=>true}});
sendState(2);
sendState(3,'settings');
assert.equal(frames.length,0);
events.get('pointerup')({pointerId:1});
assert.equal(frames.length,1);
frames.shift()();
assert.deepEqual(renders,['render','settings']);
assert.equal(context.state.counter,3);
console.log('Panel coalesces state updates and preserves active pointer gestures.');
