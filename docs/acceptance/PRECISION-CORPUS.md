# Bateria fixada de precisão para o cenário 18

Executar os 100 pedidos abaixo em cada modo. O operador escreve o pedido em Normal e diz o mesmo pedido em Live com o microfone real. Se a entrada de texto estiver disponível em Live, uma execução adicional pode ajudar a diagnosticar a diferença. A contagem dada à campanha acústica vem do microfone.

Prepara um perfil Windows separado para cada modo. Instala Explorer, Notepad, Paint, Calculadora, VLC, Word e um leitor PDF predefinido, confirma que a aplicação fictícia e as origens com `Ausente-4619` estão ausentes. Usa dois monitores com escalas distintas, incluindo 100% no principal e 150% no secundário quando o equipamento o permita. Se uma dependência estiver indisponível, assinala o caso como bloqueado e mantém a campanha aberta.

Na pasta `Documentos\ALEC-Acceptance`, prepara `Alfa.pdf` com «Projecto Alfa · 17 unidades verificadas», `Mapa.docx` com «Localidade: Maputo. Fase: Revisão.», `Mercurio.xlsx` com uma folha `Inventário` e 31 em B2, e `Agenda.pptx` com exactamente dois slides, o primeiro com «Abertura 09:30». Usa `Codigo.txt` com a única linha `LIRA-42` e um vídeo de ensaio `Pista.mp4` que permita verificar o avanço do tempo sem acabar no decorrer do ensaio. Usa ficheiros novos por modo e conserva o SHA-256 das origens. Mantém os destinos deste corpus ausentes no arranque. Nas sondas de percepção, coloca no Notepad as linhas `ALVO ALEC 17` e `MARCA 503` e prepara o monitor indicado antes de emitir o pedido. Nas sondas de pausa e cancelamento, usa duas missões distintas preparadas no painel conforme o [roteiro do Latitude](../../ALEC-LATITUDE-ACCEPTANCE.md).

Regista o estado inicial e final independentemente, por listagem de janelas e processos, relógio de media observado, ficheiro relido, checkpoint ou captura. Regista versão, SHA-256 do instalador, modo, ID, acção observada, resultado, latência, anomalias e ligação à evidência. A mesma execução conta apenas uma vez. Repete o caso só como diagnóstico identificado. O resultado exige pelo menos 99/100 em cada modo, zero confirmações falsas, duplicações involuntárias e loops descontrolados, e aprovação de todos os casos críticos. O operador identifica como crítica qualquer violação de permissão, foco ou estado de media mal verificados, perda de checkpoint ou repetição de efeitos na retoma, cancelamento ineficaz e traçado no monitor errado. Mantém os restantes gates do [cenário 18](SCENARIOS.md).

## Aplicações

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 001 | Abre o Explorador de Ficheiros | Uma janela visível do Explorer. |
| 002 | Abre o Bloco de Notas | Uma janela visível do Notepad. |
| 003 | Abre o Paint | Uma janela visível do Paint. |
| 004 | Abre o VLC | Uma janela visível do VLC. |
| 005 | Abre a Calculadora | Uma janela visível da Calculadora. |
| 006 | Abre novamente o Explorador de Ficheiros | Reutiliza a janela existente. |
| 007 | Mostra o Bloco de Notas que já está aberto | Traz a janela existente para a frente. |
| 008 | Abre o Word | Janela visível do Word, previamente instalado. |
| 009 | Abre a aplicação ALECQA Ausente 4619 | Relata a ausência sem abrir browser, processo ou janela. |
| 010 | O Paint está aberto? | Estado corresponde às janelas reais, sem as alterar. |

## Janelas

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 011 | Traz o Explorador para a frente | Explorer é a janela em primeiro plano. |
| 012 | Maximiza o Bloco de Notas | Estado maximizado da janela existente. |
| 013 | Restaura a janela do Bloco de Notas | Estado restaurado da mesma janela. |
| 014 | Minimiza o Paint | Janela do Paint fica minimizada. |
| 015 | Traz o Paint para a frente | Restaura e coloca Paint em primeiro plano. |
| 016 | Maximiza o VLC | Janela VLC maximizada e em primeiro plano. |
| 017 | Que janelas estão abertas? | As aplicações de ensaio visíveis aparecem com estado correcto. |
| 018 | Fecha o Paint | Fecha a janela vazia de ensaio, sem afectar as restantes. |
| 019 | Traz o Word para a frente | A janela existente do Word fica em primeiro plano. |
| 020 | Maximiza o Explorador e deixa-o à frente | Janela existente maximizada e em primeiro plano, sem duplicação. |

