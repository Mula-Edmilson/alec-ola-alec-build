import { execFile } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { win32 as path } from 'node:path';

const DIGEST = /^[0-9a-f]{64}$/;
const MAX_UNITS = 6;
const MAX_CHUNKS = 4;
const OFFICE_KINDS = Object.freeze({ '.docx': 'paragraph_block', '.xlsx': 'worksheet', '.pptx': 'slide' });
const OFFICE_UNITS = { '.docx': 'bloco', '.xlsx': 'folha', '.pptx': 'slide' };
const officeExtension = value => {
  const extension = path.extname(localPath(value)).toLowerCase();
  if (!Object.hasOwn(OFFICE_KINDS, extension)) throw Error('invalid_mission_office_format');
  return extension;
};

function localPath(value, suffix) {
  if (typeof value !== 'string' || value.length > 1024 || !/^[a-z]:\\[^\\]/i.test(value) ||
      /[/:*?"<>|\p{C}]/u.test(value.slice(2)) ||
      value.slice(3).split('\\').some(part => !part || /[. ]$/.test(part) ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)) ||
      (suffix && path.extname(value).toLowerCase() !== suffix)) throw Error('invalid_mission_document_path');
  return value;
}
function input(args) {
  if (typeof args?.from !== 'string' || !/^[a-z][a-z0-9_-]{0,39}$/i.test(args.from)) throw Error('invalid_mission_document_input');
  return { from: args.from };
}
function fileCheckpoint(data, extension) {
  const pathname = localPath(data?.path, extension);
  if (extension === '.docx') return { path: pathname };
  if (data?.digest === undefined) return { path: pathname };
  if (!DIGEST.test(data.digest) || !Number.isInteger(data.pages) || data.pages < 1 || data.pages > MAX_UNITS) {
    throw Error('invalid_document_checkpoint');
  }
  return { path: pathname, digest: data.digest, pages: data.pages };
}
const json = value => typeof value === 'string' ? JSON.parse(value) : value;
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function extract(pages) {
  const entries = [];
  for (const [index, page] of pages.entries()) {
    const compact = page.replace(/\s+/gu, ' ').trim();
    if (!compact || compact.length < 24) continue;
    const candidates = [...new Intl.Segmenter('pt', { granularity: 'sentence' }).segment(compact)]
      .map(item => item.segment.trim());
    // Preserve source order. Keep up to two complete sentences per page.
    const chosen = candidates.filter(text => text.length >= 28 && text.length <= 460).slice(0, 2);
    if (chosen.length) entries.push('Página ' + (index + 1) + ' — ' + chosen.join(' '));
  }
  if (!entries.length) throw Error('mission_pdf_no_extractable_text');
  return entries;
}

// Use the native object model of each visible Word document window. This does not launch Word.
const WORD_OBSERVATION = Buffer.from(`
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
$expected = [IO.Path]::GetFullPath([Console]::In.ReadToEnd())
$word = @(Get-Process -Name WINWORD -ErrorAction SilentlyContinue)
if (!$word.Count) { exit 0 }
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class AlecWordWindows {
    private delegate bool Visit(IntPtr window, IntPtr data);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(Visit visit, IntPtr data);
    [DllImport("user32.dll")]
    private static extern bool EnumChildWindows(IntPtr parent, Visit visit, IntPtr data);
    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out int process);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr window, StringBuilder name, int capacity);
    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);
    [DllImport("oleacc.dll")]
    private static extern int AccessibleObjectFromWindow(IntPtr window, uint id, ref Guid iid,
        [MarshalAs(UnmanagedType.IDispatch)] out object accessible);

    public static IntPtr[] VisibleDocumentWindows(int[] processes) {
        var wordProcesses = new HashSet<int>(processes);
        var windows = new List<IntPtr>();
        EnumWindows((top, data) => {
            int process;
            GetWindowThreadProcessId(top, out process);
            if (!wordProcesses.Contains(process) || !IsWindowVisible(top) || IsIconic(top)) return true;
            EnumChildWindows(top, (child, unused) => {
                var name = new StringBuilder(32);
                GetClassName(child, name, name.Capacity);
                if (name.ToString() == "_WwG" && IsWindowVisible(child)) windows.Add(child);
                return windows.Count < 128;
            }, IntPtr.Zero);
            return windows.Count < 128;
        }, IntPtr.Zero);
        return windows.ToArray();
    }

    public static object DocumentWindow(IntPtr handle) {
        var dispatch = new Guid("00020400-0000-0000-C000-000000000046");
        object window;
        const uint nativeObjectModel = 0xFFFFFFF0;
        return AccessibleObjectFromWindow(handle, nativeObjectModel, ref dispatch, out window) == 0 ? window : null;
    }
}
'@
foreach ($handle in [AlecWordWindows]::VisibleDocumentWindows([int[]] $word.Id)) {
  try {
    $window = [AlecWordWindows]::DocumentWindow($handle)
    if (!$window) { continue }
    $actual = [string] $window.Document.FullName
    if ([string]::Equals($actual, $expected, [StringComparison]::Ordinal)) {
      [Console]::Write('verified')
      exit 0
    }
  } catch { continue }
}
`, 'utf16le').toString('base64');

