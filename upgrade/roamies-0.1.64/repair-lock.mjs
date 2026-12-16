// Repair the two missing transitive entries reported by real npm ci.
// Run package-lock-only resolution with exact pins, then verify every prior
// resolved package identity before allowing the original strict npm ci.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';
const pins={'@hono/node-server':'2.1.13',hono:'4.13.27'};
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const write=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const sha=s=>createHash('sha256').update(s).digest('hex');
export function prepareManifest(manifest,lock){
 if(lock.lockfileVersion!==3||!equal(lock.packages?.['']?.dependencies,manifest.dependencies)||!equal(lock.packages?.['']?.devDependencies,manifest.devDependencies))throw Error('pre_repair_manifest_mismatch');
 for(const [name,version] of Object.entries({'@kenkaiiii/gg-agent':'8.3.0','@kenkaiiii/gg-ai':'8.3.0','@kenkaiiii/gg-core':'8.3.0','@kenkaiiii/gg-engine':'8.3.0','@modelcontextprotocol/server':'2.4.0','@modelcontextprotocol/node':'2.1.2'})){
  if(manifest.dependencies[name]!==version||lock.packages['node_modules/'+name]?.version!==version)throw Error('existing_pin_mismatch:'+name);
 }
 const next=structuredClone(manifest);next.overrides??={};
 for(const [name,version] of Object.entries(pins)){
  if(Object.hasOwn(next.overrides,name)&&next.overrides[name]!==version)throw Error('existing_override_conflict:'+name);
  if(Object.hasOwn(lock.packages,'node_modules/'+name))throw Error('unexpected_existing_entry:'+name);
  next.overrides[name]=version;
 }
 return next;
}
export function verifyLock(before,after,manifest){
 if(after.lockfileVersion!==3||!equal(after.packages?.['']?.dependencies,manifest.dependencies)||!equal(after.packages?.['']?.devDependencies,manifest.devDependencies))throw Error('post_repair_manifest_mismatch');
 const identity=v=>[v.version,v.resolved,v.integrity,v.link??false];
 for(const [path,pkg] of Object.entries(before.packages)){
  if(!path)continue;
  if(!after.packages[path]||!equal(identity(pkg),identity(after.packages[path])))throw Error('unapproved_dependency_change:'+path);
 }
 const added=Object.keys(after.packages).filter(p=>!Object.hasOwn(before.packages,p)).sort();
 const allowed=Object.keys(pins).map(n=>'node_modules/'+n).sort();
 if(!equal(added,allowed))throw Error('unexpected_lock_additions:'+added.join(','));
 for(const [name,version] of Object.entries(pins)){
  const p=after.packages['node_modules/'+name];
  const expected='https://registry.npmjs.org/'+name+'/-/'+name.split('/').at(-1)+'-'+version+'.tgz';
  if(manifest.overrides?.[name]!==version||p?.version!==version||p.resolved!==expected||!/^sha512-[A-Za-z0-9+/]{86}==$/.test(p.integrity??''))throw Error('new_pin_invalid:'+name);
 }
 return {existingPackageIdentitiesPreserved:Object.keys(before.packages).length-1,added:allowed.map(p=>({path:p,version:after.packages[p].version,integrity:after.packages[p].integrity}))};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,workspace,reportDir]=process.argv.slice(2);
 const root=resolve(workspace,'showcase/tauri/sidecar'),report=resolve(reportDir);
 const manifest=join(root,'package.json'),lock=join(root,'package-lock.json'),snapshot=join(report,'pre-lock-repair.json');
 if(mode==='prepare'){
  if(existsSync(snapshot))throw Error('lock_repair_already_prepared');
  const original=read(lock),next=prepareManifest(read(manifest),original);
  write(snapshot,{lock:original,expectedManifest:next});write(manifest,next);
 }else if(mode==='verify'){
  const before=read(snapshot),current=read(manifest),after=read(lock);
  if(!equal(current,before.expectedManifest))throw Error('manifest_changed_during_resolution');
  const result=verifyLock(before.lock,after,current);
  write(join(report,'dependency-repair-receipt.json'),{...result,lockSha256:sha(readFileSync(lock)),manifestSha256:sha(readFileSync(manifest))});
  write(join(report,'verified-package-lock.json'),after);
  console.log(JSON.stringify(result,null,2));
 }else throw Error('invalid_lock_repair_mode');
}
