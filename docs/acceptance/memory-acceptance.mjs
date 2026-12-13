import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {localEmbeddingMatches} from '../../desktop-redesign/native/releases/1.0.0/alec-conversation-embeddings.mjs';
const model='intfloat/multilingual-e5-small',port=Number(process.env.ALEC_BENCHMARK_PORT);
const cases=[
 ['Como ficou o aspecto da página inicial?', 'Definimos um hero branco e navegação minimalista para o website.'],
 ['Onde ficam armazenados os perfis dos estudantes?', 'The student account records are stored in a relational database.'],
 ['Qual era o método para impedir acessos não autorizados?', 'A autenticação exige confirmação da identidade antes de permitir entrada.'],
 ['Que decidimos sobre publicar a aplicação?', 'The deployment will happen only after the release candidate passes verification.'],
];
const distractors=['Receita de sopa de abóbora e cenoura.','O gato dormiu perto da janela.','A previsão meteorológica indica chuva amanhã.'];
const report=[];
for(const [query,relevant] of cases){
 const records=[...distractors,relevant].map(user=>({user,assistant:''}));
 const started=performance.now();
 const matches=await localEmbeddingMatches({query,records,model,port,allowed:()=>true});
 const elapsedMs=Math.round(performance.now()-started);
 report.push({query,top:matches[0]?.user??null,similarity:matches[0]?.association?.similarity??null,elapsedMs});
 const passed=matches[0]?.user===relevant;
 report.at(-1).passed=passed;
 report.at(-1).candidates=matches.map(m=>({text:m.user,similarity:m.association?.similarity}));
 console.log(JSON.stringify({semanticCase:report.at(-1)}));
}
const directory=await mkdtemp(join(tmpdir(),'alec-memory-acceptance-'));
try{
 const id='20261204-100000-abcdef';
 const module=new URL('../../desktop-redesign/native/releases/1.0.0/alec-conversation-store.mjs',import.meta.url).href;
 const file=join(directory,id+'.json');
 const writer=spawnSync(process.execPath,['--input-type=module','-e',"import {writeFile} from 'node:fs/promises';await writeFile(process.argv[1],process.argv[2]);",file,JSON.stringify({version:1,id,startedAt:Date.UTC(2026,11,4,10),lastActiveAt:Date.UTC(2026,11,4,10),messages:[{role:'user',content:'Projecto fictício Atlas: usar mapas'},{role:'assistant',content:'Decisão registada'}]})],{encoding:'utf8'});
 assert.equal(writer.status,0,writer.stderr);
 const reader=spawnSync(process.execPath,['--input-type=module','-e',"const {recallSavedConversations}=await import(process.argv[1]);const r=await recallSavedConversations({directory:process.argv[2],query:'Atlas',allowed:()=>true,now:Date.UTC(2026,11,13)});console.log(JSON.stringify(r));",module,directory],{encoding:'utf8'});
 assert.equal(reader.status,0,reader.stderr);
 assert.equal(JSON.parse(reader.stdout).conversations[0]?.assistant,'Decisão registada');
 const denied=spawnSync(process.execPath,['--input-type=module','-e',"const {recallSavedConversations}=await import(process.argv[1]);console.log(JSON.stringify(await recallSavedConversations({directory:process.argv[2],query:'Atlas',allowed:()=>false})));",module,directory],{encoding:'utf8'});
 assert.equal(denied.status,0,denied.stderr);
 assert.equal(JSON.parse(denied.stdout).conversations.length,0);
 console.log(JSON.stringify({model,report,processRestartRecall:'passed',revocation:'passed',limitations:'synthetic session; not installed Windows or Gemini Live'},null,2));
}finally{await rm(directory,{recursive:true,force:true});}
assert.ok(report.every(r=>r.passed),'real E5 must rank relevant evidence first above deployed threshold in every case');
