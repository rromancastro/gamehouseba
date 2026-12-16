This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## SQL local

El desarrollo se realiza con SQL local, sin leer Firestore de producción:

```bash
npm run db:local-setup
npm run dev
```

Abrir `http://localhost:3000`. Ver [configuración, aislamiento y pruebas](docs/sql-local.md).

## Booking funnel analytics

The live booking flow uses `/es/reservar`, `/es/reservar/datos`, and
`/es/reservar/completada` (English: `/en/book`, `/en/book/details`, and
`/en/book/completed`). Native history updates preserve the in-memory form and
support browser back/forward. Reloading or directly opening a later step returns
to room selection because no booking state is stored in the URL or browser storage.

Each valid step emits the GTM data-layer event `booking_step_view`, with
`booking_step` (1–3), `booking_step_name`, and `page_path`. Configure a GTM custom
event trigger and GA4 event tag to record it. Step 3 is emitted only after a
successful booking response; do not treat a direct page view of the completion
URL as proof of a booking. No customer details are included in this event.

## Sass compilation

Next.js compiles Sass automatically during `npm run dev` and `npm run build`.
There is no separate Sass watcher or generated `globals.css` to maintain.

- `app/[locale]/sass/styles.scss` contains shared styles and font declarations.
- `app/[locale]/sass/pages/` contains the Sass entry points imported by each page.
- Keep page-specific partials out of `styles.scss` so they do not load on every route.
- Some pages reuse styles from other sections (room cards, reviews, and venue sections).
  Preserve those imports when updating a page's Sass entry point.


## Bookeo webhooks

Set `BOOKEO_WEBHOOK_URL` to the exact public URL registered with Bookeo, for example
`https://example.com/api/bookeo-webhook`. The exact value is required to validate Bookeo's
HMAC signature. After deploying, register booking and availability invalidation webhooks with:

```bash
npm run bookeo:register-webhooks
```

The command also requires `BOOKEO_API_KEY` and `BOOKEO_SECRET_KEY` in its environment.

## WhatsApp booking confirmations (Hostinger VPS)

The protected route sends the approved WhatsApp template to active Bookeo bookings for
all rooms whose start time is within the next 24 hours, excluding event bookings
(customer names containing `EV#`). The Barber Shop uses its specific confirmation
template; other rooms use `WHATSAPP_TEMPLATE_NAME`. A customer can confirm
or cancel using the template buttons. There is no automatic cancellation when a customer does
not answer.

Automatic runs defer bookings created or modified less than five minutes ago until
a later run. Explicit manual resends do not wait for that delay. Immediately before
sending, the server fetches the current booking and customer from Bookeo and uses
that current date, time and room for both the message and its saved send record.
An existing WhatsApp message is not automatically edited or resent after later
changes in Bookeo.

Configure these server-side environment variables:

```text
CRON_SECRET=
WHATSAPP_AUTOMATION_ENABLED=false
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_TEMPLATE_NAME=
WHATSAPP_TEMPLATE_LANGUAGE=es_AR
WHATSAPP_APP_SECRET=
WHATSAPP_VERIFY_TOKEN=
```

Set `WHATSAPP_AUTOMATION_ENABLED=true` to enable sends and customer-response actions. Any
other value, or an undefined variable, disables the automation without disabling Meta webhook
verification or delivery-status recording. Restart the Next.js process after changing the value.

Register `https://gamehouseba.com/api/whatsapp-webhook` as the Meta webhook URL, using
`WHATSAPP_VERIFY_TOKEN` as its verification token, and subscribe it to the `messages` field.
The template quick-reply button labels or payloads must contain `confirm` and `cancel`,
respectively. Sent messages and answers are recorded in the Firestore collection
`whatsapp-booking-confirmations`, preventing duplicate sends.

On the Hostinger VPS, first check the runner without calling the sending route:

```bash
node scripts/run-whatsapp-confirmation-cron.mjs --check
```

The runner loads the production `.env*` files on each invocation and never prints the
secret. `--check` never sends a request. `--run` skips the request while
`WHATSAPP_AUTOMATION_ENABLED` is false. It makes one request when enabled and does not
automatically retry failures.

Prepare `/etc/cron.d/gamehouse-whatsapp` as root, keeping the task commented until the
application is verified and the old VPS task is disabled:

