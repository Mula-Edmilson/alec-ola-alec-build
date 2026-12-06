import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { applicationRequest, localIntent } from './alec-local-intent.mjs';

const MAX_ALIASES = 24;
const anaphora = new Set(['ultima aplicacao que abriste', 'last app you opened']);
const aliasKey = value => typeof value === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} ]{0,35}$/u.test(value.trim())
  ? value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() : null;

export function createIntentContext(file, clock = Date.now) {
  let last = null;
  let aliases = new Map();
  try {
    const bytes = readFileSync(file);
    if (bytes.length > 12_000) throw Error('intent_store_limit');
    const data = JSON.parse(bytes.toString('utf8'));
    if (data.version !== 1 || !Array.isArray(data.aliases) || data.aliases.length > MAX_ALIASES) throw Error('invalid_intent_store');
    for (const { name, app } of data.aliases) {
      const key = aliasKey(name);
      const intent = localIntent('abre ' + app);
      if (!key || !intent || intent.args.target !== app || aliases.has(key) || anaphora.has(key) || localIntent('abre ' + key)) {
        throw Error('invalid_intent_alias');
      }
      aliases.set(key, { name, app });
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw Error('intent_store_unavailable', { cause: error });
  }
  const recent = () => last && clock() - last.time < 10 * 60_000 ? last.intent : null;
  function save(next) {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const temp = file + '.' + randomUUID() + '.tmp';
    try {
      writeFileSync(temp, JSON.stringify({ version: 1, aliases: [...next.values()] }), { flag: 'wx', mode: 0o600 });
      renameSync(temp, file);
    } finally { rmSync(temp, { force: true }); }
    aliases = next;
  }
  return Object.freeze({
    resolve(request) {
      const direct = localIntent(request);
      if (direct) return direct;
      const key = applicationRequest(request);
      if (anaphora.has(key)) return recent();
      const learned = aliases.get(key);
      return learned ? localIntent('abre ' + learned.app) : null;
    },
    verified(intent) {
      const original = localIntent('abre ' + intent?.args?.target);
      if (original?.args.target === intent?.args?.target && original) last = { intent: original, time: clock() };
    },
    learn(name) {
      const key = aliasKey(name);
      const last = recent();
      if (!key || !last || localIntent('abre ' + key) || anaphora.has(key) || aliases.has(key) || aliases.size >= MAX_ALIASES) {
        throw Error('invalid_or_unavailable_alias');
      }
      save(new Map([...aliases, [key, { name: name.trim(), app: last.args.target }]]));
    },
    remove(name) {
      const next = new Map(aliases);
      if (!next.delete(aliasKey(name))) throw Error('unknown_intent_alias');
      save(next);
    },
    snapshot() {
      return { last: recent()?.label ?? null, aliases: [...aliases.values()].map(entry => ({ ...entry })) };
    },
  });
}
