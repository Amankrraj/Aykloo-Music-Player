# Auris Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections belongs exclusively to `userId` (`request.auth.uid == userId`).
2. `UserProfile` documents contain PII (`email`) and are never readable or listable by any other user.
3. Every child document (`UserPreferences`, `FavoriteTrack`, `Playlist`, `PlaylistTrack`) enforces `ownerId == request.auth.uid` on create and immutability of `ownerId` and `createdAt` on update.
4. Every `PlaylistTrack` requires its parent `Playlist` document to exist and belong to `request.auth.uid`.
5. All timestamps (`createdAt`, `updatedAt`, `addedAt`) must equal `request.time` on creation/update.
6. All string fields enforce explicit `.size()` bounds and IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA/favorites/track1`.
2. Cross-user read of `/users/userA` (PII leak) while authenticated as `userB`.
3. Cross-user `list` query on `/users/userA/playlists` while authenticated as `userB`.
4. Identity spoofing on create: `userB` creating `/users/userB/favorites/t1` with `ownerId: "userA"`.
5. Shadow field injection: `userA` creating `/users/userA/playlists/p1` with extra field `isVerified: true`.
6. Oversized string poisoning: `userA` setting `playlist.name` to a 500-char string (`> 100`).
7. Invalid document ID poisoning: creating `/users/userA/playlists/invalid$id!` (`!isValidId`).
8. Unverified email write: user with `email_verified: false` attempting to create a favorite.
9. Immutable field mutation: `userA` attempting to change `playlist.ownerId` or `playlist.createdAt` on update.
10. Client-forged timestamp: `userA` setting `createdAt` to a past timestamp instead of `serverTimestamp()` (`request.time`).
11. Orphaned subcollection write: `userA` creating `/users/userA/playlists/missingPlaylist/tracks/t1` when parent playlist does not exist.
12. Invalid theme enum / hex injection: `userA` setting `preferences.themeMode: "neon"` or `pinnedAccentHex: "javascript:alert(1)"`.
