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

## Instalador de ensaio, voz e desempenho

A pipeline Windows da mesma revisão aprovou a compilação x64, a instalação dos componentes e os 40 testes nativos de sessão de voz. O instalador mantém a versão interna 0.8.5. O pacote inclui `SHA256.txt` para a verificação local do setup. SHA-256 do ZIP registado pelo Actions `0970e497a206ae91c4d31330c5832715bcd5f7b766df49cad527584407992aad`. [Job Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47662011072/job/146121507138) · [Pacote Windows x64](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47662011072/artifacts/15992753921).

| Repouso no runner | Amostras | CPU média | Memória privada média | Pico privado | Working set médio |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.8.5 assinada | 10 | 0% | 346,64 MiB | 363,22 MiB | 635,08 MiB |
| Candidato `039abd9` | 10 | 0% | 356,97 MiB | 368,75 MiB | 638,77 MiB |

O colector Windows obteve a árvore de processos por CIM. A memória privada média subiu 2,98% e o pico subiu 1,52%. O job deixou por executar o ensaio de actualização in-place, reservado ao percurso de build assinada. As medições do runner apoiam o desenvolvimento. A aceitação requer migração para a versão efectiva 1.0.0 e a campanha física no Latitude.
