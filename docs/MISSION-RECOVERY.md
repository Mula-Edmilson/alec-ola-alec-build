# Suspender missões e recuperar o estado

1. Abre o painel local autenticado de missões. Usa o controlo de suspensão global de despacho.
2. Confirma que a próxima etapa permanece pendente. Aguarda o resultado de verificação da etapa em curso. Regista o identificador da missão, o passo e qualquer estado incerto apresentado.
3. Se o Desktop foi encerrado, reabre-o com o mesmo perfil. Confirma que a suspensão permanece activa. O estado persiste no ficheiro `alec-missions-v1.json.dispatch.json` junto ao checkpoint `alec-missions-v1.json`.
4. Para deixar de executar uma missão específica, usa o cancelamento dessa missão no painel. Confere qualquer efeito externo que já tenha ocorrido antes de tentar uma compensação.
5. Após verificar os efeitos já produzidos, reactiva o despacho pelo painel. Retoma explicitamente a missão pretendida. Confirma que a primeira etapa a correr é a primeira ainda por verificar.

Se o registo de despacho estiver ilegível, preserva o checkpoint e o registo de despacho numa cópia antes de investigar o perfil. A ausência do ficheiro é o estado normal dos perfis anteriores à introdução da suspensão, pelo que removê-lo altera a política efectiva. Uma restauração de cópia exige identificar primeiro a versão e os efeitos que ficaram fora da cópia.

O controlo actual cobre o motor de missões. A reposição automática de código e a suspensão da autonomia evolutiva dependem do mecanismo de activação e rollback externo previsto na [directiva](MASTER_MISSION.md). A [prova Windows](acceptance/evidence/039abd9-windows.md) cobre a suspensão persistente no motor.
