# ALEC 1.0.0 — Estado da missão

Base funcional `alec-085-voice-activation@057987da6c32375c20e1cda7fb59a37b95bd9bcf`. Integração em `alec-100-cognitive-intelligence`. O número interno do instalador fica em 0.8.5 durante estes ensaios, até aos critérios de release da missão.

| Fase | Estado | Evidência e trabalho restante |
| --- | --- | --- |
| Auditoria | IN_PROGRESS | Comparação dos 18 ramos e análise da base. [Auditoria comparativa](ALEC-BRAHMA-COMPARATIVE-AUDIT.md). A comparação comportamental em sessões reais continua em curso. |
| I — Cognitive Core | IN_PROGRESS | Reflexo Normal e Live para aberturas inequívocas. Resolução pelos App Paths da máquina e do utilizador e pelos aliases aprovados. O planeamento contextual e a recuperação semântica continuam parciais. |
| II — Operational Precision | IN_PROGRESS | Deduplicação e verificação nativa do efeito. Foco e maximização confirmados no runner Windows. Falta medir a precisão global numa bateria representativa. |
| III — Evolution | IN_PROGRESS | Receitas declarativas, laboratório observacional, versões e observação manual de foco por UIA. Aprendizagem de procedimentos semânticos e isolamento para executar código gerado continuam pendentes. |
| IV — Perception | IN_PROGRESS | Verificação de foco e maximização por HWND e captura do painel instalado. Validação de desenho, DPI e múltiplos monitores pendente. |
| V — Memory | IN_PROGRESS | Correcção, retenção, proveniência e exportação JSON verificadas com testes locais e Chromium. Faltam confirmação no WebView instalado, memória episódica e tratamento automático de contradições. |
| VI — Live | IN_PROGRESS | Reflexos e missões pelo registo partilhado, transporte controlado e descoberta de alternativa Gemini anunciada. Precisão de despertar, barge-in acústico e ensaio com fornecedor real pendentes. |
| VII — Missions | IN_PROGRESS | Checkpoints, pausa, cancelamento e verificações independentes em pares. PDF, Word, Excel e PowerPoint com resumos DOCX verificados no runner. Faltam abertura real no Word, retoma após encerrar todo o Desktop e mais integrações. |
| VIII — Resources | IN_PROGRESS | Comparação em repouso no runner concluída anteriormente. Colector alternativo validado no Latitude 5420. Falta comparar as duas versões sob a mesma carga no Latitude. |
| IX — Trust | IN_PROGRESS | Ciclo DPAPI sintético verificado em Windows. Integração funcional Sigma pendente. |
| X — Interface | IN_PROGRESS | Preparação, início, pausa e retoma de missões documentais pelo painel. A exportação de memória e os comandos do painel foram verificados em Chromium. Falta aceitação dos fluxos no Desktop instalado. |
| XI — Ecosystem | IN_PROGRESS | Validação parcial do Desktop, armazenamento Sigma e catálogo partilhado. Bridge, Remote e integrações externas aguardam ensaios finais. |
| XII — QA | IN_PROGRESS | Integração Windows, provas em disco e validações de instalação interna em revisões anteriores. Falta campanha integral de voz, hardware e regressões de aceitação. |
| XIII — Release | NOT_STARTED | Numeração 1.0.0, migração, assinatura e draft dependem dos critérios de aceitação. |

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

## Checkpoint validado

