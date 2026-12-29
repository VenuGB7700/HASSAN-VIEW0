# HASSAN VIEW — Firestore Security Specification

## 1. Data Invariants
- All collections default to deny unless explicitly authorized.
- Only verified authenticated users may read or write workspace collections (`promotions`, `payments`, `videos`, `notifications`, `activity_logs`, `settings`).
- Private contact details (`contactNumber`, PII) are isolated inside `/users/{userId}/private/{docId}` readable only by the owner of the document or an admin.
- Every payment transaction references an existing `/promotions/{promotionId}` document via `exists()`.
- Every video submission references an existing `/promotions/{promotionId}` document via `exists()`.
- Document IDs strictly enforce `^[a-zA-Z0-9_\-]+$` and max length 128.
- Timestamps (`createdAt`, `updatedAt`) enforce server time `request.time` and `createdAt` is immutable after creation.
- Self-assigned roles are strictly blocked on `/users/{userId}`.
- Terminal promotion statuses (`Completed`, `Cancelled`) cannot be overwritten by non-admin contributors.
- Every string field enforces strict `.size()` bounds matching `firebase-blueprint.json`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated read of promotions**: `request.auth == null` -> DENIED.
2. **Unverified email write to promotions**: `request.auth.token.email_verified == false` -> DENIED.
3. **Self-assigned OWNER role on user profile create**: `{ role: "OWNER" }` -> DENIED.
4. **Cross-user PII read**: Member A reads `/users/memberB/private/info` -> DENIED.
5. **Orphaned payment create**: `{ promotionId: "nonexistent" }` -> DENIED.
6. **Negative or zero payment amount**: `{ amount: -500 }` -> DENIED.
7. **Shadow field injection on promotion create**: `{ shopName: "A", extraAdminFlag: true }` -> DENIED.
8. **ID poisoning with 1.5KB junk key**: `/promotions/<1500 chars>` -> DENIED.
9. **Immutable owner/creator spoofing on create**: `{ createdBy: "someoneElse" }` -> DENIED.
10. **Client-forged timestamp**: `{ createdAt: Timestamp(2020) }` -> DENIED.
11. **Non-admin update on terminal Completed promotion**: `{ promotionStatus: "Scheduled" }` -> DENIED.
12. **Blanket collection list without rule-side scoping**: unauthenticated or non-member `list` -> DENIED.
