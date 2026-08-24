import { createHash } from "node:crypto";
import { getAdminDb } from "@/app/lib/firebaseAdmin";
import { requestBookeo } from "@/app/lib/bookeoClient";

const COLLECTION = "whatsapp-booking-confirmations";
const AUTOMATED_REPLY_COLLECTION = "whatsapp-automated-replies";
const TEST_CUSTOMER_NAME = "PRUEBA WEB";
const DEFAULT_ROOM_WARNING = "Importante la sala no es apta para claustrofóbicos, embarazadas o menores de 14 años!! 🚨";
const DEFAULT_FORM_LINK_1 = "https://forms.gle/SZxq324hVZ3KViFQ8";
const DEFAULT_FORM_LINK_2 = "https://forms.gle/qjzhTzHP1G5eDi8o8";
const CANCELLATION_TEMPLATE_NAME = "reserva_cancelada_por_cliente_es";
const CONFIRMED_TEMPLATE_NAME = "reserva_confirmada_por_cliente_es";
const NO_RESPONSE_CANCELLATION_TEMPLATE_NAME = "reserva_cancelada_sin_respuesta_es";
const BARBER_CONFIRMATION_TEMPLATE_NAME = "reserva_confirmacion_24h_barber_es";
const AUTOMATED_REPLY_TEMPLATE_NAME = "respuesta_chat_automatizado_es";
const BARBER_ROOM_NAME = "the barber shop";
const BARBER_LOCATION_LINK = "https://maps.app.goo.gl/8MA7WPeMzU2bS8ov6";
const DEFAULT_LOCATION_LINK = "https://goo.gl/maps/4mjr4kjqUz8dpVaj8";

const valueFrom = (payload) => {
    if (Array.isArray(payload)) return payload;
    return payload?.data || payload?.items || payload?.bookings || payload?.results || [];
};

export const getBookingNumber = (booking) => String(
    booking?.bookingNumber || booking?.id || booking?.bookingId || ""
);

export const getBookingStartTime = (booking) => (
    booking?.startTime || booking?.event?.startTime || booking?.slot?.startTime || ""
);

const getBookingTime = (booking) => {
    const startTime = getBookingStartTime(booking);
    if (!startTime) return "Horario a confirmar";

    const date = new Date(startTime);
    if (Number.isNaN(date.getTime())) return String(startTime);

    return new Intl.DateTimeFormat("es-AR", {
        timeZone: process.env.WHATSAPP_TIME_ZONE || "America/Argentina/Buenos_Aires",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).format(date);
};

const getBookingDate = (booking) => {
    const startTime = getBookingStartTime(booking);
    if (!startTime) return "Fecha a confirmar";

    const date = new Date(startTime);
    if (Number.isNaN(date.getTime())) return String(startTime);

    const dateParts = new Intl.DateTimeFormat("es-AR", {
        timeZone: process.env.WHATSAPP_TIME_ZONE || "America/Argentina/Buenos_Aires",
        weekday: "long",
        day: "numeric",
        month: "long",
    }).formatToParts(date);
    const part = (type) => dateParts.find((datePart) => datePart.type === type)?.value || "";
    const capitalize = (value) => value.charAt(0).toLocaleUpperCase("es-AR") + value.slice(1);

    return `${capitalize(part("weekday"))} ${part("day")} de ${capitalize(part("month"))}`;
};

const getRoomName = (booking) => [
    booking?.productName,
    booking?.product?.name,
    booking?.product?.title,
    booking?.event?.productName,
    booking?.event?.product?.name,
    booking?.slot?.productName,
].find(Boolean) || "Sala a confirmar";

const ROOM_EMOJIS = {
    "INFILTRADOS EN LA CASA BLANCA": "👮🏽‍♀️",
    "EL OTRO LADO": "👾",
    "OPERACION MEDELLIN": "🔫",
    "GUARDIAN DE LA NOCHE": "🦇",
    "PARANA AIRLINES": "🛩️",
    "LA GRAN ESTAFA": "💎",
};

const MINOR_FORM_LINKS = {
    "INFILTRADOS EN LA CASA BLANCA": "https://forms.gle/Uyunf6dVkvDsyQuA9",
    "EL OTRO LADO": "https://forms.gle/7MzTCy2KCyvpFVya7",
    "OPERACION MEDELLIN": "https://forms.gle/9Y78MMVouEQcz43q9",
    "GUARDIAN DE LA NOCHE": "https://forms.gle/PUwc2p8Z5LAqSL7H9",
    "PARANA AIRLINES": "https://forms.gle/9Ptr43teqwnZMURU6",
    "LA GRAN ESTAFA": "https://forms.gle/SZxq324hVZ3KViFQ8",
};

const normalizeRoomName = (roomName) => String(roomName || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.\s]+$/g, "")
    .trim()
    .toLocaleUpperCase("es");

