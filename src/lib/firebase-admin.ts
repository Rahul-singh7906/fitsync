import { initializeApp, getApps, cert, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import path from 'path';
import fs from 'fs';

// Firebase Admin SDK for server-side operations
let adminApp: App;
let adminDb: Firestore;

function getAdminApp(): App {
  if (!adminApp) {
    const existingApps = getApps();
    if (existingApps.length > 0) {
      adminApp = existingApps[0];
    } else {
      // Try multiple methods to get credentials

      // Method 1: JSON string in environment variable
      if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
        const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
        adminApp = initializeApp({
          credential: cert(serviceAccount),
          projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        });
      }
      // Method 2: Local service-key.json file (for local development)
      else {
        const serviceKeyPath = path.join(process.cwd(), 'service-key.json');
        if (fs.existsSync(serviceKeyPath)) {
          const serviceAccount = JSON.parse(fs.readFileSync(serviceKeyPath, 'utf-8'));
          adminApp = initializeApp({
            credential: cert(serviceAccount),
            projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          });
        } else {
          // Fallback: Initialize with application default credentials
          adminApp = initializeApp({
            projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          });
        }
      }
    }
  }
  return adminApp;
}

function getAdminFirestore(): Firestore {
  if (!adminDb) {
    getAdminApp();
    adminDb = getFirestore();
  }
  return adminDb;
}

export { getAdminApp, getAdminFirestore };
export default getAdminApp;
