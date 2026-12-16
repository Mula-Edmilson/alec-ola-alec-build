import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {changes,applyNativeAcceptance} from './native-acceptance.mjs';

test('all source anchors apply atomically and unexpected content is rejected',()=>{
 const dir=mkdtempSync(join(tmpdir(),'alec-native-acceptance-'));
 try{
  const files=new Map();
  for(const c of changes)files.set(c.path,(files.get(c.path)??'')+c.from+'\n');
  for(const [path,source] of files){mkdirSync(dirname(join(dir,path)),{recursive:true});writeFileSync(join(dir,path),source);}
  const entries=applyNativeAcceptance(dir);
  assert.equal(entries.length,2);
  for(const c of changes)assert.ok(readFileSync(join(dir,c.path),'utf8').includes(c.to),c.rule);
  assert.throws(()=>applyNativeAcceptance(dir),/native_acceptance_anchor/);
  for(const [path,source] of files)writeFileSync(join(dir,path),source);
  const side=changes.at(-1).path;writeFileSync(join(dir,side),'unexpected');
  assert.throws(()=>applyNativeAcceptance(dir),/native_acceptance_anchor/);
  const panel=changes[0].path;assert.equal(readFileSync(join(dir,panel),'utf8'),files.get(panel),'must not partially edit panel');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('native receipt requires migrated controls, reachable pages, visible moving voice-reactive renderer and valid geometry',()=>{
 const rule=changes.find(c=>c.rule==='accept_only_migrated_renderer_and_layout');
 const accepts=new Function('safe','return '+rule.to);
 const good={navigationVerified:true,revision:'ALEC_ORB_GYROSCOPE_V064',lit:101,blue:51,coreLit:100,motionPixels:50,voicePixels:50,visible:true,compose:true,homeComposer:true,listen:true,tabs:15,windowWidth:640,windowHeight:640};
 assert.equal(accepts(good),true);
 for(const [k,value] of Object.entries({navigationVerified:false,revision:'ALEC_ORB_EVOLUTION_V1',lit:100,blue:50,coreLit:99,motionPixels:49,voicePixels:49,visible:false,compose:false,homeComposer:false,listen:false,tabs:14,windowWidth:641,windowHeight:239}))assert.equal(accepts({...good,[k]:value}),false,k);
});
