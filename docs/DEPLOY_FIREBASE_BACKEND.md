# Get Taxi Firebase backend setup

The Admin repository is the source of truth for shared Firebase Cloud Functions and Firestore rules. The Driver repository remains a separate Android application.

## Required project setup

1. Create/select the Firebase project that both applications will use.
2. Enable Firebase Authentication. Configure Email/Password for administrators. Driver accounts exchange an admin-issued six-digit activation code for a Firebase custom token; its salted hash remains server-side until the administrator rotates it.
3. Enable Cloud Firestore in the intended region. The Functions region is currently `asia-south1`.
4. Install Firebase CLI and authenticate with an account that has permission to deploy Functions and Firestore rules.
5. Set the Firebase project explicitly with `firebase use --add`. Do not commit a real project ID or service-account key to source control.
6. From the repository root run `npm --prefix functions install`, then `npm --prefix functions run build`.
7. Provision the first administrator in Firebase Authentication using the Console, then run:
   `GOOGLE_APPLICATION_CREDENTIALS=/secure/path/service-account.json node scripts/set-admin-claim.mjs FIREBASE_AUTH_UID`
8. Deploy to a staging project first: `firebase deploy --only functions,firestore:rules,firestore:indexes`.

## Callable operations

- `registerDriver`: creates a pending driver profile; no client can approve itself.
- `activateDriver`: checks the admin-issued six-digit activation code (with server-side rate limiting) and returns a Firebase custom token for UID = driver mobile.
- `createTrip`: admin-only; requires a per-trip `tariff_config`, creates an OPEN trip, and returns a six-digit Trip Access OTP once.
- `claimTrip`: driver-only; verifies active/online/approved driver, matching vehicle type and OTP, then atomically claims the OPEN trip.
- `advanceTrip`: driver-only lifecycle transition CLAIMED -> ARRIVED -> STARTED -> COMPLETED.
- `adminUpdateFare`: admin-only live fare edit; does not replace the trip's tariff snapshot.
- `adminManage`: admin-only driver approval/suspension and trip cancellation/reopening.

## Important rollout warning

These rules intentionally deny all direct trip writes and unauthenticated reads. The development branches now use Firebase Authentication and callable Functions for privileged operations, while the driver can only update a small allowlist of profile/location fields. **Do not deploy these rules to the live project yet.** The real Firebase project IDs/configuration and driver google-services.json have not been supplied or verified, and existing production documents/clients still need a controlled migration. Deploy and test against a separate staging Firebase project first.

The existing legacy documents use camelCase fields and statuses such as `searching` / `accepted`. New trusted backend documents use schemaVersion 2 and canonical snake_case fields/statuses. A deliberate migration/compatibility release is required before switching existing production clients/documents to schema v2. Do not mix legacy and v2 documents in one live collection without a migration plan.
