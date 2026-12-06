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
