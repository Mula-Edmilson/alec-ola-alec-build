# Fronteiras de confiança da integração 1.0

A [MASTER MISSION](MASTER_MISSION.md) define as regras R1 a R9. A [matriz](../ALEC-REQUIREMENTS-MATRIX.md) regista os gates de aceitação.

| Fronteira | Ameaça | Controlo existente e evidência | Trabalho de aceitação |
| --- | --- | --- | --- |
| Processo evolutivo → host | Código gerado acede a ficheiros, rede, credenciais ou cria processos descendentes. | As propostas são armazenadas em quarentena como dados do manifesto. | Isolamento efectivo do sistema operativo, broker, testes negativos e limites de recursos. |
| Processo evolutivo → Trust Kernel | Alteração da política, evidência, auditoria ou referência para auto-aprovação. | As regras reservam a alteração ao processo humano autorizado. | Referência protegida, verificação independente, auditoria append-only e bloqueio de activação comprovados. |
| MCP → planeador | Descrições ou saídas remotas tentam instruir o agente. | A descoberta devolve identificadores aprovados. A etapa de missão guarda recibo textual em SHA-256, servidor e ferramenta. | Ensaios de injecção ponta a ponta com o servidor autorizado e credenciais protegidas no Desktop. |
| ALEC → GitHub | Operação cruza o âmbito de repositório ou usa credencial privilegiada. | GET com destino fixo e âmbito explícito. A CI confirmou a recusa fora da lista. | Credencial de âmbito mínimo, branches autorizadas, PR auditável e protecção de branches no ensaio de escrita. |
| Checkpoint → processo relançado | Retoma repete efeito ou ignora suspensão. | Gravação de estados e suspensão por omissão perante registo ilegível. Teste Windows com escrita efectiva e reinício do motor. | Reinício integral do Desktop, observação independente do efeito e recuperação da versão anterior. |
| Canal de distribuição → Desktop | Binário, manifesto e assinatura divergem, ou uma versão parcial é activada. | A 0.8.5 assinada permanece a referência de migração. | Assinatura original autorizada, comparações dos bytes e migração real entre versões. |

[Provas da integração Windows `039abd9`](acceptance/evidence/039abd9-windows.md).


## Auditoria de segurança — revisão a6eb622 (2026-12-07)

A aprovação de uma pipeline não demonstra a certificação do Trust Kernel. Esta revisão distingue controlos positivos de lacunas observadas no código. As alterações de raiz de confiança requerem aprovação humana (R4); nenhuma política, sandbox ou verificador de produção foi alterado por esta auditoria.

