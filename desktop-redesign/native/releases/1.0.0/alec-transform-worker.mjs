// Fixed module fragment appended to the trusted interpreter, not to caller data.
import {readFileSync,writeFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {createHash as jsSourceHash} from 'node:crypto';
// VM is defence in depth, NOT the isolation boundary. This fixed worker is
// launched only inside the verified zero-capability AppContainer and Job.
// No host objects, callbacks, credentials or filesystem handles enter the VM.
function runCodeFixture(source,input){
  let script;
  try{
    script=new Script('"use strict"; const fn=('+source+'\n); if(typeof fn!=="function")throw Error("not function"); JSON.stringify(fn(JSON.parse('+JSON.stringify(input)+')));',{filename:'evolution-candidate.js'});
  }catch{return {ok:false,reason:'syntax_error'};}
  try{
    const output=script.runInNewContext(Object.create(null),{timeout:250,contextCodeGeneration:{strings:false,wasm:false},microtaskMode:'afterEvaluate'});
    if(typeof output!=='string'||Buffer.byteLength(output)>65536)return {ok:false,reason:'invalid_result'};
    JSON.parse(output);
    return {ok:true,value:output};
  }catch(error){return {ok:false,reason:error?.code==='ERR_SCRIPT_EXECUTION_TIMEOUT'?'execution_timeout':'execution_failed'};}
}
let stage=71;
try {
  const bytes=readFileSync('request.json');
  stage=72;
  if(bytes.length>1200000)throw Error('request limit');
  const request=JSON.parse(bytes.toString('utf8'));
  const code=request?.mode==='js';
  if(!request||Object.keys(request).length!==(code?3:2)||typeof request.source!=='string'||
      !Array.isArray(request.inputs)||request.inputs.length<1||request.inputs.length>8)throw Error('invalid request');
  stage=73;
  let digest,outputs;
  if(code){
    if(!request.source.trim()||Buffer.byteLength(request.source)>8192||request.inputs.some(x=>typeof x!=='string'||Buffer.byteLength(x)>65536))throw Error('code request limit');
    digest=jsSourceHash('sha256').update(request.source,'utf8').digest('hex');
    stage=74;
    outputs=request.inputs.map(input=>runCodeFixture(request.source,input));
  }else{
    const program=compileTransform(request.source);
    digest=program.digest;
    stage=74;
    outputs=request.inputs.map(input=>program.run(input));
  }
  stage=75;
  const result=JSON.stringify({digest,outputs});
  if(Buffer.byteLength(result)>1200000)throw Error('response limit');
  stage=76;
  writeFileSync('response.json',result,{flag:'wx',encoding:'utf8'});
} catch {process.exitCode=stage;}
