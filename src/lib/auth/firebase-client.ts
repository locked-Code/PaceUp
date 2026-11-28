"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, GithubAuthProvider, signInWithPopup, type Auth } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

function ensureAuth(): Auth {
  if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId) {
    throw new Error("Firebase OAuth is not configured.");
  }
  if (!app) {
    app = getApps()[0] ?? initializeApp(firebaseConfig as Required<typeof firebaseConfig>);
  }
  if (!auth) auth = getAuth(app);
  return auth;
}

export async function signInWithOAuth(providerName: "google" | "github"): Promise<string> {
  const instance = ensureAuth();
  const provider = providerName === "google" ? new GoogleAuthProvider() : new GithubAuthProvider();
  if (provider instanceof GithubAuthProvider) provider.addScope("read:user");
  const credential = await signInWithPopup(instance, provider);
  return credential.user.getIdToken();
}