| ID | Gravidade / estado | Observação concreta | Correcção proposta / aceitação independente |
| --- | --- | --- | --- |
| TK-01 | Crítica · aberta | `alecTransformSkills` escolhe o adaptador AppContainer a partir do basename de `process.execPath`; em caso de nome diferente, passa null ao store, que disponibiliza o modo restrito local. Não é prova de escape de código arbitrário. | Eliminar fallback de produção para execução local, separar explicitamente laboratório e produto no build, validar helper/recibo e bloquear ausência, rename ou configuração inconsistente. Testar binário renomeado, helper ausente e instalação standard. |
| TK-02 | Crítica · aberta | `createTrust` é usado no Learn e agentes supervisionados, mas o registo 1.0 usa também `alecMissionAuthorized` (Windows, origem local, allowActions, ausência de update) e guards próprios. Não há prova de mediação universal por grants específicos; a permissão normal ampla não equivale a grant evolutivo. | Inventariar cada entrada Normal/Live/MCP/maintenance, vincular capacidades e origem autenticada a recurso exacto, confirmar actos reservados. Preservar a política de uso normal, testar revogação antes/depois de awaits e sem grant. |
| TK-03 | Crítica · aberta | Hashes de versões e checksums do ledger protegem integridade local acidental, não existe prova de referência assinada externa de todo o Trust Kernel verificada no arranque e pré-activação. | Manifesto de integridade emitido pela engenharia, verificador e referência fora do alcance do runtime evolutivo, recusa de alteração e alerta local. Testar adulteração real sem regenerar referência. Não confundir assinatura do updater com esta prova. |
| TK-04 | Alta · aberta | O buffer Trust tem apenas 100 entradas em memória; os novos componentes usam logLine. Não está provado log append-only persistente com integridade e raiz protegida. | Journal com limite/rotação autenticada, verificação independente e falha fechada em operações evolutivas quando auditoria indisponível. Testar truncamento, corrupção e reinício. |
| TK-05 | Alta · parcial | A suspensão de despacho impede transformações e o broker GitHub; o endpoint MCP consulta autorização local e lista explícita, mas a suspensão não faz parte do guard geral de todos os seus reads. Gateway revoga configuração e aborta chamadas; autorização geral não está uniformemente ligada a abort in-flight. | Especificar kill switch para autonomia e efeitos já iniciados, reavaliar em cada fronteira e separar leitura autorizada de despacho. Testar operações em curso, efeito incerto e persistência. |
| TK-06 | Alta · parcial | Descoberta MCP entrega só IDs aprovados e receipts hash, não instruções. readTool e snapshots podem transportar texto externo; a mera etiqueta external_data não prova resistência do modelo à injecção. | Prova end-to-end Normal/Live com servidor autorizado adversarial, credenciais sintéticas, ferramenta não aprovada e ausência de efeitos. Novos testes de transporte nesta revisão são necessários mas insuficientes. |
| TK-07 | Alta · parcial | GitHub broker fixa repositório, nova branch, tree e CI; permite source executável dentro de caminhos aprovados, pelo que workflow push do repositório deve ser isolado, sem secrets, privilégios ou runners privilegiados. Sucesso de CI não prova ausência de efeitos fora do repositório. | Repositório de ensaio com workflow auditado e token fine-grained, sem segredos em jobs que executam código proposto, verificação real de branch, commit e PR. Sem self-write ou merge. |
| TK-08 | Alta · parcial | DPAPI CurrentUser protege em repouso e associa endpoint/ID; outro processo do mesmo utilizador com acesso e contexto suficiente não é excluído por DPAPI isoladamente. Stdio MCP é um processo host autorizado, não sandbox de código externo. | Confirmar ACL e ameaça de mesmo utilizador, provenance do executável stdio, segredo nunca em prompts/logs, prova standard-user e revogação de credencial; manter proibição de executar servidores arbitrários não autorizados. |
| TK-09 | Alta · parcial | AppContainer real, zero capabilities, Job Object, limites de CPU/memória/processo e canários estão provados para DSL restrita. Não são sandbox de código geral nem protecção de processos do próprio host. | Preservar a fronteira actual; não activar código geral até prova independente equivalente de isolamento, broker e rollback. |

**Evidências reconciliadas:** [Sandbox e activação interrompida](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47761814369), [integração 131 aprovados, um omitido](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47761814363), [Desktop instalado e recuperação durável](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47761814553). Os novos testes verificam catálogo adversarial, resultado etiquetado e hash, tentativa de ferramenta não aprovada, redireccionamento HTTP, revogação durante credencial e durante leitura MCP, e recusa GitHub antes de rede. Nenhum testa decisão de fornecedor real. Não atribuir aprovação integral R1-R9; as correcções reservadas continuam propostas.

## Hardening autorizado — primeira intervenção

