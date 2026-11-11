# Migración completa de Firestore a MySQL

Estado de esta preparación: el código está implementado y probado localmente. En producción solamente precios, descuento y popup usan SQL. Este documento no acredita un corte del resto de los datos.

## Datos y compatibilidad

La migración incluye las once colecciones restantes y todas sus subcolecciones: caché y límites de Bookeo, snapshots de reservas, estados administrativos, gift cards, confirmaciones y fotos de WhatsApp, respuestas automáticas y chats históricos. Conserva IDs, campos, enteros de 64 bits, timestamps y metadatos de creación/actualización. Las tablas `app_data_documents` y `app_data_fields` guardan los campos con sus tipos y los índices utilizados por las consultas de la aplicación. Las transacciones, los índices y el historial se confirman juntos en InnoDB. Las tablas SQL existentes de precios y popup conservan su autoridad; no se reimporta su copia antigua de Firestore.

`getAdminDb()` selecciona `DOCUMENT_STORE_BACKEND=firestore|bridge|mysql`. El valor predeterminado conserva Firestore. `mysql` utiliza solamente MySQL para estos datos; Firebase Authentication sigue verificando las sesiones. Los dos modos nuevos requieren `SITE_CONTENT_MYSQL_ENABLED=true`. Un SQL sin importar o sin habilitar su autoridad devuelve un error, nunca una base vacía o una escritura de respaldo a Firestore.

El panel nuevo utiliza APIs autenticadas para leer estados y gift cards, guardar estados y eliminar gift cards. No inicializa Firestore en el navegador. Las APIs conservan las políticas de acceso previas, incluida la diferencia entre permisos de lectura y eliminación de gift cards. Las conexiones de actualización se renuevan a los 55 segundos para permitir el drenaje de versiones anteriores.

## Captura durante el servicio

El modo `bridge` consulta `data-migration-control/state` dentro de cada transacción de escritura. Mientras su autoridad sea `firestore`, guarda la operación de negocio y un registro completo de sus imágenes finales en el mismo commit. Incluye escrituras individuales, lotes, limpieza y transacciones de todos los módulos. Los registros se comprimen y dividen en documentos menores al límite de Firestore. Los cambios con timestamps de servidor se resuelven con el timestamp efectivamente guardado en el encabezado. La versión de orden es el `createTime` del registro, con nanosegundos, que también identifica el commit de los datos.

La réplica lee los pendientes a un único instante fijo, valida los fragmentos y sus hashes, los ordena y aplica cada grupo junto con un comprobante de deduplicación en SQL. Solo confirma los pendientes en Firestore después del commit SQL y cuando el destino es explícitamente producción. Una base de prueba nunca consume la cola real. Repetir un registro es seguro; un ID reutilizado con otro contenido o una operación nueva fuera de orden detiene la réplica.

Los escritores de versiones anteriores y los navegadores con SDK antiguo todavía no quedan cubiertos por este puente. Antes de la copia definitiva hay que dirigir el tráfico a la versión compatible, recargar los paneles, drenar los procesos anteriores y bloquear las escrituras directas antiguas con reglas. No cambiar la autoridad mientras quede alguno de esos escritores.

## Despliegue compatible, antes del corte

En el VPS, desde `/var/www/gamehouseba`, `node scripts/application-release.mjs prepare` compila en una carpeta nueva con el modo de memoria reducida, crea el marcador de autoridad con valor `firestore`, respalda Nginx y arranca `game-house-data` en `127.0.0.1:3002`. Compara precios/popup contra la instancia actual, comprueba una página de sala y verifica que las APIs administrativas rechacen peticiones sin sesión. No cambia el tráfico ni reinicia procesos existentes. Si falla la compilación, no arranca la instancia.

Si RAM disponible más swap libre no llega a 2,5 GB, la preparación reserva un archivo de swap temporal de 4 GiB, solo con root y al menos 6 GiB libres en disco. No cambia fstab. Al terminar el build lo retira si hay memoria para hacerlo; si no, lo conserva activo y registra su ruta en `.env.audit/application-build-swap.json`. Esto atiende el OOM ocurrido durante la compilación anterior y evita detener la web para liberar memoria.

`node scripts/application-release.mjs status` muestra únicamente los campos de estado. `node scripts/application-release.mjs check` repite las comprobaciones internas. Cuando se haya comprobado la nueva versión, `sudo node scripts/application-release.mjs switch` cambia solamente el upstream conocido de `3001` a `3002`, valida y recarga Nginx gradualmente. Conserva los procesos anteriores y la autoridad Firestore del resto de los datos. Guarda PM2 después del cambio. No ejecutar los helpers antiguos de precios para revertir este despliegue: sus planes contienen el upstream anterior.

El monitor anterior `game-house-drain` está ligado al hash de Nginx del primer módulo. Al cambiar esa configuración deja de retirar procesos automáticamente; hay que coordinar el drenaje de todas las instancias antiguas antes del corte completo. No terminar reservas, pagos o envíos en curso para retirar un proceso.

## Copia y verificación pendientes de producción

Después de cubrir y cercar todos los escritores antiguos:

