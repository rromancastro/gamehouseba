# Solicitud y autorización de gastos

Se acepta cualquier formato de archivo, tanto en el adjunto inicial como en el comprobante de pago, con un máximo de 10 MB por archivo. «Sacar foto» abre la cámara en dispositivos compatibles. Las fotos HEIC/HEIF se conservan originales y se convierten a JPEG únicamente para la vista previa, en el navegador mediante `heic-to`, sin enviarlas a un conversor externo. Los formatos sin visor se pueden descargar. Los tipos desconocidos se guardan como archivos binarios y no se ejecutan dentro del panel; los avisos de email permiten consultarlos desde el enlace a la solicitud, sin adjuntarlos al correo. Para publicar este cambio se requiere `npm ci` antes del build por la nueva dependencia; no requiere migración SQL.

La tabla permite elegir «Ver adjunto» o «Ver comprobante» directamente en cada fila, sin abrir el detalle: la vista previa aparece debajo de esa solicitud. El detalle también permite consultar imágenes y PDF sin guardarlos en el dispositivo. La vista previa usa la misma descarga autenticada y conserva los permisos de la solicitud; no publica enlaces a los archivos. Se puede ocultar el visor o usar la opción de descarga desde el detalle. Los PDF también pueden abrirse en otra pestaña si el navegador no los muestra dentro del panel. Si una foto no se puede convertir para WhatsApp o su formato no se admite como multimedia, se envía la plantilla sin encabezado con un enlace al panel en el campo de adjunto. Se mantienen los botones de aprobación y rechazo.

El socio seleccionado puede escribir un comentario opcional de hasta 1000 caracteres antes de elegir «Aprobar gasto» en el panel. Se guarda junto con la decisión y queda visible en el detalle para el solicitante y los socios, incluso después del pago. No se puede editar una vez aprobada. En WhatsApp, «Aprobar» mantiene la aprobación directa sin comentario; «Aprobar con comentario» envía un mensaje que identifica el gasto y pide responder usando la función «Responder» de WhatsApp. Enviar esa respuesta aprueba el gasto y guarda el texto en el mismo historial. Tocar el botón solo no aprueba. Cada mensaje se vincula a su solicitud y al número del socio durante 24 horas; los textos sin esa referencia no aprueban gastos. Las respuestas duplicadas no cambian una decisión ya registrada.

Para activar el botón nuevo: aplicar `npm run db:migrate` (incluye `013_expense_whatsapp_comments.sql`), desplegar el código y crear las tres variantes de plantilla con los botones `Aprobar`, `Rechazar`, `Aprobar con comentario`, en ese orden. Una vez aprobadas por Meta, configurar sus nombres en `EXPENSE_WHATSAPP_TEMPLATE`, `EXPENSE_WHATSAPP_IMAGE_TEMPLATE` y `EXPENSE_WHATSAPP_DOCUMENT_TEMPLATE`, y establecer `EXPENSE_WHATSAPP_COMMENTS_ENABLED=true` en la web y el worker, reiniciando ambos con el entorno actualizado. Usar nombres nuevos, por ejemplo las variantes `_v2`, para conservar las plantillas anteriores durante la transición. Sin esa variable, los envíos conservan los dos botones compatibles con las plantillas actuales. Los mensajes ya enviados no se modifican.

Al registrar su propio gasto en efectivo como pagado, el empleado debe subir un nuevo ticket o comprobante en cualquier formato, hasta 10 MB. El adjunto inicial de la solicitud no sustituye este comprobante. La API exige el archivo; se guarda en la carpeta privada persistente del VPS, asociado al pago, y se descarga desde el detalle con los mismos permisos de la solicitud. Los pagos registrados por socios conservan sus requisitos actuales. Los pagos históricos no cambian. No requiere migración SQL.

El módulo vive en `/es/admin`, con Firebase Auth existente, tablas MySQL propias y archivos privados en el VPS. No usa Firestore para gastos ni agrega un servicio de almacenamiento.

Las solicitudes tienen un número global incremental (1, 2, 3…) visible en la planilla, el detalle, la confirmación de carga y los avisos de WhatsApp/email. La migración `011_expense_numbers.sql` numera las solicitudes existentes por fecha de creación (incluidas las eliminadas) y mantiene el UUID interno de enlaces y botones. MySQL asigna los números nuevos, incluso con cargas simultáneas. No se reutilizan ni renumeran al eliminar solicitudes, y los reintentos de una misma carga conservan su número. Puede haber saltos por solicitudes eliminadas o transacciones que no se completaron; no se promete numeración fiscal sin huecos.