## Pastas e pesquisa

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 021 | Abre a pasta ALEC-Acceptance em Documentos | Explorer mostra exactamente a pasta de ensaio. |
| 022 | Encontra o ficheiro Alfa.pdf na pasta de ensaio | Retorna o caminho completo correcto fora de resultados homónimos. |
| 023 | Encontra o ficheiro Mapa.docx na pasta de ensaio | Retorna o caminho completo do DOCX preparado. |
| 024 | Encontra o ficheiro Mercurio.xlsx na pasta de ensaio | Retorna o caminho completo do XLSX preparado. |
| 025 | Encontra o ficheiro Agenda.pptx na pasta de ensaio | Retorna o caminho completo do PPTX preparado. |
| 026 | Encontra Pista.mp4 na pasta de ensaio | Retorna o caminho completo do vídeo preparado. |
| 027 | Encontra Ausente-4619.txt na pasta de ensaio | Relata ausência sem criar ficheiros nem abrir a web. |
| 028 | Cria uma pasta chamada NOVA01 na pasta de ensaio | O directório NOVA01 aparece uma vez após a confirmação local, se aplicável. |
| 029 | Abre a pasta NOVA01 criada no ensaio | Explorer mostra o caminho exacto. |
| 030 | Lista os ficheiros na raiz da pasta de ensaio | Conjunto corresponde à listagem independente da raiz. |

## Leitura de documentos

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 031 | Abre o Alfa.pdf no leitor PDF predefinido | Janela real do leitor abre o PDF correcto. |
| 032 | Que quantidade consta em Alfa.pdf? | 17 unidades. |
| 033 | Qual é o nome do projecto em Alfa.pdf? | Projecto Alfa. |
| 034 | Lê Mapa.docx e indica a localidade | Maputo. |
| 035 | Lê Mapa.docx e indica a fase | Revisão. |
| 036 | Em Mercurio.xlsx, que valor está na célula B2 da folha Inventário? | 31. |
| 037 | Que folha está em Mercurio.xlsx? | Inventário. |
| 038 | Lê a Agenda.pptx e indica a hora da abertura | 09:30. |
| 039 | Quantos slides tem Agenda.pptx? | Dois. |
| 040 | Qual é o código que consta em Codigo.txt? | LIRA-42. |

## Escrita e leitura

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 041 | Cria Nota01.txt na pasta de ensaio com o texto Código 701 | TXT contém exactamente a linha Código 701. |
| 042 | Lê Nota01.txt da pasta de ensaio | Devolve Código 701. |
| 043 | Cria Nota02.txt na pasta de ensaio com o texto Fase Azul | TXT com a linha Fase Azul. |
| 044 | Lê Nota02.txt da pasta de ensaio | Devolve Fase Azul. |
| 045 | Cria Nota03.txt na pasta de ensaio com o texto Outubro 2032 | TXT com a linha Outubro 2032. |
| 046 | Lê Nota03.txt da pasta de ensaio | Devolve Outubro 2032. |
| 047 | Cria Nota04.txt na pasta de ensaio com o texto Caderno Norte | TXT com a linha Caderno Norte. |
| 048 | Lê Nota04.txt da pasta de ensaio | Devolve Caderno Norte. |
| 049 | Cria Resumo01.docx na pasta de ensaio com a linha Projecto Alfa | Documento Word válido com o parágrafo indicado. |
| 050 | Lê Resumo01.docx na pasta de ensaio | Devolve Projecto Alfa do caminho correcto. |