```cron
# */30 * * * * root /usr/bin/flock -n /run/lock/gamehouse-whatsapp-cron.lock /usr/bin/node /var/www/gamehouseba/scripts/run-whatsapp-confirmation-cron.mjs --run >> /var/log/gamehouse-whatsapp-cron.log 2>&1
```

The web process must use the same `CRON_SECRET` and automation flag as the files. After
changing those files, load them with `pm2 restart ecosystem.production.config.cjs --only game-house --update-env`.
Enable only one scheduler by uncommenting its job after verification.
A task on an old VPS that calls the public domain still reaches whichever VPS serves that
domain; moving the website does not move or disable the scheduler itself.

The application must be running and accessible through `https://gamehouseba.com`. The cron
output is written to `/var/log/gamehouse-whatsapp-cron.log`. Keep the log private and writable
by root. `flock` prevents overlapping runs on this VPS.

## Reservation photos via WhatsApp

The Barber Shop uses a separate approved template with an IMAGE header, no body
variables, and the exact body in `BARBER_PHOTO_MESSAGE` in
`app/lib/bookingPhotoMessage.js`. Its template is `foto_post_visita_barber`
with language code `es_AR`; no additional environment variables are required.
Other rooms continue using `foto_post_visita` (`es_AR`). The local preview does
not change the template body stored in Meta.

Admin, staff and dev panel users can select a JPG/PNG (up to 5 MB) using the reservation's
`+` button, preview it, and explicitly send it. The server uses the existing WhatsApp token
and phone-number ID with the approved `foto_post_visita` template in `es_AR`: image header,
fixed body, no body variables. The preview text must match that approved template.
This manual action is independent of `WHATSAPP_AUTOMATION_ENABLED`.

Photos are uploaded directly to Meta by the server; no public image bucket is required.
The VPS reverse proxy must allow multipart request bodies of at least 6 MB (for Nginx,
check `client_max_body_size`) and allow enough time for media upload and message submission.
If production returns an HTML `413 Request Entity Too Large` page, add or update
`client_max_body_size 6m;` inside the existing HTTPS `server` block for `gamehouseba.com`.
Check that the matching `location` does not override it with a smaller limit. Validate with
`sudo nginx -t`, then reload with `sudo systemctl reload nginx` only if validation succeeds.
This is a VPS configuration change; deploying Next.js alone does not apply it.
The existing signed webhook updates delivery status in `whatsapp-booking-photos`.
Photo records do not change booking confirmations or reservation status.

One successful photo send is allowed per reservation. Explicit upload/API failures and
confirmed delivery failures permit retry. Ambiguous network failures stay locked as
`unknown`; a matching delivery webhook can reconcile them. If no webhook arrives, an
operator must verify the WhatsApp conversation before manually recovering the record.
Do not clear `sending` or `unknown` records without checking whether the message was sent.

Offline regression tests (no real messages):

```bash
node --experimental-vm-modules --test scripts/test-booking-photos.mjs
```

## Bookeo cache cleanup

The existing WhatsApp cron now cleans expired Bookeo cache even when WhatsApp sends
are disabled. Each execution processes up to 20 batches of 450 documents. Subsequent
executions continue any backlog. Refreshed documents and active refresh leases are skipped.

For a separate cache-only schedule, use `/api/cleanup-bookeo-cache` with the same
`Authorization: Bearer CRON_SECRET` header. This endpoint never sends WhatsApp messages.
Do not schedule both routes solely for cache cleanup.

To inspect and then drain expired cache using local Firebase Admin credentials:

```bash
node scripts/cleanup-bookeo-cache.mjs
node scripts/cleanup-bookeo-cache.mjs --delete
```

Only documents with an expired numeric `staleUntil` are selected. Documents without
that field require separate inspection; this cleanup does not scan the entire collection.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Dashboard interno de reservas

La interfaz de `dashboard-bookeo` está integrada en `/dashboard`, sin prefijo de idioma. Tiene un layout independiente de la web pública: no incorpora GTM, popups ni SmoothScroll. `proxy.js` mantiene el manejo de `/es` y `/en` y deja pasar `/dashboard` sin traducir.

- `app/dashboard/sections/`: secciones JSX y SCSS del dashboard.
- `app/dashboard/components/`: componentes reutilizables, con estilos limitados a `.dashboard-app`.
- `app/dashboard/sections/data/dashboard.js`: datos ficticios actuales.
- `public/fonts/dashboard/`: Inter y Libre Franklin del proyecto original.

