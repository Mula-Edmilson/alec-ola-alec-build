# Matriz de requisitos — ALEC 1.0.0

A revisão `c67a2d16e3ff587766a09986e402aa956a14119e` passou a [integração Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47635540432) e a [compilação e instalação internas x64](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47635540533). Os ficheiros de missão `alec-*.mjs` abaixo estão em `desktop-redesign/native/releases/1.0.0/`.

| Critério | Implementação e teste | Estado e limitação |
| --- | --- | --- |
| 1. Missão com várias ferramentas | `alec-document-mission.mjs`, `alec-mission-engine.mjs`, `alec-document-mission.test.mjs`. Enumeração de ficheiros, leitura do PDF, gravação exclusiva e releitura do DOCX no Windows. | Verificado até ao DOCX. A pesquisa é por nome numa pasta especificada; faltam abertura real no Word e expansão a visão, web e integrações. A extensão extractiva a DOCX, XLSX e PPTX tem ensaio com ficheiros reais no runner e validação local da alteração do conteúdo por adaptador. |
| 2. Retoma após encerramento completo | `alec-mission-engine.mjs`. Checkpoint em disco e teste anterior com dois processos. | O motor retoma checkpoints e conserva em disco pedidos de cancelamento recebidos durante efeitos. Falta fechar e reiniciar todo o Desktop durante uma missão. |
| 3. Aprendizagem manual | `alec-manual-focus.mjs` e sonda UIA para janelas WinForms reais. | Observação de foco introduzida. Falta aprender passos de uma tarefa através de elementos semânticos. |
| 4. Reprodução de competência aprendida | Receitas versionadas, laboratório observacional e replay no motor de missões. | Validada para receitas declarativas/assistidas. Falta ensaio de reprodução de um procedimento observado manualmente no Desktop. |
| 5. Detecção de lacuna | `alec-capability-gaps.mjs`. Teste de comparação contra o registo de operações. | Verificada para operação não registada. Falta reconhecimento de lacunas em objectivos abertos. |
| 6. Engenharia segura | `alec-capability-gaps.mjs`. Teste de manifesto, fonte inerte e quarentena. | Composição declarativa activa. Execução arbitrária em quarentena até haver limites e isolamento verificados de ficheiros, rede e processos. |
| 7. Recuperação após falha | Motor de missões, testes de replaneamento e confirmação de efeitos incertos. | Exercitado no motor. Pausa, falha parcial e cancelamento de verificações independentes em pares têm testes dirigidos. Faltam estratégias alternativas semânticas para as novas ferramentas e validação do lote no Desktop instalado. |
| 8. Paridade Normal/Live | `alec-installed-apps.mjs`, `alec-local-intent.mjs` e registo de execução; teste dos adaptadores com ficheiro Windows real. | Caminho partilhado de execução e resolução. O catálogo nativo resolveu Chrome e VLC no Dell após a correcção de caminhos de registo. O painel local pode preparar e iniciar o mesmo fluxo documental. Falta o ensaio integrado da missão completa no Desktop instalado e pela voz. |
| 9. Conversação durante missão | Sessão de voz nativa, teste PCM/socket e notificações do motor em paralelo. | Transporte controlado verificado na revisão anterior. Faltam conversação acústica, barge-in e fornecedor alternativo com capacidades verificadas. |
| 10. Cancelamento efectivo | Checkpoint e sinal de cancelamento de missões, incluindo corrida antes de despachar. | O motor mantém o cancelamento após morte abrupta durante um efeito em ficheiro real. O painel local tem uma suspensão persistente do despacho de missões. Faltam ensaios de aceitação nos pontos de entrada do painel e Live instalado. |
| 11. Verificação visual | Captura Win32 do painel instalado, janela por HWND e sonda UIA de foco. | Foco, maximização, evento UIA e painel instalado verificados no runner da revisão corrigida. A regressão local protege a geometria de capturas falhadas ou sobrepostas. Faltam provas físicas de DPI, múltiplos monitores, alinhamento do desenho, OCR e percepção multimodal integrada. |
| 12. Persistência de memória | Correcção de preferências, aliases aprovados, receitas e resultados tipados no perfil. | Persistência testada para esses dados. A memória adaptativa permite correcção, eliminação e retenção opcional. A exportação JSON passou no painel gerado em Chromium. A origem de novas propostas e a aprovação persistem em disco. Faltam a verificação no WebView instalado, a memória episódica e as contradições semânticas abertas. A negação explícita da mesma preferência é detectada e resolvida após revisão. |
| Recursos | `measure-alec-runtime.ps1`. [Protocolo do Latitude](ALEC-RESOURCE-PROTOCOL.md). | Medição anterior num runner e colector alternativo Win32 verificado no Latitude 5420 com processos de ensaio. Falta a comparação sob carga das duas versões no Latitude. |
| Ecossistema e release | Painel e instalação interna Windows, canal 0.8.5 Preview. | Validação de Bridge, Remote, Sigma, fornecedores e integrações ainda parcial. Numeração final, migração certificada, assinatura 1.0.0 e draft dependem dos critérios originais. |

[CI Windows da Continuação III](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47618250053) · [Build Windows da Continuação III](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47618250040) · [Relatório de testes](ALEC-TEST-REPORT.md).

## Critérios de aceitação da missão original

