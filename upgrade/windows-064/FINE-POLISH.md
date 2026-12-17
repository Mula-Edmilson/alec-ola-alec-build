# Pente fino — ALEC Desktop
 
Base reproduzida: commit `ce4a0166c20e201e2e842383b37a4a7c5c0af95a`, candidato 17108395728 e evidência 17108660668, execução 50034864346. A revisão preserva a fonte gerada anterior e aplica um adaptador incremental com âncoras estritas. Sem alterar Trust Kernel, autorização, modelos, Live ou os dois renderizadores do Orb.

## Causas e correcções
- `morph()` aceitava apenas pequeno/cursor/normal e descartava Grande e Extra grande ao libertar a ferramenta. Normalização comum, retorno imediato se oculto ou movimento reduzido, resolução de animações canceladas e restauro da preferência em interrupção.
- Caixa de avaliação acompanhava a posição da criatura, aumentava durante leitura e expirava enquanto o utilizador tentava clicar. Congelamento da caixa em coordenadas de ecrã, reflow limitado à área útil, rating pendente até avaliação/fecho/nova conversa. O callback só pode ser consumido uma vez. Ao expandir explicitamente a resposta ou mudar a área útil, o layout pode reajustar-se.
- Conversas tentava espalhar um elemento DOM não iterável. Corrige renderização, ajusta navegação, confirmação de saída, campos, rodapés e quebra de texto sobretudo em modo compacto. Não elimina páginas.
 
## Evidência local
Ambiente Linux, Node 24.24.0; código exacto recuperado do artefacto anterior e patch de fonte. Passaram `node --check` para 5 módulos modificados, `node upgrade/windows-064/test-fine-polish.mjs upstream` (funções reais extraídas com dependências de animação determinísticas), `node upgrade/windows-064/test-ui-polish.mjs upstream` (dois renderizadores e configuração). Não são provas de UI nativa. O Edge/Chromium executável não está instalado nesse ambiente.
 
## Gate adicional Windows
`node upgrade/windows-064/audit-fine-polish.mjs upstream roamies-upgrade-evidence/fine-ui-visual`: clica nas 15 rotas, separadores internos, verifica actividade de conversas e sobreposição entre contentores, guarda topo/fim em 380x470, 640x640, 800x720 com DPI CSS 1.25/1.5/2. A overlay real é exercitada em dois modos de animação e tamanhos distintos, com pen take/release/interrupt, deslocamento do ponteiro, hit-test e dois cliques reais Yes/No. Qualquer erro bloqueia o candidato. Gates anteriores de instalação, aceitação visual, integrações e preservação do pacote continuam. 
 
Próximo passo: verificar o relatório do workflow e corrigir cada falha antes de entregar instalador; teste pelo proprietário no Latitude obrigatório. Sem release nem assinatura.
