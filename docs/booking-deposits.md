# Señas de reservas

Las señas se habilitan con `BOOKING_DEPOSITS_ENABLED=true`. Si falta la variable o vale
`false`, las reservas siguen siendo directas y no muestran el aviso de Mercado Pago.
Con señas habilitadas, todas las reservas de cualquier sala/sede y día requieren una
seña de $20.000 ARS. La política de cancelación devuelve la seña cuando se solicita
por WhatsApp con al menos 48 horas de anticipación al turno (incluido el límite exacto).
El reintegro se gestiona manualmente por WhatsApp; el checkout no procesa devoluciones.
Las gift cards conservan su configuración y sus rutas.

## Prueba con cobro real en el VPS

Agregar o actualizar estas variables en `.env.production.local` del hosting,
conservando las credenciales y la configuración SQL actuales:

```env
BOOKING_DEPOSITS_ENABLED=true
BOOKING_DEPOSIT_AMOUNT_ARS=3
BOOKING_DEPOSIT_CHECKOUT_MODE=production
LOCAL_SQL_MODE=false
LOCAL_BOOKING_PAYMENT_TEST=false
```

El importe se expresa en pesos ARS enteros, sin puntos ni comas: `20000` cobra
$20.000 ARS. Debe ser positivo y estar dentro del rango entero seguro. Mercado Pago
aplica los límites del medio de pago.
La interfaz, el checkout y el pago registrado en Bookeo usan el mismo importe.
Cada solicitud conserva su importe aunque después cambie la variable.

El ejemplo completo no secreto es
[vps-booking-deposit-test.env.example](../config/vps-booking-deposit-test.env.example).
El perfil conserva MySQL y la indexación del sitio real. No usar el perfil de
Firestore/noindex de Vercel sobre el VPS.

Requisitos existentes:

- `MP_ACCESS_TOKEN` del vendedor real. El modo de reservas es independiente del
  modo de gift cards; no es necesario modificar `MP_CHECKOUT_MODE`.
- `BOOKEO_API_KEY` y `BOOKEO_SECRET_KEY` válidos, con disponibilidad, creación
  de reservas y `payments_rw_own` o `payments_rw_all`.
- `NEXT_PUBLIC_SITE_URL` con el dominio HTTPS público real. Opcionalmente,
  `BOOKING_DEPOSIT_SITE_URL` fija el dominio del retorno y del webhook de reservas.
- `DOCUMENT_STORE_BACKEND=mysql`, `SITE_CONTENT_MYSQL_ENABLED=true` y las variables
  `MYSQL_*` y `DOCUMENT_DATA_PROJECT_ID` existentes.
- `DASHBOARD_SYNC_ENABLED=true` conserva la sincronización actual del admin.

Antes del cobro, desde `/var/www/gamehouseba` ejecutar:

```bash
node scripts/check-booking-deposits.mjs
```

La comprobación es de solo lectura: revisa variables, acceso al almacenamiento,
permisos de Bookeo y medios/importes de Mercado Pago. No crea preferencias, holds,
reservas ni pagos, ni imprime claves. Un resultado correcto comprueba la conexión
y los requisitos previos; la prueba manual de checkout confirma el flujo completo.
El script usa las variables de los archivos de producción, al igual que el
archivo de PM2; revisar que no haya variables heredadas de la shell que las pisen.

Para desplegar después de commit/push, seguir el flujo habitual del VPS:

```bash
cd /var/www/gamehouseba
git pull --ff-only origin main
npm run build
```

Solo cuando termine correctamente:

```bash
pm2 restart ecosystem.production.config.cjs --update-env
pm2 save
```

El build habitual reutiliza `.next`, por lo que puede haber una interrupción mientras
se reemplazan archivos. No se requieren tablas ni migraciones nuevas para las
señas: usan la colección de documentos `booking-deposits` del backend ya preparado.

Prueba manual:

1. Elegir un turno futuro de cualquier día. El aviso junto a Reservar debe mostrar el
   importe configurado.
2. Pulsar Reservar: debe abrir Mercado Pago por ese importe; todavía no debe
   existir una reserva confirmada en Bookeo.
3. Pagar con una cuenta/comprador y medio admitidos por Mercado Pago y volver al
   sitio. El retorno y el webhook verifican el pago aprobado con la API de Mercado Pago.
4. Comprobar una única reserva en Bookeo, su importe pagado, el comentario de
   Mercado Pago y el saldo pendiente. Revisar también el teléfono en el admin.
5. Recargar el resultado: no debe duplicar la reserva ni registrar otro pago.

$3 es un importe inicial de prueba, sujeto al mínimo de cada medio. El comando de
comprobación informa qué medios devueltos por la cuenta admiten el importe; si no
lo admiten, cambiar `BOOKING_DEPOSIT_AMOUNT_ARS` antes de probar. El sitio nunca
incrementa automáticamente el cobro.

Después de probar, establecer `BOOKING_DEPOSIT_AMOUNT_ARS=20000` y reiniciar PM2
con `--update-env`. Los cambios solo de importe/habilitación se leen en el servidor:
no requieren otro build. Una pestaña abierta antes del cambio puede mostrar el
importe anterior hasta recargar, mientras el checkout siempre usa la variable
actual. Para detener nuevas señas, usar `BOOKING_DEPOSITS_ENABLED=false` y reiniciar.
Los pagos ya iniciados siguen pudiendo confirmarse por su importe original.