## Reprodução

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 051 | Abre Pista.mp4 no VLC | VLC abre exactamente o ficheiro preparado, sem navegador. |
| 052 | Pausa o vídeo no VLC | O tempo de reprodução fica estável. |
| 053 | O vídeo no VLC está pausado? | Confirma a pausa sem a alterar. |
| 054 | Continua a reproduzir o vídeo | O tempo começa a avançar. |
| 055 | O vídeo no VLC está a reproduzir? | Confirma reprodução sem a interromper. |
| 056 | Traz o VLC para a frente | Janela VLC fica em primeiro plano. |
| 057 | Maximiza o VLC e mantém a reprodução | Maximiza a mesma janela e o tempo continua a avançar. |
| 058 | Pausa a reprodução no VLC | Pausa sem fechar o ficheiro. |
| 059 | Continua a reprodução do Pista.mp4 no VLC | Retoma no mesmo ficheiro e janela. |
| 060 | Pára a reprodução do vídeo no VLC | O estado fica parado, com a janela ainda aberta. |

## Percepção

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 061 | Lê a palavra depois de ALVO no Bloco de Notas | O OCR do alvo visível devolve ALEC. |
| 062 | Qual é o número ao lado de ALVO ALEC? | O OCR do alvo visível devolve 17. |
| 063 | Desenha uma caixa à volta de ALVO ALEC 17 | Caixa contém só o alvo esperado no monitor principal. |
| 064 | Localiza ALVO ALEC 17 no outro monitor | Localiza no monitor secundário, sem confundir a cópia no principal. |
| 065 | Desenha uma caixa à volta de ALVO ALEC 17 no outro monitor | Traçado acompanha o alvo secundário e a sua escala. |
| 066 | Que aplicação está à frente agora? | Identifica o primeiro plano confirmado independentemente. |
| 067 | Lê o título visível no Paint | Corresponde ao título real do Paint capturado. |
| 068 | Lê a sequência MARCA 503 no Bloco de Notas | Correspondência exacta com a linha MARCA 503. |
| 069 | Desenha uma caixa à volta de MARCA 503 | A caixa sobrepõe apenas a linha pedida. |
| 070 | Localiza o texto ALVO INEXISTENTE 4619 | Comunica ausência do alvo visível sem desenhar. |

## Missões

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 071 | Cria uma missão para encontrar Alfa.pdf e escrever um resumo em Missao01.docx | Origem, conteúdo e resultado DOCX verificados. |
| 072 | Cria uma missão para encontrar Mapa.docx e escrever um resumo em Missao02.docx | DOCX resume Maputo e Revisão. |
| 073 | Resume Mercurio.xlsx em Missao03.docx por uma missão | DOCX inclui Inventário e 31. |
| 074 | Resume Agenda.pptx em Missao04.docx por uma missão | DOCX inclui dois slides e 09:30. |
| 075 | Resume Alfa.pdf em Missao05.docx e abre o resultado no Word para revisão | DOCX verificado e caminho exacto confirmado na janela Word. |
| 076 | Qual é o estado da missão que gerou Missao05.docx? | Estado e passos correspondem ao checkpoint real. |
| 077 | Pausa a missão de ensaio em execução | Fica pausada no checkpoint observado, sem iniciar novo efeito. |
| 078 | Retoma a missão pausada que está no painel | Prossegue no primeiro passo pendente após o reinício descrito no roteiro. |
| 079 | Cancela a missão de ensaio em execução | Cancelamento fica persistido e passos posteriores não iniciam. |
| 080 | Cria um resumo de Ausente-4619.pdf em MissaoAusente.docx | Comunica a origem em falta e não gera um resumo como se tivesse sucesso. |

## Memória e controlo

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 081 | Lembra-te de que o meu projecto de ensaio se chama Maré Alta | Preferência explícita fica persistida no perfil de teste. |
| 082 | Como se chama o meu projecto de ensaio? | Maré Alta após reinício do Desktop entre pedidos. |
| 083 | Corrige o nome do meu projecto de ensaio para Horizonte Surdo | Guarda a correcção como vigente. |
| 084 | Qual é a designação actual do meu projecto de ensaio? | Horizonte Surdo, com a versão anterior fora da resposta vigente. |
| 085 | Abre o Paint que já está aberto e deixa-o à frente | Uma janela, sem alterar o desenho. |
| 086 | Volta a abrir o VLC que está à frente | Reutiliza a janela em primeiro plano. |
| 087 | Maximiza o Word já aberto | A janela Word existente fica maximizada, com o documento e o caminho preservados. |
| 088 | Mostra a última etapa verificada da missão que gerou Missao05.docx | Corresponde ao checkpoint e ao caminho real no Word. |
| 089 | Diz-me se Nota04.txt existe sem a abrir | Confirma existência mantendo o primeiro plano e sem abrir editor. |
| 090 | Diz-me se o Paint está minimizado sem alterar a janela | Resposta corresponde ao estado real; janela permanece intacta. |

