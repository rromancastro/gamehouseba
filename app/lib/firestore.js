import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
} from "firebase/firestore";
import { db } from "./firebase.js";

export const getDocuments = async (collectionName, options = {}) => {
    const collectionRef = collection(db, collectionName);
    const collectionQuery = options.orderBy
        ? query(collectionRef, orderBy(options.orderBy, options.direction || "desc"))
        : collectionRef;

    const snapshot = await getDocs(collectionQuery);

    return snapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
    }));
};

export const listenDocuments = (collectionName, callback, onError, options = {}) => {
    const collectionRef = collection(db, collectionName);
    const collectionQuery = options.orderBy
        ? query(collectionRef, orderBy(options.orderBy, options.direction || "desc"))
        : collectionRef;

    return onSnapshot(collectionQuery, (snapshot) => {
        callback(snapshot.docs.map((document) => ({
            id: document.id,
            ...document.data(),
        })));
    }, onError);
};

export const getDocumentById = async (collectionName, documentId) => {
    const documentRef = doc(db, collectionName, documentId);
    const snapshot = await getDoc(documentRef);

    if (!snapshot.exists()) return null;

    return {
        id: snapshot.id,
        ...snapshot.data(),
    };
};

export const postDocument = async (collectionName, data) => {
    const documentRef = await addDoc(collection(db, collectionName), {
        ...data,
        createdAt: serverTimestamp(),
    });

    return documentRef.id;
};

export const updateDocument = async (collectionName, documentId, data) => {
    const documentRef = doc(db, collectionName, documentId);

    await updateDoc(documentRef, {
        ...data,
        updatedAt: serverTimestamp(),
    });

    return documentId;
};

export const setDocument = async (collectionName, documentId, data) => {
    const documentRef = doc(db, collectionName, documentId);

    await setDoc(documentRef, {
        ...data,
        updatedAt: serverTimestamp(),
    }, { merge: true });

    return documentId;
};

export const deleteDocument = async (collectionName, documentId) => {
    const documentRef = doc(db, collectionName, documentId);

    await deleteDoc(documentRef);

    return documentId;
};
