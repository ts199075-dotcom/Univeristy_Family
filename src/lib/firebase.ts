import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, inMemoryPersistence, setPersistence } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

// Always keep authentication strictly in-memory so exiting, closing, or reloading
// the application requires signing in again and never leaves an active session behind.
export const authPersistenceReady = setPersistence(auth, inMemoryPersistence).catch((err) => {
  console.warn('Auth persistence setup notice:', err);
});

export { firebaseConfig };

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
      return false;
    }
    // Non-offline errors (e.g., missing doc) still indicate server reachability
    return true;
  }
}

testConnection();
