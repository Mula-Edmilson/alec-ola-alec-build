// Run against prepared and installed runtime with synthetic documents only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createFolderAccess} from './alec-folder-access.mjs';
import {createDocumentEngine} from './alec-document-engine.mjs';
const root=path.resolve(process.argv[2]),workerUrl=pathToFileURL(path.join(root,'document-runtime/alec-document-worker.mjs'));
const tmp=await fs.mkdtemp(path.join(process.cwd(),'alec-doc-fixture-'));const work=path.join(tmp,'work');await fs.mkdir(work);
let enabled=true,local=true;
const actualSafety=await fs.stat(path.join(root,'sidecar/safety.mjs')).then(()=>true,()=>false)?await import(pathToFileURL(path.join(root,'sidecar/safety.mjs')).href):null;
const access=createFolderAccess({file:path.join(tmp,'grants.json'),home:path.join(tmp,'home'),checkRead:actualSafety?.checkRead??(()=>({level:'safe'})),checkWrite:actualSafety?.checkWrite??(()=>({level:'safe'})),local:()=>local,enabled:()=>enabled});
const e=createDocumentEngine({access,workerUrl});const run=(op,a)=>e.execute(op,a);
const at=x=>path.join(work,x);
function makePdf(pages=2){const objects=['<< /Type /Catalog /Pages 2 0 R >>',''];const kids=[];objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');for(let i=1;i<=pages;i++){const index=objects.length+1;kids.push(index+' 0 R');const stream='BT /F1 24 Tf 50 700 Td (ALEC PAGE '+i+') Tj ET';objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(index+1)+' 0 R >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream');}objects[1]='<< /Type /Pages /Count '+pages+' /Kids ['+kids.join(' ')+'] >>';let out='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(out));out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const start=Buffer.byteLength(out);return Buffer.from(out+'xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');}
try{
 await assert.rejects(run('create',{path:at('denied.docx'),sections:['Test']}));
 const missing=await run('access',{path:at('long.pdf')});assert.equal(missing.code,'document_not_found');
 await fs.writeFile(at('long.pdf'),makePdf(200));
 const denied=await run('access',{path:at('long.pdf')});assert.equal(denied.code,'folder_not_authorized');assert.equal(denied.folder,work);assert.equal(access.snapshot().pending.path,at('long.pdf'));
 assert.equal(access.panelRequest({type:'alec_folder_grant_pending',id:denied.requestId},{verified:true}),true);assert.equal(access.snapshot().lastPanel.ok,true);
 assert.equal((await run('access',{path:at('long.pdf')})).authorized,true);
 const r=await run('read',{path:at('long.pdf'),unit:200});assert.equal(r.totalUnits,200);assert.match(r.text,/ALEC PAGE 200/);
 const doc=await run('create',{path:at('word.docx'),sections:['Original','Segundo parágrafo']});assert.equal(doc.verified,true);
 const before=await fs.readFile(at('word.docx'));assert.match((await run('read',{path:at('word.docx')})).text,/Segundo parágrafo/);
 await run('edit',{path:at('word.docx'),output:at('edited.docx'),paragraph:1,expected:'Original',replacement:'Revisto'});assert.match((await run('read',{path:at('edited.docx')})).text,/Revisto/);assert.deepEqual(await fs.readFile(at('word.docx')),before);
 await assert.rejects(run('edit',{path:at('word.docx'),output:at('edited.docx'),paragraph:1,expected:'Original',replacement:'bad'}));
 await run('create',{path:at('sheet.xlsx'),rows:[['Produto','Valor'],['Design','100']]});assert.match((await run('read',{path:at('sheet.xlsx')})).text,/B2: 100/);
 await run('edit',{path:at('sheet.xlsx'),output:at('edited.xlsx'),unit:1,cell:'B2',expected:'100',replacement:'200'});assert.match((await run('read',{path:at('edited.xlsx')})).text,/B2: 200/);
 await run('export',{path:at('edited.xlsx'),output:at('export.csv')});assert.match(await fs.readFile(at('export.csv'),'utf8'),/"Design","200"/);
 await run('create',{path:at('slides.pptx'),sections:['ALEC\nApresentação','Segundo\nSlide']});const slide=await run('read',{path:at('slides.pptx'),unit:2});assert.equal(slide.totalUnits,2);assert.match(slide.text,/Segundo/);
 const ocr=await run('ocr',{path:at('long.pdf'),unit:1,lang:'eng'});assert.match(ocr.text,/ALEC\s+PAGE\s+1/i);
 enabled=false;await assert.rejects(run('create',{path:at('blocked.docx'),sections:['x']}));enabled=true;local=false;await assert.rejects(run('read',{path:at('word.docx')}));local=true;
 const controller=new AbortController();controller.abort();await assert.rejects(e.execute('read',{path:at('word.docx')},{signal:controller.signal}),/cancelled/);
 const long='a'.repeat(12000);await fs.writeFile(at('large.txt'),long);const first=await run('read',{path:at('large.txt'),limit:2000});const second=await run('read',{path:at('large.txt'),offset:first.nextOffset,limit:2000});assert.equal(first.nextOffset,2000);assert.equal(second.text,long.slice(2000,4000));
 access.revoke(work);await assert.rejects(run('read',{path:at('word.docx')}));
 console.log('Document runtime: 200-page PDF, Word/Excel copies, PowerPoint, CSV, OCR, scope and revocation verified.');
}finally{await fs.rm(tmp,{recursive:true,force:true});}
