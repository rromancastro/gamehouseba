# Migración de Firestore a MySQL: análisis del proyecto

> Actualización del 29 de octubre de 2026: se verificó Firestore en vivo y se encontraron tres colecciones adicionales, subcolecciones y diferencias de tipos/permisos. Ver [verificación de producción](firestore-production-verification.md). Los datos y limitaciones de esa verificación prevalecen sobre el inventario inicial de este documento.

Fecha: 26 de octubre de 2026. Proyecto revisado: `D:/Proyectos/gamehouseba`.

## Conclusión y alcance

Es viable migrar los datos de la aplicación a la base MySQL existente `gamehouse_dashboard`, conservando sus tablas `dashboard_*`. No hace falta otro servidor MySQL. Propongo mantener Firebase Authentication para las cuentas y sesiones, y retirar Firestore por módulos. Migrar Authentication sería otro trabajo y no es necesario para cambiar la base de datos.

Este análisis revisa código de aplicación, rutas, scripts y pruebas. No se exportó ni modificó Firestore, no se ejecutó ninguna migración y no se consultó Bookeo. Las 11 colecciones siguientes son las referenciadas por el código: no constituyen un inventario certificado de todas las colecciones del proyecto Firebase en producción. No se midieron tamaños, documentos, tráfico real ni índices y reglas desplegados. No hay archivos de reglas o índices de Firestore en este checkout.

## Inventario y correspondencia propuesta

Los nombres SQL de esta tabla son una propuesta, no tablas creadas.

| Colección Firestore | Uso comprobado y puntos de acceso | Destino propuesto | Dificultad |
|---|---|---|---|
| `precios` | Lectura y edición directa del panel, API pública cacheada, lectura REST independiente para SEO | `site_prices` | Baja, con varios consumidores |
| `site-settings` / `editable-popup` | Configuración editable del popup; lectura pública cacheada e invalidación al guardar | `site_settings` | Baja |
| `gift-cards` | Gift cards asociadas a pagos de Mercado Pago, códigos, comprador y destinatario, emails y bloqueos de envío; listado y borrado en panel | `gift_cards`, `gift_card_email_tasks` | Alta por pagos y efectos externos |
| `reservas-admin-status` | Estado manual y desde WhatsApp, sincronización entre dispositivos; limpieza tras 24 horas desde el comienzo | `booking_admin_status` | Media |
| `bookeo-booking-snapshots` | Resumen operativo de reservas, búsqueda por teléfono, correcciones manuales de teléfono, contexto de WhatsApp | `booking_snapshots` | Media |
| `bookeo-api-cache` | Respuestas compartidas, caducidad, ventana de datos antiguos utilizables, exclusión de refrescos simultáneos y limpieza | `bookeo_api_cache` | Alta por protección de Bookeo |
| `bookeo-api-cache-meta` / `state` | Invalidación por namespace, revisión entre procesos, último webhook y aviso de eventos perdidos | `bookeo_cache_state`, `bookeo_webhook_receipts` | Alta por coordinación |
| `bookeo-api-rate-limits` | Contadores compartidos por ámbito e IP para endpoints públicos | `bookeo_rate_limits` | Media |
| `whatsapp-booking-confirmations` | Estado de confirmación, bloqueo de envío, intentos, teléfono corregido, ID de mensaje, entrega y respuesta | `whatsapp_confirmations`, opcionalmente `whatsapp_send_attempts` | Alta |
| `whatsapp-booking-photos` | Control de envío único por reserva, intentos, media ID, entrega y recomendación posterior | `whatsapp_booking_photos`, intentos si se separan | Alta |
| `whatsapp-automated-replies` | Deduplificación por mensaje entrante, contexto de reserva, texto recibido, estado de respuesta, revisión y borrado por el panel | `whatsapp_automated_replies` | Alta |

No se encontró uso del SDK de Firebase Storage para persistir estas fotos. En el flujo revisado, el archivo se sube a Meta y Firestore guarda identificadores y estados. No propongo guardar imágenes binarias dentro de MySQL.

## Evidencia local principal

