# Fase 07 — preparação do pacote 1.0.0 (sem release)

A Fase 06 permanece aberta: ver [FINAL-ACCEPTANCE.md](FINAL-ACCEPTANCE.md). A baseline ccf28f3 passou três workflows, mas o pacote interno ainda declarava 0.8.5. Esta intervenção prepara uma compilação interna com versão real 1.0.0 na configuração Tauri, sidecar, crate nativo e lock, preservando identidade do instalador, dependências e perfil. A CI verifica a versão do EXE instalado e o SHA-256 dos bytes exactos do pacote, e produz ALEC-internal-build.json com SHA Git, run ID, versão instalada, hash e tamanho. As provas de instalação e migração existentes continuam obrigatórias.

O nome INTERNAL e o recibo releaseAuthorized=false distinguem-no de um produto distribuível. Não instalar sobre o perfil pessoal: o mesmo número semver não permite confiar numa actualização posterior da edição assinada, e a versão interna não tem updater activo. Somente para CI/ambiente descartável. Nenhuma chave de assinatura, .sig, latest.json, draft, tag ou release é produzida por esta via. Não modificar a release 0.8.5.

## Gate final ainda aberto

Certificação funcional e de segurança, ensaios físicos e de desempenho, fornecedores reais, GitHub de ensaio e lacunas de engenharia listadas na Fase 06. Depois: autorização explícita de assinatura, configuração protegida original, verificação criptográfica Minisign dos bytes definitivos, rejeição de adulteração, validação do manifesto e instalação limpa/migração do binário exacto. A publicação é outra autorização. Não promover o artefacto interno, não renomeá-lo como release, não confundir o recibo de hash com uma assinatura.

CI da preparação pendente; não se declara instalador novo produzido até existir workflow aprovado.

## Resultado da build 5aa500a

[Integration](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47898822430) e [Windows Candidate](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47898822789) aprovados. Logs confirmam versão PE instalada 1.0.0, migração 0.8.5 com três ficheiros idênticos, identidade/voz/missão preservadas após reinício, Guardian e MCP. [Artefacto interno](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47898822789/artifacts/16096641128): instalador de 100913930 bytes, SHA-256 19b8092e6302b6912863b1ced89920f0f324ba3d74b7acefdb93267fc137abcc (recibo CI), zip digest c33377f092c96ad42a677c1cdbe71b93dd274d302044c64cddea22ccf5c7e16c (metadado GitHub). Não confundir os hashes. Integration 237/238 testes, zero falhas e um skip GitHub MCP autenticado.

Adicionada pipeline independente de instalação limpa que reutiliza exactamente estes bytes sem recompilar: confere run/artefacto/hash/recibo, ausência de instalação e perfil anteriores, PE x64 1.0.0, recursos Guardian e self-tests nativos. Pipeline pendente. Não é ensaio acústico, GUI ou de actualização assinada. Sem assinatura/publicação.


## Instalação limpa independente — aprovada

[Run 47900808750](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47900808750), job 146915213895: digest ZIP conferido, installer SHA-256 e recibo fixados, instalação em Windows limpo, PE x64 1.0.0 e self-tests nativos aprovados. [Evidência 16097220583](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47900808750/artifacts/16097220583). Isto aplica-se ao binário 5aa500a; qualquer alteração de runtime exige novo candidato e repetição dos gates. Sem assinatura ou publicação.


## Candidato consolidado 843f726

[Integration](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47904832644) e [Windows Build](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47904832740) aprovados. Os onze novos testes de manutenção persistente, grants reservados e MCP passaram nos logs. Integration: 248/249, 0 falhas e 1 skip. Desktop: 222/225 resultados Node, 0 falhas e 3 skips; não somar testes repetidos. PE instalado 1.0.0, migração e reinício e Guardian/MCP confirmados. [Artefacto interno](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47904832740/artifacts/16099154435), installer 100906079 bytes, SHA-256 5cc23d25092f51b933ec4a47b79101bfdfd151f56ce6b3753796557829d66d57, ZIP digest 340d9587c3d1b96114aabf34cd7620570ee7abd6deebbc379d16eab537a83ad6. Refixada pipeline de instalação limpa para verificar estes bytes exactos, sem recompilação. A aprovação 47900808750 permanece histórica e não certifica estes bytes. Sem assinatura/publicação. CI de instalação limpa pendente.


## Revisão consolidada 404a3c4 — paridade auditada

[Integration](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47912777954) e [Windows Build](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47912778112) aprovados; Integration 250 PASS/0 FAIL/1 SKIP. PE instalado 1.0.0, startup/restart, perfil migrado, missão em pausa, Guardian/MCP confirmados. [Artefacto interno 16103141735](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/47912778112/artifacts/16103141735), installer 100922826 bytes, SHA-256 51a25a764e8272564bab7191af7ef9e6fc53f3c2798b3c1b2c553880a15494b7; ZIP digest 3da10835f50fc3ac329277efc2ba8859bc8bf7a48ac0af1741920d21a7410b4a. Pipeline independente agora fixa estes bytes exactos; anterior 47909288074 permanece histórica. Sem assinatura nem publicação. CI de instalação limpa pendente.
