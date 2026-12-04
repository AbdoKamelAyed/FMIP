# FMIP Firestore Security Specification

## 1. Data Invariants
1. **Owner Isolation**: Every document in `/users/{userId}`, `/watchlists/{watchlistId}`, `/portfolios/{portfolioId}`, `/savedScans/{scanId}`, and `/reports/{reportId}` belongs strictly to its authenticated, email-verified owner (`userId == request.auth.uid`).
2. **Master Gate on Transactions**: A `/portfolios/{portfolioId}/transactions/{txId}` record cannot exist without an existing parent `/portfolios/{portfolioId}` owned by `request.auth.uid`, and `incoming().portfolioId` must equal `portfolioId`.
3. **Immutable Ownership & Temporal Integrity**: `userId` (or `uid`) and `createdAt` can never change after creation; `createdAt` and `updatedAt` must equal server `request.time`.
4. **Volumetric & Schema Guarding**: Every string has explicit `.size()` bounds, IDs match `^[a-zA-Z0-9_\-]+$`, symbol arrays are capped at 50 items, and `keys().hasOnly(...)` blocks any ghost/shadow fields.
5. **Query Enforcer**: All `allow list` rules explicitly verify `existing().userId == request.auth.uid` (no blanket `isSignedIn()` list reads and zero `get()`/`exists()` inside `allow list`).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read on `/watchlists/wl_1` -> PERMISSION_DENIED
2. Unverified email (`email_verified == false`) write to `/portfolios/p1` -> PERMISSION_DENIED
3. Identity spoofing: `userId != request.auth.uid` on `/watchlists/wl_2` -> PERMISSION_DENIED
4. Ghost field injection: extra `isAdmin: true` field on `/users/{uid}` -> PERMISSION_DENIED
5. Resource poisoning: 1.5KB `portfolioId` path variable -> PERMISSION_DENIED
6. Reassigning `userId` during `/portfolios/{id}` update -> PERMISSION_DENIED
7. Forging client-side `createdAt` != `request.time` -> PERMISSION_DENIED
8. Modifying immutable `createdAt` during update -> PERMISSION_DENIED
9. Oversized watchlist (`symbols.size() == 51`) -> PERMISSION_DENIED
10. Orphaned transaction creation referencing non-existent or unowned `portfolioId` -> PERMISSION_DENIED
11. Cross-user `list` query without `where('userId', '==', uid)` -> PERMISSION_DENIED
12. Negative `quantity` or negative `cashBalance` write -> PERMISSION_DENIED
