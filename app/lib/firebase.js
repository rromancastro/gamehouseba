// Import the functions you need from the SDKs you need
import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyA49EVmJD7seMVKG1H6NlijnFjHwdrBRj0",
  authDomain: "game-house-5c6ee.firebaseapp.com",
  projectId: "game-house-5c6ee",
  storageBucket: "game-house-5c6ee.firebasestorage.app",
  messagingSenderId: "7430895740",
  appId: "1:7430895740:web:2b4d15fffef9184006f1f9"
};

// Initialize Firebase
export const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
