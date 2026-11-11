export function isBlockedLocalRequest(input, options) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    const method = String(options?.method || input?.method || 'GET').toUpperCase();
    const firestore = /(^|[.-])firestore([.-]|$)/.test(url.hostname) && url.hostname.endsWith('googleapis.com');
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
