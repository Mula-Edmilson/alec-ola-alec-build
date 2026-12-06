# ALEC — medição de CPU e memória

Medição comparativa do painel em repouso, com voz e Remote desligados. A referência foi o instalador 0.8.5 da release assinada, validado pelo SHA-256 antes da instalação. Ambos correram no mesmo runner Windows, com quatro processadores lógicos e 15,99 GiB de RAM, em perfis de teste equivalentes. Cada execução tem dez amostras.

| Métrica | 0.8.5 de referência | Integração 1.0 | Diferença |
| --- | ---: | ---: | ---: |
| Memória privada média da árvore de processos | 339,10 MiB | 347,23 MiB | +8,13 MiB |
| Working set médio somado | 630,94 MiB | 635,78 MiB | +4,84 MiB |
| CPU média na escala da máquina, à precisão registada | 0,00% | 0,00% | 0,00 pp |

O working set somado pode contar páginas partilhadas mais de uma vez. Esta amostra em repouso observou aumento de memória no candidato; o resultado não estabelece melhoria de desempenho. Não houve ensaio de Live, transcrição, visão, missões sob carga ou do Latitude de 8 GB.

[Medição e artefacto de evidência](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614490952/artifacts/15972624919) · [Build Windows](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47614397096).

O [protocolo para o Latitude 5420](ALEC-RESOURCE-PROTOCOL.md) fixa as cargas, a recolha de latências e a configuração das duas versões. O colector separa categorias de processos, memória privada, CPU, picos e variação durante o ensaio.

## Continuação III — candidato `f5490f8`

| Métrica em repouso | 0.8.5 assinada | Candidato | Diferença |
| --- | ---: | ---: | ---: |
| Memória privada média | 335,08 MiB | 333,96 MiB | −1,12 MiB |
| Pico de memória privada | 360,00 MiB | 358,81 MiB | −1,19 MiB |
| Working set médio somado | 624,09 MiB | 628,02 MiB | +3,93 MiB |
| CPU média medida | 0,00% | 0,00% | 0,00 pp |

A comparação usou o mesmo runner Windows de 15,99 GiB, painel em repouso e dez amostras por versão. As diferenças nesta medição são pequenas e a recolha sob carga no Latitude continua pendente. [PNG, relatórios nativos e SHA-256](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47619305028/artifacts/15975128718).