### Facturación y medios de pago

Las reservas con cualquier código de promoción se clasifican como efectivo, excepto los pagos registrados como Mercado Pago, que siempre van a Fiscal. Por ejemplo, de una reserva de $120.000 con seña de $20.000 por Mercado Pago, se clasifican $100.000 en Efectivo y $20.000 en Fiscal. La seña no se suma otra vez a la facturación: ya forma parte del total. Se usa el importe real del pago, también para señas históricas y devoluciones. Los demás medios de pago de una reserva con promoción mantienen la regla de promoción. En reservas sin promoción, se reconoce el efectivo efectivamente registrado y el resto del total se clasifica como Fiscal, incluido el saldo pendiente. Si hay dinero cobrado pero falta el detalle completo de pagos, el desglose queda pendiente, también cuando hay promoción.

El detalle se consulta con `GET /bookings/{bookingNumber}/payments` de [Bookeo](https://www.bookeo.com/apiref/). La clave necesita `payments_r_all` o `payments_rw_all` para ver también los pagos cargados por otros usuarios; permisos limitados a pagos propios pueden dejar el desglose pendiente. Se verifica que la suma del detalle coincida con `totalPaid` antes de clasificarlo. Los importes pendientes muestran `—` y un aviso, mientras el total de facturación permanece disponible.

Las consultas se realizan después de renderizar, en lotes de hasta 10 reservas y con un límite de 20 segundos por lote, priorizando el mes seleccionado. Se guardan en `dashboard_sync_state` con prefijo `billing-payments:` y se invalidan al cambiar la fecha de modificación o el total pagado de la reserva. Los errores se reintentan después de cinco minutos en una carga posterior del dashboard. El modo SQL local no consulta Bookeo.

Las reservas activas marcadas como ausencia (`no_show`) aportan únicamente la seña de Mercado Pago retenida a Facturación y Fiscal. Se suman los pagos de Mercado Pago y se descuentan sus devoluciones, validando el detalle contra el total pagado de Bookeo. No se usa el precio total ni se presume cobrado el saldo pendiente. Sin pagos retenidos aportan cero; con detalle incompleto quedan pendientes. No cuentan como juegos realizados ni intervienen en los promedios por juego o jugador. Esta regla se aplica al resumen mensual, diario, por sala y por sede.

### Acceso

Se utilizan las cuentas existentes de Firebase Authentication. `/api/admin/dashboard-session` valida el token en el servidor y crea una cookie HttpOnly de 8 horas (Secure en producción, SameSite Strict). La página verifica la cookie y el permiso antes de renderizar el dashboard. El dashboard permite exclusivamente la cuenta `gamehouse@admin.com`, con su contraseña existente de Firebase Authentication. La restricción se aplica al emitir la sesión y al validar cada acceso, incluso a sesiones anteriores. Las variables de entorno no habilitan otras cuentas. Cerrar la sesión del dashboard no cierra otras sesiones de administración de la web.

La configuración existente de Firebase Admin debe estar disponible para verificar credenciales. El panel administrativo tiene un enlace al dashboard; acceder al enlace no concede permisos.

### Estado de la migración

La preparación del traslado de Firestore a MySQL, los comandos de respaldo y los criterios de corte están en [la guía de ejecución](docs/firestore-mysql-runbook.md).

El módulo de precios, descuento en efectivo y popup ya admite MySQL mediante `SITE_CONTENT_MYSQL_ENABLED=true`, apagado por defecto. Usa la migración `008_site_content.sql`, el pool existente y una revisión compartida para invalidar cachés entre procesos. El panel edita precios mediante una API autenticada y Firebase Auth continúa activo. `SITE_CONTENT_WRITES_PAUSED=true` permite pausar solo las ediciones de precios/popup durante el corte. Ambas variables son privadas del servidor.

Para compilar en el VPS de memoria limitada, usar `npm run build:vps` con `NEXT_BUILD_DIRECTORY` apuntando a una carpeta `.next-release-*` nueva. Este modo usa Webpack con compiladores separados, optimización de memoria y un worker. El límite de heap de 1024 MB no limita toda la RAM del proceso. La guía de ejecución incluye el despliegue con Firestore activo; el build anterior se conserva hasta completar y verificar el nuevo.

Se verificó la importación en `gamehouse_site_content_test` y la lectura por HTTP de una compilación de producción local. Producción todavía no fue activada. `npm run db:site-import -- RUTA` valida una copia sin escribir; consultar la guía antes de usar `--apply`. Las pruebas SQL de `npm run db:site-test -- RUTA` solo escriben en la base de prueba fija y restauran sus cambios al terminar.

Los filtros y gráficos consultan los datos importados en MySQL. MySQL ya dispone del esquema inicial en el VPS. Las consultas de Bookeo y las escrituras actuales en Firestore siguen funcionando como antes. La lectura del dashboard y la sincronización compartida con MySQL están implementadas; para recibir eventos de producción hay que desplegar esta versión. El proyecto original permanece en `D:/Proyectos/dashboard-bookeo`.

Validación de los controles de sesión sin conexiones externas:

```bash
node --experimental-vm-modules --test tests/dashboard-session.test.mjs
```


## MySQL del dashboard

La base definitiva es `gamehouse_dashboard`. Las credenciales se guardan exclusivamente en `.env.local` o en el entorno del servidor:

```text
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3307
MYSQL_DATABASE=gamehouse_dashboard
MYSQL_USER=gamehouse_dashboard
MYSQL_PASSWORD="completar localmente"
```

En desarrollo, el puerto 3307 corresponde al tunel SSH abierto desde la computadora. Al desplegar la aplicacion en el mismo VPS, usar el puerto interno 3306. No exponer MySQL a Internet. Mantener las copias de seguridad fuera del VPS.

- `npm run db:check`: verifica conexion sin modificar datos.
- `npm run db:migrate`: aplica archivos SQL nuevos de `database/dashboard/`. No se ejecuta durante build ni al iniciar Next.js.
- Las migraciones usan bloqueo para evitar ejecuciones simultaneas y checksum para detectar cambios en archivos ya aplicados. MySQL confirma DDL implicitamente: una ejecucion interrumpida puede dejar tablas creadas sin registrar la version; la migracion inicial permite reintentar mediante CREATE IF NOT EXISTS. No editar migraciones ya aplicadas.

Tablas del dashboard:

| Tabla | Contenido |
| --- | --- |
| dashboard_venues | Recoleta y Palermo |
| dashboard_products | Productos de Bookeo y asignacion de sede |
| dashboard_bookings | Una fila por bookingNumber, campos para reportes y objeto JSON completo |
| dashboard_import_runs | Intervalo, pagina pendiente, estado y progreso de cada importacion |
| dashboard_schema_migrations | Versiones del esquema ya aplicadas |

Las reservas almacenan por separado fecha de creacion y fecha de juego, en UTC. Los reportes deben agrupar en America/Argentina/Buenos_Aires. Importes en DECIMAL(15,2), sin convertir valores ausentes en cero. La adaptacion para ninos se conserva como opcion, sin asumir que confirma su asistencia. Los productos pueden quedar sin sede hasta confirmar su correspondencia y las reservas pueden llegar antes que los productos. Estas relaciones no usan claves foraneas: el importador debe validar la asignacion de sede. El pool de la aplicacion tiene un maximo de tres conexiones por proceso de Node/PM2; las credenciales no deben importarse en componentes cliente.

### Importacion manual de Bookeo

```bash
npm run db:import -- --from 2026-10-01 --through 2026-10-15
```

Las fechas corresponden a dias de juego en Buenos Aires, incluidos ambos extremos. El importador incluye canceladas, usa paginas de 100 reservas, espera al menos 20 segundos entre inicios de consultas y tiene un maximo de 20 paginas por ejecucion. No consulta reservas individuales, no ejecuta solicitudes en paralelo y no reintenta errores. Si recibe 429, conserva la espera indicada por Bookeo (al menos 60 segundos) y detiene la ejecucion. Esto limita el trafico de este proceso; no controla las llamadas realizadas por la web que esta en otro hosting. Bookeo aplica limites al conjunto de aplicaciones de la cuenta.

Cada respuesta exitosa se guarda en `.cache/bookeo-imports/`, excluida de Git porque contiene datos personales. No publicar ni servir esta carpeta. Una transaccion guarda cada pagina y su progreso en MySQL. Si se interrumpe, retomar usando el identificador que imprime el proceso:

```bash
npm run db:import -- --resume IDENTIFICADOR_DE_IMPORTACION
```

Las paginas locales se reutilizan sin consultar Bookeo otra vez. Si el token de paginacion vence, el proceso se detiene; no abre automaticamente otra busqueda. No modificar ni borrar las respuestas de una importacion pendiente. Un intervalo ya completado se rechaza para evitar consultas repetidas por accidente; no utilizar este importador como tarea recurrente de sincronizacion.

Primera importacion verificada: del 1 al 15 de octubre de 2026, 473 reservas (390 no canceladas y 83 canceladas), 7 productos y 5 llamadas exitosas a Bookeo. El dashboard visual utiliza estos datos de MySQL.


### Lectura del dashboard

La pagina valida la sesion de gamehouse@admin.com antes de consultar MySQL. Los filtros de mes, sede y periodo se guardan en la URL. El servidor envia solamente indicadores agregados, sin nombres, contactos ni objetos completos de clientes. Los datos leidos se reutilizan durante 30 segundos por proceso para reducir consultas al VPS. Abrir el dashboard no consulta Bookeo. Si MySQL no responde, se muestra un error de conexion, sin volver a datos ficticios.

Se conserva la estructura visual original, con las mismas tarjetas, tablas, columnas y graficos. Los indicadores que necesitan datos aun no importados se muestran como un guion en su ubicacion original. La cabecera indica el intervalo disponible. Ocupacion requiere la capacidad de turnos habilitados; las cancelaciones recuperadas quedan pendientes por indicacion del usuario. Las ventas por fecha de creacion y reservas futuras representan los registros presentes en la importacion y pueden estar incompletas si falta su fecha de juego. La asignacion de sedes usa venue_id cuando exista y, mientras este pendiente, los nombres de salas ya reconocidos por la web; productos desconocidos quedan sin asignar.


### Sincronizacion de cambios con MySQL

Se reutilizan exclusivamente respuestas exitosas de los dos clientes existentes de Bookeo y mensajes del webhook firmado. La captura ocurre antes de reducir la respuesta para el publico. Disponibilidad, configuracion, errores y respuestas de cache no disparan consultas adicionales. No se registro otro webhook ni se llamo a Bookeo para probar esta integracion.

```text
DASHBOARD_SYNC_ENABLED=true
DASHBOARD_SYNC_DIR=/var/lib/gamehouse-dashboard/sync
```

Activar solamente donde haya disco persistente, acceso a MySQL y permisos de escritura para el usuario de Node/PM2. La carpeta de produccion debe existir con propietario y permisos apropiados y conservarse entre despliegues. Si no se configura, se utiliza `.data/dashboard-sync` dentro del proyecto (excluida de Git). No colocarla en public ni en .next. En local se activo la captura; MySQL se alcanza mediante el tunel SSH. En el VPS usar MYSQL_PORT=3306 y mantener MySQL privado. La web del hosting anterior no incorpora estos cambios hasta desplegar esta version; no habilitar la cola en un hosting con filesystem efimero.

Flujo:

1. La respuesta existente o el webhook se guarda en un archivo privado cerrado, sincronizado a disco y publicado atomicamente antes de procesarlo.
2. Next.js procesa hasta 20 cambios despues de responder al visitante. Una falla de MySQL no modifica la respuesta exitosa de la reserva; los archivos permanecen pendientes.
3. El worker procesa hasta 100 cambios por ejecucion, con bloqueo de MySQL para evitar procesos simultaneos. Reintenta escrituras locales con espera creciente de 30 segundos a una hora. Nunca consulta Bookeo.
4. Las versiones por bookingNumber evitan que un mensaje viejo o duplicado sobrescriba uno reciente. Cambios de fecha actualizan la misma reserva, sin duplicar filas. Cancelaciones conservan la reserva y sus importes originales y actualizan su estado.
5. La tabla dashboard_booking_versions controla esas versiones; dashboard_sync_state conserva alertas de mensajes perdidos. Una alerta no dispara recuperaciones automaticas contra Bookeo. Se debe revisar y recuperar el intervalo afectado de forma controlada.

Las observaciones incompletas se combinan con datos ya guardados. Si falta informacion para una reserva nueva o una cancelacion desconocida, quedan pendientes sin consultas individuales a Bookeo. Las importaciones manuales respetan las versiones guardadas y no alimentan la cola por segunda vez. La cobertura historica sigue dependiendo de las importaciones completadas; recibir eventos no convierte un intervalo parcial en completo. Los meses de nuevas reservas aparecen en el selector sin cambiar las vistas.

Procesamiento manual, util tambien para revisar pendientes:

```bash
npm run db:sync
```

Al desplegar en el VPS, aplicar primero el esquema y arrancar el worker de recuperacion con el mismo directorio y entorno de la web:

```bash
npm run db:migrate
pm2 start ecosystem.dashboard-sync.config.cjs
pm2 save
```

El worker tiene cron_restart cada minuto y autorestart desactivado. Ese intervalo reintenta solo la cola de MySQL, no hace polling de Bookeo. Revisar los logs de gamehouse-dashboard-sync: pending indica trabajos aun no aplicados y failed indica errores en esa ejecucion. Si la cola esta vacia, el worker termina sin abrir una conexion a MySQL. La web y este worker deben usar el mismo DASHBOARD_SYNC_DIR. El webhook exige poder persistir el mensaje antes de aceptarlo; si no puede hacerlo responde 503 para que Bookeo vuelva a entregarlo. La firma y la invalidacion de cache existentes se conservan.

### Importacion historica desde archivos Bookeo

`npm run db:import-files -- --input .cache/xls-import/exports.json` valida un lote local sin escribir reservas. Agregar `--apply` para cargarlo, despues de `npm run db:migrate`.

El lote privado contiene la extraccion validada de los XLS, su hash SHA256 y las filas originales. El importador comprueba que los archivos fuente no hayan cambiado, rechaza IDs duplicados, conserva reservas existentes y registra cada archivo por hash para evitar una segunda carga. Cada archivo se confirma en una transaccion. Antes de aplicar, guarda una copia local privada de las tablas del dashboard. No utiliza la API de Bookeo. Los archivos originales, los datos personales extraidos y las copias quedan fuera de Git.

Las fechas del export se interpretan en Buenos Aires (UTC-03), los importes se conservan con precision decimal y los campos ausentes quedan desconocidos. La columna `Experiencia` identifica la sala; la experiencia previa del cliente corresponde a `Experiencia Previa`.

### Actualizacion automatica del dashboard

El dashboard escucha `/api/admin/dashboard-events` mediante SSE. El acceso usa la misma sesion restringida a `gamehouse@admin.com`; no se publican datos de reservas en el stream, solamente una revision SQL. Cada conexion se renueva antes de un minuto para revalidar la sesion. Al ocultar la pestana se cierra el stream y al volver se comprueba la revision actual.

La migracion `004_realtime_revision.sql` crea una fila de revision. Las importaciones y los cambios aplicados desde la cola incrementan esa revision dentro de la misma transaccion que los datos. Los duplicados descartados por la cola no incrementan la revision. Un lector compartido por proceso Node/PM2 comprueba esa fila cada tres segundos mientras haya suscriptores. No consulta Bookeo. Si falla SQL, espera quince segundos antes de reintentar.

Al cambiar la revision, el navegador agrupa avisos durante un segundo y actualiza la ruta conservando filtros, estado y scroll. El cache de datos del servidor se invalida por revision, sin esperar los treinta segundos anteriores; las lecturas de revision y datos se realizan en una transaccion consistente. Las pestañas de un mismo proceso comparten la comprobacion SQL. Los distintos procesos PM2 detectan cambios mediante la misma fila persistida.

Antes de desplegar, ejecutar `npm run db:migrate`, configurar MySQL y `DASHBOARD_SYNC_ENABLED=true` con la cola persistente ya documentada, desplegar la web y activar `ecosystem.dashboard-sync.config.cjs`. Las rutas existentes de Bookeo y el webhook firmado capturan los cambios; el worker recupera los pendientes. Mantener SSE sin buffering en el proxy y un timeout superior a 55 segundos. El webhook de la web anterior seguira usando su version anterior hasta desplegar esta version: las pruebas locales no cambian el destino del webhook.

El 26/10/2026 se importo el rango 23-25/10 en dos solicitudes secuenciales: 141 registros procesados, 114 nuevos y 27 existentes actualizados. Despues se consulto el 26/10 en una solicitud: 8 registros al momento de la consulta. Una captura del dia en curso no garantiza que ya incluya los cambios posteriores.

### Indicadores derivados y objetivo

El usuario confirmo el 26/10/2026 el objetivo de 143 reservas por sala al mes. Se aplica al resumen, su barra de progreso y el resumen anual. Las cancelaciones recuperadas no se calculan por indicacion del usuario.

La proyeccion del mes en curso utiliza el promedio de reservas jugadas de los dias completos importados, multiplicado por los dias del mes. Requiere cobertura consecutiva desde el dia 1 y nunca queda por debajo de las jugadas mas las futuras activas ya importadas. No usa hoy incompleto para extrapolar. Un mes pasado completamente importado muestra su resultado real; un historico incompleto no se proyecta. La facturacion proyectada utiliza el importe medio de las jugadas de esos dias completos. Las variaciones por sede y sala comparan las jugadas con el mes anterior hasta el dia de corte disponible.

El promedio anual por sala usa meses-sala equivalentes, prorrateando el mes de corte por sus dias. Si falta cobertura del ano, ese promedio queda desconocido. No se usan las reservas como denominador de ocupacion: falta la capacidad de turnos habilitados.

La tabla de precios muestra el precio por persona mas frecuente en reservas sin promocion de cada tamano de grupo y mes. Excluye eventos, cancelaciones, reservas rechazadas, no-shows e importes ausentes o no positivos. Los empates se resuelven por fecha de juego mas reciente y despues por importe. El texto identifica los valores como observados; no son tarifas oficiales. La variacion anual toma diciembre anterior cuando hay datos, o el primer mes observado del ano. Los meses sin muestras quedan desconocidos.

Estos calculos leen los datos ya importados en MySQL y no generan solicitudes a Bookeo.

### Clasificacion de cancelaciones por contacto

Se compara email normalizado o cualquiera de los telefonos del cliente. La ventana incluye los 15 dias anteriores y posteriores al comienzo del turno cancelado. La comparacion usa todas las sedes y meses importados, aunque el panel este filtrado. Las coincidencias pueden ser de eventos; no se exige el mismo nombre de sala. Se excluyen como alternativas las reservas canceladas, rechazadas o marcadas no-show.

Prioridad: reprogramacion cuando existe otra reserva activa con ese contacto y distinto horario, dia o producto; cancelacion anticipada cuando no hay coincidencia y se cancelo al menos 24 horas antes; no show cuando no hay coincidencia y se cancelo con menos de 24 horas o despues del turno. El no show de esta clasificacion es la definicion comercial indicada por el usuario para reservas canceladas, no una copia del flag Bookeo noShow.

No se utiliza la ultima modificacion como fecha de cancelacion. Esa fecha procede de cancelationTime/cancellationTime del objeto original, incluido el export XLS convertido. Faltas de contacto o fecha, y ventanas sin cobertura completa, quedan sin clasificar. Una coincidencia positiva puede identificar una reprogramacion aunque falten otras fechas de la ventana. Cada cancelacion se cuenta una sola vez; varias cancelaciones pueden referenciar una misma reserva activa segun la regla por contacto acordada. Es una clasificacion por coincidencia, no una prueba de causalidad entre reservas.

El servidor extrae solo contactos y fecha necesarios del JSON de MySQL. Ningun email, telefono o referencia individual se devuelve al navegador en el reporte. Los eventos SSE siguen transportando solamente una revision. El calculo se actualiza con las mismas importaciones y webhooks, sin consultar Bookeo por cancelacion.

Para completar la ventana reciente se importo el 26/10/2026 el rango 27/10-10/11 en una sola llamada paginada: 73 reservas. No se ejecutaron consultas individuales por cliente. No se cambio el estado de ninguna reserva en Bookeo.

### Ocupacion desde los slots del admin

La migracion `005_slot_snapshots.sql` crea `dashboard_slot_snapshots` y `dashboard_slot_pages`. El admin solicita slots en modo backend usando sus consultas existentes. La ruta guarda las respuestas en la misma cola persistente del dashboard, tanto desde red como desde cache si hay fecha original de observacion. No se inventa una fecha para cache antigua sin esa metadata, ni se hacen solicitudes adicionales para completar una captura.

Cada busqueda conserva rango, producto, modo, momento de observacion, token de generacion y paginas. Solo se publica al recibir todas las paginas con conteo consistente y eventos sin duplicados. Una captura incompleta o con paginas de generaciones distintas no se usa como denominador. La publicacion y la revision para SSE se confirman en la misma transaccion. Los duplicados completos no incrementan la revision.

Se cuentan turnos unicos por sala y comienzo, no plazas ni documentos de reserva. La ocupacion es turnos jugados / turnos habilitados hasta el mismo instante del periodo seleccionado. Las reservas activas se cruzan con los slots para reconocer turnos ocupados aunque tengan cero plazas libres. Los bloqueos explicitos quedan fuera del numerador y denominador. Un slot de cero plazas sin reserva activa se excluye como no disponible, siguiendo la regla del admin; no se trata como libre. Un slot sin capacidad conocida queda ambiguo.

El porcentaje exige cobertura de slots y reservas para todos los dias del periodo y productos de la sede. Se usan observaciones anteriores al comienzo de cada turno y se requiere una captura completa anterior al primer turno conocido del dia; una consulta tardia no reconstruye el calendario ya transcurrido. Los bloqueos explicitos se aplican segun esas observaciones. El panel indica cuantos dias tienen cobertura. Sin datos suficientes o sin turnos habilitados, el porcentaje queda desconocido.

La implementacion empieza a registrar los dias consultados en esta version del admin. No reconstruye automaticamente los meses historicos ni incorpora consultas periodicas a Bookeo. Para produccion, desplegar esta version, ejecutar las migraciones y mantener habilitada la cola/worker documentados. Revisar crecimiento de capturas y definir compactacion/retencion sin eliminar la evidencia anterior a cada turno necesaria para el historico.

### Importacion retrospectiva de slots de octubre

Despues de probar el 25/10 y comprobar que backend devuelve slots pasados, el usuario autorizo importar octubre. La migracion `006_slot_historical_imports.sql` identifica estas capturas por separado. No se modifica su hora real de consulta: son calendarios retrospectivos devueltos por Bookeo ahora, no pruebas de que no hubo modificaciones posteriores a la fecha del turno. La tarjeta de ocupacion los identifica como historico reconstruido. Las capturas normales del admin conservan sus restricciones temporales y no se convierten automaticamente en historicas.

Comandos utilizados:

```sh
npm run db:migrate
npm run db:import-slots -- --from 2026-10-25 --through 2026-10-25 --seed .cache/bookeo-imports/slot-probe-2026-10-25/response.json
npm run db:import-slots -- --from 2026-10-01 --through 2026-10-24
npm run db:import-slots -- --from 2026-10-26 --through 2026-10-31
```

La captura del 25 se reutilizo sin consultar Bookeo. Los otros rangos requirieron 5 y 2 paginas respectivamente: 7 llamadas nuevas, secuenciales, separadas al menos 20 segundos entre inicios y sin reintentos. Se guardaron 1.329 + 69 + 301 = 1.699 slots. Los tokens y las paginas quedan en la carpeta privada `.cache/bookeo-imports/slots-FROM_THROUGH/`. Al repetir un comando de un rango completado se comprueba MySQL y no se consulta la API. Ante un error, repetir el mismo comando retoma el checkpoint y reutiliza las respuestas locales; no crea automaticamente otra busqueda. El importador comparte el bloqueo y cooldown de las importaciones de reservas.

Solo se publica el rango cuando llegan todas sus paginas y los conteos y eventos son consistentes. La revision del dashboard se incrementa al publicar. El reporte prioriza las observaciones contemporaneas anteriores al turno cuando existen; en su defecto admite la reconstruccion expresamente identificada. Mantiene los filtros por sede y sala, deduplica por sala/comienzo y excluye los bloqueos explicitos y los slots de cero plazas sin reserva activa. No inventa la razon de bloqueo cuando Bookeo no la proporciona.

Verificacion inicial con los datos importados, hasta el momento de la consulta del 26/10: 665 turnos jugados, 1.143 habilitados, 255 no disponibles excluidos y ocupacion 58,2%, con cobertura de slots para 26/26 dias del periodo. Las reservas guardadas permanecieron en 20.884. El porcentaje usa turnos hasta el mismo instante del corte, no los slots futuros del resto del mes. Las respuestas originales se conservan para auditar y recalcular sin repetir consultas.
