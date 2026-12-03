# ALEC 0.8.5 Voice Activation Engine

Pré-lançamento Windows x64. Usa o modelo Parakeet local existente para activar Live com «Ok ALEC» e terminá-lo com «Tchau ALEC». As expressões e a sensibilidade são configuráveis. A funcionalidade é opcional.

## Reconstruir a fonte

1. Clona Roamies v0.1.51 no caminho upstream e confirma o commit `362645466349f4c520ad453d94a94c2481776c2f`.
2. Executa `node desktop-redesign/native/preparar-fonte.mjs upstream --public`.
3. Executa `node desktop-redesign/native/releases/0.8.5/apply-0.8.5.mjs upstream`. O script verifica a aplicação do patch e os hashes de 20 ficheiros.
4. Segue o empacotamento Windows x64 NSIS descrito em `.github/workflows/alec-desktop-windows.yml`, a partir da instalação das dependências. Em scripts independentes usa a versão indicada em `upstream/showcase/tauri/src-tauri/tauri.conf.json`.

O patch contém a diferença cumulativa entre a fonte preparada e a versão empacotada. Inclui as correcções da 0.8.4 Rev2 que serviram de base. A licença da fonte original está no checkout Roamies.

## Validação

40 testes do auxiliar Rust e 88/92 testes do sidecar passaram. As quatro falhas do sidecar também ocorreram na referência 0.8.4 Rev2. A prova de 100 ciclos de IPC não mede reconhecimento de voz. As taxas de falso positivo e rejeição, assim como a aceitação acústica com o modelo carregado, ficam pendentes. O pré-lançamento destina-se a ensaios Windows isolados e instalação manual.
