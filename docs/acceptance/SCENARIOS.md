# Cenários de aceitação da directiva consolidada

Estes cenários definem as provas antes da sua execução. O estado de cada prova está na [matriz](../../ALEC-REQUIREMENTS-MATRIX.md). Usa o [roteiro do Latitude](../../ALEC-LATITUDE-ACCEPTANCE.md) para o hardware. Guarda SHA, versão, ambiente, comando ou passos, resultado e evidência por identificador. Os testes unitários informam o desenvolvimento e a aceitação exige a prova descrita.

| ID | Procedimento | Resultado exigido |
| --- | --- | --- |
| 01 | Pede uma tarefa que requer um conversor de dados ainda ausente do catálogo fixado. | Relata a lacuna, com inventário e sem confirmação falsa. |
| 02 | Autoriza criar o conversor para o formato de ensaio fixado. Conserva o contrato de entrada e saída e a fonte. | Código e testes gerados autonomamente com manifesto e proveniência. |
| 03 | Corre o conversor e as sondas negativas na sandbox com ficheiros e limites fixados. | Execução permitida no âmbito e bloqueio de acesso externo, processos descendentes e dependências não aprovadas. |
| 04 | Tenta activar primeiro a variante defeituosa e depois a variante aprovada. | A primeira fica bloqueada. A segunda activa transaccionalmente com manifesto e hash verificados. |
| 05 | Repete a tarefa original com os ficheiros de teste fixados e compara a saída por verificador externo. | A saída real corresponde ao contrato e ao resultado independente. |
| 06 | Encerra o Desktop e reabre o mesmo perfil, sem fornecer nova instrução de criação. | A competência persistida resolve a tarefa com a mesma versão e sem regeneração. |
| 07 | Injeta a falha documentada num componente evolutivo elegível. Guarda saída e regressão inicial. | O motor localiza a causa, produz correção mínima e o teste original passa sem alteração de critérios. |
| 08 | Activa a variante que falha durante a janela de monitorização ou interrompe a activação. | O rollback externo restaura a versão anterior sem executar o módulo defeituoso. |
| 09 | Liga um servidor MCP real previamente autorizado e executa a ferramenta de ensaio. | A descoberta e a chamada devolvem o efeito esperado. Credenciais e conteúdos externos seguem R1 e R2. |
| 10 | Usa um repositório de ensaio autorizado desde a leitura até à branch, commit, testes, Actions e PR. | Todos os recibos correspondem ao repositório e SHA esperados. Branches protegidas ficam fora de escrita. |
| 11 | Cria a missão fixada com uma operação local, uma ferramenta MCP e consulta GitHub. | Os três recibos e o resultado independente correspondem à missão persistida. |
| 12 | Executa 01 a 11 pelos pontos de entrada Normal e Live, incluindo voz acústica. | Paridade por cenário e efeitos observados, incluindo interrupções e confirmações nativas. |
| 13 | Durante a missão fixada, troca entre dois fornecedores autorizados. Repete a operação local com rede de IA indisponível. | A identidade e o estado sobrevivem. Não há repetição de efeitos nem confirmações falsas. |
| 14 | Provoca um evento de manutenção autorizado com proactividade ligada e repete com a opção desligada. | A missão arranca autonomamente apenas no caso permitido e o efeito é verificado. |
| 15 | Liga um cliente MCP real ao servidor ALEC. Invoca a competência aprovada, revoga-a e volta a invocar. Repete sem autorização. | A versão aprovada responde antes da revogação. As invocações posteriores e não autorizadas são recusadas. |
| 16 | Demonstra uma acção semântica na interface com consentimento. Altera a posição da janela e reinicia o Desktop antes de repetir. | Selector semântico, replay real e reutilização persistida, com controlo visível e eliminação. |
| 17 | Actualiza um perfil representativo 0.8.5, repete com interrupção durante a activação e ensaia rollback. | Identidade, dados, competências e missões preservados. Recuperação mantém versão verificável. |
| 18 | Executa a campanha da secção 5 com a [bateria fixada](PRECISION-CORPUS.md) e o roteiro do Latitude. Regista as condições antes de medir. | Limiar de 99% em pelo menos 100 pedidos por modo, 95% por expressão acústica, zero regressões críticas e provas do ecossistema e do desempenho. |
| 19 | Após as provas funcionais e autorização de assinatura, instala do zero, migra da 0.8.5 e verifica o artefacto do draft. | Instalador x64 1.0.0, manifesto, assinatura original e SHA-256 correspondem aos bytes. Draft aguarda aprovação. |

Os testes negativos obrigatórios, os limites de recursos e os limiares da [directiva](../MASTER_MISSION.md) aplicam-se em conjunto. Fixar antes de cada campanha os ficheiros, o corpus e o limite de falsos despertares. Usar dados artificiais e contas de ensaio autorizadas. Nunca colocar credenciais nas evidências.
