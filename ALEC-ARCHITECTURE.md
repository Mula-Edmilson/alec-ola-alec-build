# Arquitectura ALEC — integração 1.0

A fonte de teste é reconstruída a partir do Roamies v0.1.51, transformada pelo código ALEC e validada com o manifesto de hashes 0.8.5. A camada 1.0 é aplicada sobre esse resultado. Esse encadeamento mantém auditável a origem dos componentes e o patch de microfone.

| Entrada | Caminho |
| --- | --- |
| Pedido explícito de abertura no modo normal | Parser local de frases inteiras → esquema nativo → registo partilhado → ferramenta Windows `open` → recibo da janela |
| Pedido complexo no modo normal | Planeamento dos fornecedores configurados → registo partilhado |
| Live | Adaptador nativo de ferramentas → registo partilhado. O reconhecimento de intenções a partir da voz Live ainda usa o fornecedor existente. |
| Correcção de memória | Painel autenticado → armazenamento adaptativo existente → edição pendente → aprovação local → contexto elegível |
| Credencial Sigma | Node → Windows PowerShell 5.1 → módulo Security em `$PSHOME` → DPAPI da conta Windows |

O registo partilhado oferece o mesmo limite de tentativas por objectivo para aliases de aplicações conhecidas. A ferramenta conserva a autoridade sobre autorização e efeito. Um retorno sem confirmação da janela é apresentado como não verificado.

A memória corrigida conserva o identificador e a categoria, valida o novo texto e deixa de ser injectada no contexto até à aprovação. O caminho de escrita mantém a substituição atómica do ficheiro de memória.

A credencial Sigma passa por stdin. A invocação contém apenas o script PowerShell estático codificado em UTF-16LE. O teste usa uma credencial sintética e valida reabertura sem expor o valor.

## Núcleo de missões

Normal e Live publicam as mesmas ferramentas `alec_local_reflex` e `alec_mission` pelo registo nativo. O plano de missão é um DAG limitado, normalizado contra operações explícitas. Executa em segundo plano após a autorização local. O painel lê progresso do checkpoint e pode solicitar cancelamento. O motor persiste o pedido e o estado de cada passo no perfil, sem guardar conteúdo de ficheiros nem resultados brutos.

Antes de uma operação externa escreve um checkpoint. A conclusão exige uma segunda observação através das ferramentas nativas. Um passo interrompido que possa ter alterado o sistema é verificado ao retomar. O replaneamento conserva os passos verificados e substitui apenas o restante grafo quando não há efeitos incertos. A autorização é novamente verificada no início e antes de confirmar os resultados.

As competências declarativas guardam uma versão e um digest do grafo demonstrado. O laboratório troca efeitos de abertura por observações e valida o grafo exacto antes de activar uma versão. O replay cria outra missão e herda a autorização e as verificações nativas. A descoberta de modelo Live lê só o catálogo autorizado da Gemini e, em caso de modelo indisponível, selecciona uma alternativa que anuncie o método bidireccional. A mudança inicia nova sessão sem reutilizar o handle do modelo anterior.

A resolução contextual distingue o pedido explícito para voltar a abrir a última aplicação confirmada e os aliases aprovados no painel. A referência a uma abertura anterior expira ao fim de dez minutos e não atravessa reinícios. Os aliases aprovados persistem no perfil. Frases compostas ou não reconhecidas passam ao encaminhamento normal.

Operações de foco e maximização seleccionam uma janela não ambígua e usam os estados por HWND do auxiliar nativo. Uma leitura separada confirma o efeito. A aquisição de microfone e as frases de activação ficam nas sessões nativas existentes. O estado visual de fala volta a escuta se o playback está parado e já não chegou áudio durante o limite definido.

Uma demonstração local tem duração limitada. Regista apenas recibos verificados de abertura de aplicações conhecidas e transforma-os num grafo dependente. O replay fica sujeito à validação observacional e à política de missões. Durante uma sessão Live, um resultado de missão é comunicado como evento interno em pausa de conversa. O fornecedor recebe o identificador e consulta o checkpoint em vez de repetir a missão.

## Contratos da Continuação III

