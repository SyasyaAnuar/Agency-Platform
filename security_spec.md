# Security Specification — Wayline AI Agency Workbench

## 1. Data Invariants
1. **Default Deny**: All unmatched Firestore paths deny read and write by default.
2. **Verified Owner Isolation**: Every user document (`/users/{userId}`) and subcollection (`customAgents`, `agentRuns`, `discussionRooms`, `discussionRooms/{roomId}/messages`) is readable and writable only when `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
3. **Master Gate Parent Existence**: Creating a `customAgents`, `agentRuns`, or `discussionRooms` document requires `exists(/databases/$(database)/documents/users/$(userId))`. Creating a `RoomMessage` requires `exists(/databases/$(database)/documents/users/$(userId)/discussionRooms/$(roomId))` and `incoming().roomId == roomId`.
4. **Strict Keys & No Shadow Fields**: Every write validates `keys().hasAll(...)` and `keys().hasOnly(...)` on create, and `affectedKeys().hasOnly(...)` on update.
5. **Immutable Ownership & Temporal Integrity**: `ownerId`, `roomId`, and `createdAt` cannot be modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Arrays & Strings**: `pinnedAgentIds` is capped at 50 strings; `processes` at 10 strings; `agentIds` in `discussionRooms` at 1 to 6 strings; every string enforces strict min/max length bounds.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/users/userA/discussionRooms/r1` with `auth == null`.
2. **Unverified Email Write**: Create `/users/userA` with `email_verified == false`.
3. **Cross-Tenant Read**: User B reads `/users/userA/discussionRooms/r1/messages/m1`.
4. **OwnerId Spoofing**: User A creates `/users/userA/discussionRooms/r1` with `ownerId: "userB"`.
5. **Shadow Field Injection**: User A creates `/users/userA` with extra field `isAdmin: true`.
6. **Orphaned Room Message**: User A creates `/users/userA/discussionRooms/missingRoom/messages/m1` when parent room does not exist.
7. **Timestamp Forgery**: User A creates `/users/userA/discussionRooms/r1/messages/m1` with a client-supplied past timestamp instead of `request.time`.
8. **Immutable Field Tampering**: User A updates `/users/userA/discussionRooms/r1` changing `createdAt` or `ownerId`.
9. **Array Overflow**: User A creates `/users/userA/discussionRooms/r1` with 7 items in `agentIds`.
10. **String Resource Poisoning**: User A creates `/users/userA/discussionRooms/r1` with a 10,000-character `projectContext`.
11. **Invalid Sender Type**: User A creates `/users/userA/discussionRooms/r1/messages/m1` with `senderType: "system-admin"`.
12. **Blind Collection List**: User B runs list query on `/users/userA/discussionRooms` without owning `userA`.