| Critério | Evidência exigida | Estado |
| --- | --- | --- |
| Pelo menos 99% em comandos comuns | Bateria representativa de tarefas com número de tentativas e verificação independente por comando. | A percentagem global continua por medir. |
| Zero confirmações falsas, duplicações involuntárias e loops descontrolados | Ensaios de aceitação com efeitos externos observados e execução por ambos os modos. | Existem testes dirigidos no motor. O contrato de revisão exige caminho completo e janela visível do Word. A verificação positiva com o Word instalado fica pendente. |
| Pelo menos 95% de reconhecimento de wake-word | Ensaios acústicos documentados com positivos, negativos, falsos positivos e falsos negativos. | Testes automatizados de matcher e transporte disponíveis; medição acústica pendente. |
| Zero regressões críticas e todos os testes críticos aprovados | Bateria completa de regressão e aceitação funcional. | A aprovação da CI do ramo cobre os seus cenários; falta a campanha integral. |
| Persistência e recuperação | Memória recuperada e missões retomadas após encerrar o Desktop. | Provas parciais no motor e nos armazenamentos testados. |
| Motor comum | Execução de operações equivalentes e planeamento comum em Normal e Live. | Partilha do registo e de operações verificadas; paridade integral pendente. |
| Actualização assinada e compatibilidade 0.8.5 → 1.0.0 | Binário com a versão 1.0.0, migração do perfil, verificação da assinatura original e manifesto que corresponda aos bytes. | Dependem da aprovação dos critérios funcionais. |

Revisão com teste de registo Windows `f5490f8ad686c90d1069f3592e50f2a8fb3e80f8`. [Build Windows corrigido](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619265318) · [CI de integração actualizada](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619265327).

[PNG, relatórios nativos e SHA-256](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619305028/artifacts/15975128718).

A pausa do motor gravou em disco a etapa verificada e retomou apenas o passo seguinte depois de reabrir o estado. A validação deste percurso pelo painel do Desktop instalado, incluindo encerramento do processo completo, continua pendente.

## Dependências de encerramento

| Requisitos abertos | Dependência de implementação | Evidência de encerramento |
| --- | --- | --- |
| 1, 7 e 10 | Integração percepcional e web com recibos; recuperação sem repetir efeitos; propagação de cancelamento até às operações e interfaces. | Word instalado para confirmar a abertura real; execução e cancelamento observados no Desktop e em Live. |
| 2 | Recuperação e persistência do Desktop inteiro, incluindo sidecar e estado dos passos. | Encerrar e relançar o Desktop instalado durante uma missão e verificar a retoma ou preservação do cancelamento. |
| 3 e 4 | Observação semântica de controlos, procedimentos parametrizados e replay verificável. | Procedimento manual real observado e repetido no Desktop. |
| 5 e 6 | Detecção de lacunas em objectivos abertos e isolamento verificado para código gerado. | Validação da lacuna e de uma capacidade nova com limites de ficheiros, rede e processos. |
| 8 e 9 | Caminhos equivalentes Normal/Live; interrupção e reconexão; capacidades verificadas dos fornecedores. | Bateria equivalente nos dois modos, conversação acústica e medição dos limiares de voz e precisão. |
| 11 | Coordenadas, OCR e composição do overlay em múltiplos monitores e escalas. | Captura física do alvo e do traçado em diferentes configurações DPI. |
| 12 | Proveniência no WebView instalado, memória episódica e resolução de contradições. | Exportação e recuperação no Desktop com evidência antes e depois do reinício. |
| Recursos | Recolha idêntica com a 0.8.5 assinada e o candidato. | Séries comparáveis de latência, CPU e RAM por cenário no Latitude 5420. |
| Ecossistema | Ensaios das interacções reais do Bridge, Remote, Sigma e integrações autorizadas. | Sessões com telefone, webcam e contas próprias de ensaio. |
| QA, migração e release | Aprovação dos critérios originais; migração a partir do binário 0.8.5 assinado; chave original no ambiente de assinatura. | Regressão e aceitação completas; instalador 1.0.0, manifesto, assinatura e SHA-256 conferidos; draft sujeito a aprovação antes de publicar. |

[Protocolo de aceitação física no Latitude](ALEC-LATITUDE-ACCEPTANCE.md).

## Aceitação da directiva consolidada

Cenários e resultados exigidos em [docs/acceptance/SCENARIOS.md](docs/acceptance/SCENARIOS.md). Estes estados complementam os critérios anteriores.

| ID | Estado e dependência |
| --- | --- |
| 01 | Parcial · detecção de operações desconhecidas |
| 02 | Parcial · síntese local delimitada e protocolo de geração pelo modelo activo nos registos Normal/Live, com dados autorizados, ticket único e gate reservado; ensaio com fornecedor real e testes autónomos gerais ainda pendentes. |
| 03 | Parcial · prova fixa e ciclo de geração/execução restrita com isolamento real aprovados em Windows (e6e48ad); compilação e presença dos recursos na instalação verificadas. Código geral e aceitação Desktop ainda pendentes. |
| 04 | Parcial · gate de receitas declarativas |
| 05 | Parcial · replay de capacidades pré-existentes |
| 06 | Parcial · geração local e persistência de competências restritas implementadas; prova da reutilização no Desktop após reinício pendente. |
| 07 | Parcial · reparação delimitada; recuperação automática de ficheiro corrupto com prova OS aprovada ([9b8b5b5](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47695110370)). Falta autocorrecção de código geral e prova no Desktop. |
| 08 | Parcial · rollback restrito com prova OS prévia aprovada e testes de recuperação interrompida, geração e revogação ([CI](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47695110375)). Falta código geral e aceitação no Desktop. |
| 09 | Parcial · Gateway comum, cofre DPAPI e Playwright oficial verificados em Windows. Falta validar o servidor GitHub MCP autorizado e o painel no Desktop instalado. |
| 10 | Parcial · broker REST delimitado e diagnóstico, [testes de transporte controlado aprovados](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47697544369). Falta ensaio autenticado real em repositório autorizado e GitHub MCP oficial. |
| 11 | Parcial · composição de leitura no motor partilhado com verificação local, MCP e GitHub; falta aceitação no Desktop e a integração de escrita autorizada |
| 12 | Parcial · execução partilhada e Live controlado |
| 13 | Bloqueado · índice cognitivo local e registo partilhado aprovados; fallback delimitado e consulta local sem modelo [testados em CI](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47702527489). Falta prova de dois fornecedores reais, continuidade durante troca e rede IA efectivamente desligada no Desktop. |
| 14 | Parcial · manutenção opt-in de competências restritas com temporizador e rollback em ficheiros reais; falta provar o ciclo no Desktop instalado e proactividade geral. |
| 15 | Parcial · servidor autenticado, exposição de competências restritas e revogação persistente implementadas; ensaio MCP na nova CI e aceitação Desktop pendentes. |
| 16 | Parcial · observação de foco UIA |
| 17 | Parcial · preservação de perfil 0.8.5 e identidade verificada; [recuperação de leitura interrompida no Desktop instalado](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47761814553) e [activação interrompida em host de ensaio standard com AppContainer](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47761814369) aprovadas. Faltam retoma UI/efeitos físicos, activação no Desktop e migração final assinada. |
| 18 | Parcial · testes Windows e roteiro físico já disponíveis |
| 19 | Bloqueado · gates funcionais e autorização de assinatura |

