# FMIP Firestore Security Specification

## 1. Data Invariants
1. **Owner Isolation**: Every document in `/users/{userId}`, `/userProfiles/{userId}`, `/watchlists/{watchlistId}`, `/portfolios/{portfolioId}`, `/sessions/{sessionId}`, `/savedScans/{scanId}`, and `/reports/{reportId}` belongs strictly to its authenticated, email-verified owner (`userId == request.auth.uid`), with verified admins (`email_verified == true && email == 'abdokamel200514@gmail.com'` or `/admins/{uid}`) permitted to inspect user profiles and session logs.
2. **Prevent Self-Assigned Admin Roles**: `/userProfiles/{userId}` restricts `role == 'USER'` on client create/update and treats `role` as immutable; `/admins/{userId}` forbids all client writes (`allow write: if false`).
3. **Master Gate on Transactions**: A `/portfolios/{portfolioId}/transactions/{txId}` record cannot exist without an existing parent `/portfolios/{portfolioId}` owned by `request.auth.uid`, and `incoming().portfolioId` must equal `portfolioId`.
4. **Immutable Ownership & Temporal Integrity**: `userId` (`uid`), `sessionId`, and `createdAt` (`startedAt`) can never change after creation; timestamps must match server `request.time`.
5. **Admin-Only Global Configuration**: `/siteSettings/global` may be read to enforce maintenance banners and interactive guider version, while create/update/delete are strictly restricted to verified admins (`isAdmin()`).
6. **Volumetric & Schema Guarding**: Every string has explicit `.size()` bounds, IDs match `^[a-zA-Z0-9_\-]+$`, currency fields validate against the 10-currency allowlist, symbol arrays are capped at 50 items, and `keys().hasOnly(...)` blocks any ghost/shadow fields.
7. **Query Enforcer**: All `allow list` rules explicitly evaluate `existing().userId == request.auth.uid` (or `isAdmin()` where authorized) with zero blanket `isSignedIn()` list reads.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read on `/watchlists/wl_1` or `/userProfiles/u_1` -> PERMISSION_DENIED
2. Unverified email (`email_verified == false`) write to `/portfolios/p1` or `/userProfiles/u_1` -> PERMISSION_DENIED
3. Spoofed admin login (`email == 'abdokamel200514@gmail.com'` with `email_verified == false`) -> PERMISSION_DENIED
4. Privilege escalation: setting `role: 'ADMIN'` on `/userProfiles/{uid}` -> PERMISSION_DENIED
5. Client write to `/admins/{uid}` -> PERMISSION_DENIED
6. Non-admin write to `/siteSettings/global` -> PERMISSION_DENIED
7. Identity spoofing: `userId != request.auth.uid` on `/sessions/sess_1` -> PERMISSION_DENIED
8. Ghost field injection: extra `isAdmin: true` field on `/users/{uid}` -> PERMISSION_DENIED
9. Resource poisoning: 1.5KB `portfolioId` path variable -> PERMISSION_DENIED
10. Reassigning `uid` or modifying immutable `createdAt` during `/userProfiles/{id}` update -> PERMISSION_DENIED
11. Unsupported currency code (e.g. `currency: 'XYZ'`) -> PERMISSION_DENIED
12. Cross-user `list` query on `/sessions` or `/userProfiles` by non-admin -> PERMISSION_DENIED
