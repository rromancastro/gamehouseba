import 'server-only';
import { requestBookeo } from './bookeoClient';
import { discoverBookeoCashDiscount } from './bookeoCashDiscount.mjs';

let pending;

export async function readBookeoCashDiscount() {
    if (!pending) {
        pending = discoverBookeoCashDiscount(requestBookeo).catch(error => {
            console.warn('No se pudo comprobar el descuento en Bookeo.', error.status || 'BOOKEO_DISCOUNT_UNAVAILABLE');
            return null;
        }).finally(() => { pending = null; });
    }
    return pending;
}