- [Revisão compilada](https://github.com/Mula-Edmilson/alec-ola-alec-build/commit/6fcb8824777ea8652c44c8e9d882b0afbf62a63b) · [44 testes de integração e núcleo](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614397102) · [build e instalação no runner](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614397096).
- [Relatório de testes](ALEC-TEST-REPORT.md) · [Relatório de desempenho](ALEC-PERFORMANCE-REPORT.md) · [PNG e relatórios do controlo nativo](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614490952/artifacts/15972624919).
- A captura alternativa Win32 e o ensaio com duas janelas nativas passaram. Benchmark comparável em repouso na VM: 339,10 → 347,23 MiB privados, CPU 0,00% à precisão da amostra.
- O executável permanece candidato interno com versão 0.8.5. O fluxo de migração final, assinatura e draft da 1.0.0 está por executar após os critérios de aceitação.

## Continuidade

1. Evoluir `desktop-redesign/native/releases/1.0.0/alec-mission-operations.mjs` com operações verificáveis adicionais. Exercitar o cancelamento no Desktop lançado e a retoma após encerrar o ALEC inteiro, preservando o checkpoint existente.
2. Repetir `measure-alec-runtime.ps1` no Latitude com a 0.8.5 e o candidato nas mesmas condições. Medir também Live e execução sob carga. Ensaiar «Ok ALEC» e «Tchau ALEC», falso despertar, fala simultânea, interrupção e recuperação de modelo na sessão real.
3. Validar a demonstração pelo painel Habilidades, o laboratório e o replay no Desktop interactivo. Alargar percepção e desenho com testes de DPI e monitores múltiplos. Completar as provas do Bridge, Remote e integrações reais.
4. Manter o esquema de checkpoints v1 e o controlo de confirmação dos efeitos até introduzir migração testada. A produção 1.0.0 só é elegível após os critérios da MASTER MISSION, com assinatura no ambiente `alec-signing` e aprovação antes de publicar.

## Continuação III

- Descoberta de aplicações Windows através de registos da máquina. A resolução determinística aceita nomes inequívocos, usa o executável descoberto e mantém a verificação nativa do registo de ferramentas.
- As missões passaram a consumir resultados validados das dependências. A sequência documental procura por nome numa pasta, lê um PDF textual de até seis páginas, cria exclusivamente um DOCX e compara os parágrafos escritos. O checkpoint guarda caminho, hash do texto extraído e número de páginas, sem guardar o texto bruto.
- [Windows CI da missão documental](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47617777054) · 31 testes de núcleo, 16 de integração e um ensaio real de PDF → DOCX. A abertura para revisão exige Word e confirmação por janela.
- A observação manual de foco é activada pelo painel. O assistente UI Automation transmite apenas nomes de processos da janela em primeiro plano, sem títulos, conteúdo ou teclas. Só as aplicações reconhecidas entram na receita de foco. O ambiente local compilou o assistente, mas a inscrição COM falhou em sessão não interactiva; o runner tem um ensaio separado com janelas próprias.
- A detecção de lacunas e quarentena guardam especificações, permissões, casos de teste e fonte inerte com hash. Activação de código arbitrário continua bloqueada até existir isolamento verificável.
- A medição PowerShell passou a distinguir carga em repouso, Live, visão, missões, simultaneidade, Remote e sessão prolongada. Reutiliza-se a extracção PDF no processo entre criação e verificação, com nova extracção se houver retoma.

- A revisão `8b9acc3` passou 32 testes de núcleo, 16 de integração e o ensaio real de PDF → DOCX no Windows. [CI Windows da Continuação III](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47618250053).
- [Matriz de requisitos e limitações](ALEC-REQUIREMENTS-MATRIX.md) · [Protocolo de recursos do Latitude](ALEC-RESOURCE-PROTOCOL.md).

- A verificação no Latitude 5420 confirmou a existência de Chrome e VLC nos App Paths. A revisão `f5490f8` corrige os literais do registo e testa o catálogo em Windows com uma instalação real de navegador. A medição no Dell continua pendente, com CIM inacessível à sessão restrita e sem ambos os binários no ambiente local. [Build Windows corrigido](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619265318) · [CI de integração actualizada](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619265327).

- A revisão corrigida passou a CI, a compilação e instalação interna e a verificação independente do pacote. Confirmados foco e maximização de janela, evento real de foco UIA e captura Win32 do painel. A versão interna manteve-se em 0.8.5 Preview. [PNG, relatórios nativos e SHA-256](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619305028/artifacts/15975128718).

## Continuação IV

- Recuperação a partir de [5850925](https://github.com/Mula-Edmilson/alec-ola-alec-build/commit/5850925d3526891b9fa2508fa1e29f5af5432275). A consulta à API REST com tempo limite confirmou os cinco workflows mais recentes: `47619305028`, `47619265327`, `47619265318`, `47618565036` e `47618250053`. O mais recente terminou às 06h57 UTC de 6 de Dezembro de 2026. O build Windows teve sucesso; o job opcional de revisão visual desse workflow foi ignorado. O workflow de evidências verificou separadamente a captura Win32.
- Mission Control permite pedir pausa e retomar pelo painel. O modo Normal e o Live disponibilizam a pausa pela ferramenta de missões. O motor conclui e verifica a etapa em curso antes de pausar. A retoma usa o checkpoint gravado, mantém as etapas verificadas e observa novamente efeitos incertos.
- A memória adaptativa tem prazo de retenção opcional. Perfis preexistentes mantêm as memórias por tempo indeterminado até o utilizador escolher um prazo.
- A bateria local passou 34 testes, incluindo gravação em ficheiros reais, reabertura de checkpoints, reinício de processo, expiração de memória e DPAPI em Windows. A preparação regenerou a fonte em 787 pontos de integração, verificou os 21 ficheiros de referência da 0.8.5 e passou a validação de sintaxe do painel e sidecar. Os testes do motor e a validação de sintaxe são evidências distintas dos cliques no Desktop instalado.

- A [integração Windows de `3b1ad31`](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47630663837) passou. O passo de revisão no Word foi reforçado na revisão seguinte: exige autorização do documento e observação do caminho completo numa janela visível da instância activa do Word. Os testes dirigidos cobrem caminhos homónimos e ausência de autorização. A aceitação com uma instalação real do Word continua pendente.
- O painel gerado exportou um JSON local em Chromium, com validação do nome e conteúdo do ficheiro descarregado. Este ensaio usou dados de teste e executou o código do painel num navegador. A exportação no WebView instalado continua por confirmar.

## Continuação V

- Base de trabalho `a865b22f185251179b3f08091c1a036fc08dd85e`. O motor partilhado de missões executa até duas verificações independentes de janelas ou ficheiros de texto por lote. Conserva uma ordem única para acções com efeito e só despacha dependentes após o checkpoint dos resultados.
- Pausa, cancelamento e falha de um dos observadores têm cobertura dirigida com checkpoints reais em disco. Na falha parcial, a verificação bem-sucedida permanece registada para o replaneamento. A descoberta inclui App Paths do utilizador Windows activo e reconhece o nome do executável independentemente das maiúsculas da extensão.
- 22 testes locais do motor e um teste da descoberta real através do registo Windows passaram. Os novos cenários de concorrência usam ferramentas controladas. O ensaio de pausa e retoma no Desktop instalado e a confirmação com Word instalado continuam pendentes.

- A [integração Windows da revisão `126421e`](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47633258532) passou, incluindo o ensaio de PDF → DOCX e a validação da fonte gerada.
- As memórias propostas no painel e por pedido escrito ou ditado no modo normal guardam a origem e os instantes de criação e aprovação. Os perfis v1 sem essa informação continuam legíveis. A correcção de uma entrada com origem documentada suspende a entrada até nova aprovação e regista a origem da correcção.
- Seis testes locais de memória passaram. A preparação da fonte e a sintaxe do sidecar e painel passaram. O painel gerado em Chromium mostrou a origem de uma entrada de teste e exportou-a no JSON. Continua pendente a confirmação no WebView instalado.

## Continuação VI

- A [integração Windows da proveniência de memória](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47633680190) passou. O ensaio local do registo nativo leu um ficheiro real pelos pontos de entrada Normal e Live. A troca de modelo e a interrupção de áudio foram ensaiadas com transporte controlado.
- O motor partilhado acrescenta pesquisa por nome e análise extractiva local de DOCX, XLSX e PPTX. Pode gerar um novo resumo em Word e verificá-lo por releitura. A revisão no Word continua a depender da confirmação pela janela nativa.
- Os 23 testes locais do motor passaram. O teste dirigido de Excel confirmou paginação e rejeição quando o conteúdo da origem muda antes da escrita. A bateria do runner inclui a criação, leitura, resumo, releitura e reabertura do checkpoint para os três formatos Office.

- [Windows CI de `63701bb`](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47633968684). Passaram 40 testes de núcleo e armazenamento, 16 de integração do sidecar e três ensaios de documentos e registo. Foram gerados e verificados resumos DOCX a partir de ficheiros reais PDF, DOCX, XLSX e PPTX.
- O colector PowerShell passa a medir a árvore de processos por Win32 quando o CIM está indisponível. A alternativa passou quatro amostras num processo de ensaio e seus descendentes. A execução no ambiente de trabalho identificou o Latitude 5420 com 7,39 GiB de RAM utilizável. A comparação da 0.8.5 com o candidato sob as cargas do protocolo continua pendente.

## Continuação VII

- O painel local passa a preparar e iniciar a missão de resumo de PDF, Word, Excel ou PowerPoint. A opção de rever no Word é explícita. A criação passa pelo motor de missões e a execução conserva a política de acesso a documentos e a escrita exclusiva do DOCX.
- A fonte Windows gerada passou a verificação de sintaxe. Um ensaio local do sidecar validou o plano documental e as rotas Normal e Live com ficheiro real. O teste Chromium confirmou a retenção do formulário durante a actualização do painel e o envio dos comandos de criação e início com dados de teste.

- A revisão `c67a2d16e3ff587766a09986e402aa956a14119e` passou [59 testes da integração Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47635540432), incluindo as missões reais em quatro formatos de entrada. A [repetição da validação x64](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47635540533) passou a regressão do sidecar, 40 testes automatizados de voz nativa, compilação NSIS e instalação de teste. A primeira tentativa falhou no diagnóstico de uma aplicação inexistente. O teste passou localmente no Latitude e na repetição no runner com a mesma revisão e os mesmos critérios.
- O [pacote interno Windows x64 e SHA256.txt](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47635540533/artifacts/15982098012) incluem esta revisão. O runner confirmou o arranque independente e a operação de foco e maximização nativos. Os ensaios acústicos, a revisão num Word instalado, a comparação sob carga no Latitude e os restantes critérios da 1.0.0 ficam registados na [matriz](ALEC-REQUIREMENTS-MATRIX.md).

## Encerramento dirigido

- A falha inicial de aplicação inexistente expôs um limite partilhado entre a tentativa directa e a pesquisa no Start menu. O caminho de acção descartava a falha do lançamento e devolvia o erro anterior de janela. O Windows passou a executar as duas fases com prazos próprios e a devolver falhas de catálogo ou de prazo como resultados por confirmar. O caso histórico não registou o erro do subprocesso, pelo que a etapa exacta que excedeu o tempo nesse caso fica sem confirmação.
- O Latitude confirmou uma aplicação ausente pelo catálogo real. Um subprocesso PowerShell real com prazo forçado confirmou o tratamento de timeout. O teste existente de janelas passou com as suas asserções originais.
- A verificação de janelas das missões usa o executável e o identificador estruturados, mantendo o formato de apresentação anterior. O cancelamento em execução é gravado antes de enviar o sinal. Um teste escreveu um efeito real, terminou abruptamente o processo e confirmou que o pedido de cancelamento e o estado incerto sobreviveram sem repetir o efeito.

- Cada captura tem um único identificador e só é publicada depois de o ficheiro ser lido. Quando chega outra captura ou muda o pedido, a anterior perde validade. Uma falha, cancelamento ou resultado atrasado não restaura a geometria anterior. A captura de fallback Windows devolve origem e escala em JSON, sem depender do separador decimal. A regressão de concorrência, as coordenadas e o teste de janelas passaram localmente.
- A memória distingue a afirmação e a negação do mesmo gosto ou preferência simples. Conflitos já existentes ficam em revisão e são excluídos do contexto. Aprovar expressamente uma nova preferência desactiva a contraditória e conserva o histórico. Sete testes locais confirmaram o comportamento e a reabertura do perfil. Factos abertos e memória episódica permanecem pendentes.

## Directiva consolidada e controlo de despacho

- A directiva integral está em [docs/MASTER_MISSION.md](docs/MASTER_MISSION.md), com orientação de continuidade em [AGENTS.md](AGENTS.md), [histórico](docs/MISSION_HISTORY.md) e 19 cenários fixados na [matriz](ALEC-REQUIREMENTS-MATRIX.md).
- O checkpoint `6a7b8f0` passou a [integração Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47639146162) e [compilação e instalação internas](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47639146158). O commit seguinte da directiva recuperou as alterações guardadas de visão e memória em `0a0766a`, validadas na [integração Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47660846986).
- O painel local permite suspender novos despachos de missão. O passo activo pode terminar e verificar o efeito antes da pausa. O interruptor persiste junto ao checkpoint no perfil e é consultável na ferramenta partilhada pelo modo Normal e Live. Uma leitura inválida do registo impede o despacho e preserva o ficheiro para recuperação. Isto cobre o motor de missões. O interruptor global para execução evolutiva e o rollback independente continuam por implementar.

### Primeira ligação MCP

- A integração Windows confirmou a suspensão de despacho, a preservação do efeito activo e a retoma após reabrir o estado. [CI Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47661077366).
- A descoberta MCP partilhada por Normal e Live usa o SDK já fixado no runtime e um perfil autorizado no arranque. O catálogo expõe apenas nomes aprovados. Acrescentados clientes stdio e Streamable HTTP, credencial injectável pelo host, timeout, cooldown e testes com processos e sockets reais. A descoberta está ligada à interface de ferramentas do ALEC. A chamada de leitura está disponível no adaptador para o ensaio de integração. A validação com um servidor autorizado do utilizador, o cofre de credenciais, a composição em missões e o servidor ALEC continuam pendentes.

- A [integração MCP no Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47661505483) passou. Foram exercitados um servidor stdio noutro processo, um endpoint HTTP autenticado em loopback e a recusa de uma ferramenta fora da lista aprovada.
- A ferramenta partilhada `alec_github_inspect` lê metadados do repositório autorizado, do SHA de uma branch e do estado de um run do Actions. Cada chamada valida o repositório contra a lista local antes da rede. A resposta omite descrições e texto de issues ou PRs. O ensaio de CI usa a API REST real com um token limitado à leitura. Operações de escrita, credenciais no Desktop e a missão combinada permanecem abertas.

- O cliente ALEC confirmou leitura de metadados de repositório, branch e Actions na API GitHub real. O ensaio também recusou um repositório fora da lista antes de qualquer chamada de rede. [Prova da CI](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47661727806).
- O plano de missões aceita `verify_mcp_read` e `verify_github_workflow`. A primeira compara o hash de partes textuais de uma ferramenta de leitura previamente aprovada. A segunda exige ID, SHA e conclusão bem-sucedida de um run aprovado. O novo ensaio combina a leitura de um ficheiro real, um processo MCP por stdio e consulta GitHub REST. A validação pela interface instalada, com servidor externo do utilizador e nos dois modos, continua pendente.

## Checkpoint de integração MCP

A [directiva consolidada](docs/MASTER_MISSION.md), a [matriz de aceitação](ALEC-REQUIREMENTS-MATRIX.md) e a [directiva MCP](docs/MCP-ECOSYSTEM.md) mantêm os requisitos em aberto. A revisão `6e97972` passou 87 testes Windows e deixou por executar o teste positivo do GitHub MCP oficial por falta de credencial de ensaio. [Registo de testes](docs/acceptance/evidence/6e97972-windows.md).

O [candidato de ensaio anterior](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47662011072/artifacts/15992753921) está disponível para iniciar as provas físicas da [bateria fixada](docs/acceptance/PRECISION-CORPUS.md). A versão efectiva do setup é 0.8.5. O [workflow Windows x64 de `6e97972`](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47666037758) verifica a compilação e a instalação do checkpoint MCP.

O candidato `4012b6d` passou a validação Windows x64 e os 40 testes nativos de voz. O [pacote com instalador e SHA256.txt](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47667046621/artifacts/15995299686) está disponível para a campanha no Latitude. [Relatório de build e medição](docs/acceptance/evidence/4012b6d-candidate.md).

## Continuação — Skill Forge local

Base 9e1b8b0: integração e compilação Windows aprovadas. Síntese autónoma delimitada a partir de exemplos de aprendizagem, com gate e ensaio reservado independentes, persistência, integração no registo comum e regressões acrescentadas. Três testes locais do gerador passaram. A CI verificará armazenamento e registo Normal/Live; os critérios formais continuam abertos. Próximo passo: isolamento efectivo Windows do código geral e geração por fornecedor real, sem permitir que o runtime modifique os verificadores ou o Trust Kernel. Não foi alterado o canal de release.

## Continuação — geração pelo modelo activo

Base e6e48ad: sandbox integrada, CI e compilação Windows aprovadas. Novo protocolo de proposta pelo modelo activo com treino autorizado, ticket volátil de utilização única, controlo de expiração, revogação e versão. Aceitação com candidato fornecido em CI, sem alegar chamada real a fornecedor. Código geral continua em quarentena. Sem publicação.

## Continuação — Auto-Heal isolado

Base af0c31a com três workflows aprovados. Recuperação de corrupção condicionada a prova AppContainer da versão anterior, sem activar candidato interrompido; guarda de geração, revogação e contrato; manutenção assíncrona, cancelável e sem sobreposição. Cinco testes dirigidos e falha injectada na prova Windows. Nova CI pendente. Sem alteração do canal de release.

## Continuação — GitHub Intelligence

Base 9b8b5b5 aprovada. Broker REST delimitado e registo partilhado Normal/Live, credencial DPAPI separada, journal de recibos, novo ref alec/ e commit atómico, validação de CI e PR draft. Testes de transporte controlado submetidos à CI, sem afirmar chamada de escrita real. Necessária autorização concreta de um repositório de ensaio com workflow de push confiável. Sem publicação.

## Continuação — Persistent Cognitive Core

Base 31e6a8a com integração e compilação aprovadas. Índice local persistente, identidade, referências aos registos existentes, experiências verificadas e falhas/efeitos incertos por operação, opt-in e retenção 30 dias. O contexto comum devolve apenas estatísticas limitadas e não autoriza acções; painel local controla partilha e exportação. Cinco testes dirigidos e teste partilhado Normal/Live. CI pendente; sem prova de fornecedor real nem alteração de release.

## Continuação — Unified Intelligence

Base 8bd4ca7 aprovada. Correcção de escopo do contador no tratamento de falhas, política de fallback de uma tentativa com alternativa configurada e capaz, bloqueio depois de eventos de texto ou ferramenta, vinculação a sessão/rota e consulta explícita de checkpoints sem IA. Quatro testes novos submetidos à CI. Não prova fornecedor externo real ou troca do transporte de áudio Live. Sem publicação.

## QA — início e migração instalada

Base dc857f3 aprovada. Reconciliação de evidências da Sandbox, Auto-Heal, GitHub e Unified Intelligence. O teste de upgrade anterior não corria na branch sem chave de updater; adicionada prova de instalação real sobre 0.8.5 oficial, perfil legado v1 com memória aprovada/pendente/desactivada e SKILL.md, bytes antes/depois, arranque e reinício do Desktop e identidade cognitiva. Novo resultado pendente; ainda não é migração 1.0.0 final nem prova de recuperação interrompida no Desktop. Não publicar.

## Final Acceptance — recuperação durável

Base 1bdf623 reconcilia migração aprovada. Checkpoints de missão passam por fsync e normalização durável antes de exposição. Teste unitário de idempotência; ensaio Windows instalado com processo Node efectivamente terminado em leitura controlada, arranque do Desktop e reinício; ensaio standard AppContainer com processo de activação terminado após begin e recuperação apenas da versão anterior. Nova CI pendente. Nenhuma assinatura ou publicação.

## Trust Kernel Security Audit

Base a6eb622: os três workflows passaram (131 testes de integração aprovados, 1 omitido). Recuperação instalada de missão e activação interrompida confirmadas no âmbito documentado. Auditoria de fronteiras R1–R9 registada em docs/THREAT-MODEL.md: três lacunas críticas de arquitectura e seis de segurança altas/parciais. Novos testes negativos de MCP e GitHub, integração dos testes Trust/Learn/Update originais na CI 1.0. Nenhuma modificação de política/raiz de confiança; propostas de correcção reservada aguardam aprovação. Nova CI pendente; sem release.

## Trust Kernel Hardening — correcções autorizadas

Autorização explícita recebida. Base 114c183 aprovada. Primeira intervenção: adapter obrigatório sem heurística de nome, referência de hashes da Sandbox gerada pela build, validação antes/depois, aviso e bloqueio; grants de acções reservadas via createTrust e consentimento explícito mesmo em autonomia total, escopos por recurso, isolamento async, revogação; GitHub verifica grants no transporte, MCP nativo respeita suspensão. Nova CI pendente. Faltam integridade assinada independente de todo o kernel, mediação universal, auditoria protegida, validações físicas/externas. Sem publicação.

Segunda intervenção autorizada: referência SHA-256 de Node e sidekick completo compilada no host Rust; verificação independente antes de cada spawn Windows e alerta local. SHA2 já existente no lock upstream, dependência directa fixada. Teste Rust real de adulteração/ausência adicionado. CI pendente; não constitui assinatura do kernel completo. Sem release.

## Persistent Security Audit

Base f086d5d aprovada em integração e Windows. Diário encadeado persistente com checkpoint separado e limites; eventos de aprovação/execução reservada, provas da Sandbox, recuperação e escrita GitHub; fail-closed sem reparar evidências, metadados redigidos, painel de estado. Testes dirigidos e Normal/Live submetidos. Protecção contra adulteração coordenada pelo mesmo utilizador, armazenamento independente, rotação autenticada e cobertura universal continuam pendentes. Sem publicação.

## Certificação operacional Normal e Live — primeira intervenção

Base 4826c24: integração, Windows e Sandbox aprovados. Corpus original 100 por modo intacto. Novo verificador de evidências físicas com cobertura, hashes, unicidade, modo acústico e gates numéricos; testes sintéticos apenas da validação. Nova prova real de efeitos de TXT no Windows pelos dois adapters (10 IDs por modo), fonte preservada, negação sem efeito, e cancelamento Live durante leitura controlada com checkpoint persistido. CI pendente; 0/100 por modo creditados na campanha física. Sem publicação.

## Correcção de falhas da certificação operacional

f8219d1: dois testes novos falharam em ambas as pipelines; verificador da campanha e cancelamento/retoma passaram. Causa: recibo Normal convertido em texto e acesso local sobrepunha allowActions. Corrigidos contratos e gates na camada 1.0; acrescentada prova de efeito desconhecido e bloqueio no writer real, sem eliminar asserções. Sem release. Nova CI pendente.

## Correcção da preparação Windows c172066

As duas pipelines falharam antes dos testes, no ponto exacto de integração da linha 61 em apply-mission-engine.mjs. A origem do módulo de ficheiros pode ser CRLF e não pertence aos 21 ficheiros normalizados pelo patch anterior. Reproduzida a ausência das duas âncoras multilinha com CRLF; as mesmas âncoras existem uma única vez em LF. Transformação extraída para apply-local-write-policy.mjs com normalização BOM/CRLF e validação de unicidade mantida. Novos testes sobre fonte real LF/CRLF, escrita e leitura reais, revogação e ausência de ficheiros temporários. Não são substituição dos testes de paridade originais; nova CI pendente. Nenhuma release.


## Engineering Completion — exclusão mútua do diário

Base e497e02: integração e compilação Windows aprovadas, incluindo DPAPI. Autorização de conclusão recebida. O diário adquire um lock de directório exclusivo entre processos antes de bootstrap, validação, escrita ou substituição do checkpoint. Não remove automaticamente locks de processos interrompidos; o estado fica indisponível e a evidência intacta. Dois novos testes com processos Node reais exercitam escritor concorrente e saída abrupta. CI desta revisão pendente. Permanecem abertas a âncora externa, protecção contra adulteração coordenada, rotação autenticada, mediação universal e cobertura integral. Sem release.


## Engineering Completion — mediação adicional de actos reservados

Activação/restauro e revogação de receitas declarativas, eliminação do histórico de missão e descarte da quarentena passam pelo mesmo broker de grants exactos, consentimento explícito e diário persistente dos modos Normal/Live. Confirmação recusada não pode alterar a receita nem apagar a missão. Testes de escopo, revogação, diário e registo gerado adicionados, mantendo os existentes. CI pendente; não constitui mediação universal de todas as ferramentas nem protecção independente do armazenamento. Sem release.


## Engineering Completion — auditoria do MCP nativo

As invocações autenticadas e autorizadas do MCP nativo passam a exigir recibo persistente antes de executar a ferramenta e antes de devolver o resultado. Registam-se apenas acção, hash do nome da ferramenta, correlação e resultado; nenhum argumento, credencial ou conteúdo. Sem diário válido não se inicia a ferramenta nem se expõe uma resposta. Falhas de autenticação continuam no diagnóstico transitório para não permitir que pedidos anónimos encham o diário limitado. Ensaio novo usa cliente e HTTP real, journal em disco e eliminação controlada do checkpoint durante leitura. CI pendente. Sem release.


## Engineering Completion — continuidade do diário

Base 0a7461b: integração aprovada; Windows ultrapassou as regressões e compila NSIS. A nova intervenção acrescenta um identificador interno e um checkpoint de continuidade irmão, verificado sob o lock em cada acesso. Um rollback coordenado dos dois ficheiros originais, remoção do directório ou perda de apenas um dos marcadores bloqueia o diário; migração de diário v1 válido preserva bytes existentes. Quatro regressões em armazenamento real. Interrupção entre gravações bloqueia sem reparar evidência. Não é uma âncora assinada nem uma fronteira de segurança contra o mesmo utilizador que consiga substituir todos os ficheiros, incluindo os novos marcadores; a remoção de todos os marcadores pode tornar o estado indistinguível do legado. Rotação autenticada e mediação universal permanecem abertas. CI pendente; sem publicação.


## Engineering Completion — guarda nativa durante arranque

Base d986f5c: verificação do diário passou na CI, pipeline completa pendente. O host Rust abre Node e bundle com FILE_SHARE_READ apenas e FILE_FLAG_OPEN_REPARSE_POINT, verifica hashes nos handles e conserva ambos os handles no escopo de spawn_sidecar. Recusa alterações, remoção e reparse point final durante a verificação/arranque. O teste Rust existente mantém as asserções e acrescenta tentativa real de escrita e remoção enquanto o handle está activo, depois verifica libertação e adulteração. A protecção não cobre toda a vida do processo filho nem a troca de directorias ancestrais ou substituição do host. CI pendente. Sem release.


## Engineering Completion — rotação autenticada do diário

Base a3d8d4f: workflows em execução. Rotação automática do diário de produção com arquivo exclusivo, HMAC-SHA256 do índice, chave de 32 bytes protegida por DPAPI CurrentUser, continuidade global de sequência e hash, validação de todos os arquivos antes de aceitar novos efeitos, limite de 16 segmentos arquivados e sem eliminação automática. Interrupções e divergências bloqueiam preservando evidências. Três novos testes sobre ficheiros reais, incluindo DPAPI Windows; CI pendente. A chave DPAPI não isola processos da mesma identidade; o histórico anterior à primeira rotação conserva a protecção anterior, e rollback coordenado de todos os ficheiros ainda não é impedido. Não constitui certificação do Trust Kernel; sem release.


## Engineering Completion — controlo comum do registo cognitivo

Base 03d3abd: integração e Windows aprovadas. Novo mediador obrigatório para todas as ferramentas do catálogo cognitivo 1.0 em Normal/Live, lista fixa de nomes e acções, política e suspensão verificadas antes e após execução, recibos persistentes com metadados fixos e correlação; sem argumentos ou resultados no diário. Estado/listagem/pausa/cancelamento de missões preservam disponibilidade local mesmo com diário indisponível e são auditados quando possível. Mantidos grants reservados e validações específicas; replaneamento revalida política depois da confirmação. Dois novos testes dirigidos e integração do mediador no teste gerado existente. CI pendente. Não cobre ainda ferramentas upstream, passos internos das missões, IPC do painel ou todas as operações Remote/proactivas. Sem release.


## Engineering Completion — passos de missão e referência nativa da Sandbox

Cada passo do motor de missões instalado exige recibo persistente antes da execução e após verificação, incluindo recuperação sem reexecutar efeitos incertos; falha da auditoria depois de um efeito mantém o estado incerto. O host Rust fixa independentemente os hashes dos três recursos da Sandbox no build, verifica e mantém handles dos cinco componentes de confiança durante arranque. A ausência/adulteração destes recursos bloqueia o arranque e apresenta alerta existente. Novos testes reais de ficheiros e Rust; CI pendente. A referência permanece dentro do executável raiz não assinado, não é uma identidade externa ao mesmo utilizador Windows. Sem release.


## Engineering Completion — ferramentas herdadas e IPC de missões

Base a201ee1: integração aprovada; Windows em execução. O registo partilhado gerado passa a auditar chamadas das ferramentas herdadas no Windows antes e depois de execução, preservando a política original por recurso/origem e reforçando o switch de acções para cinco ferramentas de efeito. Recibo herdado não é promovido a efeito verificado. IPC local de preparar/iniciar/retomar/reactivar missões exige autorização e diário; suspensão, pausa e cancelamento permanecem disponíveis com diário corrompido. Dois testes dirigidos reais de ficheiros e política; CI pendente. Cobertura não universal: outros IPC, operações fora do registo partilhado, autorização Remote por recurso e raiz com identidade independente permanecem abertos. Sem release.


## Engineering Completion — configuração IPC cognitiva e MCP

Base 120f945: dois workflows aprovados. Doze tipos IPC de configuração da directiva 1.0 passam por gate de origem local e recibos persistentes: demonstrações, aliases, consentimento cognitivo, credencial GitHub, configuração/credencial/diagnóstico MCP. Credenciais removidas da mensagem antes do despacho e excluídas da auditoria; operações assíncronas revalidam a política antes de comunicar resultado. Cancelamento de demonstração, desactivar servidor MCP e desligar integralmente aprendizagem/partilha mantêm-se disponíveis com diário indisponível. Três testes novos, CI pendente. Não cobre IPC herdado nem todos os canais Remote. Sem release.


## Engineering Completion — administração Bridge e revogação Remote

Base 7369cb2: integração e Windows aprovadas. O host Rust exige painel local para IPC de administração Bridge e acesso Remote; o sidecar verifica admissão e diário antes de operações de expansão, preservando parar/revogar/desligar mesmo sem diário. O arranque efectivo, incluindo automático e após detecção Tailscale, tem gate e recibo próprio. A mailbox não é habilitada pelo callback ready sem diário válido; ferramentas herdadas no contexto Remote revalidam o switch de acesso antes/depois. Três testes novos; CI pendente. Admissão não significa prova de sucesso do handler; não cobre operações HTTP Python do Bridge nem separa identidade Windows. Sem release.


## Engineering Completion — prova de identidade Windows separada

Novo ensaio obrigatório na CI Windows com duas contas standard efémeras distintas, guardian e agent. ACL e proprietário explícitos em fixture isolada; guardian pode acrescentar ao anchor e agent pode ler mas deve falhar escrita, eliminação, criação de substituto e alteração de proprietário/ACL. O ensaio valida SID efectivo e conteúdo final, limpa contas e fixture. Prova de infraestrutura, não serviço de produção: não instala guardian, não integra um protocolo autenticado de checkpoint, não altera conta pessoal nem protege a raiz real. CI pendente. Sem release.


## Engineering Completion — correcção CI e núcleo Guardian

7e467e7: journal 26/26, grants/sandbox 5/5; prova Windows interrompida por descrição de conta de 53 caracteres (limite 48). Corrigido apenas texto de provisionamento, mantidas as asserções ACL. Novo módulo Guardian com inicialização exclusiva, ledger assinado Ed25519, autenticação HMAC de pedidos de avanço, sequência monotónica e hash anterior, desafio fresco para atestação, bloqueio perante corrupção e limite. Três testes de armazenamento real e protocolo; transportes ainda injectados em processo, não serviço instalado. A autoridade necessita de identidade Windows protegida e chave inacessível ao agente. Não há integração de produção nem migração de diário existente nesta revisão; CI pendente. Sem release.


## Engineering Completion — transporte Guardian e ligação experimental do diário

Implementado servidor standalone loopback, cliente síncrono limitado com pedidos autenticados e recibos assinados, integração opcional do diário quando ALEC_GUARDIAN_CONFIG é explicitamente fornecida no arranque. Diário valida head/contagem contra Guardian antes de despachar e exige recibo após escrita local, sem fallback em caso de divergência ou indisponibilidade quando configurado. Novo teste usa processo Node separado e rollback real dos três ficheiros locais. Não instala serviço, não provisiona ACLs ou configuração independente no produto, não migra diário existente (head incompatível bloqueia), e a configuração por ambiente ainda pode ser removida por processos da mesma identidade. O modo padrão ainda usa protecção local. Não é certificação; CI pendente; sem release.


## Engineering Completion — correcção do lançamento da prova Guardian

fc606c0: protocolo Guardian passou os três testes iniciais; contas criadas mas Start-Process com redirecção devolveu Win32 parâmetro incorrecto. Substituído por ProcessStartInfo com domínio/conta explícitos, script fixo protegido e recibo numa pasta de fixture com ACL por SID, sem redirecção de handles. Asserções de SID, escrita guardian, recusas agent e conteúdo final preservadas. Nova execução CI pendente. Sem release.


## Engineering Completion — migração e política nativa Guardian

Base ae191f8 integração aprovada, incluindo separação ACL real e processo Guardian real. Inspecção offline estrita do histórico local, incluindo segmentos rodados e respectivos HMAC/continuidade, produz baseline assinável sem reescrever registos; autoridade permite genesis importado apenas no provisionamento exclusivo, nunca via rede. Host Rust consulta HKLM SOFTWARE\\ALEC\\Guardian (vista 64 bits), remove parâmetros Guardian herdados e fornece configuração obrigatória quando provisionada; chave existente com valor inválido/ausente impede arranque. Dois testes novos. Ainda falta instalar serviço e ACL de produção, prova de migração rodada e teste de downgrade no host instalado. Legado não retroactivamente certificado. CI pendente; sem release.


## Engineering Completion — candidato de serviço Windows Guardian

Adicionado host SCM C# fixo, conta virtual NT SERVICE\\ALECGuardian, provisionamento explícito elevado com manifesto SHA-256 fornecido por engenharia, ACL de Program Files/admin, chave privada separada, ledger gravável apenas pelo Guardian/admin, configuração cliente read-only ao agente standard. Verificação assinada do baseline antes de activar HKLM Registry64 e arranque automático. Migração invoca inspecção offline; novo modo recusa histórico existente. Não executado no PC pessoal, nem integrado automaticamente no instalador; requer CI real de serviço/ACL/registry, assinatura da cadeia de fornecimento, política contra downgrade por administrador fora do threat model, migração rodada e medição de latência. CI anterior do protocolo e ACL aprovadas, nova revisão pendente. Sem release.


## Engineering Completion — correcção de regressões e prova do serviço instalado

9845218 e b531671: teste de adulteração alterou comprimento e foi correctamente rejeitado por truncamento antes do hash; a fixture passa a trocar acções de igual comprimento, preservando a exigência de rejeição por hash. Inserção Rust corrigida para o ponto de spawn único, sem alterar a política. CI inclui prova obrigatória de instalação SCM real sob conta virtual, migração de histórico fixture sem alteração dos bytes, nova gravação autenticada por conta standard, impossibilidade de ler chave privada ou abrir config/registry em escrita, e continuidade após reinício de serviço. Ambiente efémero, sem instalação pessoal. CI pendente. Sem release.


## Engineering Completion — raízes Remote protegidas

7ac255d: integração completa aprovada, incluindo instalação SCM Guardian e migração reais; compilação Windows ainda em curso quando observado. Bridge rejeita raízes protegidas incluindo pasta Guardian, ancestrais (incluindo raiz de drive), aliases e junctions usando paths reais; aplica-se a leitura e transferência. Dois testes novos, incluindo junction real. Não comprova protecção per-request do servidor HTTP Python externo nem troca de caminhos após arranque. Não fechar TK-02/TK-04. Sem release; CI pendente.


## Engineering Completion — fronteira IPC herdada

Novo catálogo fixo de admissão dos IPC herdados já marcados localmente, sem conteúdo/credenciais no diário; recusa tipos novos nos prefixos conhecidos, e mantém cancelamento/revogação estritos perante falha da auditoria. Um novo teste. Gate apenas comprova admissão, não resultados de todos os handlers; servidor HTTP Python externo e execução Remote per-request ainda carecem de prova. Não fecha TK-02/TK-04. Sem release; CI pendente.


## Engineering Completion — Guardian no pacote NSIS e migração rodada

Base eaaa425: dois workflows aprovados. Adicionada inclusão de recursos Guardian no instalador NSIS, manifesto SHA-256 de nove ficheiros gerado no build Rust com hash do Node real, verificação dos bytes instalados contra manifesto e checkout. Provisionamento continua explicitamente administrativo, não eleva em silêncio, não activa serviço por defeito. Novo teste Windows migra segmento rodado com DPAPI real, preserva os sete ficheiros existentes, continua sequência e recusa arquivo alterado. Teste na identidade original da fixture, não resolve transferência de DPAPI entre contas; migração de conta standard para administrador distinto ainda bloqueada. CI pendente; sem release.


## Engineering Completion — auditoria HTTP managed Remote

Adicionado broker loopback host-owned de sessão, autenticação com token aleatório, esquema limitado e recibo persistente antes de despachar todos os pedidos HTTP parseados pelo handler managed (LAN e Tailscale). O Python não recebe chave Guardian; eventos só guardam método e correlação, sem URL, payload ou token. Registo final após handler, não certifica efeito; falha final bloqueia pedidos seguintes, resposta já transmitida não pode ser retirada. Limites de 32 pendentes e 60 admissões/10s, não garante defesa contra saturação por cliente externo; medir performance e pressão do journal. Testes de broker e servidor Python real fixture, não ZIP externo V16/telefone. CI pendente. Sem release.


## Engineering Completion — correcção do teste HTTP Windows

CI eee5431: o teste Python chegou à asserção final com HTTP 503 após corrupção e exactamente uma linha de efeito; a escrita em texto Windows produziu CRLF em vez de LF. Fixada explicitamente a newline da fixture, sem alterar as asserções. Reforçado token ASCII exacto e validação da sessão após leitura do corpo (revogação durante recepção). Novo teste de token não ASCII. CI pendente. Sem release.


## Engineering Completion — prova do binário instalado

Host Rust centraliza configuração Guardian do Command (usada no arranque real e diagnóstico read-only por exit code). Windows Candidate executa prova SCM a partir dos recursos e manifesto instalados, e invoca o EXE instalado para verificar ausência de política, política provisionada apesar de variáveis falsificadas, e bloqueio de política malformada. Não lança sidecar no diagnóstico; não prova ainda execução completa Normal/Live com Guardian nem resistência a substituição do binário. CI pendente; sem release.


## Engineering Completion — Guardian hot-path performance

8e9222b: integração completa aprovada, Windows NSIS em curso quando observado. Guardian conserva verificação integral Ed25519 no arranque e verifica SHA-256 de todos os bytes a cada pedido; após validação, reutiliza apenas estado cujo digest coincide exactamente, bloqueando qualquer alteração externa, mesmo de igual tamanho. Avanço mantém fsync e nova assinatura. Transporte síncrono passa a worker Node reutilizável com memória partilhada limitada e timeout, sem novo processo por evento, mantendo autenticação e validação de recibos. CI compara 12 atestações reais por transporte e testa adulteração de primeiro registo após cache. Não certifica latência HTTP completa nem Dell. CI pendente; sem release.


CI a747d46 detectou colisão lexical do identificador old entre benchmark e fixture rollback no teste Guardian; corrigida a variável do benchmark sem alterar teste ou implementação. Nova CI pendente.


## Engineering Completion — primitive de migração cifrada

Fonte valida histórico DPAPI e sela chave de rotação em RSA-OAEP-SHA256 com desafio RSA-3072 vinculado a root, nonce, count e head; administrador revalida integralmente história em memória, sem chave em claro em disco. Teste Windows de DPAPI real e adulteração de challenge/histórico. Esta revisão contém a primitive, ainda não fluxo de provisionamento entre identidades nem prova E2E. CI pendente. Sem release.


## Engineering Completion — fluxo administrativo de migração cifrada

Provisioner aceita MigrationCredential explícita da conta standard original. Processo fonte usa recursos protegidos, credencial via ProcessStartInfo/SecureString, challenge RSA temporário admin-owned e saída cifrada em pasta própria. Administrador revalida história, consome chave privada de transferência e não altera registos antigos. Em falha conserva ciphertext e evidências, elimina chave temporária protegida. Ainda falta prova instalada de duas identidades com histórico rodado. Sem release; CI pendente.


## Engineering Completion — prova SCM de migração entre identidades

CI mantém prova simples e acrescenta variante: conta standard efémera cria rotação DPAPI real (4097 registos), administrador deve falhar unprotect directo, provisioner usa credencial original e transferência cifrada, hashes dos sete ficheiros anteriores preservados, conta original acrescenta evento e verifica reinício, arquivo original intacto. Chave temporária eliminada. Teste real pendente. Sem release.


## Engineering Completion — prova Desktop e benchmark HTTP

CI Windows Candidate executa agora o Desktop realmente instalado com perfil efémero e política HKLM Guardian, spoof de ambiente, chamada MCP real runtime_state, exige dois recibos ancorados com correlação, e nega nova chamada quando serviço pára. Executa no utilizador do runner (prova de identidade standard separada no ensaio SCM), não certifica Live acústico nem efeitos universais. CI integração mede 12 pedidos HTTP Python por variante, mesma operação real, Guardian separado com recibos persistentes; distingue resposta e conclusão durável, reporta overhead sem relaxar limite de desempenho. CI pendente. Sem release.


## Engineering Completion — correcção de ciclo SCM e diagnóstico HTTP

Base af8b94f: integração completa aprovada, migração DPAPI entre identidades reais aprovada; Windows compilou NSIS, validou manifesto instalado, prevenção de downgrade, Desktop real com MCP ancorado e bloqueio com Guardian parado. Falha final no Stop-Service da limpeza: a probe solicitava reinício desnecessário imediatamente antes da limpeza pelo fixture. Eliminado reinício e sincronizada limpeza por estados SCM com confirmação de remoção, sem ignorar erros nem alterar critérios. Benchmark Windows: transporte Guardian 69.263/1.7803 ms mediana; HTTP baseline 1.6459 ms, resposta auditada 40.3345 ms, conclusão durável 72.9248 ms; +2350.6% relativo ao microbenchmark sem segurança (não é baseline 0.8.5/Dell). Adicionada medição por fase, local residual, atestação e avanço durável Guardian, sem alterar política ou persistência. CI pendente. Cobertura universal, serviço contra término abrupto, HTTP completo externo/telefone, comparação física <=10% e certificação permanecem abertos. Nenhuma release.


## Engineering Completion — regressões Windows 3b6765f

Integration aprovada (incluindo migração entre contas e limpeza SCM confirmada). Windows falhou 3/85 ficheiros sidecar: agents notificação gone ainda não persistida ao tick fixo, MCP DPAPI timeout 3500ms, missão local failed sem diagnóstico. Aguarda notificação terminal no teste herdado mantendo asserções e limite existente; DPAPI MCP usa timeout 30s, PSModulePath restrito, retry apenas após timeout com fechamento confirmado e nunca após cancelamento/rejeição. Missão emite diagnóstico de fase/código fixo sem dados privados, teste inclui diagnóstico ao falhar; causa original ainda por confirmar. Cache de ferramentas cognitivas atribuído somente após mediação completa. Benchmark anterior: HTTP baseline 1.6183ms, resposta 35.73545ms, durável 67.8868ms; mediana local 22.7311/20.616ms, atestação 1.44505/1.3059ms, avanço 7.86655/7.77635ms. Persistência local predomina; não removidos fsync/recibos; optimização de I/O e comparação física ainda pendentes. CI pendente. Sem release.


## Fase 02 — MCP & GitHub Intelligence (continuação independente)

Base 43d0df5: Integration e Windows Candidate aprovados. Foundation mantém TK-02/TK-04 universalidade e comparação física de desempenho abertas. Gateway de saída ligado ao journal obrigatório, gate antes de abrir transporte e antes de divulgar resultado; revalidação do perfil persistente após chamada detecta desactivação por outra instância; recibos fixos sem argumentos/token. Dois testes de stdio/HTTP reais; CI pendente. GitHub oficial e escrita externa ainda requerem repositório de ensaio explicitamente aprovado e credencial, não usar repo ALEC para ensaio de escrita. Sem release.


Fase 02: leitura exacta de recursos/prompts aprovados via Gateway com recibo SHA-256 sem texto/instruções, bloqueio de URI substituída e exclusão GitHub oficial (adaptador scoped). Compatibilidade com ferramenta partilhada existente; credencial local DPAPI com deadline separado da rede, cancelável. Três testes adicionais. CI pendente, sem release.


Fase 02 / Foundation: broker GitHub REST com auditoria durável por dispatch (leitura e quatro categorias de escrita), revalidação antes/depois e resposta condicionada a recibo. Testes com journal real e transporte controlado, incluindo reconciliação de ref após perda de recibo. Não foi executada escrita externa de ensaio, nem se alterou política de branches/grants. CI pendente; sem release.


Fase 02: baseline 9b28957 Integration e Windows Candidate aprovados. Leitor GitHub ganha diagnóstico independente de escrita, com SHA/tentativa exactos, paginação limitada, classificação conservadora e auditoria persistente por GET. Prova real de metadados Actions acrescentada à CI existente, mais dois testes controlados. Não certifica causa raiz nem GitHub MCP oficial. CI pendente; sem release.


Fase 02: fecha passagem genérica do GitHub oficial e aliases de endpoint, mantém leitura exacta scoped; missões partilhadas suportam recibos resource/prompt sem alterar planos tool antigos. Ensaio Windows composto passa a usar Gateway real com journal real, cinco passos local/MCP/GitHub REST e reabertura de missão, verifica recibos duráveis; usa registry de fixture e não comprova Desktop/Live acústico nem GitHub MCP autenticado externo. CI pendente. Sem release.


Fase 02: a31aa3b ambos workflows aprovados. Exposição Native MCP de catálogo/recibo de conector com lista independente explícita de IDs e nomes; sem exposição por defeito, sem texto bruto ou credenciais. Teste instalado Desktop + Guardian + stdio real verifica catálogo, tool/resource/prompt, quatro recibos ancorados por chamada, rejeição fora de escopo e desactivação persistida. Teste de escopo adicional. CI pendente. Permanecem aceitação visual do painel, Normal/Live físico, GitHub oficial e escrita em repo externo autorizado. Sem release.


## Fase 03 — Persistent Cognitive Intelligence (continuação)

Baseline 627aa03: ambos workflows aprovados, logs Desktop instalado comprovam catálogo e três recibos MCP reais, Guardian ancorado, revogação persistida e recusa após paragem. Marco independente Fase 02 concluído no âmbito testado; GitHub MCP oficial autenticado, escrita real repo autorizado, painel visual e Normal/Live físico mantêm certificação aberta. Avanço independente Fase 03: perfil cognitivo v1 mantém identidade e esquema; revalida conteúdo persistente antes de cada uso, compara estado esperado sob writer-lock exclusivo antes de cada alteração, recusa alteração concorrente, corrupção e substituição de identidade; não remove lock interrompido automaticamente. Revalidação final de consentimento antes de fornecer contexto ao modelo, inclusive entre instâncias. Quatro novos testes. Não prova resistência a administrador ou reescrita coordenada de todo perfil, troca real de fornecedores ou rede física desligada. CI pendente. Sem release.


## Bloco consolidado Fases 03–05

Baseline 7c1ba65: Integration e Windows Candidate aprovados. Fase 03: diagnóstico cognitivo agregado local (Normal e entrada escrita Live pronta), fallback invalida cadeia de fornecedores alterada, suspensão persistente de despacho revalidada antes de novos efeitos e após admissão; retoma preserva passos verificados. Fase 04: quarentena inerte sem cache de entradas, lock de escritor cooperativo, leitura limitada e fsync, descarte visível entre instâncias. Fase 05: orçamento por contrato por sessão de três falhas consecutivas, backoff 60/120s ou intervalo maior, suspensão do contrato, outros continuam; nunca executa código geral. Prova transversal real AppContainer standard com corrupção, manutenção periódica, perfil cognitivo e missão persistida acrescentada ao workflow existente. O adapter de teste é explícito e não certifica registo do Desktop nem troca de modelos real. Todos os critérios originais mantidos, incluindo cobertura universal, operação física e ensaios de providers/GitHub. Ver docs/acceptance/PHASES-03-05.md. CI pendente. Sem release.


## Fase 06 — Final Acceptance & Certification iniciada

Baseline ccf28f3: três workflows aprovados; recibo transversal real AppContainer confirmado. [Relatório de aceitação](docs/acceptance/FINAL-ACCEPTANCE.md) fixa SHA do candidato, artefacto interno, evidências reais, 234/235 resultados Node (1 skip), 17 cenários parciais e 2 bloqueados, métricas HTTP e limites. A actualização é exclusivamente documental para preservar código e artefacto aprovados; não é nova compilação. Fase 06 aberta; cobertura universal, evolução/reparação geral e proactividade persistente continuam lacunas de engenharia; credenciais/repo de ensaio e hardware são dependências externas. Nenhuma release.


## Fase 07 — preparação interna sem publicação

Baseline de Fase 06 ccf28f3 preservada. Corrigida preparação do número real 1.0.0 (Tauri/sidecar/Cargo/lock) exclusivamente no fluxo interno da branch, mantendo updater desactivado; CI exige versão do EXE instalado, nome INTERNAL, SHA-256 e recibo ligado a SHA/run. Três testes de preparação/recibo. Nenhuma assinatura nem release; não promover o pacote interno. Fase 06 e critérios funcionais permanecem abertos. Ver docs/acceptance/FINAL-BUILD.md. CI pendente.


Fase 07: 5aa500a Integration e Windows Candidate aprovados. EXE 1.0.0 confirmado, migração e reinício aprovados, artefacto interno 16096641128 com hash no recibo. Integration 237 PASS/1 skip. Nova pipeline independente verifica os bytes fixados e instalação limpa em runner descartável, sem recompilar nem promover o candidato. Fase 06 continua aberta (17 parciais, 2 bloqueados). Sem assinatura/release. Relatório FINAL-BUILD.md actualizado.


Instalação limpa independente 5aa500a aprovada (47900808750, evidência 16097220583). Continuação de engenharia antes de assinatura: orçamento persistente de manutenção restrita, reserva antes de cada tentativa, 3 falhas consecutivas, lock cooperativo por tick, corrupção e lock interrompido bloqueiam novas recuperações; journal de início/fim no runtime, teste transversal AppContainer com orçamento real. Três testes novos. Sem reset automático de lock nem alegação de protecção contra reescrita maliciosa integral. CI e novo candidato pendentes; instalação limpa anterior só vale para os bytes anteriores. Sem release.


TK-02 continuação: revalidação de grants reservados antes e após efeitos assíncronos e depois de auditoria; recibos incertos não são sucesso. Colisões de nomes no registo herdado recusadas; revalidação após auditoria de despacho cognitivo/herdado, painel e Bridge. Cinco regressões adicionais. A CI da revisão 9ec3a69 ainda não estava listada quando iniciada esta intervenção; validação cumulativa exigida. Não declarar universalidade nem certificar release. Sem publicação.


Continuação TK-02: fronteira MCP revalidada antes de transporte e cada pedido explícito, revogação independente durante obtenção de credencial não envia inicialização HTTP; marker e materialização de startup previnem reactivação por desaparecimento de store, escritores cooperativos serializados. Três regressões. Integration workflow_dispatch disponível como alternativa ao push. Revisões 9ec3a69 e 711c5ff sem runs listados no momento da consulta; esta revisão cumulativa requer CI real. Sem release.


Validação cumulativa de 9ec3a69/711c5ff/843f726 aprovada nos dois workflows do SHA final. Onze regressões novas passaram, Integration 248 PASS/0 FAIL/1 skip, Desktop instalado 1.0.0 e Guardian/MCP confirmados. Refixada pipeline de instalação limpa para o artefacto 16099154435, sem alterar runtime. Critérios de certificação integral ainda abertos; sem assinatura ou release.


Certificação operacional: instalação limpa do candidato 843f726 aprovada 47909288074. Cobertura dos 10 IDs de ficheiros por modo agora inclui gate herdado/diário real, falha de checkpoint e recusa sem efeito; dois ensaios de revogação durante recibo com ficheiro real. Consulta de estado de missões local alinhada entre Normal e Live, sem permitir Remote/update; perfil cognitivo preserva autorização. Sem crédito físico. CI e nova compilação pendentes; sem release.


Correcção imediata de a071249: quatro falhas em ambos workflows (47911560977/47911561155) originadas por criação prematura da raiz de journal na fixture, que activa fail-closed; corrigidos parent temporário + filho inexistente e asserts de bootstrap, limpeza de continuidade, leitura de resourceHash em vez de campo inexistente. Mantidos testes reais Normal/Live e revogação/negação; runtime de segurança inalterado. CI pendente.


404a3c4 aprovado nos workflows 47912777954/47912778112, 250 PASS/0 FAIL/1 SKIP, quatro regressões corrigidas confirmadas. Refixada instalação limpa independente ao artefacto 16103141735 (SHA e digest registados). Sem alterações runtime. Matriz permanece 17 parciais/2 bloqueados, nenhum cenário integralmente certificado; ensaios físicos 0/100 por modo. Sem assinatura/publicação.


## Certificação operacional — gate independente de instalação limpa

A revisão documental 4c2d45c confirmou a instalação limpa do candidato 404a3c4: [run 47916125764](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47916125764), job 146966375647, conclusão success. Logs de 7 de Dezembro de 2026 às 20:51:43 UTC confirmam os bytes exactos do instalador interno (SHA-256 51a25a764e8272564bab7191af7ef9e6fc53f3c2798b3c1b2c553880a15494b7), PE x64 1.0.0, manifesto Guardian e self-tests nativos Hands, Voice e Conversation. [Evidência 16103475405](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47916125764/artifacts/16103475405), digest ZIP 098940a41ccc65078e305c41b0d4ff59e50af2db2a9d777478db9d1b7a2077b6. Não é prova GUI, acústica, actualização assinada nem certificação física.

Próximo requisito executável seleccionado: alargar a paridade controlada do registo partilhado Normal/Live além dos dez IDs TXT, começando pelos documentos reais (032–039, 049–050, 094 e 099), com leitura independente, verificação de efeito e recusas de autorização/auditoria. Inspeccionar primeiro os handlers materializados a partir do upstream e respectivos contratos; não inferir esquemas ausentes nem creditar a campanha física. Manter TK-02/TK-04 abertos, 17 cenários parciais e 2 bloqueados, 0/100 tentativas físicas documentadas por modo. Este checkpoint é documental; nenhuma nova implementação, recompilação, assinatura ou release. O gate de instalação limpa aplica-se somente aos bytes 404a3c4.

Correcção de engenharia TK-02 / certificação operacional: o motor de missões revalida cancelamento e autorização após o recibo durável de admissão, antes de qualquer handler, e após o recibo final antes de persistir sucesso. Um efeito já realizado com revogação no recibo fica incerto e a recuperação apenas verifica; não volta a executar. Quatro regressões com ficheiros e diário real (revogação/cancelamento no início e no fim). CI pendente; não altera gates de aceitação, não assina nem publica. Não creditar testes físicos.

Auto-Heal: manutenção local de contratos previamente autorizados passa a default-on (opt-out explícito e configuração inválida bloqueiam); diagnóstico observado no registo partilhado expõe configuração, estado, sandbox, autorização e último tick sem afirmar reparação geral. Activação isolada conserva cópia de recuperação exacta do digest; sem rollback válido, recuperação exige prova integral independente e AppContainer antes de repor os mesmos bytes aprovados, preserva primeira evidência de corrupção e não activa programa diferente. Reutilização de training só se reproduzir exactamente digest aprovado. Três testes dirigidos adicionados. CI pendente. Código geral, geração/reparação autónoma fora da linguagem restrita e aceitação física continuam abertos; nenhuma assinatura ou release.

Prova Windows adicional: ensaio de corrupção real da primeira versão, sem rollback anterior, exige AppContainer real, bloqueia recuperação quando o helper está indisponível, confirma os bytes/digest e o ledger originais, preserva evidência e verifica orçamento persistente. Não é prova de reparação de código geral. CI pendente; sem release.

486a7eb: Integration 47921812348, AppContainer 47921812349 e Windows Candidate 47921812406 aprovados; logs do AppContainer confirmam primeira versão recuperada. Nova intervenção: detectada incompatibilidade do evento exact_recovery com catálogo real de auditoria, corrigida para manutenção/recibo aceite e teste com diário persistente. Contratos de treino host-owned podem autorizar regeneração local explícita (autoRepair=true) quando versão activa, cópia e eventual rollback não são recuperáveis. Novo candidato gerado sem consultar testes reservados, verificado integralmente e em AppContainer; mantém bytes danificados, recusa candidato pendente e recuperação se versão válida disponível, controla geração do ledger e autorização antes de activar. Novos testes de ledger, diário, revogação e AppContainer real; CI pendente. Ainda não é reparação geral de JavaScript/host, nem demonstração física Desktop, nem versão final. Sem assinatura/publicação.

1f0ae4d: prova AppContainer 47929825242 confirmou regeneração de novo digest com ambos ficheiros corrompidos; Windows Candidate 47929825095 aprovado. Integration 47929825148 falhou no teste real de catálogo de aplicação inexistente (timeout directo 8s; null != 1). Correcção eleva prazo directo limitado a 20s, sem repetição de efeito incerto ou fallback em timeout; mantém teste real original e adiciona regressão. Auto-Heal: diagnóstico de causas delimitadas e consulta local independente do modelo Normal/Live escrito, sem expor texto de excepções e sem iniciar manutenção pelo pedido de estado. CI pendente. Reparação geral e certificação física ainda abertas. Sem release.

49e1d4c: três workflows aprovados (47933512587, 47933512645, 47933512761). Nova unidade Auto-Heal: módulos evolutivos JavaScript puros, contratos explicitamente provisionados pelo host (ALEC_JS_REPAIR_CONTRACTS_FILE), código separado do host e dos binários assinados. Worker fixo em AppContainer/Job com VM adicional e timeout por caso, sem execução de código no host; detecção/reprodução de falha, geração local limitada de alterações, treino separado de gate/trial, ticket de modelo autorizado, staging/versões/digest, activação persistente, recuperação/rollback, monitor default-on com orçamento persistente, mediação partilhada Normal/Live e diagnóstico de estado. Novos testes unitários e ensaio real Windows incluem correcção de lógica, execução, rollback e timeout. CI pendente. Não certifica reparação arbitrária do código principal, geração autónoma geral por fornecedor real, contratos físicos provisionados ou aceitação Desktop; não publica nem assina. A validação OS anterior referia-se à linguagem JSON e não é evidência deste novo percurso JavaScript.

72e9e18: Integration 47992698240, AppContainer 47992698257 e Windows Candidate 47992698419 aprovados; receipt real confirmou patch JavaScript e rollback após corrupção. Identificada lacuna do produto: contratos JS ausentes por defeito. Nova intervenção provisiona módulo build-owned de saúde das missões (agregados de checkpoints, sem metas, paths ou argumentos) sem configuração externa, integra consulta operacional no catálogo comum, compara cada resultado com referência independente do host, preserva contrato integrado face a configuração inválida/duplicada. Correcção de activação inicial: checkpoint inactivo durável antes de staging; falha de execução recebe recibo de incerteza. Testes de produção provisionada, privacidade, recuperação, staging e recibo; prova real AppContainer exigida. CI pendente; não constitui prova de reparação geral de todo o ALEC, certificação física nem autorização de assinatura/publicação.

1ad7520: AppContainer 47995652565 aprovado; Integration 47995652483 e Windows 47995652552 falharam no mesmo teste de registo extraído: provisionJavaScriptContracts ausente no scope da fixture. Corrigida injecção das dependências reais e ampliada cobertura Normal/Live para módulo mission_health. Brahma EVO main tree 3d04d907a54233e18d70e7aa0d904fe3fbcbc6f6: consultados actions/auto_heal_engine.py, core/skill_crucible.py, core/skill_forge.py e LICENSE (restrição de redistribuição). Implementação própria de patch cirúrgico com âncora única exacta, linha original e ticket de código reproduzido; sem copiar código Brahma, sem fuzzy match, sem acesso a paths ou alteração de Trust Kernel. Testes de rejeição de âncora, gate independente e AppContainer real. CI pendente. Reparação geral autónoma fora dos módulos elegíveis continua não demonstrada; sem assinatura ou release.

4b1879c: Integration 48001576154, AppContainer 48001576022, Windows 48001576068 aprovados. Nova unidade: notificações de corrupção/erro de execução priorizam manutenção existente sem reiniciar orçamento, sem repetir o pedido nem criar permissões; arranque do módulo integrado acorda monitor imediatamente. Divergência real do módulo mission_health face à referência independente gera contra-exemplo sanitizado em memória, com prova separada do treino, reprodução e regressão exigida antes de rollback/patch; dados não enviados a fornecedor. Testes de prioridade, orçamento, revogação, execução, contra-exemplo não abrangido pelos fixtures e prova real Windows. CI pendente. Não equivale a reparação arbitrária de todos os módulos do ALEC nem certificação física. Sem assinatura/publicação.


Auto-Heal — `a3c6fb4`: Integration 48004549017, AppContainer 48004549081 e Windows Candidate 48004549247 aprovados; log real confirmou rollback JavaScript por contra-exemplo fora dos testes fixos. Correcção dirigida nesta revisão: uma observação nova durante uma prova de saúde não pode ser apagada por resultado anterior; invalida a prova e conserva o contra-exemplo para manutenção seguinte. Regressão concorrente adicionada; CI desta revisão ainda não confirmada. Não amplia o âmbito de código elegível, não certifica reparação geral/Latitude nem fecha os 19 cenários da aceitação. Sem assinatura/publicação.

Auto-Heal — bloco integrado em curso, base c87c217: fallback para fonte build-owned originalmente aprovada quando a versão anterior do módulo de saúde está danificada ou ausente, condicionado a gate e contra-exemplo real em AppContainer; testes unitários e ensaio OS incluídos, bem como instruções Normal/Live no protocolo Latitude. CI desta revisão ainda não confirmada. Não habilita escrita no próprio repositório pelo runtime, não amplia a todos os componentes do host nem certifica aceitação física. Nenhuma assinatura/publicação.


## Auto-Heal — bloco de expansão e candidato integrado

Base 42d2d88: Integration 48012886699, AppContainer 48012886546 e Windows Candidate 48012886877 aprovados. Nesta revisão, três módulos build-owned de funções puras operacionais (mission_health, cognitive_health e skill_health) são provisionados sem configuração externa. As consultas são partilhadas Normal/Live e sem argumentos escolhidos pelo modelo; cada entrada é reduzida a estados e contagens e cada resultado é comparado com referência host independente. Divergência observada associa contra-exemplo ao digest, prioriza manutenção autorizada e exige prova reservada e real antes de rollback; fallback de original aprovado cobre os três módulos, preservando evidência da primária/cópia de recuperação. Incluídas regressões de ambos os novos módulos e aceitação real AppContainer; CI ainda pendente. Não foi alterado o Trust Kernel, políticas, binários assinados nem mecanismo de escrita GitHub. A reparação arbitrária de todo o host e aceitação física continuam fora da prova. Sem assinatura ou publicação.


f31f597: AppContainer 48025265845 aprovado; Integration 48025265929 e Windows Candidate 48025265798 falharam pela mesma recusa trust_cognitive_unclassified_action (consulta cognitive_health). O catálogo fixo de mediação passa a incluir exclusivamente cognitive_health e skill_health, mantendo autorização, dispatch, auditoria e validação específicos; regressão cobre recusa e acção desconhecida. Nenhum critério removido. Nova CI pendente; o candidato anterior não produziu instalador.


3b66ccd: Integration 48028560437 aprovado; Windows Candidate 48028560397 compilou NSIS e passou os ensaios sidecar/instalação, mas o ensaio Guardian instalado falhou na contagem exacta de recibos (7 em vez de 6). O monitor Auto-Heal por defeito pode intercalar auditoria independente. O processo descartável do ensaio Guardian passa a desactivar somente esse monitor através da opção existente; preserva as contagens exactas, hashes, correlação, revogação e recusa sem Guardian. Nenhuma alteração ao produto, ao Trust Kernel, aos critérios de segurança ou ao monitor ligado por defeito. AppContainer 48025265845 já aprovou a aceitação Auto-Heal. Nova CI pendente; sem assinatura/publicação e sem alegar instalador disponível.


Aceitação física 3b185ab: utilizador reportou cognitive_health inactivo e timeout do estado Auto-Heal. Identificada fila de inicialização que só acordava o primeiro contrato; os demais dependiam do intervalo de 90s. Corrigido encadeamento limitado dos pedidos já em fila, com serialização e orçamento intactos; consulta de saúde pendente prioriza o próprio módulo sem inventar resultados. Estado expõe por módulo inicialização/revogação/digest, com uma verificação de segurança e integridade antes e depois da leitura síncrona; sem cache entre chamadas ou redução das verificações de execução. Possível causa de latência reduzida, causa concreta do timeout físico por confirmar. Testes de fila e estado acrescentados; CI pendente. Sem release.


Auto-Heal b592c58: AppContainer 48044766531 aprovado; Integration 48044766457 e Windows Candidate 48044766295 falharam na mesma asserção de estado pós-activação: a fixture Normal reutilizou o AbortSignal da consulta inicial, e o registo correctamente recusou repeated_operation no mesmo objectivo. Mantida a protecção de deduplicação e acrescentada asserção explícita da recusa; a nova consulta usa um sinal de objectivo independente, preservando todas as asserções de módulos activos e digest. Correcção exclusivamente de teste e documentação; CI da nova revisão pendente. Timeout físico ainda não confirmado; sem release.


Auto-Heal 90e0ea4: Integration 48049880006 e Windows Candidate 48049879839 aprovados; teste físico reportou E20 nas seis consultas. Defeito de contrato confirmado independentemente: formatter local rejeitava scope integrado e confundia monitor JS com contador JSON. Corrigida compatibilidade, validação de estados/contagens/digests e gates, indicação dos três módulos integrados e integridade Sandbox, aliases exactos de leitura; teste de formatter e prova ligada aos snapshots reais do registo partilhado. E20 genérico ainda não atribuído a esta causa; necessário log local antes de certificar. Sem alteração da autorização, Sandbox, reparação ou deduplicação. CI pendente, sem release.


Auto-Heal / E20 físico: logs do Latitude de 8 Dezembro confirmam TypeError reading map em toolResultPreview durante executeSingleToolCall. Registo cognitivo devolve recibos estruturados sem content, incompatíveis com o protocolo do motor de conversação Normal. Adicionado adaptador exclusivo à lista entregue ao Agent, preservando strings, envelopes multimodais, recibos de erro, cancelamento e autorização; registo partilhado, Live directo, MCP e missões mantêm resultados nativos. Testes de contrato e conversão de resultados reais dos quatro diagnósticos acrescentados. Integration 48055501476 falhou separadamente no teste de catálogo de browser Windows (timeout/ausência exacta ainda não confirmada). Logs físicos também mostram falha de inicialização do microfone COM 0x80010106, não corrigida nesta intervenção. CI pendente; sem release.


8 Dezembro — candidato ae49ca2: CI Integration 48056526034 e Windows 48056525989 passaram; consulta física já devolve estado, mas budget persistente demonstra 3/3 tentativas falhadas e suspensão de cada módulo, antes da revisão. Motivo original não conservado nos logs. Correcção de observabilidade: expor orçamento em leitura, distinguir suspensão/cooldown de inicialização, registar código classificado de falha, ligar diagnóstico nativo da Sandbox ao logger instalado. Não alterar/rearmar orçamento, permissões, auditoria, isolamento ou código dos módulos. A causa inicial e recuperação dos módulos continuam por demonstrar; CI pendente, sem release.


8 Dezembro — confirmação física: UAC desactivado (EnableLUA=0) causava elevação automática; conta standard ALEC_Test obteve EXIT CODE 0 e resultado 2 sob AppContainer. Após UAC restaurado, conta principal confirmou diagnose healthy e repair healthy dos três módulos com digests; utilizador confirmou consultas após reinício. Revisão 7311187 passou Integration 48065460850, Windows 48065460868 e AppContainer 48065460925. Rearmamento do orçamento persistente exclusivamente por aprovação local de repair e nova prova independente do ID, mantendo histórico de auditoria e suspensão em falha. Testes de recusa, revogação, reinício, glue e AppContainer real acrescentados; nova CI e prova física pendentes. Sem reset silencioso ou release. Reparação geral de código não certificada.


8 Dezembro — revisão 643a640: três workflows concluídos com sucesso (48087059231, 48087058862, 48087058824). Utilizador decidiu não instalar candidato intermédio. Certificação seguinte fortalece aceitação real AppContainer: o scheduler, não a chamada directa de maintain/tick, deve gerar e activar patch JS de lógica, detectar corrupção periódica e fazer rollback, recuperar mission_health/cognitive_health/skill_health por notificações reais de divergência com intervalo de monitor superior ao prazo do teste (sem pedido manual). Evidência limitada de recuperação (método, digest, isolamento e razão conhecida) exposta no monitor após commit do orçamento. Novos testes ainda dependem de CI; instalação final e validação física Normal/Live pendentes; não demonstra reparação geral de todo o runtime nem do próprio motor de reparação. Sem release.


8 Dezembro — 7aec46b aprovado nos três workflows 48095907397/48095907491/48095907382. Log de AppContainer confirma scheduler real, patch JS, rollback e três módulos recuperados sem chamada directa. General Self-Healing Engine, expansão inicial: quarto módulo build-owned provider_error_policy, classificação de erros reais Live com entrada exclusivamente de categorias/códigos autorizados; comparação independente com classificador de confiança, encaminhamento de divergência para monitor, rollback verificado e evidência de isolamento. Integração Live em shadow, não bloqueia encerramento nem repete pedido remoto, uma observação por 30s no máximo; classificador fixo permanece autoridade. Testes de privacidade, erro fora de fixtures, rollback automático real e integração do quarto módulo acrescentados. Não autoriza modificar núcleo, Trust Kernel, ficheiros de instalação ou repositório próprio. Reparação geral de código e validação física ainda pendentes. Sem release.


8 Dezembro — fixed-probe 48102933027: prova nativa de token/Job Object/ACL/rede/processos PASS; integração seguinte interrompida ao atingir o limite agregado de 240s (timestamps 16:12:56–16:16:56 UTC), erro de limpeza host-canary.txt ocultou a excepção original. Revisão do harness: prazo agregado 420s, job 12min, limites individuais de segurança intactos; preservar stdout/stderr e causa primária, terminar processo antes de limpeza, retentar exclusivamente remoção do directório efémero sem alterar ACLs; exigir explicitamente receipts de scheduler autónomo e recuperação da política Live. Nova CI pendente. Integração 48103000758 passou; sem release.


8 Dezembro — foco exclusivo General Self-Healing Engine. Revisão a8d378b fixed-probe 48104914077 PASS, anterior 347385f integration 48103000758 e Windows 48103000799 PASS. Novo bloco: recuperação nativa pré-arranque independente do sidecar, cópias exactas de sete componentes (Node, bundle sidekick com motor de ferramentas/Live/Auto-Heal, voice, hands e três componentes sandbox) referenciadas por SHA-256 compilado no EXE; directórios fixos, cópias verificadas, staging exclusivo e substituição atómica por componente, evidência limitada, sem executar código não verificado, sem privilégios adicionais. Testes Rust e teste de instalador em cópia descartável com sete falhas, revalidação e backup adulterado. Não é geração arbitrária de código para o núcleo, não repara bugs sem referência/contrato, nem o EXE nativo, dados/serviços externos ou DLLs. Nova CI/instalador e prova física pendentes. Sem publicar release.


## Persistent Memory Engine — conversation recall, 13 December 2026

Base f6711c9: bounded Portuguese lexical and relative-date recall. Added read-only lookup of existing session JSON files, bounded by file count and byte budget, with separate audited opt-in for sharing excerpts in Live, existing cloud-consent gate, cancellation/revocation checks, no duplicated store, no release. Ten Node tests passed locally on Linux using actual temporary session files (not the installed Windows profile). Generated-source and Windows CI, Gemini acoustic acceptance, Normal-mode automatic retrieval, per-turn timestamps, folded archives, semantic/associative retrieval and consolidation remain pending. No change to original acceptance criteria. The feature does not claim to remember every conversation or bypass cloud consent.

### Persistent Memory Engine — shared recall and expanded lexical concepts

Base 8442b09: 14/14 directed Node tests passed on Linux (four files matched uploaded Git blob hashes). Added deterministic Portuguese/English concept aliases and additional relative dates, plus a bounded Normal context adapter with separately audited opt-in. Runtime integration is source-only pending generation, Windows CI and installed-provider acceptance. Existing Live permission does not authorize Normal. Full semantic embeddings, associative memory, automatic durable learning, folded archives and per-turn temporal provenance are pending. No release, no change to the installed profile.

### Persistent Memory Engine — automatic local proposals

Base 2b5172e: conservative automatic detection of direct user preferences and project statements, local opt-in independent of cloud consent, existing review-first memory store and provenance, duplicate/disabled-memory preservation, hooks in Normal and Live. Five new Node tests passed in isolation on Linux with an injected memory-store double; uploaded module and test blobs match local hashes. Corrected dynamic test imports in the generated runtime test layout. Windows CI, full generated-runtime validation, real-store learning acceptance, complete semantic/associative memory and intelligent consolidation remain pending. Automatic detection is intentionally limited and new proposals require review before becoming approved semantic facts; no release or installed-profile changes.

### Persistent Memory Engine — bounded associative recall

Base b49e597: added deterministic one-hop related-conversation retrieval with at least two distinctive co-occurring terms, direct evidence ranked first, no recursive expansion, temporal boundaries unchanged, and indirect evidence explicitly labelled. Node v22.16.0: 14/14 tests passed locally on Linux (8 existing recall tests + 6 new association and integration tests), including secret filtering, date isolation, and output bounds. Module/test blob hashes match tested local files. Runtime packaging and Normal adapter metadata updated; Windows CI and real Gemini Live acceptance remain pending. This is limited associative retrieval, not general semantic embeddings or intelligent consolidation. No release or installed-profile changes.

### Persistent Memory Engine — evidence consolidation and optional local embeddings

Base 46bdcfb: exact repeated conversation evidence is consolidated at retrieval, distinct session counts and bounded provenance preserved, contradictory or changed statements kept separately, original files untouched. Added opt-in OpenAI-compatible embeddings on 127.0.0.1 only (`ALEC_MEMORY_EMBEDDING_MODEL`, optional `ALEC_MEMORY_EMBEDDING_PORT`, default 9931); bounded batch of 24 candidates, 3.5s request timeout, no redirects, consent/revocation checks and lexical/associative fallback. Similarity is explicitly labelled as evidence of a possible relation, not a fact. 21 pure-JavaScript test cases passed in the isolated execution environment using a test harness; three separate Node v22.16.0 embedding adapter tests passed with controlled responses and exact Git blob hashes. These tests do not prove a real embedding model, actual provider behaviour, Windows runtime or semantic quality. Real model provisioning and benchmark, durable consolidation beyond exact duplicates, per-turn dates, archived-session retrieval, automatic Live recall reliability, and complete Windows/acoustic acceptance remain pending. No release or installed-profile changes.

### Memory acceptance checkpoint

Commit cfeb0e4: GitHub integration run 49092630513 and Windows x64 candidate run 49092630505 completed successfully; internal artifact 16668347108 (103504695 bytes). Added E5 prefix correction, real-model acceptance workflow (pinned multilingual-e5-small, synthetic Portuguese/English examples, real loopback adapter), and separate-process session recovery test. New workflow results not yet known. No personal data used; installed Windows/Gemini Live acceptance remains pending, no release published.

### Real memory acceptance diagnostic

Run 49095632812 downloaded the pinned E5 model and successfully completed four HTTP requests; three ranking cases passed, but the deployment question ranked an unrelated soup recipe first. Semantic acceptance failed; the previous fail-fast assertion prevented the independent fresh-process recall test from running. Preserve all original queries and threshold; report all candidate similarities and pass/fail results before asserting the semantic gate, so persistence can be tested independently. This diagnostic-only change does not modify runtime or the Windows installer. Integration 49095632679 passed; Windows 49095632709 still running at observation. No release.

### Hybrid semantic retrieval correction

Diagnostic run 49096128346: fresh-process persisted conversation recall and denial/revocation passed. Real E5 passed 3/4 original cases (0.850, 0.819, 0.820); software deployment query returned unrelated soup at cosine 0.840. Add conservative bilingual software-release concept enrichment and reject candidates without that concept for explicit release queries; preserve 0.80 cosine threshold, original evidence text, and all four acceptance cases. This targeted rule can reduce recall on unusual wording; no general semantic-accuracy claim. Node v22.16.0 local adapter tests: 7/7 pass, including 3 new regression tests with controlled vectors and original loopback test. Real-model CI and fresh Windows build required for new commit. Actual Gemini Live on user's Windows still pending. No release published.


### Physical Live memory failure — 13 December 2026

The user's acoustic test returned cloud-disabled refusals for both recall and explicit local saving. Confirmed two code defects: the recall policy was gated by global cloud context and the direct Live tool did not expose an explicit local write. e08e567 added a separate, local-panel-approved recall disclosure scope and transcript-derived pending local memory saving; no automatic opt-in, no cloud setting change, no model-supplied fact or automatic review. Windows build 49100677046 failed at the pinned 0.8.5 patch before tests because inherited transport sources were changed. This correction restores both inherited transport files byte-for-byte to 26311c3 and applies the transport changes after pinned verification in the 1.0.0 transformer. New generated-runtime fixture covers actual local files, reopen, no cloud, independent Live/Normal consent, denial and revocation; CI and physical Gemini Live acceptance still pending. Gemini requires explicitly authorized relevant excerpts to answer from past memory; global context remains off. No release.
