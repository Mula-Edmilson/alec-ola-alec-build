# Fase 06 — Final Acceptance & Certification

## Candidato fixado

- Código: ccf28f3912cb870a8d91af99e533972ec9abfa11; árvore Git 8e441cc97e2c61f872530c41d98bae9881d1d92e.
- [Sandbox Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47880783256), [Integration Checks](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47880783380), [Windows Candidate](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47880783272): success, todos referentes ao mesmo SHA.
- [Artefacto interno Windows x64](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47880783272/artifacts/16089815043), não é release final. Assinatura/versão 1.0.0 definitiva por certificar; verificar SHA256.txt e proveniência antes da instalação. O SHA do instalador não foi independentemente verificado nesta auditoria.
- Integração: 235 resultados Node reportados (234 aprovados, zero falhas, um skip GitHub MCP oficial autenticado); não somar testes repetidos da pipeline Desktop nem inferir precisão física. Jobs de SO e provas separadas adicionais não contabilizados nesses totais.

## Evidências verificadas nos logs

Sandbox job 146844598289: utilizador Windows standard, AppContainer real, geração restrita, corrupção real, recuperação proactiva e replan da mesma missão, lições de falha e sucesso preservadas com identidade estável; adaptador de ensaio explícito, sem modelo externo. Não é uma prova de voz ou execução geral de código.

Integration job 146844711353: Guardian SCM e migração DPAPI entre identidades, GitHub Actions tentativa/SHA reais, missão persistente de cinco passos local/MCP/GitHub, Microsoft Playwright com Edge, PDF/DOCX. GitHub MCP oficial autenticado explicitamente ignorado.

Windows job 146844754198: compilação NSIS, testes do sidecar, wake matcher e sessão de voz nativa (não microfone físico), preservação de memória/competência/preferência/identidade e missão em pausa na instalação/reinício com perfil representativo, Guardian policy, MCP instalado e revogação/bloqueio. Ensaio de upgrade de outra variante e assinatura foram ignorados conforme configuração do candidato; não contar como provas. O job visual-review separado foi ignorado; a geometria/capturas Edge no job build passaram.

## Métricas

12 amostras/variante na integração: transporte Guardian subprocesso 48.8114 ms mediana / 52.3205 p95; worker 1.1218 / 1.7688. HTTP local sem auditoria 1.68525 / 1.9658; resposta auditada 59.22915 / 77.7431; conclusão durável 108.38455 / 140.1976 ms. Mediana de resposta +3414.56% sobre microbenchmark sem auditoria. Degradação da conclusão durável face a 64.71 ms observados em revisão anterior; ambientes/carga não controlados de forma comparável entre runs. Não é medição comparativa 0.8.5 vs 1.0.0 no Latitude, não diagnostica causa de regressão nem passa o limite <=10%. Persistência local continua dominante: início 35.42135 ms, conclusão 33.3996 ms; avanço Guardian 14.36515 / 11.8505 ms. Manter integridade e recibos duráveis.

## Cenários de aceitação (sem alteração de critérios)

| ID | Estado | Evidência ainda necessária |
|---|---|---|
| 01 | Parcial | tarefa real no Desktop, lacuna sem resposta falsa |
| 02 | Parcial | geração autónoma de código e testes gerais com modelo real |
| 03 | Parcial | isolamento de código geral; prova Desktop |
| 04 | Parcial | activação geral e ensaios negativos no produto |
| 05 | Parcial | tarefa original real com competência nova no Desktop |
| 06 | Parcial | reutilização da competência nova após reinício do Desktop |
| 07 | Parcial | diagnóstico e reparação geral, regressão independente |
| 08 | Parcial | rollback geral e prova no Desktop |
| 09 | Parcial | GitHub MCP oficial autenticado e painel visual |
| 10 | Parcial | escrita real em repo externo autorizado com CI e PR draft |
| 11 | Parcial | missão composta no Desktop, incluindo integração autorizada de escrita |
| 12 | Parcial | paridade completa Normal/Live com voz real |
| 13 | Bloqueado | dois fornecedores reais e ensaio de rede IA desligada |
| 14 | Parcial | manutenção no Desktop e proactividade geral persistente |
| 15 | Parcial | competência nova através de Native MCP no Desktop e revogação |
| 16 | Parcial | demonstração semântica, variação de janela e replay após reinício |
| 17 | Parcial | migração do instalador final assinado, recuperação e retoma física |
| 18 | Parcial | 100 pedidos por modo, acústica, desempenho e ecossistema completos |
| 19 | Bloqueado | gates anteriores, instalador real 1.0.0 e autorização explícita de assinatura |

17 parciais, 2 bloqueados, 0 integralmente certificados. Não equivale a zero funcionalidades aprovadas.

## Campanha física e dependências

Usar [corpus fixado](PRECISION-CORPUS.md), [formato de evidências](PRECISION-EVIDENCE.md), [roteiro Latitude](../../ALEC-LATITUDE-ACCEPTANCE.md) e [protocolo de recursos](../../ALEC-RESOURCE-PROTOCOL.md), sem alterar corpus, limites ou requisitos. Zero de 100 tentativas físicas documentadas por modo nesta auditoria, não 100 falhas. Metas 99/100 por modo, >=95% por expressão, zero falsos sucessos/duplicações/loops e todos casos críticos. O responsável de engenharia deve conduzir a recolha; não atribuir ao proprietário toda a execução manual. Acesso físico autorizado necessário para microfone, percepção e comparação de desempenho. Dois fornecedores funcionais no cofre local e repositório externo de ensaio expressamente autorizado são dependências; nunca solicitar credencial em chat. Foundation universal e código geral continuam lacunas de engenharia, não meros bloqueios externos.