A autorização humana expressa permite alterações reservadas nesta branch de engenharia, não auto-modificação do produto. TK-01: a integração nunca selecciona sandbox null com base no nome do executável; exige adaptador e três hashes build-pinned. TK-03 parcial: hashes SHA-256 dos três recursos fixados no bundle antes de compilação; recusa ausência, alteração, falha de leitura e revalida antes/depois do worker, bloqueio latched e aviso no painel. Não é raiz assinada independente de todo o Trust Kernel, nem protege contra alteração simultânea do bundle ou ataques concorrentes no mesmo contexto Windows. TK-02 parcial: grants existentes createTrust usados para propostas/activação/revogação de transformação e escrita GitHub, escopo exacto de recurso/acção, origem local, confirmação mesmo com skipAllow, TTL 120 s, contexto assíncrono e revogação finally. A aprovação do candidato do modelo é separada da partilha de treino. Execução/observação continuam limitadas a contratos de host e manutenção opt-in; não é mediação universal. TK-05 parcial: suspensão de despacho retira todos os reads do endpoint MCP nativo, mantendo a verificação pós-resultado. O broker exige aprovação de escrita antes de credenciais e em cada pedido REST. Testes dirigidos usam adapter controlado e ficheiros reais, mantêm testes existentes, CI pendente. Nenhuma assinatura/publicação; faltam auditoria persistente protegida, raiz assinada completa, prova instalada standard e demais itens TK.

### Segunda intervenção — âncora nativa independente

O executável Rust do Desktop passa a conter o SHA-256 do Node distribuído e do bundle JavaScript completo, calculado no build.rs sobre as saídas finais de engenharia. `spawn_sidecar` verifica os dois ficheiros regulares em cada arranque/rearranque Windows antes de os executar, recusa reparse points nos ficheiros finais e apresenta erro na bandeja. A referência de Sandbox incorporada no bundle fica, assim, encadeada à referência compilada no host nativo. Teste Rust de conteúdo real alterado/ausente adicionado à build Windows. A instalação/arranque anterior continua obrigatório. Isto não é assinatura Authenticode nem referência externa de todo o sistema: o binário raiz ainda precisa de distribuição assinada, não protege a sua própria substituição, nem garante atomicidade contra um processo host concorrente ou valida a totalidade das dependências externas. O runtime evolutivo restrito não tem acesso de escrita à referência por contrato e isolamento existente, mas não foi provada uma ACL independente contra o próprio utilizador Windows. Mediação universal e auditoria append-only protegida permanecem abertas. Sem publicação.

## Persistent Security Audit — primeira intervenção

Base f086d5d: integração e build Windows aprovadas, guard Rust comprovado em teste real. Novo diário host-owned em Roamies/Data/alec-security-audit-v1, events.jsonl com sequência e cadeia SHA-256, checkpoint separado de count/last/bytes, fsync antes de actualizar checkpoint atomicamente. Bootstrap exclusivo; diretório parcialmente criado, alteração, truncamento, ausência de um dos ficheiros, writer externo observado, falha de disco ou limite bloqueiam evolução e broker de escrita. Sem reparação automática nem eliminação de evidência. O limite é 4096 eventos e 2 MiB; manutenção/exportação/rotação autenticada ainda não implementadas. Metadados fixos, hash do recurso e correlação, digest anterior/posterior quando disponível, sem argumentos ou segredos. Grants reservados gravam pedido/decisão/início/resultado; falha após efeito devolve estado não confirmado. Provas de sandbox gravadas antes/depois e eventos de activação/rollback e proposta GitHub integrados. Operações normais e leitura de estado continuam disponíveis. A suspensão global continua disponível no painel. Revogação de grant em memória ocorre mesmo se auditoria falhar. Se o diário estiver bloqueado, operações de transformação inclusive disable no tool são bloqueadas; usar suspensão de despacho. O armazenamento está separado da zona evolutiva; não é ACL independente do próprio utilizador Windows, nem HMAC/assinatura ou âncora externa: substituição coordenada de ambos os ficheiros/remoção completa após reinício e concorrência adversarial não são certificadas. O writer é único por processo Desktop, não há lock interprocesso. Testes usam ficheiros reais e adapter controlado; CI pendente. Ainda faltam journal de todas as ferramentas, rotação protegida, mediação universal, aceitação física e assinatura final.

A revisão de auditoria persistente 4826c24 passou as três pipelines Windows, integração e Sandbox. As limitações de âncora independente, concorrência, cobertura e rotação permanecem abertas; a aprovação de CI não fecha TK-04.


