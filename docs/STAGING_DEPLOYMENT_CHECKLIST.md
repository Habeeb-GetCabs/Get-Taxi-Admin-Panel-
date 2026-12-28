# Get Taxi Firebase staging deployment

## Verified staging resources

- Firebase project: `taxi-staging-288d3`
- Project number: `574881694137`
- Android package: `com.gettaxi.driver`
- Firestore database: `(default)`, Firestore Native, Standard, `asia-south1` (Mumbai)
- Functions source region: `asia-south1`
- Android `google-services.json` was checked against the repository copy; identifiers match.

## Before deploying

1. The project currently showed the Spark plan in the Firebase Console. Cloud Functions deployment may require the Blaze plan and can incur charges. This workflow refuses to run unless its manual dispatch input `confirm_blaze` is checked. This is an explicit operator confirmation; it does not upgrade billing automatically.
2. Create a dedicated Google Cloud service account in `taxi-staging-288d3` with only the deployment roles required for Firebase Functions, Firestore rules/indexes, Artifact Registry/Cloud Build, and service enablement. Avoid Owner if narrower roles are sufficient.
3. Add the service account JSON contents as a GitHub Actions repository secret named `FIREBASE_STAGING_SERVICE_ACCOUNT`. Never commit the JSON or share it in chat.
4. Confirm the staging project's billing plan and budget alerts in Google Cloud. Do not point this workflow at production.
5. Provision the initial administrator in Firebase Authentication, then assign the custom claim using the checked-in script:
   `GOOGLE_APPLICATION_CREDENTIALS=/secure/path/service-account.json node scripts/set-admin-claim.mjs FIREBASE_AUTH_UID`.
6. Review the Admin and Driver client compatibility with the v2 Firestore schema before enabling the new rules.

## Deployment

The workflow `.github/workflows/deploy-firebase-staging.yml` is manual only. It:
- checks the typed project ID is exactly `taxi-staging-288d3`;
- verifies the service account's `project_id` matches;
- builds the Cloud Functions;
- deploys Functions, Firestore rules and indexes to the staging project only.

To run it, use GitHub Actions → Deploy Get Taxi Firebase Staging → Run workflow. Type `taxi-staging-288d3` and explicitly check the Blaze confirmation only after billing is configured and approved.

## Safety and compatibility

- No project billing changes are automated.
- No production project is configured or targeted.
- Firestore rules intentionally deny direct trip writes and unauthenticated access; Admin web reads require an authenticated user with the `role: admin` custom claim.
- Legacy documents/statuses and schemaVersion 2 documents are not interchangeable. Validate the staging clients against the v2 schema before rollout.
- The database is currently empty according to the Firebase Console screenshot; re-check before deploying.