A revisão `039abd9` aprovou 73 testes Windows. A [evidência da revisão](docs/acceptance/evidence/039abd9-windows.md) cobre suspensão persistente, aplicação inexistente e testes controlados de MCP e GitHub ligados à mesma missão. Os cenários 09 a 12 mantêm os estados indicados até à aceitação prevista. [Modelo de ameaças](docs/THREAT-MODEL.md) e [roteiro de suspensão e recuperação](docs/MISSION-RECOVERY.md).

Os novos requisitos do [ecossistema MCP](docs/MCP-ECOSYSTEM.md) são obrigatórios. A [evidência MCP de `a72b7ec`](docs/acceptance/evidence/a72b7ec-mcp-ecosystem.md) cobre 79 testes Windows. O Gateway e os transportes do servidor nativo passaram em integração; falta a aceitação instalada. O servidor Microsoft e Edge observaram uma página local real. O GitHub MCP oficial aguarda credencial e repositório autorizados para o ensaio completo.

A [prova Windows de `6e97972`](docs/acceptance/evidence/6e97972-windows.md) regista 87 testes aprovados e o ensaio positivo do GitHub MCP por executar. O [workflow de `4012b6d`](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47667046634/job/146137312261) confirmou também o teste Microsoft e o runtime Playwright incluído no ALEC com Edge real. A [pipeline do candidato](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47667046621/job/146137312837) exige o mesmo ensaio antes da regressão geral.

A [prova do instalador x64 de `4012b6d`](docs/acceptance/evidence/4012b6d-candidate.md) regista instalação, regressão geral, 40 testes nativos de voz e comparação em repouso na CI. O pacote é um candidato de ensaio com versão interna 0.8.5. A migração assinada e as provas físicas continuam abertas.

### Continuação — competências de dados restritas

Os módulos `alec-transform-runtime.mjs` e `alec-transform-skills.mjs` acrescentam execução restrita, gate com fixtures independentes, versões persistentes e rollback perante corrupção da versão activa. Nove testes locais em Linux/Node 22 passaram; o registo comum disponibiliza a ferramenta apenas quando o host provisiona contratos independentes. A CI Windows está configurada para a nova prova. Os critérios 02 a 08, 12, 15 e 17 permanecem abertos: não há prova de geração autónoma por modelo real, isolamento de código arbitrário, aceitação física, auto-heal de código geral ou migração 0.8.5. A execução arbitrária mantém-se em quarentena.

### Continuação — reparação e manutenção restritas

A revisão 6329789 passou [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47673798682) e [compilação Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47673798662). A continuação acrescenta reparação local de um erro estrutural em programas restritos (até 48 variantes, gate independente e ensaio reservado), manutenção periódica opt-in com recuperação de versões corrompidas sem novo pedido, e correcção do campo commit no esquema partilhado de missões GitHub MCP. 14/14 testes locais passaram em Linux/Node 22.16.0. A CI Windows contém os testes adicionais; a aceitação instalada continua aberta. Não substitui a sandbox de SO, geração autónoma por modelo real, auto-heal de código geral, protecção do Trust Kernel, nem os outros gates da missão.

A continuação acrescenta a revogação persistente de competências restritas e a exposição de ferramentas puras no servidor MCP nativo, sujeitas à lista explícita do host e ao estado activo. O acesso remoto não provoca activação nem rollback; a execução falha perante corrupção. 15/15 testes locais do runtime, reparação e armazenamento passaram, incluindo revogação e observação sem efeitos. Acrescentado ensaio de cliente MCP HTTP real à CI existente; a respectiva conclusão e a aceitação instalada ainda não foram verificadas.

### Continuação — síntese delimitada de competências

A revisão 9e1b8b0 passou a [integração Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47678002433) e a [compilação x64](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47678002486). O novo Skill Forge local sintetiza um programa declarativo a partir de exemplos independentes de aprendizagem, sem exigir fonte escrita pelo utilizador. A primeira solução é validada pelo gate e ensaio reservado, sem pesquisa orientada pelos resultados reservados. Três testes unitários locais do gerador passaram em Node 22.16.0. Foram adicionadas provas de persistência e paridade dos registos partilhados à CI Windows, ainda por verificar nesta revisão. A sandbox de sistema operativo, síntese de código geral e geração de testes por modelo real continuam obrigatórias e abertas.

