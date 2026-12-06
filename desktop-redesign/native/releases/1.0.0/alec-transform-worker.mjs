// Fixed interpreter, never evals caller source or accepts arbitrary paths.
import {readFileSync,writeFileSync} from 'node:fs';
import {compileTransform} from './alec-transform-runtime.mjs';
try {
  const bytes=readFileSync('request.json');
  if(bytes.length>1200000)throw Error('request limit');
  const request=JSON.parse(bytes.toString('utf8'));
  if(!request||Object.keys(request).length!==2||typeof request.source!=='string'||
      !Array.isArray(request.inputs)||request.inputs.length<1||request.inputs.length>8)throw Error('invalid request');
  const program=compileTransform(request.source);
  const outputs=request.inputs.map(input=>program.run(input));
  const result=JSON.stringify({digest:program.digest,outputs});
  if(Buffer.byteLength(result)>1200000)throw Error('response limit');
  writeFileSync('response.json',result,{flag:'wx',encoding:'utf8'});
} catch {process.exitCode=1;}
