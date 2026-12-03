// Booking cards have their own optimized photos. Landing-page assets stay in /salas.
const reservationPhotoRooms = new Set([
    'el-otro-lado', 'la-gran-estafa', 'operacion-medellin',
    'parana-airlines', 'guardian', 'the-barber-shop',
]);

export function getReservationCarouselImages(image = '') {
    const room = /^\/salas\/([^/]+)\/\d+\.(?:png|avif)$/.exec(image)?.[1];
    if (room === 'el-otro-lado') {
        return ['card', 1, 2, 3].map(number => `/reservas/salas/${room}/${number}.avif`);
    }
    if (reservationPhotoRooms.has(room)) {
        return [1, 2, 3].map((number) => `/reservas/salas/${room}/${number}.avif`);
    }
    if (!image) return ['/salas/operacion-medellin/1.avif'];
    const basePath = image.replace(/\/\d+\.(png|avif)$/, '');
    return [2, 3, 4].map((number) => `${basePath}/${number}.avif`);
}