### Engineering Completion — exclusão mútua entre escritores

A exclusão mútua cobre bootstrap, leitura validada, append e checkpoint com um directório irmão criado atomicamente. Um segundo processo não entra enquanto o lock existe; um lock deixado por interrupção bloqueia operações auditadas até diagnóstico de engenharia. Não remover o lock automaticamente por idade ou PID. Antes de qualquer recuperação autorizada, encerrar todos os escritores, preservar os dois ficheiros e o lock, verificar a cadeia e o checkpoint e tratar qualquer divergência como incidente. O mecanismo protege contra concorrência cooperativa, não contra um processo malicioso do mesmo utilizador que possa apagar o lock ou substituir o armazenamento. Rotação autenticada e âncora independente continuam pendentes. Novos testes reais entre processos submetidos à CI.


### Engineering Completion — mediação adicional

As quatro acções recipe_activate, recipe_disable, mission_forget e quarantine_discard passam pelo broker reservado, com âmbito por ID, política local e confirmação explícita mesmo em autonomia total. A rota de restauro usa o mesmo grant de activação. O diário regista pedidos, decisões e resultados; falha de auditoria bloqueia o despacho. Os testes cobrem consentimento recusado e paridade do registo gerado. A suspensão de despacho também bloqueia estes actos reservados; não é revogação universal nem cobertura completa de todos os pontos de entrada.


### Engineering Completion — recibos de invocações MCP

O endpoint de produção exige auditoria persistente das chamadas autenticadas autorizadas (início e resultado), além de revalidar autorização antes do despacho e após leitura. Se o diário falhar, não devolve conteúdo e impede novos despachos. Não há persistência de argumentos, credenciais, resultados ou pedidos anónimos; este último limite evita exaustão por tráfego não autenticado. O limite do diário permanece fixo e a rotação autenticada é necessária para operação prolongada. Não é auditoria universal do cliente MCP nem prova de resistência contra adulteração coordenada. CI pendente.


### Engineering Completion — continuidade fora do directório do diário

O checkpoint irmão `<audit-root>.continuity.json` associa identificador, número de eventos, bytes e hash de cabeça ao marcador interno `continuity-id`. A criação e validação são exclusivas sob o lock. A perda do directório com o checkpoint irmão presente não permite bootstrap; rollback dos dois ficheiros originais, perda de um marcador e inconsistência após interrupção falham em segurança. Um diário legado v1 intacto é adoptado sem reescrever histórico. Não é autenticação criptográfica ou ACL independente: um atacante com a mesma identidade capaz de substituir todos os ficheiros e marcadores pode contornar o mecanismo, incluindo simular um estado legado. Não representa encerramento de TK-04. A recuperação requer preservação dos ficheiros e análise autorizada; nunca apagar marcadores para desbloquear automaticamente. Quatro regressões novas submetidas à CI.


### Engineering Completion — redução da janela de alteração no arranque nativo

O guard Rust mantém abertos os dois ficheiros verificados com partilha exclusiva de leitura durante o escopo de spawn_sidecar; recusa reparse points finais, writers e remoção concorrentes. A prova Rust tenta modificar e apagar o ficheiro com o handle activo e verifica libertação posterior. Isto não é garantia de imutabilidade durante a vida completa do filho, nem protecção contra substituição do binário raiz ou manipulação de directorias ancestrais. A raiz externa assinada e o restante inventário de dependências continuam obrigatórios. CI pendente.


### Engineering Completion — rotação autenticada