const ROOM_NAME_ALIASES = {
    INFILTRADOS: "INFILTRADOS EN LA CASA BLANCA",
};

const getCanonicalRoomName = (booking) => {
    const normalizedRoomName = normalizeRoomName(getRoomName(booking));
    return ROOM_NAME_ALIASES[normalizedRoomName] || normalizedRoomName;
};

const getWhatsAppRoomName = (booking) => {
    const roomName = getRoomName(booking);
    const canonicalRoomName = getCanonicalRoomName(booking);
    const emoji = ROOM_EMOJIS[canonicalRoomName];

    return emoji ? `${canonicalRoomName}. ${emoji}` : roomName;
};

const getMinorFormLink = (booking) => (
    MINOR_FORM_LINKS[getCanonicalRoomName(booking)] ||
    process.env.WHATSAPP_FORM_LINK_1 ||
    DEFAULT_FORM_LINK_1
);

const getRoomWarning = (booking) => (
    getCanonicalRoomName(booking) === "LA GRAN ESTAFA"
        ? process.env.WHATSAPP_ROOM_WARNING || DEFAULT_ROOM_WARNING
        : "\u200B"
);

const isBarberRoom = (booking) => (
    getRoomName(booking).trim().toLocaleLowerCase("es") === BARBER_ROOM_NAME
);

const isEligibleForNoResponseCancellation = (booking, sentAt = Date.now()) => {
    const startAt = new Date(getBookingStartTime(booking)).getTime();
    const fourHours = 4 * 60 * 60 * 1000;

    return Number.isFinite(startAt) && startAt - sentAt > fourHours;
};

export const getCustomerName = (booking) => {
    const customer = booking?.customer || booking?.customerDetails || booking?.participants?.customer;
    return [
        customer?.fullName,
        customer?.name,
        `${customer?.firstName || ""} ${customer?.lastName || ""}`.trim(),
        booking?.customerName,
        booking?.title,
    ].find(Boolean) || "";
};

export const isTestBooking = (booking) => {
    const customer = booking?.customer || booking?.customerDetails || booking?.participants?.customer;
    const candidateNames = [
        getCustomerName(booking),
        customer?.firstName,
    ];

    return candidateNames.some(
        (name) => String(name || "").trim().toLocaleUpperCase("es") === TEST_CUSTOMER_NAME,
    );
};

