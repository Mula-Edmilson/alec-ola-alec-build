# Matriz de requisitos — ALEC 1.0.0

A revisão `c67a2d16e3ff587766a09986e402aa956a14119e` passou a [integração Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47635540432) e a [compilação e instalação internas x64](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47635540533). Os ficheiros de missão `alec-*.mjs` abaixo estão em `desktop-redesign/native/releases/1.0.0/`.

| Critério | Implementação e teste | Estado e limitação |
| --- | --- | --- |
| 1. Missão com várias ferramentas | `alec-document-mission.mjs`, `alec-mission-engine.mjs`, `alec-document-mission.test.mjs`. Enumeração de ficheiros, leitura do PDF, gravação exclusiva e releitura do DOCX no Windows. | Verificado até ao DOCX. A pesquisa é por nome numa pasta especificada; faltam abertura real no Word e expansão a visão, web e integrações. A extensão extractiva a DOCX, XLSX e PPTX tem ensaio com ficheiros reais no runner e validação local da alteração do conteúdo por adaptador. |
| 2. Retoma após encerramento completo | `alec-mission-engine.mjs`. Checkpoint em disco e teste anterior com dois processos. | Verificado no motor. Falta fechar e reiniciar todo o Desktop durante uma missão. |
| 3. Aprendizagem manual | `alec-manual-focus.mjs` e sonda UIA para janelas WinForms reais. | Observação de foco introduzida. Falta aprender passos de uma tarefa através de elementos semânticos. |
| 4. Reprodução de competência aprendida | Receitas versionadas, laboratório observacional e replay no motor de missões. | Validada para receitas declarativas/assistidas. Falta ensaio de reprodução de um procedimento observado manualmente no Desktop. |
| 5. Detecção de lacuna | `alec-capability-gaps.mjs`. Teste de comparação contra o registo de operações. | Verificada para operação não registada. Falta reconhecimento de lacunas em objectivos abertos. |
| 6. Engenharia segura | `alec-capability-gaps.mjs`. Teste de manifesto, fonte inerte e quarentena. | Composição declarativa activa. Execução arbitrária em quarentena até haver limites e isolamento verificados de ficheiros, rede e processos. |
| 7. Recuperação após falha | Motor de missões, testes de replaneamento e confirmação de efeitos incertos. | Exercitado no motor. Pausa, falha parcial e cancelamento de verificações independentes em pares têm testes dirigidos. Faltam estratégias alternativas semânticas para as novas ferramentas e validação do lote no Desktop instalado. |
| 8. Paridade Normal/Live | `alec-installed-apps.mjs`, `alec-local-intent.mjs` e registo de execução; teste dos adaptadores com ficheiro Windows real. | Caminho partilhado de execução e resolução. O catálogo nativo resolveu Chrome e VLC no Dell após a correcção de caminhos de registo. O painel local pode preparar e iniciar o mesmo fluxo documental. Falta o ensaio integrado da missão completa no Desktop instalado e pela voz. |
| 9. Conversação durante missão | Sessão de voz nativa, teste PCM/socket e notificações do motor em paralelo. | Transporte controlado verificado na revisão anterior. Faltam conversação acústica, barge-in e fornecedor alternativo com capacidades verificadas. |
| 10. Cancelamento efectivo | Checkpoint e sinal de cancelamento de missões, incluindo corrida antes de despachar. | Testado no motor. Faltam testes nos pontos de entrada do painel e Live instalado e casos de efeito em curso. |
| 11. Verificação visual | Captura Win32 do painel instalado, janela por HWND e sonda UIA de foco. | Foco, maximização, evento UIA e painel instalado verificados no runner da revisão corrigida. Faltam DPI, múltiplos monitores, coordenadas de desenho, OCR e percepção multimodal integrada. |
| 12. Persistência de memória | Correcção de preferências, aliases aprovados, receitas e resultados tipados no perfil. | Persistência testada para esses dados. A memória adaptativa permite correcção, eliminação e retenção opcional. A exportação JSON passou no painel gerado em Chromium. A origem de novas propostas e a aprovação persistem em disco. Faltam a verificação no WebView instalado, a memória episódica e o tratamento automático de contradições. |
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
