# Fase 07 — preparação do pacote 1.0.0 (sem release)

A Fase 06 permanece aberta: ver [FINAL-ACCEPTANCE.md](FINAL-ACCEPTANCE.md). A baseline ccf28f3 passou três workflows, mas o pacote interno ainda declarava 0.8.5. Esta intervenção prepara uma compilação interna com versão real 1.0.0 na configuração Tauri, sidecar, crate nativo e lock, preservando identidade do instalador, dependências e perfil. A CI verifica a versão do EXE instalado e o SHA-256 dos bytes exactos do pacote, e produz ALEC-internal-build.json com SHA Git, run ID, versão instalada, hash e tamanho. As provas de instalação e migração existentes continuam obrigatórias.

O nome INTERNAL e o recibo releaseAuthorized=false distinguem-no de um produto distribuível. Não instalar sobre o perfil pessoal: o mesmo número semver não permite confiar numa actualização posterior da edição assinada, e a versão interna não tem updater activo. Somente para CI/ambiente descartável. Nenhuma chave de assinatura, .sig, latest.json, draft, tag ou release é produzida por esta via. Não modificar a release 0.8.5.

## Gate final ainda aberto

Certificação funcional e de segurança, ensaios físicos e de desempenho, fornecedores reais, GitHub de ensaio e lacunas de engenharia listadas na Fase 06. Depois: autorização explícita de assinatura, configuração protegida original, verificação criptográfica Minisign dos bytes definitivos, rejeição de adulteração, validação do manifesto e instalação limpa/migração do binário exacto. A publicação é outra autorização. Não promover o artefacto interno, não renomeá-lo como release, não confundir o recibo de hash com uma assinatura.

CI da preparação pendente; não se declara instalador novo produzido até existir workflow aprovado.