O diário de produção roda ao atingir o limite anterior por segmento; conserva arquivos exclusivos até 16 segmentos, mantém sequência/hash globais, e autentica índice e continuidade pós-rotação com HMAC-SHA256. A chave é aleatória e protegida por Windows DPAPI CurrentUser; nunca é fornecida por modelo, não aparece em argumentos ou variáveis de ambiente. O índice e os conteúdos arquivados são verificados antes de aceitar operações. Perda parcial, divergência e interrupção bloqueiam, sem apagar evidências. A carga de verificação cresce com arquivos até ao limite e exige medição no Latitude. DPAPI não é uma identidade independente do host; um atacante da mesma conta pode desbloquear a chave ou reverter todos os ficheiros. Não fecha TK-03/TK-04 nem substitui uma raiz externa. CI pendente.


### Engineering Completion — mediação do catálogo cognitivo

Todos os nomes/acções do catálogo cognitivo 1.0 passam por uma classificação fixa de engenharia e gate antes/depois, auditoria persistente e bloqueio perante política suspensa ou corrupção do diário. A autorização do recurso concreto continua nos respectivos adaptadores e broker reservado. Estado/listagem/pausa/cancelamento local de missões são caminhos de segurança, não novos despachos, e permanecem utilizáveis perante falha do diário. Nenhum argumento ou conteúdo de resultado é persistido pelo gate. Ainda não é mediação universal de tools upstream, IPC, Remote, tarefas internas ou operações já iniciadas; resultado após revogação é incerto, não rollback automático. CI pendente.


### Engineering Completion — passos internos e referência nativa

O motor auditado exige evento de início antes de cada passo e evento final antes de creditar verificação; efeito com auditoria final indisponível fica incerto e não é repetido em retoma. A referência nativa Rust inclui os três recursos Sandbox além de Node e sidekick, verificados sob handles de leitura antes do arranque; a integridade falhada bloqueia o arranque, incluindo o modo normal, até recuperação autorizada. A âncora continua a exigir assinatura original e fronteira de escrita independente do utilizador Windows. Não existe ainda serviço privilegiado/identidade distinta provisionada; não declarar TK-03 encerrado. CI pendente.


### Engineering Completion — cobertura adicional do registo e IPC

Chamadas herdadas pelo registo partilhado Windows passam pelo diário com início/resultado, sem argumentos ou conteúdo. A política específica existente continua a decidir acesso aos recursos e origens, incluindo Remote; cinco ferramentas de efeito exigem adicionalmente allowActions. O gate não concede grants e o resultado retornado é registado como recorded, não como verificação independente. IPC local de missões exige diário para novas operações; suspensão/pausa/cancelamento são excepções deliberadas de segurança. Restam IPC de configuração, directos fora do registo e certificação de Remote. Não é mediação universal. CI pendente.


### Engineering Completion — mediação IPC de configuração

Gate fixo para os 12 tipos da configuração cognitiva/MCP 1.0, origem de painel local verificada pelo canal existente, sem payload de mensagem na auditoria. As operações assíncronas registam resultado após revalidar política, sem prometer rollback de uma alteração já efectuada. As três revogações estritas preservam disponibilidade perante corrupção do diário. Não constitui identidade Windows independente, nem autenticação nova do transporte IPC; continua dependente da fronteira Rust existente. Outros IPC herdados permanecem abertos. CI pendente.


### Engineering Completion — Bridge administrativo

A origem de IPC Bridge e Remote access é marcada por Rust no painel, não por campos de pedidos. Admissão regista apenas tipo fixo, com exceções de revogação. O arranque efectivo tem novo gate, incluindo arranque automático autorizado pela configuração existente, e o ready não habilita comandos Remote sem diário válido. O registo herdado verifica a revogação Remote antes/depois. Ainda não há recibos para todas as operações do servidor Python, autenticação independente da conta Windows nem prova E2E com telefone. CI pendente.


### Engineering Completion — prova de identidade Windows independente

A CI passa a exigir uma prova real com dois utilizadores Windows standard efémeros. Guardian tem Modify na fixture protegida, agent apenas Read/Execute, proprietário Administrators e herança desactivada; o agent deve falhar escrita, eliminação, criação de substituto e alteração de proprietário. A prova não usa credenciais reais, verifica SIDs efectivos e conteúdo, e remove a fixture e contas no fim. Não prova ainda serviço guardian instalado, canal autenticado ou imutabilidade contra administrador; é pré-requisito para integração de raiz externa e auditoria, não encerramento TK-03/TK-04. CI pendente.


