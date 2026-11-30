import net from 'node:net';
export const WINDOWS_APPS=Object.freeze(['Instagram','Spotify','WhatsApp','WhatsApp Business','Facebook','Messenger','Telegram','Telegram X','Gmail','LinkedIn','YouTube','Discord','Outlook','Microsoft Teams','Microsoft Edge','Chrome','Windows Security','Slack','Signal']);
const PIPE='\\\\.\\pipe\\ALEC.WindowsNotifications.V1';
export function windowsSelection(v){return Array.isArray(v)?WINDOWS_APPS.filter(a=>v.includes(a)):[];}
export function readWindowsPipe({connect=()=>net.createConnection(PIPE)}={}){
 return new Promise((resolve,reject)=>{
  let s,done=false,bytes=0,chunks=[],timer;
  const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);s?.destroy();error?reject(error):resolve(value);};
  try{s=connect();}catch(e){finish(e);return;}
  timer=setTimeout(()=>finish(Error('timeout')),4000);timer.unref?.();
  s.on('error',e=>finish(e));s.on('data',b=>{bytes+=b.length;if(bytes>262144){finish(Error('size'));return;}chunks.push(b);});
  s.on('end',()=>{try{finish(null,JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch(e){finish(e);}});
  s.on('close',()=>{if(!done)finish(Error('closed'));});
 });
}
export function createWindowsNotifications({read=readWindowsPipe,platform=process.platform,now=Date.now,receive=()=>{},notify=()=>{},priority=()=> 'normal',duplicate=()=>false,allowed=()=>true,changed=()=>{}}={}){
 let enabled=false,apps=[],cross=false,busy=false,status='disabled',seen=null,pending=new Map(),generation=0,last=null;
 function configure({enabled:on=false,apps:selection=[],crossDevice=false}={}){
  const selected=windowsSelection(selection),next=on===true&&platform==='win32';
  if(next!==enabled||JSON.stringify(selected)!==JSON.stringify(apps)){generation++;seen=null;pending.clear();last=null;}
  enabled=next;apps=selected;cross=crossDevice===true;
  if(!enabled)status=platform==='win32'?'disabled':'unsupported';else if(!apps.length)status='select-apps';else if(status==='disabled'||status==='select-apps')status='waiting';
 }
 function snapshot(){return {enabled,apps:apps.slice(),supported:WINDOWS_APPS.slice(),crossDevice:cross,status,busy,last};}
 function flush(){
  if(!allowed())return;
  for(const [app,v] of pending){pending.delete(app);if(now()-v.at<=600000&&priority(app)!=='silent')notify(app,v.count);}
 }
 async function tick(){
  if(busy||!enabled||!apps.length)return false;
  busy=true;const epoch=generation,previousStatus=status,previousPending=pending.size;let received=false;
  try{
   const value=await read();if(epoch!==generation||!enabled)return false;
   if(!value||!['allowed','denied','unspecified','paused','unavailable'].includes(value.status))throw Error('schema');
   if(value.status!=='allowed'){status=value.status;seen=null;pending.clear();return false;}
   if(!Array.isArray(value.items)||value.items.length>512)throw Error('schema');
   const rows=value.items.filter(r=>r&&Object.keys(r).sort().join(',')==='app,at,id'&&WINDOWS_APPS.includes(r.app)&&typeof r.id==='string'&&/^[a-f0-9]{64}$/.test(r.id)&&Number.isFinite(r.at)&&r.at<=now()+60000);
   const current=new Map(rows.map(r=>[r.id,r]));const counts=new Map();
   if(seen!==null)for(const [id,r] of current){if(seen.has(id)||!apps.includes(r.app)||r.at<now()-600000)continue;counts.set(r.app,(counts.get(r.app)||0)+1);}
   seen=new Set([...(seen||[]),...current.keys()].slice(-8192));status='allowed';last=now();
   for(const [app,count] of counts){
    received=true;const at=now();for(let remaining=count;remaining>0;remaining-=32)receive([{app,at,count:Math.min(remaining,32),source:'windows'}]);
    if(priority(app)!=='silent'&&!(cross&&duplicate(app,count,'windows',at))){const old=pending.get(app);pending.set(app,{count:Math.min(512,(old?.count||0)+count),at});}
   }
   flush();return true;
  }catch{if(epoch===generation){status='unavailable';pending.clear();}return false;}finally{busy=false;if(previousStatus!==status||received||previousPending!==pending.size)changed();}
 }
 return {configure,snapshot,tick};
}
