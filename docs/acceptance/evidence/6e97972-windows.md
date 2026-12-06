# Integração Windows da revisão `6e97972`

Revisão `6e97972d2f8a82deb840877b94a07ef37d6c1490`. [Job Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47666037805/job/146134100188). Executado em 6 de Dezembro de 2026.

| Suíte | Passaram | Por executar |
| --- | ---: | ---: |
| Precisão, persistência e ferramentas nativas | 45 | 0 |
| Estado de activação e rollback | 5 | 0 |
| Integração e percepção Windows | 19 | 0 |
| GitHub, MCP e protecção de credenciais | 13 | 1 |
| Microsoft Playwright MCP oficial e versão integrada no runtime ALEC | 2 | 0 |
| Documentos e catálogo Windows | 3 | 0 |
| Total | 87 | 1 |

O servidor Microsoft `v0.0.86` e a interface MCP do Playwright `1.65.1` empacotado pelo ALEC carregaram uma página servida localmente em Edge real. O perfil isolado funcionou com a sandbox do navegador activa. A duração dos ensaios incluiu arranque do processo e comunicação MCP, e mediu 6,26 s e 2,55 s respectivamente nesta execução. Estes valores descrevem o runner, sendo a comparação de recursos no Latitude uma prova própria.

O ensaio do servidor nativo leu memória aprovada e explicitamente partilhada a partir de um perfil persistente. Recusou a leitura de outra memória aprovada e recusou nova leitura depois de revogar a primeira. Outros testes no mesmo job exercitaram a missão nativa, autenticação HTTP loopback e stdio real. O cofre DPAPI persistiu a credencial sintética cifrada e recusou a reutilização para um endpoint diferente.

O GitHub MCP recusou pedidos com caminho ou referência inválidos e pedidos fora do repositório autorizado antes de obter a credencial. O caso positivo exige uma credencial real e foi identificado como por executar no log.

No [job de `4012b6d`](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47667046634/job/146137312261), as provas oficiais e empacotadas continuam obrigatórias. A pipeline do instalador executa a mesma prova na sessão de Windows usada pelo Edge e conserva o contexto de navegador isolado. O runner das restantes regressões continua a criar uma directoria pessoal de teste por suite.
