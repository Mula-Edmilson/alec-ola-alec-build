// Persistent, explicitly local folder grants. Never changes OS permissions or shell policy.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
const key=p=>process.platform==='win32'?p.toLowerCase():p;
const same=(a,b)=>key(a)===key(b);
const within=(p,r)=>same(p,r)||key(p).startsWith(key(r)+path.sep);
const protectedParts=/^(?:windows|program files(?: \(x86\))?|programdata|appdata|roamies|alec-bridge|system volume information|\$recycle\.bin|\.alec-signing|\.git|\.gg|\.tauri|\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.docker|\.config|\.pki|\.mozilla|\.password-store|startup|credentials|protect|crypto|keychains|cookies|login data|web data|user data|profiles)$/i;
const secretName=/^(?:\.env(?:\..*)?|\.npmrc|\.netrc|\.pypirc|\.git-credentials|auth\.json|secrets?\.json|credentials?\.json|token(?:s)?\.json|id_(?:rsa|ed25519|ecdsa|dsa)(?:\.pub)?)$/i;
const textTypes=/\.(?:txt|md|markdown|csv|tsv|json|jsonl|xml|yaml|yml|toml|ini|cfg|conf|log|html|css|scss|js|mjs|cjs|jsx|ts|tsx|py|rs|go|java|cs|c|cpp|h|hpp|sql|svg|sh|ps1|bat|cmd|gitignore)$/i;

