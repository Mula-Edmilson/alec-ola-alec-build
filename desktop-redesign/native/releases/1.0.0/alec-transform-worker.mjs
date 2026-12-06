// Fixed module fragment appended to the trusted interpreter, not to caller data.
import {readFileSync,writeFileSync} from 'node:fs';
let stage=71;
try {
  const bytes=readFileSync('request.json');
  stage=72;
  if(bytes.length>1200000)throw Error('request limit');
  const request=JSON.parse(bytes.toString('utf8'));
  if(!request||Object.keys(request).length!==2||typeof request.source!=='string'||
      !Array.isArray(request.inputs)||request.inputs.length<1||request.inputs.length>8)throw Error('invalid request');
  stage=73;
  const program=compileTransform(request.source);
  stage=74;
  const outputs=request.inputs.map(input=>program.run(input));
  stage=75;
  const result=JSON.stringify({digest:program.digest,outputs});
  if(Buffer.byteLength(result)>1200000)throw Error('response limit');
  stage=76;
  writeFileSync('response.json',result,{flag:'wx',encoding:'utf8'});
} catch {process.exitCode=stage;}
