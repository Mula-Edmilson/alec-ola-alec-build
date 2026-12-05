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
]);

export function localIntent(text) {
  if (typeof text !== 'string' || text.length > 160 || /[\p{C}]/u.test(text)) return null;
  // Match complete, explicit requests. Paths, quotations and compound instructions use the normal planner.
  const normalized = text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  const match = /^(?:alec[, ]+)?(?:por favor[, ]+)?(?:abre|abra|abrir|open)\s+(?:(?:o|a|the)\s+)?(.+?)(?:,? por favor)?[!.]?$/.exec(normalized);
  if (!match) return null;
  const app = apps.get(match[1].trim());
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
  } catch {
    return { state: signal.aborted ? 'CANCELLED' : 'FAILED', id };
  }
}

export function localIntentMessage(label, state) {
  switch (state) {
    case 'COMPLETED': return 'Confirmei que a janela do ' + label + ' está aberta.';
    case 'CANCELLED': return 'O pedido foi cancelado. O estado da janela ficou por confirmar.';
    case 'FAILED': return 'A tentativa de abrir o ' + label + ' falhou.';
    default: return 'Pedi ao Windows para abrir o ' + label + ', mas a janela ficou por confirmar.';
  }
}
