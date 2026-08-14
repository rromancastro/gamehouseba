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
    where,
} from "firebase/firestore";
import { db } from "./firebase.js";

const getQueryConstraints = (options = {}) => {
    const constraints = [];

    if (Array.isArray(options.where)) {
        options.where.forEach(([fieldPath, opStr, value]) => {
            constraints.push(where(fieldPath, opStr, value));
        });
    }

    if (options.orderBy) {
        constraints.push(orderBy(options.orderBy, options.direction || "desc"));
    }

    return constraints;
};

export const getDocuments = async (collectionName, options = {}) => {
    const collectionRef = collection(db, collectionName);
    const queryConstraints = getQueryConstraints(options);
    const collectionQuery = queryConstraints.length
        ? query(collectionRef, ...queryConstraints)
        : collectionRef;

    const snapshot = await getDocs(collectionQuery);

    return snapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
    }));
};

export const listenDocuments = (collectionName, callback, onError, options = {}) => {
    const collectionRef = collection(db, collectionName);
    const queryConstraints = getQueryConstraints(options);
    const collectionQuery = queryConstraints.length
        ? query(collectionRef, ...queryConstraints)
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