### Engineering Completion — protocolo de âncora Guardian

Núcleo sem execução de comandos nem caminhos controlados pelo cliente. Avanço autenticado HMAC com ID/seq/hash anterior/novo hash/nonce, recibo Ed25519 e atestação por desafio fresco. A autoridade escreve ledger append-only sob identidade a provisionar separadamente; nunca inicializa automaticamente ledger ausente. Chave pública deve vir de configuração independente. Um agente com chave de pedido pode propor avanços falsos (não pode assinar ou recuar o ledger); validação integral de eventos, transporte de produção, exclusão de escritores independentes e provisionamento continuam obrigatórios. Testes actuais exercitam ficheiros reais mas transporte em processo, não a fronteira Windows. Não fecha TK-03/TK-04. CI pendente.


### Engineering Completion — integração experimental Guardian

Transporte HTTP exclusivamente loopback, payload limitado, timeout, autenticação HMAC de avanço e atestação Ed25519 com nonce; sem comando arbitrário. Quando configurado explicitamente, diário compara estado protegido e exige recibo de avanço antes de sucesso, falhando fechado em divergência. Se interrupção entre commit local e remoto, exige recuperação administrativa; não sincroniza automaticamente. O servidor de ensaio é processo separado, ainda na identidade do runner; provisionamento real, ACL de chaves/configuração, bloqueio de downgrade da configuração, migração existente e medição de latência continuam abertos. Não há protecção independente no modo padrão. CI pendente.


Correcção da prova Windows: após a descrição da conta corrigida, lançamento com credenciais/redirecção falhou antes da prova de ACL. O lançamento passa a usar ProcessStartInfo com domínio local e conta explícitos; o processo grava o recibo em pasta própria limitada pelo SID. Mantidas todas as condições de aceitação. CI pendente.


### Engineering Completion — migração e política Windows protegida

O administrador pode adoptar um baseline somente por inicialização exclusiva offline após verificar toda cadeia local e HMAC de rotação; não há operação de importação no protocolo HTTP. A inspecção usa lock e não reescreve histórico, recusa divergências. O histórico legado não ganha prova retroactiva independente. O host nativo remove configuração herdada e consulta HKLM (vista 64 bits) para activar Guardian; chave existente inválida bloqueia arranque. Chave ausente ainda permite modo legado, pelo que o provisionamento administrativo protegido, instalação do serviço, proibição de remoção por conta standard e ensaio E2E continuam obrigatórios. CI pendente.


### Engineering Completion — candidato SCM Guardian

Provisionamento separado e explícito, nunca pelo modelo. Executável SCM fixo inicia Node/servidor a partir de Program Files protegido sob conta virtual específica, não aceita argumentos de execução do cliente. ACL de raiz admin/Guardian/agent RX, privada sem agent, ledger Modify apenas Guardian e administradores; cliente read-only. HKLM só criado após atestação assinada do baseline. O manifesto exige verificação independente pelo administrador; não substitui assinatura de engenharia. Falhas conservam evidências e não removem a política. Requer ensaio real de instalação, token, ACL e downgrade e integração assinada; não constitui certificação TK-03/TK-04. O processo filho é encerrado no stop normal, falhas abruptas ainda requerem prova de Job Object. Nenhuma release.


Prova de serviço instalada na CI: requer conta standard real, serviço virtual SCM real, política HKLM de leitura para agent e chave privada inacessível, migração sem mudança de bytes e novo checkpoint persistente após reinício. A fixture usa hashes do checkout, não prova assinatura de distribuição. Não inclui teste de adulteração do host/admin nem integração de instalador assinado. CI pendente.


### Engineering Completion — IPC herdado e recursos Guardian no Remote

