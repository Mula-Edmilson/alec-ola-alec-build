import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareManifest,verifyLock} from './repair-lock.mjs';
const deps={'@kenkaiiii/gg-agent':'8.3.0','@kenkaiiii/gg-ai':'8.3.0','@kenkaiiii/gg-core':'8.3.0','@kenkaiiii/gg-engine':'8.3.0','@modelcontextprotocol/server':'2.4.0','@modelcontextprotocol/node':'2.1.2'};
const fixture=()=>{const manifest={dependencies:deps,devDependencies:{esbuild:'0.28.2'},overrides:{'@anthropic-ai/sandbox-runtime':{zod:'$zod'}}};const lock={lockfileVersion:3,packages:{'':{dependencies:deps,devDependencies:manifest.devDependencies}}};for(const [n,v] of Object.entries(deps))lock.packages['node_modules/'+n]={version:v,integrity:'fixture'};return {manifest,lock};};
test('exact missing dependency additions preserve existing pins and override policy',()=>{
 const {manifest,lock}=fixture(),m=prepareManifest(manifest,lock),after=structuredClone(lock);
 for(const n of ['@hono/node-server','hono']){const v=m.overrides[n];after.packages['node_modules/'+n]={version:v,resolved:'https://registry.npmjs.org/'+n+'/-/'+n.split('/').at(-1)+'-'+v+'.tgz',integrity:'sha512-'+'A'.repeat(86)+'=='};}
 assert.equal(m.overrides.hono,'4.13.27');assert.equal(m.overrides['@hono/node-server'],'2.1.13');
 assert.equal(verifyLock(lock,after,m).added.length,2);
 after.packages['node_modules/@kenkaiiii/gg-core'].version='9.0.0';
 assert.throws(()=>verifyLock(lock,after,m),/unapproved_dependency_change/);
});
test('reject already present/conflicting pins and mismatched manifests',()=>{
 const {manifest,lock}=fixture();
 assert.throws(()=>prepareManifest({...manifest,overrides:{hono:'5.0.0'}},lock),/existing_override_conflict/);
 assert.throws(()=>prepareManifest({...manifest,dependencies:{}},lock),/pre_repair_manifest_mismatch/);
 assert.throws(()=>verifyLock(lock,lock,prepareManifest(manifest,lock)),/unexpected_lock_additions/);
});
