# Fronteiras de confiança da integração 1.0

A [MASTER MISSION](MASTER_MISSION.md) define as regras R1 a R9. A [matriz](../ALEC-REQUIREMENTS-MATRIX.md) regista os gates de aceitação.

| Fronteira | Ameaça | Controlo existente e evidência | Trabalho de aceitação |
| --- | --- | --- | --- |
| Processo evolutivo → host | Código gerado acede a ficheiros, rede, credenciais ou cria processos descendentes. | As propostas são armazenadas em quarentena como dados do manifesto. | Isolamento efectivo do sistema operativo, broker, testes negativos e limites de recursos. |
| Processo evolutivo → Trust Kernel | Alteração da política, evidência, auditoria ou referência para auto-aprovação. | As regras reservam a alteração ao processo humano autorizado. | Referência protegida, verificação independente, auditoria append-only e bloqueio de activação comprovados. |
| MCP → planeador | Descrições ou saídas remotas tentam instruir o agente. | A descoberta devolve identificadores aprovados. A etapa de missão guarda recibo textual em SHA-256, servidor e ferramenta. | Ensaios de injecção ponta a ponta com o servidor autorizado e credenciais protegidas no Desktop. |
| ALEC → GitHub | Operação cruza o âmbito de repositório ou usa credencial privilegiada. | GET com destino fixo e âmbito explícito. A CI confirmou a recusa fora da lista. | Credencial de âmbito mínimo, branches autorizadas, PR auditável e protecção de branches no ensaio de escrita. |
| Checkpoint → processo relançado | Retoma repete efeito ou ignora suspensão. | Gravação de estados e suspensão por omissão perante registo ilegível. Teste Windows com escrita efectiva e reinício do motor. | Reinício integral do Desktop, observação independente do efeito e recuperação da versão anterior. |
| Canal de distribuição → Desktop | Binário, manifesto e assinatura divergem, ou uma versão parcial é activada. | A 0.8.5 assinada permanece a referência de migração. | Assinatura original autorizada, comparações dos bytes e migração real entre versões. |

[Provas da integração Windows `039abd9`](acceptance/evidence/039abd9-windows.md).