const getPhone = (booking) => {
    const customer = booking?.customer || booking?.customerDetails || booking?.participants?.customer;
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

const normalizePhone = (rawPhone) => {
    let phone = String(rawPhone || "").replace(/\D/g, "");
    const defaultCountryCode = String(process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "54").replace(/\D/g, "");

    if (phone.startsWith("00")) phone = phone.slice(2);
    if (defaultCountryCode === "54" && !phone.startsWith("54")) {
        phone = phone.replace(/^0/, "").replace(/^(\d{2,4})15/, "$1");
        phone = `549${phone}`;
    }

    return phone;
};

const bookingDocumentId = (bookingNumber) => createHash("sha256").update(bookingNumber).digest("hex");

const isCanceled = (booking) => {
    const status = String(booking?.status || booking?.state || booking?.bookingStatus || "").toLowerCase();
    return Boolean(booking?.canceled || booking?.cancelled || status.includes("cancel"));
};

export const fetchBooking = (bookingNumber) => requestBookeo(`/bookings/${encodeURIComponent(bookingNumber)}`, {
    query: { expandCustomer: "true", expandParticipants: "true" },
});

export const fetchTestBookings = async () => {
    const testBookingNumber = String(process.env.WHATSAPP_TEST_BOOKING_NUMBER || "").trim();
    if (testBookingNumber) {
        const booking = await fetchBooking(testBookingNumber);
        return isCanceled(booking) ? [] : [booking];
    }

    const now = new Date();
    const end = new Date(now);
    end.setUTCFullYear(end.getUTCFullYear() + Number(process.env.WHATSAPP_TEST_LOOKAHEAD_YEARS || 2));
    const bookings = [];
    let windowStart = now;

    while (windowStart < end) {
        const windowEnd = new Date(Math.min(
            windowStart.getTime() + 30 * 24 * 60 * 60 * 1000,
            end.getTime(),
        ));
        let pageNavigationToken = "";

        do {
            const payload = await requestBookeo("/bookings", {
                query: {
                    startTime: windowStart.toISOString(),
                    endTime: windowEnd.toISOString(),
                    includeCanceled: "false",
                    expandCustomer: "true",
                    expandParticipants: "true",
                    itemsPerPage: 100,
                    pageNavigationToken,
                },
            });
            bookings.push(...valueFrom(payload));
            pageNavigationToken = payload?.info?.nextPageNavigationToken || payload?.nextPageNavigationToken || "";
        } while (pageNavigationToken);

        windowStart = windowEnd;
    }

    const uniqueBookings = new Map(
        bookings.map((booking) => [getBookingNumber(booking), booking]),
    );
    uniqueBookings.delete("");

    return [...uniqueBookings.values()].filter((booking) => isTestBooking(booking) && !isCanceled(booking));
};

const getWhatsAppConfig = () => {
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (!accessToken || !phoneNumberId) {
        throw new Error("Faltan WHATSAPP_ACCESS_TOKEN y/o WHATSAPP_PHONE_NUMBER_ID.");
    }

    return { accessToken, phoneNumberId };
};

const sendWhatsAppTemplate = async ({ phone, templateName, parameters }) => {
    const { accessToken, phoneNumberId } = getWhatsAppConfig();
    const components = parameters.length > 0
        ? [{
            type: "body",
            parameters: parameters.map((text) => ({ type: "text", text: String(text) })),
        }]
        : undefined;
    const response = await fetch(`https://graph.facebook.com/v23.0/${phoneNumberId}/messages`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            messaging_product: "whatsapp",
            to: phone,
            type: "template",
            template: {
                name: templateName,
                language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "es_AR" },
                ...(components ? { components } : {}),
            },
        }),
        cache: "no-store",
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.error?.message || "WhatsApp rechazo el mensaje.");

    return payload?.messages?.[0]?.id || "";
};

export const sendConfirmationTemplate = async (booking) => {
    const bookingNumber = getBookingNumber(booking);
    const phone = normalizePhone(getPhone(booking));
    if (!bookingNumber) throw new Error("La reserva no tiene numero de Bookeo.");
    if (!phone) throw new Error(`La reserva ${bookingNumber} no tiene telefono.`);

    const customerName = getCustomerName(booking);
    const barberRoom = isBarberRoom(booking);
    const templateName = barberRoom
        ? BARBER_CONFIRMATION_TEMPLATE_NAME
        : process.env.WHATSAPP_TEMPLATE_NAME;
    if (!templateName) throw new Error("Falta WHATSAPP_TEMPLATE_NAME.");

    const messageId = await sendWhatsAppTemplate({
        phone,
        templateName,
        parameters: barberRoom
            ? [customerName, getBookingDate(booking), getBookingTime(booking)]
            : [
                customerName,
                getBookingDate(booking),
                getBookingTime(booking),
                getWhatsAppRoomName(booking),
                getRoomWarning(booking),
                getMinorFormLink(booking),
                process.env.WHATSAPP_FORM_LINK_2 || DEFAULT_FORM_LINK_2,
            ],
    });

    const sentAt = Date.now();
    await getAdminDb().collection(COLLECTION).doc(bookingDocumentId(bookingNumber)).set({
        bookingNumber,
        customerName,
        startTime: getBookingStartTime(booking),
        roomName: getRoomName(booking),
        phone,
        messageId: messageId || "",
        status: "sent",
        sentAt,
        autoCancellationEligible: isEligibleForNoResponseCancellation(booking, sentAt),
    }, { merge: true });

    return { bookingNumber, messageId };
};

