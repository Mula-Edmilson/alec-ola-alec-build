# Integração Windows da revisão `039abd9`

Revisão completa `039abd916d30728b0b4d04ef472072f6dc7b4cb6`. Execução de 6 de Dezembro de 2026 no runner Windows x64. [Workflow de integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47662011116/job/146121444948).

| Prova | Resultado observado | Limite da evidência |
| --- | --- | --- |
| Suítes executadas | 45 + 19 + 6 + 3 = 73 testes aprovados, zero falhas e zero omissões | Integração automatizada no runner Windows |
| Despacho persistente | A escrita activa terminou e foi verificada, a seguinte ficou por despachar depois do reinício. Um registo ilegível manteve o despacho suspenso. | Motor e disco do runner, verificação do painel instalado pendente |
| Nome inexistente | O teste consultou o catálogo real do Menu Iniciar e confirmou ausência do executável. | Resolução Windows, sem aceitação acústica |
| MCP | Descoberta e leitura por processo stdio real. Descoberta por Streamable HTTP autenticado em loopback. O caso negativo verificou aprovação explícita e recusou URLs fora da política. | Cliente e servidores de teste, cenário 09 do utilizador pendente |
| GitHub | A API do GitHub respondeu às leituras de repositório, branch e Actions. Um repositório fora da lista foi recusado. | Leitura autenticada na CI, cenário 10 de escrita pendente |
| Missão composta | O motor verificou um ficheiro real no Windows, um recibo SHA-256 de uma leitura MCP stdio e a identidade e conclusão do run GitHub `47661505483`. | Prova da composição no motor, cenário 11 no Desktop instalado pendente |

O [protocolo Latitude](../../../ALEC-LATITUDE-ACCEPTANCE.md) define a campanha no equipamento físico. Esta execução fornece evidência de regressão sobre a revisão indicada.
