"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
  OAuthProvider,
  signInWithPopup,
  type Auth,
} from "firebase/auth";

export type OAuthProviderName = "google" | "github" | "twitter" | "apple";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim(),
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, ""),
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim(),
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim(),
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

export async function signInWithOAuth(providerName: OAuthProviderName): Promise<string> {
  const instance = ensureAuth();
  let provider;
  switch (providerName) {
    case "google":
      provider = new GoogleAuthProvider();
      break;
    case "github": {
      const github = new GithubAuthProvider();
      github.addScope("read:user");
      // Needed when the account keeps its email private; PaceUp requires a verified email.
      github.addScope("user:email");
      provider = github;
      break;
    }
    case "twitter": {
      const twitter = new OAuthProvider("twitter.com");
      provider = twitter;
      break;
    }
    case "apple": {
      const apple = new OAuthProvider("apple.com");
      apple.addScope("email");
      apple.addScope("name");
      provider = apple;
      break;
    }
  }
  const credential = await signInWithPopup(instance, provider);
  return credential.user.getIdToken();
}