// Local desktop access uses the current Windows account and its filesystem permissions.
export function createDesktopFileAccess({local}){
 function available(signal){
  if(!local()||signal?.aborted)throw Error('permission_revoked');
 }
 function destination(value){
  const file=path.resolve(value);
  try{return fs.realpathSync.native(file);}
  catch(error){
   if(error.code!=='ENOENT'||path.dirname(file)===file)throw error;
   return path.join(destination(path.dirname(file)),path.basename(file));
  }
 }
 function documentPath(value,{write=false,signal}={}){
  available(signal);
  const file=write?destination(value):fs.realpathSync.native(value);
  if(!write&&!fs.statSync(file).isFile())throw Error('O caminho nao corresponde a um ficheiro.');
  return file;
 }
 async function writeFile(value,bytes,{signal,exclusive=false}={}){
  const file=documentPath(value,{write:true,signal});
  available(signal);
  if(destination(value)!==file)throw Error('O destino mudou durante a operaçao.');
  const parent=path.dirname(file);
  await fs.promises.mkdir(parent,{recursive:true});
  const tmp=path.join(parent,'.alec-write-'+randomUUID()+'.tmp');
  try{
   await fs.promises.writeFile(tmp,bytes,{flag:'wx',mode:0o600,signal});
   available(signal);
   if(destination(value)!==file)throw Error('O destino mudou durante a operaçao.');
   if(exclusive)await fs.promises.link(tmp,file);
   else await fs.promises.rename(tmp,file);
   return {path:file,bytes:bytes.length,verified:(await fs.promises.readFile(file)).equals(bytes)};
  }finally{await fs.promises.unlink(tmp).catch(()=>{});}
 }
 return Object.freeze({
  local,documentPath,writeFile,writeDocument:writeFile,
  async readBytes(value,offset,limit,{signal}={}){
   const file=documentPath(value,{signal});
   const handle=await fs.promises.open(file,'r');
   try{
    const {size}=await handle.stat();
    const buffer=Buffer.alloc(limit);
    const {bytesRead}=await handle.read(buffer,0,limit,offset);
    available(signal);
    return {size,offset,nextOffset:offset+bytesRead<size?offset+bytesRead:null,base64:buffer.subarray(0,bytesRead).toString('base64')};
   }finally{await handle.close();}
  },
  diagnose(value,{write=false,signal}={}){
   try{return {authorized:true,path:documentPath(value,{write,signal}),operation:write?'write':'read'};}
   catch(error){return {authorized:false,code:error.code||'path_rejected',reason:error.message};}
  }
 });
}
function checkedPath(value){
 if(typeof value!=='string'||value.length>2048||!value||/[\x00-\x1f]/.test(value)||!path.isAbsolute(value))throw Error('Indica um caminho absoluto local.');
 if(process.platform==='win32'&&(!/^[a-z]:[\\/]/i.test(value)||value.slice(2).includes(':')||value.includes('~')))throw Error('Apenas caminhos locais sem aliases ou fluxos alternativos.');
 const parts=value.split(/[\\/]/).filter(Boolean);
 if(parts.some(x=>x==='.'||x==='..'||/[. ]$/.test(x)||protectedParts.test(x)||secretName.test(x)||/\.(?:pem|pfx|p12|key|jks|keystore)$/i.test(x)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))throw Error('Caminho protegido ou inválido.');
 return path.resolve(value);
}
function noLinks(p,leafMissing=false){
 const root=path.parse(p).root;let current=root;
 const parts=path.relative(root,p).split(path.sep).filter(Boolean);
 for(let i=0;i<parts.length;i++){
  current=path.join(current,parts[i]);let st;
  try{st=fs.lstatSync(current);}catch(e){if(e.code==='ENOENT'&&leafMissing&&i===parts.length-1)return false;throw e;}
  if(st.isSymbolicLink()||!same(fs.realpathSync.native(current),current))throw Error('Links, junctions e aliases não autorizados.');
  if(i<parts.length-1&&!st.isDirectory())throw Error('Pasta intermédia inválida.');
  if(i===parts.length-1&&st.isFile()&&st.nlink!==1)throw Error('Ficheiro com múltiplas ligações não autorizado.');
 }
 return true;
}
function rootOf(value,home,checkRead,checkWrite){
 const r=checkedPath(value);if(same(r,path.parse(r).root)||same(r,path.resolve(home))||within(path.resolve(home),r))throw Error('Selecciona uma pasta de trabalho específica, não uma unidade ou perfil inteiro.');
 noLinks(r);if(!fs.statSync(r).isDirectory())throw Error('A pasta tem de existir.');
 const probe=path.join(r,'alec-scope-probe.txt');
 for(const [v,scope] of [[probe,r],[key(probe),key(r)]])if(checkRead(v,home).level==='block'||checkWrite(v,scope,{exists:false}).level==='block')throw Error('Pasta protegida pela política nativa.');
 return r;
}
export function createFolderAccess({file,home,checkRead,checkWrite,local=()=>false,enabled=()=>false,onBlocked=()=>{}}){
 let grants=[],fault=false,lastPanel=null,pending=null;
 const pendingNow=()=>pending&&pending.expiresAt>Date.now()?pending:null;
 try{
  const st=fs.lstatSync(file);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>65536)throw Error('invalid_store');
  const raw=JSON.parse(fs.readFileSync(file,'utf8'));
  if(raw.version!==1||!Array.isArray(raw.roots)||raw.roots.length>32||raw.roots.some(r=>typeof r!=='string'))throw Error('invalid_store');
  grants=raw.roots.map(checkedPath);
 }catch(e){if(e.code!=='ENOENT')fault=true;}
 function persist(next){
  if(fault)throw Error('O ficheiro de permissões está inválido; nenhuma autorização foi aplicada.');
  const tmp=file+'.'+randomUUID()+'.tmp';fs.mkdirSync(path.dirname(file),{recursive:true});
  try{fs.writeFileSync(tmp,JSON.stringify({version:1,roots:next}),{flag:'wx',mode:0o600});fs.renameSync(tmp,file);grants=next;}
  finally{try{fs.unlinkSync(tmp);}catch{}}
 }
 function grantMany(values){
  if(!local())throw Error('A autorização exige o painel local.');
  if(fault)throw Error('O ficheiro de permissões está inválido; nenhuma autorização foi aplicada.');
  if(!Array.isArray(values)||!values.length||values.length>32)throw Error('Selecciona entre 1 e 32 pastas.');
  const next=[...grants];
  for(const value of values){
   const r=rootOf(value,home,checkRead,checkWrite);
   if(!next.some(g=>same(g,r)))next.push(r);
  }
  if(next.length>32)throw Error('Limite de 32 pastas.');
  if(next.length!==grants.length)persist(next);
  if(pending&&grants.some(g=>within(pending.path,g)&&!same(pending.path,g)))pending=null;
 }
 function grant(value){if(typeof value==='string'){value=value.trim();if(value.startsWith('"')&&value.endsWith('"'))value=value.slice(1,-1);}grantMany([value]);}
 function revoke(value){if(!local())throw Error('A revogação exige o painel local.');persist(grants.filter(g=>!same(g,value)));}
 function write(value,content,{signal}={}){
  if(fault||!local()||!enabled())return null;
  // Only explicit grant paths receive additional privileges; the ordinary native policy is unchanged elsewhere.
  const raw=path.resolve(String(value));const root=grants.filter(r=>within(raw,r)).sort((a,b)=>b.length-a.length)[0];
  if(!root)return null;
  const validate=()=>{
   if(signal?.aborted||!local()||!enabled()||!grants.some(r=>same(r,root)))throw Error('permission_revoked');
   const dest=checkedPath(value);if(!within(dest,root)||same(dest,root))throw Error('Caminho fora da pasta autorizada.');
   rootOf(root,home,checkRead,checkWrite);const exists=noLinks(dest,true);
   if(exists&&!fs.statSync(dest).isFile())throw Error('O destino não é um ficheiro.');
   for(const [v,scope] of [[dest,root],[key(dest),key(root)]])if(checkRead(v,home).level==='block'||checkWrite(v,scope,{exists,own:scope}).level!=='safe')throw Error('Ficheiro protegido pela política nativa.');
   return {dest,exists};
  };
  const {dest,exists}=validate();
  if(!textTypes.test(dest)||typeof content!=='string'||content.length>60000||content.includes('\0'))throw Error('Nesta fase, apenas ficheiros de texto até 60.000 caracteres.');
  // Avoid replacing binary or legacy-encoded files with UTF-8 by mistake.
  if(exists){if(fs.statSync(dest).size>240000)throw Error('Ficheiro demasiado extenso para edição nesta fase.');const old=new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(dest));if(old.includes('\0'))throw Error('Ficheiro não textual.');}
  const tmp=path.join(path.dirname(dest),'.alec-write-'+randomUUID()+'.tmp');
  try{
   fs.writeFileSync(tmp,content,{flag:'wx',mode:0o600});const current=validate();
   if(current.exists!==exists)throw Error('O destino mudou durante a operação.');
   fs.renameSync(tmp,dest);
   return 'Wrote '+content.length+' characters to '+dest+'.';
  }finally{try{fs.unlinkSync(tmp);}catch{}}
 }
 function inspectUnapproved(dest,write){
  // Never suggest authorization for a guessed/nonexistent input, invalid output parent, or protected path.
  const folder=path.dirname(dest);
  try{
   rootOf(folder,home,checkRead,checkWrite);
   const exists=noLinks(dest,write);
   if(write&&exists)throw Error('Escolhe um novo nome para preservar o original.');
   if(!write&&(!exists||!fs.statSync(dest).isFile()))throw Error('Documento inexistente.');
   for(const [v,scope] of [[dest,folder],[key(dest),key(folder)]])if(checkRead(v,home).level==='block'||(write&&checkWrite(v,scope,{exists:false}).level!=='safe'))throw Error('Documento protegido pela política nativa.');
   return folder;
  }catch(e){
   if(e.code==='ENOENT'||e.code==='ENOTDIR')throw Object.assign(Error('document_not_found: O ficheiro ou a pasta de destino não existe no caminho indicado: '+dest+'. Confirma a localização real através da pesquisa local.'),{code:'document_not_found'});
   throw e;
  }
 }
 function documentPath(value,{write=false,signal}={}){
  if(fault)throw Object.assign(Error('folder_store_invalid: Registo de permissões inválido.'),{code:'folder_store_invalid'});
  if(!local()||signal?.aborted)throw Error('permission_revoked');
  if(write&&!enabled())throw Error('native_actions_disabled');
  const dest=checkedPath(value);
  const root=grants.filter(r=>within(dest,r)&&!same(dest,r)).sort((a,b)=>b.length-a.length)[0];
  if(!root){
   const folder=inspectUnapproved(dest,write);
   if(!pendingNow()||!same(pending.folder,folder)||!same(pending.path,dest)||pending.write!==write){
    pending={id:randomUUID(),folder,path:dest,write,expiresAt:Date.now()+600000};
    try{onBlocked({...pending});}catch{}
   }
   throw Object.assign(Error('folder_not_authorized: Caminho verificado. Confirma a pasta exacta no painel local em Definições > Pedido de acesso. Pasta: '+folder),{code:'folder_not_authorized',folder,requestId:pending.id});
  }
  let exists;
  try{rootOf(root,home,checkRead,checkWrite);exists=noLinks(dest,write);}
  catch(e){
   if(e.code==='ENOENT'||e.code==='ENOTDIR')throw Object.assign(Error('document_not_found: O ficheiro ou a pasta de destino não existe no caminho indicado: '+dest+'. Confirma a localização real através da pesquisa local.'),{code:'document_not_found'});
   throw e;
  }
  if(write&&exists)throw Error('Escolhe um novo nome para preservar o original.');
  if(!write&&(!exists||!fs.statSync(dest).isFile()))throw Object.assign(Error('document_not_found: O caminho não corresponde a um ficheiro.'),{code:'document_not_found'});
  for(const [v,scope] of [[dest,root],[key(dest),key(root)]])if(checkRead(v,home).level==='block'||(write&&checkWrite(v,scope,{exists:false}).level!=='safe'))throw Error('Documento protegido pela política nativa.');
  return dest;
 }
 function writeDocument(value,bytes,{signal}={}){
  const dest=documentPath(value,{write:true,signal});
  if(!/\.(?:docx|xlsx|pptx|txt|csv)$/i.test(dest)||!Buffer.isBuffer(bytes)||bytes.length===0||bytes.length>32*1024*1024)throw Error('Formato ou dimensão do documento de saída inválido.');
  const tmp=path.join(path.dirname(dest),'.alec-document-'+randomUUID()+'.tmp');
  try{
   fs.writeFileSync(tmp,bytes,{flag:'wx',mode:0o600});
   if(documentPath(value,{write:true,signal})!==dest)throw Error('permission_revoked');
   // Hard-link publication does not overwrite a newly appearing destination.
   fs.linkSync(tmp,dest);
   const verified=fs.readFileSync(dest).equals(bytes);
   if(!verified)throw Error('Documento gravado, mas verificação falhou; não repetir automaticamente.');
   return {path:dest,bytes:bytes.length,verified};
  }finally{try{fs.unlinkSync(tmp);}catch{}}
 }
 function panelRequest(m,{verified=false,updating=false}={}){
  if(!verified)return false;
  const action=m?.type;let receipt={ok:false,action};
  try{
   if(!local())throw Error('Termina a actividade remota antes de alterar permissões locais.');
   if(updating)throw Error('Termina a actualização antes de alterar permissões.');
   if(action==='alec_folder_grant'){
    grant(m.folder);receipt={ok:true,action,message:'Pasta autorizada e guardada. Repete o pedido.'};
   }else if(action==='alec_folder_grant_many'){
    grantMany(m.folders);receipt={ok:true,action,message:'Pastas seleccionadas autorizadas e guardadas. Repete o pedido.'};
   }else if(action==='alec_folder_grant_pending'||action==='alec_folder_dismiss_pending'){
    const request=pendingNow();
    if(!request||m.id!==request.id)throw Error('Pedido expirado ou alterado. Volta a verificar o documento.');
    if(action==='alec_folder_dismiss_pending'){pending=null;receipt={ok:true,action,message:'Pedido de acesso cancelado; nenhuma autorização concedida.'};}
    else{
     if(request.write&&!enabled())throw Error('Acções nativas desactivadas.');
     const folder=inspectUnapproved(request.path,request.write);
     if(!same(folder,request.folder))throw Error('A pasta do pedido mudou.');
     grantMany([folder]);pending=null;
     receipt={ok:true,action,message:'Pasta exacta autorizada e guardada: '+folder+'. Repete o pedido.'};
    }
   }else if(action==='alec_folder_revoke'){
    if(typeof m.folder!=='string')throw Error('Pasta inválida.');
    revoke(m.folder);receipt={ok:true,action,message:'Autorização adicional revogada.'};
   }else if(action==='alec_folder_check'){
    if(fault)throw Error('Registo de permissões inválido.');
    const r=rootOf(String(m.folder??'').trim().replace(/^"(.*)"$/,'$1'),home,checkRead,checkWrite);
    const matched=grants.find(g=>within(r,g));receipt={ok:!!matched,action,message:matched?'A pasta está abrangida pela autorização: '+matched:'A pasta existe, mas não está autorizada neste painel.'};
   }else return false;
  }catch(e){receipt={ok:false,action,message:String(e?.message||'Pedido recusado.').slice(0,350)};}
  lastPanel=receipt;return true;
 }
 function diagnose(value,{write=false,signal}={}){
  try{const dest=documentPath(value,{write,signal});return {authorized:true,path:dest,operation:write?'create':'read',note:'Autorização local confirmada; ainda não executou a operação.'};}
  catch(e){const code=typeof e.code==='string'?e.code:e.message==='native_actions_disabled'?'native_actions_disabled':e.message==='permission_revoked'?'permission_revoked':'path_rejected';return {authorized:false,code,reason:String(e.message).slice(0,400),...(code==='folder_not_authorized'?{folder:e.folder,requestId:e.requestId}:{}),note:'Nenhum documento foi lido ou criado. Não contornar a política.'};}
 }
 return Object.freeze({grant,revoke,write,documentPath,writeDocument,panelRequest,diagnose,snapshot:()=>({roots:[...grants],fault,lastPanel,pending:local()&&!fault&&pendingNow()?{...pending}:null})});
}
