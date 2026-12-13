// Read-only exact evidence consolidation; do not infer agreement, overwrite facts or delete source history.
export function consolidateConversationEvidence(entries) {
  const groups = new Map();
  const canonical = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/gu,' ');
  for (const entry of entries) {
    const key = JSON.stringify([canonical(entry.user),canonical(entry.assistant)]);
    const evidence = {sessionId:entry.sessionId,sessionStartedAt:entry.sessionStartedAt,sessionLastActiveAt:entry.sessionLastActiveAt};
    let group = groups.get(key);
    if (!group) {
      group = {entry:{...entry}, sources:new Map()};
      groups.set(key,group);
    }
    const previous = group.sources.get(evidence.sessionId);
    if (!previous) group.sources.set(evidence.sessionId,evidence);
    else group.sources.set(evidence.sessionId,{sessionId:evidence.sessionId,sessionStartedAt:Math.min(previous.sessionStartedAt,evidence.sessionStartedAt),sessionLastActiveAt:Math.max(previous.sessionLastActiveAt,evidence.sessionLastActiveAt)});
    if (group.entry.association && !entry.association) group.entry={...entry};
  }
  return [...groups.values()].map(({entry,sources}) => {
    if (sources.size<2) return entry;
    const provenance = [...sources.values()].sort((a,b)=>b.sessionLastActiveAt-a.sessionLastActiveAt || a.sessionId.localeCompare(b.sessionId));
    return {...entry,repeatedEvidence:{distinctSessions:sources.size, sources:provenance.slice(0,3),earliestSessionStartedAt:Math.min(...provenance.map(v=>v.sessionStartedAt)),latestSessionLastActiveAt:Math.max(...provenance.map(v=>v.sessionLastActiveAt))}};
  });
}
