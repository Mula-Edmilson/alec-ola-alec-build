# ALEC Cloud Intelligence — checkpoint de implementação

Branch exclusiva: `alec-100-cognitive-intelligence`.
Baseline: `990b4fcd6025819c0489618875883643dae43a5f`.

## Recursos e evidência

- Cloudflare D1: `alec-cloud-intelligence`, esquema 1 aplicado via API (12/12 operações).
- Migração: `migrations/0001_initial.sql` (commit 49a76e1). A base recebeu exclusivamente dados sintéticos temporários para testes, removidos no fim.
- 7 verificações reais da D1: inserção, rejeição de revisão saltada, pedido duplicado, tombstone, recibos, revogação, limpeza.
- 4 verificações reais adicionais do SQL de inserção do Worker: ausência de scope, presença de scope, pedido duplicado e limpeza.
- Código isolado do Worker e cliente: 16/16 verificações controladas de validação, ausência de autorização, desactivação por defeito e ranking coseno; ambiente JS com Response simulado, não runtime Workers.
- Bateria Node preparada em `test/cloud.test.mjs`: executar `node --test cloud-intelligence/test/cloud.test.mjs`. Ainda não executada neste checkpoint.
- Nenhum plano pago activado, nenhum Worker exposto, nenhum dispositivo inscrito, nenhuma credencial ou chave de cifragem criada, nenhuma release publicada. Billing read indisponível; não se certifica o plano actual nem custos futuros.

## Componentes

`src/worker.mjs`: API isolada, opt-in, D1 binding DB, ALEC_CLOUD_ENABLED=1 só após aceitação. Bearer de 256 bits gerado no dispositivo, digest SHA-256 na D1, scopes por tipo/operacão, revogação, revisões, idempotência derivada da mutação exacta e recibos. O Worker só valida framing da cifra, não pode verificar o conteúdo AES-GCM.

`src/client.mjs`: AES-256-GCM com IV aleatório e AAD que liga tipo/id/revisão. Origem HTTPS fornecida pelo host, bloqueio de redirects, limites de tempo e tamanho, gates antes/depois de transporte, verificação de recibos. Mantém a mutação cifrada exacta para retry via outbox do host (ainda por ligar). Chaves e tokens devem residir no cofre do host, nunca no modelo, renderer ou repositório. Ranking coseno local de embeddings fornecidos pelo host, sem Vectorize nem IA paga.

O design e os testes não alteram os motores existentes, Normal, Live, memória, missões, Auto-Heal ou Remote. O Worker e o cliente ainda não estão ligados aos mesmos. Não há sincronização activa nem agente cloud a correr.

## Critérios dos dez requisitos

| Requisito | Estado | Evidência e condição pendente |
|---|---|---|
| Persistent Cloud Memory | PARCIAL | D1 + API + adaptador cifrado; falta outbox, pairing, deployment privado e teste de restauro real. |
| Automatic Memory Extraction | PARCIAL | Extracção local existente na baseline; sincronizar apenas candidatos aprovados pela política local, sem texto bruto de conversas. |
| Semantic Memory Retrieval | PARCIAL | Ranking coseno verificado; falta geração/versão de embeddings, índice persistente e recuperação real em Normal/Live. |
| Continuous Reflection | PARCIAL | Motor local interpreta sinais de conflito e evidência operacional; falta integrar no runtime e validar revisão/correcção de memórias. |
| Proactive Intelligence | PARCIAL | Sugestões ordenadas, deduplicação e limites de entrega; falta persistência real no host e apresentação Normal/Live. |
| 24/7 Autonomous Cloud Agent | PARCIAL | Scheduler ligado ao código do Worker, leases e observações de metadados testados em D1; deployment e Cron ainda desactivados, sem reflexão semântica cloud. |
| Desktop & Android Sync | PARCIAL | Contrato de revisões/alterações e cliente Node; falta outbox durável, resolução de conflitos, cursores persistentes, Android Keystore, pairing e ensaios em dispositivos. |
| Cloud Mission Persistence | PARCIAL | Tipo mission no esquema, sem integração; preservar fonte local, não despachar Windows remotamente, validar estado e efeito antes de retomar. |
| Cloud Auto-Heal | PARCIAL | Tipo heal no esquema, sem integração; só checkpoints aprovados, digest, compatibilidade, testes e rollback; nunca chaves ou artefactos executáveis sem validação. |
| Cloud Security & Audit | PARCIAL | Gates, scopes, revogação, audit e recibos básicos; faltam integração Trust Kernel e DPAPI/Keystore, recuperação/rotação de chaves, retenção, quotas, testes concorrentes e revisão independente. |

