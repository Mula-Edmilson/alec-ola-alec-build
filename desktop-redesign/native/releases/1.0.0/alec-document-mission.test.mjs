import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { z } from 'zod';
import { createTools } from '../tools.mjs';
import { createFolderAccess, createDesktopFileAccess } from '../alec-folder-access.mjs';
import { checkRead, checkWrite } from '../safety.mjs';
import { createDocumentEngine, documentTools } from '../alec-document-engine.mjs';
import { createMissionEngine } from '../alec-mission-engine.mjs';
import { createMissionOperations } from '../alec-mission-operations.mjs';
import { createReliableRegistry, operationEvidence } from '../alec-live-transport.mjs';

function pdf() {
  const text = 'BT /F1 12 Tf 50 700 Td (The project installed new water meters in three neighborhoods. Consumption decreased after the validation period.) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>',
    '<< /Length ' + Buffer.byteLength(text) + ' >>\nstream\n' + text + '\nendstream',
  ];
  let out = '%PDF-1.4\n';
  const pointers = objects.map((object, index) => {
    const offset = Buffer.byteLength(out);
    out += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  return Buffer.from(out + 'xref\n0 6\n0000000000 65535 f \n' + pointers.join('') +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + Buffer.byteLength(out) + '\n%%EOF\n');
}
async function missionFixture(t) {
  const root = await fs.mkdtemp(path.join(process.cwd(), 'alec-pdf-mission-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const work = path.join(root, 'work');
  await fs.mkdir(work);
  const access = createFolderAccess({ file: path.join(root, 'grants.json'), home: path.join(root, 'home'),
    checkRead, checkWrite, local: () => true, enabled: () => true });
  access.grant(work);
  const docs = createDocumentEngine({ access });
  const { tools } = createTools({ allowActions: () => true, skipAllow: () => true, workdir: work,
    userName:'fixture', ui:()=>{}, ask:async()=> 'Allow', openUrl:()=>{},
    onCommitments:()=>{}, showList:()=>{}, fmtWhen:()=>'', commitmentsText:()=>'' });
  const registry = createReliableRegistry({ registry: () => [...tools, ...documentTools(z, docs)] });
  const operations = createMissionOperations({ registry: registry.tools, evidence: operationEvidence, authorize: () => true });
  const state = path.join(root, 'mission.json');
  const create = () => createMissionEngine({ file: state, operations, authorize: () => true });
  return { root, work, docs, state, create };
}

test('native Windows mission locates an allowed PDF, analyzes it, creates and verifies a real DOCX', { skip: process.platform !== 'win32' }, async t => {
  const { root, work, docs, state, create } = await missionFixture(t);
  const source = path.join(work, 'Water.pdf');
  const output = path.join(work, 'Resumo.docx');
  await fs.writeFile(source, pdf());
  let engine = create();
  const plan = [
    { id:'find', operation:'locate_pdf', args:{folder:work,name:'Water.pdf'}, dependsOn:[] },
    { id:'analyze', operation:'analyze_pdf', args:{from:'find'}, dependsOn:['find'] },
    { id:'write', operation:'create_word_summary', args:{from:'analyze',path:output}, dependsOn:['analyze'] },
  ];
  const { id } = engine.create('Resumo local do PDF', plan);
  await engine.start(id).finished;
  assert.deepEqual(engine.status(id).steps.map(step => step.state), ['verified','verified','verified']);
  assert.equal(engine.status(id).state, 'completed');
  const readback = await docs.execute('read', { path: output });
  assert.match(readback.text, /water meters in three neighborhoods/);
  assert.deepEqual((await fs.readFile(output)).subarray(0,2), Buffer.from('PK'));
  const checkpoint = await fs.readFile(state, 'utf8');
  assert.doesNotMatch(checkpoint, /Consumption decreased/);
  engine = create();
  assert.equal(engine.status(id).state, 'completed');

  const desktop = createDocumentEngine({ access: createDesktopFileAccess({ local: () => true }) });
  const original = await fs.readFile(output);
  await assert.rejects(desktop.execute('create', { path: output, sections: ['Replacement'], exclusive: true }));
  assert.deepEqual(await fs.readFile(output), original);
  await assert.rejects(docs.execute('create', { path: path.join(root, 'denied.docx'), sections:['Blocked'], exclusive:true }));
});

test('native Windows mission creates verified DOCX summaries from Word, Excel and PowerPoint documents', {
  skip: process.platform !== 'win32',
}, async t => {
  const { work, docs, state, create } = await missionFixture(t);
  const sources = [
    { name: 'Review.docx', sections: ['Bridge inspection is scheduled for February.'], evidence: /Bridge inspection/ },
    { name: 'Budget.xlsx', rows: [['Dwellings', 'Budget'], ['Matola', '2500']], evidence: /A2: Matola.*B2: 2500/ },
    { name: 'Agenda.pptx', sections: ['Appointment with the design team.'], evidence: /design team/ },
  ];
  let engine = create();
  for (const { name, evidence, ...document } of sources) {
    const source = path.join(work, name);
    const output = path.join(work, name + '-summary.docx');
    await docs.execute('create', { path: source, ...document, exclusive: true });
    const plan = [
      { id: 'find', operation: 'locate_office', args: { folder: work, name }, dependsOn: [] },
      { id: 'analyst', operation: 'analyze_office', args: { from: 'find' }, dependsOn: ['find'] },
      { id: 'write', operation: 'create_word_summary', args: { from: 'analyst', path: output }, dependsOn: ['analyst'] },
    ];
    const { id } = engine.create('Office summary ' + name, plan);
    await engine.start(id).finished;
    assert.equal(engine.status(id).state, 'completed', name);
    assert.match((await docs.execute('read', { path: output })).text, evidence);
    assert.equal((await fs.readFile(output)).subarray(0, 2).toString(), 'PK');
    assert.doesNotMatch(await fs.readFile(state, 'utf8'), evidence);
    engine = create();
    assert.equal(engine.status(id).state, 'completed');
  }
});
