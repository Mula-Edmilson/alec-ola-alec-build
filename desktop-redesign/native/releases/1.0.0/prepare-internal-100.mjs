// Internal engineering build only. Never enables signing or release publication.
import {readFileSync,writeFileSync,lstatSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const VERSION='1.0.0',BASE='0.8.5';
const ASSET='ALEC-Desktop-1.0.0-INTERNAL-x64-setup.exe';
function replaceOnce(s,a,b){if(s.split(a).length!==2)throw Error('unexpected_version_anchor');return s.replace(a,()=>b);}
function read(file){const stat=lstatSync(file);if(!stat.isFile()||stat.nlink!==1||stat.isSymbolicLink())throw Error('invalid_build_file');return readFileSync(file);}
function unsigned(config,sidecar,native){
 if(config.bundle?.createUpdaterArtifacts!==false||config.plugins?.updater?.pubkey!==''||
    !sidecar.includes('const ALEC_SIGNED_UPDATE = false;')||!native.includes('const ALEC_SIGNED_UPDATE: bool = false;'))throw Error('internal_build_requires_disabled_updater');
}
export function prepareInternal100(root){
 if(process.env.ALEC_UPDATER_PUBLIC_KEY||process.env.TAURI_SIGNING_PRIVATE_KEY||process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD)throw Error('internal_build_no_signing_material');
 const dir=join(root,'showcase','tauri');
 const configFile=join(dir,'src-tauri','tauri.conf.json'),sideFile=join(dir,'sidecar','sidekick.mjs'),nativeFile=join(dir,'src-tauri','src','main.rs');
 const cargoFile=join(dir,'src-tauri','Cargo.toml'),lockFile=join(dir,'src-tauri','Cargo.lock');
 const config=JSON.parse(read(configFile).toString('utf8')),sidecar=read(sideFile).toString('utf8'),native=read(nativeFile).toString('utf8');
 const cargo=read(cargoFile).toString('utf8'),lock=read(lockFile).toString('utf8');
 unsigned(config,sidecar,native);
 if(config.version!==BASE)throw Error('unexpected_base_version');
 const next=replaceOnce(sidecar,'const VERSION = "0.8.5";','const VERSION = "1.0.0";');
 // Native crate version and lock root are pinned to the upstream core before
 // this transformation; preserve every dependency and the installer identity.
 const nativeAnchor=/^name = "roamies"\r?\nversion = "0\.1\.51"$/gm;
 function stampNative(text){const matches=[...text.matchAll(nativeAnchor)];if(matches.length!==1)throw Error('unexpected_native_version_anchor');return text.replace(nativeAnchor,m=>m.replace('0.1.51',VERSION));}
 const nextCargo=stampNative(cargo),nextLock=stampNative(lock);
 config.version=VERSION;
 // All anchors verified before writing any generated source.
 writeFileSync(configFile,JSON.stringify(config,null,2)+'\n');
 writeFileSync(sideFile,next);writeFileSync(cargoFile,nextCargo);writeFileSync(lockFile,nextLock);
 return {version:VERSION,identifier:config.identifier,channel:'internal-unsigned'};
}
export function writeInternalReceipt(dir,{commit,runId,installedVersion}){
 if(!/^[a-f0-9]{40}$/.test(commit??'')||!/^[1-9]\d*$/.test(runId??'')||installedVersion!==VERSION)throw Error('invalid_internal_receipt_identity');
 const names=readdirSync(dir);
 if(names.includes('latest.json')||names.some(n=>n.endsWith('.sig')))throw Error('internal_build_signed_payload_forbidden');
 const bytes=read(join(dir,ASSET));
 if(bytes.length<64||bytes.toString('ascii',0,2)!=='MZ')throw Error('invalid_windows_installer');
 const hash=createHash('sha256').update(bytes).digest('hex');
 if(read(join(dir,'SHA256.txt')).toString('utf8').trim()!==hash+'  '+ASSET)throw Error('internal_installer_hash_mismatch');
 const receipt={version:VERSION,channel:'internal-unsigned',releaseAuthorized:false,commit,runId,installedVersion,asset:ASSET,sha256:hash,bytes:bytes.length};
 writeFileSync(join(dir,'ALEC-internal-build.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
 return receipt;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [action,dir,installedVersion]=process.argv.slice(2);
 if(action==='prepare')console.log(prepareInternal100(resolve(dir)));
 else if(action==='receipt')console.log(writeInternalReceipt(resolve(dir),{commit:process.env.GITHUB_SHA,runId:process.env.GITHUB_RUN_ID,installedVersion}));
 else throw Error('invalid_internal_build_action');
}