## Decisão

Fase 06 iniciada; baseline CI aprovada, candidato interno disponível. Sem certificação final, sem assinatura e sem publicação. Esta actualização documental não modifica o código candidato. Não iniciar Fase 07 como release final enquanto gates obrigatórios não passarem.



## Continuação 5aa500a — build interna 1.0.0

Ambos workflows aprovados; versão real do EXE instalada e preservação de perfil confirmadas. Integration 237 aprovados/1 skip/0 falhas. HTTP: baseline mediana 1.9475 ms / p95 2.3098; resposta auditada 73.53665 / 624.6855; conclusão durável 114.35135 / 1299.2303 (12 amostras). Pico relevante, causa não isolada; não passa por inferência o gate físico. [Artefacto interno](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47898822789/artifacts/16096641128) e dados do recibo em FINAL-BUILD.md. A verificação independente de instalação limpa foi submetida, ainda não aprovada. Critérios 01–19 inalterados; não há autorização de assinatura ou release.


Instalação limpa independente de 5aa500a aprovada (47900808750). Nova revisão de engenharia altera o runtime de manutenção para orçamento persistente e auditoria por tentativa, portanto exige nova compilação e nova prova do instalador exacto. Mantêm-se os critérios e bloqueios anteriores; sem release.


## Validação cumulativa 843f726

248 PASS, 0 FAIL, 1 SKIP em Integration (47904832644). 222 PASS, 0 FAIL, 3 SKIP em resultados Node do Windows Candidate (47904832740). Os onze testes novos foram aprovados; sandbox real da revisão 9ec3a69 aprovada (47903805289). Nenhuma falha atribuída aos workflows intermédios cancelados. Testes reais demonstram manutenção restrita persistente, expiração/revogação de grant e revogação MCP independente antes de inicialização HTTP. Instalador 1.0.0 confirmado e preservação de perfil/reinício. Bench HTTP 12 amostras: baseline 1.1995 ms mediana / 2.4817 p95; resposta auditada 24.3995 / 48.4010; durável 49.8218 / 78.8947. Melhoria observada face ao run anterior, sem equivalência ao gate físico de 10%. Mantêm-se lacunas de engenharia (mediação universal, evolução/reparação geral, proactividade geral), GitHub autenticado e ensaios externos/físicos. Não alterar os 19 critérios. Fase 06 aberta; instalação limpa do candidato novo pendente; assinatura e publicação não executadas.


Instalação limpa independente do binário 843f726 aprovada (47909288074). Continuação da certificação operacional: ensaios reais de ficheiros em ambos adaptadores passam pelo gate de auditoria, perda de checkpoint e revogação no recibo final com efeito já realizado e bloqueio de novo efeito. Alinhamento da consulta local restritiva de missões Normal/Live. Nova revisão runtime exige nova compilação e validação; CI pendente. A campanha física continua 0/100 documentados por modo.


### Correcção da regressão a071249

Integration 47911560977 e Windows 47911561155 falharam nos mesmos quatro ensaios novos Windows. O primeiro read foi recusado `permission_revoked`; os dois ensaios de revogação não chegaram à escrita (ENOENT). Causa demonstrada pela comparação dos logs com checked(): o mkdtemp criava a própria raiz do journal; a inicialização exclusiva exige raiz inexistente. Corrigida fixture para criar pai temporário e usar filho ainda inexistente, afirmando bootstrap disponível/zero eventos, removendo também continuidade irmã no cleanup. A leitura de evidência usa resourceHash=SHA256 do nome fixo, como o journal real; não se procura recurso em claro. Mantidos os quatro testes e todas as verificações de efeitos/negação/uncertainty; nenhuma política de runtime relaxada. Reexecução CI pendente. Sem assinatura/release.


## Consolidação 404a3c4 e decisão de aceitação

Integration job 146954441063 (47912777954): 251 resultados Node, 250 PASS, 0 FAIL, 1 SKIP GitHub MCP oficial. Windows job 146954443486 (47912778112): aprovado, PE 1.0.0 instalado e preservação de perfil, reinício, Guardian e MCP com revogação. Os quatro ensaios que falharam em a071249 passaram sem reduzir condições; os 10 IDs 040–048 e 096 por adaptador têm efeitos em ficheiros reais, leitura independente, gate herdado, diário persistente e recusa após perda de checkpoint. Dois ensaios verificam efeito único e confirmação recusada após revogação no recibo. Não são 20 pedidos físicos nem avaliação de microfone. Artefacto 16103141735 fixado em FINAL-BUILD.md. Nova instalação limpa independente pendente; sem mudanças runtime neste commit.

Revisão dos gates: CI e compilação aprovadas no âmbito exercitado. Cenários 01–12, 14–18 permanecem parciais; 13 e 19 bloqueados. Sem crédito de campanha física (0/100 por modo). A engenharia de detecção/geração/reparação geral, mediação universal e demonstração semântica ainda não está concluída; não transferir estas lacunas para o utilizador. Dependências externas distintas: Latitude e microfone físicos, fornecedores reais no cofre, repositório autorizado para escrita e GitHub MCP oficial. Não declarar certificação integral, assinatura ou publicação. Não reconstruir o candidato enquanto se verifica o artefacto exacto.
