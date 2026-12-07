# Bloco 03–05 — evidência e bloqueios de aceitação

Baseline 7c1ba65: [Integration](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47876501779) e [Windows Candidate](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47876501761) aprovados. Critérios originais de MASTER MISSION permanecem obrigatórios. Sem release ou assinatura.

| Área | Implementação nova e prova exigida | Estado |
|---|---|---|
| 03 Perfil / consentimento | Baseline aprovada; diagnóstico agregado local sem modelo; cadeia de fallback fixada | CI da continuação pendente |
| 03 Missões | Suspensão relida em cada dispatch, prova com dois ficheiros reais e reabertura | CI pendente |
| 04 Quarentena | Leitura fresca, limite, fsync, lock de escritor cooperativo; dois handles e corrupção | CI pendente |
| 05 Proactividade | Três falhas consecutivas por contrato por sessão, backoff e suspensão; restantes continuam | CI pendente |
| 03–05 Integração | Identidade standard, AppContainer real, corrupção real, recuperação periódica e missão persistente com lição de falha + sucesso | Workflow sandbox pendente; adapter de teste explícito |

## Limites que não se confundem com certificação

- Foundation: mediação/auditoria universal (incluindo Remote real e caminhos externos), recuperação Guardian após encerramento abrupto, anti-downgrade de versões antigas e comparação <=10% no equipamento físico.
- Fase 02: GitHub MCP oficial autenticado e broker de escrita num repositório privado de ensaio aprovado; painel visual e voz Normal/Live.
- Fase 03: dois fornecedores reais configurados no cofre local, troca durante uma missão com identidade/memória/checkpoints/deduplicação e rede de IA desligada; visão e áudio não presumidos equivalentes. Não há prova de raciocínio geral offline.
- Fase 04: síntese de código geral por modelo, testes independentes, execução em sandbox e activação/reutilização de novas capacidades fora da DSL restrita; não activar código em quarentena.
- Fase 05: diagnóstico/auto-reparação geral de código, iniciativa controlada e objectivos/agendamento/eventos persistentes; orçamento de manutenção actual reinicia com o processo.
- Fases 06–07: critérios 01–19 mantidos; 100 operações por modo, precisão >=99%, activação/desactivação acústica >=95%, ausência de falsos sucessos/duplicados/loops, orçamento no Latitude 5420 de 8 GB, migração final e assinatura. Testes CI não substituem provas físicas. Release requer autorização expressa.

## Dependências externas

Repositório privado de ensaio e credencial de menor privilégio; dois fornecedores IA funcionais no cofre local; acesso autorizado ao Latitude para testes físicos, áudio e comparação de desempenho. Não pedir tokens em texto no chat. Não usar o próprio repositório ALEC como alvo de escrita autónoma de ensaio. Não declarar concluído o que não foi demonstrado.



## Resultado da revisão consolidada ccf28f3

Os três workflows passaram. O log da sandbox confirma explicitamente o recibo transversal de identidade cognitiva, lição de falha, recuperação proactiva AppContainer real e retoma da missão por replan, sem modelo externo. Integração e Windows Candidate aprovados. Os limites e bloqueios anteriores permanecem. [Auditoria Fase 06](FINAL-ACCEPTANCE.md).
