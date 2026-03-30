import { initializeApp, getApps, FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

// Firebase configuration using values found in .env.local
// Hardcoding these temporarily to bypass Cloudflare Pages build-time variable propagation issues
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzasyDUR8QqkhIyCvhVHjUfUbvPfRLGKs7AglVQ",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "prismicx-c8284.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "prismicx-c8284",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "prismicx-c8284.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "245892641306",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:245892641306:web:50947bbc284accf430d7a3",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-KDDNMCGY7R"
};

const hasFirebaseConfig = true; // Hardcoded to true as we are providing values directly

// Avoid re-initialization in HMR
export const firebaseApp: FirebaseApp | null = getApps().length 
  ? getApps()[0] 
  : (hasFirebaseConfig ? initializeApp(firebaseConfig) : null);

export const auth: Auth | null = (firebaseApp && hasFirebaseConfig) ? getAuth(firebaseApp) : null;

// Lazily initialize Firestore to avoid "Service firestore is not available" error
let firestoreInstance: Firestore | null = null;
export const getDb = (): Firestore | null => {
  if (firestoreInstance) return firestoreInstance;
  if (firebaseApp && hasFirebaseConfig) {
    try {
      firestoreInstance = getFirestore(firebaseApp);
      return firestoreInstance;
    } catch (error) {
      console.error("Failed to initialize Firestore:", error);
      return null;
    }
  }
  return null;
};

export const db = getDb();
