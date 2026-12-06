import { randomUUID } from 'node:crypto';

const apps = new Map([
  ['bloco de notas', { target: 'notepad.exe', label: 'Bloco de Notas' }],
  ['notepad', { target: 'notepad.exe', label: 'Bloco de Notas' }],
  ['notepad.exe', { target: 'notepad.exe', label: 'Bloco de Notas' }],
  ['explorador de ficheiros', { target: 'explorer.exe', label: 'Explorador de Ficheiros' }],
  ['explorador de arquivos', { target: 'explorer.exe', label: 'Explorador de Ficheiros' }],
  ['explorer.exe', { target: 'explorer.exe', label: 'Explorador de Ficheiros' }],
  ['vlc', { target: 'vlc.exe', label: 'VLC' }],
  ['vlc.exe', { target: 'vlc.exe', label: 'VLC' }],
  ['paint', { target: 'mspaint.exe', label: 'Paint' }],
  ['mspaint.exe', { target: 'mspaint.exe', label: 'Paint' }],
  ['gestor de tarefas', { target: 'taskmgr.exe', label: 'Gestor de Tarefas' }],
  ['gerenciador de tarefas', { target: 'taskmgr.exe', label: 'Gestor de Tarefas' }],
  ['taskmgr.exe', { target: 'taskmgr.exe', label: 'Gestor de Tarefas' }],
]);

export function windowsOpenOperation(args) {
  if (typeof args?.target !== 'string') return args;
  const target = args.target.trim();
  const mistakenUrl = /^https?:\/\/([a-z0-9_-]+\.exe)\/?$/i.exec(target);
  const alias = (mistakenUrl?.[1] ?? target).toLowerCase();
  const app = apps.get(alias) ?? apps.get(alias + '.exe');
  // The open adapter ignores the application override for a bare application target.
  return app ? { ...args, target: app.target, app: undefined } : args;
}

export function applicationRequest(text) {
  if (typeof text !== 'string' || text.length > 160 || /[\p{C}]/u.test(text)) return null;
  const normalized = text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  const match = /^(?:alec[, ]+)?(?:por favor[, ]+)?(?:abre|abra|abrir|open)\s+(?:(?:o|a|the)\s+)?(.+?)(?:,? por favor)?[!.]?$/.exec(normalized);
  return match?.[1].trim() ?? null;
}

export function localIntent(text) {
  // Match complete, explicit requests. Compound instructions use the normal planner.
  const app = apps.get(applicationRequest(text));
  return app ? { tool: 'open', args: { target: app.target }, label: app.label } : null;
}

export async function runLocalIntent(intent, registry, evidence, signal) {
  const tool = registry().find(entry => entry.name === intent.tool);
  const parsed = tool?.parameters.safeParse(intent.args);
  if (!parsed?.success) return null;
  const id = 'local-reflex-' + randomUUID();
  if (signal.aborted) return { state: 'CANCELLED', id };
  try {
    const result = await tool.execute(parsed.data, { signal, toolCallId: id, toolName: intent.tool });
    if (signal.aborted) return { state: 'CANCELLED', id };
    return { state: evidence(intent.tool, result) === 'verified' ? 'COMPLETED' : 'UNVERIFIED', id };
  } catch (error) {
    if (signal.aborted) return { state: 'CANCELLED', id };
    const denied = ['EACCES', 'EPERM'].includes(error?.code) ||
      /said no|not.approved|permission_revoked|actions_disabled|denied|forbidden/i.test(String(error?.message ?? ''));
    return { state: denied ? 'BLOCKED' : 'FAILED', id };
  }
}

export function localIntentMessage(label, state) {
  switch (state) {
    case 'COMPLETED': return 'Confirmei que a janela do ' + label + ' está aberta.';
    case 'CANCELLED': return 'O pedido foi cancelado. O estado da janela ficou por confirmar.';
    case 'BLOCKED': return 'A autorização local bloqueou a abertura do ' + label + '.';
    case 'FAILED': return 'A tentativa de abrir o ' + label + ' falhou.';
    default: return 'Pedi ao Windows para abrir o ' + label + ', mas a janela ficou por confirmar.';
  }
}
