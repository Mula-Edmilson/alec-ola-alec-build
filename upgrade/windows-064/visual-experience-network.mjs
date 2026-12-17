import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {searchVisualImages} from './live-visual-runtime.mjs';
const out=process.argv[2]||'visual-experience-network';fs.mkdirSync(out,{recursive:true});
let images=[],lastError;
for(let i=0;i<2&&!images.length;i++){try{images=await searchVisualImages('Costa do Sol, Maputo');}catch(e){lastError=String(e);}}
fs.writeFileSync(path.join(out,'public-image-report.json'),JSON.stringify({query:'Costa do Sol, Maputo',count:images.length,images:images.map(({src,...i})=>({...i,bytes:Buffer.from(src.split(',')[1],'base64').length})),lastError},null,2));
assert.ok(images.length>=2,'Actual Wikimedia search must return at least two licensed rasters: '+lastError);
fs.writeFileSync(path.join(out,'real-images.json'),JSON.stringify(images));console.log('Actual Wikimedia images:',images.length);
