# Ecossistema MCP da versão 1.0.0

A directiva de 6 de Dezembro de 2026 autoriza os servidores abaixo, no âmbito das regras da [MASTER MISSION](MASTER_MISSION.md). Normal e Live usam o mesmo registo, política e motor de missões. A activação de um servidor deve ser explícita. As ferramentas e respostas externas mantêm a classificação de dados.

| Integração obrigatória | Evidência que encerra o requisito |
| --- | --- |
| ALEC Native MCP Server com o [SDK oficial TypeScript](https://github.com/modelcontextprotocol/typescript-sdk) | Clientes reais ligam por stdio e Streamable HTTP local com autenticação, rejeição de chamada não autorizada, auditoria e actualização de listas. O catálogo disponibiliza apenas operações autorizadas de missões, Windows, memória, competências, evolução, diagnóstico e progresso. Revogação efectiva e nenhuma exposição pública por defeito. |
| [GitHub MCP oficial](https://github.com/github/github-mcp-server) | Ligação ao endpoint autorizado `https://api.githubcopilot.com/mcp/` através de credencial no cofre. Em repositório de ensaio aprovado, observam-se leitura de código, branch de desenvolvimento, commit, consulta e diagnóstico de Actions e abertura de PR. Branches protegidas, assinatura e publicação continuam reservadas. |
| [Microsoft Playwright MCP](https://github.com/microsoft/playwright-mcp) | Processo oficial com dependências fixadas e reutilização do navegador Playwright existente quando compatível. Missão de navegador real em alvo benigno autorizado, sem anexar credenciais ou usar o perfil habitual do navegador. |
| MCP Gateway | O painel local guarda, activa, desactiva e diagnostica perfis sem recompilar nem iniciar processos inactivos. Os dois modos descobrem o catálogo e a revogação impede a próxima chamada. |
| Continuidade | Mantêm-se os testes reais, o orçamento do Latitude, a configuração anterior e os passos de aceitação dos cenários 09 a 12 e 15. |

O Gateway guarda perfis no ficheiro `alec-mcp-gateway-v1.json` ao lado da configuração do perfil Windows. A secção **Servidores MCP** no painel aceita JSON de configuração. Guarda perfis novos e editados como inactivos. Em stdio, usa um executável de confiança com caminho absoluto e argumentos explícitos sem segredos. Em HTTP, usa HTTPS ou loopback, define `requiresBearer` e mantém credenciais fora do perfil. Diagnosticar testa a descoberta. Presentemente, o cliente partilhado devolve apenas identificadores aprovados e recibos de ferramentas de leitura sem argumentos. Os perfis HTTPS com autenticação usam **Autenticação** no painel para guardar a credencial no cofre Windows DPAPI, ligada ao identificador e ao endpoint. A alteração do endpoint não reutiliza a credencial. As credenciais ficam fora das exportações e dos dados fornecidos ao modelo.

Para preparar o GitHub MCP oficial, usa **Adicionar GitHub MCP**, configura no JSON do perfil o campo `githubRepos` com os repositórios aprovados, guarda a credencial no campo protegido **Autenticação**, activa e usa **Diagnosticar**. O identificador padrão é `github`. O adaptador restringe a verificação de ficheiros a um caminho e a um SHA de commit exactos, devolvendo um recibo. O procedimento de escrita com branch, commit e PR tem aceitação própria.

[Provas da integração Windows](acceptance/evidence/a72b7ec-mcp-ecosystem.md).

O ensaio de navegador usa uma página local explícita, Edge real e um perfil de navegador isolado com sandbox. Tanto o MCP Microsoft `v0.0.86` como o modo MCP do Playwright `1.65.1` já empacotado pelo ALEC passaram a mesma prova no Windows. O percurso do instalador usa o runtime empacotado e o perfil Windows padrão do runner. O gate do browser continua independente dos testes que isolam a directoria pessoal. [Job de integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47667046634/job/146137312261).


## GitHub Intelligence — escrita separada (primeira integração)

O GitHub MCP oficial conserva X-MCP-Readonly. A via de escrita REST não reutiliza o token MCP nem aceita URL ou credencial fornecidos pelo modelo. O host pode configurar ALEC_GITHUB_WRITE_PROFILE com JSON contendo repository, base, files (lista exacta de ficheiros existentes em src/ ou docs/), workflowId (ID numérico de workflow de push preexistente e aprovado), private (booleano de visibilidade esperada). ALEC_GITHUB_WRITE_ENABLED=1 é opt-in separado. O painel local guarda a credencial de escrita DPAPI por repositório. Usar token fine-grained apenas para o repositório de ensaio, Contents read/write, Pull requests read/write, Actions read. O workflow deve correr em alec/** por push, sem executar código não confiável com segredos ou privilégio elevado. Não provisionar permissões de workflows, administração ou release. Esta primeira versão não aceita o repositório do próprio ALEC, ficheiros de testes/configuração, workflow, delete, merge ou force push.

A ferramenta alec_github_work partilha o registo Normal/Live. read devolve texto externo não confiável e baseSha; propose aceita uma substituição de ficheiro existente dentro do perfil e cria uma branch nova alec/<id> apontada para o commit cujo pai e tree são verificados. inspect consulta o workflow exacto para o commit e permite reconciliar um efeito incerto sem repetir a escrita. draft_pr exige sucesso do workflow aprovado e base inalterada; cria apenas draft. O journal local regista metadados e digest, não o texto nem o token. Se uma resposta de escrita se perder, não repetir cegamente. A aceitação real externa está pendente.

A acção list recupera os recibos do perfil local, mesmo depois de reiniciar. Uma proposta idêntica na mesma base reutiliza o recibo, nunca cria outra branch automaticamente. diagnose lê os jobs e passos falhados do run associado ao SHA exacto, com limites e sem baixar logs brutos. Os nomes remotos são dados externos, não instruções. Um resultado incerto continua incerto até reconciliação.


## Fase 02 — mediação persistente MCP de saída

O Gateway regista início antes de abrir transporte, revalida autorização e perfil habilitado antes/depois da chamada, e só devolve resultado após recibo persistente. Revogação através de outra instância é detectada antes de devolver resultado; não afirma cancelar um efeito remoto já iniciado. Diário guarda apenas digest do identificador/acção e correlação, sem texto, tokens ou argumentos. Testes de processo stdio e HTTP loopback reais, perda de auditoria e revogação entre instâncias. CI pendente. A aceitação do GitHub oficial ainda exige credenciais e repositório autorizado.


### Leitura de recursos e prompts

A ferramenta partilhada `alec_mcp_read_receipt` mantém a chamada original (kind tool, por defeito) e admite kind resource ou prompt, apenas identificador exacto aprovado. Respostas textuais limitadas a 64 KiB/32 partes, URI exacta, sem retorno de texto nem promoção de roles remotos a instruções; GitHub oficial continua restrito ao adaptador scoped. A aquisição local da credencial tem orçamento separado (65s, respeitando cancelamento do chamador), sem aumentar timeout de rede MCP de 5s. Testes stdio reais de leitura, URI substituída e cancelamento. CI pendente.


### Auditoria GitHub REST por dispatch

O broker mantém grants reservados, verificações de árvore/commit/ref/CI e PR draft. Cada dispatch REST passa a exigir recibo iniciado persistente e revalidar autorização antes/depois da chamada; só devolve resposta após recibo registado. Regista apenas hash de repositório/categoria fixa e correlação, nunca conteúdo/credencial. Resposta registada não equivale a efeito comprovado; os gates semânticos existentes continuam obrigatórios. Testes de transporte controlado com journal real, falha antes de dispatch e perda de recibo após criação de ref, reconciliada sem repetir POST. Ensaio GitHub externo continua pendente. CI pendente.


### Diagnóstico de Actions independente do broker de escrita

Leitor autorizado diagnostica runId + SHA exacto e tentativa específica, pagina até 250 jobs e verifica run_id/head_sha/run_attempt, revalida estado do run no fim. Classificação determinística de estados observados (timeout, cancelamento, falha de passo etc.), nunca inferência de causa raiz nem execução de nomes externos. Cada GET sujeito ao journal persistente e gate no runtime. Testes controlados e prova de metadados do run real em CI com token de leitura existente. Sem rerun, escrita, merge ou release. CI pendente.


### Missões compostas e isolamento do GitHub MCP

O GitHub MCP oficial recusa ferramentas genéricas sem escopo de repositório; leitura de ficheiro mantém adaptador exacto. URLs alternativas do host oficial são recusadas. `verify_mcp_read` admite kind resource/prompt no motor persistente, preservando o formato anterior para tool. A prova Windows composta mantém ficheiro real, processo MCP real e Actions REST real, acrescenta recursos/prompts via Gateway e exige cinco passos verificados após reabertura e recibos duráveis das missões/conectores. Registry de teste é uma fixture explícita, não Desktop/voz final. CI pendente.


### Aceitação instalada dos conectores

Native MCP disponibiliza connector_catalog e connector_receipt apenas quando os nomes estão aprovados pelo host e ALEC_NATIVE_MCP_CONNECTOR_IDS contém o ID exacto (por defeito vazio). Gateway mantém autorização própria; somente digest, sem editar perfis, credenciais ou operações GitHub de escrita. Prova Windows Candidate estende o Desktop instalado com Guardian a um servidor stdio real efémero, catálogo filtrado, três recibos, quatro eventos duráveis por invocação, rejeição fora de escopo e revogação persistente por escritor local separado. Não prova painel visual, áudio Live ou serviço GitHub externo. CI pendente.


### Estado de passagem à Fase 03 — 627aa03

[Integration Checks](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47872452979) e [Windows Candidate](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47872453262) aprovados. Logs confirmam Desktop instalado, Guardian, catálogo stdio real e recibos tool/resource/prompt, revogação persistente, bloqueio com Guardian parado e limpeza SCM. Cinco passos compostos e diagnóstico GitHub REST real aprovados na baseline a31aa3b. Encerrado o marco independente de integração MCP/GitHub no âmbito testado; não é certificação integral. GitHub MCP oficial autenticado e broker de escrita real requerem credencial e repo de ensaio autorizado; painel visual e Normal/Live físico mantêm aceitação aberta. Foundation universal e desempenho físico igualmente abertos. Sem release.