Para esta actualización, detener web y worker antes de aplicar la migración, compilar y volver a iniciarlos, evitando cargas con la versión vieja durante la asignación de números:

```bash
cd /var/www/gamehouseba
git pull --ff-only origin main
pm2 stop ecosystem.production.config.cjs
npm run db:migrate && npm run build && pm2 restart ecosystem.production.config.cjs --update-env && pm2 save
```

**Destinos reales activos:** Macarena recibe WhatsApp en `5491136662157`, Daniela en `5491150299822` e Iván recibe email en `ivan.gamehouse1022@gmail.com`. La redirección de prueba está desactivada (`EXPENSE_TEST_RECIPIENTS = null`). Cada respuesta de WhatsApp debe provenir del número del socio elegido; el número de prueba anterior ya no puede autorizar. No se modifica el historial de pruebas que ya se haya registrado.

## Accesos

| Persona | Cuenta | Apartados del admin |
| --- | --- | --- |
| Flor | flucero.gamehouse@gmail.com | Reservas, Gift-Cards, WhatsApp, Popup, Gastos |
| Emi | emilianotaffarel50@gmail.com | Los anteriores y Precios |
| Vicky | eventos@gamehouseba.com | Reservas, Gift-Cards, WhatsApp, Popup, Gastos |
| Lucas | luksariel.lr@gmail.com | Los anteriores y Precios |
| Iván | ivan.gamehouse1022@gmail.com | Solo Gastos |
| Macarena | gamehouse@admin.com | Reservas, Gift-Cards, WhatsApp, Popup, Precios y Gastos |
| Daniela | difrancesco.daniela@gmail.com | Solo Gastos |

Cada empleado ve únicamente sus solicitudes y sus adjuntos; los socios ven todas. Los cuatro empleados y los tres socios pueden crear solicitudes con fecha e identidad automáticas. Solo el socio seleccionado autoriza o rechaza. Cualquier socio registra el pago de una solicitud **aprobada**; además, un empleado puede marcar como pagada una solicitud propia aprobada si el medio es efectivo. En ese caso, quien pagó y quien registró quedan fijados al empleado autenticado. Para transferencias u otros medios, el registro del pago corresponde a un socio. No hay edición, cancelación, motivo de rechazo, pagos parciales ni sede.

El módulo se organiza en dos secciones: **Reportes** muestra la planilla, los filtros, el detalle y las acciones; **Cargar** contiene el formulario de nueva solicitud para empleados y socios. El filtro de solicitante incluye a las siete personas y solo se muestra a los socios. Los totales pendientes también respetan la visibilidad: propios para empleados, generales para socios. La restricción se aplica en el servidor tanto a la lista y los totales como al detalle y la descarga de adjuntos; no depende de ocultar controles en el navegador.

Cualquier socio también puede elegir «Eliminar solicitud» en el detalle, sin importar quién debía autorizar ni el estado de la solicitud. Se pide confirmación, se oculta de la planilla y de los pendientes de pago, y se detienen los avisos que todavía no se estén enviando. La eliminación es lógica: se conservan los datos, adjunto, decisión y pago previos, junto con el socio que eliminó, su correo y la fecha. Una solicitud eliminada no se puede aprobar, pagar, reenviar ni consultar desde su enlace normal. Los empleados no pueden eliminar. No requiere migración adicional: se utiliza el estado interno `deleted` y el historial JSON de las tablas existentes.

La cuenta de Daniela se reconoce por `difrancesco.daniela@gmail.com`; una variable `EXPENSE_DANIELA_EMAIL` vacía utiliza ese correo por defecto. Las cuentas deben existir en Firebase Auth; este cambio no crea usuarios ni contraseñas. El dashboard analítico `/dashboard` tiene permisos independientes y no se modifica.

## Configuración del VPS (PM2)

1. Respaldar MySQL y aplicar `npm run db:migrate`. La nueva migración es `010_expense_requests.sql`, aditiva y sin cambios en tablas existentes.
2. Definir una carpeta absoluta persistente fuera de `public` y de cualquier directorio de releases. Ejemplo: `/var/lib/gamehouse/expense-attachments`. Crear con propietario del usuario que ejecuta la web y el worker, permisos `0700`. Cada archivo se crea con `0600`. Incluir esta carpeta en el backup del VPS junto con MySQL.
3. Agregar al entorno de **la web y el worker**:

