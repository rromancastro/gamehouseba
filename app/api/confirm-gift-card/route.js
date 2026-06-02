import { MercadoPagoConfig, Payment } from "mercadopago";
import { doc, getDoc, setDoc, Timestamp } from "firebase/firestore";
import { db } from "@/app/lib/firebase";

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

const getTimestampFromDate = (value) => {
    if (!value) return Timestamp.now();

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return Timestamp.now();

    return Timestamp.fromDate(date);
};

const getRequiredMetadata = (payment) => {
    const metadata = payment.metadata || {};

    return {
        apellidoCliente: metadata.customer_last_name,
        direccionCliente: metadata.customer_address,
        emailCliente: metadata.customer_email,
        emailDestinatario: metadata.recipient_email,
        fechaEntrega: metadata.delivery_date,
        nombreCliente: metadata.customer_name,
        nombreDestinatario: metadata.recipient_name,
        telefonoCliente: metadata.customer_phone,
    };
};

const hasRequiredMetadata = (metadata) => {
    return Object.values(metadata).every(Boolean);
};

export async function POST(req) {
    try {
        const { paymentId } = await req.json();

        if (!paymentId) {
            return Response.json(
                { error: "Falta paymentId." },
                { status: 400 }
            );
        }

        const paymentClient = new Payment(getMercadoPagoClient());
        const payment = await paymentClient.get({ id: paymentId });

        if (payment.status !== "approved") {
            return Response.json(
                { error: "El pago todavia no esta aprobado.", status: payment.status },
                { status: 409 }
            );
        }

        const documentId = payment.external_reference || `payment-${payment.id}`;
        const giftCardRef = doc(db, "gift-cards", documentId);
        const existingGiftCard = await getDoc(giftCardRef);

        if (existingGiftCard.exists()) {
            return Response.json({
                id: existingGiftCard.id,
                giftCard: existingGiftCard.data(),
                created: false,
            });
        }

        const metadata = getRequiredMetadata(payment);

        if (!hasRequiredMetadata(metadata)) {
            return Response.json(
                { error: "El pago no tiene todos los datos de la gift card." },
                { status: 422 }
            );
        }

        const giftCard = {
            "apellido-cliente": metadata.apellidoCliente,
            "codigo-gift-card": generateGiftCardCode(),
            "direccion-cliente": metadata.direccionCliente,
            "email-cliente": metadata.emailCliente,
            "email-destinatario": metadata.emailDestinatario,
            "fecha-compra": getTimestampFromDate(payment.date_approved || payment.date_created),
            "fecha-entrega": getTimestampFromDate(metadata.fechaEntrega),
            "nombre-cliente": metadata.nombreCliente,
            "nombre-destinatario": metadata.nombreDestinatario,
            "telefono-cliente": metadata.telefonoCliente,
        };

        await setDoc(giftCardRef, giftCard);

        return Response.json({
            id: giftCardRef.id,
            giftCard,
            created: true,
        });
    } catch (error) {
        console.error("ERROR CONFIRM GIFT CARD:", error);

        return Response.json(
            { error: error.message || "No se pudo confirmar la gift card." },
            { status: 500 }
        );
    }
}
