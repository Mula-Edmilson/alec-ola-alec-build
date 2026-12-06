import { createHash, randomUUID } from 'node:crypto';
import { localIntent } from './alec-local-intent.mjs';

export function createMissionOperations({ registry, evidence, authorize }) {
  async function invoke(name, args, signal) {
    if (authorize() !== true) throw Error('mission_not_authorized');
    signal.throwIfAborted();
    const tool = registry().find(item => item.name === name);
    const parsed = tool?.parameters.safeParse(args);
    if (!parsed?.success) throw Error('mission_tool_unavailable');
    const result = await tool.execute(parsed.data, {
      signal, toolCallId: 'mission-' + randomUUID(), toolName: name,
    });
    signal.throwIfAborted();
    return result;
  }
  function application(args) {
    const value = typeof args?.app === 'string' ? localIntent('abre ' + args.app) : null;
    if (!value) throw Error('unknown_mission_application');
    return { app: value.args.target };
  }
  function targetNames(app) {
    const stem = app.replace(/\.exe$/, '');
    const labels = {
      notepad: ['bloco de notas'], explorer: ['file explorer', 'explorador de ficheiros', 'explorador de arquivos'],
      vlc: ['vlc media player', 'reprodutor multimédia vlc'], mspaint: ['paint'],
      taskmgr: ['task manager', 'gestor de tarefas', 'gerenciador de tarefas'],
    };
    return new Set([app, stem, ...(labels[stem] ?? [])]);
  }
  async function observeWindow({ app }, signal) {
    const result = await invoke('list_windows', {}, signal);
    if (typeof result !== 'string' || result.length > 100_000) return false;
    const names = targetNames(app);
    return result.split('\n').some(line => {
      const match = /^\s*window:[1-9]\d*\s{2,}(.+?)(?=\s+—\s+|\s{2,}\(|$)/.exec(line);
      return !!match && names.has(match[1].trim().toLowerCase());
    });
  }
  function textFile(args) {
    if (typeof args?.path !== 'string' || args.path.length > 1024 ||
        !/^[A-Z]:[\\/]/i.test(args.path) || /[\p{C}]/u.test(args.path) ||
        typeof args.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(args.sha256)) throw Error('invalid_mission_file');
    return { path: args.path, sha256: args.sha256.toLowerCase() };
  }
  return Object.freeze({
    open_application: {
      effect: true, normalize: application,
      async execute({ app }, signal) {
        if (!await observeWindow({ app }, signal)) await invoke('open', { target: app }, signal);
      },
      verify: observeWindow,
    },
    verify_application: { effect: false, normalize: application, verify: observeWindow },
    verify_text_file: {
      effect: false, normalize: textFile,
      async verify({ path, sha256 }, signal) {
        const result = await invoke('read_file', { path }, signal);
        return typeof result === 'string' && evidence('read_file', result) === 'observed' &&
          createHash('sha256').update(result).digest('hex') === sha256;
      },
    },
  });
}
