# Security Specification — Collett Personal Training

## 1. Data Invariants

1. **Global Default Deny**: Any path not explicitly matched is unconditionally denied (`allow read, write: if false;`).
2. **Verified Identity**: All write operations require an authenticated user with `request.auth.token.email_verified == true`.
3. **Admin Authorization**: Only the bootstrapped trainer admin (`jsc.pt.performance@gmail.com` with `email_verified == true`) or a UID present in `/admins/{uid}` may create/modify `/offers/{offerId}` or create `/slots/{slotId}`.
4. **PII Isolation**: `/members/{memberId}` stores only public community attributes (`displayName`, `goal`, `bio`, `sessionsCompleted`, `visibility`) and strictly rejects shadow fields like `email`, `phone`, or `address`.
5. **Relational & Atomic Booking Integrity**: A `/bookings/{bookingId}` document can only be created if `/slots/{slotId}` exists AND `getAfter` confirms the target slot's `bookedCount` increases by exactly `incoming().spotsBooked` in the same atomic transaction/batch.
6. **Terminal State Locking**: Once a `DiarySlot` or `Booking` transitions to `status == 'cancelled'`, non-admin users cannot mutate it further.
7. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`, and `createdAt` / `uid` / `userId` / `authorId` are immutable on update.
8. **Secure List Queries**: Every `allow list` rule enforces explicit `resource.data` predicates (`resource.data.visibility == 'community'`, `resource.data.active == true`, `resource.data.status in ['open', 'full']`, or channel/participant membership).

## 2. The "Dirty Dozen" Payloads

1. **Unverified Admin Spoof (`offers` create)**: Authenticated user with `email: 'jsc.pt.performance@gmail.com'` but `email_verified: false` attempting to create a training offer.
2. **Shadow Field Injection (`members` create)**: Member registration payload containing an undeclared `isAdmin: true` or `email: 'leak@example.com'` property.
3. **Identity Spoofing (`bookings` create)**: Authenticated user `user_a` attempting to create a booking with `userId: 'user_b'`.
4. **Atomic Desync (`bookings` create)**: Creating a booking for 2 duo spots without atomically incrementing `/slots/{slotId}.bookedCount` by 2 in the same batch.
5. **Orphaned Slot (`slots` create)**: Admin attempting to create a diary slot referencing a non-existent `offerId`.
6. **Orphaned Message (`messages` create)**: Authenticated user attempting to post a community message without an existing `/members/{uid}` profile.
7. **Terminal State Re-opening (`bookings` update)**: Regular user attempting to change a booking from `status: 'cancelled'` back to `'confirmed'`.
8. **Immortal Field Mutation (`members` update)**: Member attempting to mutate `createdAt` or `uid` during a profile update.
9. **Future/Past Timestamp Forgery (`messages` create)**: Client supplying a forged `createdAt` timestamp instead of `request.time`.
10. **Denial-of-Wallet Oversized String (`messages` create)**: Client sending a 10,000-character string in `text` (exceeding `maxLength: 500`) or invalid regex characters in `messageId`.
11. **Value Poisoning (`slots` update)**: Client updating whitelisted key `bookedCount` with a negative integer or exceeding `maxCapacity`.
12. **Unauthorized Direct Message Snooping (`messages` list/get)**: User `user_c` attempting to read a `direct` channel message between `user_a` and `user_b`.
