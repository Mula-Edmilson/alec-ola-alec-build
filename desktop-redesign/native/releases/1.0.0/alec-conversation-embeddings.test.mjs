import test from 'node:test';
import assert from 'node:assert/strict';
import {localEmbeddingMatches as match} from './alec-conversation-embeddings.mjs';
const records=[{user:'criar website',assistant:'página inicial'},{user:'receita',assistant:'sopa'}];
const options={query:'conceber site',records,model:'local-embedding',allowed:()=>true};
const response=data=>new Response(JSON.stringify({data}),{status:200});
test('uses actual returned vectors, loopback only and no redirects',async()=>{const matches=await match({...options,fetcher:async(url,req)=>{assert.equal(url,'http://127.0.0.1:9931/v1/embeddings');assert.equal(req.redirect,'error');assert.equal(JSON.parse(req.body).input.length,3);return response([{index:0,embedding:[1,0]},{index:1,embedding:[.95,.05]},{index:2,embedding:[0,1]}]);}});assert.equal(matches.length,1);assert.equal(matches[0].association.kind,'embedding_similarity');});
test('does not call the endpoint when denied, aborted, unconfigured or secret query',async()=>{let calls=0;const fetcher=async()=>{calls++;};for(const extra of [{allowed:()=>false},{signal:AbortSignal.abort()},{model:''},{query:'senha: xyz'}])assert.deepEqual(await match({...options,fetcher,...extra}),[]);assert.equal(calls,0);});
test('falls back without records on malformed vectors or permission revocation',async()=>{assert.deepEqual(await match({...options,fetcher:async()=>response([{index:0,embedding:[1,0]},{index:0,embedding:[1,0]},{index:2,embedding:[0,1]}])}),[]);let allowed=true;assert.deepEqual(await match({...options,allowed:()=>allowed,fetcher:async()=>{allowed=false;return response([]);}}),[]);});
test('E5 uses query and passage prefixes in a real loopback HTTP exchange',async()=>{
  const {createServer}=await import('node:http');
  let observed;
  const server=createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;observed={url:req.url,body:JSON.parse(body)};res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({data:[{index:0,embedding:[1,0]},{index:1,embedding:[.95,.05]},{index:2,embedding:[0,1]}]}));});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{const matches=await match({...options,model:'multilingual-e5-small',port:server.address().port});assert.equal(observed.url,'/v1/embeddings');assert.deepEqual(observed.body.input,['query: conceber site','passage: criar website\npágina inicial','passage: receita\nsopa']);assert.equal(matches.length,1);}
  finally{await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});
test('explicit software publication enriches both languages and rejects unrelated high vector scores',async()=>{
  const records=[{user:'Receita de sopa',assistant:''},{user:'The deployment follows verification.',assistant:''}];
  const query='Que decidimos sobre publicar a aplicação?';
  const matches=await match({...options,query,records,model:'intfloat/multilingual-e5-small',fetcher:async(url,req)=>{
    const input=JSON.parse(req.body).input;
    assert.match(input[0],/software deployment/);assert.doesNotMatch(input[1],/software deployment/);assert.match(input[2],/software deployment/);
    return response([{index:0,embedding:[1,0]},{index:1,embedding:[1,0]},{index:2,embedding:[.85,.5267826876]}]);
  }});
  assert.equal(matches.length,1);assert.equal(matches[0].user,records[1].user);assert.equal(matches[0].association.concept,'software_release');assert.equal(matches[0].association.similarity,.85);
});
test('no fabricated match when software release evidence is below threshold',async()=>{
  const records=[{user:'Receita de sopa',assistant:''},{user:'Deployment after testing',assistant:''}];
  assert.deepEqual(await match({...options,query:'Quando lançar a aplicação?',records,fetcher:async()=>response([{index:0,embedding:[1,0]},{index:1,embedding:[1,0]},{index:2,embedding:[.6,.8]}])}),[]);
});
test('book publication is not forced into the software release concept',async()=>{
  const records=[{user:'O livro será publicado em Março.',assistant:''}];
  const matches=await match({...options,query:'Quando publicar o livro?',records,fetcher:async(url,req)=>{assert.doesNotMatch(JSON.parse(req.body).input[0],/software deployment/);return response([{index:0,embedding:[1,0]},{index:1,embedding:[1,0]}]);}});
  assert.equal(matches.length,1);assert.equal(matches[0].association.concept,undefined);
});
