// The installed host selects the fixed native helper, not the model.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {isAbsolute,join} from 'node:path';
import {compileTransform} from './alec-transform-runtime.mjs';
const execute=promisify(execFile);
export function createWindowsTransformSandbox({helper,root,diagnostic=()=>{}}){
  if(!isAbsolute(helper)||!isAbsolute(root))throw Error('transform_sandbox_host_paths_required');
  let busy=false;
  return Object.freeze({async verify(source,inputs,signal){
    if(process.platform!=='win32')throw Error('transform_sandbox_windows_required');
    if(busy)throw Error('transform_sandbox_busy');
    if(!Array.isArray(inputs)||inputs.length<1||inputs.length>8)throw Error('transform_sandbox_input_count');
    signal?.throwIfAborted();
    const program=compileTransform(source), expected=inputs.map(input=>program.run(input));
    const request=JSON.stringify({source,inputs});
    if(Buffer.byteLength(request)>1200000)throw Error('transform_sandbox_request_limit');
    busy=true;let folder;
    try{
      await mkdir(root,{recursive:true});
      folder=await mkdtemp(join(root,'job-'));
      const file=join(folder,'request.json');
      await writeFile(file,request,{flag:'wx',encoding:'utf8'});
      signal?.throwIfAborted();
      const {stdout}=await execute(helper,['--host-transform',folder,file],{windowsHide:true,timeout:40000,maxBuffer:1400000,encoding:'utf8',signal});
      signal?.throwIfAborted();
      const lines=stdout.split(/\r?\n/u),prefix='ALEC_TRANSFORM_RESULT ';
      const results=lines.filter(line=>line.startsWith(prefix));
      if(results.length!==1||!lines.some(line=>line.startsWith('PASS: real zero-capability AppContainer token')))throw Error('transform_sandbox_receipt_missing');
      const result=JSON.parse(results[0].slice(prefix.length));
      if(!result||Object.keys(result).length!==2||result.digest!==program.digest||!Array.isArray(result.outputs)||
         result.outputs.length!==expected.length||result.outputs.some((output,i)=>output!==expected[i]))throw Error('transform_sandbox_result_mismatch');
      return Object.freeze({digest:result.digest,outputs:result.outputs});
    }catch(error){
      if(signal?.aborted)throw Error('transform_sandbox_cancelled');
      // Only fixed native operation names and numeric status codes cross this
      // engineering diagnostic boundary; no source, paths or child text.
      const native=String(error?.stderr??'').split(/\r?\n/u).find(line=>
        /^[A-Za-z][A-Za-z ]{1,90} \(Win32 \d{1,10}\)$/u.test(line)||
        /^Transformation worker exited \d{1,10}$/u.test(line)||
        /^Boundary probe returned \d{1,10}$/u.test(line)||
        /^CreateAppContainerProfile HRESULT -?\d{1,12}$/u.test(line)||
        /^Transformation worker deadline$/u.test(line));
      const code=typeof error?.code==='number'?error.code:typeof error?.code==='string'&&/^[A-Z][A-Z0-9_]{1,30}$/u.test(error.code)?error.code:null;
      const startup=String(error?.stderr??'').split(/\r?\n/u).find(line=>/^Worker startup status (?:ERR_MODULE_NOT_FOUND|ERR_ACCESS_DENIED|ERR_INVALID_ARG_VALUE|ERR_UNKNOWN_FILE_EXTENSION|EACCES|EPERM|ENOENT|FATAL ERROR)$/u.test(line));
      diagnostic({code,native:native??null,startup:startup??null});
      if(/^transform_sandbox_[a-z_]+$/u.test(error?.message??''))throw error;
      throw Error('transform_sandbox_unavailable_or_failed');
    }finally{try{if(folder)await rm(folder,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{throw Error('transform_sandbox_cleanup_failed');}finally{busy=false;}}
  }});
}