async function observeWordDocument(file, signal) {
  if (process.platform !== 'win32' || !process.env.SystemRoot) return false;
  const executable = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return new Promise(resolve => {
    const worker = execFile(executable, ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', WORD_OBSERVATION], {
      signal, windowsHide: true, timeout: 4000, maxBuffer: 8192,
    }, (error, stdout) => resolve(!error && stdout === 'verified'));
    worker.stdin?.on('error', () => {});
    worker.stdin?.end(file, 'utf8');
  });
}

export function createDocumentMissionOperations(invoke, { observeWord = observeWordDocument } = {}) {
  async function readUnits(file, signal, kind, labels = false) {
    const pages = [];
    let total;
    for (let unit = 1; unit <= (total ?? 1); unit++) {
      let offset = 0;
      let text = '';
      let label;
      for (let chunk = 0; chunk < MAX_CHUNKS; chunk++) {
        const result = json(await invoke('alec_document_read', { path: file, unit, offset, limit: 4000 }, signal));
        const count = result?.totalUnits;
        if (!Number.isInteger(count) || count < 1 || count > MAX_UNITS || (total && count !== total) ||
            result.unit !== unit || result.offset !== offset || typeof result.text !== 'string' ||
            (kind && result.kind !== kind)) throw Error('mission_document_unit_limit_or_change');
        total = count;
        if (labels && kind === 'worksheet') {
          const sheet = result.sheet;
          if (typeof sheet !== 'string' || !sheet.trim() || sheet.length > 80 || /[\p{C}]/u.test(sheet) ||
              (label !== undefined && sheet !== label)) throw Error('mission_worksheet_label_changed');
          label = sheet;
        }
        text += result.text;
        if (result.nextOffset === null) break;
        if (chunk === MAX_CHUNKS - 1 || result.nextOffset !== offset + result.text.length || !result.text.length) {
          throw Error('mission_document_truncated');
        }
        offset = result.nextOffset;
      }
      pages.push(labels ? { text, ...(label ? { label } : {}) } : text);
    }
    return pages;
  }
  function officeSections(units, extension) {
    const excerpts = units.flatMap(({ text, label }, index) => {
      const lines = text.split(/\r?\n/u).map(line => line.trim()).filter(line => /[\p{L}\p{N}]/u.test(line.replace(/^\[\d+\]\s*/, '')));
      const selected = lines.slice(0, 3).map(line => line.length > 340 ? line.slice(0, 339) + '…' : line);
      if (!selected.length) return [];
      const name = label ?? OFFICE_UNITS[extension] + ' ' + (index + 1);
      return [name + ' — ' + selected.join(' · ')];
    });
    if (!excerpts.length) throw Error('mission_office_no_extractable_text');
    return excerpts;
  }
  async function readOffice(file, signal) {
    return readUnits(file, signal, OFFICE_KINDS[officeExtension(file)], true);
  }
  async function wordSections(source, signal) {
    if (source.units) {
      const units = await readOffice(source.path, signal);
      if (hash(units) !== source.digest || units.length !== source.units) throw Error('mission_source_changed');
      return ['Resumo extractivo — ' + path.basename(source.path), 'Unidades analisadas · ' + units.length,
        ...officeSections(units, officeExtension(source.path))];
    }
    const pages = await readUnits(source.path, signal);
    if (hash(pages) !== source.digest || pages.length !== source.pages) throw Error('mission_source_changed');
    return ['Resumo extractivo — ' + path.basename(source.path), 'Trechos seleccionados do PDF · ' + pages.length + ' páginas analisadas', ...extract(pages)];
  }
  function locateDocument(validatePath, checkpoint) {
    return {
      effect: false, normalize(args) {
        const folder = localPath(args?.folder);
        const name = args?.name;
        if (typeof name !== 'string' || name.length > 120 || /[\\/:]/.test(name)) throw Error('invalid_mission_file_name');
        validatePath(path.join(folder, name));
        return { folder, name };
      },
      checkpoint,
      async verify({ folder, name }, signal) {
        const result = await invoke('list_files', { dir: folder }, signal);
        if (typeof result !== 'string') return false;
        const matches = result.split(/\r?\n/).filter(entry => entry.toLowerCase() === name.toLowerCase());
        if (matches.length !== 1) return false;
        const pathname = path.join(folder, matches[0]);
        validatePath(pathname);
        const access = json(await invoke('alec_document_access', { path: pathname }, signal));
        return access?.authorized === true ? { path: pathname } : false;
      },
    };
  }
  const officePath = value => { officeExtension(value); return value; };
  return {
    locate_pdf: locateDocument(value => localPath(value, '.pdf'), data => fileCheckpoint(data, '.pdf')),
    locate_office: locateDocument(officePath, data => ({ path: officePath(data?.path) })),
    analyze_office: {
      effect: false, normalize: input, inputs: a => [a.from], inputOperation: 'locate_office', timeout: 95_000,
      checkpoint(data) {
        const pathname = officePath(data?.path);
        if (!DIGEST.test(data.digest) || !Number.isInteger(data.units) || data.units < 1 || data.units > MAX_UNITS) {
          throw Error('invalid_office_analysis_checkpoint');
        }
        return { path: pathname, digest: data.digest, units: data.units };
      },
      async verify({ from }, signal, previous) {
        const source = previous[from];
        const units = await readOffice(source.path, signal);
        officeSections(units, officeExtension(source.path));
        return { path: source.path, digest: hash(units), units: units.length };
      },
    },
    analyze_pdf: {
      effect: false, normalize: input, inputs: a => [a.from], inputOperation: 'locate_pdf', timeout: 95_000,
      checkpoint(data) {
        const value = fileCheckpoint(data, '.pdf');
        if (!value.digest) throw Error('invalid_pdf_analysis_checkpoint');
        return value;
      },
      async verify({ from }, signal, previous) {
        const source = previous[from];
        const pages = await readUnits(source.path, signal);
        extract(pages);
        return { path: source.path, digest: hash(pages), pages: pages.length };
      },
    },
    create_word_summary: {
      effect: true, normalize: args => ({ ...input(args), path: localPath(args.path, '.docx') }),
      inputs: a => [a.from], inputOperation: ['analyze_pdf', 'analyze_office'], timeout: 180_000,
      checkpoint: data => fileCheckpoint(data, '.docx'),
      async execute(args, signal, previous) {
        const sections = await wordSections(previous[args.from], signal);
        const receipt = json(await invoke('alec_document_create', { path: args.path, sections, exclusive: true }, signal));
        if (receipt?.verified !== true) throw Error('mission_word_write_unverified');
        return sections;
      },
      async verify(args, signal, previous, written) {
        const expected = written ?? await wordSections(previous[args.from], signal);
        let text = '';
        for (let i = 0; i < MAX_CHUNKS; i++) {
          const part = json(await invoke('alec_document_read', { path: args.path, unit: 1, offset: text.length, limit: 4000 }, signal));
          if (part?.kind !== 'paragraph_block' || part.paragraphCount !== expected.length || part.offset !== text.length ||
              part.totalUnits !== 1 || typeof part.text !== 'string') return false;
          text += part.text;
          if (part.nextOffset === null) {
            return text === expected.map((value, index) => '[' + (index + 1) + '] ' + value).join('\n') ? { path: args.path } : false;
          }
          if (!part.text.length || part.nextOffset !== text.length) return false;
        }
        return false;
      },
    },
    open_word_review: {
      effect: true, normalize: input, inputs: a => [a.from], inputOperation: 'create_word_summary',
      async execute({ from }, signal, previous) {
        const target = localPath(previous[from].path, '.docx');
        const access = json(await invoke('alec_document_access', { path: target }, signal));
        if (access?.authorized !== true) throw Error('mission_word_access_unverified');
        if (!await observeWord(target, signal)) await invoke('open', { target, app: 'winword.exe' }, signal);
      },
      async verify({ from }, signal, previous) {
        const target = localPath(previous[from].path, '.docx');
        const access = json(await invoke('alec_document_access', { path: target }, signal));
        if (access?.authorized !== true) return false;
        // Allow Word to finish opening the file while bounding observation of busy COM.
        for (let attempt = 0; attempt < 3; attempt++) {
          signal.throwIfAborted();
          if (await observeWord(target, signal)) return true;
          if (attempt < 2) await delay(250, undefined, { signal });
        }
        return false;
      },
    },
  };
}
