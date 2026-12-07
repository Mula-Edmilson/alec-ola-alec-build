# Limitações conhecidas — integração ALEC 1.0

- O reflexo inclui cinco aplicações de base e abre aplicações inequívocas resolvidas pelo catálogo Windows. O Live falado ainda depende de transcrição e despacho do fornecedor. Os testes de deduplicação exercitam os adaptadores normal e Live com uma ferramenta de teste. A observação de janelas na sessão interactiva do utilizador ainda requer execução no equipamento de referência.
- Activação acústica, erros de reconhecimento, condições de ruído, latência de áudio, sessões prolongadas e consumo de CPU/RAM não foram medidos no hardware de referência.
- O teste de correcção de memória verifica persistência e aprovação. A retenção tem opções de 30, 90 ou 365 dias e é aplicada no acesso à memória. O JSON de exportação foi descarregado no Chromium a partir do painel gerado. A confirmação no WebView instalado e novas categorias continuam pendentes.
- A credencial Sigma tem um ciclo DPAPI sintético validado em Windows, incluindo reabertura. A validação funcional da aplicação Sigma, serviço e OCR fica pendente.
- O trabalho de Evolution Engine, aprendizagem por demonstração, percepção multimodal, Mission Control e compatibilidade Desktop/Remote continua pendente.
- A versão 1.0.0 requer os testes de aceitação da missão antes de alterar a versão, validar a migração, assinar e preparar a release. A 0.8.5 Preview assinada permanece disponível.

- O motor persistente inicial suporta um conjunto limitado de operações Windows. A retoma é explícita e pode ser pedida no painel ou pela ferramenta partilhada. A pausa aguarda a verificação da etapa em curso. A confirmação dos controlos com o Desktop instalado continua pendente. Um efeito incerto permanece em revisão e não é repetido automaticamente. Não há ainda passos arbitrários, compensação de efeitos externos ou retoma automática.
- Live recupera falhas transitórias e pode tentar uma alternativa anunciada pelo mesmo fornecedor quando o modelo é indicado como indisponível. A mudança entre fornecedores e a fluidez com áudio real continuam por validar.

- A aprendizagem por demonstração cobre missões verificadas e gravação explícita de aberturas confirmadas pelo próprio ALEC. O laboratório permite apenas observações de capacidades declaradas. A observação manual foi estendida a eventos de foco para aplicações reconhecidas. Procedimentos compostos, selecção de controlos e sandbox para código arbitrário continuam pendentes.

- A resolução contextual é limitada a uma referência explícita à última aplicação confirmada e a nomes aprovados. A compreensão de referências visuais ou contextuais mais amplas continua no planeamento existente.
- As medições automatizadas no runner Windows usam painel ocioso com voz e Remote desligados. Sessões Live e missões sob carga continuam por medir no Latitude 5420.

- Foco e maximização em missões exigem uma única janela identificável da aplicação. Com múltiplas janelas, o motor deixa a etapa por confirmar.
- A bateria de áudio automatizada usa frames PCM e socket de teste. A captação, reprodução e o barge-in acústico no hardware real continuam por ensaiar.

- O foco e a maximização por HWND e a captura do painel instalado foram verificados numa sessão do runner Windows. A validação visual com várias escalas e monitores continua pendente.

- A descoberta dinâmica está limitada aos App Paths de máquina e do utilizador activo e aos aliases aprovados. Nomes ambíguos, comandos compostos e referências indirectas continuam dependentes do planeamento existente.
- A missão documental procura uma correspondência exacta numa pasta autorizada e resume até seis páginas de PDF textual. OCR continua pendente. A abertura no Word exige autorização e prova do caminho completo numa janela visível. Falta o ensaio positivo numa sessão Windows com o Word instalado e acessível pelo mecanismo de automação.

- As verificações de janelas e de conteúdo de ficheiros de texto podem correr em pares. A validação local de pausa, falha parcial e cancelamento do lote usa adaptadores controlados. Falta o ensaio interactivo no Desktop instalado.

- As memórias antigas podem ter origem desconhecida. A proveniência das novas entradas abrange o painel e pedidos explícitos do modo normal. A memória dos eventos de missão e a resolução automática de contradições continuam pendentes.

- O resumo de Office é extractivo e limitado a seis unidades por documento. A pesquisa é por nome numa única pasta. Os resumos de folhas usam os valores disponíveis no ficheiro, incluindo os valores em cache das fórmulas. A revisão nativa continua a exigir Word instalado.

- A medição Win32 foi verificada num processo de ensaio no Latitude 5420. Os resultados dessa execução verificam o colector. A campanha comparável de CPU, RAM e latência do ALEC nas duas versões continua pendente.

- A criação de missões documentais no painel foi exercitada com o JavaScript gerado em Chromium. A execução a partir desse formulário no WebView instalado continua por validar.

## QA após dc857f3

As implementações restritas do Skill Forge, AppContainer e Auto-Heal passaram os ensaios Windows; o broker GitHub passou transporte controlado; o índice cognitivo e fallback delimitado passaram CI. Nenhuma destas provas certifica código geral, dois fornecedores reais, voz física ou todos os 19 critérios. O teste de migração da integração agora é obrigatório nesta branch e verifica instalação/arranque/reinício com perfil legado sintético, mas aguarda execução. A migração do binário final assinado, retoma de uma missão interrompida no Desktop e recuperação de activação interrompida no produto permanecem pendentes.


Fase 02: revisão 627aa03 aprovada em integração e Windows Candidate; prova de catálogo e recibos MCP real no Desktop instalado com Guardian e revogação persistente. GitHub MCP oficial e escrita externa requerem credencial no cofre e repo de ensaio autorizado; painel visual e Normal/Live físico ainda por validar. Fase 03: perfil cognitivo mantém o esquema v1; lock de escrita interrompido exige recuperação administrativa explícita, não se apaga automaticamente. Revalidação local não equivale a protecção contra administrador/reescrita coordenada; troca real de dois fornecedores continua bloqueada. CI da nova revisão pendente.


Bloco 03–05: diagnóstico cognitivo local e estado de missões não equivalem a raciocínio geral offline; entrada Live escrita apenas quando pronta, sem provar transcrição/voz física. Handoff continua limitado a Normal antes de qualquer emissão/efeito, sem ensaio de dois fornecedores reais. Quarentena usa lock cooperativo e não certifica resistência a reescrita maliciosa de todo ficheiro. Orçamento de manutenção de três falhas por contrato é por instância (reinício reabre orçamento), não agenda persistente geral; recuperação restrita a competências verificadas em sandbox. Prova transversal Windows standard AppContainer submetida; não comprova modelo externo nem Desktop/Live real. Certificação de Foundation e Fases 02–05 não integral; ver docs/acceptance/PHASES-03-05.md.


Continuação do orçamento de manutenção: persistência local e reserva antes do dispatch submetidas, CI pendente. Lock abandonado por encerramento abrupto requer revisão explícita; ficheiro não é raiz de confiança independente e não protege de reescrita integral pelo mesmo utilizador/admin. Não equivale a agendamento geral persistente nem reparação geral de código. Os gates de desempenho e físicos continuam abertos.


TK-02: novo controlo de expiração/revogação de grant reservado e recusa de resultado após alteração de política. Não desfaz efeitos já realizados; journal pode conter recibo seguido de incerteza quando revogação ocorre na fronteira final. Mediação universal não comprovada. CI pendente.
