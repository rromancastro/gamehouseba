import { bookingPhoneKey, selectUpcomingWhatsAppBooking } from "./whatsappBookingMatch";
import { isBarberPhotoBooking } from "./bookingPhotoMessage";
import { createHash, randomUUID } from "node:crypto";
import { getAdminDb } from "@/app/lib/firebaseAdmin";
import { requestBookeo } from "@/app/lib/bookeoClient";
import { getBookeoBookingSnapshot, saveBookeoBookingSnapshot } from "@/app/lib/bookeoBookingSnapshots";
import { runBookingTransaction, setBookingDocument, deleteBookingDocument, commitBookingMutations } from './bookingChangeJournal.mjs';

const COLLECTION = "whatsapp-booking-confirmations";
const AUTOMATED_REPLY_COLLECTION = "whatsapp-automated-replies";
const TARGET_ROOM_NAME = "GUARDIAN DE LA NOCHE";
const CONFIRMATION_WINDOW_MS = 24 * 60 * 60 * 1000;
const BOOKING_STABILITY_DELAY_MS = 5 * 60 * 1000;
const DEFAULT_ROOM_WARNING = "Importante la sala no es apta para claustrofóbicos, embarazadas o menores de 14 años!! 🚨";
const DEFAULT_FORM_LINK_1 = "https://forms.gle/SZxq324hVZ3KViFQ8";
const DEFAULT_FORM_LINK_2 = "https://forms.gle/qjzhTzHP1G5eDi8o8";
const CANCELLATION_TEMPLATE_NAME = "reserva_cancelada_por_cliente_es";
const CONFIRMED_TEMPLATE_NAME = "reserva_confirmada_por_cliente_es";
const BARBER_CONFIRMED_TEMPLATE_NAME = "reserva_confirmada_por_cliente_es_ba";
const BARBER_CONFIRMATION_TEMPLATE_NAME = "reserva_confirmacion_24h_barber_es";
const AUTOMATED_REPLY_TEMPLATE_NAME = "respuesta_chat_automatizado_es";
const BARBER_ROOM_NAME = "the barber shop";
const BARBER_LOCATION_LINK = "https://maps.app.goo.gl/8MA7WPeMzU2bS8ov6";
const DEFAULT_LOCATION_LINK = "https://goo.gl/maps/4mjr4kjqUz8dpVaj8";

export const isWhatsAppAutomationEnabled = () => (
    String(process.env.WHATSAPP_AUTOMATION_ENABLED || "").trim().toLowerCase() === "true"
);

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

const isBookingStableForConfirmation = (booking, now) => {
    const changedAt = Math.max(...[booking.lastChangeTime, booking.lastUpdatedTime, booking.creationTime]
        .map(value => Date.parse(value)).filter(Number.isFinite));
    return !Number.isFinite(changedAt) || now - changedAt >= BOOKING_STABILITY_DELAY_MS;
};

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
    "EL GUARDIAN DE LA NOCHE": TARGET_ROOM_NAME,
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

export const isConfirmationExcluded = (booking) => String(getCustomerName(booking)).toUpperCase().includes("EV#");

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

const normalizePhone = (rawPhone, { international = false } = {}) => {
    let phone = String(rawPhone || "").replace(/\D/g, "");
    if (!phone) return "";
    const defaultCountryCode = String(process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "54").replace(/\D/g, "");

    const hasInternationalPrefix = String(rawPhone || "").trim().startsWith("+") || phone.startsWith("00");
    if (phone.startsWith("00")) phone = phone.slice(2);
    if (!international && !hasInternationalPrefix && defaultCountryCode === "54" && !phone.startsWith("54")) {
        phone = phone.replace(/^0/, "").replace(/^(\d{2,4})15/, "$1");
        phone = `549${phone}`;
    }

    return phone;
};

const bookingDocumentId = (bookingNumber) => createHash("sha256").update(bookingNumber).digest("hex");

const setConfirmation = (bookingNumber, data) => {
    const db = getAdminDb();
    return setBookingDocument(db, db.collection(COLLECTION).doc(bookingDocumentId(bookingNumber)), data, { merge: true }, 'whatsapp-confirmation');
};

