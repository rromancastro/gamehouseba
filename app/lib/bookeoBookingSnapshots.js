import { getAdminDb } from "@/app/lib/firebaseAdmin";
import { bookingPhoneKey } from "./whatsappBookingMatch";
import { runBookingTransaction } from './bookingChangeJournal.mjs';

const COLLECTION = "bookeo-booking-snapshots";
const CACHE_META_DOCUMENT = "bookeo-api-cache-meta/state";

const getBookingNumber = (booking, fallback = "") => String(
    booking?.bookingNumber || booking?.id || booking?.bookingId || fallback || ""
).trim();

const getCustomer = (booking) => (
    booking?.customer || booking?.customerDetails || booking?.participants?.customer || {}
);

const getCustomerName = (booking) => {
    const customer = getCustomer(booking);
    return [
        customer?.fullName,
        customer?.name,
        `${customer?.firstName || ""} ${customer?.lastName || ""}`.trim(),
        booking?.customerName,
        booking?.title,
    ].find(Boolean) || "";
};

const getCustomerPhone = (booking) => {
    const customer = getCustomer(booking);
    const phoneNumbers = [
        ...(Array.isArray(customer?.phoneNumbers) ? customer.phoneNumbers : []),
        ...(Array.isArray(booking?.phoneNumbers) ? booking.phoneNumbers : []),
    ];

    return [
        customer?.phone,
        customer?.phoneNumber,
        customer?.mobilePhone,
        booking?.customerPhone,
        booking?.phone,
        booking?.phoneNumber,
        ...phoneNumbers.map((phone) => phone?.number || phone?.phoneNumber || phone?.value),
    ].find(Boolean) || "";
};

const getParticipantsCount = (booking) => {
    const numbers = booking?.participants?.numbers;
    if (Array.isArray(numbers)) {
        return numbers.reduce((total, participant) => total + Number(participant?.number || 0), 0);
    }

    return Number(booking?.participantsCount || booking?.numParticipants || booking?.numberOfParticipants || 0);
};

export const buildBookeoBookingSnapshot = (booking, { itemId = "", eventTimestamp = "" } = {}) => {
    const bookingNumber = getBookingNumber(booking, itemId);
    if (!bookingNumber) return null;

    const status = String(booking?.status || booking?.state || booking?.bookingStatus || "");
    const normalizedStatus = status.toLowerCase();

    return {
        bookingNumber,
        productId:
            booking?.productId ||
            booking?.product?.productId ||
            booking?.product?.id ||
            booking?.event?.productId ||
            booking?.slot?.productId ||
            "",
        productName:
            booking?.productName ||
            booking?.product?.name ||
            booking?.event?.productName ||
            booking?.slot?.productName ||
            "",
        startTime:
            booking?.startTime ||
            booking?.event?.startTime ||
            booking?.slot?.startTime ||
            "",
        customerName: getCustomerName(booking),
        customerPhone: getCustomerPhone(booking),
        customerPhoneKey: bookingPhoneKey(getCustomerPhone(booking)),
        participantsCount: getParticipantsCount(booking),
        status,
        canceled: Boolean(
            booking?.canceled ||
            booking?.cancelled ||
            normalizedStatus.includes("cancel")
        ),
        eventTimestamp: eventTimestamp || "",
        syncedAt: Date.now(),
    };
};

export const saveBookeoBookingSnapshot = async (booking, metadata = {}) => {
    const snapshot = buildBookeoBookingSnapshot(booking, metadata);
    if (!snapshot) return null;

    const db = getAdminDb();
    const ref = db.collection(COLLECTION).doc(snapshot.bookingNumber);
    await runBookingTransaction(db, async (transaction) => {
        const previous = (await transaction.get(ref)).data();
        if (previous?.phoneOverride) {
            snapshot.customerPhone = previous.phoneOverride;
            snapshot.customerPhoneKey = bookingPhoneKey(previous.phoneOverride);
        }
        transaction.set(ref, snapshot, { merge: true });
    });
    return snapshot;
};

export const saveBookeoWebhookBookingSnapshot = async (message) => {
    if (!message?.item?.bookingNumber) return null;

    return saveBookeoBookingSnapshot(message.item, {
        itemId: message.itemId,
        eventTimestamp: message.timestamp,
    });
};

export const processBookeoWebhookMessage = async (message, messageId, { previousMessageLost = false } = {}) => {
    const db = getAdminDb();
    const metaRef = db.doc(CACHE_META_DOCUMENT);
    const bookingSnapshot = message?.item?.bookingNumber
        ? buildBookeoBookingSnapshot(message.item, {
            itemId: message.itemId,
            eventTimestamp: message.timestamp,
        })
        : null;
    const now = Date.now();

    const processed = await runBookingTransaction(db, async (transaction) => {
        const metaSnapshot = await transaction.get(metaRef);
        if (metaSnapshot.data()?.lastWebhookMessageId === messageId) return false;

        if (bookingSnapshot) {
            const previous = (await transaction.get(db.collection(COLLECTION).doc(bookingSnapshot.bookingNumber))).data();
            if (previous?.phoneOverride) {
                bookingSnapshot.customerPhone = previous.phoneOverride;
                bookingSnapshot.customerPhoneKey = bookingPhoneKey(previous.phoneOverride);
            }
            transaction.set(
                db.collection(COLLECTION).doc(bookingSnapshot.bookingNumber),
                bookingSnapshot,
                { merge: true },
            );
        }
        transaction.set(metaRef, {
            bookingsInvalidatedAt: now,
            slotsInvalidatedAt: now,
            revision: now,
            lastWebhookMessageId: messageId,
            lastWebhookAt: now,
            ...(previousMessageLost ? { webhookGapDetectedAt: now } : {}),
        }, { merge: true });
        return true;
    });

    if (processed) globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();
    return processed;
};

export const getBookeoBookingSnapshot = async (bookingNumber) => {
    const normalizedBookingNumber = String(bookingNumber || "").trim();
    if (!normalizedBookingNumber) return null;

    const snapshot = await getAdminDb().collection(COLLECTION).doc(normalizedBookingNumber).get();
    return snapshot.exists ? snapshot.data() : null;
};
