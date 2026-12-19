# Security Specification — Biblia Takatifu Desktop (Firebase)

## Data Invariants
1. **Default Deny:** Every path not explicitly matched under `/databases/{database}/documents` is denied.
2. **Admin Verification:** An admin is either a signed-in user with `email_verified == true` matching `tsengerema03@gmail.com` or a UID present in `/admins/{uid}`. Unverified email tokens never grant admin access. Client writes to `/admins` are forbidden.
3. **Settings Protection:** `settings/payment_and_contact` is publicly readable via `get`; only verified admins can `create` or `update` it with strict field allowlists, size bounds, and `updatedAt == request.time`.
4. **Order Integrity & PII Isolation:** Anyone may create a `pending` order where `orderCode == docId`, `status == 'pending'`, `amountTzs` matches the plan price (`3000`, `5000`, `15000`), and `createdAt == request.time`. Unauthenticated `list` on `/orders` is denied to prevent PII scraping; customers fetch their single order by unguessable `orderCode` via `get`. Only admins can approve, reject, or list orders.
5. **Licenses & Trials:** Only admins may read/manage `/licenses`. Only Cloud Functions (Admin SDK) mutate `/trials` and `/licenses.boundDeviceIds` during activation/verification. `boundDeviceIds` is strictly bounded (`size() <= 4`).
6. **Releases:** Public clients may `get`/`list` only releases where `isLatest == true`. Only admins may create, update, or delete releases. Download URLs must match `^https?://.+`.

## Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. Public user submits order with `status: "approved"` (state shortcutting).
2. Public user submits order for `church_1_year` with `amountTzs: 100` (price tampering).
3. Public user submits order containing shadow field `licenseKey: "BTK-ABCD-EFGH-JKLM"` (ghost field injection).
4. Public user submits order with backdated `createdAt` instead of `request.time` (temporal spoofing).
5. Unauthenticated user attempts `list` query on `/orders` (PII scraping).
6. Unverified email matching admin (`email_verified: false`) attempts to write `/settings/payment_and_contact` (email spoofing).
7. Non-admin signed-in user attempts to read or list `/licenses` (license theft).
8. Non-admin user attempts to create `/admins/{uid}` to self-escalate privileges (RBAC escalation).
9. Public user attempts to write `/trials/DEV-1234` directly to reset their 24h trial (trial bypass).
10. Public user attempts to `list` `/releases` without filtering `isLatest == true` (unbounded query leak).
11. Admin or user attempts to inject a `javascript:` URI into `release.downloadUrl` (XSS URL poisoning).
12. Non-admin attempts to upload/overwrite a file in Firebase Storage `/installers/...` (supply-chain tampering).
