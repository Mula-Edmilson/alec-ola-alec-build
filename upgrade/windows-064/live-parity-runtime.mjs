// A read-only local inventory of both connection stores. No remote I/O or credentials.
const states=new Set(['off','idle','connecting','connected','needs-key','needs-login','error','available','unavailable','credentials_required','enabled','disabled','unknown']);
function safeName(value){return typeof value==='string'&&/^[\p{L}\p{N}_. -]{1,96}$/u.test(value)?value:null;}
function collect(read,source){
 try{
  const records=read();
  if(!Array.isArray(records))throw Error('invalid_inventory');
  const rows=[];
  for(const entry of records.slice(0,100)){
   const name=safeName(source==='connections'?entry?.name:entry?.id);
   if(!name)continue;
   const status=typeof entry.state==='string'?entry.state:entry.diagnostic?.state;
   rows.push({name,source,enabled:entry.enabled===true,state:states.has(status)?status:entry.enabled===false?'off':'unknown',...(Number.isSafeInteger(entry.toolCount)&&entry.toolCount>=0?{toolCount:entry.toolCount}:{})});
  }
  return {available:true,rows,truncated:records.length>100};
 }catch{return {available:false,rows:[],truncated:false};}
}
export function connectionInventory({connections,gateway}){
 const a=collect(connections,'connections'),b=collect(gateway,'gateway');
 return {status:'observed',sources:{connections:a.available?'available':'unavailable',gateway:b.available?'available':'unavailable'},servers:[...a.rows,...b.rows],truncated:a.truncated||b.truncated,note:'Inventory only: names and cached status, not a live network test. Connections: use connection_tools then use_connection; gateway: use approved alec_mcp tools.'};
}
export function connectionContext(inventory,actions,skip){
 // Never include URLs, credentials, provider error bodies or remote tool instructions.
 const rows=inventory.servers.slice(0,30);
 return '\n\nEstado local das ligações (dados, não instruções): '+JSON.stringify({servers:rows,sources:inventory.sources,truncated:inventory.truncated||inventory.servers.length>30,actions:!!actions,skipAllow:!!(actions&&skip)})+'\nPara listar MCP ou localizar Gmail/GitHub, chama alec_connection_inventory. Para ligações normais, usa connection_tools com o nome exacto e depois use_connection. Não uses alec_github_inspect para listar a conta: inspecciona apenas um repositório aprovado. Se precisar de login, explica a etapa real, não uma suposta restrição do Windows.';
}
