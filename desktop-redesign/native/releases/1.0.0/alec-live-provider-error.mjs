// Classify structured provider errors without exposing provider text or credentials.
export function classifyLiveProviderError(error) {
  const status = error?.status;
  const code = error?.code;
  if (status === 'RESOURCE_EXHAUSTED' || code === 429 || code === 8) return 'policy_or_quota';
  if (status === 'UNAUTHENTICATED' || status === 'PERMISSION_DENIED' || [401,403,7,16].includes(code)) return 'provider_authorization';
  if (status === 'NOT_FOUND' || code === 404 || code === 5) return 'provider_model_unavailable';
  if (status === 'UNAVAILABLE' || status === 'INTERNAL' || [500,502,503,504,13,14].includes(code)) return 'provider_overloaded';
  return 'provider_rejected_request';
}

// Only fixed protocol categories may cross the evolvable boundary. Unknown
// provider strings, response bodies, credentials and stack traces stay out.
const statuses=new Set(['RESOURCE_EXHAUSTED','UNAUTHENTICATED','PERMISSION_DENIED','NOT_FOUND','UNAVAILABLE','INTERNAL']);
const codes=new Set([429,8,401,403,7,16,404,5,500,502,503,504,13,14]);
export function sanitizeProviderError(error){
 return {status:statuses.has(error?.status)?error.status:null,code:codes.has(error?.code)?error.code:null};
}
let observer=null,observing=false,lastObservation=-Infinity;
export function setLiveProviderErrorObserver(fn){
 if(typeof fn!=='function')throw Error('provider_error_observer_invalid');
 if(observer!==null)throw Error('provider_error_observer_already_installed');
 observer=fn;
}
// The existing synchronous trusted classification remains authoritative for
// session teardown. Shadow verification never delays voice or retries actions.
// At most one observation per 30s, with no queue of provider data.
export function observeLiveProviderError(error){
 const safe=sanitizeProviderError(error),kind=classifyLiveProviderError(safe);
 const now=Date.now();
 if(observer&&!observing&&now-lastObservation>=30000){
  observing=true;lastObservation=now;
  Promise.resolve().then(()=>observer(safe)).catch(()=>{}).finally(()=>{observing=false;});
 }
 return kind;
}

const MODELS = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000';
const MAX_CATALOG = 512 * 1024;

export async function discoverCompatibleLiveModel({ apiKey, current, signal, request = fetch }) {
  const response = await request(MODELS, {
    headers: { 'x-goog-api-key': apiKey },
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  });
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > MAX_CATALOG) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_CATALOG) return null;
      chunks.push(Buffer.from(value));
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const body = JSON.parse(Buffer.concat(chunks, size).toString('utf8'));
  if (!Array.isArray(body.models)) return null;
  for (const model of body.models) {
    const id = /^models\/(gemini-[a-z0-9.-]{1,100})$/.exec(model?.name)?.[1];
    if (id && id !== current && Array.isArray(model.supportedGenerationMethods) &&
        model.supportedGenerationMethods.some(method => method === 'bidiGenerateContent')) return id;
  }
  return null;
}
