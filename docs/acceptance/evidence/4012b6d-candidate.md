# Candidato Windows x64 do ecossistema MCP

Código `4012b6d3295effe42599a872fe35dba3d5618f51`, branch `alec-100-cognitive-intelligence`. A 6 de Dezembro de 2026, o [job Windows de instalação](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47667046621/job/146137312837) aprovou a regressão geral do sidecar, o teste do browser empacotado com Edge real, os 40 testes automatizados da sessão nativa de voz, a compilação NSIS e a verificação da instalação e auxiliares. O [job de integração](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47667046634/job/146137312261) aprovou 87 testes e deixou por executar o caso positivo autenticado contra o GitHub MCP oficial.

[Descarregar ZIP do candidato x64 e SHA256.txt](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47667046621/artifacts/15995299686). SHA-256 do ZIP `443ff7d95a5e8b435a19ae354ff2cd49b4cfe170bcd9dfce625adbaff9da020a`, conferido entre o registo de upload e a ficha do artefacto Actions. A versão efectiva do setup neste pacote é 0.8.5. Para conferir o executável, extrai o ZIP, calcula o SHA-256 do setup e compara com `SHA256.txt`. Segue o [roteiro do Latitude](../../../ALEC-LATITUDE-ACCEPTANCE.md) e a [bateria de precisão](../PRECISION-CORPUS.md).

| Repouso no mesmo runner Windows | Amostras | CPU média | Memória privada média | Pico privado | Working set médio |
| --- | ---: | ---: | ---: | ---: | ---: |
| Referência assinada 0.8.5 | 10 | 0% | 337,33 MiB | 361,92 MiB | 627,71 MiB |
| Candidato `4012b6d` | 10 | 0% | 350,28 MiB | 371,77 MiB | 639,39 MiB |

Árvore de processos recolhida via CIM. O aumento de memória privada média foi de 3,84%. Dados medidos em repouso num runner. O ensaio de actualização in-place ficou por executar porque esta pipeline interna não activou o ambiente de assinatura. Faltam as medições comparáveis no Latitude 5420, os ensaios acústicos, o GitHub MCP autenticado e o gate da migração para a versão efectiva 1.0.0.
