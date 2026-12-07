# Formato da evidência de precisão e voz

O corpus original é a referência; não alterar as 100 frases ou as verificações. A validação usa o SHA-256 dos bytes UTF-8 do corpus e dos ficheiros de evidência, paths relativos à pasta de evidências, ficheiros regulares até 32 MiB e SHA-256 distinto por tentativa. O operador deve produzir uma evidência independente por tentativa, com estado inicial/final e observação verificável. Não repetir casos para alterar os resultados da primeira campanha.

`campaign.json`: objecto exacto version ("1.0.0"), commit (SHA Git de 40), installerSha256 (64), corpusSha256 (64), environment {machine:"Dell Latitude 5420",ramGiB:8,operator,conditions}, modes {normal,live}, wake {activate,deactivate}. Cada modo: {profile,input,results}; input typed/microphone respectivamente, profiles separados, 100 results. Cada resultado: {id,attemptId,status,critical,falseSuccess,duplicateEffects,uncontrolledLoop,latencyMs,observed,evidence:{path,sha256}}. status passed/failed/blocked. Flags booleanas. Latência ms não-negativa. ID 001..100; attemptId único em toda a campanha. Observed descreve a evidência independente. O verificador considera críticos, no mínimo, os casos de foco, ausência, media, desenho, recuperação/cancelamento e estados sensíveis; operador pode marcar outros. Os casos bloqueados impedem a conclusão. Não usar ficheiros de evidência sintéticos da CI.

Cada wake contém 40 entradas {attemptId,voice,condition,phrase,positive,recognized,evidence:{path,sha256}}. Voice A/B; condition quiet/ambient; cinco positivos por bloco e um de cada negativo fixado no corpus. Guardar separadamente posição, distância, ruído e vozes consentidas em conditions/evidência. Uma evidência distinta por tentativa. O resultado eligibleForHumanReview só significa que os limiares e a estrutura passaram; verificar manualmente cada evidência, as condições, a origem do binário e os restantes cenários 01–19. Não é autorização para release.

## Cobertura controlada, não campanha física

O novo teste executa directamente ferramentas reais Windows read_file/write_file nos registos partilhados, Normal e Live Direct, em pastas de ensaio independentes, para IDs 040–048 e 096. Verifica bytes, nomes, ausência inicial, fonte preservada, autorização e ausência de abertura de browser/confirmacões não previstas. Teste de missão existente acrescenta cancelamento por Live durante leitura real controlada, estado persistido e dependência não iniciada. A CI não mede compreensão da frase, microfone, GUI física ou desempenho Latitude. Nenhum dos 200 pedidos de aceitação física é creditado por estes ensaios.

## Correcção de regressão f8219d1

As duas pipelines anteriores falharam nos mesmos dois testes da nova prova: Normal devolvia texto em vez de recibo estruturado, e a rota local permitia escrita com allowActions desligado. Corrigido o registo comum para emitir status verified/effect_unknown, fileVerified e texto após leitura independente. Live mantém a verificação e não promove um recibo desconhecido; a autorização é verificada antes/depois da chamada. A opção de acções desligada prevalece sobre acesso local total, sem reduzir o âmbito de caminhos quando activada. O writer nativo verifica enabled antes do destino e antes da publicação; testes novos de bloqueio de escrita directa e de retorno incerto. As asserções originais (recibo, conteúdo exacto e recusa) permanecem. CI pendente.

### Falha de preparação Windows c172066

[Integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47804792927) e [build](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47804793109) pararam na âncora multilinha `available(signal)` / `const file=write?...` (linha 61). O módulo local copiado pode manter CRLF no runner; a transformação exigia LF. Normalização explícita, âncoras únicas mantidas e três testes próprios de transformação e escrita real/revogação. Nenhuma asserção existente removida. Os testes de paridade da revisão correctiva ainda aguardam execução.


### Continuação da paridade operacional

Os 10 IDs controlados de ficheiros por modo passam agora adicionalmente pelo gate herdado e diário real, com verificação de recibos sem conteúdo/caminhos e perda real de checkpoint antes de nova escrita. Dois cenários adicionais (um por modo) revogam a autorização após gravação de recibo de escrita real e exigem ausência de sucesso, estado incerto auditado e nenhum segundo efeito enquanto revogado. O estado local de missões é alinhado em Normal/Live como consulta restritiva local mesmo quando ações desligadas, nunca Remote ou durante actualização; perfil cognitivo mantém autorização mais estrita. CI pendente. Nenhuma tentativa física creditada; não altera corpus, limites ou critérios.