const getSendingPhone = async (booking) => {
    const snapshot = await getBookeoBookingSnapshot(getBookingNumber(booking));
    return snapshot?.phoneOverride
        ? normalizePhone(snapshot.phoneOverride, { international: true })
        : normalizePhone(getPhone(booking));
};

export const updateBookingPhone = async (bookingNumber, rawPhone) => {
    if (typeof rawPhone !== "string" || rawPhone.length > 40 || !/^[+\d\s().-]+$/.test(rawPhone)) {
        throw photoError("Ingresá un teléfono válido con código de país.");
    }
    const phone = normalizePhone(rawPhone, { international: true });
    if (!/^[1-9]\d{7,14}$/.test(phone)) throw photoError("Ingresá un teléfono válido con código de país.");
    const booking = await requestBookeo(`/bookings/${encodeURIComponent(bookingNumber)}`);
    if (getBookingNumber(booking) !== bookingNumber) throw photoError("Reserva no encontrada.", 404);
    await saveBookeoBookingSnapshot(booking);
    const db = getAdminDb();
    await runBookingTransaction(db, async (transaction) => {
        const ref = db.collection(COLLECTION).doc(bookingDocumentId(bookingNumber));
        const confirmation = (await transaction.get(ref)).data();
        if (["sending", "auto_canceling"].includes(confirmation?.status)) {
            throw photoError("Esperá a que termine el envío antes de editar el teléfono.", 409);
        }
        transaction.set(db.collection("bookeo-booking-snapshots").doc(bookingNumber), {
            phoneOverride: phone, customerPhone: phone, customerPhoneKey: bookingPhoneKey(phone),
        }, { merge: true });
        transaction.set(ref, {
            bookingNumber, startTime: getBookingStartTime(booking), correctedPhone: phone,
        }, { merge: true });
    });
    return { phone };
};

export const resendBookingConfirmation = async (bookingNumber) => {
    const booking = await requestBookeo(`/bookings/${encodeURIComponent(bookingNumber)}`, {
        query: { expandCustomer: "true" },
    });
    if (getBookingNumber(booking) !== bookingNumber) throw photoError("Reserva no encontrada.", 404);
    if (isCanceled(booking) || isConfirmationExcluded(booking) || !(Date.parse(getBookingStartTime(booking)) > Date.now())) {
        throw photoError("Solo se pueden enviar confirmaciones de reservas futuras activas que no sean eventos.");
    }
    await saveBookeoBookingSnapshot(booking);
    if (!await claimConfirmation(booking, { resend: true })) {
        throw photoError("No se puede reenviar: la reserva ya está confirmada/cancelada, hay un envío en curso o se envió hace menos de un minuto.", 409);
    }
    try {
        const result = await sendConfirmationTemplate(booking);
        if (!result.sent) throw photoError("La reserva ya no permite enviar una confirmación.", 409);
        return result;
    } catch (error) {
        if (!error.status) await recordConfirmationError(bookingNumber, error);
        throw error;
    }
};

const isCanceled = (booking) => {
    const statuses = [booking?.status, booking?.state, booking?.bookingStatus, booking?.cancellationStatus];
    return Boolean(
        booking?.canceled || booking?.cancelled ||
        booking?.canceledTime || booking?.cancelledTime ||
        booking?.cancellationTime || booking?.cancellationDate ||
        statuses.some((status) => String(status || "").toLowerCase().includes("cancel"))
    );
};

export const fetchBooking = async (bookingNumber) => {
    const booking = await getBookeoBookingSnapshot(bookingNumber);
    if (!booking) throw new Error(`No existe un snapshot para la reserva ${bookingNumber}.`);
    return booking;
};

