# Issue #9 checkpoint — 2026-12-15

Baseline: `f7b08f4c8ee06b204272536c45ad7b9fc62464f7`, branch `alec-100-cognitive-intelligence`. Issue remains open. This checkpoint is not Windows acceptance.

| Area | Baseline and advancement | Outstanding |
| --- | --- | --- |
| Proactive monitor | `alec-proactive.mjs` had two >=90% observations on a 60 s schedule. This change separates 5 s pressure polling, applies independent 20/30 s elapsed thresholds and retains consent, cooldown and read-only behaviour. | Actual overhead on Latitude 5420, alert voice + Orb, explicit quiet control/meeting detection, CPU/RAM process attribution, adjustable Desktop controls. |
| Conversation | `alec-conversation.rs` has adaptive 0.7/1.05/1.45 s and patient 1.5 s endpointing; `alec-conversation.mjs` has ID gate and latency telemetry. The new read-only Windows regression workflow runs these suites. | Actual stable ASR finals, no repeated turns across providers, acoustic interruptions and before/after latency on the same hardware. No latency improvement asserted. |
| Brahma EVO | `ALEC-BRAHMA-COMPARATIVE-AUDIT.md` records pinned behavioural reference and original ALEC implementations; source-available personal-use restrictions apply. | Operational equivalence, licensing review before reuse. |
| Brahma Echo and Lite | No separately verified pinned upstream audit in this checkpoint. | Inventory by exact upstream SHA, license and concrete integration evidence. |
| Sigma | `sigma-integration/README.md` pins d0da797fa1ded2f8601d0e065329da06b43971e9, GPL-3.0-or-later, localhost authenticated opt-in bridge. Supervisor regression/DPAPI included in workflow. | Real populated Windows index, permitted roots, actual file search and Desktop behaviour. |

Verification in this checkpoint: deterministic pressure tracker assertions in the editing environment; full Node/Rust/Windows workflow must be checked at the resulting commit. No local checkout or user device was available. No release, merge, tag, paid service, or issue closure. Keep the requirements matrix and acceptance scenarios 12/14 authoritative. Capture comparable idle/active CPU, RAM, and latency traces before changing acceptance status.

## Continuation — baseline c24cc06

All three CI workflows passed for c24cc06: [regressions](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49610637752), [integration](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49610637515), [Windows candidate](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49610637503). New continuation implements event-only bounded process attribution, persistent numeric settings and manual quiet/opt-in Normal TTS. New tests cover ranking, cooldown, consent revocation, settings and actual Windows query. New CI and physical UI/TTS/overhead acceptance not yet verified. Live audio and automatic external meeting detection remain open. No release or merge.

## Continuation — baseline 92fa375

CI passed for [regressions](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49616626589), [integration](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49616626593) and [Windows candidate](https://github.com/Mula-Edmilson/alec-ola-alec-build/actions/runs/49616626485). Next change adds event-only opt-in foreground meeting heuristic and consent/expiry checks at Live queue delivery. It does not prove an active call, does not detect browser/background calls, and does not add audible Live output. Tests cover unknown context, suppression, legacy queue compatibility and revocation. New CI and device acceptance remain outstanding.

## Consolidated continuation — baseline 3593a14

All three baseline workflows passed. See [comparative inventory and one-campaign physical acceptance plan](../ISSUE-9-ACCEPTANCE.md). The 1.0 overlay adds a fixed category-only Live announcement on the same socket, revokes previous tool authority, suppresses announcement-interval input transcription, and uses the transcript's accumulated user text instead of blindly concatenating provider chunks in the sidecar. Added controlled tests; new CI and physical before/after metrics remain pending. No claim of acoustic acceptance. No merge/release.
