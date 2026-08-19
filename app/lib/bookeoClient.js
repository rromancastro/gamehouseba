const BOOKEO_API_URL = "https://api.bookeo.com/v2";

const getCredentials = () => {
    const apiKey = process.env.BOOKEO_API_KEY;
    const secretKey = process.env.BOOKEO_SECRET_KEY;

    if (!apiKey || !secretKey) {
        throw new Error("Faltan BOOKEO_API_KEY y/o BOOKEO_SECRET_KEY en el entorno.");
    }

    return { apiKey, secretKey };
};

export const requestBookeo = async (path, { method = "GET", query, body } = {}) => {
    const { apiKey, secretKey } = getCredentials();
    const url = new URL(`${BOOKEO_API_URL}${path}`);

    Object.entries(query || {}).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
            url.searchParams.set(key, String(value));
        }
    });

    const response = await fetch(url, {
        method,
        headers: {
            "Content-Type": "application/json",
            "X-Bookeo-apiKey": apiKey,
            "X-Bookeo-secretKey": secretKey,
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
    });
    const text = await response.text();
    let data = null;

    if (text) {
        try {
            data = JSON.parse(text);
        } catch {
            data = { message: text };
        }
    }

    if (!response.ok) {
        const error = new Error(data?.message || data?.error || `Bookeo respondio con estado ${response.status}.`);
        error.status = response.status;
        error.details = data;
        throw error;
    }

    return data;
};