export const fetchUpcomingWhatsAppBookings = async (now = new Date()) => {
    const end = new Date(now.getTime() + CONFIRMATION_WINDOW_MS);
    const query = {
        startTime: now.toISOString(),
        endTime: end.toISOString(),
        includeCanceled: "false",
        expandCustomer: "true",
        expandParticipants: "true",
        itemsPerPage: 100,
    };
    const firstPayload = await requestBookeo("/bookings", { query });
    const bookings = [...valueFrom(firstPayload)];
    const pageNavigationToken = firstPayload?.info?.pageNavigationToken || firstPayload?.pageNavigationToken || "";
    const totalPages = Math.min(Math.max(Number(firstPayload?.info?.totalPages || firstPayload?.totalPages || 1), 1), 50);

    if (pageNavigationToken) {
        for (let pageNumber = 2; pageNumber <= totalPages; pageNumber += 1) {
            const payload = await requestBookeo("/bookings", {
                query: { pageNavigationToken, pageNumber },
            });
            bookings.push(...valueFrom(payload));
        }
    }

    const uniqueBookings = new Map(
        bookings.map((booking) => [getBookingNumber(booking), booking]),
    );
    uniqueBookings.delete("");

    const matchedBookings = [...uniqueBookings.values()].filter(
        (booking) => !isCanceled(booking) && !isConfirmationExcluded(booking)
            && new Date(getBookingStartTime(booking)).getTime() >= now.getTime()
            && new Date(getBookingStartTime(booking)).getTime() <= end.getTime()
            && isBookingStableForConfirmation(booking, now.getTime()),
    );
    // Each snapshot opens a transaction; keep large batches within the shared SQL pool.
    for (const booking of matchedBookings) await saveBookeoBookingSnapshot(booking);

    return matchedBookings;
};

const photoError = (message, status = 400) => Object.assign(new Error(message), { status });

