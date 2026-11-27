# Señas de reservas

Las reservas de cualquier sala/sede de los sábados requieren una seña de
$30.000 ARS por defecto. También se incluyen los turnos de trasnoche del domingo a la 01:00 y
01:15. La regla siempre usa `America/Argentina/Buenos_Aires`, tanto en la interfaz
como en el servidor. Las gift cards conservan su implementación actual.

## Prueba con cobro real en Vercel

Copiar las variables no secretas de
[`config/vercel-booking-test.env.example`](../config/vercel-booking-test.env.example)
a la configuración del proyecto de Vercel antes de desplegar. El importe de prueba
es **$1 ARS**, con `BOOKING_DEPOSIT_AMOUNT_ARS=1` y
`BOOKING_DEPOSIT_CHECKOUT_MODE=production`.

La consulta a `/v1/payment_methods` de la cuenta el 26/11/2026 informó un mínimo
de $3 para Visa/Mastercard de crédito/débito y $1 para algunas prepagas. Si se desea
probar una de esas prepagas, el mismo importe se puede configurar explícitamente en 1.
No se incrementa automáticamente ningún cobro si un medio rechaza el importe.

Configurar por separado `MP_ACCESS_TOKEN` con el token REAL del vendedor y las
credenciales existentes de Bookeo y Firebase Admin. No usar el token de prueba
de `.env.payments-test.local`. El perfil de Vercel usa Firestore para persistir el
estado entre funciones, desactiva la cola de sincronización que requiere disco
persistente y no utiliza el MySQL local. El modo de gift cards no se modifica.

En Vercel, el retorno y el webhook se construyen con el dominio de la petición,
aunque `NEXT_PUBLIC_SITE_URL` siga apuntando al hosting anterior. Opcionalmente
se puede fijar una URL pública estable con `BOOKING_DEPOSIT_SITE_URL`. El webhook
`/api/booking-deposit-webhook` debe ser accesible sin login de Vercel para recibir
las notificaciones. Las rutas de reservas/pago permiten hasta 60 segundos por función.

La prueba crea una **reserva real en Bookeo** después de aprobarse el pago real.
Comprobar el importe en Mercado Pago, la confirmación del sitio, el número de
reserva, el pago del importe configurado y el saldo restante en Bookeo. El aviso y el comentario de
pago muestran el mismo importe. Un webhook repetido no debe crear otra reserva.

La verificación por lectura de la API key existente el 26/11/2026 encontró permiso
para crear reservas, pero **no permiso para registrar pagos**. Antes de cobrar,
autorizar `payments_rw_own` o `payments_rw_all` en la aplicación de Bookeo y actualizar
la API key de los despliegues si Bookeo emite una nueva. La comprobación previa
impide cobrar mientras falte ese permiso.

Para pasar al hosting definitivo, quitar `BOOKING_DEPOSIT_AMOUNT_ARS` o establecerlo
en `30000`, conservar el modo `production` y el dominio real. El valor por defecto
no cambia por usar Vercel. Las solicitudes ya iniciadas conservan su importe:
un pago de $1 pendiente se valida y registra como $1 aunque otro despliegue vuelva
a cobrar $30.000 a las nuevas reservas.

## Mismo c?digo, dos perfiles de despliegue

| Configuraci?n | Vercel para la prueba | Hosting definitivo |
| --- | --- | --- |
| BOOKING_DEPOSIT_AMOUNT_ARS | 1 | 30000 |
| BOOKING_DEPOSIT_CHECKOUT_MODE | production | production |
| DOCUMENT_STORE_BACKEND | firestore | mysql |
| SITE_CONTENT_MYSQL_ENABLED | false | true |
| DASHBOARD_SYNC_ENABLED | false | true |
| SITE_NOINDEX | true | false |

Los archivos no secretos para copiar a cada entorno son
[vercel-booking-test.env.example](../config/vercel-booking-test.env.example) y
[hosting-production.env.example](../config/hosting-production.env.example).
Mantener las credenciales privadas existentes de cada entorno. Firestore debe
contener precios/configuraci?n v?lidos; SQL debe tener su esquema, datos y estado
de autoridad preparados seg?n la migraci?n del proyecto antes de seleccionar mysql.
Una prueba exitosa en Firestore no comprueba la conexi?n ni la persistencia de SQL.

SITE_NOINDEX=true agrega una cabecera X-Robots-Tag: noindex, nofollow para todas
las rutas y archivos, m?s las etiquetas robots/googlebot en las p?ginas p?blicas.
robots.txt permite el rastreo para que los buscadores puedan leer esas instrucciones
y omite anunciar el sitemap de la copia. No se bloquea todo con Disallow: /, porque
eso impedir?a que Google leyera noindex. Los callbacks de Mercado Pago siguen accesibles.
Referencia: [Google sobre noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing).

Para producci?n, SITE_NOINDEX=false quita la cabecera global y las etiquetas del
sitio de prueba. Las p?ginas que ya deb?an permanecer fuera de buscadores, como
admin y resultados de pagos, conservan su noindex. Es necesario un nuevo build/deploy
al cambiar estos ajustes, porque Next genera las cabeceras y robots.txt durante el build.

## Flujo

1. `/api/bookeo` valida el turno consultando su fecha real a Bookeo. La fecha del
   navegador solo sirve como pista para buscar el evento; no permite evitar la seña.