### Integração do isolamento Windows

A [prova de fronteira fixa](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47687268855) e a [compilação Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47687268828) passaram na revisão a3834c6. Esta continuação reutiliza a fronteira nativa para executar a linguagem restrita no Node empacotado, compara resultados no host e exige verificação antes de activar ou devolver resultados. A prova E2E standard e o empacotamento aguardam CI. Não executa JavaScript arbitrário, não prova o cenário 03 completo nem a integridade externa do Trust Kernel. Todos os critérios anteriores permanecem obrigatórios.

### Geração pelo modelo activo — continuação

A revisão e6e48ad passou [sandbox integrada](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47691115882), [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47691115907) e [compilação Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47691115829). A nova revisão permite o modelo activo propor código declarativo por duas operações do registo partilhado, com consentimento explícito para enviar apenas exemplos de treino ao modelo. O host mantém os casos reservados e aplica a sandbox existente antes da activação. A CI inclui testes de proposta fornecida, não uma chamada a um fornecedor externo; a aprovação integral permanece pendente.

### Auto-Heal isolado — continuação

Base af0c31a: [sandbox](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47693054205), [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47693054243) e [compilação](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47693054214) aprovadas. A recuperação de uma versão restrita corrupta passa a validar a versão anterior em AppContainer antes de alterar o ledger, inclusive com candidato interrompido. A manutenção opt-in aceita execução assíncrona, mantém o lock, revalida consentimento e aborta ao parar. A CI recebe um cenário real de corrupção e recuperação automática, com controlo negativo de sandbox ausente. Resultados da nova revisão pendentes; não constitui autocorrecção geral.

### GitHub Intelligence — escrita delimitada

Base 9b8b5b5: [Auto-Heal real](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47695110370), [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47695110375) e [compilação](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47695110377) aprovados. Nova etapa: broker REST de escrita independente do MCP read-only, com perfil de host exacto, credencial DPAPI própria, commit e branch verificados, CI de push existente e PR draft. A recepção incerta de uma escrita exige reconciliação por leitura. Não inclui merge, dispatch, alteração de workflows, auto-edição ALEC ou teste real com credencial de escrita. Nova CI pendente.

### Persistent Cognitive Core — continuação

Base 31e6a8a: [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47697544369) e [compilação](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47697544402) aprovadas. Novo índice de perfil com identidade local estável, fontes semânticas e procedurais existentes sem duplicação, episódios de passos persistidos e lições limitadas. Aprendizagem e partilha desactivadas por defeito, consentimento local separado e cloud adicional; retenção 30 dias e eliminação de referências de missões esquecidas. Painel mostra caminhos e exporta índice, sem alterar ficheiros antigos. Testes de persistência, corrupção, consentimento, recuperação de missão real e percurso comum Normal/Live submetidos à CI. Não prova troca entre fornecedores, migração do instalador ou autonomia geral.

### Unified Intelligence — continuação

Base 8bd4ca7: [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47700166215) e [compilação](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47700166189) aprovadas. Corrige o acesso fora de âmbito a use.tools no tratamento de erros; limita a transição automática a uma alternativa previamente configurada e apta, antes de texto/turno/ferramentas, com ticket de rota/sessão de curta duração e nova verificação. A consulta local explícita do estado de missões não precisa de modelo. Mantém o modo único, bloqueios de imagens/pedidos remotos e estado persistente. Provas reais de fornecedores e Desktop pendentes.

### QA — reconciliação e migração

Base dc857f3: [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47702527489) e [compilação](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47702527339) aprovadas. O teste de instalação anterior condicionado à chave do updater não cobria esta branch. A nova prova usa o instalador oficial 0.8.5 verificado pelo SHA-256 já fixado; cria perfil sintético representativo no caminho normal do utilizador descartável do runner, sem sobrescrever dados, instala a integração, compara bytes de settings, memória e skill, abre o Desktop e reinicia com recibo visual novo, verifica memória/skill e identidade cognitiva. A nova CI está pendente. Não altera o limiar de aceitação nem substitui migração final e testes físicos. A versão interna permanece 0.8.5, sem assinatura ou publicação.


### QA — resultado verificado de 99689b4 (7 de Dezembro de 2026)

- [Integração Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47708791093/job/146269373083): concluída com sucesso. O teste positivo do GitHub MCP oficial foi explicitamente ignorado; não equivale à aprovação dessa integração real.
- [Compilação e instalação Windows x64](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47708791091/job/146269735690): concluída com sucesso. Os logs de 6 de Dezembro, 22:25:42–22:27:55 UTC, confirmam quatro recibos PASS: criação de perfil legado sintético sem sobrescrever ficheiros, preservação byte-a-byte dos três ficheiros após instalação sobre 0.8.5, arranque e reinício preservando memória, competência, preferência de voz e identidade cognitiva.
- [Artefacto interno](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47708791091/artifacts/16011919065): disponível. A versão interna permanece 0.8.5. Os passos condicionados à assinatura foram ignorados; a publicação e a migração assinada 1.0.0 não estão certificadas.
- Cenário 17 actualizado para parcial, sem reduzir critérios. Cenário 19 continua bloqueado. Continuam obrigatórios recuperação de missão/activação interrompida no Desktop, aceitação acústica e operacional no Latitude, fornecedores reais e GitHub autorizado, Remote e integração física, e restantes requisitos da matriz. Não alterar limiares, não publicar nem promover o candidato como 1.0.0 final.

### Final Acceptance — recuperação após interrupção