export const sendBookingPhoto = async (bookingNumber, photo) => {
    if (!photo || typeof photo.arrayBuffer !== "function" || !["image/jpeg", "image/png"].includes(photo.type)
        || !photo.size || photo.size > 5 * 1024 * 1024) {
        throw photoError("Elegí una foto JPG o PNG de hasta 5 MB.");
    }
    const bytes = Buffer.from(await photo.arrayBuffer());
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if ((photo.type === "image/jpeg" && !isJpeg) || (photo.type === "image/png" && !isPng)) {
        throw photoError("El archivo no es una foto JPG o PNG válida.");
    }
    const { accessToken, phoneNumberId } = getWhatsAppConfig();
    const booking = await requestBookeo(`/bookings/${encodeURIComponent(bookingNumber)}`, {
        query: { expandCustomer: "true" },
    });
    if (!booking || getBookingNumber(booking) !== bookingNumber) throw photoError("No se pudo verificar la reserva.");
    const barberPhoto = isBarberPhotoBooking(booking);
    const photoTemplateName = barberPhoto
        ? "foto_post_visita_barber"
        : "foto_post_visita";
    const photoTemplateLanguage = "es_AR";
    const db = getAdminDb();
    const adminStatus = await db.collection("reservas-admin-status").doc(bookingNumber).get();
    if (isCanceled(booking) || adminStatus.data()?.estado === "cancelado") throw photoError("La reserva está cancelada.");
    const phone = await getSendingPhone(booking);
    if (!/^\d{8,15}$/.test(phone)) throw photoError("La reserva no tiene un teléfono válido.");
    const ref = db.collection("whatsapp-booking-photos").doc(bookingDocumentId(bookingNumber));
    const attemptId = randomUUID();
    await runBookingTransaction(db, async (transaction) => {
        const previous = (await transaction.get(ref)).data();
        if (previous && previous.status !== "error" && previous.deliveryStatus !== "failed") {
            throw photoError("Esta reserva ya tiene una foto enviada o un envío pendiente de verificar.", 409);
        }
        transaction.set(ref, {
            bookingNumber, phone, startTime: getBookingStartTime(booking), attemptId,
            status: "sending", claimedAt: Date.now(), messageId: "", deliveryStatus: "", lastError: "",
        });
    });
    let messageRequestStarted = false;
    let definitelyRejected = false;
    try {
        const form = new FormData();
        form.set("messaging_product", "whatsapp");
        form.set("file", new Blob([bytes], { type: photo.type }), photo.type === "image/png" ? "foto.png" : "foto.jpg");
        const baseUrl = `https://graph.facebook.com/v23.0/${phoneNumberId}`;
        const upload = await fetch(`${baseUrl}/media`, {
            method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: form,
            signal: AbortSignal.timeout(60_000),
        });
        const media = await upload.json();
        if (!upload.ok || !media.id) {
            console.error("WhatsApp photo upload rejected", {
                status: upload.status,
                code: media.error?.code,
                subcode: media.error?.error_subcode,
                traceId: media.error?.fbtrace_id,
            });
            const reason = media.error?.message || "Respuesta inválida de Meta";
            const code = media.error?.code ? ` (código ${media.error.code})` : "";
            throw new Error(`Meta rechazó la subida de la foto${code}: ${reason}. No se envió el mensaje.`);
        }
        await setBookingDocument(db, ref, { mediaId: media.id }, { merge: true }, 'whatsapp-photo');
        messageRequestStarted = true;
        const response = await fetch(`${baseUrl}/messages`, {
            method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({
                messaging_product: "whatsapp", to: phone, type: "template", biz_opaque_callback_data: attemptId,
                template: {
                    name: photoTemplateName, language: { code: photoTemplateLanguage },
                    components: [{ type: "header", parameters: [{ type: "image", image: { id: media.id } }] }],
                },
            }),
            signal: AbortSignal.timeout(60_000),
        });
        const payload = await response.json();
        definitelyRejected = !response.ok && Boolean(payload.error) && response.status < 500;
        if (!response.ok || !payload.messages?.[0]?.id) throw new Error(payload.error?.message || "No se pudo confirmar el envío.");
        const result = { bookingNumber, status: "sent", messageId: payload.messages[0].id, sentAt: Date.now() };
        await runBookingTransaction(db, async (transaction) => {
            if ((await transaction.get(ref)).data()?.attemptId === attemptId) {
                transaction.set(ref, result, { merge: true });
            }
        });
        const recommendationTemplateName = barberPhoto ? "recomendanos_palermo" : "recomendanos_recoleta";
        let recommendation;
        try {
            const recommendationMessageId = await sendWhatsAppTemplate({
                phone, templateName: recommendationTemplateName, parameters: [],
            });
            if (!recommendationMessageId) throw new Error("Meta no devolvió un identificador de mensaje.");
            recommendation = {
                recommendationTemplateName, recommendationStatus: "sent",
                recommendationMessageId, recommendationSentAt: Date.now(),
            };
        } catch (error) {
            recommendation = {
                recommendationTemplateName, recommendationStatus: "unknown",
                lastError: `La foto fue enviada, pero no se pudo confirmar el envío de la recomendación: ${error.message}`,
            };
        }
        await setBookingDocument(db, ref, recommendation, { merge: true }, 'whatsapp-photo');
        return { ...result, ...recommendation };
    } catch (error) {
        const uncertain = messageRequestStarted && !definitelyRejected;
        const lastError = uncertain
            ? "No se pudo confirmar el envío. Verificá la conversación antes de intentar otro envío."
            : error.message;
        await runBookingTransaction(db, async (transaction) => {
            const current = (await transaction.get(ref)).data();
            if (current?.attemptId === attemptId && current.status === "sending") {
                transaction.set(ref, { status: uncertain ? "unknown" : "error", lastError }, { merge: true });
            }
        });
        throw photoError(lastError, 502);
    }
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
    if (!/^[1-9]\d{7,14}$/.test(String(phone || ""))) {
        throw new Error("La reserva no tiene un teléfono válido con código de país.");
    }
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
    if (!response.ok) {
        const message = payload?.error?.message || "WhatsApp rechazo el mensaje.";
        const details = payload?.error?.error_data?.details || "";
        const error = new Error(details ? `${message}: ${details}` : message);
        error.metaCode = payload?.error?.code || null;
        error.metaDetails = details;
        error.metaTraceId = payload?.error?.fbtrace_id || "";
        throw error;
    }

    return payload?.messages?.[0]?.id || "";
};

