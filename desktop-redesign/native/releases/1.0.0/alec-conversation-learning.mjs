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
// Automatic learning works on complete conversational clauses, not commands or
// a prescribed opening phrase. Only verbatim, durable self-disclosures are
// retained; questions, quotations, sensitive values and hypothetical framing
// are excluded. No model-generated text is treated as a user's fact.
const nonPersonalFraming=/\b(?:traduz|traduza|reescreve|reescreva|repete|repita|fict[ií]ci[oa]|personagem|faz de conta|faz-de-conta|suponhamos|se eu|se fosse|disse que|diz que|exemplo|simula|interpreta|cita)\b/iu;
const extraSensitive=/(?:\b(?:pin|iban|cvv|cvc|n[uú]mero de conta|diagn[oó]stico|medica[cç][aã]o|orienta[cç][aã]o sexual|religi[aã]o|partido pol[ií]tico)\b)/iu;
export function conversationMemoryCandidates(value){
 if(typeof value!=='string'||value.length>4000||/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(value)||sensitive.test(value)||extraSensitive.test(value)||nonPersonalFraming.test(value)||/["“”«»]/u.test(value)||/^\s*(?:ALEC_INTERNAL_|\(|\[)/u.test(value))return [];
 const clauses=value.split(/(?<=[.!?])\s+|\n+|;\s*|,\s+(?=(?:e\s+)?(?:eu\s+)?(?:prefiro|gosto|adoro|n[aã]o gosto|trabalho|uso|sou|tenho|o meu|a minha)\b)/iu);
 const results=[];
 for(let clause of clauses.slice(0,16)){
  clause=clause.trim().replace(/^(?:(?:alec|ol[aá]|bom dia|boa tarde|boa noite|sim|bem|ali[aá]s|na verdade|por falar nisso|a prop[oó]sito|sabes|sabias|olha)[,!:]\s*)+/iu,'').replace(/^(?:e\s+)?eu\s+/iu,'').replace(/^e\s+(?=(?:prefiro|gosto|adoro|trabalho|uso|sou|tenho)\b)/iu,'');
  if(!clause||clause.length>200||/[?:]/u.test(clause)||uncertain.test(clause))continue;
  const text=clause.replace(/[.!]+$/u,'').trim();
  if(!text||/[,;]/u.test(text)&&/\b(?:mas|se|talvez|por enquanto)\b/iu.test(text))continue;
  const direct=conversationMemoryCandidate(text);
  let category=direct?.category;
  if(!category){
   if(/^(?:(?:adoro|detesto|odeio|aprecio|costumo|normalmente (?:uso|fa[cç]o|trabalho|escolho)|habitualmente (?:uso|fa[cç]o|trabalho)|sou f[aã] de|o meu favorito [ée]|a minha favorita [ée]|a minha prefer[eê]ncia [ée]|a minha cor favorita [ée]|o meu estilo favorito [ée]|gosto mais de|n[aã]o suporto|n[aã]o aprecio|n[aã]o gosto de|prefiro|gosto de)\s+\S.{1,}|(?:[\p{L}][\p{L}\s-]{1,35}) [ée] o meu favorito)$/iu.test(text))category='preference';
   else if(/^(?:chamo-me|o meu nome [ée]|sou (?:um |uma )?|trabalho como|a minha profiss[aã]o [ée]|estudo|sou de|vivo em)\s*\S.{1,}$/iu.test(text))category='identity';
   else if(/^(?:(?:o meu|meu|o nosso|nosso) (?:projecto|projeto|neg[oó]cio|site|website|aplica[cç][aã]o|produto|cliente)|(?:estou a desenvolver|estou a trabalhar no projecto|desenvolvo|trabalho no projecto))\s+\S.{1,}$/iu.test(text))category='project';
   else if(/^(?:uso|utilizo|trabalho com|tenho (?:um|uma|dois|duas)|o meu (?:computador|port[aá]til|pc|telem[oó]vel|equipamento|c[aâ]mara|sistema)|a minha (?:empresa|equipa|ag[eê]ncia))\s+\S.{1,}$/iu.test(text))category='note';
  }
  if(category&&!results.some(x=>x.category===category&&x.text.toLowerCase()===text.toLowerCase()))results.push({category,text});
 }
 return results;
}
export function captureConversationMemory({messages, source, allowed=()=>false, store, automatic=false}) {
  if (!['conversation_typed','conversation_voice'].includes(source) || !Array.isArray(messages) || !allowed()) return 0;
  let count = 0;
  for (const message of messages.slice(0,8)) {
    if (!allowed() || count >= (automatic?4:2)) break;
    if (message?.role !== 'user') continue;
    const text = typeof message.content === 'string' ? message.content : Array.isArray(message.content) && message.content.length === 1 && message.content[0]?.type === 'text' ? message.content[0].text : null;
    const candidates = automatic ? conversationMemoryCandidates(text) : [conversationMemoryCandidate(text)].filter(Boolean);
    for(const candidate of candidates){
      if(!allowed()||count>=4)return count;
      try {
        const before = store.snapshot();
        if (before.problem || !allowed()) return count;
        const existing = before.entries.find(e=>e.category===candidate.category&&e.text.toLowerCase()===candidate.text.toLowerCase());
        if (existing && (!automatic || existing.status!=='pending')) continue;
        if (!allowed()) return count;
        const after = automatic ? store.learn(candidate.category,candidate.text,source) : store.propose(candidate.category,candidate.text,source);
        if (!after.problem && after.entries.some(e=>e.category===candidate.category&&e.text.toLowerCase()===candidate.text.toLowerCase()&&e.status===(automatic?'approved':'pending'))) count++;
      } catch { return count; }
    }
  }
  return count;
}

/* Explicit requests are independent of automatic learning and cloud disclosure.
 * Read the actual local turn transcript, never model-authored memory content.
 * The existing review-first store remains the authority. */
export function explicitConversationCandidate(request){
  if(typeof request!=='string'||request.length>500||/[\r\n\u0000-\u001f\u007f]/u.test(request))return null;
  const command=request.trim().replace(/^alec[,:]?\s+/iu,'');
  const m=command.match(/^(?:(?:memoriza|recorda|lembra-te|lembre-se)\s+que\s+|(?:guarda|regista|registre)\s+(?:localmente\s+)?(?:a seguinte informaç[aã]o|esta informaç[aã]o|esta memória)\s*[:,]?\s+|(?:memorize|remember)\s+that\s+)(.+)$/iu);
  if(!m)return null;
  const text=m[1].trim().replace(/[.!]+$/u,'').trim();
  if(!text||text.length>200||sensitive.test(text)||/[?;"“”«»]|[.!]\s/u.test(text))return null;
  const category=/^(?:o meu projecto|meu projecto|o projecto|o projeto|projecto|projeto|project)\b/iu.test(text)?'project':/^(?:prefiro|gosto de|não gosto|não prefiro)\b/iu.test(text)?'preference':'note';
  return {category,text};
}
export function saveExplicitConversationMemory({request,source='voice_request',allowed=()=>false,store,automatic=false}={}){
  if(!allowed())return {saved:false,reason:'local_memory_not_authorized'};
  if(!['typed_request','voice_request'].includes(source))return {saved:false,reason:'invalid_source'};
  const candidate=explicitConversationCandidate(request)||(automatic?conversationMemoryCandidate(request):null);
  if(!candidate)return {saved:false,reason:'no_safe_explicit_request',note:'Use a single explicit request: memoriza que ...; never claim a write without a receipt.'};
  try{
    const before=store.snapshot();
    if(before.problem||!allowed())return {saved:false,reason:'local_memory_unavailable'};
    const same=e=>e.category===candidate.category&&e.text.toLowerCase()===candidate.text.toLowerCase();
    const existing=before.entries.find(same);
    if(existing&&(!automatic||existing.status!=='pending'))return {saved:false,reason:'already_exists',memoryStatus:existing.status,note:'Existing entry was not changed or reactivated.'};
    if(!allowed())return {saved:false,reason:'local_memory_not_authorized'};
    const after=automatic?store.learn(candidate.category,candidate.text,source):store.propose(candidate.category,candidate.text,source);
    if(after.problem||!after.entries.some(e=>same(e)&&e.status===(automatic?'approved':'pending')))return {saved:false,reason:'write_unverified'};
    if(!allowed())return {saved:false,reason:'permission_revoked_after_write',note:'Check local panel before repeating; effect may exist.'};
    return {saved:true,memoryStatus:automatic?'approved':'pending',storage:'local',note:automatic?'Saved and active under the persistent local memory policy. General cloud context was not changed.':'Saved locally for review. Approve it in the memory panel before using it as an approved fact. General cloud context was not changed.'};
  }catch{return {saved:false,reason:'write_unverified'};}
}
