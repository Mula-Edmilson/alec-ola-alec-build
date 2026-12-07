# ALEC Guardian — administrative service candidate

This directory is an engineering candidate, not a signed release or automatic
installation path. It provides a fixed Windows SCM ServiceBase host, a
virtual account `NT SERVICE\ALECGuardian`, admin-owned Program Files files,
separate private/client/ledger ACLs, one-time baseline initialization and
HKLM Registry64 policy activation after a successful signed attestation.

Requirements: elevated 64-bit PowerShell 7, Windows with local account
management, .NET Framework x64 C# compiler, a distinct standard local
agent account, trusted engineering source and Node executable, independently
verified SHA-256 manifest of the seven exact files listed in the script.
An administrator must stop ALEC and all journal writers before migration.
For migration between distinct accounts, an administrator can explicitly provide
`-MigrationCredential` for the original standard account. A protected challenge
is generated, the source process validates its DPAPI history and seals the
rotation key using RSA-OAEP-SHA256. The administrator independently revalidates
the history in memory. The one-time private transfer key is removed and no
plaintext rotation key is written to disk. Stop all journal writers before this
operation. If validation fails, migration is blocked rather than reset. Never run with user-writable unreviewed
source or manifest. No source signing or automatic installer integration
is claimed. Do not run on the personal PC until acceptance.

Provisioning uses the existing journal path explicitly. Fresh mode refuses
existing history; migration validates the chain without rewriting it.
Failure preserves partial files and machine policy (if already created).
No automatic uninstall or downgrade. An administrator can still remove
the policy: the threat boundary is a standard non-admin agent, not an
administrator. Service lifecycle, ACLs, actual independent service token,
registry downgrade resistance, migration of rotated history and latency
must be validated in Windows CI before production. The service host stops
its direct child on normal stop; abnormal host termination cleanup needs
additional Job Object verification. Guardian cannot independently verify
the semantic truth of a reported effect, only monotonic authenticated
checkpoint progression. It does not replace the Trust Kernel.
