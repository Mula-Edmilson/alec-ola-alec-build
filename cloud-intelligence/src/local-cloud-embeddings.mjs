// Dedicated local embeddings only; no cloud API key, redirects or remote origin.
export function createLocalCloudEmbedder({model,port=9931,authorize=()=>false,fetcher=globalThis.fetch}={}){
 if(typeof model!=='string'||! /^[a-zA-Z0-9_./:-]{1,100}$/.test(model)||!Number.isInteger(port)||port<1024||port>65535)throw Error('cloud_embedding_configuration_invalid');
 return async input=>{
  if(authorize()!==true||!Array.isArray(input)||input.length<2||input.length>25||input.some(x=>typeof x!=='string'||!x.trim()||x.length>500))throw Error('cloud_embedding_denied');
  const e5=/(?:^|[\/_.-])(?:multilingual-)?e5(?:[\/_.-]|$)/i.test(model);
  const response=await fetcher('http://127.0.0.1:'+port+'/v1/embeddings',{method:'POST',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(3500),body:JSON.stringify({model,input:input.map((x,i)=>e5?(i===0?'query: ':'passage: ')+x:x)})});
  if(!response.ok||authorize()!==true)throw Error('cloud_embedding_unavailable');
  const reader=response.body?.getReader();if(!reader)throw Error('cloud_embedding_unavailable');
  const chunks=[];let size=0;
  try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>2000000||authorize()!==true){await reader.cancel();throw Error('cloud_embedding_unavailable');}chunks.push(Buffer.from(r.value));}}finally{reader.releaseLock();}
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))).data;
  if(!Array.isArray(data)||data.length!==input.length||authorize()!==true)throw Error('cloud_embedding_unavailable');
  const result=Array(input.length).fill(null);
  for(const r of data){if(!Number.isInteger(r?.index)||r.index<0||r.index>=result.length||result[r.index]!==null||!Array.isArray(r.embedding)||r.embedding.length<2||r.embedding.length>2048||r.embedding.some(x=>!Number.isFinite(x)))throw Error('cloud_embedding_unavailable');result[r.index]=r.embedding;}
  if(result.some(v=>v===null||v.length!==result[0].length))throw Error('cloud_embedding_unavailable');
  return result;
 };
}