```dotenv
EXPENSE_UPLOAD_DIR=/var/lib/gamehouse/expense-attachments
EXPENSE_NOTIFICATIONS_ENABLED=false
EXPENSE_DANIELA_EMAIL=
EXPENSE_WHATSAPP_TEMPLATE=solicitud_gasto_v1
EXPENSE_WHATSAPP_IMAGE_TEMPLATE=solicitud_gasto_imagen_v1
EXPENSE_WHATSAPP_DOCUMENT_TEMPLATE=solicitud_gasto_documento_v1
EXPENSE_WHATSAPP_LANGUAGE=es_AR
NEXT_PUBLIC_SITE_URL=https://gamehouseba.com
```

Los nombres e idioma deben coincidir con las plantillas aprobadas. Se reutilizan `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, las variables `MYSQL_*` y `SMTP_HOST/PORT/SECURE/USER/PASS/FROM` actuales. El número emisor es el mismo de confirmaciones. `WHATSAPP_GRAPH_VERSION` es opcional y por defecto usa `v23.0`, como la integración existente.

4. El proxy Nginx debe permitir formularios de 10 MB más metadatos: `client_max_body_size 12m;`. La aplicación limita el adjunto a 10 MB y el formulario a 10 MB + 128 KB, incluso sin Content-Length.
5. Compilar con el procedimiento PM2 de releases actual. No ejecutar scripts históricos de cambios de puerto sin verificar primero el proceso activo. Mantener `EXPENSE_UPLOAD_DIR` estable en los nuevos procesos y en las restauraciones.
6. Cuando las plantillas estén aprobadas y revisados SMTP/WhatsApp, cambiar `EXPENSE_NOTIFICATIONS_ENABLED=true`, reiniciar la web con el entorno actualizado e iniciar `pm2 start ecosystem.expenses.config.cjs --update-env`. El worker y la web deben usar el mismo cwd, base MySQL y carpeta de adjuntos. Guardar procesos con `pm2 save`.
7. Probar con una solicitud real por cada autorizante y cada variante de adjunto. Verificar recepción, decisiones y registro de pago antes de anunciarlo como habilitado.

Los avisos se crean en la misma transacción que la solicitud. Un worker consulta la cola cada 15 segundos. No se notifican aprobaciones, rechazos ni pagos a otras personas. Si el envío falla definitivamente, un socio puede reintentarlo en el detalle. Ante un timeout que pueda haber ocurrido después de entregar el mensaje, se muestra «Envío sin confirmar» y no se duplica automáticamente. Un worker interrumpido queda en revisión tras 10 minutos. El estado «Enviado» indica aceptación por Meta/SMTP, no lectura ni garantía de recepción final.

Las solicitudes creadas con `EXPENSE_NOTIFICATIONS_ENABLED=false` guardan el aviso en estado `held` (pausado). Habilitar los avisos no libera esos mensajes: un socio debe elegir «Enviar aviso al socio» para cada solicitud pendiente que corresponda. Esto permite probar el circuito sin enviar avisos antiguos cuando se active el worker.

## Paquete para el proceso actual `game-house-data`

`node scripts/package-expenses-release.mjs` prepara `.cache/gamehouse-expenses.tar.gz`, sin archivos `.env`, credenciales, bases de datos, adjuntos ni cambios ajenos al módulo. Incluye un manifiesto de hashes antes/después y normaliza los saltos de línea a LF para conservar los checksums de la migración en Linux.

El instalador se ejecuta en el VPS desde la carpeta donde se extraiga ese paquete:

```sh
node scripts/deploy-expenses-vps.mjs prepare
node scripts/deploy-expenses-vps.mjs activate --enable-notifications
node scripts/deploy-expenses-vps.mjs status
```

`prepare` exige que `game-house-data` esté online en `/var/www/gamehouseba`, usando SQL como autoridad, compara los archivos contra la base revisada y se detiene si encuentra diferencias. Respalda MySQL, conserva intacto el código/build activo, prepara una copia aislada en `/var/www/gamehouse-expenses-*`, reutiliza las dependencias instaladas y el almacenamiento local persistente, compila, aplica **solo** la migración 010 y arranca la web nueva en loopback:3004 con avisos desactivados. No importa ni reemplaza datos de SQL y no consulta Firestore.

`activate --enable-notifications` exige que la preparación haya terminado y que la configuración original siga igual. Habilita avisos con los nombres aprobados y `es_AR`, verifica credenciales presentes, cambia únicamente el upstream de Nginx hacia el nuevo proceso, permite adjuntos de 10 MB y arranca el worker. Conserva `game-house-data` online para revertir el tráfico si falla la verificación. No retira ese proceso automáticamente. El estado queda en `/var/backups/gamehouse-expenses/deployment.json`; el respaldo, entorno y log de build se guardan en una subcarpeta privada del mismo directorio. El estado `sent` sigue significando aceptación por el proveedor; se debe verificar una solicitud por autorizante desde un celular antes de retirar la versión anterior.

No ejecutar `activate` si `prepare` devuelve un error. Compartir solo el código de error y, si corresponde, los nombres de archivos que requieren revisión; nunca el contenido de `runtime-env.json` ni `.env`.

Los enlaces del correo son de navegación, nunca ejecutan una aprobación. El socio debe ingresar a su cuenta. Las respuestas de WhatsApp requieren firma válida del webhook, número del socio elegido y token aleatorio por solicitud. Las filas se bloquean en transacción para impedir decisiones contradictorias o pagos duplicados. Los eventos de gastos se procesan independientemente del interruptor de automatización de reservas.

## Plantillas de WhatsApp

Crear tres variantes con el mismo cuerpo. Las variantes actuales tienen dos botones **QUICK_REPLY**: `Aprobar` y `Rechazar`. Para habilitar comentarios, crear variantes nuevas con tres botones **QUICK_REPLY** en este orden: `Aprobar`, `Rechazar`, `Aprobar con comentario`. Solicitar categoría Utility; la clasificación y aprobación corresponden a Meta.

- `solicitud_gasto_v1`: sin encabezado multimedia, para solicitudes sin adjunto.
- `solicitud_gasto_imagen_v1`: encabezado IMAGE. JPG/PNG/WebP se envían como JPEG normalizado; se conserva el original privado.
- `solicitud_gasto_documento_v1`: encabezado DOCUMENT para PDF.

El adjunto viaja en el mismo mensaje de plantilla, sin un segundo mensaje. La carga del medio utiliza la API autenticada de Meta, nunca una URL pública del VPS.

```text
Solicitud de gasto {{1}}
Fecha: {{2}}
Solicitante: {{3}}
Proveedor: {{4}}
Concepto: {{5}}
Importe (ARS): {{6}}
Autoriza: {{7}}
Forma de pago: {{8}}
Responsable del pago: {{9}}
Titular: {{10}}
CUIT/CUIL: {{11}}
CBU/CVU: {{12}}
Alias: {{13}}
Adjunto: {{14}}
Seleccioná Aprobar o Rechazar para registrar tu decisión, o Aprobar con comentario para escribirlo antes de aprobar.
```

Destinos: Macarena `5491136662157`, Daniela `5491150299822`. Iván recibe email en `ivan.gamehouse1022@gmail.com` con todos los datos, adjunto opcional y botón «Revisar solicitud». Los datos bancarios se envían al autorizante como parte de la solicitud.

## Verificación local

```sh
node --experimental-vm-modules --test tests/expenses.test.mjs tests/site-content.test.mjs tests/booking-phone.test.mjs
node scripts/verify-expenses-local.mjs
npm run build:sql
```

La prueba SQL exige la configuración local existente (`127.0.0.1/gamehouse_local_sql`), crea solo las tablas de gastos, usa registros identificados por UUID y elimina únicamente sus registros y archivos temporales. Las notificaciones quedan desactivadas en el modo local.

## Aviso de transferencias aprobadas

Al aprobar un gasto por transferencia, desde el panel o WhatsApp, se encola un email a Iván (ivan.gamehouse1022@gmail.com), independientemente del socio autorizante. Incluye datos bancarios, autorizante, fecha y enlace para registrar el pago después de realizarlo. Conserva el aviso inicial al socio elegido. No aplica a efectivo, otros medios ni rechazos; pagar o eliminar antes del envío descarta el aviso pendiente. No genera avisos retroactivos para aprobaciones anteriores al cambio.

La migración `012_expense_payment_notifications.sql` crea una cola independiente. Aprobación y aviso se guardan en la misma transacción, con un registro por solicitud. El worker existente procesa ambas colas y no reenvía automáticamente entregas inciertas. Con avisos desactivados los registros quedan en `held`, igual que los de autorización; requieren revisión operativa antes de reencolarlos.
