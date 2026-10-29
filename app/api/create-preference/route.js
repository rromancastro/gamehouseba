import { randomUUID } from "crypto";
import { MercadoPagoConfig, Preference } from "mercadopago";
import { getCachedPublicPrices } from "@/app/lib/publicPrices";

const GIFT_CARD_PLAYER_OPTIONS = new Set([2, 3, 4, 5, 6]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[a-zA-Z\u00C0-\u00FF\s]{3,}$/;

const getPriceAmount = (value = "") => {
    const digits = value.toString().replace(/[^\d]/g, "");
    return Number(digits) || 0;
};

const getMercadoPagoAccessToken = () => {
    const accessToken = process.env.MP_ACCESS_TOKEN;

    if (!accessToken) {
        throw new Error("Falta MP_ACCESS_TOKEN en el entorno.");
    }

    return accessToken;
};

const isMercadoPagoTestMode = () => {
    return process.env.MP_CHECKOUT_MODE === "test";
};

const getPayerEmail = (body, isTestMode) => {
    if (isTestMode && process.env.MP_TEST_BUYER_EMAIL) {
        return process.env.MP_TEST_BUYER_EMAIL;
    }

    return body.emailCliente;
};

const getMercadoPagoClient = (accessToken) => {
    return new MercadoPagoConfig({ accessToken });
};

const getSiteUrl = (req) => {
    if (process.env.NEXT_PUBLIC_SITE_URL) {
        return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
    }

    const url = new URL(req.url);
    return url.origin;
};

const isPublicSiteUrl = (siteUrl) => {
    try {
        const url = new URL(siteUrl);

        return url.protocol === "https:" && !["localhost", "127.0.0.1"].includes(url.hostname);
    } catch {
        return false;
    }
};

const getAllowedGiftCardOptions = async () => {
    const docs = await getCachedPublicPrices();
    const allowedOptions = docs.reduce((options, precio) => {
        const cantidad = getPriceAmount(precio.cantidad);
        const precioUnitario = getPriceAmount(precio.precio);

        if (GIFT_CARD_PLAYER_OPTIONS.has(cantidad) && precioUnitario) {
            options.set(cantidad, cantidad * precioUnitario);
        }

        return options;
    }, new Map());

    if (isMercadoPagoTestMode()) {
        allowedOptions.set(3, 100);
    }

    return allowedOptions;
};

const isValidGiftCardRequest = async (body) => {
    const price = Number(body.price);
    const selectedPlayers = Number(body.selectedPlayers);
    const allowedOptions = await getAllowedGiftCardOptions();

    return (
        allowedOptions.get(selectedPlayers) === price &&
        NAME_REGEX.test(String(body.nombreCliente || "").trim()) &&
        NAME_REGEX.test(String(body.apellidoCliente || "").trim()) &&
        EMAIL_REGEX.test(String(body.emailCliente || "")) &&
        /^[0-9]{8,}$/.test(String(body.telefonoCliente || "")) &&
        String(body.direccionCliente || "").trim().length >= 5 &&
        NAME_REGEX.test(String(body.nombreDestinatario || "").trim()) &&
        EMAIL_REGEX.test(String(body.emailDestinatario || "")) &&
        Boolean(body.fechaDeEntrega)
    );
};

export async function POST(req) {
    try {
        const body = await req.json();

        if (!(await isValidGiftCardRequest(body))) {
            return Response.json(
                { error: "Datos de gift card invalidos." },
                { status: 400 }
            );
        }

        const siteUrl = getSiteUrl(req);
        const price = Number(body.price);
        const selectedPlayers = Number(body.selectedPlayers);
        const externalReference = `gift-card-${randomUUID()}`;
        const accessToken = getMercadoPagoAccessToken();
        const isTestMode = isMercadoPagoTestMode();
        const preference = new Preference(getMercadoPagoClient(accessToken));
        const payerEmail = getPayerEmail(body, isTestMode);
        const successUrl = `${siteUrl}/gift-card/success`;
        const failureUrl = `${siteUrl}/gift-card/failure`;
        const pendingUrl = `${siteUrl}/gift-card/pending`;
        const notificationUrl = `${siteUrl}/api/mercado-pago-webhook`;
        const preferenceBody = {
            items: [
                {
                    id: "gift-card",
                    title: "Gift Card",
                    quantity: 1,
                    currency_id: "ARS",
                    unit_price: price,
                },
            ],
            payer: {
                name: body.nombreCliente,
                surname: body.apellidoCliente,
                email: payerEmail,
                phone: {
                    number: body.telefonoCliente,
                },
                address: {
                    street_name: body.direccionCliente,
                },
            },
            back_urls: {
                success: successUrl,
                failure: failureUrl,
                pending: pendingUrl,
            },
            external_reference: externalReference,
            metadata: {
                gift_card_amount: price,
                gift_card_players: selectedPlayers,
                customer_name: body.nombreCliente,
                customer_last_name: body.apellidoCliente,
                customer_email: body.emailCliente,
                payer_email: payerEmail,
                customer_phone: body.telefonoCliente,
                customer_address: body.direccionCliente,
                recipient_name: body.nombreDestinatario,
                recipient_email: body.emailDestinatario,
                activation_date: body.fechaDeEntrega,
            },
        };

        if (isPublicSiteUrl(siteUrl)) {
            preferenceBody.auto_return = "approved";
            preferenceBody.notification_url = notificationUrl;
        }

        const response = await preference.create({
            body: preferenceBody,
        });

        const checkoutUrl = isTestMode
            ? response.sandbox_init_point || response.init_point
            : response.init_point;

        if (!checkoutUrl) {
            return Response.json(
                { error: "Mercado Pago no devolvio una URL de checkout." },
                { status: 502 }
            );
        }

        return Response.json({
            init_point: checkoutUrl,
            checkout_url: checkoutUrl,
            preference_id: response.id,
            external_reference: externalReference,
            mode: isTestMode ? "test" : "production",
        });
    } catch (error) {
        console.error("ERROR MP:", error);

        return Response.json(
            { error: "No se pudo crear la preferencia de Mercado Pago." },
            { status: 500 }
        );
    }
}