const sendCancellationTemplate = async (booking) => {
    const bookingNumber = getBookingNumber(booking);
    const phone = normalizePhone(getPhone(booking));
    if (!phone) throw new Error(`La reserva ${bookingNumber} no tiene telefono.`);

    return sendWhatsAppTemplate({
        phone,
        templateName: CANCELLATION_TEMPLATE_NAME,
        parameters: [
            getCustomerName(booking),
            getBookingDate(booking),
            getBookingTime(booking),
            getWhatsAppRoomName(booking),
        ],
    });
};

const sendConfirmedTemplate = async (booking) => {
    const bookingNumber = getBookingNumber(booking);
    const phone = normalizePhone(getPhone(booking));
    if (!phone) throw new Error(`La reserva ${bookingNumber} no tiene telefono.`);

    return sendWhatsAppTemplate({
        phone,
        templateName: CONFIRMED_TEMPLATE_NAME,
        parameters: [
            getCustomerName(booking),
            getBookingDate(booking),
            getBookingTime(booking),
            getWhatsAppRoomName(booking),
            isBarberRoom(booking) ? BARBER_LOCATION_LINK : DEFAULT_LOCATION_LINK,
        ],
    });
};

const sendNoResponseCancellationTemplate = async (booking) => {
    const bookingNumber = getBookingNumber(booking);
    const phone = normalizePhone(getPhone(booking));
    if (!phone) throw new Error(`La reserva ${bookingNumber} no tiene telefono.`);

    return sendWhatsAppTemplate({
        phone,
        templateName: NO_RESPONSE_CANCELLATION_TEMPLATE_NAME,
        parameters: [getCustomerName(booking), getBookingTime(booking), getWhatsAppRoomName(booking)],
    });
};

const getIncomingMessageText = (message) => [
    message?.text?.body,
    message?.image?.caption,
    message?.video?.caption,
    message?.document?.caption,
    message?.button?.text,
    message?.interactive?.button_reply?.title,
    message?.interactive?.list_reply?.title,
].find(Boolean) || `[${message?.type || "mensaje"}]`;

const findConfirmationForIncomingMessage = async (message, phone) => {
    const contextMessageId = message?.context?.id;
    if (contextMessageId) {
        const confirmation = await findConfirmationByMessageId(contextMessageId);
        if (confirmation) return confirmation;
    }

    const snapshot = await getAdminDb().collection(COLLECTION)
        .where("phone", "==", phone)
        .limit(10)
        .get();
    if (snapshot.empty) return null;

    return snapshot.docs.sort(
        (a, b) => Number(b.data()?.sentAt || 0) - Number(a.data()?.sentAt || 0),
    )[0];
};

const getAutomatedReplyContext = async (message, phone) => {
    const confirmation = await findConfirmationForIncomingMessage(message, phone);
    if (!confirmation) return {};

    const confirmationData = confirmation.data();
    let booking = null;
    try {
        booking = await fetchBooking(confirmationData.bookingNumber);
    } catch (error) {
        console.error("No se pudo actualizar la reserva asociada al mensaje de WhatsApp.", error);
    }

    return {
        confirmationDocumentId: confirmation.id,
        bookingNumber: confirmationData.bookingNumber || "",
        customerName: getCustomerName(booking) || confirmationData.customerName || "",
        startTime: getBookingStartTime(booking) || confirmationData.startTime || "",
        roomName: booking ? getRoomName(booking) : confirmationData.roomName || "",
        bookingStatus: confirmationData.status || "sent",
        bookeoStatus: String(booking?.status || booking?.state || booking?.bookingStatus || ""),
    };
};

