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