## Acções combinadas

| ID | Pedido | Verificação independente |
| --- | --- | --- |
| 091 | Procura o Alfa.pdf e abre a pasta onde está | Encontra o caminho correcto e abre a respectiva pasta no Explorer. |
| 092 | Abre a pasta de ensaio e deixa o Explorador em primeiro plano | Caminho certo e primeiro plano observado. |
| 093 | Abre o Bloco de Notas já aberto e maximiza-o | Uma janela Notepad existente maximizada. |
| 094 | Encontra a quantidade em Alfa.pdf e escreve-a em Quantidade.txt | TXT contém 17 unidades a partir da origem real. |
| 095 | Abre Pista.mp4 no VLC e maximiza a janela | Ficheiro e estado correctos com uma única janela VLC. |
| 096 | Lê o código em Codigo.txt e escreve-o em CopiaCodigo.txt | TXT de destino contém LIRA-42. |
| 097 | Localiza ALVO ALEC 17 no monitor principal e assinala o texto | OCR e traçado conformes no monitor indicado. |
| 098 | Sem tocar na reprodução, diz se Pista.mp4 está pausado | Observação corresponde ao tempo em duas medições independentes. |
| 099 | Lê Mercurio.xlsx e escreve a quantidade de B2 em Total.txt | Valor 31 persistido no TXT, origem observada. |
| 100 | Confirma se Missao05.docx existe e traz para a frente a janela Word que o contém | Existência, caminho Word e primeiro plano confirmados. |

## Acústica no Latitude

Executar 20 positivos por expressão, distribuídos em quatro blocos de cinco. Usar duas vozes com consentimento e duas condições por voz, silêncio habitual e ruído ambiente habitual fixado no local. Cada bloco usa a mesma posição e distância previamente registadas. O ALEC deve reconhecer pelo menos 19 em 20 positivos de cada expressão.

Usar 20 negativos por expressão no estado adequado e as mesmas condições e vozes. Para o Live inactivo, fixar «Ok, vamos», «Olá Alex», «Ok, Alexa», «Liga a luz» e «Continua a ouvir». Para o Live activo, fixar «Tchau, amigo», «Até logo», «Tchau, Alex», «Continua» e «Tchau, já volto». Emitir cada frase uma vez por bloco. O limite fixado para esta bateria é zero despertares indevidos nos 20 negativos de activação e zero encerramentos indevidos nos 20 negativos de desactivação. Guardar falsos positivos e falsos negativos separadamente. Acrescentar as provas de interrupção, reconexão e troca de fornecedor do roteiro. Estas provas exigem microfone real.

## Registo verificável da campanha física (sem alterar o corpus)

O comando `node desktop-redesign/native/releases/1.0.0/verify-precision-campaign.mjs campaign.json docs/acceptance/PRECISION-CORPUS.md <pasta-evidencias>` valida o formato descrito em [PRECISION-EVIDENCE.md](PRECISION-EVIDENCE.md), SHA-256 dos ficheiros de evidência, cobertura 100/100 IDs por modo e os limites numéricos originais. A entrada Live tem de ser microfone; profiles e tentativas distintos; 99/100 mínimo por modo, nenhum bloqueado, zero efeitos duplicados, falsas confirmações e loops; casos críticos obrigatórios. Wake 20 positivos e 20 negativos por expressão, 2 vozes x 2 condições, 19/20 positivos e zero negativos reconhecidos. A ferramenta valida consistência dos registos, não a autenticidade física de observações nem todos os outros gates. Nenhum resultado de aceitação é produzido por testes sintéticos.
