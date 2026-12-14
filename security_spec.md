# Scholara Security Specification (Firestore Rules TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `documents`, `document chunks`, `chatSessions`, `chat messages`, `generatedNotes`, `quizzes`, `quizAttempts`, `examAnswers`, and `usageLogs` record has an immutable `ownerId` matching `request.auth.uid`. One student can never read, list, update, or delete another student's data.
2. **Master Gate Subcollections**: A `document chunk` cannot exist or be accessed unless its parent `/documents/{docId}` exists and is owned by `request.auth.uid`. A `chat message` cannot exist or be accessed unless its parent `/chatSessions/{sessionId}` exists and is owned by `request.auth.uid`.
3. **Zero Self-Privilege Escalation**: On `users/{userId}` creation, non-admin callers must have `role == 'student'` and `status == 'active'`. On `users/{userId}` update, non-admin callers cannot modify `role`, `status`, `uid`, or `createdAt`.
4. **Admin Bootstrapping & RBAC**: Admin access requires either an entry in `/admins/{uid}` or verified primary admin email (`request.auth.token.email == 'uttaradikaankshithramu@gmail.com' && request.auth.token.email_verified == true`).
5. **PII Isolation**: `users/{userId}` contains `email` and profile PII, so `get` is strictly restricted to `isOwner(userId) || isAdmin()`, and `list` is restricted to `isAdmin()`.
6. **Temporal & Volumetric Integrity**: Every `createdAt` / `updatedAt` / `completedAt` uses `request.time`. Every string and array enforces bounded `.size()` checks and strict `keys().hasAll(...) && keys().hasOnly(...)`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-Student Document Read**: Student B calls `get(/documents/doc_A)` -> Denied.
2. **Cross-Student List Without Owner Filter**: Student B calls `list(/documents)` -> Denied by `resource.data.ownerId == request.auth.uid`.
3. **Self-Role Escalation on Create**: Student A creates `/users/uid_A` with `role: 'admin'` -> Denied.
4. **Self-Role Escalation on Update**: Student A updates `/users/uid_A` changing `role: 'admin'` -> Denied.
5. **Shadow Ghost Field Injection**: Student A writes `/generatedNotes/n1` with extra `isOfficial: true` -> Denied by `hasOnly(...)`.
6. **Unverified Email Spoof**: User with `email: 'uttaradikaankshithramu@gmail.com'` and `email_verified: false` tries `list(/users)` -> Denied.
7. **Orphan Chunk Creation**: Student A writes `/documents/nonexistent/chunks/c1` -> Denied by `exists()`/`get()` Master Gate.
8. **Cross-Owner Subcollection Injection**: Student B writes `/chatSessions/session_A/messages/m1` -> Denied by parent `get()` check.
9. **ID Poisoning**: Caller targets `/documents/${'a'.repeat(500)}` or invalid characters `../bad` -> Denied by `isValidId()`.
10. **Payload Bloating / Value Poisoning**: Caller passes 50KB string into `topic` or array with >50 elements -> Denied by `.size()` bounds.
11. **Backdated Timestamp Tampering**: Caller passes custom client `createdAt` instead of `request.time` -> Denied.
12. **Immutable Owner Swap on Update**: Student A updates `/documents/doc_A` changing `ownerId: 'student_B'` -> Denied.
