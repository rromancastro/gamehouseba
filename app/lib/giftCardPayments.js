import { MercadoPagoConfig, Payment } from "mercadopago";
import { Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/app/lib/firebaseAdmin";
import { sendBuyerGiftCardEmail, sendRecipientGiftCardEmail } from "@/app/lib/giftCardEmails";

const CODE_CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const getMercadoPagoAccessToken = () => {
    const accessToken = process.env.MP_ACCESS_TOKEN;

    if (!accessToken) {
        throw new Error("Falta MP_ACCESS_TOKEN en el entorno.");
    }

    return accessToken;
};

const getMercadoPagoClient = () => {
    return new MercadoPagoConfig({ accessToken: getMercadoPagoAccessToken() });
};

const generateGiftCardCode = () => {
    return Array.from({ length: 5 }, () => {
        const index = Math.floor(Math.random() * CODE_CHARACTERS.length);
        return CODE_CHARACTERS[index];
    }).join("");
};

const codeExists = async (code, transaction) => {
    const query = getAdminDb()
        .collection("gift-cards")
        .where("codigo-gift-card", "==", code)
        .limit(1);
    const snapshot = transaction ? await transaction.get(query) : await query.get();

    return !snapshot.empty;
};

const generateUniqueGiftCardCode = async (transaction) => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
        const code = generateGiftCardCode();

        if (!(await codeExists(code, transaction))) {
            return code;
        }
    }

    throw new Error("No se pudo generar un codigo unico de gift card.");
};

const getTimestampFromDate = (value) => {
    if (!value) return Timestamp.now();

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return Timestamp.now();

    return Timestamp.fromDate(date);
};

const getEmailLockExpiration = () => {
    return Timestamp.fromDate(new Date(Date.now() + 10 * 60 * 1000));
};

const isEmailLocked = (value) => {
    const date = typeof value?.toDate === "function" ? value.toDate() : null;

    return Boolean(date && date.getTime() > Date.now());
};

const getRequiredMetadata = (payment) => {
    const metadata = payment.metadata || {};

    return {
        apellidoCliente: metadata.customer_last_name,
        direccionCliente: metadata.customer_address,
        emailCliente: metadata.customer_email,
        emailDestinatario: metadata.recipient_email,
        fechaActivacion: metadata.activation_date || metadata.delivery_date,
        cantidadPersonas: metadata.gift_card_players,
        monto: metadata.gift_card_amount,
        nombreCliente: metadata.customer_name,
        nombreDestinatario: metadata.recipient_name,
        telefonoCliente: metadata.customer_phone,
    };
};

const hasRequiredMetadata = (metadata) => {
    return Object.values({
        apellidoCliente: metadata.apellidoCliente,
        direccionCliente: metadata.direccionCliente,
        emailCliente: metadata.emailCliente,
        emailDestinatario: metadata.emailDestinatario,
        fechaActivacion: metadata.fechaActivacion,
        nombreCliente: metadata.nombreCliente,
        nombreDestinatario: metadata.nombreDestinatario,
        telefonoCliente: metadata.telefonoCliente,
    }).every(Boolean);
};

const claimEmailTask = async (giftCardRef, task) => {
    return getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(giftCardRef);

        if (!snapshot.exists) return null;

        const latestGiftCard = snapshot.data();

        if (latestGiftCard[task.sentField] || isEmailLocked(latestGiftCard[task.lockField])) {
            return null;
        }

        transaction.update(giftCardRef, {
            [task.errorField]: null,
            [task.lockField]: getEmailLockExpiration(),
        });

        return latestGiftCard;
    });
};

const sendClaimedEmail = async (giftCardRef, giftCard, task) => {
    try {
        await task.send(giftCard);

        await giftCardRef.update({
            [task.errorField]: null,
            [task.lockField]: null,
            [task.sentField]: true,
        });

        giftCard[task.errorField] = null;
        giftCard[task.lockField] = null;
        giftCard[task.sentField] = true;
    } catch (error) {
        const message = error?.message || "No se pudo enviar el email.";

        await giftCardRef.update({
            [task.errorField]: message,
            [task.lockField]: null,
        });

        giftCard[task.errorField] = message;
        giftCard[task.lockField] = null;
    }
};

