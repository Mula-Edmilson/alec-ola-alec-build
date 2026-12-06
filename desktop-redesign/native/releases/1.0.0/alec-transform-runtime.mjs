// Restricted, pure data-program runtime. No eval, imports from programs or host I/O.
import { createHash } from 'node:crypto';

const MAX_SOURCE = 8192, MAX_DATA = 65536, MAX_ROWS = 128;
const MAX_TEXT = 1024, MAX_NODES = 128, MAX_DEPTH = 8, MAX_FIELDS = 16;
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,63}$/u;
const reserved = new Set(['__proto__', 'prototype', 'constructor']);
const fail = reason => { throw Error(reason); };
const validKey = v => typeof v === 'string' && KEY.test(v) && !reserved.has(v);
const exact = (v, keys) => v !== null && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const digest = s => createHash('sha256').update(s, 'utf8').digest('hex');
function parse(source, max) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > max) fail('transform_size_limit');
  try { return JSON.parse(source); } catch { fail('transform_invalid_json'); }
}
function scalar(v) {
  if (v === null || typeof v === 'boolean' || typeof v === 'number' && Number.isFinite(v) ||
      typeof v === 'string' && Buffer.byteLength(v) <= MAX_TEXT) return v;
  fail('transform_invalid_scalar');
}
function text(v) { if (typeof v !== 'string') fail('transform_expected_text'); return v; }
function rows(source) {
  const data = parse(source, MAX_DATA);
  if (!Array.isArray(data) || data.length > MAX_ROWS) fail('transform_row_limit');
  return data.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length > MAX_FIELDS) fail('transform_invalid_row');
    const clean = Object.create(null);
    for (const [key, value] of Object.entries(row)) {
      if (!validKey(key)) fail('transform_invalid_key');
      clean[key] = scalar(value);
    }
    return clean;
  });
}
function compile(source) {
  const data = parse(source, MAX_SOURCE);
  if (!exact(data, ['version', 'columns']) || data.version !== 1 || !Array.isArray(data.columns) ||
      !data.columns.length || data.columns.length > MAX_FIELDS) fail('transform_invalid_program');
  let nodes = 0;
  function expression(expr, depth = 1) {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH) fail('transform_complexity_limit');
    if (!expr || typeof expr !== 'object' || Array.isArray(expr)) fail('transform_invalid_expression');
    const child = value => expression(value, depth + 1);
    switch (expr.op) {
      case 'field': {
        if (!exact(expr, ['op', 'name']) || !validKey(expr.name)) fail('transform_invalid_field');
        const name = expr.name;
        return row => Object.hasOwn(row, name) ? row[name] : fail('transform_missing_field');
      }
      case 'literal': {
        if (!exact(expr, ['op', 'value'])) fail('transform_invalid_expression');
        const value = scalar(expr.value); return () => value;
      }
      case 'trim': case 'lower': case 'upper': case 'number': {
        if (!exact(expr, ['op', 'arg'])) fail('transform_invalid_expression');
        const op = expr.op, arg = child(expr.arg);
        return row => {
          const value = text(arg(row));
          if (op === 'number') {
            if (!/^[+-]?(?:\d{1,15})(?:\.\d{1,12})?$/u.test(value) || !Number.isFinite(Number(value))) fail('transform_invalid_number');
            return Number(value);
          }
          return scalar(op === 'trim' ? value.trim() : op === 'lower' ? value.toLowerCase() : value.toUpperCase());
        };
      }
      case 'concat': {
        if (!exact(expr, ['op', 'args']) || !Array.isArray(expr.args) || !expr.args.length || expr.args.length > 8) fail('transform_invalid_expression');
        const args = expr.args.map(child);
        return row => scalar(args.map(arg => text(arg(row))).join(''));
      }
      case 'equal': {
        if (!exact(expr, ['op', 'left', 'right'])) fail('transform_invalid_expression');
        const left = child(expr.left), right = child(expr.right);
        return row => left(row) === right(row);
      }
      case 'choose': {
        if (!exact(expr, ['op', 'when', 'yes', 'no'])) fail('transform_invalid_expression');
        const when = child(expr.when), yes = child(expr.yes), no = child(expr.no);
        return row => { const v = when(row); if (typeof v !== 'boolean') fail('transform_expected_boolean'); return v ? yes(row) : no(row); };
      }
      default: fail('transform_unknown_operation');
    }
  }
  const names = new Set();
  const columns = data.columns.map(column => {
    if (!exact(column, ['name', 'expr']) || !validKey(column.name) || names.has(column.name)) fail('transform_invalid_column');
    names.add(column.name);
    return [column.name, expression(column.expr)];
  });
  return Object.freeze({ digest: digest(source), run(input) {
    let size = 2;
    const output = rows(input).map(row => {
      const result = Object.create(null);
      for (const [key, evaluate] of columns) result[key] = scalar(evaluate(row));
      const encoded = JSON.stringify(result);
      size += Buffer.byteLength(encoded) + 1;
      if (size > MAX_DATA) fail('transform_output_limit');
      return encoded;
    });
    return '[' + output.join(',') + ']';
  } });
}

export function compileTransform(source) { return compile(source); }
const canonical = source => JSON.stringify(rows(source).map(row => Object.fromEntries(Object.keys(row).sort().map(key => [key, row[key]]))));
// The trusted host supplies independent fixtures. Never accept a model's self-tests as this gate.
export function verifyTransform(source, fixtures) {
  if (!Array.isArray(fixtures) || fixtures.length < 2 || fixtures.length > 8) fail('transform_independent_fixtures_required');
  const program = compile(source), seen = new Set();
  for (const fixture of fixtures) {
    if (!exact(fixture, ['input', 'expected'])) fail('transform_invalid_fixture');
    const key = digest(canonical(fixture.input));
    if (seen.has(key)) fail('transform_duplicate_fixture');
    seen.add(key);
    if (canonical(program.run(fixture.input)) !== canonical(fixture.expected)) fail('transform_fixture_mismatch');
  }
  return Object.freeze({ digest: program.digest, verified: fixtures.length });
}
