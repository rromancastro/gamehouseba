const apiKey = process.env.BOOKEO_API_KEY;
const secretKey = process.env.BOOKEO_SECRET_KEY;
const webhookUrl = process.env.BOOKEO_WEBHOOK_URL;

if (!apiKey || !secretKey || !webhookUrl) {
    throw new Error("Define BOOKEO_API_KEY, BOOKEO_SECRET_KEY y BOOKEO_WEBHOOK_URL antes de registrar los webhooks.");
}

if (!webhookUrl.startsWith("https://")) {
    throw new Error("BOOKEO_WEBHOOK_URL debe usar HTTPS.");
}

const subscriptions = ["bookings", "seatblocks", "resourceblocks"]
    .flatMap((domain) => ["created", "updated", "deleted"].map((type) => ({ domain, type })));

for (const subscription of subscriptions) {
    const response = await fetch("https://api.bookeo.com/v2/webhooks", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Bookeo-apiKey": apiKey,
            "X-Bookeo-secretKey": secretKey,
        },
        body: JSON.stringify({ ...subscription, url: webhookUrl }),
    });

    if (!response.ok) {
        throw new Error(`No se pudo registrar ${subscription.domain}/${subscription.type}: ${response.status} ${await response.text()}`);
    }

    console.log(`Registrado ${subscription.domain}/${subscription.type}`);
}
