# Protocolo de desempenho — Dell Latitude 5420 (8 GB)

Usar a 0.8.5 Preview assinada como referência e o candidato interno identificado pelo commit e pelo SHA-256. Executar uma variante de cada vez no mesmo Latitude, ligado à alimentação, com o mesmo plano de energia, versão Windows, escalas, microfone, rede, modo de voz e fornecedor/modelo. Usar um perfil Windows de teste e dados artificiais. Registar versão, modo de alimentação, RAM, periféricos e número de repetição. Fechar as mesmas aplicações antes dos dois ensaios e aguardar 60 s após o arranque. Repetir três vezes em ordem alternada. Repetir a mesma duração, mesmo script de ensaio e mesmos ficheiros.

| Carga | Passos repetíveis | Amostras e intervalo |
| --- | --- | --- |
| Idle | Abrir painel, desligar Live e Remote, deixar painel visível. | 120 × 1 s |
| Live | Dizer «Ok ALEC», executar dez turnos em português com cinco interrupções, dizer «Tchau ALEC». Registar despertar, áudio recebido, barge-in e fim de escuta. | 180 × 1 s |
| Vision | Capturar a mesma janela com texto fictício, solicitar localização do alvo e verificar posição. Repetir em escalas iguais nos dois ensaios, com e sem segundo monitor. | 120 × 1 s |
| Mission | Usar o mesmo PDF textual sem dados pessoais, gravar num caminho novo e abrir o resultado no Word quando disponível. Medir etapas individuais. Na 0.8.5, usar o fluxo equivalente disponível e assinalar diferenças. | 180 × 1 s |
| Concurrent | Executar a missão anterior durante dez turnos Live. Interromper a fala a meio e verificar conclusão e continuidade da conversa. | 240 × 1 s |
| Remote | Emparelhar com o mesmo dispositivo de teste e repetir abrir estado, transferir o mesmo ficheiro de teste e aceder à webcam com autorização explícita. | 180 × 1 s |
| Soak | Alternar blocos de cinco minutos de repouso, Live e missão durante uma hora. Avaliar memória nos primeiros e últimos cinco minutos de repouso. | 1800 × 2 s |

Usar o PID do executável principal mostrado no Gestor de Tarefas. Manter a janela PowerShell aberta e iniciar o cenário a seguir ao colector.

```powershell
$alecProcessId = 1234 # Substituir pelo PID observado
.\desktop-redesign\native\releases\1.0.0\measure-alec-runtime.ps1 `
  -ProcessId $alecProcessId -Destination "$env:TEMP\alec-baseline-live-r1.json" `
  -Variant baseline-0.8.5 -Workload Live -Samples 180 -IntervalMilliseconds 1000
```

Para o candidato, usar `-Variant integration`, PID actual e ficheiro distinto. O colector amostra a árvore do Desktop e agrega por grupos de processos. O Remote no telefone e aplicações iniciadas independentemente ficam fora da árvore, pelo que o consumo desses processos exige outra medição quando relevante. Anotar saídas de processo, reinícios, erros do fornecedor e alterações no cenário. Contagens de erros e cancelamentos são parte do resultado.

Registar tempos sem guardar textos ditados nem credenciais. Medir entre início verificável e recibo verificável por operação. Para Live, medir do final da fala até ao início de resposta e desde a interrupção até à paragem de fala; para missões, até ao primeiro passo e ao resultado verificado. Comunicar mediana e p95 com o número de medições. Comparar CPU média, pico de memória privada, diferença de memória privada início–fim e crescimento durante o repouso pós-carga. O working set somado pode contar páginas partilhadas mais do que uma vez.

Os ensaios funcionais e acústicos neste Latitude estão pendentes. [Medições anteriores do runner](ALEC-PERFORMANCE-REPORT.md).

O colector usa CIM quando disponível e recorre à enumeração de processos Win32 quando o CIM falha. O campo `processTreeSource` identifica o modo em uso no fim da medição. A recolha continua a usar dados de processo locais e o relatório não inclui identificadores de processo, argumentos, credenciais ou conteúdo dos documentos. A alternativa foi verificada no Latitude 5420 com uma árvore de ensaio. Comparar a 0.8.5 e o candidato nas condições acima continua a exigir os dois executáveis e as respectivas cargas de trabalho.
