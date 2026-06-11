import { readFileSync } from "fs";
import { join } from "path";
import nodemailer from "nodemailer";

const LOGO_CONTENT_ID = "game-house-logo";
let logoAttachmentContent = null;
let smtpTransporter = null;

const EMAIL_RESPONSIVE_STYLES = `
    <style>
        @media only screen and (max-width: 620px) {
            .email-outer-cell {
                padding: 0 8px !important;
            }

            .email-card {
                width: 100% !important;
                max-width: 100% !important;
                border-radius: 20px !important;
            }

            .email-content {
                padding: 22px 16px 20px !important;
            }

            .email-header-cell {
                padding-top: 8px !important;
            }

            .email-title {
                font-size: 29px !important;
                line-height: 0.98 !important;
                letter-spacing: 0 !important;
            }

            .email-logo-cell {
                width: 96px !important;
            }

            .email-logo {
                width: 86px !important;
                max-width: 86px !important;
            }

            .email-copy {
                font-size: 15px !important;
                line-height: 1.22 !important;
            }

            .email-code-box {
                width: 100% !important;
                border-radius: 28px !important;
                padding: 12px 8px !important;
            }

            .email-code {
                font-size: 36px !important;
                letter-spacing: 0 !important;
            }

            .email-pill {
                padding: 12px 14px !important;
                font-size: 15px !important;
                line-height: 1.15 !important;
                white-space: normal !important;
            }

            .email-bottom-cell,
            .email-bottom-cell-right {
                display: block !important;
                width: 100% !important;
                text-align: left !important;
            }

            .email-bottom-cell-right {
                padding-top: 12px !important;
            }

            .email-footer-title {
                font-size: 15px !important;
            }
        }
    </style>
`;

const getEmailConfig = () => {
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const host = process.env.SMTP_HOST || "smtp.gmail.com";
    const port = Number(process.env.SMTP_PORT || 465);
    const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465;
    const from = process.env.SMTP_FROM || `Game House <${user}>`;
    const replyTo = process.env.SMTP_REPLY_TO || user;
    const adminEmail = process.env.SMTP_ADMIN_EMAIL;

    if (!user || !pass) {
        throw new Error("Faltan SMTP_USER y/o SMTP_PASS.");
    }

    return { adminEmail, from, host, pass, port, replyTo, secure, user };
};

const getSmtpTransporter = () => {
    if (smtpTransporter) return smtpTransporter;

    const { host, pass, port, secure, user } = getEmailConfig();

    smtpTransporter = nodemailer.createTransport({
        auth: {
            pass,
            user,
        },
        host,
        port,
        secure,
    });

    return smtpTransporter;
};