A migração 99689b4 foi aprovada e reconciliada no checkpoint 1bdf623. Nova revisão: fsync do checkpoint antes de rename, persistência conservadora imediata ao reabrir (efeitos incertos, leituras pendentes, cancelamentos preservados), sem despacho no construtor. A build exige que o Desktop instalado recupere um checkpoint produzido por um processo real Node instalado terminado durante leitura e preserve a recuperação após novo arranque. A CI AppContainer acrescenta terminação real de um processo com candidato de transformação validado pendente, revalida apenas a versão estável e exige reutilização sem executar o candidato interrompido. Os dois ensaios aguardam CI; não provam retoma manual na interface, efeitos físicos, código geral, nem migração assinada final. Critérios 08, 17 e 18 continuam parciais.

### Trust Kernel Security Audit

Base a6eb622: três pipelines aprovadas; recuperação conservadora no Desktop e candidato interrompido não executado pela sandbox. [Auditoria R1–R9 e propostas reservadas](docs/THREAT-MODEL.md) (consultar secção Auditoria de segurança). Lacunas críticas TK-01 (selecção sandbox dependente de nome), TK-02 (mediação não universal), TK-03 (referência protegida de integridade não provada); TK-04 auditoria persistente protegida também aberta. Novos testes negativos submetidos a CI, sem alterações do kernel, sem fechar critérios. Aceitação e assinatura bloqueadas até resolução e autorização aplicáveis.

### Trust Kernel Hardening — primeira intervenção autorizada

Base 114c183: [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47781793433) e [compilação](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47781793551) aprovadas. Sem fallback local no produto, referência de integridade da Sandbox incorporada no bundle, grants reservados de transformação e GitHub, suspensão do MCP nativo. Testes negativos submetidos; integridade de todo o kernel, mediação universal e auditoria protegida não certificadas. Matriz e limiares preservados; nenhuma release.

Segunda intervenção Trust Kernel: referência independente de Node e bundle compilada no Desktop Rust, verificação a cada arranque antes de executar JavaScript, complementando hashes da Sandbox. Testes Rust e instalação existentes exigidos na build. A raiz nativa final assinada, protecção contra adulteração pelo host, mediação universal e auditoria persistente continuam abertas.

### Persistent Security Audit

[Integração f086d5d](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47786090023) e [Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47786089885) aprovadas. TK-04/R6: journal host-owned append-only com hashes e checkpoint separado, fail-closed em corrupção, truncamento e limite; cobertura restrita aos grants reservados, sandbox e escrita GitHub. CI pendente. Não equivale a prova de âncora protegida contra alteração coordenada, cobertura integral ou rotação; critérios mantidos.

### Certificação operacional

Base 4826c24: [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47796207781), [Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47796207792) e [Sandbox](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47796207716) aprovadas. Novo verificador para corpus físico intacto e wake-word, evidências únicas e hashes. Novo teste de 10 operações reais de ficheiros por adapter, e cancelamento Live no registo comum com checkpoint. Resultados novos pendentes; os critérios 12 e 18 continuam parciais, nenhuma execução física creditada. Restam 100 pedidos por modo com microfone real em Live, fornecedores reais, visão e media físicos, recursos Latitude e revisão humana. Sem release.

Revisão correctiva operacional: [falha inicial](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47799560687) de recibo de escrita Normal e autorização Live confirmada também na build. Correcção do código e testes negativos adicionais; campanha física continua aberta e nenhuma asserção de aceitação foi relaxada.


### Baseline de aceitação Fase 06 — ccf28f3

[Auditoria de aceitação por cenário](docs/acceptance/FINAL-ACCEPTANCE.md): três workflows aprovados no mesmo SHA; AppContainer real, prova transversal cognitiva, migração Guardian entre contas, missão composta, diagnóstico Actions real, Desktop instalado e revogação MCP. Reclassificação conservadora: 17 parciais, 2 bloqueados, 0 integralmente certificados. Os ensaios restritos não encerram os requisitos gerais. Campanha física 0/100 documentados em cada modo. GitHub MCP autenticado skip; desempenho físico e assinatura final pendentes. Nenhum critério alterado.


TK-02: continuidade de grants e revalidação de autorização após recibo submetidas. Registo herdado rejeita duplicados e nomes reservados ao catálogo cognitivo; funções capturadas. Cobertura adicional do painel/Bridge, mantendo restrições e stop. CI pendente. Continuam caminhos upstream/Remote externos e prova física a certificar; TK-02 permanece parcial.


Revisão 843f726: onze regressões de orçamento persistente, grant reservado e MCP aprovadas na CI cumulativa; prova de sandbox 9ec3a69 aprovada. Melhoria incremental TK-02 e Fases 04–05 no âmbito restrito; sem encerramento universal ou de evolução geral. Gates físicos e externos mantidos. Nova instalação limpa pendente. Ver docs/acceptance/FINAL-ACCEPTANCE.md.


Revisão 404a3c4: paridade controlada de ficheiros auditada nos dois adaptadores, com perda de checkpoint e revogação no recibo. 250 PASS/0 FAIL/1 SKIP. Actualização de prova 08/12, não encerra paridade integral. Cenários 01–19 e limiares originais mantidos; instalação limpa do novo artefacto pendente. Ver FINAL-ACCEPTANCE.md e FINAL-BUILD.md.


### Expansão Cloud Intelligence (15/12/2026)

[Contrato, dez requisitos e evidência](cloud-intelligence/README.md). D1 v2 verificada com dados sintéticos removidos. Reflexão ligada ao painel cognitivo gerado em `e316d01` ([integração Windows aprovada](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49500046392)); outbox persistente e ensaios integrados SQLite em `33a2edb` ([20 PASS/0 FAIL](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49500720245)). Dez requisitos adicionais permanecem parciais: nenhuma certificação ponta a ponta, nenhum deploy de Worker, nenhum Cron, nenhuma sincronização real Desktop/Android ou integração de credenciais cloud. Preservar todos os cenários e limiares existentes; sem release nem activação de plano pago. Próximo requisito executável: perfil cloud, DPAPI e integração de mutações do armazenamento de memória com revisões e cursores persistentes, sob política local separada. As verificações Node/SQLite não substituem ensaios em D1/Worker real, Windows instalado ou Android físico.


