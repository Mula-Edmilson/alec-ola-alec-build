// Local presentation only. No model-produced steps, commands, paths, goals or raw output.
import { randomUUID } from 'node:crypto';
const MAX_BYTES=750_000;
const LABELS=Object.freeze({web_search:'Pesquisar na Internet',web_fetch:'Consultar página',alec_visual_search_images:'Pesquisar imagens',open:'Abrir aplicação ou ficheiro',read_file:'Ler ficheiro',list_files:'Listar ficheiros',search_files:'Pesquisar ficheiros',write_file:'Escrever ficheiro',run_command:'Executar comando',act_in_app:'Interagir com aplicação',list_windows:'Consultar janelas',window_control:'Gerir janela',screenshot:'Capturar ecrã',see_screen:'Consultar ecrã',alec_webcam_capture:'Capturar fotografia',alec_mission:'Gerir missão',send_agent:'Delegar tarefa',background_agent:'Agente em segundo plano',alec_github_work:'Trabalho GitHub',alec_github_inspect:'Consultar GitHub',alec_agent_open:'Abrir agente',alec_agent_status:'Consultar agente',alec_transform_skill:'Executar competência',alec_js_repair:'Verificar reparação',alec_administrative_operation:'Operação administrativa'});
export const labelFor=name=>Object.hasOwn(LABELS,name)?LABELS[name]:typeof name==='string'&&name.startsWith('alec_document_')?'Processar documento':'Operação ALEC';
const states=new Set(['ready','running','paused','failed','completed','cancelled']);
const stepStates=new Set(['pending','running','verified','failed','uncertain']);
export function safeMissions(items){
 return (Array.isArray(items)?items:[]).filter(m=>m&&typeof m.id==='string'&&states.has(m.state)&&Array.isArray(m.steps)).sort((a,b)=>Number(b.state==='running'||b.state==='paused')-Number(a.state==='running'||a.state==='paused')).slice(0,50).map(m=>({id:m.id.slice(0,80),state:m.state,total:m.steps.length,verified:m.steps.filter(s=>s.state==='verified').length,steps:m.steps.slice(0,40).map(s=>({label:labelFor(s.operation),state:stepStates.has(s.state)?s.state:'uncertain'}))}));
}
export function createVisualFeed({send,allowed=()=>true}){
 const running=new Map(), tracked=new Set(), ordered=new Map(), pendingImages=new Map(); const epoch=randomUUID();let seq=0,last='';
 const emit=(event)=>{if(!allowed())return false;try{send({...event,epoch,seq:++seq});return true;}catch{return false;}};
 return {
  start(mode,id,name){if(!allowed()||typeof id!=='string')return;const key=mode+':'+id; if(running.has(key))return; if(running.size>=64){const oldest=running.keys().next().value; const item=running.get(oldest);running.delete(oldest);emit({...item,state:'uncertain'});}
   const item={kind:'operation',id:randomUUID(),mode,label:labelFor(name),state:'running'};running.set(key,item);emit(item);},
  end(mode,id,state){const key=mode+':'+id,item=running.get(key);if(!item)return;running.delete(key);emit({...item,state:['verified','completed','failed','cancelled','uncertain'].includes(state)?state:'uncertain'});},
  agent(a){if(!allowed()||!a||typeof a.id!=='string')return;const key='Fundo:'+a.id;const item=running.get(key);
   if(a.state==='working'||a.state==='waiting'){if(!item)this.start('Fundo',a.id,'background_agent');const next=running.get(key);const state=a.state==='waiting'?'paused':'running';if(next&&next.state!==state){next.state=state;emit({...next});}}
   else if(item)this.end('Fundo',a.id,a.state==='done'?'completed':a.state==='stopped'?'cancelled':a.state==='failed'?'failed':'uncertain');},
  settle(mode,state='uncertain'){for(const [key,item] of running){if(item.mode!==mode)continue;running.delete(key);emit({...item,state});}},
  missions(items,{sync=false}={}){if(!allowed())return;const safe=safeMissions(items);const ids=new Set(safe.map(m=>m.id));for(const id of tracked)if(!ids.has(id)){tracked.delete(id);ordered.delete(id);}
   for(const m of safe){if(m.state==='running'||m.state==='paused')tracked.add(m.id);if(!tracked.has(m.id))continue;const prev=ordered.get(m.id);if(JSON.stringify(prev)!==JSON.stringify(m)){ordered.delete(m.id);ordered.set(m.id,m);}}
   while(ordered.size>12){const id=ordered.keys().next().value;ordered.delete(id);tracked.delete(id);}
   const missions=[...ordered.values()].reverse().sort((a,b)=>Number(b.state==='running')-Number(a.state==='running')).slice(0,3);const signature=JSON.stringify(missions);if(sync||signature!==last){last=signature;emit({kind:'missions',missions});}},
  images(images,signal){if(!images.length||!allowed()||signal?.aborted||pendingImages.size>=2)return Promise.resolve(false);
   const id=randomUUID();return new Promise(resolve=>{let timer;const finish=value=>{if(!pendingImages.has(id))return;pendingImages.delete(id);clearTimeout(timer);signal?.removeEventListener('abort',abort);resolve(value&&allowed()&&!signal?.aborted);};const abort=()=>finish(false);pendingImages.set(id,finish);signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(abort,6000);if(!emit({kind:'images',id,images:images.slice(0,3)}))finish(false);});},
  ack(e){if(allowed()&&e?.epoch===epoch&&typeof e.id==='string'&&e.rendered===true)pendingImages.get(e.id)?.(true);},
  capture(src){if(typeof src!=='string'||src.length>Math.ceil(MAX_BYTES*4/3)+64)return false;const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(src);if(!m||!validRaster(Buffer.from(m[2],'base64'),m[1]))return false;return emit({kind:'capture',id:randomUUID(),src});}
 };
}
const validRaster=(b,kind)=>b.length>12&&b.length<=MAX_BYTES&&(kind==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):kind==='jpeg'?b[0]===255&&b[1]===216&&b[2]===255:kind==='webp'?b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP':false);
const clean=(s,max)=>String(s??'').replace(/<[^>]*>/g,' ').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
function safeThumb(value){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='upload.wikimedia.org'&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith('/wikipedia/commons/')?u.href:null;}catch{return null;}}
async function bounded(response,max){if(!response.ok||!response.body)throw Error('visual_source_unavailable');const length=Number(response.headers.get('content-length'));if(length>max){await response.body.cancel();throw Error('visual_size_limit');}const reader=response.body.getReader();let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('visual_size_limit');chunks.push(Buffer.from(value));}return Buffer.concat(chunks);}finally{await reader.cancel().catch(()=>{});}}
export async function searchVisualImages(query,{signal,fetcher=fetch,allowed=()=>true}={}){
 if(typeof query!=='string'||!query.trim()||query.length>160)throw Error('visual_query_invalid');
 const timeout=AbortSignal.timeout(18000),abort=signal?AbortSignal.any([timeout,signal]):timeout;
 const check=()=>{abort.throwIfAborted();if(!allowed())throw Error('visual_permission_revoked');};
 const headers={'User-Agent':'ALECDesktop/1.0 (https://www.edmilsonmula.com)'};
 const load=async(url,max)=>{check();const response=await fetcher(url,{signal:abort,redirect:'error',headers});return {bytes:await bounded(response,max),type:response.headers.get('content-type')||''};};
 const url=new URL('https://commons.wikimedia.org/w/api.php');url.search=new URLSearchParams({action:'query',generator:'search',gsrnamespace:'6',gsrsearch:query.trim(),gsrlimit:'6',prop:'imageinfo',iiprop:'url|mime|thumbmime|extmetadata',iiurlwidth:'640',iiextmetadatafilter:'LicenseShortName|Artist',format:'json',formatversion:'2'}).toString();
 const metadata=JSON.parse((await load(url.href,512_000)).bytes.toString('utf8'));const pages=Array.isArray(metadata.query?.pages)?metadata.query.pages.slice(0,6):[];const images=[];
 for(const page of pages){check();if(images.length>=3)break;const info=page.imageinfo?.[0],thumb=safeThumb(info?.thumburl);if(!thumb||typeof page.title!=='string'||!page.title.startsWith('File:'))continue;
  try{const {bytes,type}=await load(thumb,MAX_BYTES);const kind=type.split(';')[0].trim().replace(/^image\//,'');if(!validRaster(bytes,kind))continue;
   const license=clean(info.extmetadata?.LicenseShortName?.value,100),artist=clean(info.extmetadata?.Artist?.value,180);if(!license)continue;
   images.push({title:clean(page.title.slice(5),180),license,artist:artist||'Consultar ficha da imagem',source:'https://commons.wikimedia.org/wiki/'+encodeURIComponent(page.title.replace(/ /g,'_')),src:'data:image/'+kind+';base64,'+bytes.toString('base64')});
  }catch(e){check();}
 }
 check();return images;
}
