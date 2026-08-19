import { createHash } from "node:crypto";
import { getAdminDb } from "@/app/lib/firebaseAdmin";
import { requestBookeo } from "@/app/lib/bookeoClient";

const COLLECTION = "whatsapp-booking-confirmations";
const TEST_CUSTOMER_NAME = "PRUEBA WEB";
const DEFAULT_ROOM_WARNING = "Importante la sala no es apta para claustrofóbicos, embarazadas o menores de 14 años!! 🚨";
const DEFAULT_FORM_LINK_1 = "https://forms.gle/SZxq324hVZ3KViFQ8";
const DEFAULT_FORM_LINK_2 = "https://forms.gle/qjzhTzHP1G5eDi8o8";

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

const getRoomName = (booking) => [
    booking?.productName,
    booking?.product?.name,
    booking?.product?.title,
    booking?.event?.productName,
    booking?.event?.product?.name,
    booking?.slot?.productName,
].find(Boolean) || "Sala a confirmar";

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
    const templateName = process.env.WHATSAPP_TEMPLATE_NAME;

    if (!accessToken || !phoneNumberId || !templateName) {
        throw new Error("Faltan WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID y/o WHATSAPP_TEMPLATE_NAME.");
    }

    return { accessToken, phoneNumberId, templateName };
};

export const sendConfirmationTemplate = async (booking) => {
    const bookingNumber = getBookingNumber(booking);
    const phone = normalizePhone(getPhone(booking));
    if (!bookingNumber) throw new Error("La reserva no tiene numero de Bookeo.");
    if (!phone) throw new Error(`La reserva ${bookingNumber} no tiene telefono.`);

    const { accessToken, phoneNumberId, templateName } = getWhatsAppConfig();
    const customerName = getCustomerName(booking);
    const templateParameters = [
        customerName,
        getBookingTime(booking),
        getRoomName(booking),
        process.env.WHATSAPP_ROOM_WARNING || DEFAULT_ROOM_WARNING,
        process.env.WHATSAPP_FORM_LINK_1 || DEFAULT_FORM_LINK_1,
        process.env.WHATSAPP_FORM_LINK_2 || DEFAULT_FORM_LINK_2,
    ].map((text) => ({ type: "text", text: String(text) }));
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
                components: [{ type: "body", parameters: templateParameters }],
            },
        }),
        cache: "no-store",
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.error?.message || "WhatsApp rechazo el mensaje.");

    const messageId = payload?.messages?.[0]?.id;
    await getAdminDb().collection(COLLECTION).doc(bookingDocumentId(bookingNumber)).set({
        bookingNumber,
        customerName,
        startTime: getBookingStartTime(booking),
        phone,
        messageId: messageId || "",
        status: "sent",
        sentAt: Date.now(),
    }, { merge: true });

    return { bookingNumber, messageId };
};

export const claimConfirmation = async (booking) => {
    const bookingNumber = getBookingNumber(booking);
    const ref = getAdminDb().collection(COLLECTION).doc(bookingDocumentId(bookingNumber));

    return getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (snapshot.exists) return false;

        transaction.create(ref, {
            bookingNumber,
            customerName: getCustomerName(booking),
            startTime: getBookingStartTime(booking),
            status: "sending",
            claimedAt: Date.now(),
        });
        return true;
    });
};

export const releaseConfirmationClaim = async (bookingNumber) => {
    await getAdminDb().collection(COLLECTION).doc(bookingDocumentId(bookingNumber)).delete();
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

export const recordBookingAnswer = async (document, booking, answer) => {
    const bookingNumber = getBookingNumber(booking);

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
    ]);
};
