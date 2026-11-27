export function isBlockedLocalRequest(input, options, environment = process.env) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    const method = String(options?.method || input?.method || 'GET').toUpperCase();
    const firestore = /(^|[.-])firestore([.-]|$)/.test(url.hostname) && url.hostname.endsWith('googleapis.com');
    const testPreference = environment.LOCAL_SQL_MODE === 'true' && environment.LOCAL_BOOKING_PAYMENT_TEST === 'true' &&
        environment.NODE_ENV === 'development' && environment.MP_CHECKOUT_MODE === 'test' &&
        environment.MYSQL_HOST === '127.0.0.1' && environment.MYSQL_DATABASE === 'gamehouse_local_sql' &&
        Boolean(environment.MP_TEST_ACCESS_TOKEN) &&
        new Headers(options?.headers || input?.headers).get('authorization') === `Bearer ${environment.MP_TEST_ACCESS_TOKEN}` &&
        url.origin === 'https://api.mercadopago.com' && url.pathname === '/checkout/preferences' && method === 'POST';
    if (testPreference) return false;
    const providerWrite = ['api.bookeo.com', 'api.mercadopago.com', 'graph.facebook.com'].includes(url.hostname) && !['GET', 'HEAD', 'OPTIONS'].includes(method);
    return firestore || providerWrite;
}
if (process.env.LOCAL_SQL_MODE === 'true') {
  const original = globalThis.fetch;
  globalThis.fetch = (input, options) => {
    if (isBlockedLocalRequest(input, options)) return Promise.reject(Object.assign(Error('Entorno SQL local: esta accion externa esta desactivada.'), { code: 'LOCAL_EXTERNAL_ACTION_DISABLED' }));
    return original(input, options);
  };
}
