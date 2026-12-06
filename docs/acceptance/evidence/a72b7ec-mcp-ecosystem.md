# Validação Windows do ecossistema MCP

Revisão `a72b7ec1b259d61788ecdf280ed79fb93744d0d6`. O [job de integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47664726319/job/146129979550) executou 79 testes, com 79 aprovações e zero omissões em 6 de Dezembro de 2026.

| Prova | Resultado observado |
| --- | --- |
| Gateway | Vários servidores stdio reais, configuração persistente, activação explícita, recusa após desactivação e detecção de cursor circular. |
| Credenciais | O DPAPI Windows recuperou a credencial de ensaio após reabrir o cofre. Um endpoint ou identificador diferente ficou sem acesso. |
| Servidor ALEC | Testes com cliente SDK real ligaram por stdio e Streamable HTTP em loopback. O teste HTTP confirmou a missão real após verificação local e recusou chamadas sem autenticação e após revogação. |
| Playwright | O servidor Microsoft `v0.0.86` comunicou por stdio e observou uma página real servida em loopback. O teste usou Edge existente no runner, um contexto isolado, confirmação do pedido HTTP e SHA-256 da observação. |
| GitHub | A leitura autenticada REST de repositório, branch e Actions continua verificada. A execução desta revisão não forneceu a credencial do utilizador ao MCP oficial. |

A prova de stdio do servidor ALEC usa um processo de ensaio próprio. O runtime Desktop opt-in activa a interface HTTP local. Instalação do candidato, exposição de competências evolutivas e execução dos cenários 09 a 12 e 15 no Desktop têm gates próprios. [Matriz de requisitos](../../../ALEC-REQUIREMENTS-MATRIX.md).

O [checkpoint combinado `460c16c`](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47665206972/job/146131504519) aprovou 85 testes, incluindo cinco testes de estado de activação e rollback. A prova positiva de ficheiro no GitHub MCP oficial ficou por executar sem credencial de ensaio. O primeiro job de instalador deste checkpoint encontrou o teste Playwright sem a preparação necessária no runner de candidatos. A instalação da biblioteca empacotada passa a ocorrer antes da regressão e o teste usa esse mesmo runtime.