- [`app/lib/firestore.js`](../app/lib/firestore.js): helper genérico cliente para lecturas, escrituras y suscripciones.
- [`app/[locale]/components/AdminComponent.jsx`](../app/[locale]/components/AdminComponent.jsx): consume directamente `gift-cards`, `precios` y `reservas-admin-status`. Gift cards tiene un fallback de lectura por API; precios y estados todavía tienen operaciones directas.
- [`app/lib/publicPrices.js`](../app/lib/publicPrices.js): precios públicos con caché de 12 horas.
- [`app/lib/seo.js`](../app/lib/seo.js): `fetchFirestorePrices` consulta por REST los precios para datos estructurados, con revalidación de 300 segundos y fallback.
- [`app/lib/popupConfigServer.js`](../app/lib/popupConfigServer.js), [`app/api/admin/popup/route.js`](../app/api/admin/popup/route.js): configuración e invalidación de caché del popup.
- [`app/lib/giftCardPayments.js`](../app/lib/giftCardPayments.js), [`app/api/send-pending-gift-card-emails/route.js`](../app/api/send-pending-gift-card-emails/route.js), [`app/api/admin/gift-cards/route.js`](../app/api/admin/gift-cards/route.js): pagos, emails y consulta administrativa.
- [`app/lib/bookeoCache.js`](../app/lib/bookeoCache.js), [`app/api/bookeo/route.js`](../app/api/bookeo/route.js): caché local y compartida, leases de refresco, invalidación y recuperación ante fallos.
- [`app/lib/bookeoRouteSecurity.js`](../app/lib/bookeoRouteSecurity.js): limitador compartido y otro local en memoria.
- [`app/lib/bookeoBookingSnapshots.js`](../app/lib/bookeoBookingSnapshots.js), [`app/api/bookeo-webhook/route.js`](../app/api/bookeo-webhook/route.js): snapshots, correcciones de teléfono, procesamiento del webhook e invalidación.
- [`app/lib/whatsappBookingConfirmation.js`](../app/lib/whatsappBookingConfirmation.js): mayoría de las transacciones de WhatsApp y consultas por teléfono, mensaje, reserva e intento.
- [`app/api/admin/whatsapp-confirmations/route.js`](../app/api/admin/whatsapp-confirmations/route.js): streaming SSE sobre listeners de confirmaciones y fotos.
- [`app/api/admin/whatsapp-messages/route.js`](../app/api/admin/whatsapp-messages/route.js): streaming NDJSON, paginación de 30 mensajes, revisión y borrado.
- [`app/lib/reservasAdminStatusCleanup.js`](../app/lib/reservasAdminStatusCleanup.js), [`scripts/cleanup-bookeo-cache.mjs`](../scripts/cleanup-bookeo-cache.mjs): retención y limpieza que también deben migrarse.
- [`app/lib/firebase.js`](../app/lib/firebase.js), [`app/lib/firebaseAdmin.js`](../app/lib/firebaseAdmin.js), [`app/lib/auth.js`](../app/lib/auth.js): Authentication y Firestore comparten inicialización, pero son dependencias separables.

## Decisiones técnicas

### Acceso desde el navegador

El navegador no debe conectarse a MySQL. Las operaciones directas del panel pasan a rutas de Next.js que verifican el token Firebase y los permisos en servidor. Se mantiene la interfaz visual. Hay diferencias entre las autorizaciones actuales de gift cards, popup, WhatsApp y dashboard: deben preservarse mediante reglas explícitas por operación, no reemplazarse por el único usuario autorizado del dashboard. Las reglas Firestore desplegadas deben revisarse antes de sustituirlas; la visibilidad de botones no define los permisos reales.

### Reservas operativas e histórico

Los snapshots Firestore son parciales y contienen datos operativos como `phoneOverride`. Las reservas históricas de los XLS no contienen todos los campos de una respuesta API ni el historial de mensajes. No deben sobrescribirse mutuamente ni considerarse copias completas intercambiables.

Mantendría `booking_snapshots` y `booking_admin_status` separados de `dashboard_bookings`, unidos lógicamente por el número de reserva. Se conserva la captura ya implementada hacia el dashboard y su protección de versiones. No se añade una consulta a Bookeo para completar datos durante el traslado. Los registros locales parciales también deben poder existir antes de tener la reserva completa.

### Transacciones y efectos externos

Las transacciones Firestore deben transformarse en transacciones InnoDB, restricciones únicas y actualizaciones condicionales. Para reclamar trabajos, se crea o asegura la fila y se bloquea dentro de una transacción; no basta un SELECT sin bloqueo seguido de INSERT.

Se preservan las claves de reserva, documento, mensaje entrante, intento de envío y pago. Las gift cards necesitan unicidad de código y de referencia de pago, conservando los códigos emitidos. La deduplicación del webhook debe contar con una clave por mensaje, en vez de depender únicamente del último ID procesado.