1. Generar un respaldo nuevo de MySQL y un respaldo de Firestore limitado a las once colecciones de `APPLICATION_ROOTS`, con sus subcolecciones y un instante fijo.
2. Aplicar la migración aditiva `009_application_data.sql` con el mecanismo de migraciones existente. `node scripts/application-data.mjs import RUTA --production` verifica todos los hashes, importa únicamente en tablas vacías, comprueba cada campo y metadata y deja `authority_ready=0`. Sin `--production`, el destino está restringido a `gamehouse_booking_state_test`.
3. `node scripts/application-data.mjs replay --production` procesa y confirma el registro. `node scripts/application-data.mjs verify --production` lo aplica hasta un instante fijo y compara todos los documentos de SQL con Firestore a ese mismo instante, incluidos los descendientes registrados. Guarda un informe privado en `.env.audit/application-replica-verification.json`.
4. `node scripts/application-data.mjs preflight --production` comprueba instancias retiradas, conexiones, reglas efectivas, propagación, antigüedad de la copia y respaldo MySQL posterior a la importación con gzip/hash válidos. `handoff --production` repite esas condiciones, cerca las transacciones nativas, aplica la última cola y compara todos los documentos antes de habilitar SQL. Guarda un comprobante SQL en la misma transacción que cambia `authority_ready`. El puente espera durante ese intervalo y después dirige las operaciones a SQL; si se cancela el cerco antes de habilitar SQL, vuelve a Firestore. Este intervalo puede agregar latencia. Un resultado incierto del commit SQL mantiene el cerco hasta comprobar la autoridad: nunca vuelve a Firestore a ciegas. El corte de producción todavía no se ejecutó.
5. Comprobar panel, pagos, reservas, correcciones de teléfono, WhatsApp y tareas programadas. Después desplegar `DOCUMENT_STORE_BACKEND=mysql` y persistir también esa variable en el entorno de las tareas de mantenimiento, para eliminar la dependencia del marcador de Firestore. Respaldar MySQL nuevamente.

Después de la primera escritura SQL no se puede volver a Firestore solamente cambiando un flag: primero hay que reconciliar las escrituras nuevas. Conservar los respaldos, el historial SQL y los registros de captura.

## Preparación automática posterior al despliegue compatible

El 11/11/2026 a las 20:06:47 UTC se publicaron y leyeron de vuelta las reglas `database/firestore-client-locked.rules`, después de que el usuario confirmara el panel nuevo. La copia privada de las reglas anteriores y el identificador de la publicación están en `.env.audit/application-rules-before-*.json`. Las APIs del servidor continúan con IAM; los navegadores antiguos quedan sin acceso directo. `scripts/application-client-rules.mjs status` comprueba el contenido efectivo y el marcador de tiempo del servidor.

`node scripts/application-legacy-drain.mjs arm` conserva las definiciones PM2 antiguas y persiste `DOCUMENT_STORE_BACKEND=bridge` en `.env.production` para las tareas de mantenimiento. Su monitor espera a que terminen todos los workers antiguos de Nginx y a que no haya conexiones a 3000/3001 durante un minuto. Solo entonces retira `game-house` y `game-house-green`, guarda PM2 y marca `retired`. No reinicia la instancia pública ni fuerza el cierre de conexiones.

`node scripts/application-copy.mjs arm` programa la copia en segundo plano. Espera el retiro anterior y diez minutos desde la confirmación de las reglas: [Firebase documenta hasta diez minutos de propagación para listeners activos](https://firebase.google.com/docs/firestore/security/get-started). La web sigue atendiendo durante esa espera. Después respalda MySQL, aplica las migraciones aditivas, exporta las once colecciones a un instante fijo, importa en SQL vacío, procesa la cola, compara cada campo y metadata y genera otro respaldo MySQL. Solo confirma la cola después de verificar SQL. Termina con `phase=ready` y autoridad Firestore; no ejecuta el corte. Los comandos `status` de ambos helpers muestran su avance sin exponer entornos o datos personales. Un error deja la autoridad y el proceso público funcionando como estaban.

## Evidencia local

`scripts/verify-application-sql.mjs` valida los 5.437 documentos del respaldo histórico en la base separada, consultas indexadas y cursores, diez transacciones concurrentes, rollback, precondiciones de limpieza, notificaciones entre conexiones y confirmaciones duplicadas de pagos. Mercado Pago, correos, Meta y Bookeo se simulan; no se envían pagos, mensajes ni correos reales.

`scripts/verify-application-bridge.mjs` usa exclusivamente el emulador `demo-gamehouse-journal` en `127.0.0.1:8087` y tablas con prefijo `app_data_bridge_test_` en la base de prueba. Verifica imágenes completas, enteros exactos, subcolecciones, timestamps, eliminaciones, concurrencia, rollback de origen/registro, rollback de SQL/índices/comprobante, deduplicación, comparación integral y una operación que espera el cerco y termina en SQL sin escribir Firestore. Limpia solamente sus tablas reservadas con DELETE; no requiere permiso DROP. Los informes privados no se incluyen en Git.
