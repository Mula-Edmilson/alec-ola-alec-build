# ALEC Live Visual Intelligence

Base certificada: a2a8e112491f1f205f82c13b88f43f848da1b969 — execução Windows 50058010931.
A integração é feita após os adaptadores de UI já verificados e antes da compilação.
Não altera a migração aprovada, Trust Kernel, updater, assinatura ou release.

## Utilização

- «Mostra-me imagens da Costa do Sol, Maputo.» A ferramenta local confirma a pesquisa pública, consulta Wikimedia Commons e apresenta até três miniaturas reais na interface. A resposta transmite metadados, não base64 ao modelo. Nenhum sucesso de apresentação é anunciado sem confirmação do renderer.
- Uma missão efectivamente iniciada apresenta os passos e quantos foram verificados; operações avulsas ficam num indicador compacto, e agentes em segundo plano aparecem no cartão de processos. É possível expandir, ocultar, fechar e abrir a gestão de missões original.
- Uma captura local já produzida por uma ferramenta pode ser aberta manualmente em Imagens, desde que seja um raster válido dentro do limite. Não acrescenta captação de ecrã ou câmara automática.
- Pausa, retoma e cancelamento de missões continuam no painel já protegido; o cartão não cria outro caminho de autorização. O cartão não é uma sessão de vídeo nem mostra logs/ficheiros privados em tempo real.

## Validação

`node --test upgrade/windows-064/live-visual.test.mjs` — 13 testes locais (Node 24/Linux), incluindo reconhecimento de fonte, imagem raster, licença, limites, cancelamento, estados reais, ausência de dados privados, e confirmação do renderer. As chamadas de rede são simuladas em testes; nenhuma foto do mundo real foi pesquisada durante os testes unitários.

`node upgrade/windows-064/live-visual.mjs upstream roamies-upgrade-evidence/live-visual-receipt.json` — seis ficheiros integrados com âncoras únicas e hash de conteúdo. Sintaxe verificada na base gerada recuperada da execução anterior (HTML do upstream fixado).

`node upgrade/windows-064/audit-live-visual.mjs upstream roamies-upgrade-evidence/live-visual` — validação real Edge no runner nativo, captura e relatório de três dimensões/DPI, ponte IPC, estado de mãos ocupadas, controlo estável, confirmação de imagem, missão e fecho. É um teste controlado com eventos de fixture, não substitui ensaio físico Live/Normal. Após a build, ensaiar pesquisa de imagem real e execução de missão no Latitude, bem como recolha do estado real e desempenho; sem release até autorização.

## Limites

Wikimedia Commons é o primeiro fornecedor, não inclui todas as imagens da internet. Não há streaming permanente nem reconstrução de ecrãs por IA; a visualização reflecte os sinais reais que já existem. Máximo de três imagens de 750 kB cada, seis candidatos por pesquisa, 18 s de prazo de rede. Nenhum dado de origem remota deve ser encaminhado para este cartão local. Dados de imagem ficam voláteis. Fechar liberta o conteúdo visual; os passos da missão seguem o motor original.
