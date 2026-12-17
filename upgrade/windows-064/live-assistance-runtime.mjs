// Structured and bounded failure classification: no arbitrary error text to the model.
const known=new Set(['permission_revoked','not_approved','native_actions_disabled','tool_unavailable','invalid_native_arguments','native_tool_failed','target_not_found','transient_read_failed','hands_helper_failed','effect_unverified','image_unavailable','image_not_sent','argument_limit','cancelled','objective_call_limit','objective_time_limit','repeated_operation','security_audit_outcome_unconfirmed','folder_not_authorized','folder_store_invalid']);
export const ASSISTANCE_GUIDANCE='Antes de afirmar que não tens acesso, consulta a ferramenta pertinente ou o catálogo real. Não prometas nem inventes. Uma operação indisponível, uma ausência de resultado, um erro de argumentos, um alvo não encontrado, um orçamento esgotado e uma recusa não são equivalentes. Corrige argumentos inválidos usando o esquema e tenta uma observação segura quando o alvo não é encontrado, sem repetir efeitos incertos. Se uma ferramenta estiver indisponível, procura outra ferramenta autorizada que resolva o mesmo pedido. Se uma permissão foi realmente recusada, respeita-a, explica qual configuração ou recurso está bloqueado e oferece uma alternativa legítima. Não peças nova autorização para operações já concedidas pela política nativa. Não digas que só conversas quando as ferramentas estiverem disponíveis. Em tarefas longas, explica o progresso real, consulta estados existentes e continua até o limite; pede uma nova instrução apenas quando indispensável.';
// Lite has a strict combined prompt/schema budget; retain the operational essentials.
export const LITE_ASSISTANCE_GUIDANCE='Consulta ferramentas antes de negar acesso. Corrige argumentos pelo esquema; tenta alternativas autorizadas sem repetir efeitos incertos. Distingue erro, indisponibilidade e recusa; respeita autorizações nativas e não inventes resultados. Usa alec_current_location para pedidos locais quando disponível, nunca IP ou memória. Respeita precisão do Windows; se bloqueado, indica Geral > Localização no ALEC ou Privacidade e segurança > Localização no Windows. Só consulta para o pedido actual; não rastreies nem memorizes.';
export function structuredFailure(result){
 if(!result||typeof result!=='object')return 'native_tool_failed';
 const candidates=[result.code,result.error?.code,result.error,result.reason];
 for(const v of candidates){if(typeof v==='string'&&known.has(v))return v;if(v==='ENOENT')return 'target_not_found';if(v==='EACCES'||v==='EPERM')return 'permission_revoked';if(['EAGAIN','ETIMEDOUT','ECONNRESET','ECONNREFUSED','EAI_AGAIN','EBUSY'].includes(v))return 'transient_read_failed';}
 return 'native_tool_failed';
}
export function failureDetails(error,permissionFailure,missingTarget,transientReadError){
 const msg=String(error?.message||'');
 const code=known.has(msg)?msg:permissionFailure(error)?'permission_revoked':missingTarget(error)?'target_not_found':transientReadError(error)?'transient_read_failed':'native_execution_failed';
 const notes={
 permission_revoked:'A autorização da operação não está activa ou foi revogada. Verifica a configuração ou recurso específico; não contornes.',
 native_actions_disabled:'As operações nativas estão desactivadas. Usa a configuração de operações nativas, não uma suposta restrição de todos os recursos.',
 not_approved:'A confirmação necessária não foi concedida. Respeita a decisão. Não repitas a mesma operação.',
 tool_unavailable:'Esta ferramenta não está disponível no catálogo actual. Usa uma alternativa autorizada, se existir.',
 invalid_native_arguments:'O pedido de ferramenta não corresponde ao esquema. Corrige os argumentos e usa uma operação válida.',
 target_not_found:'O alvo não foi encontrado. Usa leitura, pesquisa ou inventário autorizado para localizar o alvo correcto.',
 transient_read_failed:'A leitura falhou transitoriamente. Usa uma observação alternativa; não repitas mutações.',
 security_audit_outcome_unconfirmed:'O sistema não conseguiu confirmar o registo de segurança. O efeito pode ser incerto; não contornes.',
 objective_call_limit:'Limite de chamadas deste pedido atingido. Comunica o que foi verificado.',
 objective_time_limit:'Limite de tempo atingido. Comunica o progresso verificado.',
 repeated_operation:'Operação já tentada; verifica o efeito em vez de a repetir.',
 native_tool_failed:'A ferramenta devolveu falha sem uma categoria verificável. Não é prova de falta de permissão.'
 };
 return {error:code,status:'failed',note:notes[code]||'A operação não devolveu um resultado confirmado. Verifica o estado ou tenta uma alternativa autorizada; não declares sucesso.'};
}
// Gemini can emit null for omitted optional fields. Only repair a failed parse
// if the original schema itself accepts the omission; required fields remain mandatory.
export function parseNativeArgs(parameters,args){
 const first=parameters.safeParse(args);
 if(first.success||!args||typeof args!=='object'||Array.isArray(args))return first;
 const cleaned=Object.fromEntries(Object.entries(args).filter(([,v])=>v!==null));
 if(Object.keys(cleaned).length===Object.keys(args).length)return first;
 const second=parameters.safeParse(cleaned);
 return second.success?second:first;
}
