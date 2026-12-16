// Changes derived from the actual failures of run 49762021661.
// All original test files remain in the full inventory. Adapt test fixtures,
// not production permission checks; fail closed if a reviewed anchor changes.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
export const patches=[
  {
    "path": "showcase/tauri/sidecar/test/prefix-fixture.mjs",
    "from": "import { leanTools } from '../lean.mjs';",
    "to": "import { leanTools } from '../lean.mjs';\nimport { createReliableRegistry } from '../alec-live-transport.mjs';\nimport { adaptNormalToolResults } from '../alec-unified-intelligence.mjs';\nimport { mediateInheritedTools } from '../alec-evolution-boundary.mjs';\nimport { createVoicePreference, aboutAlec } from '../alec-voice-preference.mjs';\nimport { compactAlecGuide } from '../alec-local-context.mjs';"
  },
  {
    "path": "showcase/tauri/sidecar/test/prefix-fixture.mjs",
    "from": "export { tools };",
    "to": "export { tools };\n\n// Exercise the candidate's actual shared catalogue and tool-result adapter.\n// The fixture represents inherited tools without a connected native cognitive\n// store, using the real policy/registry implementations and fake effect sinks.\nexport function selectFixtureTools(config, input=tools, {local=false,cognitive=[]}={}){\n  const audit=()=>{};\n  const result=runInNewContext(\"let alecReliableRegistry=null;\\n\"+section('function alecSharedTools(){','setLiveProviderErrorObserver(')+\"\\n alecSharedTools()\",{\n    config, tools:input, LITE_TOOLS, createReliableRegistry,\n    alecAuditInherited: ts=>process.platform==='win32'?mediateInheritedTools({tools:ts,available:()=>true,actionsAllowed:()=>!!config.allowActions,audit,requestActions:async()=>false}):ts,\n    alecCognitiveToolList:()=>cognitive,alecLocalFiles:{local:()=>local},\n    SIGMA_TOOL_NAMES:new Set(),alecSigma:{available:()=>false},alecContext:{getStore:()=>null},\n    alecLiveLocked:false,alecRequestNativeActionPermission:async()=>false,alecRecordReceipt:audit,\n  });\n  return adaptNormalToolResults(Array.from(result)); // normalize VM array into the test runner realm\n}"
  },
  {
    "path": "showcase/tauri/sidecar/test/prefix-fixture.mjs",
    "from": "section('const litePrompt =', 'const TZ ='), `({system, withLive, selected: ${section('tools: config.lite ?', ',\\n    maxTurns:').slice(7)}})`].join('\\n');",
    "to": "section('const litePrompt =', 'const TZ ='), `({system, withLive})`].join('\\n');"
  },
  {
    "path": "showcase/tauri/sidecar/test/prefix-fixture.mjs",
    "from": "const { system, selected, withLive } = runInNewContext(templates, {",
    "to": "const selected = selectFixtureTools(config);\n  const { system, withLive } = runInNewContext(templates, {"
  },
  {
    "path": "showcase/tauri/sidecar/test/prefix-fixture.mjs",
    "from": "DEFAULT_VOICE: '', VERSION: '1.0.0',",
    "to": "createVoicePreference, alecLegacyProfile:null, aboutAlec, compactAlecGuide, WAKE_OK:true, SNAP_OK:true, DEFAULT_VOICE: '', VERSION: '1.0.0',"
  },
  {
    "path": "showcase/tauri/sidecar/test/prefix-fixture.mjs",
    "from": "return { system: system(), definitions: definitions(), cold, repeated };",
    "to": "return { system: system(), selected, definitions: definitions(), cold, repeated };"
  },
  {
    "path": "showcase/tauri/sidecar/test/claudecode.test.mjs",
    "from": "const { tools, fixture } = await import('./prefix-fixture.mjs');\n  const { MAX_TOOL_DESCRIPTION } = await import('../claudecode.mjs');\n  const { system, definitions } = fixture('text');",
    "to": "const { fixture } = await import('./prefix-fixture.mjs');\n  const { MAX_TOOL_DESCRIPTION } = await import('../claudecode.mjs');\n  const { system, definitions, selected: tools } = fixture('text');"
  },
  {
    "path": "showcase/tauri/sidecar/test/chat.test.mjs",
    "from": "import { tools } from './prefix-fixture.mjs';",
    "to": "import { tools, selectFixtureTools } from './prefix-fixture.mjs';\nimport { localTextOnly } from '../alec-local-context.mjs';"
  },
  {
    "path": "showcase/tauri/sidecar/test/chat.test.mjs",
    "from": "const agent = runInNewContext(`let agent,controller,agentRoute,credsBaseUrl; ${make}; makeAgent(null); agent`, {",
    "to": "const config = { model: 'fixture', provider, lite, allowActions:true };\n  const agent = runInNewContext(`let agent,controller,agentRoute,credsBaseUrl,alecTextSession; ${make}; makeAgent(null); agent`, {"
  },
  {
    "path": "showcase/tauri/sidecar/test/chat.test.mjs",
    "from": "config: { model: 'fixture', provider, lite }, session: { id: 'fixture', messages: previous },",
    "to": "config, session: { id: 'fixture', messages: previous },\n    alecConversationOnly:(p,m)=>p==='local'&&localTextOnly(m),alecMemoryContext:'',\n    alecSharedTools:()=>selectFixtureTools(config,all), adaptNormalToolResults:ts=>ts,"
  },
  {
    "path": "showcase/tauri/sidecar/test/chat.test.mjs",
    "from": "system: () => 'Test', getModel: () => ({}), routed: null, thinkingFor: () => undefined,",
    "to": "system: () => 'Test', getModel: () => ({supportsTools:true,supportsImages:true}), routed: null, thinkingFor: () => undefined,"
  },
  {
    "path": "showcase/tauri/sidecar/test/efficiency.mjs",
    "from": "config: { onboarded: true }, signedIn: new Map([['local', true]]), updateModelPicks: noop,",
    "to": "config: { onboarded: true }, alecLiveLocked:false, alecReady:false, setInterval:(fn,ms)=>({unref(){return this;}}), setTimeout:(fn,ms)=>({unref(){return this;}}), signedIn: new Map([['local', true]]), updateModelPicks: noop,"
  },
  {
    "path": "showcase/tauri/sidecar/test/startup.test.mjs",
    "from": "assert.equal(selected, false);",
    "to": "assert.equal(selected, false);\n// A native ALEC Live session owns the agent/microphone; ordinary warm-up must not dispatch.\nlet lockedReady=0,lockedWarm=0;\nconst locked=startup({alecLiveLocked:true,syncLocal(){},catalogs:{load(){}},ensureModel(){},readyAgent(){lockedReady++;return null;},agent:{warm(){lockedWarm++;}}});\nawait locked.start();locked.warmUp();await locked.wait();\nassert.equal(lockedReady,0);assert.equal(lockedWarm,0);"
  },
  {
    "path": "showcase/tauri/sidecar/test/live.test.mjs",
    "from": "vm.runInNewContext(`${ready}\\nonVoice({ type: 'voice_ready' })`, {",
    "to": "const micObserver = side.match(/function alecMic\\(m\\)\\{[^\\n]+\\}/)?.[0];\n    assert.ok(micObserver, 'use the real native microphone observer');\n    vm.runInNewContext(`${micObserver}\\n${ready}\\nonVoice({ type: 'voice_ready' })`, {"
  },
  {
    "path": "showcase/tauri/sidecar/test/live.test.mjs",
    "from": "NEEDS_MODEL: true, MAC: false, MODEL_DIR: 'model', voiceReady: () => true, notchMode: () => 'off', wakeHeld, send: m => sent.push(m),",
    "to": "NEEDS_MODEL: true, MAC: false, MODEL_DIR: 'model', voiceReady: () => true, notchMode: () => 'off', wakeHeld, send: m => sent.push(m),\n      alecState:{},alecLiveLocked:false,alecLiveMicLease:null,alecActivation:()=>({enabled:false}),alecWakePhrase:()=>'',endpointProfile:()=>({}),"
  },
  {
    "path": "showcase/tauri/sidecar/test/live.test.mjs",
    "from": "/toggle\\('Live conversation', needs\\(v\\.wake \\? 'Say the wake word/",
    "to": "/toggle\\('Conversação contínua', needs\\('Mantém a conversa normal por voz/"
  },
  {
    "path": "showcase/tauri/sidecar/test/live.test.mjs",
    "from": "/\"type\": \"voice_state\", \"state\": msg\\.get\\(\"state\"\\), \"mode\": msg\\.get\\(\"mode\"\\)/",
    "to": "/\"type\":\\s*\"voice_state\",\\s*\"state\":\\s*msg\\.get\\(\"state\"\\),\\s*\"mode\":\\s*msg\\.get\\(\"mode\"\\)/"
  },
  {
    "path": "showcase/tauri/sidecar/test/panel.test.mjs",
    "from": "requestAnimationFrame: noop, matchMedia: () => ({ matches: true }),",
    "to": "queueMicrotask, requestAnimationFrame: fn=>{frames.push(fn);return ++frameId;}, matchMedia: () => ({ matches: true }),"
  },
  {
    "path": "showcase/tauri/sidecar/test/panel.test.mjs",
    "from": "assert.equal($('#title').textContent, 'Roamies');",
    "to": "assert.equal($('#title').textContent, 'ALEC');"
  },
  {
    "path": "showcase/tauri/sidecar/test/looks.test.mjs",
    "from": "['Roamies 1.2.3 is here!'], 'update notices still appear'",
    "to": "['ALEC 1.2.3 disponível!'], 'update notices still appear in ALEC Portuguese'"
  },
  {
    "path": "showcase/tauri/sidecar/test/looks.test.mjs",
    "from": "/const lookVoice = \\(\\) => config\\.fishVoices\\?\\.\\[config\\.look\\] \\?\\? \\(LOOKS/",
    "to": "/const lookVoice\\s*=\\s*\\(\\)\\s*=>\\s*alecVoicePreference\\.get\\(\\)\\|\\|config\\.fishVoices\\?\\.\\[config\\.look\\]\\|\\|\\(LOOKS/"
  },
  {
    "path": "showcase/tauri/sidecar/test/think.test.mjs",
    "from": "/if \\(e\\.type === 'text_delta'\\) \\{\\s*const t = echo\\.push\\(e\\.text\\);/",
    "to": "/if \\(e\\.type === 'text_delta'\\) \\{\\s*if\\(byVoice&&e\\.text\\?\\.trim\\(\\)\\)alecVoiceTrace\\.mark\\('first_text_delta'\\);\\s*const t = echo\\.push\\(e\\.text\\);/"
  },
  {
    "path": "showcase/tauri/sidecar/test/capsuledraw.test.mjs",
    "from": "let frames = 0;\nconst requestAnimationFrame = (f) => { if (f.name !== 'render') frames++; return setTimeout(() => f(performance.now()), 16); };",
    "to": "let frames = 0;\n// The overlay has a perpetual renderer. Keep actual timers while testing the\n// drawing, then dispose only the timers created by this simulated page.\nconst pageTimers=new Set();\nconst pageTimeout=(fn,ms,...args)=>{const id=setTimeout(()=>{pageTimers.delete(id);fn(...args);},ms);pageTimers.add(id);return id;};\nconst pageClear=id=>{pageTimers.delete(id);clearTimeout(id);};\nconst requestAnimationFrame = (f) => { if (f.name !== 'render') frames++; return pageTimeout(() => f(performance.now()), 16); };"
  },
  {
    "path": "showcase/tauri/sidecar/test/capsuledraw.test.mjs",
    "from": "addEventListener: noop, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: noop, requestAnimationFrame,",
    "to": "addEventListener: noop, setTimeout:pageTimeout, clearTimeout:pageClear, setInterval: () => 0, clearInterval: noop, requestAnimationFrame, cancelAnimationFrame:pageClear,"
  },
  {
    "path": "showcase/tauri/sidecar/test/capsuledraw.test.mjs",
    "from": "console.log('capsule drawing tests: passed');",
    "to": "for(const id of [...pageTimers])pageClear(id);\nassert.equal(pageTimers.size,0,'simulated overlay disposed');\nconsole.log('capsule drawing tests: passed');"
  },
  {
    "path": "showcase/tauri/sidecar/test/fishlong.test.mjs",
    "from": "import { readFileSync } from 'node:fs';\nimport { createSpeaker } from '../speaker.mjs';\nimport { FISH_CHOICES, FISH_LONG_AFTERS } from '../fish.mjs';",
    "to": "import { readFileSync } from 'node:fs';\nimport { createSpeaker } from '../speaker.mjs';\nimport { FISH_CHOICES, FISH_MODELS, FREE_MODEL, FISH_LONG_AFTERS } from '../fish.mjs';"
  },
  {
    "path": "showcase/tauri/sidecar/test/fishlong.test.mjs",
    "from": "const LONG = ['Hello there.', 'This one takes it past twenty.'];",
    "to": "// Fresh public profiles expose the existing optional paid models, but the\n// configured ALEC default is free. All service operations below use FakeVoice.\n{\n  assert.equal(FISH_CHOICES[0].id,FREE_MODEL);\n  assert.equal(FISH_CHOICES[0].perM,0);\n  assert.ok(FISH_MODELS.includes(FREE_MODEL));\n  const {sp}=await setup({pick:FREE_MODEL});\n  assert.equal(sp.pick,FREE_MODEL);\n  assert.equal(sp.model,FREE_MODEL);\n  const reply=sp.start({long:true});reply.say('A long free test reply. '.repeat(10));reply.end();\n  assert.equal(made.length,1);assert.equal(made[0].model,FREE_MODEL);\n  sp.stop();\n  const paid=await setup({pick:'drama-3'});\n  assert.equal(paid.sp.model,'drama-3');\n  paid.sp.setModel(FREE_MODEL);\n  assert.equal(paid.sp.pick,FREE_MODEL);assert.equal(paid.sp.model,FREE_MODEL);\n  await paid.sp.check();const free=paid.sp.start({long:true});free.say('Still free. '.repeat(10));free.end();\n  assert.equal(made.at(-1).model,FREE_MODEL);\n  paid.sp.stop();\n}\nconst LONG = ['Hello there.', 'This one takes it past twenty.'];"
  },
  {
    "path": "showcase/tauri/sidecar/test/chat.test.mjs",
    "from": "assert.equal(requests[1].tools.filter(t => t === jobs).length, 1);",
    "to": "assert.equal(requests[1].tools.filter(t => t.name === jobs.name).length, 1, 'one registered wrapper for the requested job tool');\n    assert.deepEqual(resolveToolSchema(requests[1].tools.find(t=>t.name===jobs.name)), resolveToolSchema(jobs));"
  },
  {
    "path": "showcase/tauri/sidecar/test/chat.test.mjs",
    "from": "assert.equal(requests[1].tools.find(t => t.name === 'draw'), all.find(t => t.name === 'draw'));",
    "to": "assert.deepEqual(resolveToolSchema(requests[1].tools.find(t=>t.name==='draw')), resolveToolSchema(all.find(t=>t.name==='draw')), 'audited draw wrapper preserves its schema');"
  },
  {
    "path": "showcase/tauri/sidecar/test/chat.test.mjs",
    "from": "assert.ok(!other.options.tools.includes(jobs));",
    "to": "assert.ok(!other.options.tools.some(t=>t.name===jobs.name), 'loading one agent must not load the other agent');"
  },
  {
    "path": "showcase/tauri/sidecar/test/chat.test.mjs",
    "from": "assert.deepEqual(requests[4].tools, all.filter(t => LITE_TOOLS.has(t.name)));",
    "to": "assert.deepEqual(requests[4].tools.map(t=>[t.name,resolveToolSchema(t)]), all.filter(t=>LITE_TOOLS.has(t.name)).map(t=>[t.name,resolveToolSchema(t)]));"
  },
  {
    "path": "showcase/tauri/sidecar/test/panel.test.mjs",
    "from": "const timers = [];",
    "to": "const timers = [];\nconst frames=[];let frameId=0;\nconst flushFrames=()=>{const batch=frames.splice(0);for(const frame of batch)frame(0);};"
  },
  {
    "path": "showcase/tauri/sidecar/test/panel.test.mjs",
    "from": "  timers.splice(index, 1)[0].fn();",
    "to": "  timers.splice(index, 1)[0].fn();flushFrames();"
  },
  {
    "path": "showcase/tauri/sidecar/test/panel.test.mjs",
    "from": "const refresh = changes => deliver({ kind: 'state', state: { ...state, ...changes } });",
    "to": "const refresh = changes => {deliver({kind:'state',state:{...state,...changes}});flushFrames();};"
  },
  {
    "path": "showcase/tauri/sidecar/test/panel.test.mjs",
    "from": "  deliver(msg);\n};",
    "to": "  deliver(msg);flushFrames();\n};"
  },
  {
    "path": "showcase/tauri/sidecar/test/fishlong.test.mjs",
    "from": "assert.ok(FISH_CHOICES[1].perM < FISH_CHOICES[0].perM);",
    "to": "assert.ok(FISH_CHOICES.find(c=>c.id==='s2.1-pro').perM < FISH_CHOICES.find(c=>c.id==='drama-3').perM);"
  },
  {
    "path": "showcase/tauri/sidecar/test/speaker.test.mjs",
    "from": "  sp.setModel('s2.1-pro-free'); sp.setModel('nope');\n  assert.equal(sp.pick, 's2.1-pro', 'the free tier and unknown names are not picks');",
    "to": "  sp.setModel('s2.1-pro-free');\n  assert.equal(sp.pick, 's2.1-pro-free', 'explicit free selection is a real pick');\n  assert.equal(sp.model, 's2.1-pro-free');\n  sp.setModel('nope');\n  assert.equal(sp.pick, 's2.1-pro-free', 'unknown model does not change the pick');"
  }
];
const sha=s=>createHash('sha256').update(s).digest('hex');
export function applyReviewedChanges(source,changes){
 let out=source.replace(/\r\n/g,'\n');
 for(const p of changes){
  if(out.split(p.from).length!==2)throw Error('regression_anchor_changed:'+p.path+':'+p.from.slice(0,100));
  out=out.replace(p.from,()=>p.to);
 }
 return out;
}
export function applyRegressionRepairs(root){
 const grouped=Map.groupBy(patches,p=>p.path);
 const planned=[];
 for(const [path,changes] of grouped){
  const file=join(root,path),before=readFileSync(file,'utf8');
  const after=applyReviewedChanges(before,changes);
  planned.push({path,file,before,after});
 }
 for(const p of planned)writeFileSync(p.file,p.after);
 return planned.map(p=>({path:p.path,before:sha(p.before),after:sha(p.after),rule:'adapt_actual_regression_fixture_without_skipping_assertions'}));
}
