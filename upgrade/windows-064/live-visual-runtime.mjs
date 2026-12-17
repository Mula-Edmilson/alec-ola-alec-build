// Local presentation only. No model-produced steps, commands, paths, goals or raw output.
import { randomUUID } from 'node:crypto';
const MAX_BYTES=750_000, CAPTURE_BYTES=2_000_000;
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
  start(mode,id,name,args){if(!allowed()||typeof id!=='string')return;const key=mode+':'+id; if(running.has(key))return; if(running.size>=64){const oldest=running.keys().next().value; const item=running.get(oldest);running.delete(oldest);emit({...item,state:'uncertain'});}
   const item={kind:'operation',id:randomUUID(),mode,label:labelFor(name),state:'running',at:Date.now(),...(operationPreview(name,args)?{preview:operationPreview(name,args)}:{})};running.set(key,item);emit(item);},
  end(mode,id,state,result){const key=mode+':'+id,item=running.get(key);if(!item)return;running.delete(key);emit({...item,at:Date.now(),...(item.preview&&operationSummary(result)?{preview:item.preview+'\n'+operationSummary(result)}:{}),state:['verified','completed','failed','cancelled','uncertain'].includes(state)?state:'uncertain'});},
  agent(a){if(!allowed()||!a||typeof a.id!=='string')return;const key='Fundo:'+a.id;const item=running.get(key);
   if(a.state==='working'||a.state==='waiting'){if(!item)this.start('Fundo',a.id,'background_agent');const next=running.get(key);const state=a.state==='waiting'?'paused':'running';if(next&&next.state!==state){next.state=state;emit({...next});}}
   else if(item)this.end('Fundo',a.id,a.state==='done'?'completed':a.state==='stopped'?'cancelled':a.state==='failed'?'failed':'uncertain');},
  settle(mode,state='uncertain'){for(const [key,item] of running){if(item.mode!==mode)continue;running.delete(key);emit({...item,state});}},
  missions(items,{sync=false}={}){if(!allowed())return;const safe=safeMissions(items);const ids=new Set(safe.map(m=>m.id));for(const id of tracked)if(!ids.has(id)){tracked.delete(id);ordered.delete(id);}
   for(const m of safe){if(m.state==='running'||m.state==='paused')tracked.add(m.id);if(!tracked.has(m.id))continue;const prev=ordered.get(m.id);if(JSON.stringify(prev)!==JSON.stringify(m)){ordered.delete(m.id);ordered.set(m.id,m);}}
   while(ordered.size>12){const id=ordered.keys().next().value;ordered.delete(id);tracked.delete(id);}
   const missions=[...ordered.values()].reverse().sort((a,b)=>Number(b.state==='running')-Number(a.state==='running')).slice(0,3);const signature=JSON.stringify(missions);if(sync||signature!==last){last=signature;emit({kind:'missions',missions});}},
  images(images,signal){if(!images.length||!allowed()||signal?.aborted||pendingImages.size>=2)return Promise.resolve(0);
   const id=randomUUID();return new Promise(resolve=>{let timer;const finish=value=>{if(!pendingImages.has(id))return;pendingImages.delete(id);clearTimeout(timer);signal?.removeEventListener('abort',abort);resolve(allowed()&&!signal?.aborted?value:0);};const abort=()=>finish(0);pendingImages.set(id,finish);signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(abort,6000);if(!emit({kind:'images',id,images:images.slice(0,3)}))finish(0);});},
  ack(e){if(allowed()&&e?.epoch===epoch&&typeof e.id==='string'&&e.rendered===true)pendingImages.get(e.id)?.(Number.isSafeInteger(e.count)&&e.count>0&&e.count<=3?e.count:0);},
  capture(src){if(typeof src!=='string'||src.length>Math.ceil(CAPTURE_BYTES*4/3)+64)return false;const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(src);if(!m||!validRaster(Buffer.from(m[2],'base64'),m[1],CAPTURE_BYTES))return false;return emit({kind:'capture',id:randomUUID(),src});}
 };
}
const validRaster=(b,kind,max=MAX_BYTES)=>b.length>12&&b.length<=max&&(kind==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):kind==='jpeg'?b[0]===255&&b[1]===216&&b[2]===255:kind==='webp'?b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP':false);
const clean=(s,max)=>String(s??'').replace(/<[^>]*>/g,' ').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
function safeThumb(value){try{const u=new URL(value);return u.protocol==='https:'&&['upload.wikimedia.org','thumb.wikimedia.org'].includes(u.hostname)&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith('/wikipedia/commons/')?u.href:null;}catch{return null;}}
async function bounded(response,max){if(!response.ok||!response.body)throw Error('visual_source_unavailable');const length=Number(response.headers.get('content-length'));if(length>max){await response.body.cancel();throw Error('visual_size_limit');}const reader=response.body.getReader();let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('visual_size_limit');chunks.push(Buffer.from(value));}return Buffer.concat(chunks);}finally{await reader.cancel().catch(()=>{});}}
export async function searchVisualImages(query,{signal,fetcher=fetch,allowed=()=>true}={}){
 if(typeof query!=='string'||!query.trim()||query.length>160)throw Error('visual_query_invalid');
 const timeout=AbortSignal.timeout(40000),abort=signal?AbortSignal.any([timeout,signal]):timeout;
 const check=()=>{abort.throwIfAborted();if(!allowed())throw Error('visual_permission_revoked');};
 const headers={'User-Agent':'ALECDesktop/1.0 (https://www.edmilsonmula.com)'};
 const load=async(url,max)=>{check();let current=url; for(let i=0;i<3;i++){check();const response=await fetcher(current,{signal:AbortSignal.any([abort,AbortSignal.timeout(12000)]),redirect:'manual',headers});if([301,302,303,307,308].includes(response.status)){const location=response.headers.get('location');await response.body?.cancel();if(!safeThumb(current)||!location)throw Error('visual_redirect_denied');current=safeThumb(new URL(location,current).href);if(!current)throw Error('visual_redirect_denied');continue;}return {bytes:await bounded(response,max),type:response.headers.get('content-type')||''};}throw Error('visual_redirect_limit');};
 const url=new URL('https://commons.wikimedia.org/w/api.php');url.search=new URLSearchParams({action:'query',generator:'search',gsrnamespace:'6',gsrsearch:query.trim(),gsrlimit:'6',prop:'imageinfo',iiprop:'url|mime|thumbmime|extmetadata',iiurlwidth:'500',iiextmetadatafilter:'LicenseShortName|Artist',format:'json',formatversion:'2'}).toString();
 let metadata;for(let i=0;i<2;i++){metadata=JSON.parse((await load(url.href,512_000)).bytes.toString('utf8'));if(!metadata.error)break;if(i===1)throw Error('visual_source_unavailable:'+clean(metadata.error.code,80));await new Promise(r=>setTimeout(r,1200));check();if(metadata.error.code==='cirrussearch-too-busy-error'&&!query.includes(',')){const alternate=query.trim().replace(/\s+(\S+)$/,', $1');url.searchParams.set('gsrsearch',alternate);}}const pages=Array.isArray(metadata.query?.pages)?metadata.query.pages.sort((a,b)=>(a.index??999)-(b.index??999)).slice(0,6):[];const images=[];
 for(const page of pages){check();if(images.length>=3)break;const info=page.imageinfo?.[0],thumb=safeThumb(info?.thumburl);if(!thumb||typeof page.title!=='string'||!page.title.startsWith('File:'))continue;
  try{const {bytes,type}=await load(thumb,MAX_BYTES);const kind=type.split(';')[0].trim().replace(/^image\//,'');if(!validRaster(bytes,kind))continue;
   const license=clean(info.extmetadata?.LicenseShortName?.value,100),artist=clean(info.extmetadata?.Artist?.value,180);if(!license)continue;
   images.push({title:clean(page.title.slice(5),180),license,artist:artist||'Consultar ficha da imagem',source:'https://commons.wikimedia.org/wiki/'+encodeURIComponent(page.title.replace(/ /g,'_')),src:'data:image/'+kind+';base64,'+bytes.toString('base64')});
  }catch(e){check();}
 }
 check();return images;
}


export function publicImageIntent(input){
 if(typeof input!=='string'||input.length>300)return null;
 const text=input.trim().replace(/^\s*(?:ol[aá]|ok)?\s*alec[,!: ]+/i,'').replace(/[?.!]+$/,'').trim();
 const m=/^(?:mostra(?:-me| me)?|mostre(?:-me| me)?|mostrar|pesquisa(?:-me)?|procura(?:-me)?|encontra(?:-me)?|show(?: me)?|find|search for)\s+(?:(?:\d+|duas|tr[eê]s|algumas|v[aá]rias|some|three)\s+)?(?:imagens|fotos|fotografias|images|photos)\s+(?:d[aeo]s?|sobre|of)\s+(.+)$/iu.exec(text);
 if(!m)return null;
 const query=m[1].replace(/,\s*em\s+/giu,', ').replace(/;+/g,' ').replace(/\s+/g,' ').trim();
 if(!query||query.length>160||/[:@\\/]|\b(?:senha|password|token|secret|segredo|credencial|chave|api|privad[oa]s?|meu[s]?|minha[s]?|pessoal|ficheiro[s]?|arquivo[s]?|pasta[s]?|ecra|screen|desktop|camara|webcam|private|my|our|cpf|nuit)\b/iu.test(query.normalize('NFD').replace(/\p{M}/gu,'')))return null;
 return query;
}

export function operationPreview(name,args){
 if(name!=='run_command')return '';
 const cmd=typeof args?.command==='string'?args.command:typeof args?.cmd==='string'?args.cmd:'';
 const m=/^\s*(node --test|npm test|npm run build|dotnet test|dotnet build|cargo test|cargo build|pytest)(?=\s|$)/i.exec(cmd);
 return m?'> '+m[1]:'';
}
export function operationSummary(value){
 let result=value;
 if(typeof result==='string'&&result.length<100000){try{result=JSON.parse(result);}catch{return '';}}
 if(!result||typeof result!=='object')return '';
 const exit=result.exitCode??result.exit_code??result.code;
 const lines=Number.isInteger(exit)?['Código de saída: '+exit]:[];
 const output=result.stdout??result.output;
 if(typeof output==='string'){for(const line of output.slice(-20000).split(/\r?\n/)){if(/^\s*(?:# (?:tests|pass|fail) \d+|Testes?: \d+\/\d+|Tests: \d+ passed(?:, \d+ failed)?|Build succeeded\.?|Build failed\.?)\s*$/i.test(line))lines.push(line.trim());}}
 return lines.slice(0,5).join('\n');
}
