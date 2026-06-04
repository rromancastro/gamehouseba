const getEmailConfig = () => {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;
    const replyTo = process.env.RESEND_REPLY_TO_EMAIL;
    const adminEmail = process.env.RESEND_ADMIN_EMAIL;

    if (!apiKey || !from) {
        throw new Error("Faltan RESEND_API_KEY y/o RESEND_FROM_EMAIL.");
    }

    return { adminEmail, apiKey, from, replyTo };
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

const formatMoney = (value) => {
    const amount = Number(value);

    if (!Number.isFinite(amount) || amount <= 0) return "";

    return `$${new Intl.NumberFormat("es-AR").format(amount)}`;
};

const escapeHtml = (value = "") => {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
};

const renderEmailLayout = ({ title, preview, children }) => {
    return `
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preview)}</div>
        <main style="margin:0;padding:0;background:#f7f3ff;font-family:Arial,Helvetica,sans-serif;color:#0A001A;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7f3ff;padding:32px 12px;">
                <tr>
                    <td align="center">
                        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:3px solid #0A001A;border-radius:16px;overflow:hidden;">
                            <tr>
                                <td style="background:#C6EF4C;padding:24px 28px;border-bottom:3px solid #0A001A;">
                                    <p style="margin:0 0 8px;font-size:14px;font-weight:700;letter-spacing:0;text-transform:uppercase;">Game House</p>
                                    <h1 style="margin:0;font-size:30px;line-height:1.08;">${escapeHtml(title)}</h1>
                                </td>
                            </tr>
                            <tr>
                                <td style="padding:28px;">
                                    ${children}
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
            </table>
        </main>
    `;
};

const sendEmail = async ({ to, subject, html, text, bcc }) => {
    const { adminEmail, apiKey, from, replyTo } = getEmailConfig();
    const payload = {
        from,
        to,
        subject,
        html,
        text,
    };

    if (replyTo) payload.reply_to = replyTo;
    if (bcc || adminEmail) payload.bcc = bcc || adminEmail;

    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data?.message || "No se pudo enviar el email.");
    }

    return data;
};

export const sendBuyerGiftCardEmail = (giftCard) => {
    const buyerName = giftCard["nombre-cliente"];
    const recipientName = giftCard["nombre-destinatario"];
    const deliveryDate = formatDate(giftCard["fecha-entrega"]);
    const amount = formatMoney(giftCard.monto);

    return sendEmail({
        to: giftCard["email-cliente"],
        subject: "Compraste una Gift Card en Game House",
        text: [
            `Hola ${buyerName}, recibimos tu compra de una Gift Card.`,
            `Destinatario: ${recipientName}`,
            amount ? `Monto: ${amount}` : "",
            `Fecha de entrega: ${deliveryDate}`,
            "El codigo se enviara al destinatario en la fecha elegida.",
        ].filter(Boolean).join("\n"),
        html: renderEmailLayout({
            title: "Tu compra fue confirmada",
            preview: "Recibimos tu compra de una Gift Card de Game House.",
            children: `
                <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">Hola ${escapeHtml(buyerName)}, recibimos tu compra de una Gift Card.</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;border-collapse:collapse;">
                    <tr>
                        <td style="padding:12px;border:2px solid #0A001A;font-weight:700;">Destinatario</td>
                        <td style="padding:12px;border:2px solid #0A001A;">${escapeHtml(recipientName)}</td>
                    </tr>
                    ${amount ? `
                    <tr>
                        <td style="padding:12px;border:2px solid #0A001A;font-weight:700;">Monto</td>
                        <td style="padding:12px;border:2px solid #0A001A;">${escapeHtml(amount)}</td>
                    </tr>
                    ` : ""}
                    <tr>
                        <td style="padding:12px;border:2px solid #0A001A;font-weight:700;">Fecha de entrega</td>
                        <td style="padding:12px;border:2px solid #0A001A;">${escapeHtml(deliveryDate)}</td>
                    </tr>
                </table>
                <p style="margin:0;font-size:16px;line-height:1.5;">El codigo se enviara al destinatario en la fecha elegida.</p>
            `,
        }),
    });
};

export const sendRecipientGiftCardEmail = (giftCard) => {
    const buyerName = giftCard["nombre-cliente"];
    const recipientName = giftCard["nombre-destinatario"];
    const code = giftCard["codigo-gift-card"];
    const amount = formatMoney(giftCard.monto);

    return sendEmail({
        to: giftCard["email-destinatario"],
        subject: "Recibiste una Gift Card de Game House",
        text: [
            `Hola ${recipientName}, ${buyerName} te envio una Gift Card de Game House.`,
            amount ? `Monto: ${amount}` : "",
            `Tu codigo es: ${code}`,
            "Presenta este codigo para usar tu gift card.",
        ].filter(Boolean).join("\n"),
        html: renderEmailLayout({
            title: "Recibiste una Gift Card",
            preview: `${buyerName} te envio una Gift Card de Game House.`,
            children: `
                <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">Hola ${escapeHtml(recipientName)}, ${escapeHtml(buyerName)} te envio una Gift Card de Game House.</p>
                ${amount ? `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;">Monto: <strong>${escapeHtml(amount)}</strong></p>` : ""}
                <p style="margin:0 0 10px;font-size:16px;line-height:1.5;">Tu codigo es:</p>
                <p style="margin:0 0 20px;padding:18px 22px;background:#FFB9F4;border:3px solid #0A001A;border-radius:12px;text-align:center;font-size:34px;font-weight:800;letter-spacing:4px;">${escapeHtml(code)}</p>
                <p style="margin:0;font-size:16px;line-height:1.5;">Presenta este codigo para usar tu gift card.</p>
            `,
        }),
    });
};
