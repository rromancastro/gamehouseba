import {
    GoogleAuthProvider,
    getAuth,
    createUserWithEmailAndPassword,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut,
} from "firebase/auth";
import { app } from "./firebase";

const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

export const registerWithEmail = async (email, password) => {
    const credentials = await createUserWithEmailAndPassword(auth, email, password);

    return credentials.user;
};

export const loginWithEmail = async (email, password) => {
    const credentials = await signInWithEmailAndPassword(auth, email, password);

    return credentials.user;
};

export const loginWithGoogle = async () => {
    const credentials = await signInWithPopup(auth, googleProvider);

    return credentials.user;
};

export const logout = () => signOut(auth);

export const listenAuthState = (callback) => onAuthStateChanged(auth, callback);

export const getCurrentUser = () => auth.currentUser;
