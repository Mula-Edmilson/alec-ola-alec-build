// Personal read-only Google integration, restricted to fixed official endpoints.
// All account data stays local; only generic counts enter the notification inbox.
import {createServer} from 'node:http';
import {randomBytes,createHash} from 'node:crypto';
import {readCallback} from './alec-spotify.mjs';
const KEY='alec-google-refresh';
const GMAIL='https://www.googleapis.com/auth/gmail.metadata';
const CAL='https://www.googleapis.com/auth/calendar.events.readonly';
const bounded=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n;
const safe=m=>Object.assign(new Error(m),{safe:true});
const services=v=>({gmail:v?.gmail===true,calendar:v?.calendar===true});
const scopes=v=>[...(v.gmail?[GMAIL]:[]),...(v.calendar?[CAL]:[])];
export function googleClient(raw){
 let v;try{v=typeof raw==='string'&&raw.length<=16000?JSON.parse(raw).installed:null;}catch{}
 if(!v||!bounded(v.client_id,256)||!/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(v.client_id)||!bounded(v.client_secret,512))throw safe('Usa o JSON OAuth de uma aplicação Desktop da Google.');
 return {clientId:v.client_id,clientSecret:v.client_secret};
}
export function googleAuthorization(client,selection,redirect){
 const verifier=randomBytes(48).toString('base64url'),state=randomBytes(32).toString('base64url');
 const wanted=scopes(services(selection));if(!wanted.length)throw safe('Selecciona pelo menos um serviço.');
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 url.search=new URLSearchParams({client_id:client.clientId,redirect_uri:redirect,response_type:'code',scope:wanted.join(' '),access_type:'offline',prompt:'consent',state,code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')});
 return {url:url.href,verifier,state};
}
export function createGoogle({store,openUrl,changed=()=>{},receive=()=>{},notify=()=>{},allowed=()=>true,fetcher=fetch,now=Date.now}={}){
 let phase='disconnected',issue='',busy=false,credential=null,access=null,expires=0,server=null,timeout=null,enabled=false,next=0;
 let unread=null,seen=null,agenda=[],reminded=new Map(),pending=new Map(),last=null;
 const snapshot=()=>({phase,issue,busy,enabled,services:services(credential?.selection),unread,agenda:agenda.map(r=>({...r})),last});
 const emit=()=>changed();
 const clear=()=>{unread=null;seen=null;agenda=[];reminded.clear();pending.clear();last=null;};
 const stop=()=>{clearTimeout(timeout);timeout=null;if(server){server.close();server.closeAllConnections?.();server=null;}};
 const msg=e=>e?.safe?e.message:'Falha na comunicação Google.';
 const request=(url,opts={})=>fetcher(url,{...opts,redirect:'error',signal:AbortSignal.timeout(15000)});
 async function exchange(c,params){
  const r=await request('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.clientId,client_secret:c.clientSecret,...params})});
  if(!r.ok){if(r.status===400||r.status===401)throw safe('Autorização expirada ou inválida. Desliga e autoriza novamente.');throw safe('Google OAuth: HTTP '+r.status);}
  const v=await r.json(),refresh=v.refresh_token??c.refresh;
  if(!bounded(v.access_token,8192)||!bounded(refresh,8192)||!Number.isFinite(v.expires_in)||v.expires_in<=0||String(v.token_type).toLowerCase()!=='bearer')throw safe('Resposta OAuth incompleta.');
  if((params.grant_type==='authorization_code'||v.scope!==undefined)&&(!bounded(v.scope,4096)||!scopes(c.selection).every(s=>v.scope.split(/\s+/).includes(s))))throw safe('Permissões incompletas. Autoriza os serviços seleccionados.');
  if(!c.refresh||refresh!==c.refresh)await store.set(KEY,JSON.stringify({...c,refresh}));
  credential={...c,refresh};access=v.access_token;expires=now()+v.expires_in*1000;phase='connected';
 }
 async function api(url){
  if(!credential)throw safe('Conta Google desligada.');
  if(!access||expires<=now()+30000)await exchange(credential,{grant_type:'refresh_token',refresh_token:credential.refresh});
  const r=await request(url,{headers:{Authorization:'Bearer '+access}});
  if(r.status===401){access=null;expires=0;throw safe('Sessão Google expirada. Volta a verificar a ligação.');}
  if(!r.ok){if(r.status===403)throw safe('API Google desactivada ou permissão recusada.');if(r.status===429)throw safe('Limite de pedidos Google.');throw safe('Google API: HTTP '+r.status);}
  return r.json();
 }
 async function restore(){
  if(busy||phase==='authorizing')return false;busy=true;issue='';emit();
  try{
   const raw=await store.get(KEY);if(!raw)return false;
   const c=JSON.parse(raw);const check=googleClient(JSON.stringify({installed:{client_id:c.clientId,client_secret:c.clientSecret}}));
   const selection=services(c.selection);if(!bounded(c.refresh,8192)||!scopes(selection).length)throw safe('Credencial Google inválida.');
   credential={...check,refresh:c.refresh,selection};phase='saved';next=0;return true;
  }catch(e){issue=msg(e);return false;}finally{busy=false;emit();}
 }
 async function connect(raw,selection){
  if(busy||phase==='authorizing'||credential)return false;
  let c;try{c={...googleClient(raw),selection:services(selection)};if(!scopes(c.selection).length)throw safe('Selecciona pelo menos um serviço.');}catch(e){issue=msg(e);emit();return false;}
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
  server.listen(0,'127.0.0.1',()=>{if(phase!=='authorizing')return;try{redirect='http://127.0.0.1:'+server.address().port+'/callback';auth=googleAuthorization(c,c.selection,redirect);openUrl(auth.url);}catch{finish('Não foi possível abrir o navegador.');}});
  timeout=setTimeout(()=>{if(phase==='authorizing')finish('Autorização expirada.');},180000);timeout.unref?.();return true;
 }
 function setEnabled(v){enabled=v===true;next=0;if(!enabled){clear();}emit();}
 async function disconnect(){
  if(busy)return false;stop();enabled=false;clear();access=null;expires=0;credential=null;phase='disconnected';issue='';
  try{await store.delete(KEY);return true;}catch{issue='Não foi possível eliminar a credencial local. Revoga o acesso na Google.';return false;}finally{emit();}
 }
 function publish(app,count){
  if(count<=0)return;
  for(let left=count;left>0;left-=32)receive([{app,at:now(),count:Math.min(left,32),source:'google'}]);
  pending.set(app,Math.min(2500,(pending.get(app)||0)+count));
 }
 async function gmail(){
  const ids=new Set();let page=null;
  for(let i=0;i<5;i++){
   const q=new URLSearchParams({maxResults:'500',fields:'messages(id),nextPageToken'});
   q.append('labelIds','INBOX');q.append('labelIds','UNREAD');if(page)q.set('pageToken',page);
   const v=await api('https://gmail.googleapis.com/gmail/v1/users/me/messages?'+q);
   if(!v||typeof v!=='object'||(v.messages!==undefined&&!Array.isArray(v.messages)))throw safe('Resposta Gmail inválida.');
   for(const m of v.messages||[])if(bounded(m?.id,128))ids.add(m.id);
   page=v.nextPageToken||null;if(!page)break;if(!bounded(page,2048))throw safe('Página Gmail inválida.');
  }
  if(!enabled)return;
  if(page){seen=null;unread=null;throw safe('Mais de 2500 mensagens por ler. Monitorização Gmail temporariamente limitada.');}
  unread=ids.size;
  if(seen!==null){const count=[...ids].filter(id=>!seen.has(id)).length;publish('Gmail',count);}
  // Baseline first scan and bounded observed ID cache. Re-marking old mail may appear new.
  seen=new Set([...(seen||[]),...ids].slice(-10000));
 }
 async function calendar(){
  const t=now(),q=new URLSearchParams({timeMin:new Date(t).toISOString(),timeMax:new Date(t+86400000).toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'100',fields:'items(id,status,summary,start(dateTime,date)),nextPageToken'});
  const v=await api('https://www.googleapis.com/calendar/v3/calendars/primary/events?'+q);
  if(!enabled)return;
  if(!v||typeof v!=='object'||(v.items!==undefined&&!Array.isArray(v.items)))throw safe('Resposta Calendar inválida.');
  agenda=(v.items||[]).filter(e=>e?.status!=='cancelled'&&bounded(e?.id,1024)&&(e.start?.dateTime||e.start?.date)).map(e=>({id:e.id,title:typeof e.summary==='string'?e.summary.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,150):'Compromisso',start:e.start.dateTime||e.start.date,allDay:!e.start.dateTime})).slice(0,100);
  let count=0;
  for(const e of agenda){if(e.allDay)continue;const start=Date.parse(e.start),key=e.id+'|'+e.start;if(Number.isFinite(start)&&start>=t&&start-t<=900000&&!reminded.has(key)){reminded.set(key,start);count++;}}
  for(const [k,start] of reminded)if(start<t-86400000)reminded.delete(k);
  publish('Google Calendar',count);
  if(v.nextPageToken)throw safe('Agenda limitada aos primeiros 100 eventos.');
 }
 function flush(){if(!enabled||!allowed()||!pending.size)return;for(const [app,count] of pending){notify(app,count);pending.delete(app);}}
 async function tick({manual=false}={}){
  if(busy||!enabled||!credential||phase==='authorizing')return false;
  flush();if(!manual&&now()<next)return false;
  busy=true;issue='';next=now()+60000;emit();
  try{
   const errors=[];if(credential.selection.gmail)try{await gmail();}catch(e){errors.push(msg(e));}
   if(credential.selection.calendar&&enabled)try{await calendar();}catch(e){errors.push(msg(e));}
   if(errors.length){issue=errors.join(' ');next=now()+120000;}
   if(enabled){last=now();flush();}return !errors.length;
  }finally{busy=false;emit();}
 }
 return {snapshot,restore,connect,disconnect,setEnabled,tick};
}
