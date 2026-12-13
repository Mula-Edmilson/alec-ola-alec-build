// Optional local OpenAI-compatible embedding endpoint; no API keys, redirects, or remote URLs. The host must opt in explicitly.
// Explicit technical concepts complement vector similarity; they are never treated as user facts.
const normalized = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const softwareRelease = value => {
  const text=normalized(value);
  return /\b(?:deploy(?:ment|ed|ing)?|release candidate|rollout|roll back|rollback|implantacao|implantacao continua)\b/u.test(text) ||
    (/\b(?:public(?:ar|acao|ado|ada)|lanc(?:ar|amento|ado|ada)|disponibiliz(?:ar|acao)|publish(?:ing|ed)?|releas(?:e|ing|ed))\b/u.test(text) && /\b(?:software|aplicac(?:ao|oes)|aplicativ[oa]s?|apps?|applications?|vers(?:ao|oes|ion|ions)|builds?|instalador(?:es)?|installers?|website|sistema)\b/u.test(text));
};
const RELEASE_CONTEXT='software deployment release application publishing; publicacao lancamento implantacao de software';
export async function localEmbeddingMatches({query,records,model,port=9931,allowed=()=>false,fetcher=globalThis.fetch,signal}={}){
  if(typeof model!=='string'||!model.trim()||model.length>100||!/^[a-zA-Z0-9_./:-]+$/.test(model)||!Number.isInteger(port)||port<1024||port>65535||typeof query!=='string'||!query.trim()||query.length>1000||!Array.isArray(records)||!allowed()||signal?.aborted||typeof fetcher!=='function')return [];
  if(/password|senha|palavra.passe|api.?key|chave.?api|access.?token|private.?key|credencial|segredo|sk-[a-z0-9_-]{10,}|Bearer\s+\S+|-----BEGIN |[a-z0-9_-]{40,}/i.test(query))return [];
  const secret=/password|senha|palavra.passe|api.?key|chave.?api|access.?token|private.?key|credencial|segredo|sk-[a-z0-9_-]{10,}|Bearer\s+\S+|-----BEGIN |[a-z0-9_-]{40,}/i;
  const candidates=records.filter(r=>typeof r?.user==='string'&&typeof r?.assistant==='string'&&!secret.test(r.user+'\n'+r.assistant)).slice(0,24);
  if(!candidates.length)return [];
  const ac=new AbortController();
  const cancel=()=>ac.abort();
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,3500);
  try{
    const e5=/(?:^|[\/_.-])(?:multilingual-)?e5(?:[\/_.-]|$)/i.test(model);
    const releaseQuery=softwareRelease(query);
    const evidence=candidates.map(r=>(r.user+'\n'+r.assistant).slice(0,600));
    const enrich=(text,release)=>release?text+' | '+RELEASE_CONTEXT:text;
    const input=[(e5?'query: ':'')+enrich(query,releaseQuery),...evidence.map(text=>(e5?'passage: ':'')+enrich(text,releaseQuery&&softwareRelease(text)))];
    if(!allowed()||signal?.aborted)return [];
    const response=await fetcher('http://127.0.0.1:'+port+'/v1/embeddings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,input}),signal:ac.signal,redirect:'error'});
    if(!response.ok||!allowed()||ac.signal.aborted)return [];
    const reader=response.body?.getReader();
    if(!reader)return [];
    let size=0;const chunks=[];
    try{
      while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>2_000_000||!allowed()||ac.signal.aborted){await reader.cancel();return [];}chunks.push(next.value);}
    }finally{reader.releaseLock();}
    const merged=new Uint8Array(size);let offset=0;for(const chunk of chunks){merged.set(chunk,offset);offset+=chunk.byteLength;}
    const data=JSON.parse(new TextDecoder().decode(merged))?.data;
    if(!Array.isArray(data)||data.length!==input.length||!allowed()||ac.signal.aborted)return [];
    const vectors=new Map();
    for(const row of data){const v=row?.embedding,i=row?.index;if(!Number.isInteger(i)||i<0||i>=input.length||vectors.has(i)||!Array.isArray(v)||v.length<2||v.length>4096||v.some(x=>typeof x!=='number'||!Number.isFinite(x)))return [];const norm=Math.hypot(...v);if(!Number.isFinite(norm)||norm===0)return [];vectors.set(i,v.map(x=>x/norm));}
    const q=vectors.get(0);
    const matches=[];
    for(let i=0;i<candidates.length;i++){const v=vectors.get(i+1);if(v.length!==q.length)return [];const similarity=v.reduce((sum,x,j)=>sum+x*q[j],0);if(similarity>=0.80&&(!releaseQuery||softwareRelease(evidence[i])))matches.push({...candidates[i],association:{kind:'embedding_similarity',similarity:Math.min(1,Math.round(similarity*1000)/1000),...(releaseQuery?{concept:'software_release'}:{})}});}
    return allowed()&&!ac.signal.aborted?matches.sort((a,b)=>b.association.similarity-a.association.similarity).slice(0,3):[];
  }catch{return [];}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
}