No se mantiene una transacción SQL abierta mientras se llama a Meta, Mercado Pago, SMTP o Bookeo. Se reclama el trabajo, se confirma la transacción y se ejecuta el efecto externo; después se registra su resultado. Deben conservarse los estados de resultado incierto para que una caída tras enviar no provoque un reenvío automático. Una transacción SQL por sí sola no garantiza exactamente un email o mensaje en un servicio externo.

### Actualizaciones en tiempo real

MySQL no sustituye directamente `onSnapshot`. Hay tres recorridos activos que mantener: estados administrativos con listener directo del navegador, confirmaciones/fotos con SSE y mensajes con NDJSON.

Propongo una tabla de cambios incremental escrita en la misma transacción que los datos. Un lector compartido por proceso consulta cambios SQL y alimenta los streams, con reconexión por cursor y una lectura inicial de recuperación. En varios procesos PM2, cada proceso debe poder leer los cambios persistidos; eventos en memoria no bastan para comunicar workers distintos. El intervalo se ajusta con mediciones, y la consulta se comparte entre conexiones para evitar un polling SQL completo por pestaña. Esto no consulta Bookeo.

Los streams existentes se conservan, incluyendo su formato, paginación, heartbeats y cierre al desconectar. Nginx debe permitir streaming sin buffering. No hace falta incorporar Redis al alcance inicial.

### Protección de Bookeo

La ruta actual tiene TTL de 30 minutos para reservas y 5 minutos para disponibilidad, además de caché local, caché compartida, respuesta antigua utilizable y leases de refresco. Todas esas piezas deben conservar su función durante el cambio.

La nueva caché usa la misma clave hash y conserva las fechas originales de creación, caducidad e invalidación. Se copian las entradas todavía utilizables antes del corte: arrancar vacíos todos los workers podría disparar solicitudes repetidas.

También hay que cambiar el comportamiento actual que puede continuar tras fallar la adquisición del lease compartido: si MySQL no está disponible y no existe un lease válido, no dejar que todos los workers salgan a Bookeo. Servir caché utilizable o un error temporal controlado. Mantener limitación y coordinación compartidas sin incrementar reintentos ni lanzar una recarga histórica.

La migración consume Firestore y escribe MySQL; no reconstruye la base consultando Bookeo. El análisis no certifica que todos los clientes y recorridos de Bookeo del proyecto cumplan por completo sus límites actuales.

### Tipos, índices y compatibilidad

- IDs de documentos, reservas y pagos preservados como identificadores de texto cuando corresponda; IDs externos con comparación sensible a mayúsculas cuando lo requiera su semántica.
- Fechas y Firestore Timestamp convertidos a UTC, manteniendo precisión y orden; distinguir las cadenas ISO actuales de los números en milisegundos. Fechas de negocio visibles en Buenos Aires.
- Dinero con DECIMAL; JSON para campos variables y copia de los atributos originales. Las claves consultadas deben ser columnas indexadas, no depender de escanear todo el JSON.
- Índices para fecha de reserva, teléfono normalizado, message ID, attempt ID, fecha de recepción, compra, email pendiente, caducidad de caché y reset de rate limit.
- Paginación por fecha y clave estable; no OFFSET creciente para mensajes.
- Mantener la semántica de campos ausentes frente a cero, false o null. `set(..., {merge:true})`, reemplazos y `update` no son equivalentes.
- La cuenta MySQL actual no tiene REFERENCES ni DROP según la configuración trabajada: las migraciones deben ser aditivas y compatibles con esos permisos, o revisarlos expresamente. No modificar las tablas históricas para reutilizarlas como almacén genérico de documentos.

## Plan de implementación

