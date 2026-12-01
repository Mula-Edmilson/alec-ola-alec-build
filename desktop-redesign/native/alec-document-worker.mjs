// Untrusted document data is parsed in a short-lived worker. No shell, network or macros.
import {parentPort,workerData} from 'node:worker_threads';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
const BASE=path.dirname(fileURLToPath(import.meta.url)),MAX_ENTRY=12*1024*1024,MAX_TOTAL=96*1024*1024;
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',P='http://schemas.openxmlformats.org/presentationml/2006/main',A='http://schemas.openxmlformats.org/drawingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',PR='http://schemas.openxmlformats.org/package/2006/relationships';
const asText=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const xmlEscape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const xml=s=>Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s);
const all=(node,ns,name)=>Array.from(node.getElementsByTagNameNS(ns,name));
const one=(node,ns,name)=>all(node,ns,name)[0];
const unitOf=a=>a.unit??1;
const page=(text,a,unit,total,extra={})=>{
 const offset=a.offset??0,limit=a.limit??4000;
 if(unit<1||unit>total||offset>text.length)throw Error('Unidade ou posição inválida.');
 return {unit,totalUnits:total,offset,text:text.slice(offset,offset+limit),nextOffset:offset+limit<text.length?offset+limit:null,...extra};
};
function validText(s,max=1200){if(typeof s!=='string'||s.length>max||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(s))throw Error('Texto inválido.');return s;}
async function unzip(bytes,edit=false){
 const {default:yauzl}=await import('yauzl');
 return new Promise((resolve,reject)=>{
  yauzl.fromBuffer(Buffer.from(bytes),{lazyEntries:true,validateEntrySizes:true,strictFileNames:true},(err,z)=>{
   if(err)return reject(Error('Arquivo Office inválido ou protegido.'));
   let total=0,count=0,done=false;const map=new Map(),seen=new Set();
   const fail=e=>{if(done)return;done=true;try{z.close();}catch{}reject(e instanceof Error?e:Error('ZIP inválido.'));};
   z.on('error',fail);z.on('end',()=>{if(!done){done=true;resolve(map);}});
   z.on('entry',e=>{
    try{
     const name=e.fileName;
     if(++count>4000||e.uncompressedSize>MAX_ENTRY||(total+=e.uncompressedSize)>MAX_TOTAL||seen.has(name.toLowerCase())||name.includes('\\')||name.split('/').some(x=>x==='..')||name.startsWith('/')||e.generalPurposeBitFlag&1)throw Error('Limites ou segurança do arquivo Office.');
     seen.add(name.toLowerCase());
     if(edit&&(/(?:vbaProject|embeddings\/|activeX\/|_xmlsignatures\/|externalLinks\/)/i.test(name)))throw Error('Documento com macros, objectos activos, assinatura ou ligações externas não pode ser editado.');
     if(name.endsWith('/')||(!edit&&!/\.(?:xml|rels)$/i.test(name))){z.readEntry();return;}
     z.openReadStream(e,(error,stream)=>{
      if(error)return fail(error);let length=0;const chunks=[];
      stream.on('error',fail);stream.on('data',b=>{length+=b.length;if(length>MAX_ENTRY){stream.destroy();fail(Error('Entrada Office demasiado grande.'));}else chunks.push(b);});
      stream.on('end',()=>{if(done)return;map.set(name,Buffer.concat(chunks));z.readEntry();});
     });
    }catch(e){fail(e);}
   });z.readEntry();
  });
 });
}
async function zip(map){
 const {default:yazl}=await import('yazl');const z=new yazl.ZipFile();
 return new Promise((resolve,reject)=>{const chunks=[];let size=0;
  z.outputStream.on('error',reject);z.outputStream.on('data',b=>{size+=b.length;if(size>32*1024*1024){z.outputStream.destroy(Error('Saída demasiado grande.'));return;}chunks.push(b);});z.outputStream.on('end',()=>resolve(Buffer.concat(chunks)));
  for(const [name,bytes] of map)z.addBuffer(bytes,name);z.end();
 });
}
async function parser(){
 const {DOMParser,XMLSerializer}=await import('@xmldom/xmldom');
 return {parse(map,name){
  if(!map.has(name))throw Error('Componente Office em falta: '+name);
  const t=asText(map.get(name));if(/<!DOCTYPE|<!ENTITY/i.test(t))throw Error('XML com entidades externas não autorizado.');
  const d=new DOMParser({onError:(level)=>{if(level!=='warning')throw Error('XML Office inválido.');}}).parseFromString(t,'application/xml');
  if(!d.documentElement)throw Error('XML Office inválido.');return d;
 },save(map,name,d){map.set(name,Buffer.from(new XMLSerializer().serializeToString(d)));}};
}
function relTarget(map,parse,source,id){
 const folder=path.posix.dirname(source),name=path.posix.basename(source);
 const d=parse(map,folder+'/_rels/'+name+'.rels');
 const r=all(d,PR,'Relationship').find(x=>x.getAttribute('Id')===id);
 if(!r||r.getAttribute('TargetMode')==='External')throw Error('Relação externa ou inexistente.');
 const target=r.getAttribute('Target');if(!target||target.includes('\\')||target.includes(':')||target.includes('%'))throw Error('Relação Office inválida.');
 const dest=path.posix.normalize(target.startsWith('/')?target.slice(1):folder+'/'+target);
 if(!dest.startsWith(folder+'/')||!map.has(dest))throw Error('Componente Office fora do âmbito.');
 return dest;
}
function sheets(map,parse){
 const d=parse(map,'xl/workbook.xml');
 return all(d,S,'sheet').map(x=>({name:x.getAttribute('name'),path:relTarget(map,parse,'xl/workbook.xml',x.getAttributeNS(R,'id'))}));
}
function cellValue(c,shared){
 const type=c.getAttribute('t'),v=one(c,S,'v')?.textContent??'';
 if(type==='s')return shared[Number(v)]??'';
 if(type==='inlineStr')return all(c,S,'t').map(t=>t.textContent).join('');
 return v;
}
const sharedStrings=(map,parse)=>map.has('xl/sharedStrings.xml')?all(parse(map,'xl/sharedStrings.xml'),S,'si').map(x=>all(x,S,'t').map(t=>t.textContent).join('')):[];
const csvEscape=v=>'"'+String(v).replace(/^[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
function sheetRows(d,shared){
 const rows=all(d,S,'row');
 return rows.map(row=>all(row,S,'c').map(c=>({ref:c.getAttribute('r'),value:cellValue(c,shared),formula:one(c,S,'f')?.textContent??null})));
}
async function officeRead(format,bytes,a,exporting=false,outfmt=null){
 const map=await unzip(bytes),{parse}=await parser(),unit=unitOf(a);let text,total,extra={};
 if(format==='docx'){
  const d=parse(map,'word/document.xml'),paragraphs=all(d,W,'p');total=Math.max(1,Math.ceil(paragraphs.length/25));
  text=paragraphs.slice((unit-1)*25,unit*25).map((p,i)=>'['+((unit-1)*25+i+1)+'] '+all(p,W,'t').map(x=>x.textContent).join('')).join('\n');
  extra={kind:'paragraph_block',paragraphCount:paragraphs.length};
 }else if(format==='xlsx'){
  const list=sheets(map,parse);total=list.length;if(!list[unit-1])throw Error('Folha inexistente.');
  const d=parse(map,list[unit-1].path),rows=sheetRows(d,sharedStrings(map,parse));
  if(exporting&&outfmt==='csv'){
   // Preserve column positions, refuse pathological sparse tables.
   const result=rows.map(row=>{const cells=[];for(const c of row){const match=/^([A-Z]{1,3})[0-9]+$/.exec(c.ref);if(!match)throw Error('Referência de célula inválida.');let col=0;for(const ch of match[1])col=col*26+ch.charCodeAt(0)-64;if(col>256)throw Error('Exportação CSV limitada a 256 colunas.');cells[col-1]=c.value;}return Array.from({length:cells.length},(_,i)=>csvEscape(cells[i]??'')).join(',');}).join('\r\n');
   if(result.length>600000)throw Error('Folha demasiado extensa para exportação nesta fase.');
   return {bytes:Buffer.from('\uFEFF'+result)};
  }
  text=rows.map(row=>row.map(c=>c.ref+': '+c.value+(c.formula!==null?' [fórmula: '+c.formula+'; valor em cache]':'')).join(' | ')).join('\n');
  extra={kind:'worksheet',sheet:list[unit-1].name,rowCount:rows.length};
 }else{
  const d=parse(map,'ppt/presentation.xml'),ids=all(d,P,'sldId');total=ids.length;if(!ids[unit-1])throw Error('Slide inexistente.');
  const target=relTarget(map,parse,'ppt/presentation.xml',ids[unit-1].getAttributeNS(R,'id'));
  text=all(parse(map,target),A,'t').map(x=>x.textContent).join('\n');extra={kind:'slide'};
 }
 if(exporting){if(outfmt!=='txt'||text.length>600000||unit<1||unit>total)throw Error('Exportação textual inválida ou demasiado extensa.');return {bytes:Buffer.from(text||'(sem texto)')};}
 return page(text,a,unit,total,extra);
}
async function officeEdit(format,bytes,a){
 const map=await unzip(bytes,true),{parse,save}=await parser();
 for(const [name,b] of map)if(name.endsWith('.rels')&&/TargetMode\s*=\s*['"]External['"]/i.test(asText(b)))throw Error('Cópia editada de documentos com relações externas ainda não suportada.');
 validText(a.expected,3000);validText(a.replacement,3000);
 if(format==='docx'){
  const name='word/document.xml',d=parse(map,name),p=all(d,W,'p')[a.paragraph-1];
  if(!p)throw Error('Parágrafo inexistente.');
  const runs=all(p,W,'t');const matching=runs.filter(x=>x.textContent===a.expected);
  if(matching.length!==1)throw Error('Texto não corresponde exactamente a um único trecho; relê o documento.');
  matching[0].textContent=a.replacement;matching[0].setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');save(map,name,d);
 }else{
  const list=sheets(map,parse),name=list[unitOf(a)-1]?.path;if(!name)throw Error('Folha inexistente.');
  const d=parse(map,name),c=all(d,S,'c').find(x=>x.getAttribute('r')===a.cell);
  if(!c||one(c,S,'f')||cellValue(c,sharedStrings(map,parse))!==a.expected)throw Error('Célula inexistente, fórmula ou valor alterado; relê a folha.');
  while(c.firstChild)c.removeChild(c.firstChild);c.setAttribute('t','inlineStr');
  const i=d.createElementNS(S,'is'),t=d.createElementNS(S,'t');t.textContent=a.replacement;t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');i.appendChild(t);c.appendChild(i);save(map,name,d);
 }
 const data=await zip(map);await unzip(data);return {bytes:data};
}
const CT='http://schemas.openxmlformats.org/package/2006/content-types';
function basePackage(target,contentType,extras=''){
 return new Map([['[Content_Types].xml',xml('<Types xmlns="'+CT+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/'+target+'" ContentType="'+contentType+'"/>'+extras+'</Types>')],['_rels/.rels',xml('<Relationships xmlns="'+PR+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="'+target+'"/></Relationships>')]]);
}
function colName(n){let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;}
async function create(format,a){
 if(format==='xlsx'){
  if(!Array.isArray(a.rows)||!a.rows.length||a.rows.length>100||a.rows.some(r=>!Array.isArray(r)||r.length>30))throw Error('Fornece linhas para a folha.');
  const map=basePackage('xl/workbook.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml','<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
  map.set('xl/workbook.xml',xml('<workbook xmlns="'+S+'" xmlns:r="'+R+'"><sheets><sheet name="Folha1" sheetId="1" r:id="rId1"/></sheets></workbook>'));
  map.set('xl/_rels/workbook.xml.rels',xml('<Relationships xmlns="'+PR+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'));
  map.set('xl/worksheets/sheet1.xml',xml('<worksheet xmlns="'+S+'"><sheetData>'+a.rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>'<c r="'+colName(j+1)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(validText(v,500))+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>'));
  return {bytes:await zip(map)};
 }
 if(!Array.isArray(a.sections)||!a.sections.length||a.sections.length>40)throw Error('Fornece secções de texto.');
 const sections=a.sections.map(s=>validText(s));
 if(format==='docx'){
  const map=basePackage('word/document.xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml');
  map.set('word/document.xml',xml('<w:document xmlns:w="'+W+'"><w:body>'+sections.map(t=>'<w:p><w:r><w:t xml:space="preserve">'+xmlEscape(t)+'</w:t></w:r></w:p>').join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>'));
  return {bytes:await zip(map)};
 }
 const {default:PptxGenJS}=await import('pptxgenjs');const ppt=new PptxGenJS();ppt.layout='LAYOUT_WIDE';ppt.author='ALEC';
 for(const text of sections){if(text.length>700)throw Error('Cada slide está limitado a 700 caracteres.');const slide=ppt.addSlide();slide.background={color:'FFFFFF'};const [title,...rest]=text.split('\n');slide.addText(title,{x:.7,y:.6,w:11.9,h:1.2,fontSize:26,bold:true,color:'15365C',fit:'shrink'});slide.addText(rest.join('\n'),{x:.7,y:2,w:11.9,h:4.9,fontSize:20,color:'29354A',breakLine:false,fit:'shrink'});}
 return {bytes:Buffer.from(await ppt.write({outputType:'nodebuffer'}))};
}
async function pdf(bytes,a,ocr=false,exporting=false){
 const lib=await import('pdfjs-dist/legacy/build/pdf.mjs');
 const task=lib.getDocument({data:new Uint8Array(bytes),disableFontFace:true,useSystemFonts:false,isEvalSupported:false,useWorkerFetch:false,enableXfa:false,stopAtErrors:true,cMapUrl:path.join(BASE,'node_modules/pdfjs-dist/cmaps').split(path.sep).join('/')+'/',cMapPacked:true,standardFontDataUrl:path.join(BASE,'node_modules/pdfjs-dist/standard_fonts').split(path.sep).join('/')+'/',wasmUrl:path.join(BASE,'node_modules/pdfjs-dist/wasm').split(path.sep).join('/')+'/'});
 try{
  const doc=await task.promise,unit=unitOf(a);if(unit>doc.numPages)throw Error('Página inexistente.');
  const p=await doc.getPage(unit);
  if(ocr){
   const {createCanvas}=await import('@napi-rs/canvas');const initial=p.getViewport({scale:1});
   const scale=Math.min(2.4,Math.sqrt(6500000/(initial.width*initial.height)),2600/Math.max(initial.width,initial.height));if(!(scale>0))throw Error('Dimensões PDF inválidas.');
   const viewport=p.getViewport({scale}),canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
   await p.render({canvas,canvasContext:canvas.getContext('2d'),viewport}).promise;
   return page(await recognize(canvas.toBuffer('image/png'),a.lang),a,unit,doc.numPages,{kind:'ocr',warning:'OCR pode conter erros.'});
  }
  const content=await p.getTextContent(),text=content.items.filter(x=>typeof x.str==='string').map(x=>x.str+(x.hasEOL?'\n':' ')).join('').trim();
  if(exporting){if(!text)throw Error('Página sem texto; utiliza OCR.');return {bytes:Buffer.from(text)};}
  return page(text,a,unit,doc.numPages,{kind:'pdf_page',needsOcr:!text});
 }finally{await task.destroy();}
}
async function recognize(bytes,lang='por'){
 if(!['por','eng'].includes(lang))throw Error('Idioma OCR inválido.');
 const langPath=path.join(BASE,'lang');if(!fs.existsSync(path.join(langPath,lang+'.traineddata.gz')))throw Error('Dados OCR locais em falta.');
 const {createWorker}=await import('tesseract.js');const w=await createWorker(lang,1,{langPath,cacheMethod:'none',gzip:true});
 try{const r=await w.recognize(Buffer.from(bytes));return r.data.text;}finally{await w.terminate();}
}
async function main({operation,format,payload:a,bytes,outputFormat}){
 if(operation==='create')return create(format,a);
 if(operation==='edit')return officeEdit(format,bytes,a);
 if(operation==='ocr'){
  if(format==='pdf')return pdf(bytes,a,true);
  if(!['png','jpg','jpeg'].includes(format))throw Error('OCR suporta PDF, PNG e JPEG.');
  // Decode only after bounded image header dimensions (no arbitrary URL).
  const {imageSize}=await import('image-size');const size=imageSize(Buffer.from(bytes));
  if(!size.width||!size.height||size.width*size.height>6500000)throw Error('Imagem superior a 6,5 megapíxeis.');
  return page(await recognize(bytes,a.lang),a,1,1,{kind:'ocr',warning:'OCR pode conter erros.'});
 }
 if(format==='pdf'){if(operation==='export'&&outputFormat!=='txt')throw Error('PDF exporta apenas TXT.');return pdf(bytes,a,false,operation==='export');}
 if(['docx','xlsx','pptx'].includes(format))return officeRead(format,bytes,a,operation==='export',outputFormat);
 if(['txt','csv'].includes(format)){const text=asText(bytes);if(text.includes('\0'))throw Error('Texto inválido.');if(operation==='export'){if(outputFormat!=='txt'||text.length>600000)throw Error('Exportação textual demasiado extensa.');return {bytes:Buffer.from(text)};}return page(text,a,1,1,{kind:'text'});}
 throw Error('Formato não suportado.');
}
try{const result=await main(workerData);parentPort.postMessage({ok:true,result});}catch(e){parentPort.postMessage({ok:false,error:String(e?.message||'Falha documental.').slice(0,180)});}
