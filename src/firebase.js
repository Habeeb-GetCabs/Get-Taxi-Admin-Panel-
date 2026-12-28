import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";

export const ZONES = [
  "Gandhipuram", "RS Puram", "Airport", "Railway Station",
  "Ukkadam", "Singanallur", "Peelamedu", "Saravanampatti",
];
export const VEHICLE_TYPES = ["Sedan", "SUV", "Hatchback", "Auto"];

// Firebase web configuration for the isolated Get Taxi staging project.
// These identifiers are public client configuration, not server credentials.
export const firebaseConfig = {
  apiKey: "AIzaSyDpS1DkjPYK1N7qeeZtwaZ4x061DkZArRg",
  authDomain: "taxi-staging-288d3.firebaseapp.com",
  projectId: "taxi-staging-288d3",
  storageBucket: "taxi-staging-288d3.firebasestorage.app",
  messagingSenderId: "574881694137",
  appId: "1:574881694137:web:3fd89ddcbf7abf7af6b668",
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.appId &&
  !firebaseConfig.apiKey.startsWith("PASTE_YOUR_") &&
  !firebaseConfig.projectId.startsWith("PASTE_YOUR_") &&
  !firebaseConfig.appId.startsWith("PASTE_YOUR_")
);

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const functions = app ? getFunctions(app, "asia-south1") : null;
