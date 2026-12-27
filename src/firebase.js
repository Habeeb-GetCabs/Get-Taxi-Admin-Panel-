import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

/**
 * ============================================================================
 * 1. ADMIN LOGIN PIN
 * Change this value anytime to update the Admin Panel login PIN.
 * ============================================================================
 */
export const ADMIN_PIN = "1234";

/**
 * ============================================================================
 * 2. SERVICE ZONES (Approx Locations)
 * Easily add, rename, or remove zones here. Must match the zone names used
 * by your Native Android Driver App.
 * ============================================================================
 */
export const ZONES = [
  "Gandhipuram",
  "RS Puram",
  "Airport",
  "Railway Station",
  "Ukkadam",
  "Singanallur",
  "Peelamedu",
  "Saravanampatti",
];

/**
 * ============================================================================
 * 3. SUPPORTED VEHICLE TYPES
 * Matches the `vehicleType` field in your Firestore `drivers` & `trips` docs.
 * ============================================================================
 */
export const VEHICLE_TYPES = ["Sedan", "SUV", "Hatchback", "Auto"];

/**
 * ============================================================================
 * 4. FIREBASE WEB APP CONFIGURATION
 * Paste your Firebase Web App credentials from:
 * Firebase Console -> Project Settings -> Your apps -> Web app -> SDK setup
 *
 * Once you replace the placeholder strings below, this panel automatically
 * connects to Cloud Firestore with real-time `onSnapshot` listeners.
 * ============================================================================
 */
export const firebaseConfig = {
  apiKey: "PASTE_YOUR_API_KEY",
  authDomain: "PASTE_YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_YOUR_PROJECT_ID",
  storageBucket: "PASTE_YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "PASTE_YOUR_MESSAGING_SENDER_ID",
  appId: "PASTE_YOUR_APP_ID",
};

/**
 * Detects whether real Firebase credentials have been pasted above.
 * While false, the panel runs in Local Preview Mode so you can test every
 * workflow before connecting your live Firestore database.
 */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    !firebaseConfig.apiKey.startsWith("PASTE_YOUR_") &&
    !firebaseConfig.projectId.startsWith("PASTE_YOUR_") &&
    !firebaseConfig.appId.startsWith("PASTE_YOUR_")
);

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;

/**
 * Firestore database instance (used across all `onSnapshot`, `addDoc`, and
 * `updateDoc` calls when `isFirebaseConfigured` is true).
 * @type {import("firebase/firestore").Firestore | null}
 */
export const db = app ? getFirestore(app) : null;
