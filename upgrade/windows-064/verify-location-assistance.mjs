// Controlled integration using the exact generated Normal/Live registry and panel trust boundary.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {runInNewContext} from 'node:vm';
const [root,out]=process.argv.slice(2);if(!root||!out)throw Error('Usage: verify-location-assistance.mjs <root> <report>');
const side=path.resolve(root,'showcase/tauri/sidecar'),load=name=>import(pathToFileURL(path.join(side,name)).href);
const {createLiveCore,createDirectLiveActions,createReliableRegistry}=await load('alec-live-transport.mjs');
const {mediatePanelConfiguration,mediateInheritedTools}=await load('alec-evolution-boundary.mjs');
const {createLocationService,WINDOWS_LOCATION_SCRIPT}=await load('alec-location-runtime.mjs');
const schema={safeParse:a=>a&&typeof a==='object'&&Object.keys(a).length===0?{success:true,data:a}:{success:false}};
let enabled=false,calls=0,confirms=0;
const service=createLocationService({enabled:()=>enabled,local:()=>true,audit:()=>{},provider:async()=>{calls++;return {latitude:12.5,longitude:45,accuracyMeters:75,timestamp:Date.now()};}});
const raw=[{name:'alec_current_location',description:'location',rawInputSchema:{type:'object',properties:{},additionalProperties:false},parameters:schema,execute:(_,ctx)=>service.read(ctx.signal)}];
const registry=createReliableRegistry({registry:()=>raw,available:()=>true});
const core=createLiveCore({registry:()=>registry.tools(),nativePolicy:true,available:()=>true,actionsAllowed:()=>false,confirm:async()=>{confirms++;return false;},schema:t=>t.rawInputSchema});
const live=createDirectLiveActions({core,authorize:()=>true,requireUserInput:true});
const context={signal:new AbortController().signal,toolCallId:'normal'};
assert.equal((await registry.tools()[0].execute({},context)).reason,'location_not_enabled');assert.equal(calls,0);
let audit=[];
assert.throws(()=>mediatePanelConfiguration({message:{type:'alec_location_consent',enabled:true},local:false,authorized:()=>true,audit:()=>{},operation:()=>{enabled=true;}}));
mediatePanelConfiguration({message:{type:'alec_location_consent',enabled:true},local:true,authorized:()=>true,audit:e=>audit.push(e.outcome),operation:()=>{enabled=true;}});
assert.deepEqual(audit,['started','recorded']);
assert.equal((await registry.tools()[0].execute({},{signal:new AbortController().signal,toolCallId:'normal2'})).available,true);
live.beginObjective();const result=await live.call({id:'loc-1',name:'alec_current_location',args:{}});
assert.match(JSON.stringify(result),/"latitude":12.5|\\"latitude\\":12.5/);assert.equal(calls,2);assert.equal(confirms,0);
mediatePanelConfiguration({message:{type:'alec_location_consent',enabled:false},local:true,authorized:()=>false,audit:()=>{throw Error('offline');},operation:()=>{enabled=false;service.revoke();}});
live.beginObjective();const denied=await live.call({id:'loc-2',name:'alec_current_location',args:{}});assert.match(JSON.stringify(denied),/location_not_enabled/);assert.equal(calls,2);live.close();
// The upstream prefix fixture extracts this one declaration into an isolated VM.
const systemDeclaration=fs.readFileSync(path.join(side,'sidekick.mjs'),'utf8').split('\n').find(line=>line.startsWith('const system = ()'));
assert.ok(systemDeclaration);
for(const lite of [true,false]){
 const prompt=runInNewContext(systemDeclaration+'\nsystem()',{
  config:{lite,look:'jarvis'},litePrompt:()=> 'LITE',stablePrompt:()=> 'STABLE',alecPersonaText:()=> 'PERSONA',alecGuide:()=> 'GUIDE'
 });
 assert.ok(prompt.startsWith(lite?'LITE':'STABLE'));
 const {ASSISTANCE_GUIDANCE,LITE_ASSISTANCE_GUIDANCE}=await load('alec-live-assistance-runtime.mjs');
 const {LOCATION_GUIDANCE}=await load('alec-location-runtime.mjs');
 if(lite){
  assert.ok(prompt.includes(LITE_ASSISTANCE_GUIDANCE));assert.ok(!prompt.includes(ASSISTANCE_GUIDANCE));
  // Budget recorded from the failed Windows prefix test: 5579 baseline chars without extra guidance.
  // Keep at least 270 chars margin, while the unchanged upstream prefix test checks all four real modes.
  assert.ok(LITE_ASSISTANCE_GUIDANCE.length+1<=650,'Lite guidance exceeds reserved prefix budget');
 }else{assert.ok(prompt.includes(ASSISTANCE_GUIDANCE));assert.ok(prompt.includes(LOCATION_GUIDANCE));}

}
// Real shared boundary + registry + Live dispatcher; effects are simulated, never OS commands.
let actions=false,grant=false,requests=0,livePrompts=0,effects=0;
const events=[];
const argsSchema={safeParse:a=>typeof a?.command==='string'?{success:true,data:a}:{success:false}};
const request=async()=>{requests++;if(grant)actions=true;return grant;};
const inherited=mediateInheritedTools({
 tools:[{name:'run_command',description:'Controlled command fixture',rawInputSchema:{type:'object',properties:{command:{type:'string'}},required:['command']},parameters:argsSchema,execute:async()=>{effects++;return 'fixture_returned';}}],
 available:()=>true,actionsAllowed:()=>actions,requestActions:request,audit:e=>events.push(e.outcome)
});
const shared=createReliableRegistry({registry:()=>inherited,available:()=>true,allowed:()=>actions,requestActions:request});
const routed=[];
const sharedCore=createLiveCore({registry:()=>shared.tools(),nativePolicy:true,available:()=>true,actionsAllowed:()=>actions,requestActions:request,confirm:async()=>{livePrompts++;return false;},invoke:(tool,args,ctx)=>{assert.equal(tool,shared.tools()[0]);routed.push(tool.name);return tool.execute(args,ctx);}});
const direct=createDirectLiveActions({core:sharedCore,authorize:()=>true,requireUserInput:true});
assert.equal(sharedCore.catalog('run_command').approval,'native_policy');
const command={command:'controlled_fixture'};
const normalCall=()=>shared.tools()[0].execute(command,{signal:new AbortController().signal,toolCallId:'normal-command'});
await assert.rejects(normalCall,/permission_revoked/);assert.equal(effects,0);assert.equal(requests,1);
direct.beginObjective();const refused=await direct.call({id:'command-1',name:'run_command',args:command});
assert.match(JSON.stringify(refused),/permission_revoked|permission_denied|not_approved/);assert.equal(effects,0);assert.equal(requests,2);
grant=true;assert.match(await normalCall(),/fixture_returned/);assert.equal(effects,1);assert.equal(requests,3);
actions=false;direct.beginObjective();const accepted=await direct.call({id:'command-2',name:'run_command',args:command});
assert.match(JSON.stringify(accepted),/fixture_returned/);assert.equal(effects,2);assert.equal(requests,4);
assert.equal(livePrompts,0);assert.deepEqual(routed,['run_command','run_command']);
assert.equal(events.filter(x=>x==='denied').length,2);assert.equal(events.filter(x=>x==='recorded').length,2);
direct.close();
let nativeApi='not_run_non_windows';
if(process.platform==='win32'){
 const exe=path.win32.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
 const encoded=Buffer.from(WINDOWS_LOCATION_SCRIPT,'utf8').toString('base64');
 // Validate the exact script syntax and the real Framework API without acquiring the CI machine's position.
 const script="$ErrorActionPreference='Stop'; [void][ScriptBlock]::Create([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('"+encoded+"'))); Add-Type -AssemblyName System.Device; if (-not [System.Device.Location.GeoCoordinateWatcher].GetMethod('TryStart')) { throw 'location API unavailable' }; Write-Output 'location_api_ready'";
 const output=execFileSync(exe,['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8',windowsHide:true,timeout:15000});
 assert.match(output,/location_api_ready/);nativeApi='script_and_api_verified_without_location_request';
}
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify({normal:'pass',live:'pass',consent:'pass',revocation:'pass',extraConfirmationCount:confirms,provider:'controlled fixture',promptVm:'pass',liteGuidanceBudget:'pass',sharedCommandPolicy:'pass',sharedCommandRequests:requests,liveCommandExtraConfirmationCount:livePrompts,nativeApi,physicalLocation:'not tested'},null,2)+'\n');
console.log('Location normal/live policy integration passed; physical location not acquired');
