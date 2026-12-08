# Aceitação física no Latitude 5420

Usa um perfil Windows de teste e ficheiros sem dados pessoais. Identifica cada ensaio pelo commit do candidato e pelo SHA-256 do instalador. O candidato disponível para começar a recolha é `4012b6d`; repete os testes críticos no candidato final antes de fechar a aceitação. [Pacote de ensaio e SHA256.txt](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47667046621/artifacts/15995299686)

## Preparação

1. Extrai o ZIP. Abre PowerShell na pasta extraída e executa `Get-FileHash -Algorithm SHA256 -LiteralPath '<caminho do setup.exe>'`. Compara o valor com a linha correspondente de `SHA256.txt` antes de instalar.
2. Usa a edição assinada `ALEC-Desktop-0.8.5-Preview-x64-setup.exe` como referência de desempenho e actualização. O seu SHA-256 é `691fb1098f0bc35b33586cd69fdd8e3713d5b6a088c2e1a488de60434b2210bf`. [Release 0.8.5 e ficheiros de verificação](https://github.com/Mula-Edmilson/alec-ola-alec-build/releases/tag/v0.8.5)
3. Cria `Documentos\ALEC-Acceptance` e autoriza a pasta no painel. No Bloco de Notas escreve `Projecto Alfa · 17 unidades verificadas` e imprime para `Alfa.pdf` com Microsoft Print to PDF. Usa um destino novo em cada tentativa.

## Voz e paridade

1. Em **Escuta → Conversação**, selecciona o microfone e confirma o controlo por voz. Em **Escuta → Mãos livres → Activação do Live por voz**, activa **Reconhecer expressões do Live**, define `Ok ALEC` e `Tchau ALEC` e guarda.
2. Com o Live desligado, diz uma vez `Ok ALEC`. Regista a hora, se o Live abriu e a latência até ao estado de escuta. Com a sessão ligada e em escuta, diz `Tchau ALEC`. Regista se a sessão terminou. Se tiveres de repor o estado com o botão, regista primeiro a tentativa falhada. Faz 20 tentativas por expressão, distribuídas entre silêncio e ruído habitual.
3. No estado inactivo, lê «Ok, vamos» e «Liga a luz» e conversa normalmente. Com o Live ligado, lê «Até logo» e «Continua». Regista cada falso positivo. Calcula a taxa de reconhecimento por expressão a partir dos positivos válidos e conserva a contagem de falhas. O critério da missão é pelo menos 95% de reconhecimento.
4. Durante uma resposta falada do Live, diz «Pára, quero fazer outra pergunta» e regista se a reprodução parou e o tempo até parar. Repete durante uma missão e confirma no painel se a missão continuou ou foi cancelada de acordo com o pedido.
5. Repete em modo Normal e em Live «Abre o Explorador de Ficheiros», «Abre o VLC», «Traz o Explorador para a frente» e a missão documental abaixo. Confirma pelo Gestor de Tarefas e pela janela real o efeito, a reutilização e o estado final. Guarda falhas, duplicações e confirmações falsas. Usa a [bateria fixada de 100 pedidos por modo](docs/acceptance/PRECISION-CORPUS.md) para medir o limiar de 99%.

## Word, reinício e execução no Desktop

1. Em **Habilidades → Missões → Criar resumo de documento**, indica o caminho absoluto de `Alfa.pdf` e de `Resumo-01.docx`. Com Word instalado, selecciona **Abrir no Word para revisão**. Cria e inicia a missão.
2. Confirma que o DOCX existe, que o texto inclui as 17 unidades e que a janela visível do Word contém o documento no destino indicado. Em **Ficheiro → Informações**, verifica o caminho completo. Guarda o estado e os passos da missão no painel.
3. Cria uma segunda missão com outro destino e um PDF textual com mais páginas. Inicia, pede pausa e espera pelo estado **Em pausa**. Sai do ALEC pelo ícone da área de notificação. Confirma no Gestor de Tarefas que Desktop e sidecar terminaram. Reabre, retoma e confirma que os passos verificados conservaram o estado e que foi criado um único DOCX. Regista a versão, o passo em curso e o estado antes e depois. Faz também um ensaio de cancelamento durante a execução e confirma que os passos posteriores ficam pendentes.

## Percepção e carga

1. No Bloco de Notas, escreve `ALVO ALEC 17` e deixa a janela parcialmente visível. Pede «Localiza o texto ALVO ALEC 17 e desenha uma caixa à volta dele». Guarda uma captura do alvo e do traçado. Repete com a janela noutro monitor e com escalas diferentes. Regista as escalas, as resoluções e qualquer desvio ou marca no monitor errado.
2. Para cada versão, aplica as cargas, repetições e parâmetros do [protocolo de desempenho](ALEC-RESOURCE-PROTOCOL.md). Deixa o painel visível e o Live e Remote desligados no cenário Idle. Executa o mesmo script e as mesmas cargas nos dois binários. Conserva os JSON do colector e os tempos de voz, missão e cancelamento. Para Remote, usa o mesmo telefone e um ficheiro de teste de conteúdo conhecido. Compara o SHA-256 de origem e destino e testa a webcam com a autorização correspondente.

## Auto-Heal — aceitação física Normal/Live

No candidato exacto identificado pelo SHA do commit e SHA-256 do instalador, com perfil de ensaio e manutenção autorizada, pede nos dois modos a consulta de saúde das missões e o diagnóstico do Auto-Heal. Conserva os resultados reais e confirma que a mesma versão do módulo autorizado é usada. Reinicia o Desktop e repete. A recuperação de falhas injectadas deve ser feita exclusivamente pelo ensaio AppContainer em directoria temporária; não adulterar binários instalados, Trust Kernel nem perfil pessoal. O teste de recuperação de baseline sem versão anterior disponível é complementar à regressão de rollback e à verificação de isolamento. A aprovação da CI não substitui o teste físico ou demonstra reparação geral de código do host. Regista discrepâncias e não credita ensaios não efectuados.

### Bloco integrado Auto-Heal

No novo candidato, com acções locais e manutenção autorizadas, pede em Normal e Live: «Usa alec_js_repair, acção mission_health», «Usa alec_js_repair, acção cognitive_health» e «Usa alec_js_repair, acção skill_health». Confirma estado observado, identificador, digest e contagens; os três módulos devem estar activos (consultar estado Auto-Heal). O perfil cognitivo precisa da fonte de missões disponível; sem aprendizagem autorizada a contagem pode ser zero. A consulta reflecte checkpoints e inventário locais, não efeitos externos novos. Não repetir missões para obter contagens.

A recuperação automática limita-se às funções puras de agregação dos checkpoints, lições e inventário de competências que o build aprovou, mais os contratos externos previamente autorizados. CI/Windows deve confirmar divergência real fora dos fixtures, rollback e reposição do original quando a cópia primária e de recuperação estiverem danificadas. Não alterar o executável, Trust Kernel, políticas, ficheiros do utilizador nem o repositório pelo runtime. A recuperação de lógica arbitrária fora desta fronteira não foi implementada.
