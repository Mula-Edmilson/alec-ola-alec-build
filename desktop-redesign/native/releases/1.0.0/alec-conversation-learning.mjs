// Conservative, local extraction. Only direct user statements are eligible.
const sensitive = /(?:senha|password|palavra.passe|segredo|secret|token|credencial|api.?key|chave.?api|private.?key|cart[aã]o|passaporte|nuit|biometr|morada|endere[cç]o|telefone|e-?mail|@|https?:|\b\d{5,}\b|[a-z0-9_-]{40,})/iu;
const uncertain = /\b(?:talvez|acho que|se calhar|por enquanto|hoje|amanh[ãa]|agora|nesta semana|temporariamente|por exemplo|imagina|sup[õo]e|finge|poderia|gostaria|queria)\b/iu;
export function conversationMemoryCandidate(value) {
  if (typeof value !== 'string' || /[\r\n\u0000-\u001f\u007f]/u.test(value)) return null;
  const text = value.trim().replace(/\s+/g,' ').replace(/^alec[, :]\s*/iu,'').replace(/[.!]+$/u,'').trim();
  if (!text || text.length > 200 || sensitive.test(text) || uncertain.test(text) || /[?"“”«»;:]/u.test(text)) return null;
  if (/^(?:n[ãa]o\s+)?(?:prefiro|gosto de)\s+[^,]+$/iu.test(text)) return {category:'preference',text};
  if (/^(?:o meu projecto|o meu projeto|meu projecto|meu projeto)\s+[^,]+$/iu.test(text)) return {category:'project',text};
  return null;
}
export function captureConversationMemory({messages, source, allowed=()=>false, store}) {
  if (!['conversation_typed','conversation_voice'].includes(source) || !Array.isArray(messages) || !allowed()) return 0;
  let count = 0;
  for (const message of messages.slice(0,8)) {
    if (!allowed() || count >= 2) break;
    if (message?.role !== 'user') continue;
    const text = typeof message.content === 'string' ? message.content : Array.isArray(message.content) && message.content.length === 1 && message.content[0]?.type === 'text' ? message.content[0].text : null;
    const candidate = conversationMemoryCandidate(text);
    if (!candidate) continue;
    try {
      const before = store.snapshot();
      if (before.problem || !allowed()) break;
      const existing = before.entries.some(e=>e.category===candidate.category&&e.text.toLowerCase()===candidate.text.toLowerCase());
      if (existing) continue;
      const after = store.propose(candidate.category,candidate.text,source);
      if (after.entries.some(e=>e.category===candidate.category&&e.text===candidate.text&&e.status==='pending')) count++;
    } catch { break; }
  }
  return count;
}
