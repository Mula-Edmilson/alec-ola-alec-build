import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { normalizeMission } from './alec-mission-engine.mjs';

const MAX_RECIPES = 32;
const MAX_SIZE = 256 * 1024;
const identifier = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const cleanName = name => typeof name === 'string' && name.trim().length > 0 && name.length <= 80 && !/[\p{C}]/u.test(name);
const planDigest = plan => createHash('sha256').update(JSON.stringify(plan)).digest('hex');
const clone = value => structuredClone(value);

export function createMissionSkills({ file, operations, missions }) {
  let recipes = [];
  try {
    const bytes = readFileSync(file);
    if (bytes.length > MAX_SIZE) throw Error('skill_store_limit');
    const data = JSON.parse(bytes.toString('utf8'));
    if (data.version !== 1 || !Array.isArray(data.recipes) || data.recipes.length > MAX_RECIPES) throw Error('invalid_skill_store');
    const ids = new Set();
    recipes = data.recipes.map(recipe => {
      if (!identifier.test(recipe.id) || ids.has(recipe.id) || !cleanName(recipe.name) ||
          !Number.isSafeInteger(recipe.version) || recipe.version < 1 ||
          !identifier.test(recipe.sourceMission) ||
          !['draft', 'active', 'disabled'].includes(recipe.status) ||
          (recipe.lab !== null && !identifier.test(recipe.lab))) throw Error('invalid_skill_record');
      ids.add(recipe.id);
      const plan = normalizeMission(recipe.plan.goal, recipe.plan.steps, operations);
      if (planDigest(plan) !== recipe.digest || recipe.status === 'active' && !recipe.lab) throw Error('invalid_skill_integrity');
      return { id: recipe.id, name: recipe.name, version: recipe.version, sourceMission: recipe.sourceMission,
        lab: recipe.lab, status: recipe.status, digest: recipe.digest, plan };
    });
    const active = recipes.filter(recipe => recipe.status === 'active').map(recipe => recipe.name.toLowerCase());
    if (new Set(active).size !== active.length) throw Error('ambiguous_skill_version');
  } catch (error) {
    if (error.code !== 'ENOENT') throw Error('mission_skill_store_unavailable', { cause: error });
  }
  function save(next) {
    const data = JSON.stringify({ version: 1, recipes: next });
    if (Buffer.byteLength(data) > MAX_SIZE || next.length > MAX_RECIPES) throw Error('mission_skill_store_full');
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const temp = file + '.' + randomUUID() + '.tmp';
    try {
      writeFileSync(temp, data, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      renameSync(temp, file);
    } finally { rmSync(temp, { force: true }); }
    recipes = next;
  }
  const get = id => {
    const recipe = recipes.find(item => item.id === id);
    if (!recipe) throw Error('mission_skill_not_found');
    return recipe;
  };
  const view = ({ plan, ...recipe }) => ({
    ...recipe, capabilities: [...new Set(plan.steps.map(step => step.operation))],
  });
  function learn(name, sourceMission) {
    if (!cleanName(name)) throw Error('invalid_mission_skill_name');
    const plan = missions.demonstration(sourceMission);
    const previous = recipes.filter(recipe => recipe.name.toLowerCase() === name.trim().toLowerCase());
    const digest = planDigest(plan);
    if (previous.some(recipe => recipe.digest === digest)) throw Error('mission_skill_duplicate');
    const version = Math.max(0, ...previous.map(recipe => recipe.version)) + 1;
    const recipe = { id: randomUUID(), name: name.trim(), version, digest, sourceMission, status: 'draft', lab: null, plan };
    save([recipe, ...recipes]);
    return view(recipe);
  }
  function labPlan(recipe) {
    const steps = recipe.plan.steps.map(step => ({
      ...step, operation: ['open_application','focus_application','maximize_application'].includes(step.operation) ? 'verify_application' : step.operation,
    }));
    for (const step of steps) {
      if (!Object.hasOwn(operations, step.operation) || operations[step.operation].effect) throw Error('mission_skill_lab_unsafe');
    }
    return normalizeMission('Laboratório · ' + recipe.name, steps, operations);
  }
  function laboratory(id) {
    const recipe = get(id);
    if (recipe.status !== 'draft' || recipe.lab && !['failed', 'cancelled'].includes(missions.status(recipe.lab).state)) {
      throw Error('mission_skill_lab_unavailable');
    }
    const plan = labPlan(recipe);
    const lab = missions.create(plan.goal, plan.steps);
    try {
      save(recipes.map(item => item.id === id ? { ...item, lab: lab.id } : item));
    } catch (error) {
      missions.cancel(lab.id);
      throw error;
    }
    return lab;
  }
  function activate(id) {
    const recipe = get(id);
    if (!recipe.lab || !['draft', 'disabled'].includes(recipe.status) ||
        missions.status(recipe.lab).state !== 'completed') throw Error('mission_skill_validation_required');
    const plan = missions.demonstration(recipe.lab);
    if (planDigest(plan) !== planDigest(labPlan(recipe))) throw Error('mission_skill_lab_invalid');
    save(recipes.map(item => item.id === id ? { ...item, status: 'active' } :
      item.name.toLowerCase() === recipe.name.toLowerCase() && item.status === 'active' ? { ...item, status: 'disabled' } : item));
    return view(get(id));
  }
  function disable(id) {
    const recipe = get(id);
    if (recipe.status !== 'active') throw Error('mission_skill_not_active');
    save(recipes.map(item => item.id === id ? { ...item, status: 'disabled' } : item));
    return view(get(id));
  }
  function replay(id) {
    const recipe = get(id);
    if (recipe.status !== 'active') throw Error('mission_skill_not_active');
    const plan = clone(recipe.plan);
    if (planDigest(plan) !== recipe.digest) throw Error('invalid_skill_integrity');
    return missions.create(plan.goal, plan.steps);
  }
  return Object.freeze({ learn, laboratory, activate, disable, replay, list: () => recipes.map(view) });
}