As etapas documentais usam referências `from` para passos de que dependem explicitamente. O motor só aceita provas com o tipo esperado. Guarda no checkpoint v1 metadados limitados com o caminho, digest e contagem de páginas. Reconstitui a análise a partir do PDF ao retomar e verifica o DOCX através de releitura separada. A resolução comum de aplicações consulta App Paths e exige nome inequívoco e executável existente. A observação UIA de foco é voluntária e regista apenas nomes de processos reconhecidos.

## Pausa de missões e retenção de memória

A pausa é cooperativa e actua entre etapas. A etapa em curso mantém a autorização, o timeout e a verificação independente. O checkpoint existente grava o estado `paused`; ao retomar, a execução parte da primeira etapa ainda por verificar. O cancelamento pode interromper a etapa mesmo depois de um pedido de pausa. Os comandos do painel entram pelo canal local autenticado. O botão Retomar reutiliza o início de missão e a respectiva política do motor.

O armazenamento v1 de memória lê perfis sem prazo como retenção ilimitada. Ao configurar 30, 90 ou 365 dias, as entradas existentes passam a ter um prazo contado desde essa configuração. As novas entradas recebem o prazo vigente e uma correcção renova o prazo da entrada corrigida. As memórias expiradas são excluídas das consultas e da lista, com remoção do ficheiro por substituição atómica no acesso seguinte.

O painel exporta as memórias vigentes como JSON por uma transferência local iniciada pelo utilizador. O ficheiro inclui a versão do formato, a data de exportação e as entradas. A geração do ficheiro não acede ao fornecedor de IA.

Na revisão de DOCX, o motor autoriza a leitura do documento e consulta o modelo de objectos nativo da janela Word através de Microsoft Active Accessibility. Isso evita identificar o documento pelo título ou depender do registo de uma única instância activa. A observação exige caminho completo e janela visível. O subprocesso tem tempo limite e devolve apenas a confirmação. Quando o Word ou a prova estão indisponíveis, o motor mantém a abertura por confirmar.

O motor aceita até duas verificações independentes de cada vez quando a operação declara explicitamente que a leitura pode correr em paralelo. O lote só inclui etapas prontas e consecutivas. As verificações de janelas e de conteúdo de ficheiros de texto usam esse percurso. As etapas com efeito ficam em série. Os resultados do lote são gravados juntos no checkpoint v1 antes de iniciar qualquer dependente. As leituras que estavam em curso na altura de um encerramento voltam a pendentes ao carregar o checkpoint.

O catálogo Windows consulta os App Paths da máquina e do utilizador activo. A resolução só usa um nome inequívoco após confirmar o executável no disco. Registos com o mesmo nome para caminhos diferentes ficam ambíguos.

A proveniência das novas memórias é opcional no formato v1 e identifica o painel, o pedido escrito ou o pedido por voz no modo normal. O painel mostra a origem e exporta-a com as datas de criação e aprovação. O contexto enviado aos fornecedores continua limitado às categorias e ao texto das memórias aprovadas.

As missões de Office ligam `locate_office` a `analyze_office`. A pesquisa aceita um nome exacto numa pasta autorizada. Cada bloco Word, folha Excel ou slide PowerPoint é lido pelo motor documental. O checkpoint guarda caminho, digest e número de unidades. A etapa `create_word_summary` aceita resultados de PDF ou Office, relê a origem para confirmar o digest, escreve para um caminho novo e confirma os parágrafos por releitura.

### Suspensão do despacho de missões

O painel local autenticado é o ponto de controlo da suspensão persistente. O estado v1 fica em `alec-missions-v1.json.dispatch.json`, junto de `alec-missions-v1.json` no directório efectivo do perfil. Um perfil anterior sem esse ficheiro conserva o despacho activo. O motor lê o estado no arranque e recusa novos despachos quando o registo é inválido. A suspensão admite que o passo em curso termine e seja verificado, mantendo as etapas seguintes no checkpoint para retoma explícita. Normal e Live lêem o estado no registo comum. As autorizações de cada operação continuam a aplicar-se.

### Descoberta MCP