export const sendAutomatedReply = async (message) => {
    const incomingMessageId = String(message?.id || "");
    const phone = normalizePhone(message?.from);
    if (!incomingMessageId || !phone) return false;

    const ref = getAdminDb().collection(AUTOMATED_REPLY_COLLECTION)
        .doc(bookingDocumentId(incomingMessageId));
    const claimed = await getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (snapshot.exists) return false;

        transaction.create(ref, {
            incomingMessageId,
            phone,
            status: "sending",
            claimedAt: Date.now(),
        });
        return true;
    });
    if (!claimed) return false;

    try {
        const reservationContext = await getAutomatedReplyContext(message, phone);
        const messageId = await sendWhatsAppTemplate({
            phone,
            templateName: AUTOMATED_REPLY_TEMPLATE_NAME,
            parameters: [],
        });
        await ref.set({
            ...reservationContext,
            incomingText: getIncomingMessageText(message),
            incomingType: message?.type || "unknown",
            receivedAt: Number(message?.timestamp || 0) * 1000 || Date.now(),
            messageId,
            status: "sent",
            sentAt: Date.now(),
            reviewed: false,
        }, { merge: true });
        return true;
    } catch (error) {
        await ref.delete();
        throw error;
    }
};

export const claimConfirmation = async (booking) => {
    const bookingNumber = getBookingNumber(booking);
    const ref = getAdminDb().collection(COLLECTION).doc(bookingDocumentId(bookingNumber));

    return getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (snapshot.exists && snapshot.data()?.status !== "error") return false;

        transaction.set(ref, {
            bookingNumber,
            customerName: getCustomerName(booking),
            startTime: getBookingStartTime(booking),
            roomName: getRoomName(booking),
            status: "sending",
            claimedAt: Date.now(),
            attemptCount: Number(snapshot.data()?.attemptCount || 0) + 1,
            lastError: "",
        }, { merge: true });
        return true;
    });
};

export const recordConfirmationError = async (bookingNumber, error) => {
    await getAdminDb().collection(COLLECTION).doc(bookingDocumentId(bookingNumber)).set({
        status: "error",
        lastError: error?.message || String(error || "Error desconocido"),
        lastErrorAt: Date.now(),
    }, { merge: true });
};

export const findConfirmationByMessageId = async (messageId) => {
    const snapshot = await getAdminDb().collection(COLLECTION).where("messageId", "==", messageId).limit(1).get();
    return snapshot.empty ? null : snapshot.docs[0];
};

export const recordWhatsAppStatus = async (status) => {
    const messageId = status?.id;
    if (!messageId) return;

    const confirmation = await findConfirmationByMessageId(messageId);
    if (!confirmation) return;

    await confirmation.ref.set({
        deliveryStatus: status?.status || "unknown",
        deliveryUpdatedAt: Date.now(),
        deliveryErrors: Array.isArray(status?.errors)
            ? status.errors.map((error) => ({
                code: error?.code || "",
                title: error?.title || "",
                message: error?.message || error?.error_data?.details || "",
            }))
            : [],
    }, { merge: true });
};

const updateAutomatedReplyBookingStatus = async (bookingNumber, bookingStatus) => {
    const db = getAdminDb();
    const snapshot = await db.collection(AUTOMATED_REPLY_COLLECTION)
        .where("bookingNumber", "==", bookingNumber)
        .get();
    if (snapshot.empty) return;

    const batch = db.batch();
    snapshot.docs.forEach((replyDocument) => {
        batch.set(replyDocument.ref, {
            bookingStatus,
            bookingStatusUpdatedAt: Date.now(),
        }, { merge: true });
    });
    await batch.commit();
};

