# Get Taxi shared dispatch contract

This document is the integration contract for the Admin Dispatch Panel and Native Driver App. It records the intended production behavior before either client is migrated. Do not deploy schema or security-rule changes solely from this document.

## Product invariants

1. The dispatcher creates a trip without selecting a driver or device.
2. A new trip is globally open to eligible, approved, online drivers. Zone and vehicle filters may be used to notify/recommend drivers, but must not silently convert a trip into a driver-specific assignment.
3. The backend generates exactly one six-digit Trip Access OTP per trip. The dispatcher shares it with the driver. Store only a server-side hash in the private `tripSecrets/{tripId}` collection; never expose the hash in client reads or logs.
4. A driver claims an open trip by submitting the OTP to a trusted backend operation. The backend validates driver eligibility and OTP, then atomically changes OPEN to CLAIMED. First valid claim wins. Clients must not claim by directly updating a Firestore document.
5. Lifecycle is OPEN -> CLAIMED -> ARRIVED -> STARTED -> COMPLETED. Cancellation is a separately authorized transition. Reassignment must be an explicit backend operation and must preserve an audit trail.
6. Every trip carries its own tariff_config snapshot. Never calculate a trip from a global/default tariff. The meter UI must not expose tariff calculation internals.
7. Admin and driver clients must use the same field names, enum values, timestamp units, and authorization rules.

## Canonical trip record (target contract)

- id: Firestore document ID
- status: OPEN | CLAIMED | ARRIVED | STARTED | COMPLETED | CANCELLED
- customer_name, customer_phone
- pickup_address, drop_address
- pickup_lat, pickup_lng, drop_lat, drop_lng (nullable until resolved)
- vehicle_type
- tariff_config: immutable JSON snapshot selected for this trip
- fare_quote (optional quote only; not a substitute for meter settlement)
- driver_uid, driver_mobile, driver_name (null until claimed)
- Trip Access OTP hash: stored only in the private `tripSecrets/{tripId}` collection; clients cannot read it
- created_at, updated_at, claimed_at, arrived_at, started_at, completed_at
- claimed_by_uid and audit metadata maintained by trusted backend

The existing repositories currently use legacy Firestore names (for example `searching`, `accepted`, `assignedDriverMobile`, `approxLocation`, and `fare`). Treat this document as the target contract, not as a claim that the migration is already complete. Implement a versioned migration/compatibility layer before changing live documents.

## Driver record and authorization

- A driver account is keyed by its verified Firebase Authentication identity; mobile number is a verified profile attribute, not proof of identity by itself.
- Only trusted admin operations can approve, suspend, issue/revoke activation, or change privileged driver fields. Activation-code hashes and salts live in private `driverSecrets/{mobile}` documents, never in the client-readable driver profile.
- A driver can read/update only their own permitted profile fields and location/online state.
- Drivers cannot write trip status, driver assignment, tariff snapshots, OTP hashes, or other drivers' data directly.
- Admin authorization must use a server-verified custom claim/role. A PIN embedded in a browser bundle is not authentication.

## Trusted backend operations required

Implement callable/HTTPS Cloud Functions (or an equivalent trusted server) for:
- admin trip creation and server-side OTP generation/hash storage;
- OTP claim with driver eligibility checks and Firestore transaction;
- ARRIVED / STARTED / COMPLETED lifecycle transitions with actor and state validation;
- admin-only approve/suspend/reactivate, fare/tariff edit, cancel and reassign;
- audit events for all privileged transitions.

Use server timestamps and transaction preconditions. Never trust client-supplied role, driver identity, fare math, or lifecycle state.

## Existing implementation gaps to close

- Admin currently uses a client-side default PIN and preview-mode fallback.
- Current Firestore rules permit broad unauthenticated reads/writes and are not production safe.
- Current dispatch UI supports broadcast/direct assignment, while the required product flow is universal open dispatch.
- Current driver transaction checks only `status == searching`; it does not verify server-authenticated driver eligibility or OTP.
- Current trip model has no `tariff_config` or Trip Access OTP.
- Current app contains a placeholder privacy-policy URL.
- Android build currently targets API 35; upgrade the Android Gradle Plugin/toolchain together with target SDK 36 after validating compatible versions.

## Safe rollout sequence

1. Configure Firebase Authentication and establish admin/driver identity mapping.
2. Deploy trusted backend functions and restrictive rules in a staging Firebase project.
3. Add contract tests for authorization, OTP replay, two-driver races, invalid transitions, cancellation/reassignment, and tariff snapshot immutability.
4. Add dual-read/dual-write compatibility for legacy fields; migrate existing documents with backups.
5. Migrate Admin and Driver clients behind feature flags.
6. Verify end-to-end behavior in staging, then schedule production cutover. Do not weaken rules to make old clients work.
