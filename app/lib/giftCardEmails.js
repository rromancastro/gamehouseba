const getEmailConfig = () => {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;

    if (!apiKey || !from) {
        throw new Error("Faltan RESEND_API_KEY y/o RESEND_FROM_EMAIL.");
    }

    return { apiKey, from };
};

const formatDate = (value) => {
    const date = typeof value?.toDate === "function" ? value.toDate() : new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return new Intl.DateTimeFormat("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    }).format(date);
};

const sendEmail = async ({ to, subject, html }) => {
    const { apiKey, from } = getEmailConfig();

    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            from,
            to,
            subject,
            html,
        }),
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data?.message || "No se pudo enviar el email.");
    }

    return data;
};

export const sendBuyerGiftCardEmail = (giftCard) => {
    return sendEmail({
        to: giftCard["email-cliente"],
        subject: "Compraste una Gift Card en Game House",
        html: `
            <h1>Tu compra fue confirmada</h1>
            <p>Hola ${giftCard["nombre-cliente"]}, recibimos tu compra de una Gift Card.</p>
            <p>Destinatario: <strong>${giftCard["nombre-destinatario"]}</strong></p>
            <p>Fecha de entrega: <strong>${formatDate(giftCard["fecha-entrega"])}</strong></p>
            <p>El codigo se enviara al destinatario en la fecha elegida.</p>
        `,
    });
};

export const sendRecipientGiftCardEmail = (giftCard) => {
    return sendEmail({
        to: giftCard["email-destinatario"],
        subject: "Recibiste una Gift Card de Game House",
        html: `
            <h1>Recibiste una Gift Card</h1>
            <p>Hola ${giftCard["nombre-destinatario"]}, ${giftCard["nombre-cliente"]} te envio una Gift Card de Game House.</p>
            <p>Tu codigo es:</p>
            <h2>${giftCard["codigo-gift-card"]}</h2>
            <p>Presenta este codigo para usar tu gift card.</p>
        `,
    });
};