## Issue #9 — evidência de engenharia consolidada (15-12-2026)

Revisão de código testada: `db2e179479caa47aacadd4768a5651744afd7179`. [Regressões](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49640841420), [integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49640841428), [Cloud](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49640841265) e [candidato Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49640841292): success. Reutilizar o candidato existente; não voltar a compilar sem alteração funcional ou falha demonstrada.

| Critério da Issue #9 | Evidência confirmada | Estado de aceitação |
| --- | --- | --- |
| Monitor CPU/RAM, limites, processos, cooldown, silêncio | 40 testes Node e 3 testes Rust no workflow dedicado; zero falhas. Inclui consulta Windows de processos, revogação, silêncio manual e heurística de aplicações de reunião. | CI aprovada; voz e Orb sob pressão real, overhead isolado do monitor e reuniões no dispositivo por verificar. |
| Conversação Normal/Live | Testes de IDs finais, telemetria, endpoint adaptativo, transcrição cumulativa, revogação do objectivo durante alerta; 40 testes nativos de sessão de voz aprovados no candidato. | CI aprovada; não prova transcrição acústica, fala sobreposta, ausência de feedback ou latência antes/depois. |
| Echo, Lite, EVO e Sigma | Inventário de fontes fixadas, licenças e equivalentes em [ISSUE-9-ACCEPTANCE.md](docs/acceptance/ISSUE-9-ACCEPTANCE.md). Regressão Sigma e DPAPI no runner com credencial sintética. | Auditoria documental concluída; índice Sigma populado e efeitos reais no Desktop por verificar. |
| Desempenho | 10 amostras por versão no runner: CPU média 0% reportada em ambas; memória privada média 341,51 → 345,28 MiB (+3,77 MiB); pico 362,48 → 366,19 MiB; working set médio 634,41 → 634,34 MiB. | Comparação ociosa do runtime completo, não medição isolada do monitor nem do Latitude sob carga. Zero CPU é o valor reportado, não ausência comprovada de consumo. |

[Artefacto interno x64 existente](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49640841292/artifacts/16930905161), expira 2027-01-14 20:58 UTC. Instalador `ALEC-Desktop-1.0.0-INTERNAL-x64-setup.exe`, 100976732 bytes, SHA-256 `1e1caa1e3b2657b679171095df57c4a387f235e3ea5be63451d8f6d78b3795ca`. Artefacto de CI, não release nem assinatura final. O job visual-review foi omitido pelo workflow; o job build executou a verificação da geometria do painel com Edge e publicou screenshots. Não equiparar testes sintéticos ao ensaio físico.

**Estado:** implementação e CI disponíveis; Issue #9 continua aberta. Falta uma campanha física única Normal/Live, com baseline e candidato existentes, conforme o protocolo indicado. Não há resultados acústicos comparáveis do Latitude nesta revisão. Não reduzir os critérios originais nem encerrar a issue por aprovação de CI. O commit de documentação que regista esta evidência não altera os bytes do candidato.

## Final Engineering Completion & Certification — cloud continuation

Adds observed-revision fencing against loss of an existing encrypted backup, explicit recovery of missing local memory using the original DPAPI key, and owner isolation of reserved Desktop cloud memory records. CI and physical evidence pending for this continuation. See [cloud checkpoint](cloud-intelligence/README.md). Cloudflare activation blocked: Billing Read 403, account subdomain absent; Worker flags 0 and no Cron. Android native source unavailable in this repo; no registered device or end-to-end sync. Do not infer full 24/7 semantic intelligence, cloud mission/Auto-Heal persistence or release acceptance. Issue #9 approved evidence remains tied to its tested revision.

## Final Engineering — mission and heal cloud checkpoint substrate

Added bounded encrypted mission-state and restricted Auto-Heal evidence snapshots, shared durable revision fencing, owner-isolated reserved Desktop records, optional exact checkpoint enrollment scopes, and advisory comparison that never authorizes resume. Tests use actual mission engine and SQLite adapter; CI pending. Host timer integration, real Worker deployment/activation, full plan/checkpoint recovery and device acceptance remain open. No claim of complete mission persistence or general-code Auto-Heal. No release.

## Final Engineering — consolidated Desktop cloud wiring

The host now packages the common checkpoint adapter, rotates enabled kinds on one idle timer, enforces separate checkpoint opt-in and current Trust gates, and blocks absent source files. The panel reports memory, mission and heal independently. Provisioning accepts the explicit checkpoint scope profile. Tests cover coordinator concurrency, authorization, source-loss protection and packaging anchors. CI and actual installed-host operation pending; no end-to-end sync until account and device gates are completed. Existing acceptance requirements and no-release rule remain unchanged.

## Final Engineering — account subdomain and native Android candidate

Account workers.dev origin created, verified route/preview disabled; Billing Read remains denied. Recovered original V18 source and prepared separate V18.1 read-only cloud-memory candidate; Java/Node protocol fixture and six rejection checks passed, original Bridge preserved. Android SDK, actual device Keystore/signing, APK and real sync still pending. Added trusted Windows DPAPI-based approval CLI, test suite pending CI. Previous b6257e7 Cloud/Windows/integration CI approved. Do not mark Android, semantic recall, 24/7 agent, full mission/Heal restore, or physical Issue #9 complete. No release.

