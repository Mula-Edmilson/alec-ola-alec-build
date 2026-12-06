# ALEC 1.0.0 — Estado da missão

Base funcional `alec-085-voice-activation@057987da6c32375c20e1cda7fb59a37b95bd9bcf`. Integração em `alec-100-cognitive-intelligence`. O número interno do instalador fica em 0.8.5 durante estes ensaios, até aos critérios de release da missão.

| Fase | Estado | Evidência e trabalho restante |
| --- | --- | --- |
| Auditoria | IN_PROGRESS | Comparação de ancestralidade dos 18 ramos e leitura dirigida da base. Ver [auditoria inicial](ALEC-BRAHMA-COMPARATIVE-AUDIT.md). Falta rever divergências entre ramos e validar o comportamento real. |
| I — Cognitive Core | IN_PROGRESS | Primeiro reflexo local para pedidos explícitos de abertura do Bloco de Notas, Explorador e VLC no modo normal. Frases ambíguas, compostas e caminhos ficam com o planeamento existente. Cinco testes unitários aprovados. Falta a validação funcional, a expansão do catálogo e o encaminhamento de voz Live. |
| II — Operational Precision | IN_PROGRESS | O reflexo usa o catálogo, a autorização e a leitura de efeito nativos. Estados sem verificação, bloqueios e falhas são devolvidos explicitamente. O registo comum deduplica aliases de aplicações conhecidas dentro do mesmo objectivo. Falta validar casos reais em Windows. |
| III — Evolution | IN_PROGRESS | Receitas declarativas aprendidas a partir de missões verificadas, catálogo local, laboratório observacional, activação e rollback de versão. Aprendizagem de acções humanas fora do ALEC e sandbox de código arbitrário continuam pendentes. |
| IV — Perception | IN_PROGRESS | Resolução de janelas por HWND para foco e maximização com segunda observação. Visão multimodal, desenho e validação em múltiplos monitores pendentes. |
| V — Memory | IN_PROGRESS | Correcção de memórias no painel, persistência do ID e suspensão de contexto até aprovação. Quatro testes do armazenamento passaram. Exportação, retenção e testes visuais do fluxo ficam pendentes. |
| VI — Live | IN_PROGRESS | Reflexos partilhados, execução de missões em segundo plano, classificação de erros e descoberta limitada a uma alternativa Gemini Live anunciada pelo catálogo. Ensaios acústicos e teste com fornecedor real pendentes. |
| VII — Missions | IN_PROGRESS | Grafo validado, observação independente, checkpoints, retoma, replaneamento de passos pendentes e cancelamento. Portas Normal/Live e painel ligados. |
| VIII — Resources | IN_PROGRESS | Medição comparativa de CPU e RAM no runner Windows, com a 0.8.5 assinada como referência e a mesma carga de painel ocioso. Dell de referência e Live sob carga pendentes. |
| IX — Trust | IN_PROGRESS | Recuperada do ramo Vision a correcção de passagem do script DPAPI. O teste Windows detectou uma resolução incorrecta do módulo Security quando o processo era iniciado a partir de PowerShell 7. O processo carrega agora o módulo da própria instalação PowerShell 5.1; o ciclo DPAPI sintético passou localmente e no Windows CI. |
| X — Interface | NOT_STARTED | Painéis de missão, competências e memória. |
| XI — Ecosystem | NOT_STARTED | Verificação de Desktop, Bridge, Remote e integrações. |
| XII — QA | NOT_STARTED | Ensaios de hardware e critérios de aceitação. |
| XIII — Release | NOT_STARTED | Compilação final, instalação limpa, migração, assinatura e draft condicionados aos testes. |

A ferramenta local devolve sucesso quando o registo partilhado confirma a janela. Depois de uma tentativa nativa, a resposta de falha, cancelamento ou efeito incerto encerra o reflexo sem reenviar o pedido a um modelo. Os testes unitários usam adaptadores de teste. A compilação interna e os ensaios em Windows são evidências distintas.

## Evidência desta iteração

- [Integração Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47576509019) · 15/15 testes de intenção, memória e Sigma, e 13/13 testes de precisão. A preparação validou 787 pontos de integração e os 21 ficheiros de referência da 0.8.5.
- [Build interno Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47576559156) · execução concluída com sucesso. Foram verificados a instalação, o arranque independente, o painel nativo e os auxiliares. Os 40 testes da sessão de voz nativa passaram. O runner não conseguiu capturar o painel instalado por CDP; o relatório nativo de navegação passou.
- [Arquitectura](ALEC-ARCHITECTURE.md) e [limitações](ALEC-KNOWN-LIMITATIONS.md).

- [Instalador interno Windows x64 e SHA256.txt](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47576559156/artifacts/15957411507) · artefacto gerado do commit `8f633398b1847206844c4b06f8bf8915f4610010`. O executável mantém a versão interna 0.8.5 e integra as alterações já verificadas desta missão.
- A validação incluiu instalação num runner alojado; os testes acústicos, benchmarks no Dell de referência, migração e assinatura da futura 1.0.0 continuam pendentes.

## Continuação P0

- Cinco aplicações Windows no reflexo local. Live escrito usa a mesma operação nas sessões prontas, e a voz Live tem acesso ao reflexo pelo catálogo comum.
- Missões persistentes apoiam abertura e verificação de aplicações e verificação de ficheiros de texto por digest. A confirmação inicial usa a política local. Ao retomar, uma acção incerta é verificada e fica em revisão se o efeito continuar indefinido.
- O transporte Live distingue rejeição, falha de autorização, quota, modelo indisponível e sobrecarga transitória. As falhas transitórias seguem a reconexão limitada existente.
- A captura instalada tem alternativa Win32 com verificação de processo, geometria e conteúdo; o runner deve produzir PNG antes de considerar esta evidência disponível.

- [Primeira validação P0](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47613183429) · 21/21 testes de unidades e serviços; 14/14 testes de integração, incluindo leitura real do mesmo ficheiro pelas rotas Normal e Live num runner Windows. A rota Live usa um controlador de teste e ferramentas reais, sem ligação acústica ou ao fornecedor.

- [Missões e competências](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47613597785) · 24/24 testes de núcleo e 15/15 da integração Windows, incluindo o laboratório e replay sobre ficheiro local. A troca Live foi ensaiada com transporte controlado.
- Expressões ensinadas no painel local apontam para a última aplicação cuja abertura foi confirmada. O modo normal e Live partilham resolução, estado recente e deduplicação.

- Missões incluem foco e maximização quando existe uma única janela da aplicação. A bateria Live acrescenta áudio durante uma ferramenta pendente e descarte de frames interrompidos com socket de teste. Existe ensaio separado da interface Windows com duas janelas reais.

- [Integração com retoma e áudio](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614169426) · 27/27 testes de núcleo e 16/16 de integração. Exercitou retoma depois de terminar um processo, controlo lógico de cancelamento, rotas nativas Normal/Live e transporte de áudio com socket de teste.
- O painel local pode iniciar uma demonstração de aberturas. O ALEC guarda uma competência em rascunho com as aberturas cuja janela foi verificada. As missões terminadas durante Live podem ser anunciadas quando a conversa fica inactiva.
