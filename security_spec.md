# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every unmatched document path in `/databases/{database}/documents` is denied for all reads and writes.
2. **Split-Collection PII Isolation**: Public profile attributes live in `/users/{userId}/public/profile` without `email`, while PII (`email`, `provider`) lives exclusively in `/users/{userId}/private/account`.
3. **Verified Owner Isolation**: Only the authenticated user with `request.auth.uid == userId` and `request.auth.token.email_verified == true` can read, create, update, or delete their own documents. `list` operations are permanently disabled.
4. **Immutable Ownership & Timestamps**: `uid` and `createdAt` cannot be modified after creation; `createdAt` (on create) and `updatedAt` (on create/update) must equal `request.time`.
5. **Strict Schema & Bounds**: All payloads must satisfy `hasAll` + `hasOnly` key checks, string `.size()` limits, regex validation (`isValidId`, username format, HTTPS/empty `avatar_url`), and bounded array sizes (`interests.size() <= 12`, `participation_pathways.size() <= 8`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read** of `/users/alice/public/profile` -> `PERMISSION_DENIED`.
2. **Cross-user read** of `/users/alice/private/account` by `bob` -> `PERMISSION_DENIED`.
3. **Unverified email write** (`email_verified: false`) to `/users/alice/public/profile` -> `PERMISSION_DENIED`.
4. **UID spoofing** (`uid: "victim"` inside `/users/alice/public/profile`) -> `PERMISSION_DENIED`.
5. **Shadow / ghost field injection** (`isAdmin: true`, `role: "superadmin"`) on create -> `PERMISSION_DENIED`.
6. **Shadow update injection** (`affectedKeys` includes `role`) on update -> `PERMISSION_DENIED`.
7. **Immutable field tampering** (changing `createdAt` or `uid` on update) -> `PERMISSION_DENIED`.
8. **Client-forged timestamp** (`updatedAt != request.time`) -> `PERMISSION_DENIED`.
9. **Path ID poisoning** (`userId` containing slashes/spaces or >128 chars) -> `PERMISSION_DENIED`.
10. **Denial-of-wallet oversized string** (`bio` > 280 chars or `display_name` > 60 chars) -> `PERMISSION_DENIED`.
11. **Unsafe avatar URL scheme** (`avatar_url: "javascript:alert(1)"`) -> `PERMISSION_DENIED`.
12. **Unbounded array injection** (`interests` with 13+ entries or non-string first entry) -> `PERMISSION_DENIED`.
