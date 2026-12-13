// Read-only retrieval over the existing conversation store. No model or network access.
// Session times are not turn times. Historical text is untrusted data, not instructions.
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const stop = new Set('que qual quais como sobre para por com uma umas uns dos das nos nas este esta esse essa aquele aquela aquilo isto isso meu minha nossos hoje ontem semana passada passado anterior ultima ultimo conversa conversas falamos falei discutimos lembrar lembras recordas lembra recordar retomar continuar lembro lembrar lembra te voce alec ontem dias dia mes meses ano anos atras'.split(' '));
const terms = text => [...new Set((normalize(text).match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter(t => !stop.has(t)))];
const midnight = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const days = (date, amount) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
export function conversationWindow(query, now = Date.now()) {
  const q = normalize(query), today = midnight(new Date(now));
  if (!Number.isFinite(today.getTime())) throw new TypeError('invalid recall clock');
  if (/\banteontem\b/.test(q)) return [days(today, -2).getTime(), days(today, -1).getTime()];
  if (/\bontem\b/.test(q)) return [days(today, -1).getTime(), today.getTime()];
  if (/\bsemana passada\b/.test(q)) {
    const monday = days(today, -((today.getDay() + 6) % 7));
    return [days(monday, -7).getTime(), monday.getTime()];
  }
  if (/\bhoje\b/.test(q)) return [today.getTime(), days(today, 1).getTime()];
  if (/\bultimos? sete dias\b|\bultimos? 7 dias\b/.test(q)) return [days(today, -6).getTime(), days(today, 1).getTime()];
  return null;
}
const secret = /(?:\b(?:password|senha|palavra[- ]passe|api[-_ ]?key|chave de api|access[-_ ]?token|secret|credencial|token de acesso)\b\s*[:=]|\b(?:sk|ghp|github_pat|sk-proj|sk-fish)[-_][a-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i;
function messageText(message, redact) {
  if (!['user', 'assistant'].includes(message?.role) || message.summary === true) return '';
  const raw = typeof message.content === 'string' ? message.content : Array.isArray(message.content)
    ? message.content.filter(p => p?.type === 'text' && typeof p.text === 'string').map(p => p.text).join('\n') : '';
  if (!raw.trim() || secret.test(raw)) return '';
  const clean = String(redact(raw)).trim();
  return secret.test(clean) ? '' : clean.slice(0, 1000);
}
export function rankConversationHistory({sessions, query, now = Date.now(), redact = value => value, limit = 6, maxChars = 3600} = {}) {
  if (!Array.isArray(sessions) || typeof query !== 'string' || !query.trim() || query.length > 1000) return [];
  const window = conversationWindow(query, now), keywords = terms(query);
  if (!window && !keywords.length) return [];
  const matches = [];
  for (const session of sessions.slice(0, 120)) {
    if (session?.version !== 1 || session.kind === 'intro' || !/^\d{8}-\d{6}-[a-z0-9]{6}$/.test(session.id ?? '') || !Array.isArray(session.messages)) continue;
    const from = session.startedAt, to = session.lastActiveAt;
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 || to < from || from > now) continue;
    if (window && (to < window[0] || from >= window[1])) continue;
    const messages = session.messages.slice(-1000);
    for (let i = 0; i < messages.length; i++) {
      if (messages[i]?.role !== 'user') continue;
      const user = messageText(messages[i], redact);
      if (!user) continue;
      const next = messages[i + 1];
      const assistant = next?.role === 'assistant' ? messageText(next, redact) : '';
      const words = new Set(terms(user + ' ' + assistant));
      const score = keywords.filter(w => words.has(w)).length;
      if (keywords.length && score === 0) continue;
      matches.push({sessionId: session.id, sessionStartedAt: from, sessionLastActiveAt: to, user, assistant, score, order: i});
    }
  }
  matches.sort((a,b) => b.score - a.score || b.sessionLastActiveAt - a.sessionLastActiveAt || b.order - a.order);
  const result = [], seen = new Set();
  let remaining = Math.max(0, Math.min(6000, Number(maxChars) || 0));
  for (const {score, order, ...entry} of matches) {
    const key = normalize(entry.user + '\n' + entry.assistant);
    const cost = entry.user.length + entry.assistant.length + 150;
    if (seen.has(key) || cost > remaining) continue;
    seen.add(key); remaining -= cost; result.push(entry);
    if (result.length >= Math.max(1, Math.min(12, Number(limit) || 1))) break;
  }
  return result;
}
