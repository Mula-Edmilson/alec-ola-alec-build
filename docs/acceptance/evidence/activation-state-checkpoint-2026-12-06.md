# Checkpoint independente — estado de activação evolutiva (2026-12-06)

Base inspeccionada: ee9b05d30f488945c16ff62f75077908ffd46271. Unidade independente do Gateway MCP em desenvolvimento. Não altera os gates existentes.

- Código: desktop-redesign/native/releases/1.0.0/alec-evolution-activation-state.mjs.
- Testes: desktop-redesign/native/releases/1.0.0/alec-evolution-activation-state.test.mjs.
- Comando: `node --test desktop-redesign/native/releases/1.0.0/alec-evolution-activation-state.test.mjs`.
- Ambiente local Linux, Node v22.16.0: 5/5 testes unitários passaram, incluindo persistência em ficheiros reais e processo filho real que termina durante uma activação pendente.
- Verificadores injectados nos testes são controlados; não provam uma sandbox nem executam código gerado.
- Cobre parcialmente critérios 04, 06, 08 e 17. Nenhum é aprovado integralmente por este checkpoint.

Contrato: um ledger por competência, escritor único no host de confiança, directório protegido pelo host; as versões são identificadas por ID e digest. O host verifica independentemente o manifesto, os bytes, permissões e gate de isolamento, bem como o resultado da monitorização. A versão estável não muda antes de confirmação; na recuperação de uma activação interrompida, descarta-se o estado pendente; o rollback selecciona a versão anterior verificada sem executar a defeituosa. O checksum apenas detecta corrupção acidental e não constitui protecção contra adulteração hostil. A escrita usa ficheiro temporário, fsync e substituição; a prova de recuperação cobre saída de processo, não perda eléctrica.

Próximo passo: integrar o ledger no host de confiança com isolamento de ficheiros, processos, rede e credenciais; impor escritor único e identidade protegida; associar a confirmação ao gate independente e aos recibos reais de execução; ligar monitorização, rollback e auditoria; testar Windows e migração. Não expor activação directa ao runtime gerado. Não alterar binários assinados. Não marcar critérios PASSA antes da aceitação ponta a ponta.

A matriz oficial continua a ser ALEC-REQUIREMENTS-MATRIX.md. Todos os 19 critérios e requisitos originais continuam obrigatórios. Não se altera a release 0.8.5 nem se publica 1.0.0.