## Condições antes de activar

- Não activar R2, Containers ou Vectorize enquanto não for confirmada a elegibilidade gratuita; a documentação pública de Vectorize é divergente. Verificar Workers Free no dashboard, estabelecer limites e não migrar plano.
- Implementar revogação, enrolment e rotação de tokens, pairing autenticado e recuperação da chave AES-GCM. Nenhum endpoint administrativo público, nenhuma exposição por defeito.
- Aplicar política local de retenção e eliminação. Tombstone remove ciphertext actual, não garante remoção imediata de metadados nem backups D1. Implementar expiração física e distinguir propagação de revogação, perda de rede e conflitos.
- O cloud não detém chave de memória. Agente 24/7 só pode operar sobre metadados autorizados; reflexão de conteúdo exige execução local ou desenho separado de delegação explícita de contexto mínimo, sem prometer acesso a cifra.
- Proteger contra abuso, testar quotas e limites e usar orçamento gratuito conservador. Não armazenar conversa integral, ficheiros pessoais, segredo ou credencial. Não dar ao Worker autoridade para agir sobre Windows.
- Manter `ALEC_CLOUD_ENABLED` desactivado e serviço sem exposição até concluir os gates; validar API com D1 real, Node e Android; executar testes de regressão Normal/Live, missões e Auto-Heal. Nenhuma publicação de releases.

Este checkpoint é uma fundação verificável, não certificação das dez capacidades. O trabalho seguinte é integração no host real, execução dos testes, revisão de segurança e activação controlada, sem release.

## Continuação — 15 de Dezembro de 2026

- `b0e317d`: reflexão local e sugestões proactivas sobre evidência autorizada; 12/12 verificações isoladas.
- `6b55873`: migração D1 v2, 5/5 operações; índices e observações de tarefas. Não foram inscritas tarefas permanentes.
- `a5f272f`: agendador de metadados, dois gates de activação, leases de 120 segundos, máximo de duas tarefas por execução, 100 registos por amostra (mais uma linha para indicar truncamento). 6/6 verificações isoladas.
- 10/10 verificações SQL reais na D1: tarefa elegível, aquisição, duplicação rejeitada, lease activa/expirada, recuperação, fencing de tentativa anterior, commit de observação/reagendamento, limpeza. Dados sintéticos removidos.
- `159ea07`: handler scheduled ligado ao Worker. Nenhum deploy, Cron ou serviço pago activado.
- `10362af`: testes Node reproduzíveis em `test/cognitive.test.mjs`; executar `node --test cloud-intelligence/test/*.test.mjs`. A suite Node completa ainda não foi executada neste ambiente; as verificações isoladas e SQL não equivalem à validação ponta a ponta.

O scheduler só observa metadados: não lê ciphertext, não executa Windows, não invoca IA e não gera reflexão semântica na nuvem. O motor de reflexão local só usa sinais autorizados já existentes. O host deve fornecer persistência serializada dos recibos de entrega, controlo de autorização e ligação aos pontos de apresentação Normal/Live. Ainda não foi feita integração Desktop/Android, activação segura do Worker ou validação de quotas/facturação. Sem publicação de release.

## Integração Desktop — sugestões locais

O gerador 1.0.0 agora empacota o módulo de reflexão comum e o painel cognitivo apresenta até três sugestões sem identificadores privados, sob as políticas existentes de aprendizagem local e auditoria disponível. 8/8 verificações controladas da função real de integração (origem local, revogação, actualização, indisponibilidade de auditoria e privacidade). Teste Node reproduzível em `test/desktop-reflection.test.mjs`. Sem alteração das regras do Trust Kernel. Não equivale a uma notificação espontânea falada, persistência de entregas ou integração cloud de memória; a build Windows continua por executar.

## Continuação — integração e CI, 15 de Dezembro

- `e316d01`: integração no gerador Desktop 1.0.0 e painel cognitivo local, sem alterar o Trust Kernel; [CI Windows aprovada](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49500046392). Build candidata [49500046494](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49500046494) ainda em curso na última consulta; não publicar.
- `0982cf7`: workflow Node 24 dedicado, exclusivamente testes, sem segredos e sem deploy.
- `600c300`: outbox cifrada persistente em disco, reutilização exacta da mutação, retries limitados, recuperação após reinício, verificação de recibos, conflitos conservados e corrupção bloqueada. [16 PASS/0 FAIL](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49500253030).
- `33a2edb`: testes integrados do Worker, cliente, outbox e scheduler com SQLite real em memória, adapter D1 simulado e dados sintéticos. [20 PASS/0 FAIL](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49500720245), incluindo AES-GCM, revogação, isolamento de scopes, tombstones, conflito de revisão, resposta perdida e ausência de efeito duplicado. Não equivale a Worker publicado ou integração Android/Windows instalada.

