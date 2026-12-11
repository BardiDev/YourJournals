# Security and recovery

Daybook is a single-user workspace. Run it on loopback and keep the application itself in a directory that other users cannot modify. The Windows launcher binds to 127.0.0.1 and gives the data directory a Windows access list for the current user, SYSTEM and local administrators. Extract the application onto a local NTFS volume. Programs already running as your Windows user and administrators are outside the protection of the login screen.

## Optional access lock

Choose **Settings → Access & privacy** and set a password of at least 12 characters. There is no default password. Daybook stores a salted PBKDF2-HMAC-SHA-256 verifier with 600,000 iterations. Exchange keys, login records and password verifiers are excluded from JSON backups. Sessions use random bearer tokens in tab session storage. Restarting the service, changing the password or reaching a session limit invalidates the relevant sessions. Inactive sessions expire after 30 minutes and all sessions expire within eight hours. Failed password attempts are limited.

For a passkey, open the desktop window or `http://localhost:8765`, unlock with your password and register from Settings. The standard WebAuthn ceremony verifies the exact local origin, challenge, relying party and user verification. The local password remains a fallback. Replacement requires the current password. A compatible browser and authenticator such as Windows Hello or a security key are required. The password manager, browser profile and computer should themselves be secured. Keep a recovery copy of your password and an encrypted backup in a safe place.

The lock covers all application data, including exports, exchange details and writes. The health endpoint and login page remain public. With no lock enabled, other local processes can read the application. Do not expose it on a LAN or the internet.

## Storage

Login and file encryption are separate controls. For an encrypted backup and opt-in Windows EFS protection, follow [Protecting Daybook files](security-storage.md). Save the recovery certificate outside the workspace before enabling EFS. BitLocker also provides drive protection when a device is offline. Daybook does not silently enable either feature. Existing unencrypted copies need separate protection.

Read-only exchange keys are stored encrypted with a local master key in the data directory. Someone who obtains the database and that key can recover the credentials. Never commit `data/`, exported journals, exchange CSVs, an EFS recovery certificate or its password. Do not upload real account exports as test fixtures.

## HTTP surface

The server validates Host and Origin, checks a custom header on private API requests, uses a same-origin content policy, blocks framing and limits request sizes. Exchange secrets and query strings are omitted from normal access logs. The application serves files only from the public web directory. REST adapters use fixed read operations. Keep Python, Edge and Windows patched. These measures and the automated regression suite do not constitute an independent security audit.