export const sendConfirmationEmails = async (giftCardRef, giftCard, options = {}) => {
    const { onlyPending = false } = options;
    const emailTasks = [];

    if (!onlyPending || !giftCard["email-comprador-enviado"]) {
        emailTasks.push({
            errorField: "email-comprador-error",
            lockField: "email-comprador-enviando-hasta",
            send: sendBuyerGiftCardEmail,
            sentField: "email-comprador-enviado",
        });
    }

    if (!onlyPending || !giftCard["email-destinatario-enviado"]) {
        emailTasks.push({
            errorField: "email-destinatario-error",
            lockField: "email-destinatario-enviando-hasta",
            send: sendRecipientGiftCardEmail,
            sentField: "email-destinatario-enviado",
        });
    }

    if (!emailTasks.length) return;

    await Promise.all(emailTasks.map(async (task) => {
        const claimedGiftCard = await claimEmailTask(giftCardRef, task);

        if (!claimedGiftCard) return;

        await sendClaimedEmail(giftCardRef, claimedGiftCard, task);

        Object.assign(giftCard, claimedGiftCard);
    }));
};

export const confirmGiftCardPayment = async (paymentId) => {
    const paymentClient = new Payment(getMercadoPagoClient());
    const payment = await paymentClient.get({ id: paymentId });

    if (payment.status !== "approved") {
        const error = new Error("El pago todavia no esta aprobado.");
        error.status = 409;
        error.paymentStatus = payment.status;
        throw error;
    }

    const documentId = payment.external_reference || `payment-${payment.id}`;
    const giftCardRef = getAdminDb().collection("gift-cards").doc(documentId);
    const existingGiftCard = await getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(giftCardRef);

        return snapshot.exists
            ? { id: snapshot.id, giftCard: snapshot.data() }
            : null;
    });

    if (existingGiftCard) {
        await sendConfirmationEmails(giftCardRef, existingGiftCard.giftCard, { onlyPending: true });
        return {
            id: existingGiftCard.id,
            giftCard: existingGiftCard.giftCard,
            created: false,
        };
    }

    const metadata = getRequiredMetadata(payment);

    if (!hasRequiredMetadata(metadata)) {
        const error = new Error("El pago no tiene todos los datos de la gift card.");
        error.status = 422;
        throw error;
    }

    const giftCard = {
        "apellido-cliente": metadata.apellidoCliente,
        "direccion-cliente": metadata.direccionCliente,
        "email-cliente": metadata.emailCliente,
        "email-destinatario": metadata.emailDestinatario,
        "email-comprador-enviado": false,
        "email-destinatario-enviado": false,
        "fecha-compra": getTimestampFromDate(payment.date_approved || payment.date_created),
        "fecha-activacion": getTimestampFromDate(metadata.fechaActivacion),
        "cantidad-personas": Number(metadata.cantidadPersonas) || 0,
        "monto": Number(metadata.monto) || Number(payment.transaction_amount) || 0,
        "nombre-cliente": metadata.nombreCliente,
        "nombre-destinatario": metadata.nombreDestinatario,
        "telefono-cliente": metadata.telefonoCliente,
    };

    const createdGiftCard = await getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(giftCardRef);

        if (snapshot.exists) {
            return {
                giftCard: snapshot.data(),
                wasCreated: false,
            };
        }

        const record = { ...giftCard, "codigo-gift-card": await generateUniqueGiftCardCode(transaction) };
        transaction.set(giftCardRef, record);

        return {
            giftCard: record,
            wasCreated: true,
        };
    });

    await sendConfirmationEmails(giftCardRef, createdGiftCard.giftCard, { onlyPending: !createdGiftCard.wasCreated });

    return {
        id: giftCardRef.id,
        giftCard: createdGiftCard.giftCard,
        created: createdGiftCard.wasCreated,
    };
};
