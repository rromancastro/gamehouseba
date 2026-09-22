export const isBarberPhotoBooking = (booking) => {
    const name = booking?.productName || booking?.product?.name || booking?.product?.title
        || booking?.event?.productName || booking?.event?.product?.name || booking?.slot?.productName || "";
    return name.trim().toLowerCase() === "the barber shop";
};

export const BARBER_PHOTO_MESSAGE = `Hola! 👋🏽
¡Gracias por elegir Game House New York! 🎉 Esperamos que hayas disfrutado tu experiencia.
📸 Si te gustó, recomiéndanos aquí: https://maps.app.goo.gl/3oEGh3tDv5wjz2aB8 ¡Tu opinión es valiosa y nos ayuda a mejorar!
No olvides etiquetarnos en Instagram: https://www.instagram.com/gamehouseba/profilecard/?igsh=aXFzbzRkMmd3cmd4.
☺️ Si tienes alguna sugerencia o inconveniente, contáctanos a: bigevents.socios@gmail.com. Queremos brindarte la mejor experiencia.
¡Gracias! Te esperamos la próxima. 🙌🏽`;
