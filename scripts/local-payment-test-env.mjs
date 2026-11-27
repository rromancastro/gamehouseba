import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

export function paymentTestEnvironment(base, values) {
    if (base.LOCAL_SQL_MODE !== 'true' || base.MYSQL_HOST !== '127.0.0.1' || base.MYSQL_DATABASE !== 'gamehouse_local_sql') {
        throw Error('LOCAL_PAYMENT_TEST_REQUIRES_ISOLATED_SQL');
    }
    if (!values.MP_TEST_ACCESS_TOKEN?.trim()) throw Error('MISSING_PAYMENT_TEST_CREDENTIALS');
    return { ...base, LOCAL_BOOKING_PAYMENT_TEST: 'true', BOOKING_DEPOSITS_ENABLED: 'true', MP_CHECKOUT_MODE: 'test', BOOKING_DEPOSIT_CHECKOUT_MODE: 'test',
        MP_TEST_ACCESS_TOKEN: values.MP_TEST_ACCESS_TOKEN.trim(), MP_ACCESS_TOKEN: values.MP_TEST_ACCESS_TOKEN.trim(),
        MP_TEST_BUYER_EMAIL: values.MP_TEST_BUYER_EMAIL?.trim() || '' };
}

export async function loadPaymentTestEnvironment(base) {
    let source;
    try { source = await readFile('.env.payments-test.local', 'utf8'); }
    catch (error) { if (error.code === 'ENOENT') throw Error('MISSING_PAYMENT_TEST_CREDENTIALS'); throw error; }
    return paymentTestEnvironment(base, parseEnv(source));
}
