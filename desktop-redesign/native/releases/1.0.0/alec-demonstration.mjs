import { localIntent } from './alec-local-intent.mjs';

export function createDemonstrationRecorder({ clock = Date.now, operation = 'open' } = {}) {
  let current = null;
  const lifetime = 5 * 60_000;
  const maximum = 16;
  function active() {
    if (current && clock() - current.start >= lifetime) current = null;
    return current;
  }
  return Object.freeze({
    start(name) {
      if (active()) throw Error('demonstration_already_recording');
      if (typeof name !== 'string' || !name.trim() || name.length > 80 || /[\p{C}]/u.test(name)) throw Error('invalid_demonstration_name');
      current = { name: name.trim(), start: clock(), apps: [] };
    },
    record(receipt) {
      const draft = active();
      if (!draft || draft.apps.length >= maximum || receipt?.state !== 'verified' || receipt.tool !== operation) return;
      const candidate = localIntent('abre ' + receipt.application);
      if (candidate?.args.target === receipt.application && candidate && draft.apps.at(-1) !== receipt.application) {
        draft.apps.push(receipt.application);
      }
    },
    stop() {
      const draft = active();
      if (!draft?.apps.length) throw Error('no_verified_demonstration');
      current = null;
      return { name: draft.name, apps: [...draft.apps] };
    },
    cancel() { current = null; },
    snapshot() { const draft = active(); return { recording: !!draft, count: draft?.apps.length ?? 0 }; },
  });
}