A reflexão está ligada ao painel gerado; as sugestões são consultivas, não notificações de voz nem reflexão 24/7. A outbox ainda necessita de integração no runtime. O cofre DPAPI existente será reutilizado; a ligação específica cloud e o emparelhamento de dispositivos ainda não estão implementados. Próximo ponto executável: autenticação e perfil de sincronização dedicado com DPAPI, persistência de revisões e cursores, integração de mutações autorizadas do armazenamento de memórias, e enrolment seguro. Separar consentimento de backup da partilha com o fornecedor do modelo. Nenhum dado real transferido, Worker nem Cron activos. Billing Read continua indisponível, portanto não se certifica a configuração tarifária. Nenhuma release.

## Desktop memory backup — implementation

Startup-only profile `ALEC_CLOUD_BACKUP_PROFILE` (JSON containing `endpoint` and `deviceId`) and `ALEC_CLOUD_BACKUP_ENABLED=1` are separate from model memory sharing. Fixed named workers.dev origin, two credentials in existing Windows DPAPI store `alec-cloud-credentials`, targets `cloud-backup-token` and `cloud-backup-key` bound to endpoint+deviceId. No credentials or device enrolled yet. Default disabled; existing local learning, local mission permission and available security audit required. Desktop timer runs one bounded backup cycle every five minutes when configured and idle. Only eligible approved memories, without raw history or conflicting/pending/disabled records, encrypted into one owner-scoped snapshot; remote revision is observed before write, stale queued ciphertext reconciled, empty snapshot supersedes removed memories. Expired snapshot returns metadata only; no physical deletion guarantee. Snapshot size bounded: too-large snapshots fail closed. No automatic import/restore or Android pairing yet. Test suite includes synthetic SQLite and DPAPI-shaped credential store; not proof of real DPAPI or deployed Worker. Existing Trust Kernel policy unchanged. No release, no paid service.

## Device pairing and deployment checkpoint — 15 December 2026

- `48e42a6`: P-256 ECDH offline pairing protocol, independently verified SHA-256 fingerprints, AES-GCM key envelope, 10-minute validity, one-time accept. Android read-only grant to one Desktop record; no Android writes even with broader scopes. Schema v3 applied to real D1 (5/5 operations). A grant authorizes reading ciphertext; revocation does not erase data or keys already downloaded.
- `e9c8a31`: trusted local Windows provisioning tool creates token and memory key in DPAPI; only token digest and public profile leave device. Administrator enrolment is deliberately outside the public Worker API. Pairing reference is Node.js; Android app source is not in this repository, so Android Keystore and native UI are not integrated. No real devices enrolled.
- Cloudflare Worker `alec-cloud-intelligence` deployed with D1 binding; verified both ALEC_CLOUD_ENABLED and ALEC_AGENT_ENABLED equal 0, workers.dev and previews disabled. No Cron, no paid subscription created, no personal data transferred. Account initially had no workers.dev subdomain; billing read returns HTTP 403. Workers Free is the default but the account plan is not independently verified. Do not enable traffic until plan and security review gates pass.
- CI `49591648990`: 29 pass, 1 fail, 1 platform skip on Linux; Windows DPAPI job passed. The new mocked vault used a two-argument save signature instead of actual three-argument DPAPI interface. Corrected the mock and strengthened the native Windows test to invoke actual provisioning. Revalidation required.

### Local enrollment procedure (not executed)

After an approved Worker origin exists, run from the trusted Windows repo using Node 24: `node cloud-intelligence/tools/provision-desktop.mjs <actual-config-directory> <worker-origin-with-trailing-slash> <persistent-device-uuid>`. Use the existing ALEC config directory (not an arbitrary path) and retain the same UUID; never paste token or memory key into chat or GitHub. The command emits only the profile and digest registration statements. Apply the registration through authenticated Cloudflare administration, then configure the local ALEC host with `ALEC_CLOUD_BACKUP_PROFILE` and `ALEC_CLOUD_BACKUP_ENABLED=1`. This procedure still requires installed-host testing and confirmed free plan. The phone protocol requires the actual Android source and native Keystore integration. No automatic restoration or bidirectional merging has been implemented. No releases.

## Final engineering continuation — safe recovery and owner isolation

