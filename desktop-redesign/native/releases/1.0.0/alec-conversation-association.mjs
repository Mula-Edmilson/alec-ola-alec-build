// Bounded one-hop association over already authorised and redacted conversation turns.
// Co-occurrence is evidence of a possible relationship, not a verified fact.
const generic = new Set('projecto project projeto conversa assunto vamos fazer feito quero queria quero pode podes poderia preciso precisamos usar utiliza utilizar sistema aplicacao programa ficheiro arquivo dados informacao informacoes memoria modelo resposta agora depois antes continuar retomar decidir decisao tarefa trabalho local normal live obrigado perfeito certo claro novo nova anterior actual atual semana ontem hoje'.split(' '));
const distinctive = word => typeof word === 'string' && word.length >= 4 && !generic.has(word) && !/^\d+$/.test(word);
export function associateConversationTurns(records, keywords) {
  if (!Array.isArray(records) || !Array.isArray(keywords) || !keywords.length) return [];
  const requested = new Set(keywords.filter(distinctive));
  if (!requested.size) return [];
  const frequency = new Map();
  for (const record of records) for (const word of new Set(record.words)) {
    if (distinctive(word)) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  const cap = Math.max(3, Math.ceil(records.length * 0.2));
  const seeds = records.filter(r => r.score > 0 && r.words.some(w => requested.has(w)))
    .sort((a,b) => b.score-a.score || b.sessionLastActiveAt-a.sessionLastActiveAt || b.order-a.order).slice(0,8);
  const seedTerms = seeds.map(seed => new Set(seed.words.filter(w => distinctive(w) && !requested.has(w) && frequency.get(w) <= cap)));
  const related = [];
  for (const record of records) {
    if (record.score !== 0) continue;
    const words = new Set(record.words);
    let best = [];
    for (const anchors of seedTerms) {
      const shared = [...anchors].filter(w => words.has(w));
      if (shared.length > best.length) best = shared;
    }
    if (best.length >= 2) related.push({...record, score:0, association:{kind:'related', terms:best.slice(0,4)}});
  }
  return related.sort((a,b) => b.association.terms.length-a.association.terms.length || b.sessionLastActiveAt-a.sessionLastActiveAt || b.order-a.order).slice(0,3);
}