export const sendConfirmationTemplate = async (booking) => {
    const bookingNumber = getBookingNumber(booking);
    if (!bookingNumber) throw new Error("La reserva no tiene numero de Bookeo.");
    if (isConfirmationExcluded(booking)) return { bookingNumber, sent: false, reason: "event_booking" };

    const skipCanceledBooking = async () => {
        await setConfirmation(bookingNumber, {
            bookingNumber,
            status: "cancelado",
            skippedAt: Date.now(),
        });
        return { bookingNumber, sent: false, reason: "booking_canceled" };
    };

    if (isCanceled(booking)) return skipCanceledBooking();

    const currentBooking = await requestBookeo(`/bookings/${encodeURIComponent(bookingNumber)}`, {
        query: { expandCustomer: "true" },
    });
    if (!currentBooking || getBookingNumber(currentBooking) !== bookingNumber) {
        throw new Error(`No se pudo verificar el estado actual de la reserva ${bookingNumber}.`);
    }
    if (isConfirmationExcluded(currentBooking)) {
        await setConfirmation(bookingNumber, {
            bookingNumber, status: "excluded", skippedAt: Date.now(),
        });
        return { bookingNumber, sent: false, reason: "event_booking" };
    }
    const adminStatus = await getAdminDb().collection("reservas-admin-status").doc(bookingNumber).get();
    if (isCanceled(currentBooking) || adminStatus.data()?.estado === "cancelado") {
        return skipCanceledBooking();
    }
    if (adminStatus.data()?.estado === "confirmado") {
        await setConfirmation(bookingNumber, {
            bookingNumber, status: "confirmado", skippedAt: Date.now(),
        });
        return { bookingNumber, sent: false, reason: "booking_confirmed" };
    }

    await saveBookeoBookingSnapshot(currentBooking);
    const phone = await getSendingPhone(currentBooking);
    if (!phone) throw new Error(`La reserva ${bookingNumber} no tiene telefono.`);

    const customerName = getCustomerName(currentBooking);
    const barberRoom = isBarberRoom(currentBooking);
    const templateName = barberRoom
        ? BARBER_CONFIRMATION_TEMPLATE_NAME
        : process.env.WHATSAPP_TEMPLATE_NAME;
    if (!templateName) throw new Error("Falta WHATSAPP_TEMPLATE_NAME.");

    const messageId = await sendWhatsAppTemplate({
        phone,
        templateName,
        parameters: barberRoom
            ? [customerName, getBookingDate(currentBooking), getBookingTime(currentBooking)]
            : [
                customerName,
                getBookingDate(currentBooking),
                getBookingTime(currentBooking),
                getWhatsAppRoomName(currentBooking),
                getRoomWarning(currentBooking),
                getMinorFormLink(currentBooking),
                process.env.WHATSAPP_FORM_LINK_2 || DEFAULT_FORM_LINK_2,
            ],
    });

    const sentAt = Date.now();
    await setConfirmation(bookingNumber, {
        bookingNumber,
        customerName,
        startTime: getBookingStartTime(currentBooking),
        roomName: getRoomName(currentBooking),
        phone,
        messageId: messageId || "",
        status: "sent",
        sentAt,
    });

    return { bookingNumber, messageId, sent: true };
};

