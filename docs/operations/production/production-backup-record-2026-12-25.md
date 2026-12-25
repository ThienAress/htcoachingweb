# Production backup verification — 2026-12-25

- Backup ID: production-logical-backup-20261225T092914Z.
- Application SHA: 472f832a91de6fc6832ca7849c78bc9e4ae747e1.
- Source: production `gym-app`; the tool only issues reads; production writes: 0.
- Local completion: 2026-12-25T09:30:05.896Z.
- Off-device restore completion: 2026-12-25T09:36:39.336Z.

## Verified recovery

The encrypted logical backup passed archive integrity and an isolated restore against its source
fingerprint: 90 collections and 4,835 documents. The source fingerprint taken before and after the
dump matched on the first attempt. Contract GridFS verification had zero findings (4 signed contracts,
4 files, 4 chunks). Plaintext drill directories and owned MongoDB instances were cleaned.

The downloaded copy matched the private manifest (size and SHA-256), was decrypted, restored into an
isolated MongoDB and matched the same fingerprint and GridFS checks. Production was not connected by
the drill.

## Evidence boundary

- Agent-observed: both secret-free result files, and the Windows download mark of the drilled copy, whose
  host is `drive.usercontent.google.com`.
- **Owner attestation**: the Google account and folder, the Bitwarden item, and that the recovery password
  used for the drill came from Bitwarden. The tool reads the password from the clipboard and cannot tell
  where it was copied from.

## Operational notes

- The encrypted archive is 3,928,049 bytes.
- The credential used also has write privileges. The runbook asks for a least-privilege account, so use a
  `read@gym-app` account next time.
- The October helper scripts were not found on the workstation. The replacement lives outside Git next to the
  backups and passed 15 synthetic cases before this run.
- Rotate the database credential with the release: create a new database user, update the API environment,
  deploy, verify, then remove the old user.

## Recovery posture

Release recovery and independent off-device recovery are verified for this backup ID. Continuous
recovery/PITR remains unavailable. The canonical release gate evaluates freshness against completion
time; this record does not extend the 24-hour policy window. Private manifests, archive hashes,
recovery keys and database connection strings remain outside Git.