## Final engineering — cloud review and agent preparation
Added authenticated GET-only memory search (local embeddings optional, lexical fallback, local evidence intersection), mission/heal evidence review with resume explicitly denied, trusted Windows review CLI, and idempotent schema migration for four disabled scheduler jobs. Automated tests pending. This is not full Normal/Live semantic recall integration, executable recovery, activated 24/7 agent or physical certification. Android APK still blocked by missing SDK/network in current environment. No release.

## Final engineering — cloud recall runtime wiring
Added shared cache integration in Normal/Live, default off, refreshed after successful authorized idle backup. Exact local evidence match, revocation and age checks, bounded local embeddings, no foreground network to Worker. Prior cloud review CI passed and schema v4 verified with 4 disabled jobs. New runtime checks pending; no full executable mission restore, general-code Auto-Heal, activated agent, APK or physical acceptance claim. No release.

## Final engineering — explicit mission recovery archive
Added owner-only encrypted full bounded mission store archive, independent DPAPI key, explicit local consent, revision fence, read-only exclusive staging, and integration tests. Unlike metadata checkpoints it may include approved personal paths/arguments, never uploaded automatically. Does not activate dispatch, restore executable Auto-Heal, or establish physical acceptance. CI and updated Worker deployment pending. Prior semantic Normal/Live integration CI passed. No release.

## Final engineering — mission restoration and deployed Worker
Approved 6543467 archive CI complete; matching Worker deployed with all activation flags off and D1 v4 preserved. Explicit missing-store recovery implemented using real built-in operation registry and mission engine; archived digest/revision review, exclusive publication, interrupted effect recovery and dispatch suspension. Automated checks pending; actual stopped-host and effect certification remain required. Auto-Heal full recovery, Android APK, actual sync/agent and physical acceptance remain open. Billing Read denied; no paid service or release.


## Migração Roamies 0.1.64 — validação nativa Windows

| Evidência / requisito | Estado |
| --- | --- |
| Reconciliação de fonte e 109 ficheiros de regressão | Aprovado no [run 49884189995](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49884189995), commit `fc84dddc3d23362dea632bbd29a79b0509af81bf`, artefacto 17040047078. Sintaxe Rust não equivale a compilação. |
| Compilação x64 da integração 0.1.64, instalação interna, verificação do painel, integridade, migração/restauro e reinício | Pipeline isolado [alec-roamies-064-windows.yml](.github/workflows/alec-roamies-064-windows.yml) preparado; aguarda resultado real. Provas e critérios em [upgrade/windows-064/README.md](upgrade/windows-064/README.md). Não usar a compilação antiga 0.1.51 como evidência desta migração. |
| Aceitação física dos cenários Normal/Live, OAuth Gmail, hardware e actualização assinada | Pendente; testes no runner não substituem as provas do Latitude nem autorizam release. |


### Correcção de aparência e interface (17/12/2026)

| Requisito | Estado de aceitação |
|---|---|
| Orb original mantido + Orb giroscópico seleccionável | Implementação e teste local de ambos os renderizadores sobre o código exacto extraído do candidato anterior; aceitação Windows pendente. |
| Cores independentes, tamanhos Grande/Extra grande, preferências persistentes | Normalização, ligação à configuração e renderização testadas localmente; mudança e persistência no Windows por verificar. |
| Painel de 15 rotas, formulários, cabeçalho, navegação e confirmação | Novo contrato responsivo e auditoria Edge com capturas por rota e separador; revisão visual e aceitação Windows pendentes. |
| Ask flutuante, cápsula e configuração inicial | Ajustes responsivos de disposição; prova visual nativa pendente. |

O [workflow Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/workflows/alec-roamies-064-windows.yml) mantém o gerador de migração previamente aprovado intacto, aplica a correcção posterior ao adaptador de aceitação e preserva as verificações existentes. Substitui a revisão de renderer por `ALEC_ORB_DUAL_V1` e exige prova de ambos os Orbs. Sem release nem assinatura.


### Pente fino da interface e da interacção — 17/12/2026

Baseline: `ce4a0166c20e201e2e842383b37a4a7c5c0af95a`, [execução Windows 50034864346](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/50034864346). A aceitação física revelou regressões não captadas pela auditoria anterior.

| Requisito | Estado de aceitação |
|---|---|
| Grande e Extra grande após Cursor, interrupção e alteração de preferência | Normalização única, cancelamento de morph obsoleto e restauro explícito. Teste local das funções geradas nos dois modos de animação aprovado; prova nativa pendente. |
| Yes/No sem seguir o cursor | Âncora em coordenadas de ecrã, dimensões estáveis, protecção de callback duplicado, disposição em dois níveis se necessário. Teste de geometria local aprovado; clique e hit-test reais exigidos no Edge do Windows. |
| Conversas, navegação, cartões, formulários, confirmação e conteúdo extenso | Corrigida excepção de renderização e revistos alinhamentos; auditoria adicional das 15 rotas, separadores, geometria entre contentores e escalas DPI, com capturas do início/fim. Resultado Windows pendente. |
| Ambos os Orbs e cores individuais | Teste de renderer e persistência de aparência anterior continua obrigatório e passou localmente no código corrigido. |
| Instalador e validação física | Compilação, instalação e restantes gates Windows obrigatórios; teste no Latitude e autorização do utilizador ainda pendentes. Não publicar release. |

Evidência e comandos: [pente fino](upgrade/windows-064/FINE-POLISH.md). O relatório `fine-ui-visual/fine-report.json` e a captura das fontes exactas ficam no artefacto de diagnóstico incluindo em falha. Nenhum resultado pendente representa certificação concluída.


