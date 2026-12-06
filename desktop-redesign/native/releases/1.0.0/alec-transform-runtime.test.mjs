import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileTransform, verifyTransform } from './alec-transform-runtime.mjs';
const field = name => ({ op: 'field', name });
const literal = value => ({ op: 'literal', value });
const program = columns => JSON.stringify({ version: 1, columns });
const col = (name, expr) => ({ name, expr });
const source = program([col('name', { op: 'upper', arg: { op: 'trim', arg: field('name') } }), col('amount', { op: 'number', arg: field('amount') })]);
const fixtures = [{ input: '[{"name":" Ana ","amount":"12.5"}]', expected: '[{"name":"ANA","amount":12.5}]' }, { input: '[{"name":"João","amount":"-3"}]', expected: '[{"amount":-3,"name":"JOÃO"}]' }];
test('executes new bounded conversion and verifies independently supplied fixtures', () => {
  assert.equal(compileTransform(source).run(fixtures[0].input), fixtures[0].expected);
  assert.equal(verifyTransform(source, fixtures).verified, 2);
  assert.match(verifyTransform(source, fixtures).digest, /^[a-f0-9]{64}$/);
  assert.throws(() => verifyTransform(source, [fixtures[0], { ...fixtures[1], expected: '[]' }]), /fixture_mismatch/);
  assert.throws(() => verifyTransform(source, [fixtures[0], fixtures[0]]), /duplicate_fixture/);
  assert.throws(() => verifyTransform(source, [fixtures[0]]), /fixtures_required/);
});
test('program composes conditional and concatenation expressions', () => {
  const p = compileTransform(program([col('label', { op: 'choose', when: { op: 'equal', left: field('active'), right: literal(true) }, yes: { op: 'concat', args: [literal('OK '), field('name')] }, no: literal('off') })]));
  assert.equal(p.run('[{"active":true,"name":"Mula"},{"active":false}]'), '[{"label":"OK Mula"},{"label":"off"}]');
});
test('rejects code, filesystem, network, subprocess and dependency instructions', () => {
  for (const op of ['eval','import','readFile','fetch','spawn','require','process','env','while']) {
    assert.throws(() => compileTransform(program([col('value', { op })])), /unknown_operation/);
  }
  assert.throws(() => compileTransform('process.exit(0)'), /invalid_json/);
  assert.throws(() => compileTransform(JSON.stringify({ version: 1, columns: [col('a', literal(1))], dependencies: ['x'] })), /invalid_program/);
  const p = compileTransform(program([col('value', field('value'))]));
  const payload = JSON.stringify([{value: 'require("fs").readFileSync("secret")'}]);
  assert.equal(p.run(payload), payload);
});
test('rejects prototype keys, malformed input and ambiguous output', () => {
  for (const key of ['constructor','prototype','__proto__']) {
    assert.throws(() => compileTransform(program([col(key, literal(1))])), /invalid_column/);
    assert.throws(() => compileTransform(program([col('a', field(key))])), /invalid_field/);
  }
  const p = compileTransform(source);
  assert.throws(() => p.run('[{"__proto__":"x"}]'), /invalid_key/);
  assert.throws(() => p.run('[{"name":"x","amount":{}}]'), /invalid_scalar/);
  assert.throws(() => p.run('[{"name":"x"}]'), /missing_field/);
  assert.throws(() => p.run('[{"name":"x","amount":"Infinity"}]'), /invalid_number/);
  assert.throws(() => compileTransform(program([col('x', literal(1)),col('x', literal(2))])), /invalid_column/);
});
test('enforces source, input, output, row, scalar and expression budgets', () => {
  assert.throws(() => compileTransform(' '.repeat(8193)), /size_limit/);
  assert.throws(() => compileTransform(source).run(' '.repeat(65537)), /size_limit/);
  assert.throws(() => compileTransform(source).run(JSON.stringify(Array(129).fill({}))), /row_limit/);
  let expr = literal('x'); for (let i = 0; i < 9; i++) expr = { op: 'trim', arg: expr };
  assert.throws(() => compileTransform(program([col('a',expr)])), /complexity_limit/);
  assert.throws(() => compileTransform(program([col('a',literal('x'.repeat(1025)))])), /invalid_scalar/);
  const p = compileTransform(program([col('a',literal('x'.repeat(1024)))]));
  assert.throws(() => p.run(JSON.stringify(Array(128).fill({}))), /output_limit/);
});
