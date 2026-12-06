# Checkpoint — runtime restrito de programas de dados

Base: a95c6318399252afd235915259307560a9554122. Implementação e testes locais em Linux Node v22.16.0: 5/5 passaram. A primeira execução revelou JSON mal escapado no teste de texto inerte; a preparação desse payload foi corrigida com JSON.stringify, mantendo a asserção.

Comando: `node --test desktop-redesign/native/releases/1.0.0/alec-transform-runtime.test.mjs`.

O interpretador aceita uma linguagem JSON fechada de conversão de registos planos, com campos, literais, conversão numérica, normalização de texto, concatenação, igualdade e escolha condicional. Os programas não têm acesso a importações, rede, sistema de ficheiros, processos, ambiente ou dependências. O host limita bytes, linhas, campos, profundidade e nós; o gate compara resultados a pelo menos dois fixtures distintos de origem independente e não é uma prova de todos os comportamentos.

Esta implementação é um runtime de dados restrito, não uma sandbox de código JavaScript arbitrário. Não satisfaz sozinha o isolamento de sistema operativo exigido pela missão. Os testes foram escritos pelo implementador, não constituem demonstração de geração autónoma por um modelo real. Ainda falta integrar armazenamento/activação, política, interface, testes negativos OS e verificador independente no Desktop. Não se autoriza execução da fonte arbitrária em quarentena. Critérios 02–06, 07–08, 15, 17 continuam abertos. A CI Windows foi estendida sem remover gates existentes. A release permanece condicionada aos 19 critérios.
