// Generate a new bounded data program from explicitly approved training examples.
// Gate and trial fixtures belong to the host and are not inputs to this synthesizer.
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,63}$/u;
const forbidden = new Set(['constructor','prototype','__proto__']);
const OPS = ['trim','lower','upper','number'];
const MAX_ATTEMPTS = 4096;
const fail = code => { throw Error(code); };
const key = v => typeof v === 'string' && KEY.test(v) && !forbidden.has(v);
const exact = (o,keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k=>Object.hasOwn(o,k));
function parseRows(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw)>16384) fail('forge_training_limit');
  let rows;
  try { rows=JSON.parse(raw); } catch { fail('forge_invalid_training'); }
  if (!Array.isArray(rows)||!rows.length||rows.length>16) fail('forge_invalid_training');
  for (const row of rows) {
    if (!row||typeof row!=='object'||Array.isArray(row)||!Object.keys(row).length||Object.keys(row).length>16) fail('forge_invalid_training');
    for (const [name,value] of Object.entries(row)) {
      if(!key(name)||!(value===null||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)||typeof value==='string'&&Buffer.byteLength(value)<=1024)) fail('forge_invalid_training');
    }
  }
  return rows;
}
function canonical(row) { return JSON.stringify(Object.fromEntries(Object.keys(row).sort().map(k=>[k,row[k]]))); }
export function normalizeForgeTraining(training) {
  if (!Array.isArray(training)||training.length<2||training.length>4) fail('forge_training_required');
  const samples=[],seen=new Set();
  let shape=null;
  for(const fixture of training){
    if(!exact(fixture,['input','expected']))fail('forge_invalid_training');
    const input=parseRows(fixture.input),expected=parseRows(fixture.expected);
    if(input.length!==expected.length)fail('forge_training_shape');
    for(let i=0;i<input.length;i++){
      const inKey=canonical(input[i]);
      if(seen.has(inKey))fail('forge_duplicate_training_row');
      seen.add(inKey);
      const fields=Object.keys(expected[i]).sort();
      if(shape&&JSON.stringify(shape)!==JSON.stringify(fields))fail('forge_training_shape');
      shape=fields;
      samples.push({input:input[i],expected:expected[i]});
    }
  }
  if(samples.length>32)fail('forge_training_limit');
  const fields=Object.keys(samples[0].input).sort().filter(name=>samples.every(s=>Object.hasOwn(s.input,name)));
  if(!fields.length)fail('forge_training_shape');
  return {samples,fields,columns:shape};
}
function apply(op,value){
  if(typeof value!=='string')return undefined;
  if(op==='trim')return value.trim();
  if(op==='lower')return value.toLowerCase();
  if(op==='upper')return value.toUpperCase();
  if(op==='number'&&/^[+-]?(?:\d{1,15})(?:\.\d{1,12})?$/u.test(value)&&Number.isFinite(Number(value)))return Number(value);
  return undefined;
}
function* candidates(fields){
  for(const name of fields)yield {expr:{op:'field',name},evaluate:row=>row[name]};
  for(const name of fields)for(const a of OPS){
    yield {expr:{op:a,arg:{op:'field',name}},evaluate:row=>apply(a,row[name])};
  }
  for(const name of fields)for(const a of OPS)for(const b of OPS){
    if(a===b)continue;
    yield {expr:{op:b,arg:{op:a,arg:{op:'field',name}}},evaluate:row=>apply(b,apply(a,row[name]))};
  }
  for(const left of fields)for(const right of fields){
    if(left===right)continue;
    for(const separator of ['',' ','-','_']){
      const args=[{op:'field',name:left},...(separator?[{op:'literal',value:separator}]:[]),{op:'field',name:right}];
      yield {expr:{op:'concat',args},evaluate:row=>typeof row[left]==='string'&&typeof row[right]==='string'?row[left]+separator+row[right]:undefined};
    }
  }
}
export function forgeTransform(training){
  const {samples,fields,columns}=normalizeForgeTraining(training);
  let attempts=0;
  const result=[];
  for(const name of columns){
    let selected=null;
    for(const candidate of candidates(fields)){
      if(++attempts>MAX_ATTEMPTS)fail('forge_budget_exhausted');
      if(samples.every(s=>candidate.evaluate(s.input)===s.expected[name])){selected=candidate.expr;break;}
    }
    if(!selected)fail('forge_no_program');
    result.push({name,expr:selected});
  }
  const source=JSON.stringify({version:1,columns:result});
  if(Buffer.byteLength(source)>8192)fail('forge_budget_exhausted');
  return Object.freeze({source,attempts,trainingRows:samples.length});
}
// Prevent the exact same input row appearing in learning and independent acceptance.
export function assertForgeSeparation(training,fixtures){
  const {samples}=normalizeForgeTraining(training);
  const seen=new Set(samples.map(s=>canonical(s.input)));
  for(const fixture of fixtures){
    for(const row of parseRows(fixture.input))if(seen.has(canonical(row)))fail('forge_training_gate_overlap');
  }
}
