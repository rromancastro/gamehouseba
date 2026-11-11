import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getDashboardDatabasePool } from './dashboard/database.mjs';
import { SqlDocumentStore } from './sqlDocumentStore.mjs';
import { ApplicationDataBridge } from './applicationDataBridge.mjs';

const getServiceAccount = () => {
    if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
        return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
    }

    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

    if (!projectId || !clientEmail || !privateKey) {
        throw new Error("Faltan credenciales de Firebase Admin en el entorno.");
    }

    return {
        projectId,
        clientEmail,
        privateKey,
    };
};

const getAdminApp = () => {
    if (getApps().length) return getApps()[0];

    return initializeApp({
        credential: cert(getServiceAccount()),
    });
};

export const getAdminDb = () => {
    const backend = process.env.DOCUMENT_STORE_BACKEND || 'firestore';
    if (backend === 'firestore') return getFirestore(getAdminApp());
    if (!['bridge', 'mysql'].includes(backend)) throw new Error('DOCUMENT_STORE_BACKEND no es valido.');
    if (process.env.SITE_CONTENT_MYSQL_ENABLED !== 'true') throw new Error('El contenido del sitio debe usar MySQL antes de migrar el resto.');
    const key = '__GAMEHOUSE_APPLICATION_' + backend.toUpperCase() + '__';
    if (!globalThis[key]) {
        const account = backend === 'bridge' ? getServiceAccount() : null;
        const projectId = account ? account.projectId || account.project_id : process.env.DOCUMENT_DATA_PROJECT_ID;
        const sql = new SqlDocumentStore(getDashboardDatabasePool(), { projectId });
        globalThis[key] = backend === 'mysql' ? sql : new ApplicationDataBridge(getFirestore(getAdminApp()), sql);
    }
    return globalThis[key];
};
export const getAdminAuth = () => getAuth(getAdminApp());
