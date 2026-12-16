// Semantic three-way reconciliation of narrowly understood conflicts.
// Never choose an entire conflicting behavioral file by default.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {isDeepStrictEqual as same} from 'node:util';
const HEX={"78ffe2":"a6baff","e6fffa":"eaf2ff","28c4b8":"648ef0","0e5c60":"304c83","dcfff6":"eaf2ff","8ab8b0":"9cafd1","032722":"111d32","3f8f88":"5678ad","051214":"080e1a","071a1c":"0e192d","e8fffa":"eaf2ff","b4d8d1":"b9cbe8","2f7c74":"365a99","4fbfa9":"729af0","12302e":"172a48","0d2a2a":"13233e","a8ffed":"d0ddff","030c0d":"050a14"};
const RGB={"120,255,226":"166,186,255","230,255,250":"234,242,255","40,196,184":"100,142,240","14,92,96":"48,76,131","3,39,34":"17,29,50","6,22,24":"8,15,29","12,22,24":"11,18,32","5,18,20":"8,14,26","3,14,16":"5,10,20"};
const palettePaths=new Set(['glass','agent','agent-cards','agent-panel','ink','sidebar','notch','ask-bar'].map(n=>'showcase/roamies/'+n+'.js'));
export function palette(s){return s.replace(/#([0-9a-fA-F]{6})\b/g,(m,h)=>HEX[h.toLowerCase()]?'#'+HEX[h.toLowerCase()]:m).replace(/(rgba?\()\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?=\s*[,\)])/g,(m,start,a,b,c)=>RGB[a+','+b+','+c]?start+RGB[a+','+b+','+c]:m);}
const missing=Symbol('missing'),plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function mergeJson(base,ours,theirs,{preserve=()=>false}={}){
 const conflicts=[];
 function visit(b,o,t,path){
  if(preserve(path,b,o,t))return o;
  if(same(o,t))return o;
  if(same(b,o))return t;
  if(same(b,t))return o;
  if([b,o,t].every(plain)){
   const result=Object.create(null);
   for(const k of new Set([...Object.keys(b),...Object.keys(o),...Object.keys(t)])){
    if(['__proto__','prototype','constructor'].includes(k))throw Error('invalid_json_key');
    const v=visit(...[b,o,t].map(x=>Object.hasOwn(x,k)?x[k]:missing),[...path,k]);
    if(v!==missing)result[k]=v;
   }
   return result;
  }
  conflicts.push(path.join('.'));return o;
 }
 const value=visit(base,ours,theirs,[]);
 return {value,conflicts};
}
function mergeText(base,ours,theirs){
 const dir=mkdtempSync(join(tmpdir(),'alec-reconcile-'));
 try{
  const paths=['ours','base','theirs'].map(n=>join(dir,n));
  [ours,base,theirs].forEach((s,i)=>writeFileSync(paths[i],s));
  const result=spawnSync('git',['merge-file','-p','--diff3',...paths],{encoding:'utf8',maxBuffer:32*1024*1024});
  if(result.status===0)return result.stdout;
  return null;
 }finally{rmSync(dir,{recursive:true,force:true});}
}
function nativeVersion(s,from){
 const anchor='name = "roamies"\nversion = "'+from+'"';
 if(s.split(anchor).length!==2)throw Error('native_version_anchor_changed');
 return s.replace(anchor,'name = "roamies"\nversion = "1.0.0"');
}
export function reconcileKnown(path,{base,ours,theirs}){
 if(palettePaths.has(path)){
  // All exact existing palette substitutions are applied to base and upstream
  // before comparing against ALEC. Any behavioral overlap remains unresolved.
  const text=mergeText(palette(base),ours,palette(theirs));
  return text===null?null:{text,rule:'exact_existing_palette_normalization'};
 }
 if(path==='showcase/tauri/src-tauri/tauri.conf.json'){
  const [b,o,t]=[base,ours,theirs].map(JSON.parse);
  if(b.version!=='0.1.51'||t.version!=='0.1.64'||o.version!=='1.0.0'||o.identifier!=='com.digitalreachout.alec'||o.bundle?.createUpdaterArtifacts!==false||o.plugins?.updater?.pubkey!=='')throw Error('internal_identity_unverified');
  const result=mergeJson(b,o,t,{preserve:(p)=>p.join('.')==='version'});
  return result.conflicts.length?null:{text:JSON.stringify(result.value,null,2)+'\n',rule:'preserve_ALEC_product_version_merge_independent_config'};
 }
 if(path==='showcase/tauri/sidecar/package.json'){
  const result=mergeJson(...[base,ours,theirs].map(JSON.parse));
  return result.conflicts.length?null:{text:JSON.stringify(result.value,null,2)+'\n',rule:'merge_independent_dependency_manifest_keys'};
 }
 if(path==='showcase/tauri/src-tauri/Cargo.toml'){
  const text=mergeText(nativeVersion(base,'0.1.51'),ours,nativeVersion(theirs,'0.1.64'));
  return text===null?null:{text,rule:'preserve_ALEC_crate_version_merge_independent_dependencies'};
 }
 return null;
}
