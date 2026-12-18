# Security Specification — PIZZAS CROC Firestore Rules

## 1. Data Invariants
1. **Default Deny**: All unmatched paths in Firestore are denied (`allow read, write: if false`).
2. **Admin Privilege Integrity**: Only verified users whose email matches the bootstrapped owner (`jonasweb2rj@gmail.com`) or whose verified UID exists in `/admins/{uid}` are treated as admins (`isAdmin()`). Users cannot write to `/admins` to escalate privileges.
3. **Storefront Settings Isolation**: Public storefront configuration (`/settings/store`) is readable by customers (`get` only, no PII) and writable exclusively by admins with strict schema validation.
4. **Catalog & Delivery Zones Guard**: `/products` and `/neighborhoods` are readable (`get`, `list`) only when `resource.data.active == true` (or by admins), preventing scraping of inactive/draft products and enforcing server-side `resource.data` evaluation. Writes require `isAdmin()`.
5. **Order PII Isolation & Integrity**: `/orders` contain customer PII (`customerName`, `customerPhone`, `addressStreet`). Non-admins can NEVER `list` or `get` other customers' orders. Signed-in customers may only read their own orders (`resource.data.customerUid == request.auth.uid`). Order status transitions and deletions are restricted to `isAdmin()`.
6. **Immutability & Temporal Integrity**: `createdAt` is immutable on updates and must equal `request.time` on creation; `updatedAt` must equal `request.time` on creates and updates.
7. **ID & Payload Bounds**: Every document ID matches `^[a-zA-Z0-9_-]{1,128}$` and all string/array fields enforce explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Product Creation**: Anonymous client attempts `POST /products/hack` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Settings**: Authenticated non-admin or admin injects `{"isAdmin": true}` into `/settings/store` -> `PERMISSION_DENIED` via `hasOnly()`.
3. **Email Spoofing Admin Escalation**: User with `email: "jonasweb2rj@gmail.com"` and `email_verified: false` tries to update `/products/p1` -> `PERMISSION_DENIED`.
4. **Self-Role Escalation**: Authenticated regular user attempts `setDoc(/admins/{uid}, {role: "admin"})` -> `PERMISSION_DENIED`.
5. **Order PII Blanket List**: Authenticated non-admin queries `collection(db, "orders")` without `where("customerUid", "==", uid)` -> `PERMISSION_DENIED`.
6. **Cross-User Order Read**: User A tries `getDoc(/orders/order_of_user_b)` -> `PERMISSION_DENIED`.
7. **Order Status Hijack**: Customer updates their own order `status` from `"pending"` to `"completed"` -> `PERMISSION_DENIED`.
8. **Negative Total / Price Poisoning**: Client submits order with `total: -50` or `subtotal: -10` -> `PERMISSION_DENIED`.
9. **Oversized Document ID Poisoning**: Client writes to `/orders/` + 500-char ID -> `PERMISSION_DENIED` via `isValidId()`.
10. **Forged Timestamp**: Client submits `createdAt` in the past instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
11. **Inactive Product Scraping**: Non-admin runs `getDoc` on an inactive product (`active: false`) -> `PERMISSION_DENIED`.
12. **Unbounded Items Array**: Client submits order with 100 items or non-list `items` -> `PERMISSION_DENIED` via `items.size() <= 30`.