1. Inventario de producción de solo lectura: colecciones y posibles subcolecciones, conteos, reglas, índices, tipos, duplicados preexistentes y tamaños. Exportación privada verificable. Revisar procesos PM2 y cron realmente activos, además del README.
2. Preparar tablas `site_*`, `booking_*`, `bookeo_*`, `gift_*` y `whatsapp_*` en el MySQL existente, repositorios por función y pruebas. Reutilizar el pool actual con un nombre compartido para toda la aplicación, sin crear un pool por módulo. Probar con datos copiados en un entorno aislado.
3. Migrar primero precios y popup: panel por API, lectura pública y SEO desde una misma fuente, invalidación al guardar. Ahora la escritura directa de precios no invalida la caché pública ni el fetch independiente de SEO.
4. Migrar juntos estados operativos, snapshots, WhatsApp y sus streams. Importar los documentos y preservar correcciones de teléfono, revisiones, estados de entrega, intentos y trabajos pendientes. Ejecutar pruebas de concurrencia y simulaciones sin envíos reales.
5. Migrar gift cards y emails con referencias y códigos intactos. Probar confirmación repetida del mismo pago y reanudación de email pendiente sin llamar a Mercado Pago ni enviar emails durante la importación.
6. Cambiar caché, meta y rate limiting de Bookeo como unidad coordinada, con caché previamente copiada. Verificar caída del almacenamiento y concurrencia entre workers antes del corte.
7. Ejecutar el corte final por módulo con un solo almacén autoritativo de escritura. Copia inicial y delta final o pausa breve del módulo afectado; conservar webhooks entrantes de forma durable durante el corte. Evitar dos crons enviando mensajes o emails desde almacenes diferentes.
8. Comparar conteos, IDs, valores, dinero, fechas y pendientes; mantener Firestore como copia durante un período de observación. Probar restauración y rollback antes de retirar sus accesos. Si hubo escrituras posteriores al corte, volver a la copia inicial sin reconciliarlas perdería cambios.

El orden es una propuesta: no habilitar doble escritura improvisada en los efectos externos. Puede haber comparación de lecturas con un único emisor. Los módulos transaccionales deben cambiar todos sus consumidores y tareas, no solo su página del panel.

## Hosting, capacidad y mantenimiento

Se puede desarrollar y cargar copias antes de mover la web al VPS. Para el corte de la web pública, conviene que Next.js y MySQL ya estén en ese VPS y usen la red local. No se debe publicar el puerto MySQL para que el navegador o el hosting anterior lo consuman; una conexión temporal remota necesita un canal privado estable.

No se abre otra instancia de MySQL. Agregar tablas incrementa disco, índices y trabajo de consultas; no requiere cargar todas las reservas en RAM. El pool actual admite hasta tres conexiones por proceso: hay que contar los procesos PM2 y workers al definir el límite global de conexiones.

Con 1 CPU y 4 GB no puedo garantizar capacidad a partir del porcentaje agregado anterior. Ya hay MySQL instalado y varias webs: medir RAM, swap, disco, procesos, consultas lentas, latencia y conexiones con carga real antes del corte. Mantener backups fuera del VPS y verificar restauración, porque web y datos compartirán el mismo punto de fallo.

El dashboard actual lee todas las reservas normalizadas y las conserva 30 segundos en memoria por proceso (`app/lib/dashboard/loadReport.js`); el reporte vuelve a agrupar y filtrar ese conjunto en JavaScript por solicitud. Antes de acumular mucho más histórico o sumar usuarios, conviene trasladar esas agregaciones a consultas SQL por rango y/o resúmenes mensuales con invalidación controlada. Migrar Firestore no debe hacer que mensajes, precios o estados descarguen también el histórico completo del dashboard.

Las cachés y rate limits necesitan limpieza por caducidad. Los mensajes y logs requieren una retención explícita. La limpieza de estados administrativos de 24 horas no se debe aplicar al histórico del dashboard ni a gift cards.

## Criterios de aceptación

- Las 20.689 reservas históricas actuales se conservan y sus resultados agregados no cambian por el traslado de Firestore.
- Misma interfaz y mismos permisos por función; sin credenciales SQL en componentes cliente.
- Precios públicos, panel y SEO coinciden tras editar; popup se actualiza al guardar.
- Confirmaciones, fotos, recomendaciones, mensajes entrantes y emails no se reenvían por ejecutar la importación o recibir un webhook duplicado.
- Las correcciones manuales de teléfono sobreviven a nuevas sincronizaciones.
- Los estados se sincronizan entre dispositivos y procesos PM2, incluidas reconexiones.
- Se mantienen los límites y cachés de Bookeo; no hay nuevas búsquedas para reconstruir datos ni avalancha al fallar SQL.
- Backups y rollback probados; crons, workers y limpiezas apuntan al almacén autoritativo correcto.
- Se retiran tanto el SDK cliente como las lecturas administrativas y el acceso REST de SEO a Firestore cuando ya no queden consumidores. Firebase Auth continúa funcionando.

## Referencias técnicas

- [MySQL: locking reads en InnoDB](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html): bloqueo de filas dentro de transacciones.
- [Firebase Authentication para web](https://firebase.google.com/docs/auth/web/start): autenticación que puede mantenerse al migrar la persistencia.