const formatShortDate = (value) => {
    const date = typeof value?.toDate === "function" ? value.toDate() : new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return new Intl.DateTimeFormat("es-AR", {
        day: "2-digit",
        month: "2-digit",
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

const getLogoAttachmentContent = () => {
    if (logoAttachmentContent !== null) return logoAttachmentContent;

    try {
        logoAttachmentContent = readFileSync(join(process.cwd(), "public", "logo-email.png")).toString("base64");
    } catch {
        logoAttachmentContent = "";
    }

    return logoAttachmentContent;
};

const getLogoImageSource = () => {
    return getLogoAttachmentContent() ? `cid:${LOGO_CONTENT_ID}` : "";
};

const renderRecipientGiftCardEmail = ({ activationDate, buyerName, code, recipientName }) => {
    const logoUrl = getLogoImageSource();
    const safeActivationDate = escapeHtml(activationDate);
    const safeBuyerName = escapeHtml(buyerName);
    const safeCode = escapeHtml(code);
    const safeRecipientName = escapeHtml(recipientName);

    return `
        ${EMAIL_RESPONSIVE_STYLES}
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${safeBuyerName} te regal&oacute; una Gift Card de Game House.</div>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0;padding:0;background:#fff;font-family:Arial Black,Arial,Helvetica,sans-serif;color:#080018;">
            <tr>
                <td class="email-outer-cell" align="center" style="padding:3px 10px;">
                    <table class="email-card" role="presentation" width="718" cellspacing="0" cellpadding="0" style="width:718px;max-width:100%;background:#C6F23F;border-radius:28px;">
                        <tr>
                            <td class="email-content" style="padding:34px 29px 29px;">
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                                    <tr>
                                        <td class="email-header-cell" style="vertical-align:top;padding:26px 0 0 0;">
                                            <h1 class="email-title" style="margin:0;color:#080018;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:40px;line-height:0.92;font-weight:900;letter-spacing:-1px;text-transform:uppercase;">
                                                &iexcl;FELICITACIONES,<br>
                                                RECIBISTE UNA<br>
                                                GIFT CARD!
                                            </h1>
                                        </td>
                                        <td class="email-logo-cell" align="right" style="vertical-align:top;width:180px;">
                                            ${logoUrl ? `<img class="email-logo" src="${escapeHtml(logoUrl)}" width="132" alt="Game House" style="display:block;width:132px;max-width:132px;height:auto;border:0;">` : `<p class="email-logo" style="margin:0;font-size:24px;line-height:0.9;font-weight:900;text-align:right;">GAME<br>HOUSE</p>`}
                                        </td>
                                    </tr>
                                </table>

                                <p class="email-copy" style="margin:13px 0 0;color:#080018;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.08;font-weight:700;">
                                    Hola ${safeRecipientName}, ${safeBuyerName} te regal&oacute; una Gift Card para utilizar en cualquier sala de escape de Game House.
                                </p>
                                <p class="email-copy" style="margin:14px 0 0;color:#080018;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.08;font-weight:700;">
                                    Este es tu c&oacute;digo de activaci&oacute;n, ten&eacute;s 90 d&iacute;as para utilizarlo a partir de la fecha que figura debajo.
                                </p>

                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:17px 0 0;">
                                    <tr>
                                        <td align="center">
                                            <table role="presentation" width="266" cellspacing="0" cellpadding="0" style="width:266px;max-width:100%;">
                                                <tr>
                                                    <td class="email-code-box" align="center" width="266" style="width:266px;background:#F7A6EC;border-radius:40px;padding:13px 0;">
                                                        <span class="email-code" style="display:block;color:#080018;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:48px;line-height:1;font-weight:900;letter-spacing:-2px;">${safeCode}</span>
                                                    </td>
                                                </tr>
                                            </table>
                                        </td>
                                    </tr>
                                </table>

                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0 0;">
                                    <tr>
                                        <td class="email-bottom-cell" style="vertical-align:bottom;">
                                            <p class="email-footer-title" style="margin:0;color:#080018;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:16px;line-height:1;font-weight:900;text-transform:uppercase;">GIFT CARD 2026</p>
                                        </td>
                                        <td class="email-bottom-cell-right" align="right" style="vertical-align:bottom;">
                                            <table role="presentation" cellspacing="0" cellpadding="0">
                                                <tr>
                                                    <td class="email-pill" style="background:#FFFFFF;border-radius:22px;padding:12px 20px;color:#080018;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1;font-weight:700;white-space:nowrap;">
                                                        Fecha de activaci&oacute;n:&nbsp;&nbsp; <strong>${safeActivationDate}</strong>
                                                    </td>
                                                </tr>
                                            </table>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
    `;
};

const renderBuyerGiftCardEmail = ({ activationDate, amount, buyerName, recipientName }) => {
    const logoUrl = getLogoImageSource();
    const safeActivationDate = escapeHtml(activationDate);
    const safeAmount = escapeHtml(amount);
    const safeBuyerName = escapeHtml(buyerName);
    const safeRecipientName = escapeHtml(recipientName);

    return `
        ${EMAIL_RESPONSIVE_STYLES}
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;">La compra de tu Gift Card fue realizada exitosamente.</div>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0;padding:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#080018;">
            <tr>
                <td class="email-outer-cell" align="center" style="padding:0 13px;">
                    <table class="email-card" role="presentation" width="818" cellspacing="0" cellpadding="0" style="width:818px;max-width:100%;background:#F7A6EC;border-radius:28px;">
                        <tr>
                            <td class="email-content" style="padding:38px 33px 30px;">
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                                    <tr>
                                        <td class="email-header-cell" style="vertical-align:top;padding:34px 0 0;">
                                            <h1 class="email-title" style="margin:0;color:#080018;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:40px;line-height:1.08;font-weight:900;letter-spacing:-1px;text-transform:uppercase;">
                                                &iexcl;COMPRASTE UNA<br>
                                                GIFT CARD!
                                            </h1>
                                        </td>
                                        <td class="email-logo-cell" align="right" style="vertical-align:top;width:190px;">
                                            ${logoUrl ? `<img class="email-logo" src="${escapeHtml(logoUrl)}" width="147" alt="Game House" style="display:block;width:147px;max-width:147px;height:auto;border:0;">` : `<p class="email-logo" style="margin:0;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:27px;line-height:0.9;font-weight:900;text-align:right;">GAME<br>HOUSE</p>`}
                                        </td>
                                    </tr>
                                </table>

                                <p class="email-copy" style="margin:12px 0 17px;color:#080018;font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:1.15;font-weight:700;">
                                    Hola ${safeBuyerName}, la compra de tu Gift Card fue realizada exitosamente.
                                </p>

                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                                    <tr>
                                        <td class="email-pill" style="background:#FFFFFF;border-radius:22px;padding:13px 22px;color:#080018;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1;font-weight:700;">
                                            <strong>Destinatario:</strong>&nbsp;&nbsp;&nbsp; ${safeRecipientName}
                                        </td>
                                    </tr>
                                </table>

                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                                    <tr>
                                        <td class="email-pill" style="background:#FFFFFF;border-radius:22px;padding:13px 22px;color:#080018;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1;font-weight:700;">
                                            <strong>Total:</strong>&nbsp;&nbsp; ${safeAmount}
                                        </td>
                                    </tr>
                                </table>

                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 17px;">
                                    <tr>
                                        <td class="email-pill" style="background:#FFFFFF;border-radius:22px;padding:13px 22px;color:#080018;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1;font-weight:700;">
                                            <strong>Fecha de activaci&oacute;n:</strong>&nbsp;&nbsp; ${safeActivationDate}
                                        </td>
                                    </tr>
                                </table>

                                <p class="email-copy" style="margin:0;color:#080018;font-family:Arial,Helvetica,sans-serif;font-size:19px;line-height:1.2;font-weight:700;">
                                    El c&oacute;digo fue enviado al destinatario.
                                </p>

                                <p class="email-footer-title" style="margin:45px 0 0;color:#080018;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:19px;line-height:1;font-weight:900;text-transform:uppercase;">
                                    GIFT CARD 2026
                                </p>
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
    `;
};

const sendEmail = async ({ to, subject, html, text, bcc }) => {
    const { adminEmail, from, replyTo } = getEmailConfig();
    const logoContent = html.includes(`cid:${LOGO_CONTENT_ID}`) ? getLogoAttachmentContent() : "";
    const payload = {
        from,
        html,
        subject,
        text,
        to,
    };

    if (replyTo) payload.replyTo = replyTo;
    if (bcc || adminEmail) payload.bcc = bcc || adminEmail;
    if (logoContent) {
        payload.attachments = [
            {
                content: logoContent,
                cid: LOGO_CONTENT_ID,
                contentType: "image/png",
                encoding: "base64",
                filename: "logo-email.png",
            },
        ];
    }

    return getSmtpTransporter().sendMail(payload);
};

export const sendBuyerGiftCardEmail = (giftCard) => {
    const buyerName = giftCard["nombre-cliente"];
    const recipientName = giftCard["nombre-destinatario"];
    const activationDate = formatShortDate(giftCard["fecha-activacion"] || giftCard["fecha-entrega"]);
    const amount = formatMoney(giftCard.monto);

    return sendEmail({
        to: giftCard["email-cliente"],
        subject: "Compraste una Gift Card en Game House",
        text: [
            `Hola ${buyerName}, recibimos tu compra de una Gift Card.`,
            `Destinatario: ${recipientName}`,
            amount ? `Monto: ${amount}` : "",
            `Fecha de activacion: ${activationDate}`,
            "El codigo ya fue enviado al destinatario.",
        ].filter(Boolean).join("\n"),
        html: renderBuyerGiftCardEmail({
            activationDate,
            amount,
            buyerName,
            recipientName,
        }),
    });
};

export const sendRecipientGiftCardEmail = (giftCard) => {
    const buyerName = giftCard["nombre-cliente"];
    const recipientName = giftCard["nombre-destinatario"];
    const code = giftCard["codigo-gift-card"];
    const activationDate = formatShortDate(giftCard["fecha-activacion"] || giftCard["fecha-entrega"]);

    return sendEmail({
        to: giftCard["email-destinatario"],
        subject: "Recibiste una Gift Card de Game House",
        text: [
            `Hola ${recipientName}, ${buyerName} te regalo una Gift Card para utilizar en cualquier sala de escape de Game House.`,
            "Este es tu codigo de activacion, tenes 90 dias para utilizarlo a partir de la fecha que figura debajo.",
            `Codigo: ${code}`,
            `Fecha de activacion: ${activationDate}`,
        ].filter(Boolean).join("\n"),
        html: renderRecipientGiftCardEmail({
            activationDate,
            buyerName,
            code,
            recipientName,
        }),
    });
};
