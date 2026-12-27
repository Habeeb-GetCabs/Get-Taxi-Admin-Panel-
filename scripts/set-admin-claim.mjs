import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const uid = process.argv[2];
if (!uid) {
  console.error("Usage: GOOGLE_APPLICATION_CREDENTIALS=/path/service-account.json node scripts/set-admin-claim.mjs <firebase-auth-uid>");
  process.exit(1);
}

initializeApp({ credential: applicationDefault() });
await getAuth().setCustomUserClaims(uid, { role: "admin" });
console.log(`Admin role assigned to Firebase Auth UID: ${uid}`);