A integração carrega um perfil autorizado no arranque do processo, através de `ALEC_APPROVED_MCP_PROFILE`. A ferramenta partilhada `alec_mcp_catalog` devolve identificadores previamente incluídos na lista local de ferramentas de leitura, recursos e prompts. As descrições e instruções do servidor são omitidas. O adaptador aceita um executável stdio absoluto de confiança ou um endpoint Streamable HTTP explícito. HTTP sem TLS é limitado a loopback. As credenciais, quando necessárias, são fornecidas por callback do host. A interface do Desktop ainda precisa da integração desse callback com o cofre antes de aceitar servidores que exijam Bearer. Sem perfil, o Desktop não adiciona a ferramenta ao catálogo.

O processo de desenvolvimento verifica a ligação por stdio e por HTTP loopback autenticado no workflow de integração. A contraparte de teste é separada do Desktop. A invocação de leitura do adaptador é exercitada pelo teste stdio. A ligação a serviços do utilizador, a política de efeitos e o servidor MCP próprio têm validações distintas na matriz.

### Leitura do GitHub

`ALEC_APPROVED_GITHUB_REPOS` é a lista JSON de repositórios que o operador aprovou antes de arrancar o Desktop. O registo comum publica `alec_github_inspect` quando a lista existe. A ferramenta devolve metadados públicos por operações GET com destino fixado à API do GitHub, prazo e validação de âmbito. A leitura de projectos privados depende do adaptador de credenciais da plataforma. O token de leitura usado pelo teste da CI pertence ao runner e não é distribuído com a aplicação.

As etapas de missão de leitura podem verificar o recibo de uma ferramenta MCP previamente aprovada e a conclusão de um run específico do GitHub. O recibo MCP inclui o SHA-256 da representação JSON da lista de partes textuais. O recibo GitHub distingue a observação do estado real do run. O planeador recebe a prova e o resultado de verificação. O texto do servidor MCP fica fora desse contexto.

### Gateway e servidor MCP nativo

Normal e Live consultam o Gateway partilhado. O painel local guarda perfis inactivos até aprovação, diagnostica sob pedido e suspende a ligação em curso quando o perfil é desactivado. Credenciais HTTP ficam encriptadas com DPAPI para o utilizador Windows, vinculadas ao identificador local e ao endpoint. O servidor nativo tem transporte HTTP de loopback explicitamente activado e stdio para um anfitrião de confiança. Os adaptadores oficiais usam validação de âmbito própria. [Directiva MCP e aceitação](docs/MCP-ECOSYSTEM.md) · [Evidência Windows](docs/acceptance/evidence/a72b7ec-mcp-ecosystem.md).

### Índice cognitivo persistente (1.0.0)

`alec-cognitive-profile-v1.json`, ao lado de `CONFIG_PATH`, guarda a identidade local, política e metadados de experiências. A memória semântica, missões/checkpoints, receitas, transformações, aliases e quarentena mantêm os seus ficheiros anteriores como fontes de verdade. Não se duplicam conteúdos pessoais. O observador recebe apenas estados persistidos do motor; por defeito a aprendizagem está desligada. A partilha requer autorização cloud existente e consentimento específico. `alec_cognitive_context` fornece apenas contagens e operações verificadas/falhadas/incertas, sem IDs de perfil, objectivos ou caminhos. Um perfil corrupto não é recriado silenciosamente. O painel exporta o índice e mostra os caminhos reais. O armazenamento é de escritor único, checksum de corrupção acidental, não separação de segurança do host. A migração 0.8.5 e troca real de fornecedores continuam requisitos independentes.

### Encaminhamento seguro entre fornecedores

O motor partilhado mantém o contexto e estado dos ficheiros de missão. `alec-unified-intelligence.mjs` determina se um erro de fornecedor pode ser retomado automaticamente: só uma alternativa já configurada (backups explicitamente activos, modo único desligado), modelo capaz de ferramentas, sessão e configuração base coincidentes, sem imagem, notícia ou dispositivo remoto e sem evento de texto/turno/ferramenta. O ticket expira em 60 s; a rota é revalidada antes do despacho. Falhas após início de resposta/operação exigem reconciliação, nunca repetição automática. A consulta local do estado das missões é uma leitura determinística dos checkpoints, antes do modelo. O transporte de áudio Live mantém a descoberta específica Gemini já existente. Não se afirma failover real entre fornecedores sem ensaio autenticado.
