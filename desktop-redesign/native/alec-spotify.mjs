// Local, user-operated Spotify Web API client. No Spotify content enters a model.
import {createServer} from 'node:http';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
const SECRET='alec-spotify-refresh';
export const REDIRECT='http://127.0.0.1:43817/callback';
const SCOPES='user-read-playback-state user-read-currently-playing user-modify-playback-state';
const idOk=s=>typeof s==='string'&&/^[a-zA-Z0-9]{22}$/.test(s);
const clientOk=s=>typeof s==='string'&&/^[a-fA-F0-9]{32}$/.test(s);
const clean=(s,n=150)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,n):'';
const same=(a,b)=>typeof a==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export function makeAuthorization(clientId,{redirect=REDIRECT,random=randomBytes}={}){
 if(!clientOk(clientId))throw Error('Client ID inválido.');
 const verifier=random(48).toString('base64url'),state=random(32).toString('base64url');
 const challenge=createHash('sha256').update(verifier).digest('base64url');
 const url=new URL('https://accounts.spotify.com/authorize');
 url.search=new URLSearchParams({client_id:clientId,response_type:'code',redirect_uri:redirect,scope:SCOPES,state,code_challenge_method:'S256',code_challenge:challenge});
 return {url:url.href,verifier,state};
}
export function readCallback(raw,expected,redirect=REDIRECT){
 const u=new URL(raw,redirect),r=new URL(redirect);
 if(u.origin!==r.origin||u.pathname!==r.pathname||u.searchParams.getAll('state').length!==1||!same(u.searchParams.get('state'),expected))return null;
 if(u.searchParams.has('error'))return {denied:true};
 const code=u.searchParams.get('code');
 return u.searchParams.getAll('code').length===1&&code&&code.length<=4096?{code}:null;
}
export function createSpotify({store,openUrl,changed=()=>{},fetcher=fetch,now=Date.now,redirect=REDIRECT}={}){
 let clientId='',token=null,expires=0,refresh=null,phase='disconnected',issue='',busy=false,track=null,results=[],cooldown=0,server=null,timer=null;
 const snapshot=()=>({phase,issue,busy,clientId,track:track?{...track}:null,results:results.map(x=>({...x})),redirect});
 const emit=()=>changed();
 const clearContent=()=>{track=null;results=[];};
 const stopListener=()=>{clearTimeout(timer);timer=null;if(server){server.close();server.closeAllConnections?.();server=null;}};
 const errorMessage=e=>e instanceof Error&&e.safe===true?e.message:'Não foi possível comunicar com Spotify.';
 const fail=m=>Object.assign(new Error(m),{safe:true});
 function httpError(r){
  if(r.status===429){const seconds=Number(r.headers.get('retry-after'));cooldown=now()+Math.min(86400,Math.max(1,Number.isFinite(seconds)&&seconds>0?seconds:30))*1000;return fail('Limite de pedidos Spotify. Tenta mais tarde.');}
  if(r.status===403)return fail('Spotify recusou a permissão. Confirma Premium e acesso à aplicação.');
  if(r.status===404)return fail('Recurso ou dispositivo Spotify indisponível. Abre o leitor.');
  if(r.status===401)return fail('Sessão Spotify expirada. Liga novamente.');
  if(r.status===400)return fail('Pedido Spotify rejeitado. Confirma a configuração e o dispositivo.');
  return fail('Spotify indisponível (HTTP '+r.status+').');
 }
 async function request(url,opts){
  if(now()<cooldown)throw fail('Limite de pedidos Spotify. Tenta mais tarde.');
  return fetcher(url,{...opts,redirect:'error',signal:AbortSignal.timeout(15000)});
 }
 async function exchange(params){
  const r=await request('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params)});
  if(!r.ok){if(r.status===400||r.status===401)throw fail('Autorização Spotify inválida ou expirada. Liga novamente.');throw httpError(r);}
  const v=await r.json();
  if(typeof v.access_token!=='string'||!v.access_token||v.access_token.length>8192||!Number.isFinite(v.expires_in)||v.expires_in<=0||String(v.token_type).toLowerCase()!=='bearer')throw fail('Resposta de autorização inválida.');
  const next=v.refresh_token??refresh;
  if(typeof next!=='string'||!next||next.length>8192)throw fail('Spotify não devolveu um token de renovação.');
  if(next!==refresh)await store.set(SECRET,JSON.stringify({clientId,refresh:next}));
  refresh=next;token=v.access_token;expires=now()+v.expires_in*1000;phase='connected';
 }
 async function access(){
  if(token&&expires>now()+30000)return token;
  if(!refresh)throw fail('Liga a conta Spotify primeiro.');
  await exchange({grant_type:'refresh_token',refresh_token:refresh,client_id:clientId});return token;
 }
 async function api(path,method='GET',body){
  const a=await access();
  const r=await request('https://api.spotify.com/v1'+path,{method,headers:{Authorization:'Bearer '+a,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok){if(r.status===401){token=null;expires=0;phase='disconnected';}throw httpError(r);}
  if(r.status===204||method!=='GET')return null;
  return r.json();
 }
 const toTrack=t=>t&&idOk(t.id)&&t.type==='track'?{id:t.id,name:clean(t.name),artist:clean((t.artists||[]).map(a=>clean(a.name,80)).join(', ')),url:'https://open.spotify.com/track/'+t.id}:null;
 async function run(fn){
  if(busy||phase==='authorizing')return false;
  busy=true;issue='';emit();
  try{await fn();return true;}catch(e){issue=errorMessage(e);return false;}finally{busy=false;emit();}
 }
 async function restore(){
  return run(async()=>{const raw=await store.get(SECRET);if(!raw)return;const v=JSON.parse(raw);if(!clientOk(v.clientId)||typeof v.refresh!=='string'||!v.refresh||v.refresh.length>8192)throw fail('Credencial Spotify inválida. Liga novamente.');clientId=v.clientId;refresh=v.refresh;phase='saved';});
 }
 async function connect(id){
  if(busy||phase==='authorizing')return false;
  if(!clientOk(id)){issue='Client ID inválido.';emit();return false;}
  if(refresh&&id!==clientId){issue='Desliga a conta anterior primeiro.';emit();return false;}
  const auth=makeAuthorization(id,{redirect});clientId=id;phase='authorizing';issue='';emit();
  const target=new URL(redirect);
  const finish=(message)=>{stopListener();phase=refresh?'saved':'disconnected';issue=message;emit();};
  server=createServer((req,res)=>{
   res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Type','text/plain; charset=utf-8');
   res.setHeader('Content-Security-Policy',"default-src 'none'");
   let cb=null;try{if(req.method==='GET'&&req.headers.host===target.host)cb=readCallback(req.url,auth.state,redirect);}catch{}
   if(!cb||phase!=='authorizing'){res.statusCode=400;res.end('Pedido inválido.');return;}
   if(cb.denied){res.end('Autorização cancelada.');finish('Autorização cancelada.');return;}
   // Single-use callback; close the listener before exchanging the code.
   phase='exchanging';busy=true;res.end('Recebido. Volta ao ALEC para verificar o resultado.');stopListener();emit();
   void exchange({grant_type:'authorization_code',client_id:id,code:cb.code,redirect_uri:redirect,code_verifier:auth.verifier}).catch(e=>{phase=refresh?'saved':'disconnected';issue=errorMessage(e);}).finally(()=>{busy=false;emit();});
  });
  server.on('error',()=>finish('Porta local ocupada. Fecha a outra sessão e tenta novamente.'));
  server.listen(Number(target.port),'127.0.0.1',()=>{if(phase!=='authorizing')return;try{openUrl(auth.url);}catch{finish('Não foi possível abrir o navegador.');}});
  timer=setTimeout(()=>{if(phase==='authorizing')finish('Autorização expirou. Tenta novamente.');},180000);timer.unref?.();
  return true;
 }
 async function disconnect(){
  if(busy)return false;
  stopListener();phase='disconnected';token=null;refresh=null;expires=0;clearContent();
  return run(async()=>{await store.delete(SECRET);clientId='';});
 }
 async function action(name,arg){
  if(!['current','search','play','pause','resume','next','previous','queue'].includes(name))return false;
  return run(async()=>{
   if(name==='current'){track=null;const v=await api('/me/player/currently-playing');track=toTrack(v?.item);return;}
   if(name==='search'){results=[];const q=typeof arg==='string'?arg.trim():'';if(!q||q.length>160)throw fail('Pesquisa inválida.');const v=await api('/search?'+new URLSearchParams({q,type:'track',limit:'5'}));results=(v?.tracks?.items||[]).slice(0,5).map(toTrack).filter(Boolean);return;}
   if(name==='play'||name==='queue'){
    if(!idOk(arg)||!results.some(t=>t.id===arg))throw fail('Selecciona uma faixa dos resultados.');
    if(name==='play')await api('/me/player/play','PUT',{uris:['spotify:track:'+arg]});
    else await api('/me/player/queue?'+new URLSearchParams({uri:'spotify:track:'+arg}),'POST');
   }else{const routes={pause:['/me/player/pause','PUT'],resume:['/me/player/play','PUT'],next:['/me/player/next','POST'],previous:['/me/player/previous','POST']};await api(...routes[name]);}
   track=null;issue='Pedido aceite pelo Spotify. Actualiza a faixa para verificar.';
  });
 }
 return {snapshot,restore,connect,disconnect,action,clearContent};
}