Catálogo fechado de admissão das operações IPC herdadas atestadas pelo host, sem persistir argumentos, com revogação/cancelamento disponíveis quando diário indisponível. A admissão não equivale à verificação de todos os efeitos. Configuração do Bridge rejeita sobreposição lexical e canónica com armazenamento protegido e Guardian, incluindo ancestrais e junctions. Ainda não comprova protecção per-request do servidor Python externo, nem troca de caminhos após arranque. CI pendente.


### Engineering Completion — distribuição e migração rodada

Pacote NSIS inclui provisioner Guardian e manifesto gerado com hash do Node e recursos de engenharia. CI verifica todos os bytes instalados; manifesto local não é assinatura externa e deve ser verificado por administrador antes do provisionamento. Não há elevação automática. Teste de migração de arquivo rodado utiliza DPAPI CurrentUser real na conta original e valida preservação de bytes e continuidade; transferência para administrador de identidade distinta ainda exige fluxo autenticado de migração, sem exportar chave em claro. CI pendente.


### Engineering Completion — HTTP managed Remote

O handler Python gerado é envolvido antes do dispatch (incluindo variante Tailscale); autentica-se ao broker loopback host por token de sessão, pede registo antes de executar e envia resultado HTTP limitado após handler. Sem tokens, caminhos ou corpos no journal. A política original de autenticação do Bridge continua obrigatória; a admissão não significa autorização do utilizador nem confirmação de efeito. Falha de conclusão pode ocorrer depois da resposta, e bloqueia futuros despachos. Limites de admissão reduzem mas não eliminam saturação e impactam polling/latência; prova E2E do ZIP V16 e telefone e medição real continuam necessárias. CI pendente.


Guardian performance: cache apenas após verificação integral de assinaturas, condicionada a SHA-256 do conteúdo integral do ledger a cada pedido. Alteração de qualquer byte externo bloqueia. A comunicação síncrona usa worker isolado com resposta limitada e timeout, sem retries de resultado incerto. O serviço e o diário mantêm a persistência e autenticação existentes. Benchmark real comparativo na CI, não garantia de latência de produção. O custo de leitura dos arquivos e fsync continua. CI pendente.


Migração cifrada integrada no provisioner administrativo: credencial original explícita e identidade distinta, processo fonte fixo em Program Files, challenge RSA-3072, OAEP ligado a nonce/root/head/count; administrador revalida todo histórico e elimina chave privada temporária. Nenhuma chave DPAPI em claro escrita em disco. A conta original continua parte do trust model do legado; a nova âncora não certifica retroactivamente eventos anteriores. Requer ensaio instalado entre contas e recuperação após interrupção. CI pendente.


### Continuação TK-02 — revogação durante efeitos assíncronos

Grant reservado revalidado após admissão, após operação e antes de devolver resultado. Expiração, sinal cancelado, revogação ou efeito incerto não produzem sucesso; efeitos já ocorridos não são desfeitos automaticamente. Registos herdados recusam duplicados e colisões com catálogo cognitivo, capturam função de execução, revalidam após recibo. IPC de missão/configuração e admissões Bridge/herdadas revalidam política após auditoria, preservando stop/revogação. Cinco regressões incluindo efeito real num ficheiro descartável após expiração. CI pendente. Não equivale a mediação universal de directos upstream, transporte externo ou identidade independente. Nenhuma release.


TK-02 MCP: revalida autorização e perfil persistente depois de obter credenciais, antes de ligar transporte e antes de cada chamada explícita SDK, incluindo paginação e Playwright. O gateway revalida depois do recibo; serializa escritores locais, gravação fsync, marker de continuidade antes da primeira publicação. Perfil startup materializado apenas num store novo; store existente não recebe grants implícitos; eliminação de store inicializado bloqueia inclusive após reinício. Não protege contra eliminação coordenada de store+marker por processo com escrita, mensagens internas do SDK ou execução maliciosa de servidor aprovado. Três regressões incluindo HTTP loopback real. CI pendente.
