# GigHub Firestore Security Specification

## 1. Data Invariants
- Every document lives strictly under `/users/{userId}/...` and carries `ownerId == userId`.
- All reads and writes require an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`).
- All single-document path IDs match `^[a-zA-Z0-9_-]+$` and are `<= 128` characters.
- No shadow/extra fields are allowed on create (`hasAll` + `hasOnly`) or update (`affectedKeys().hasOnly(...)`).
- `ownerId` and `createdAt` are immutable on update; `createdAt` and `updatedAt` are validated strictly against `request.time`.
- List queries require `resource.data.ownerId == request.auth.uid` on the rule side.

## 2. The "Dirty Dozen" Rejection Payloads
1. Unauthenticated read to `/users/u1/sessions/s1` -> `PERMISSION_DENIED`.
2. Unverified email (`email_verified: false`) writing `/users/u1/sessions/s1` -> `PERMISSION_DENIED`.
3. Cross-user read by `u2` on `/users/u1/settings/main` (PII isolation: email/payment details) -> `PERMISSION_DENIED`.
4. Cross-user list query by `u2` on `/users/u1/sessions` -> `PERMISSION_DENIED`.
5. Identity spoofing: `u1` creating `/users/u1/sessions/s1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
6. Ghost/shadow field: `u1` creating snippet with `isAdmin: true` -> `PERMISSION_DENIED`.
7. ID poisoning: `u1` creating session at `/users/u1/sessions/<200-char-string>` -> `PERMISSION_DENIED`.
8. Value poisoning: `u1` updating session `earnedUsd: "lots"` (non-number) -> `PERMISSION_DENIED`.
9. Unbounded array: `u1` creating snippet with `tags` containing 50 strings -> `PERMISSION_DENIED`.
10. Oversized text: `u1` creating snippet with `content` > 8000 chars -> `PERMISSION_DENIED`.
11. Timestamp forgery: `u1` creating platform with client `createdAt` in year 2099 -> `PERMISSION_DENIED`.
12. Immutable field overwrite: `u1` updating session to alter `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