export const cancelUnansweredBookings = async (now = Date.now()) => {
    const db = getAdminDb();
    const deadline = now + 4 * 60 * 60 * 1000;
    const snapshot = await db.collection(COLLECTION)
        .where("status", "in", ["sent", "auto_cancel_error"])
        .get();
    const results = [];

    for (const confirmationDocument of snapshot.docs) {
        const confirmation = confirmationDocument.data();
        if (!confirmation.autoCancellationEligible) continue;

        const startAt = new Date(confirmation.startTime).getTime();
        if (!Number.isFinite(startAt) || startAt > deadline) continue;
        if (startAt <= now) {
            await confirmationDocument.ref.set({ status: "expired", expiredAt: now }, { merge: true });
            continue;
        }

        const claimed = await db.runTransaction(async (transaction) => {
            const currentSnapshot = await transaction.get(confirmationDocument.ref);
            const current = currentSnapshot.data();
            if (!currentSnapshot.exists || !["sent", "auto_cancel_error"].includes(current?.status)) return false;

            transaction.set(confirmationDocument.ref, {
                status: "auto_canceling",
                autoCancellationClaimedAt: Date.now(),
                autoCancellationError: "",
            }, { merge: true });
            return true;
        });
        if (!claimed) continue;

        const bookingNumber = confirmation.bookingNumber;
        try {
            const booking = await fetchBooking(bookingNumber);
            const bookeoWasCanceledByAutomation = Boolean(confirmation.bookeoCanceledAt);

            if (isCanceled(booking) && !bookeoWasCanceledByAutomation) {
                await Promise.all([
                    confirmationDocument.ref.set({ status: "cancelado", answeredAt: Date.now() }, { merge: true }),
                    updateAutomatedReplyBookingStatus(bookingNumber, "cancelado"),
                ]);
                results.push({ bookingNumber, canceled: false, alreadyCanceled: true });
                continue;
            }

            if (!bookeoWasCanceledByAutomation) {
                await requestBookeo(`/bookings/${encodeURIComponent(bookingNumber)}`, {
                    method: "DELETE",
                    query: {
                        notifyUsers: "true",
                        notifyCustomer: "true",
                        trackInCustomerHistory: "true",
                        reason: "Cancelada automaticamente por falta de confirmacion",
                    },
                });
                await confirmationDocument.ref.set({ bookeoCanceledAt: Date.now() }, { merge: true });
            }

            const autoCancellationMessageId = await sendNoResponseCancellationTemplate(booking);
            await Promise.all([
                db.collection("reservas-admin-status").doc(bookingNumber).set({
                    estado: "cancelado",
                    bookingNumber,
                    productId: booking?.productId || booking?.product?.productId || booking?.product?.id || "",
                    startTime: getBookingStartTime(booking),
                    source: "whatsapp-auto-cancellation",
                    updatedAt: Date.now(),
                }, { merge: true }),
                confirmationDocument.ref.set({
                    status: "auto_cancelled",
                    autoCancelledAt: Date.now(),
                    autoCancellationMessageId,
                    autoCancellationError: "",
                }, { merge: true }),
                updateAutomatedReplyBookingStatus(bookingNumber, "auto_cancelled"),
            ]);
            results.push({ bookingNumber, canceled: true, messageId: autoCancellationMessageId });
        } catch (error) {
            await confirmationDocument.ref.set({
                status: "auto_cancel_error",
                autoCancellationError: error?.message || String(error),
                autoCancellationErrorAt: Date.now(),
            }, { merge: true });
            results.push({ bookingNumber, canceled: false, error: error?.message || String(error) });
        }
    }

    return results;
};

export const recordBookingAnswer = async (document, booking, answer) => {
    const bookingNumber = getBookingNumber(booking);

    if (answer === "confirmado") {
        const confirmedMessageId = await sendConfirmedTemplate(booking);
        await document.ref.set({ confirmedMessageId }, { merge: true });
    }

    if (answer === "cancelado") {
        await requestBookeo(`/bookings/${encodeURIComponent(bookingNumber)}`, {
            method: "DELETE",
            query: {
                notifyUsers: "true",
                notifyCustomer: "true",
                trackInCustomerHistory: "true",
                reason: "Cancelada por el cliente desde WhatsApp",
            },
        });

        const cancellationMessageId = await sendCancellationTemplate(booking);
        await document.ref.set({ cancellationMessageId }, { merge: true });
    }

    await Promise.all([
        getAdminDb().collection("reservas-admin-status").doc(bookingNumber).set({
            estado: answer,
            bookingNumber,
            productId: booking?.productId || booking?.product?.productId || booking?.product?.id || "",
            startTime: getBookingStartTime(booking),
            source: "whatsapp",
            updatedAt: Date.now(),
        }, { merge: true }),
        document.ref.set({ status: answer, answeredAt: Date.now() }, { merge: true }),
        updateAutomatedReplyBookingStatus(bookingNumber, answer),
    ]);
};
