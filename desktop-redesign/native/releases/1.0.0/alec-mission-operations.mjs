import { createHash, randomUUID } from 'node:crypto';
import { createDocumentMissionOperations } from './alec-document-mission.mjs';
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
  async function windowsFor({ app }, signal) {
    const result = await invoke('list_windows', { structured: true }, signal);
    const names = targetNames(app);
    const windows = new Set();
    if (Array.isArray(result?.windows)) {
      for (const window of result.windows.slice(0, 256)) {
        const identity = window?.exe || window?.app;
        if (Number.isSafeInteger(window?.id) && window.id > 0 &&
            typeof identity === 'string' && names.has(identity.trim().toLowerCase())) windows.add(window.id);
      }
      return [...windows];
    }
    if (typeof result !== 'string' || result.length > 100_000) return [];
    for (const line of result.split('\n')) {
      const match = /^\s*window:([1-9]\d*)\s{2,}(.+?)(?=\s+(?:—|-)\s+|\s{2,}\(|$)/.exec(line);
      const id = Number(match?.[1]);
      if (match && Number.isSafeInteger(id) && names.has(match[2].trim().toLowerCase())) windows.add(id);
    }
    return [...windows];
  }
  async function observeWindow(args, signal) {
    return (await windowsFor(args, signal)).length > 0;
  }
  function windowOperation(action, property) {
    async function observe(args, signal) {
      const ids = await windowsFor(args, signal);
      if (ids.length !== 1) return null;
      const [id] = ids;
      const result = await invoke('window_control', { action: 'status', window: id }, signal);
      return result?.state?.id === id && result.state.visible === true ? result.state : null;
    }
    return {
      effect: true, normalize: application,
      async execute(args, signal) {
        const state = await observe(args, signal);
        if (!state) throw Error('mission_window_missing_or_ambiguous');
        if (state[property] !== true) await invoke('window_control', { action, window: state.id }, signal);
      },
      async verify(args, signal) { return (await observe(args, signal))?.[property] === true; },
    };
  }
  function textFile(args) {
    if (typeof args?.path !== 'string' || args.path.length > 1024 ||
        !/^[A-Z]:[\\/]/i.test(args.path) || /[\p{C}]/u.test(args.path) ||
        typeof args.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(args.sha256)) throw Error('invalid_mission_file');
    return { path: args.path, sha256: args.sha256.toLowerCase() };
  }
  return Object.freeze({
    ...createDocumentMissionOperations(invoke),
    open_application: {
      effect: true, normalize: application,
      async execute({ app }, signal) {
        if (!await observeWindow({ app }, signal)) await invoke('open', { target: app }, signal);
      },
      verify: observeWindow,
    },
    verify_application: { effect: false, parallelRead: true, normalize: application, verify: observeWindow },
    focus_application: windowOperation('focus', 'foreground'),
    maximize_application: windowOperation('maximize', 'maximized'),
    verify_text_file: {
      effect: false, parallelRead: true, normalize: textFile,
      async verify({ path, sha256 }, signal) {
        const result = await invoke('read_file', { path }, signal);
        return typeof result === 'string' && evidence('read_file', result) === 'observed' &&
          createHash('sha256').update(result).digest('hex') === sha256;
      },
    },
  });
}