### Correcção da auditoria de scroll e confirmação de Memória — 17/12/2026

O [run 50055277426](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/50055277426), commit `3b5ace0ea18508159c23fa3c8c5c035edc0d1b85`, verificou 109 suites de regressão (0 falhas), 90 capturas da auditoria anterior e os dois estados reais da overlay reforçada (Normal 55 / XL 110, com e sem movimento reduzido, retorno da ferramenta, Yes/No estáveis e callbacks únicos). Dos 98 registos da auditoria reforçada, oito sinalizaram intersecção de rectângulos brutos entre conteúdo fora do scrollport e o rodapé de Memória/Habilidades. A revisão das capturas confirmou o recorte visual; o teste anterior confundiu área fora do scrollport com sobreposição pintada. Evidência [17117057605](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/50055277426/artifacts/17117057605), SHA-256 do ZIP `981663ba043593ab8e3393bf045f3dfa7cdd21e1eb764a64b97dd29182a9ba90`.

| Requisito | Estado |
|---|---|
| Controlo de sobreposição, scroll e rodapé | Auditoria usa intersecção com os scrollports reais, conserva verificação horizontal, percorre todos os controlos, exige acesso por hit-test e independência do rodapé. 4 regressões controladas aprovadas localmente, incluindo colisão verdadeira fora da dobra, rodapé sobreposto e botão bloqueado. CI pendente. |
| Confirmações da Memória | CSS garante estados mutuamente exclusivos do ícone e legenda; primeira pressão e Escape são verificados no Edge, sem apagar dados. Aceitação Windows pendente. |
| Compilação, instalação nativa e testes no Latitude | Mantêm-se obrigatórios. Sem redução de critérios, sem release. |



### ALEC Live Visual Intelligence — 17/12/2026

Baseline: `a2a8e112491f1f205f82c13b88f43f848da1b969` (Windows 50058010931). Adaptador estrito aplicado às fontes geradas, sem alterar o gerador aprovado, Trust Kernel, assinaturas, ou release.

| Critério | Estado / evidência |
| --- | --- |
| Resposta com imagens reais | Pesquisa explícita Wikimedia Commons, miniaturas raster limitadas, autoria/licença/fonte e confirmação do renderer; testes com resposta simulada verificados (13/13). Pesquisa externa real ainda por validar no Windows. |
| Processos Normal / Live e agentes de fundo | Telemetria efectiva de início/fim, cancelamento, estados incertos e subprocessos; sem argumentos, títulos privados ou saída bruta. Testes unitários verificados. |
| Missões persistentes | Estado do motor e contagem de passos verificados; sem percentagens inventadas; abertura do painel existente. Dados sintéticos de teste, não uma execução física. |
| UI e pointer | Cartão fixo independente do Orb, ocultar/fechar/expandir, hit-test nativo, captura local protegida por abertura manual. Auditoria Edge em três viewports/DPI mandatória, ainda pendente. |
| Segurança e desempenho | Sem nova permissão global, sem novo serviço pago, URLs fixas, sem redireccionamentos, limites de bytes/eventos, confirmação do utilizador antes de pesquisar; sem streaming contínuo de desktop, gravação de ecrã ou publicação. |
| Aceitação | SHA da base acima; `node --test upgrade/windows-064/live-visual.test.mjs` (Node 24, Linux: 13/13), adaptação aplicada às fontes exactas recuperadas do artefacto certificado e HTML upstream fixo, sintaxe validada. Próximo passo: workflow Windows e validação física Normal/Live, sem release. |

Ver [nota técnica](upgrade/windows-064/LIVE-VISUAL.md) e artefactos `live-visual-receipt.json`, `live-visual/live-visual-report.json` do novo workflow. Nenhuma conclusão do CI foi presumida.

### Correcção de aceitação visual — 17/12/2026

Base confirmada: `06839f98ab338cdc38717e66c4b8c67d8e92a33e`, workflow 50076070972 e fontes nativas do artefacto 17129031279. O utilizador rejeitou a implementação anterior apesar do CI verde: repetição de permissões, imagens em falta, launcher fixo e abas manuais. Os estados históricos acima não representam aceitação deste candidato.

- Cartões Resposta visual e Em execução independentes, automáticos, sem launcher persistente nem separadores; posicionamento ancorado ao Orb, controlos fixos, apresentação durante execução, pausa por IPC local com mediação e auditoria.
- Pesquisa pública explícita local por pedido original (Normal e Live), sem nova aprovação por chamada quando acções já activas; mantém Trust Kernel, autorização Live, auditoria e bloqueio remoto. Consulta e thumbnails da Wikimedia apenas; permitido o novo domínio oficial `thumb.wikimedia.org`, redirects estritamente restritos; retry limitado para indisponibilidade. Não utiliza conteúdo privado ou argumentos gerados pelo modelo.
- Linux, Node 24: `node --test upgrade/windows-064/live-visual.test.mjs` 19 testes; adaptador exacto aplicado ao artefacto acima e sintaxe JS verificada. `node upgrade/windows-064/visual-experience-network.mjs /tmp/lvi-network` devolveu **3 imagens reais** com bytes e licenças; consulta inicial sem vírgula devolveu erro CirrusSearch temporário.
- CI exige pesquisa real, imagens descodificadas no Edge e screenshots dos dois cartões simultâneos em três tamanhos/DPI, antes do candidato Windows; não é aceitação física do Latitude nem teste de voz real. Progresso de missões é contagem real de checkpoints, e excertos de terminal são limitados a comandos conhecidos e resultados seguros; não há stream contínuo nem diffs brutos.
- Próximo passo: verificar o novo workflow Windows e executar os testes Normal/Live no Latitude. Não publicar releases.