The 1.0 backup records an observed revision in the dedicated durable ciphertext outbox. An unknown newer revision (including an empty fresh local profile, unexpected expiry revision, or missing lineage) requires review instead of replacing data. Exact verified remote equality or matching queued encrypted mutation can establish lineage. Desktop reads and changes for reserved desktop snapshot IDs are isolated to the owning device; Android read-only grants remain unchanged.

Explicit Windows local recovery uses existing DPAPI credentials. With ALEC stopped: `node cloud-intelligence/tools/recover-desktop.mjs --preview <config-dir> <worker-origin> <device-uuid>`. Use `--restore-missing` to create a missing memory file exclusively; it refuses an existing file, never sends a cloud write, never prints memory text and uses atomic publication. Original v1 expiry timestamps are retained; for finite retention, new entries use the 30-day setting because original duration was not stored. Provider memory sharing defaults off. No lost DPAPI key recovery, automatic merging or Android write sync. Controlled tests added; actual Windows recovery pending.

Control-plane readback: Worker and D1 exist; both flags zero; workers.dev and previews disabled; account subdomain absent (404); Cron empty; Billing Read 403. No activation, releases or paid products.

## Final engineering continuation — mission and Auto-Heal checkpoint adapter

The generic internal snapshot transport now shares the encrypted outbox, revision fencing and verified receipts with memory. New `checkpoint-backup.mjs` projects existing mission state into UUID, revision, update time and step-state counts; it never exports goal, arguments, paths or executable plans. Restricted Auto-Heal evidence retains gate states, bounded counts and approved active SHA-256 digests only; no code, module names, or remote execution. Remote comparison is advisory, explicitly never authorizes resume. Reserved Desktop record IDs are now owner-isolated for all record kinds. Desktop enrollment accepts an explicit optional checkpoint scope profile (memory/mission/heal read and write); memory-only remains default and Android remains read-only. Tests include the actual local mission engine, encrypted SQLite round trip, owner isolation, unknown revision and revocation. The host timer and enrollment UI are not yet wired to the new checkpoint adapter; this is a persistence substrate, not full mission recovery, General Self-Healing Engine certification or cloud activation. No Windows build requested for these cloud-only source changes.

## Desktop runtime integration — consolidated cloud sync

The Desktop sidecar now packages the shared checkpoint adapter and one bounded host coordinator. The existing five-minute timer rotates through enabled memory, mission and restricted Auto-Heal snapshots (three enabled kinds: approximately 15 minutes per kind when idle). Only one cycle can run; the idle and per-kind authorization gates are rechecked by the transport. Missing local memory or mission source files are blocked rather than interpreted as intentional empty snapshots. Status is shown independently in the cognitive panel. No plaintext or executable content is added to cloud checkpoints. The separate startup flag `ALEC_CLOUD_CHECKPOINTS_ENABLED=1` is required for the new checkpoint kinds; memory still needs its existing explicit opt-in. Provision a new authorized device with the existing provisioning command plus `--checkpoints` to request exact mission/heal scopes. An already registered memory-only device requires an authenticated administrator scope update, not a second registration. No implicit permission expansion. CI and installed-host acceptance pending. This is not full mission reconstruction, general Auto-Heal repair, automatic cross-device restore or real cloud activation. No release.

## Final engineering — registered account subdomain and native Remote candidate

Account subdomain created through Cloudflare API and read back: `alec-personal-fa777bd2.workers.dev`, origin `https://alec-cloud-intelligence.alec-personal-fa777bd2.workers.dev/`. The Worker route and previews remain disabled; account Billing Read still returns 403. No paid subscription or Cron activation. The V18 Connections source archive was recovered and updated separately as `ALEC_Remote_V18_1_Cloud_Candidato.zip` (SHA-256 `5e6159085f1202313886b8cd62d420fbb913e1850ddbe95cd8e3f5b6ddce30c1`), with a native Android read-only memory view, dedicated Keystore storage, confirmed fingerprints, HTTPS and authenticated revision fencing. Historical Bridge files byte-identical. JDK 21 / Java 17 target and Node crypto interoperability fixture passed, including six tamper rejection cases; XML manifest parsed. The full Android application, actual Keystore, signing and physical pairing are untested; SDK/Gradle unavailable in the source-editing environment. The archive is a separate candidate, not a committed Android project or APK.

For the trusted registered Windows Desktop, invoke:
`node cloud-intelligence/tools/approve-android.mjs <config-dir> <worker-origin> <desktop-uuid> <request.json> <verified-sha256>`
The public request JSON and separately confirmed SHA-256 come from the native Android screen. The tool loads existing DPAPI credentials, returns only encrypted response and public grant information, and does not activate the Worker. Apply both enrollment statements atomically using authenticated Cloudflare administration before request expiry; then transfer only the response and independently confirm its fingerprint on the phone. The admin must recheck expiry at application time. Never transmit a bearer token or plaintext memory key outside the trusted device. Local credential deletion does not revoke the server grant; both are needed.