const sendCancellationTemplate = async (booking) => {
    const bookingNumber = getBookingNumber(booking);
    const phone = await getSendingPhone(booking);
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
    const phone = await getSendingPhone(booking);
    if (!phone) throw new Error(`La reserva ${bookingNumber} no tiene telefono.`);

    return sendWhatsAppTemplate({
        phone,
        templateName: isBarberRoom(booking) ? BARBER_CONFIRMED_TEMPLATE_NAME : CONFIRMED_TEMPLATE_NAME,
        parameters: [
            getCustomerName(booking),
            getBookingDate(booking),
            getBookingTime(booking),
            getWhatsAppRoomName(booking),
            isBarberRoom(booking) ? BARBER_LOCATION_LINK : DEFAULT_LOCATION_LINK,
        ],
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

const getAutomatedReplyContext = async (message, phone) => {
    // An explicit reply identifies a reservation; an unquoted message does not.
    let explicit = message?.context?.id
        ? await findConfirmationByMessageId(message.context.id)
        : null;
    if (explicit && bookingPhoneKey(explicit.data()?.phone) !== bookingPhoneKey(phone)) explicit = null;
    const referenceTime = Number(message?.timestamp || 0) * 1000 || Date.now();
    let confirmationData = explicit?.data() || {};
    let booking = null;
    if (explicit && bookingPhoneKey(confirmationData.phone) === bookingPhoneKey(phone)) {
        booking = await fetchBooking(confirmationData.bookingNumber).catch(() => null);
    } else {
        const collection = getAdminDb().collection("bookeo-booking-snapshots");
        const indexed = await collection.where("customerPhoneKey", "==", bookingPhoneKey(phone)).get();
        let candidates = indexed.docs.map((document) => document.data());
        // Legacy snapshots have no phone key. Include them until they are resynced.
        // A UTC day margin also covers startTime values stored with local offsets.
        const legacy = await collection.where("startTime", ">=", new Date(referenceTime - 86400000).toISOString()).get();
        candidates.push(...legacy.docs.map((document) => document.data()).filter((item) => !item.customerPhoneKey));
        booking = selectUpcomingWhatsAppBooking(candidates, phone, referenceTime);
        if (!booking) return {};
        const confirmation = await getAdminDb().collection(COLLECTION)
            .doc(bookingDocumentId(getBookingNumber(booking))).get();
        confirmationData = confirmation.exists ? confirmation.data() : {};
    }
    if (!booking && !explicit) return {};
    return {
        confirmationDocumentId: explicit?.id || (confirmationData.bookingNumber ? bookingDocumentId(confirmationData.bookingNumber) : ""),
        bookingNumber: getBookingNumber(booking) || confirmationData.bookingNumber || "",
        customerName: getCustomerName(booking) || confirmationData.customerName || "",
        startTime: getBookingStartTime(booking) || confirmationData.startTime || "",
        roomName: booking ? getRoomName(booking) : confirmationData.roomName || "",
        bookingStatus: confirmationData.status || "",
        bookeoStatus: String(booking?.status || booking?.state || booking?.bookingStatus || ""),
    };
};

export const sendAutomatedReply = async (message) => {
    const incomingMessageId = String(message?.id || "");
    const phone = normalizePhone(message?.from, { international: true });
    if (!incomingMessageId || !phone) return false;

    const ref = getAdminDb().collection(AUTOMATED_REPLY_COLLECTION)
        .doc(bookingDocumentId(incomingMessageId));
    const claimed = await runBookingTransaction(getAdminDb(), async (transaction) => {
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
        await setBookingDocument(getAdminDb(), ref, {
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
        await deleteBookingDocument(getAdminDb(), ref, 'whatsapp-reply-failure');
        throw error;
    }
};

export const claimConfirmation = async (booking, { resend = false } = {}) => {
    if (isConfirmationExcluded(booking)) return false;
    const bookingNumber = getBookingNumber(booking);
    const ref = getAdminDb().collection(COLLECTION).doc(bookingDocumentId(bookingNumber));

    return runBookingTransaction(getAdminDb(), async (transaction) => {
        const adminStatus = await transaction.get(
            getAdminDb().collection("reservas-admin-status").doc(bookingNumber),
        );
        if (["confirmado", "cancelado"].includes(adminStatus.data()?.estado)) return false;
        const snapshot = await transaction.get(ref);
        const previous = snapshot.data();
        if (resend) {
            if (previous?.status && !["sent", "error"].includes(previous.status)) return false;
            if (Date.now() - Number(previous?.claimedAt || previous?.sentAt || 0) < 60_000) return false;
        } else if (previous?.status && previous.status !== "error") return false;

        transaction.set(ref, {
            bookingNumber,
            customerName: getCustomerName(booking),
            startTime: getBookingStartTime(booking),
            roomName: getRoomName(booking),
            status: "sending",
            claimedAt: Date.now(),
            attemptCount: Number(snapshot.data()?.attemptCount || 0) + 1,
            lastError: "",
            lastErrorCode: null,
            lastErrorDetails: "",
            lastErrorTraceId: "",
            messageId: "",
            sentAt: null,
            deliveryStatus: "",
            deliveryErrors: [],
            autoCancellationError: "",
        }, { merge: true });
        return true;
    });
};

export const recordConfirmationError = async (bookingNumber, error) => {
    await setConfirmation(bookingNumber, {
        status: "error",
        lastError: error?.message || String(error || "Error desconocido"),
        lastErrorCode: error?.metaCode || null,
        lastErrorDetails: error?.metaDetails || "",
        lastErrorTraceId: error?.metaTraceId || "",
        lastErrorAt: Date.now(),
    });
};

export const findConfirmationByMessageId = async (messageId) => {
    const snapshot = await getAdminDb().collection(COLLECTION).where("messageId", "==", messageId).limit(1).get();
    return snapshot.empty ? null : snapshot.docs[0];
};

export const recordWhatsAppStatus = async (status) => {
    const messageId = status?.id;
    if (!messageId) return;

    const photos = await getAdminDb().collection("whatsapp-booking-photos")
        .where(status.biz_opaque_callback_data ? "attemptId" : "messageId", "==",
            status.biz_opaque_callback_data || messageId).limit(1).get();
    if (!photos.empty) {
        const ref = photos.docs[0].ref;
        await runBookingTransaction(getAdminDb(), async (transaction) => {
            const current = (await transaction.get(ref)).data();
            if (status.biz_opaque_callback_data ? current?.attemptId !== status.biz_opaque_callback_data : current?.messageId !== messageId) return;
            const ranks = { sent: 1, failed: 2, delivered: 3, read: 4 };
            if (!ranks[status.status] || (ranks[current?.deliveryStatus] || 0) > ranks[status.status]) return;
            transaction.set(ref, {
                deliveryStatus: status.status,
                status: "sent",
                messageId,
                deliveryUpdatedAt: Date.now(),
                lastError: status.status === "failed"
                    ? (status.errors?.[0]?.error_data?.details || status.errors?.[0]?.title || "WhatsApp no pudo entregar la foto.") : "",
            }, { merge: true });
        });
        return;
    }

    const confirmation = await findConfirmationByMessageId(messageId);
    if (!confirmation) return;

    await runBookingTransaction(getAdminDb(), async (transaction) => {
        const current = (await transaction.get(confirmation.ref)).data();
        if (current?.messageId !== messageId) return;
        transaction.set(confirmation.ref, {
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
    });
};

const updateAutomatedReplyBookingStatus = async (bookingNumber, bookingStatus) => {
    const db = getAdminDb();
    const snapshot = await db.collection(AUTOMATED_REPLY_COLLECTION)
        .where("bookingNumber", "==", bookingNumber)
        .get();
    if (snapshot.empty) return;

    await commitBookingMutations(db, snapshot.docs.map(replyDocument => ({
        kind: 'set', ref: replyDocument.ref, data: {
            bookingStatus,
            bookingStatusUpdatedAt: Date.now(),
        }, options: { merge: true },
    })), 'whatsapp-reply-booking-status');
};

export const recordBookingAnswer = async (document, booking, answer) => {
    const bookingNumber = getBookingNumber(booking);

    if (answer === "confirmado") {
        const confirmedMessageId = await sendConfirmedTemplate(booking);
        await setBookingDocument(getAdminDb(), document.ref, { confirmedMessageId }, { merge: true }, 'whatsapp-answer');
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
        await setBookingDocument(getAdminDb(), document.ref, { cancellationMessageId }, { merge: true }, 'whatsapp-answer');
    }

    await Promise.all([
        setBookingDocument(getAdminDb(), getAdminDb().collection("reservas-admin-status").doc(bookingNumber), {
            estado: answer,
            bookingNumber,
            productId: booking?.productId || booking?.product?.productId || booking?.product?.id || "",
            startTime: getBookingStartTime(booking),
            source: "whatsapp",
            updatedAt: Date.now(),
        }, { merge: true }),
        setBookingDocument(getAdminDb(), document.ref, { status: answer, answeredAt: Date.now() }, { merge: true }, 'whatsapp-answer'),
        updateAutomatedReplyBookingStatus(bookingNumber, answer),
    ]);
};