## Confirmación y recuperación

El servidor valida el turno real en Bookeo antes de decidir si requiere seña.
Crea un hold de hasta 600 segundos y un checkout que vence un minuto antes. Guarda
la solicitud en SQL antes de redirigir. El webhook es
`/api/booking-deposit-webhook` y debe ser accesible públicamente por HTTPS.

Solo un pago `approved` verificado en Mercado Pago, en ARS, por el importe guardado,
sin reembolso y con la referencia/metadata esperadas, permite crear la reserva.
En el modo real también se exige `live_mode=true`. El POST a Bookeo lleva
`initialPayments`, método `other`/`Mercado Pago` y un comentario con el importe e ID
real del pago. Bookeo registra el pago y calcula el saldo restante.

La confirmación usa un bloqueo transaccional y un `externalRef` estable. Los
webhooks repetidos y el retorno del navegador comparten la misma solicitud.
Si Bookeo rechaza una petición de forma inequévoca o todavía no se envió por
throttling, se permite reintentar respetando la pausa indicada. Si el resultado
es incierto por un corte de conexión/timeout, no se repite el POST a ciegas: se
busca primero la reserva por su referencia.

Si vence el hold se comprueba de nuevo la disponibilidad mediante otro hold.
Si el turno ya no está disponible o la confirmación sigue siendo incierta, la
solicitud queda pendiente de verificación y se indica no volver a pagar. No se
cambia de turno ni se reembolsa automáticamente. Los casos que requieren revisión
quedan en `booking-deposits` con su `paymentId` y el último error.

## Pruebas locales y Vercel

### Medición y retorno de Mercado Pago

La vuelta a `/es/reservar/pago` o `/en/reservar/pago` pasa primero por el proxy:
responde con un redirect 303 sin HTML, guarda el token en una cookie HttpOnly
limitada a `/api/booking-deposit` y conserva solo `reference` en la URL final.
Esto también cubre preferencias creadas antes del cambio. La cookie es por
reserva, dura siete días y usa Secure en HTTPS. El componente no recibe el token;
el endpoint lo lee de la cookie y mantiene la validación contra la solicitud guardada.

Una confirmación real emite `booking_purchase` con el total de la reserva en ARS,
su número como `transaction_id` y `bk_<número>` como `event_id`. La seña sigue siendo
el importe cobrado, no el valor del evento. Los checkouts de prueba no emiten compras.
La cola y localStorage evitan repeticiones habituales al renderizar o recargar;
los identificadores se deben conservar también en las etiquetas de destino.
Una escritura fallida en la cola no consume el evento y se reintenta de forma acotada.

Si falta `price.totalGross.amount` (o `totalGross.amount`), el servidor consulta
`GET /bookings/{bookingNumber}` y persiste los detalles recuperados. Mientras
tanto devuelve la reserva como `confirmed`, con `analyticsPending: true` y
`retryAfter`: la confirmación continúa visible y el polling respeta esa pausa,
con el mismo límite de 24 solicitudes. No se usa la seña como reemplazo del total
ni se marca una compra sin importe como enviada. Si el total sigue faltando al
agotar los intentos, una recarga permite volver a consultar.

El recorrido agrega `view_item` al visitar una sala, `add_to_cart` al avanzar con
un turno y `begin_checkout` al enviar una reserva válida. Los tres usan el objeto
`ecommerce` con moneda ARS e `items`; `booking_purchase` conserva los campos planos
del evento existente y agrega `payment_type: deposit` para las señas.

Antes de publicar las etiquetas, verificar en GTM que los pasos se envían a GA4
y que `booking_purchase` se transforma en `purchase` con `transaction_id`, `value`,
`currency` e `items`. Revisar también las etiquetas de conversión de Google Ads
y Meta, sus identificadores y sus valores; un push al dataLayer no comprueba su
recepción. Probar con Tag Assistant, GA4 DebugView y Meta Test Events: aprobado,
pendiente, rechazado, recarga sin otra compra y reserva directa sin seña. Verificar
que las URL enviadas no contengan el token. El pago sin regreso al sitio sigue
pendiente de medición desde el servidor; el webhook actual confirma la reserva
pero no envía eventos de marketing.

`npm run dev` mantiene el perfil SQL local que bloquea escrituras externas.
`npm run dev:payments` permite el checkout sandbox con las credenciales de
`.env.payments-test.local` y Bookeo simulado. No crea reservas reales ni sirve
para validar el acceso a Bookeo de producción.

Vercel conserva el perfil alternativo
[vercel-booking-test.env.example](../config/vercel-booking-test.env.example):
Firestore, noindex y cobro real del importe bajo configurado. No valida SQL.
El perfil final del hosting está en
[hosting-production.env.example](../config/hosting-production.env.example).

Las pruebas automatizadas utilizan dobles de Mercado Pago y Bookeo: verifican
fechas, importe configurable y persistido, aprobación, pagos incorrectos, llamadas
concurrentes, reintentos y pérdida de respuesta. No se cobran pagos reales al ejecutarlas.

Referencias: [API Bookeo](https://www.bookeo.com/apiref/openapi.json),
[ejemplo con seña](https://www.bookeo.com/api/examples/),
[API de medios de pago Mercado Pago](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-api-payments/payment-methods/get).
