// Personal read-only Microsoft integration, restricted to fixed official endpoints.
// All account data stays local; only generic counts enter the notification inbox.
import {createServer} from 'node:http';
import {randomBytes,createHash} from 'node:crypto';
import {readCallback} from './alec-spotify.mjs';
const KEY='alec-microsoft-refresh';
const MAIL='Mail.ReadBasic';
const CAL='Calendars.ReadBasic';
const bounded=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n;
const safe=m=>Object.assign(new Error(m),{safe:true});
const services=v=>({outlook:v?.outlook===true,calendar:v?.calendar===true});
const scopes=v=>[...(v.outlook?[MAIL]:[]),...(v.calendar?[CAL]:[])];
export function microsoftClient(raw){
 if(typeof raw!=='string'||!/^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/.test(raw))throw safe('Client ID Microsoft inválido.');
 return {clientId:raw};
}
export function microsoftAuthorization(client,selection,redirect){
 const verifier=randomBytes(48).toString('base64url'),state=randomBytes(32).toString('base64url');
 const wanted=scopes(services(selection));if(!wanted.length)throw safe('Selecciona pelo menos um serviço.');
 const url=new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
 url.search=new URLSearchParams({client_id:client.clientId,redirect_uri:redirect,response_type:'code',scope:['offline_access',...wanted].join(' '),response_mode:'query',prompt:'select_account',state,code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')});
 return {url:url.href,verifier,state};
}
export function createMicrosoft({store,openUrl,changed=()=>{},receive=()=>{},notify=()=>{},allowed=()=>true,fetcher=fetch,now=Date.now}={}){
 let phase='disconnected',issue='',busy=false,credential=null,access=null,expires=0,server=null,timeout=null,enabled=false,next=0;
 let unread=null,seen=null,agenda=[],reminded=new Map(),pending=new Map(),last=null;
 const snapshot=()=>({phase,issue,busy,enabled,services:services(credential?.selection),unread,agenda:agenda.map(r=>({...r})),last});
 const emit=()=>changed();
 const clear=()=>{unread=null;seen=null;agenda=[];reminded.clear();pending.clear();last=null;};
 const stop=()=>{clearTimeout(timeout);timeout=null;if(server){server.close();server.closeAllConnections?.();server=null;}};
 const msg=e=>e?.safe?e.message:'Falha na comunicação Microsoft.';
 const request=(url,opts={})=>fetcher(url,{...opts,redirect:'error',signal:AbortSignal.timeout(15000)});
 async function exchange(c,params){
  const r=await request('https://login.microsoftonline.com/common/oauth2/v2.0/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.clientId,scope:['offline_access',...scopes(c.selection)].join(' '),...params})});
  if(!r.ok){if(r.status===400||r.status===401)throw safe('Autorização expirada ou inválida. Desliga e autoriza novamente.');throw safe('Microsoft OAuth: HTTP '+r.status);}
  const v=await r.json(),refresh=v.refresh_token??c.refresh;
  if(!bounded(v.access_token,8192)||!bounded(refresh,8192)||!Number.isFinite(v.expires_in)||v.expires_in<=0||String(v.token_type).toLowerCase()!=='bearer')throw safe('Resposta OAuth incompleta.');
  if((params.grant_type==='authorization_code'||v.scope!==undefined)&&(!bounded(v.scope,4096)||!scopes(c.selection).every(s=>v.scope.toLowerCase().split(/\s+/).some(x=>x===s.toLowerCase()||x==='https://graph.microsoft.com/'+s.toLowerCase()))))throw safe('Permissões incompletas. Autoriza os serviços seleccionados.');
  if(!c.refresh||refresh!==c.refresh)await store.set(KEY,JSON.stringify({...c,refresh}));
  credential={...c,refresh};access=v.access_token;expires=now()+v.expires_in*1000;phase='connected';
 }
 async function api(url){
  if(!credential)throw safe('Conta Microsoft desligada.');
  if(!access||expires<=now()+30000)await exchange(credential,{grant_type:'refresh_token',refresh_token:credential.refresh});
  const r=await request(url,{headers:{Authorization:'Bearer '+access,Prefer:'outlook.timezone="UTC", IdType="ImmutableId"'}});
  if(r.status===401){access=null;expires=0;throw safe('Sessão Microsoft expirada. Volta a verificar a ligação.');}
  if(!r.ok){if(r.status===403)throw safe('API Microsoft desactivada ou permissão recusada.');if(r.status===429){const delay=Number(r.headers.get('Retry-After'));next=Math.max(next,now()+Math.min(86400,Math.max(120,Number.isFinite(delay)?delay:120))*1000);throw safe('Limite de pedidos Microsoft.');}throw safe('Microsoft API: HTTP '+r.status);}
  return r.json();
 }
 async function restore(){
  if(busy||phase==='authorizing')return false;busy=true;issue='';emit();
  try{
   const raw=await store.get(KEY);if(!raw)return false;
   const c=JSON.parse(raw);const check=microsoftClient(c.clientId);
   const selection=services(c.selection);if(!bounded(c.refresh,8192)||!scopes(selection).length)throw safe('Credencial Microsoft inválida.');
   credential={...check,refresh:c.refresh,selection};phase='saved';next=0;return true;
  }catch(e){issue=msg(e);return false;}finally{busy=false;emit();}
 }
 async function connect(raw,selection){
  if(busy||phase==='authorizing'||credential)return false;
  let c;try{c={...microsoftClient(raw),selection:services(selection)};if(!scopes(c.selection).length)throw safe('Selecciona pelo menos um serviço.');}catch(e){issue=msg(e);emit();return false;}
  if(store.kind==='none'||store.kind==='test-file'){issue='Armazenamento seguro indisponível.';emit();return false;}
  phase='authorizing';issue='';emit();let auth,redirect;
  const finish=m=>{stop();phase='disconnected';issue=m;emit();};
  server=createServer((req,res)=>{
   res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'");res.setHeader('Content-Type','text/plain; charset=utf-8');
   let cb=null;try{if(auth&&req.method==='GET'&&req.headers.host===new URL(redirect).host)cb=readCallback(req.url,auth.state,redirect);}catch{}
   if(!cb||phase!=='authorizing'){res.statusCode=400;res.end('Pedido inválido.');return;}
   if(cb.denied){res.end('Cancelado.');finish('Autorização cancelada.');return;}
   phase='exchanging';busy=true;res.end('Pedido recebido. Volta ao ALEC para verificar.');stop();emit();
   void exchange(c,{grant_type:'authorization_code',code:cb.code,redirect_uri:redirect,code_verifier:auth.verifier}).then(()=>{enabled=true;next=0;}).catch(e=>{phase='disconnected';issue=msg(e);}).finally(()=>{busy=false;emit();});
  });
  server.on('error',()=>finish('Não foi possível abrir o retorno OAuth local.'));
  server.listen(0,'localhost',()=>{if(phase!=='authorizing')return;try{redirect='http://localhost:'+server.address().port+'/';auth=microsoftAuthorization(c,c.selection,redirect);openUrl(auth.url);}catch{finish('Não foi possível abrir o navegador.');}});
  timeout=setTimeout(()=>{if(phase==='authorizing')finish('Autorização expirada.');},180000);timeout.unref?.();return true;
 }
 function setEnabled(v){enabled=v===true;next=0;if(!enabled){clear();}emit();}
 async function disconnect(){
  if(busy)return false;stop();enabled=false;clear();access=null;expires=0;credential=null;phase='disconnected';issue='';
  try{await store.delete(KEY);return true;}catch{issue='Não foi possível eliminar a credencial local. Revoga o acesso na Microsoft.';return false;}finally{emit();}
 }
 function publish(app,count){
  if(count<=0)return;
  for(let left=count;left>0;left-=32)receive([{app,at:now(),count:Math.min(left,32),source:'microsoft'}]);
  pending.set(app,Math.min(2500,(pending.get(app)||0)+count));
 }
 function graphPage(raw,path){
  let u;try{u=new URL(raw);}catch{throw safe('Página Microsoft Graph inválida.');}
  if(u.origin!=='https://graph.microsoft.com'||u.pathname!==path||u.username||u.password||u.hash||u.href.length>16384)throw safe('Página Microsoft Graph inválida.');
  return u.href;
 }
 async function outlook(){
  const path='/v1.0/me/mailFolders/inbox/messages',ids=new Set();
  let page='https://graph.microsoft.com'+path+'?'+new URLSearchParams({'$select':'id,isRead','$filter':'isRead eq false','$top':'100'});
  for(let i=0;i<25&&page;i++){
   const v=await api(graphPage(page,path));
   if(!Array.isArray(v?.value))throw safe('Resposta Outlook inválida.');
   for(const m of v.value)if(m.isRead===false&&bounded(m.id,2048))ids.add(m.id);
   page=v['@odata.nextLink']||null;
  }
  if(!enabled)return;
  if(page){seen=null;unread=null;throw safe('Mais de 2500 mensagens por ler; monitorização limitada.');}
  unread=ids.size;if(seen!==null)publish('Outlook',[...ids].filter(id=>!seen.has(id)).length);
  seen=new Set([...(seen||[]),...ids].slice(-10000));
 }
 async function calendar(){
  const t=now(),path='/v1.0/me/calendarView',q=new URLSearchParams({startDateTime:new Date(t).toISOString(),endDateTime:new Date(t+86400000).toISOString(),'$select':'id,subject,start,isAllDay,isCancelled','$top':'100'});
  const v=await api(graphPage('https://graph.microsoft.com'+path+'?'+q,path));
  if(!enabled)return;
  if(!Array.isArray(v?.value))throw safe('Resposta Calendar inválida.');
  agenda=v.value.filter(e=>e?.isCancelled!==true&&bounded(e?.id,2048)&&bounded(e.start?.dateTime,80)&&e.start.timeZone==='UTC').map(e=>({id:e.id,title:typeof e.subject==='string'?e.subject.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,150):'Compromisso',start:e.isAllDay?e.start.dateTime.slice(0,10):e.start.dateTime.replace(/(\.\d{3})\d+$/,'$1').replace(/Z?$/,'Z'),allDay:e.isAllDay===true})).slice(0,100);
  let count=0;for(const e of agenda){if(e.allDay)continue;const start=Date.parse(e.start),key=e.id+'|'+e.start;if(Number.isFinite(start)&&start>=t&&start-t<=900000&&!reminded.has(key)){reminded.set(key,start);count++;}}
  for(const [k,start] of reminded)if(start<t-86400000)reminded.delete(k);
  publish('Microsoft Calendar',count);
  if(v['@odata.nextLink'])throw safe('Agenda limitada aos primeiros 100 eventos.');
 }
 function flush(){if(!enabled||!allowed()||!pending.size)return;for(const [app,count] of pending){notify(app,count);pending.delete(app);}}
 async function tick({manual=false}={}){
  if(busy||!enabled||!credential||phase==='authorizing')return false;
  flush();if(!manual&&now()<next)return false;
  busy=true;issue='';next=now()+60000;emit();
  try{
   const errors=[];if(credential.selection.outlook)try{await outlook();}catch(e){errors.push(msg(e));}
   if(credential.selection.calendar&&enabled)try{await calendar();}catch(e){errors.push(msg(e));}
   if(errors.length){issue=errors.join(' ');next=Math.max(next,now()+120000);}
   if(enabled){last=now();flush();}return !errors.length;
  }finally{busy=false;emit();}
 }
 return {snapshot,restore,connect,disconnect,setEnabled,tick};
}