CI for `b6257e7` passed cloud, integration and Windows candidate workflows. Android candidate and new approval CLI do not constitute end-to-end acceptance. No release.

## Final engineering — authenticated search, review and disabled job provisioning
New trusted-host read-only recovery review adapter validates encrypted record identity, revision, expiry, schema and existing DPAPI vault credentials. Optional embeddings run exclusively on an explicitly configured loopback endpoint; lexical fallback remains available. Queries are never sent to the Worker. Optional local evidence intersection prevents stale backup entries from reintroducing locally removed/edited facts during context recall. This adapter and local Windows CLI are not yet integrated into Normal/Live automatically. Explicit preview may expose personal text on the trusted terminal only. No checkpoint replay, executable restoration or automatic trust escalation. CLI: `node cloud-intelligence/tools/review-cloud.mjs --search-memory <config-dir> <origin> <device-id> <query>`; use `--review-mission` or `--review-heal` without query for advisory evidence. Original keys required. Migration 0004 provisions four disabled metadata jobs idempotently; no Cron or activation, no personal data. Actual Worker/agent use still blocked by billing and device enrolment. CI pending; no Windows runtime rebuild for these isolated changes.

## Final engineering — Normal and Live cloud recall
Both generated Desktop modes use the same opt-in temporary process-memory cache. With backup and `ALEC_CLOUD_RECALL_ENABLED=1`, the idle sync timer refreshes the verified memory snapshot after successful backup, at most one refresh per memory cycle. No foreground Worker request, no persistent plaintext cache, expiry after 20 minutes, revision floor within the running process, and exact current approved local evidence intersection before and after ranking. Optional loopback embeddings use the existing explicit model configuration. Results are bounded and redacted; historical backup evidence is not authority. The local memory store remains authoritative; missing profile requires explicit recovery. Real Worker activation and device tests are still required. Prior a21a8c5 cloud jobs passed; D1 schema 4 applied, four disabled jobs verified, no Cron or enabled flags. New runtime build and CI pending.

## Explicit owner-only mission recovery archive
A separate opt-in CLI uses the existing durable outbox and AES-GCM revision protocol to preserve full bounded mission stores, including goals, arguments, paths and verified checkpoints. Unlike the automatic metadata-only backup, this explicitly consented operation contains personal operational data; it must run in the trusted local terminal with ALEC stopped. New independent DPAPI key `cloud-mission-recovery-key` is never shared with Android. Owner-scoped record `desktop-<uuid>-recovery` is restricted to mission kind and the Desktop owner. Archive limit 24,000 bytes including envelope JSON, oversized or suspicious credential-bearing stores fail closed. The secret heuristic is not a guarantee; review the source before opt-in. `node cloud-intelligence/tools/mission-archive.mjs --provision-key|--backup|--stage <config-dir> <origin> <device-uuid> --explicit-mission-archive-consent`. Use the original trusted Windows identity and credentials. Stage writes a non-live review artifact exclusively and never overwrites the existing mission file or resumes dispatch. Actual engine operation compatibility/effect verification and local activation are still required; no arbitrary code, security policy or Auto-Heal executable restore. No full restore if the recovery key is lost. Cloud tests pending and Worker update required before archive use. Previous Normal/Live integration and cloud CI approved.

## Recovery closure checkpoint
Worker updated to the approved owner-isolated archive implementation at 6543467. Control-plane readback: same D1 schema v4, four disabled jobs, zero enrolled devices/records; route, previews, cloud and agent flags remain disabled; Billing Read denied. Added explicit `--restore-missing <config-dir> <origin> <device-uuid> --explicit-mission-archive-consent <reviewed-digest> <reviewed-revision> --alec-stopped` to the mission archive CLI. It requires a fresh authenticated archive matching the reviewed digest and revision, validates with the actual mission engine and built-in operation normalizers, converts interrupted effects to uncertain, pauses ready missions, and publishes only a missing store with dispatch disabled. No handler runs during restore. An existing enabled dispatch policy or store fails closed; the operator must stop ALEC and independently review/reverify physical effects before enabling dispatch. The CLI cannot independently prove ALEC is stopped, cannot recover missing keys, and does not restore arbitrary Auto-Heal code. CI and installed-host acceptance pending. No release or paid activation.
