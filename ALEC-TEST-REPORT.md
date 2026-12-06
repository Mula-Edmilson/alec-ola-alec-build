# ALEC — relatório de testes da continuação

Revisão do código testado `6fcb8824777ea8652c44c8e9d882b0afbf62a63b`. [Validação no Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614397102).

| Área pedida | Evidência desta revisão | Estado |
| --- | --- | --- |
| Mesma tarefa Normal e Live | Os dois adaptadores do registo executam a mesma verificação de um ficheiro real em disco num runner Windows. O teste conduz o adaptador Live directamente. | Verificado nesta integração |
| Conversação em simultâneo | Um socket de teste aceita PCM enquanto uma ferramenta está pendente. No frame marcado como interrompido o áudio antigo é descartado. | Transporte verificado; ensaio acústico pendente |
| Falha de ferramenta | Divergência real de conteúdo no ficheiro bloqueia a verificação. A bateria de persistência confirma falha, replaneamento e novo resultado. | Verificado para as operações testadas |
| Indisponibilidade do fornecedor | O transporte recebe erro 404 estruturado de um socket de teste, consulta um catálogo controlado e abre uma única nova sessão. | Transporte verificado; serviço real pendente |
| Retoma após reinício | Um processo Node gravou o checkpoint e foi terminado. Outro processo leu o ficheiro de prova e concluiu a missão. O caso de efeito incerto confirma que a acção não é repetida. | Verificado no motor; reinício completo do Desktop pendente |
| Criação e execução de competência | A partir de uma missão verificada, o teste cria receita, ensaia verificação de ficheiro real, activa e reproduz. Outra prova rejeita um plano de laboratório modificado. | Verificado para receitas declarativas; sandbox de código arbitrário pendente |
| Demonstração e reprodução | O gravador rejeita recibos sem prova, paths e ferramentas fora do contrato. A prova de replay de competências usa uma missão demonstrada. | Automatizado; percurso interactivo completo no Desktop pendente |
| Memória | Correcção de memória persiste e exige nova aprovação. Aliases só são associados após abertura confirmada e persistem após reabrir o armazenamento. | Verificado para os armazenamentos testados |
| Aplicações e janelas | Teste de contrato exige HWND único e segunda leitura. O auxiliar instalado focou e maximizou a primeira de duas janelas WinForms reais. Leituras independentes confirmaram HWND e estado, incluindo a ausência de alteração na segunda. | Verificado no runner Windows |
| Duplicação e sucesso falso | A suíte bloqueia aliases equivalentes na mesma operação, estado de janela sem confirmação, e replay de um efeito interrompido. | Verificado nos cenários exercitados |

O workflow registou 28/28 testes de núcleo e 16/16 de integração Windows. A parte de transporte usa PCM sintético, e as concessões de teste usam um adaptador controlado. A sequência não certifica a conversa com credenciais reais do utilizador, voz captada fisicamente nem a saliência visual no Dell Latitude 5420.

[Compilação e evidência nativa](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614397096) · [Verificação do pacote e medições](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614490952).

## Instalação, imagem e desempenho

- O build Windows instalou e iniciou o executável interno, confirmou auxiliares nativos, arranque independente e relatório do painel. Os 40 testes da sessão de voz nativa passaram.
- O WebView2 não ofereceu o alvo esperado por CDP no ensaio. Win32 `PrintWindow` capturou o painel instalado, 400 × 470 px. A origem da janela, a geometria e a presença de conteúdo foram verificadas.
- O SHA-256 recalculado do instalador interno coincide com o manifesto do artefacto `076c90a858853457d0f5eea6c613cfa7243bbc9312012e97abeaa389f23c8cab`.
- [Comparação de desempenho](ALEC-PERFORMANCE-REPORT.md) · [PNG e relatórios nativos](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614490952/artifacts/15972624919).

## Continuação III — revisão `8b9acc3`

- O GitHub Actions confirmou 32/32 testes de núcleo, 16/16 testes de integração e um ensaio Windows separado com PDF e DOCX reais. O ensaio releu os parágrafos, reabriu o checkpoint e verificou recusa fora da pasta autorizada e a preservação de um destino existente. A abertura do documento no Word exige validação separada. [CI Windows da Continuação III](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47618250053).
- A sonda de foco manual mede a inscrição UIA e a chegada de um evento correlacionado com a janela WinForms activa. A compilação local passou. A inscrição COM local devolveu `0x8007029C` na sessão não interactiva. [Build Windows da Continuação III](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47618250040).

## Candidato interno `f5490f8`

- A CI passou 32 testes de núcleo, 16 de integração e dois ensaios Windows. O catálogo descobriu um navegador real nos App Paths. A missão abriu o PDF autorizado, criou o DOCX e verificou os parágrafos por releitura. [CI de integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619265327).
- O workflow compilou e instalou o candidato interno x64. Passaram 40 testes de sessão nativa de voz. Os ensaios de voz usam transporte controlado. [Build Windows x64](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619265318).
- Win32 PrintWindow capturou o painel instalado a 400 × 470 px depois de o alvo CDP continuar indisponível. O ensaio usou duas janelas WinForms reais. Confirmou foco, maximização e observação de um evento semântico de foco. A reprodução de um procedimento demonstrado ainda carece de teste pela interface do ALEC. [PNG, relatórios nativos e SHA-256](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619305028/artifacts/15975128718).
- O verificador independente descarregou os bytes do artefacto, confirmou o commit e recalculou o SHA-256 do instalador interno: `cacd67c5311d27307860ef5981f677e710a56fbe600f8676a9ccacbdd9a1b54c`. A versão interna permanece 0.8.5 Preview durante a integração.