2. Se crea un hold de Bookeo por 600 segundos, el máximo admitido por su API.
3. Se guarda la solicitud en `booking-deposits` usando el backend de documentos
   configurado (Firestore/MySQL/bridge) y se crea un Checkout Pro por $30.000 ARS.
   Reutiliza `MP_ACCESS_TOKEN`, `MP_CHECKOUT_MODE`, `MP_TEST_BUYER_EMAIL` y
   `NEXT_PUBLIC_SITE_URL` del checkout existente. El checkout vence un minuto
   antes del hold; se usa modo binario y se excluyen ticket/cajero para evitar
   pagos offline que se acrediten después de liberar el turno.
4. La URL de notificaciones de esta preferencia es
   `/api/booking-deposit-webhook`. No cambia el webhook ni las rutas de gift cards.
   En producción, `NEXT_PUBLIC_SITE_URL` debe ser la URL pública HTTPS del sitio.
5. El webhook y la página de retorno consultan el pago a Mercado Pago. Solo un pago
   `approved`, por exactamente el importe guardado para esa solicitud, en ARS y con referencia/metadata coincidentes,
   habilita la creación de la reserva. No se confía en el estado de la URL de retorno.
6. El POST a `/bookings` contiene `previousHoldId` y `initialPayments` con el importe
   pagado, método `other`/`Mercado Pago` y un comentario que incluye el ID del pago.
   Bookeo registra el pago recibido y calcula el saldo pendiente. Se solicitan las
   notificaciones habituales al cliente y al personal.

La API key de Bookeo requiere permiso para crear reservas y registrar pagos
(`bookings_rw_own` y `payments_rw_own`, o los permisos `*_all` equivalentes).
Antes de crear el checkout se verifica el permiso para registrar pagos (con caché
de diez minutos). Si falta, se impide cobrar la seña hasta corregir los permisos.
No se crean reservas ni se realizan cobros reales para verificar estos permisos.

## Reintentos y casos pendientes

La solicitud tiene un bloqueo transaccional y un `externalRef` estable. Las
notificaciones repetidas y el retorno del navegador comparten la misma confirmación.
Si el POST de Bookeo tiene un resultado incierto, los reintentos buscan la reserva
por su referencia en el turno correspondiente y nunca repiten el POST a ciegas.

Si una aprobación llega después de vencer el hold, se intenta volver a bloquear
el mismo turno antes de crear la reserva. Si ya no está disponible, o no puede
verificarse un POST incierto, la solicitud queda con
`status=verification_required`, `paymentId` y `lastError`. La página avisa que la
seña se recibió, que la reserva necesita confirmación y que no se debe volver a
pagar. El webhook responde con error para permitir reintentos de Mercado Pago.
Estos casos requieren revisar la solicitud privada y el pago; no se emiten
reembolsos automáticos ni se cambia de turno sin intervención.

La página `/{locale}/reservar/pago` permite consultar el estado con un token
aleatorio privado, mostrar el número de reserva y el saldo, e imprimir la
confirmación. Pagos rechazados/pendientes no se muestran como reservas confirmadas.

## Validación

`npm run dev` utiliza el perfil SQL local: vacía `MP_ACCESS_TOKEN` y bloquea
escrituras a Bookeo/Mercado Pago. Permite revisar la interfaz, pero no ejecutar
el checkout. La turnera muestra este bloqueo al intentar reservar. No se debe
quitar el guard para probar con las credenciales de producción.

Para probar únicamente Mercado Pago sin una cuenta de prueba de Bookeo:

1. Completar `MP_TEST_ACCESS_TOKEN` y, opcionalmente, `MP_TEST_BUYER_EMAIL` en
   `.env.payments-test.local` (archivo privado, excluido de Git). Usar las
   credenciales y el comprador del entorno de prueba de Mercado Pago.
2. Detener el proceso local anterior y ejecutar `npm run dev:payments`.
3. Elegir una reserva con seña, continuar al checkout sandbox, pagar con la
   cuenta/tarjeta de prueba y usar el botón de retorno a la tienda. En localhost
   no se registra un webhook público; el retorno consulta el pago a Mercado Pago.

Este perfil conserva la base SQL local, simula los holds y la creación de reservas
en Bookeo y mantiene bloqueadas todas las escrituras reales a Bookeo. Solo consulta
la disponibilidad real por GET. El guard permite únicamente crear preferencias
de Mercado Pago con el token de prueba configurado; pagos directos, reembolsos y
otras escrituras externas siguen bloqueados. El checkout debe usar una URL sandbox
y la confirmación rechaza pagos con `live_mode` distinto de `false`.

La confirmación muestra explícitamente que Bookeo está simulado y no promete un
email de reserva. Las reservas simuladas no se sincronizan con el dashboard ni
con WhatsApp. Este perfil no reemplaza una prueba integral de Bookeo.

En desarrollo con host loopback, los límites de solicitudes usan memoria local
y un margen mayor para las pruebas. No consumen cuotas persistidas de producción.
Los límites en producción y las pausas solicitadas por Bookeo siguen activos.
La turnera respeta `Retry-After`, conserva el error de reserva y evita consultar
disponibilidad de nuevo cuando una reserva falla con 429/503.

`node --experimental-vm-modules --test tests/booking-deposits.test.mjs`

Las pruebas usan dobles de Mercado Pago, Bookeo y el almacenamiento. Cubren fechas,
pagos incorrectos/pendientes/rechazados, reintentos concurrentes, pérdida de respuesta,
aprobaciones tardías y fallas de sincronización. Una prueba completa de Checkout Pro
con cuentas de prueba sigue siendo necesaria antes del despliegue.

Referencias: [API Bookeo](https://www.bookeo.com/apiref/openapi.json),
[ejemplo de reserva con seña](https://www.bookeo.com/api/examples/),
[preferencias Checkout Pro](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/create-payment-preference).
