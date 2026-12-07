import { normalizeGitHubFileReceipt } from './alec-github-reader.mjs';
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
  const connectorId = /^[a-zA-Z0-9_.:-]{1,96}$/u;
  return Object.freeze({
    ...createDocumentMissionOperations(invoke),
    verify_mcp_read: {
      effect: false, timeout: 12_000,
      normalize(args) {
        const kind=args?.kind??'tool';
        const identifier=kind==='resource'?/^[a-zA-Z][a-zA-Z0-9+.-]{0,24}:[^\p{C}\s]{1,400}$/u:connectorId;
        if(!['tool','resource','prompt'].includes(kind)||typeof args?.server!=='string'||!connectorId.test(args.server)||
          typeof args.tool!=='string'||!identifier.test(args.tool)||typeof args.sha256!=='string'||! /^[a-f0-9]{64}$/iu.test(args.sha256))throw Error('invalid_mission_mcp_receipt');
        return {server:args.server,tool:args.tool,sha256:args.sha256.toLowerCase(),...(kind==='tool'?{}:{kind})};
      },
      async verify({server,tool,sha256,kind='tool'},signal){
        const receipt=await invoke('alec_mcp_read_receipt',{server,tool,...(kind==='tool'?{}:{kind})},signal);
        return receipt?.status==='observed'&&receipt.server===server&&receipt[kind]===tool&&receipt.sha256===sha256&&
          (kind==='tool'||receipt.kind==='external_data');
      },
    },
    verify_github_mcp_file: {
      effect: false, timeout: 12_000,
      normalize(args) {
        if (typeof args?.sha256 !== 'string' || !/^[a-f0-9]{64}$/iu.test(args.sha256)) throw Error('invalid_mission_github_file');
        return { ...normalizeGitHubFileReceipt(args), sha256: args.sha256.toLowerCase() };
      },
      async verify({repository,path,commit,sha256}, signal) {
        const receipt = await invoke('alec_github_mcp_file',{repository,path,commit},signal);
        return receipt?.status === 'observed' && receipt.repository === repository && receipt.path === path &&
          receipt.commit === commit && receipt.sha256 === sha256;
      },
    },
    verify_github_workflow: {
      effect: false, timeout: 12_000,
      normalize(args) {
        if (typeof args?.repository !== 'string' || !/^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_.-]{1,100}$/u.test(args.repository) ||
            !Number.isSafeInteger(args.runId) || args.runId < 1 ||
            typeof args.sha !== 'string' || !/^[a-f0-9]{40}$/iu.test(args.sha)) throw Error('invalid_mission_github_workflow');
        return { repository: args.repository.toLowerCase(), runId: args.runId, sha: args.sha.toLowerCase() };
      },
      async verify({ repository, runId, sha }, signal) {
        const receipt = await invoke('alec_github_inspect', { action: 'workflow', repository, runId }, signal);
        return receipt?.repository === repository && receipt.id === runId && receipt.sha === sha &&
          receipt.status === 'observed' && receipt.runStatus === 'completed' && receipt.conclusion === 'success';
      },
    },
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
