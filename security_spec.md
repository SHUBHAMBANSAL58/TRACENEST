# TRACENEST Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every product (`/users/{userId}/products/{productId}`), match (`/users/{userId}/matches/{matchId}`), notification (`/users/{userId}/notifications/{notificationId}`), and private profile document (`/users/{userId}/private/{docId}`) is readable and writable ONLY by the matching verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or an authenticated verified administrator.
2. **Role Lock & No Self-Escalation**: Standard users creating `/users/{userId}` MUST only set `role == 'consumer'`. Changing `role` on update is forbidden to non-admins.
3. **Publication Gate**: Draft, pending-verification, and rejected recall notices in `/notices/{noticeId}` are NEVER readable by consumers or unauthenticated users; only `status == 'published'` notices are publicly readable.
4. **Immutable Audit Trail**: Documents in `/auditLogs/{logId}` cannot be updated or deleted by anyone (including admins), and can only be created by verified reviewers or administrators with `actorUid == request.auth.uid`.
5. **Bounded Payload & Identifier Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`, every string field has an explicit `.size()` ceiling, every array (`affectedModels`, `affectedBatches`, `affectedSerialRanges`, `matchingIdentifiers`) is bounded `<= 25`, and `createdAt`/`updatedAt` timestamps must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Privilege Escalation on Registration**: Consumer creates `/users/{uid}` with `{ role: 'admin' }`.
2. **Role Tampering on Profile Update**: Consumer updates `/users/{uid}` changing `role` from `'consumer'` to `'reviewer'`.
3. **Cross-User IDOR Read**: User A attempts `get` or `list` on `/users/{userB}/products`.
4. **Cross-User Product Injection**: User A creates `/users/{userB}/products/{pid}` with `ownerId: userA`.
5. **Shadow Field Injection on Product**: User A creates product with extra undeclared field `isVerifiedSafe: true`.
6. **Unverified Email Bypass**: Authenticated user with `email_verified: false` (even with spoofed admin email) attempts write or admin read.
7. **Draft Notice Leak**: Consumer attempts `get` or `list` on `/notices/{id}` where `status == 'draft'`.
8. **Consumer Notice Forgery**: Consumer attempts `create` or `update` on `/notices/{id}`.
9. **Path ID Poisoning**: Attacker writes document with 500-character ID or invalid characters `../admin`.
10. **Denial-of-Wallet Oversized String**: User submits 100KB `notes` field on `/users/{uid}/products/{pid}`.
11. **Timestamp Forgery**: User submits backdated `createdAt` instead of `request.time`.
12. **Audit Log Tampering**: Reviewer or consumer attempts `update` or `delete` on `/auditLogs/{logId}`.
