# Ejecución de la migración de Firestore a MySQL

Estado al 11 de noviembre de 2026: respaldos iniciales y restauraciones verificados. Precios, descuento en efectivo y popup están activos en MySQL en producción, con ediciones habilitadas y panel verificado. El cambio de tráfico se realizó mediante una segunda instancia y recargas graduales de Nginx; los demás módulos conservan su almacenamiento anterior. La instancia anterior se conserva mientras terminen sus conexiones.

## 1. Respaldos y restauración de prueba

La conexión local configurada a MySQL funciona mediante el túnel existente. La comprobación de solo lectura encontró MySQL 8.4.11, 13 tablas InnoDB y 21.316 reservas en `dashboard_bookings`. Estos valores corresponden a una base activa; no son los conteos de un respaldo.

En el VPS, desde la raíz del proyecto, ejecutar el respaldo existente:

```bash
sudo bash scripts/backup-dashboard.sh
```

El script imprime la ruta exacta del `.sql.gz` y genera un `.sha256` junto a él. Su política existente conserva aproximadamente 14 días. Verificar y restaurar en una base separada siguiendo [la guía de restauración](dashboard-production-review.md#probar-una-restauración-sin-tocar-producción). La verificación de compresión y checksum no sustituye esa prueba. Conservar una copia privada fuera del VPS, además de la cola `.data/dashboard-sync` y la configuración privada del servicio.

El usuario confirmó esta ejecución en el VPS: `/var/backups/gamehouse-dashboard/dashboard-20261111T143537-414527.sql.gz`. Ejecutó el bloque de comprobación de checksum y restauración en una base nueva `gamehouse_restore_20261111_143537` y comunicó un resultado final de **21.316 reservas**, coincidente con la comprobación inicial de la base original. Esto acredita la recuperación del dump y ese conteo; no es una comparación campo por campo de todas las tablas. No conectar la aplicación ni sus tareas a esa base de prueba.

Antes de aplicar la migración 008 se generó `/var/backups/gamehouse-dashboard/dashboard-20261111T164447-417423.sql.gz`. Después de activar SQL y reabrir las ediciones se generó `/var/backups/gamehouse-dashboard/dashboard-20261111T171847-418530.sql.gz`, que incluye las tablas nuevas. El script comprobó compresión y generó checksum en cada caso; no se realizó otra restauración de estos dos archivos.

Para Firestore, usar las credenciales locales ya configuradas:

```bash
node scripts/backup-firestore.mjs
```

El exportador consulta únicamente Firestore. Fija una fecha de lectura a partir del reloj del servidor y la utiliza en todos los listados, con paginación y subcolecciones, incluso bajo documentos padre ausentes. Guarda las respuestas REST originales para preservar IDs, tipos, enteros de 64 bits y precisión de fechas. No importa módulos de pagos, emails, WhatsApp o Bookeo.

La carpeta generada es `.env.backups/firestore-...`, ignorada por Git. Contiene datos personales y debe conservarse como archivo privado. El manifiesto se publica únicamente cuando termina el recorrido y contiene conteos y checksums. Un error o el límite de 20.000 documentos interrumpe la exportación: una carpeta sin manifiesto final no es un respaldo completo.

Ejecución completada y verificada el 11 de noviembre: **5.444 documentos**, cero padres ausentes y **17 rutas de colección**, incluidas subcolecciones; 5.479 páginas de respuesta. Instante de lectura: `2026-11-11T14:38:34.000Z` (11:38:34 de Argentina). Copia local: `.env.backups/firestore-2026-11-11T14-38-34-000Z-d0064500-690a-4f9b-8b0c-31fb1752f924`. Se verificaron checksums, tamaños, conteos, duplicados, árbol completo y cadenas de paginación. El exportador pasó 11 pruebas locales y lint.

Para verificar una copia sin usar credenciales ni conectarse a la red, reemplazar `RUTA_GENERADA` por la ruta exacta impresa al terminar:

```bash
node scripts/backup-firestore.mjs --verify RUTA_GENERADA
```

Esta copia tiene formato propio: no se importa con `gcloud firestore import`. La restauración de prueba se ejecuta únicamente contra el emulador local:

```bash
node scripts/restore-firestore.mjs RUTA_GENERADA --emulator http://127.0.0.1:8085
```

El destino es fijo: proyecto `demo-gamehouse-restore`, base `(default)`, con HTTP e IPv4 literal `127.0.0.1`. El script no carga `.env` ni credenciales y rechaza redirecciones, otros hosts y destinos que ya contienen datos. Usa el marcador fijo de administrador del emulador (`Bearer owner`), igual que el SDK servidor cuando está conectado al emulador; no es un token de Google. Las escrituras tienen precondición de documento inexistente y no hay borrados ni reanudación automática sobre una restauración parcial.

Resultado real del 11 de noviembre: **5.444 documentos restaurados y 5.444 verificados**, con cero padres ausentes. Se recorrió el destino completo y se compararon rutas, tipos y valores de todos los documentos, incluyendo subcolecciones y la detección de documentos adicionales o faltantes. Las fechas de sistema `createTime` y `updateTime` son nuevas en el destino y no se comparan con las de origen. Las referencias al proyecto de origen se remapean al proyecto de demostración; las referencias externas se conservan. En esta copia no había referencias.

La prueba usó el emulador oficial de Firestore **1.22.0** (SHA-256 `9b6498b7f62714d67f48f59b3818883cd682dbcd46b9f59511de81c97bb5166c`) y Temurin JRE **21.0.13**, descargados como herramientas portátiles en `.env.tools/firestore-restore`, sin cambiar Java del sistema. Para iniciarlo de nuevo desde PowerShell en esta computadora:

```powershell
$restoreJavaBinary = Get-ChildItem -LiteralPath .env.tools/firestore-restore/java21 -Filter java.exe -File -Recurse | Select-Object -First 1 -ExpandProperty FullName
& $restoreJavaBinary -Xms64m -Xmx512m -jar .env.tools/firestore-restore/cloud-firestore-emulator-v1.22.0.jar --host 127.0.0.1 --port 8085 --project_id demo-gamehouse-restore --single_project_mode true --single_project_mode_error true
```

Usar otra terminal para el comando de restauración. Al cerrar el emulador, se libera la copia temporal en memoria. No configurar la web ni sus workers con `FIRESTORE_EMULATOR_HOST` para esta prueba. Consultar la [documentación del emulador](https://firebase.google.com/docs/emulator-suite/connect_firestore) para preparar otro equipo; el [catálogo oficial de Firebase CLI](https://github.com/firebase/firebase-tools/blob/master/src/emulator/downloadableEmulatorInfo.json) publica URL y checksum del binario.

Las pruebas reales con datos sintéticos comprobaron int64 máximo, bytes, NaN y referencias. También detectaron que el emulador normaliza `-0` a `0` y recorta precisión inferior a microsegundos. La copia real contiene 34 valores Timestamp, todos compatibles con microsegundos, y ningún double `-0`, por lo que esos casos no afectan esta restauración. El comparador detecta esas pérdidas; no las ignora. El perfil agregado y el resultado de restauración se guardaron en `.env.audit`, fuera de Git. La herramienta de restauración pasó 11 pruebas locales adicionales.

Esta prueba acredita la recuperación de esta copia y su contenido en el emulador. No prueba los flujos de negocio, reglas, índices o rendimiento de producción, ni valida una recuperación de datos que se escriban después de la fecha de la copia.

El exportador no respalda Firebase Authentication, reglas, índices, archivos del servidor ni la cola del dashboard. Conservar reglas e índices por separado; el inventario anterior no reemplaza una copia actual. Las lecturas de Firestore pueden generar cargos según el uso del proyecto.

Referencias oficiales para la fecha de lectura y documentos padre ausentes: [listDocuments](https://docs.cloud.google.com/firestore/docs/reference/rest/v1/projects.databases.documents/list) y [listCollectionIds](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.documents/listCollectionIds). El servicio acepta fechas de lectura recientes; si la exportación supera esa ventana, debe fallar y repetirse completa, sin continuar con una fecha distinta.

## 2. Precios, descuentos y popup: SQL activo desde el 11 de noviembre de 2026

La migración nueva `database/dashboard/008_site_content.sql` crea `site_prices`, `site_discount_codes`, `site_settings` y `site_content_state`. No modifica tablas históricas ni migraciones ya aplicadas. Los IDs se guardan como bytes UTF-8 con comparación exacta, los importes como DECIMAL y `cantidad` como texto. `source_fields` conserva el documento tipado original de la importación como evidencia; no representa los valores actuales después de una edición en SQL.

`SITE_CONTENT_MYSQL_ENABLED=true` selecciona SQL para todo este módulo. Ausente, `false` o cualquier otro valor mantiene Firestore. No hay fallback a Firestore ante un error SQL. El módulo reutiliza el pool del dashboard y necesita una importación terminada: tablas vacías recién creadas no constituyen un backend listo.

El panel ahora consulta y edita precios por `/api/admin/prices`. Se valida Firebase Auth y se conserva la política de edición desplegada, separada de los permisos del popup y dashboard. Las reglas vigentes se volvieron a leer y coincidieron con el inventario previo; la comprobación privada está en `.env.audit/site-content-rules-verification.json`. La visibilidad de botones del panel no se usa como autorización. El descuento se importa y consulta; no había ni se agregó un editor visual de descuentos.

La web pública, el checkout y el SEO usan la misma lectura de precios. El SEO dejó de consultar Firestore por REST y genera las ofertas por solicitud. Los DECIMAL se convierten explícitamente a números y los consumidores comparten el parser; los totales se calculan en centavos para evitar multiplicar `35000.00` por cien o introducir residuos al multiplicar precios con decimales.

Cada edición SQL incrementa una revisión en la misma transacción que los datos. Todos los procesos consultan esa revisión antes de reutilizar la caché, cuya clave incluye backend y revisión. `/api/prices` y su cliente usan `no-store` para la caché HTTP; se conserva la caché interna. Al desplegar, purgar cualquier copia previa de `/api/prices` en el CDN/proxy, cuyo TTL anterior era de 12 horas más SWR. No se verificó la configuración remota del proxy.

### Importar y comprobar sin activar producción

La importación valida primero la copia completa, prepara todos los datos y conserva sus campos originales. Dentro de una transacción exige destino vacío, inserta, compara todos los registros y publica el estado de listo solo al final. Un fallo revierte datos y estado. No ejecuta flujos de negocio ni consulta servicios externos.

```bash
# Solo validar la copia, sin conectarse a SQL:
node scripts/import-site-content.mjs RUTA_GENERADA

# Solo en la base de prueba separada, crear las cuatro tablas e importar:
node scripts/import-site-content.mjs RUTA_GENERADA --database gamehouse_site_content_test --prepare-test --apply

# Comparar todos los campos sin importar ni sobrescribir:
node scripts/import-site-content.mjs RUTA_GENERADA --database gamehouse_site_content_test --verify-only

# Probar edición, concurrencia y recuperación de los valores de prueba:
node scripts/verify-site-content-mysql.mjs RUTA_GENERADA
```

La base de prueba se creó en el VPS y se dieron al usuario existente permisos únicamente sobre ella. Resultado real: **5 precios, 1 descuento y 1 configuración del popup importados y verificados**. También se comprobaron dos escritores concurrentes, aumento de revisión, rollback de actualización inexistente, coincidencia exacta del código de descuento (incluidos espacios finales) y persistencia del popup. Los datos modificados por la prueba se restituyeron y compararon nuevamente con la copia.

Se compiló Next.js 16.3.6 en modo producción. Después se inició localmente con `MYSQL_DATABASE=gamehouse_site_content_test` y `SITE_CONTENT_MYSQL_ENABLED=true`; no se cambió `.env.local`. Se verificaron los precios por HTTP antes y después de editar en SQL, los importes resultantes del JSON-LD de una sala, la actualización de `/api/popup` y la denegación sin sesión en `/api/admin/prices`. El servidor de prueba se cerró al finalizar.

Para repetir esa comprobación, con el servidor local apuntando expresamente a la base de prueba:

```bash
node scripts/verify-site-content-mysql.mjs RUTA_GENERADA --http http://127.0.0.1:3107
```

Las pruebas de checkout usan un proveedor simulado: no se generaron cobros ni comunicaciones reales. La suite completa pasó **150 tests** y el lint de los archivos afectados pasó. El resultado agregado está en `.env.audit/site-content-sql-verification.json`. Al finalizar se comprobó `firestore` como backend configurado y cero tablas de este módulo en `gamehouse_dashboard`.

### Despliegue inicial con Firestore activo

La web del VPS está administrada por PM2 como `game-house`, en una única instancia `fork`. Antes del corte a SQL, desplegar el código manteniendo ambas variables del módulo en `false`. Los procesos programados del dashboard no requieren cambios para esta publicación.

`NEXT_BUILD_DIRECTORY` permite compilar en una carpeta nueva sin reemplazar el build que sirve el proceso activo. El mismo valor debe usarse al compilar y al reiniciar; `pm2 save` conserva la configuración. Las carpetas `.next-release-*` están excluidas de Git. No reutilizar una carpeta que esté siendo servida ni eliminar la compilación anterior antes de verificar el despliegue.

El primer intento con Turbopack en el VPS fue terminado por el OOM killer después de compilar: el proceso estaba usando aproximadamente 1,9 GB de RAM y el servidor tenía unos 2 GB disponibles, sin swap. El reinicio posterior no se ejecutó y se comprobó que la web anterior seguía online.

Para este VPS se preparó `npm run build:vps`: usa Webpack, un compilador por proceso y optimizaciones de memoria, con un límite de 1024 MB para la generación vieja del heap de Node y un worker para recolectar páginas. Esto no es un límite de RAM total: las asignaciones nativas y otros procesos también consumen memoria. El comando exige una carpeta `.next-release-*` nueva para evitar reemplazar un build activo. No modifica swap ni la memoria de MySQL.

La variante Webpack compiló correctamente en la prueba local y se verificó su arranque y la integración HTTP/SQL con la base de prueba. También compiló y arrancó correctamente en el VPS. Las opciones utilizadas están descritas en la [guía oficial de memoria de Next.js](https://nextjs.org/docs/app/guides/memory-usage).

Después de actualizar el repositorio al commit publicado, este bloque Bash compila y reinicia solo si termina correctamente:

```bash
release_dir=".next-release-$(git rev-parse --short HEAD)-$(date -u +%Y%m%dT%H%M%S)"
test ! -e "$release_dir" && NEXT_BUILD_DIRECTORY="$release_dir" SITE_CONTENT_MYSQL_ENABLED=false SITE_CONTENT_WRITES_PAUSED=false npm run build:vps && NEXT_BUILD_DIRECTORY="$release_dir" NEXT_LOW_MEMORY_BUILD=true SITE_CONTENT_MYSQL_ENABLED=false SITE_CONTENT_WRITES_PAUSED=false MYSQL_DATABASE=gamehouse_dashboard pm2 restart game-house --update-env && pm2 save
```

La compilación anterior permanece disponible. El reinicio de una instancia `fork` puede producir una interrupción del servicio; no se garantiza un despliegue sin cortes. Este paso no ejecuta `db:migrate`, no importa datos en producción ni publica reglas de Firestore. Comprobar el panel y las APIs públicas antes de continuar.

### Corte de este módulo, todavía pendiente

1. Desplegar el código nuevo con SQL apagado y comprobar acceso al panel con las cuentas existentes. Todos los procesos deben usar esta versión antes del corte.
2. Impedir escrituras desde pestañas antiguas que aún usan el SDK de Firestore: preparar y publicar una modificación limitada de las reglas de `precios` y `codigos_descuentos`, conservando las demás reglas. La API nueva usa Admin y valida sus propios permisos. Esta publicación todavía no se hizo.
3. Activar `SITE_CONTENT_WRITES_PAUSED=true` en todos los procesos y esperar a que se terminen las peticiones anteriores. Precios y popup rechazan ediciones con un aviso temporal; las lecturas, reservas y webhooks de otros módulos siguen funcionando. Esta pausa está implementada y probada, pero no activada.
4. Tomar una copia final de las tres colecciones con las escrituras pausadas y comprobar cambios respecto de la copia inicial. Revalidar reglas, respaldos y acceso a MySQL antes de modificar producción.
5. Aplicar la migración aditiva mediante `npm run db:migrate`. Importar la copia final en las tablas vacías con `node scripts/import-site-content.mjs RUTA_FINAL --database gamehouse_dashboard --apply` y verificar con `--verify-only`. El importador rechaza sobrescribir un destino con datos: si hubiera una preparación anterior, detenerse y revisar, no borrar tablas automáticamente.
6. Con la pausa aún activa, configurar `SITE_CONTENT_MYSQL_ENABLED=true` en todos los procesos, reiniciarlos y comprobar precios, checkout, popup y SEO, además de purgar la caché HTTP previa. Recién entonces desactivar `SITE_CONTENT_WRITES_PAUSED` para admitir ediciones.

No activar SQL solo cambiando la variable antes de importar. Después del corte, las ediciones deben pasar por los repositorios/API que incrementan la revisión; una edición SQL manual sin esa revisión puede dejar cachés antiguas. Si hubiera que volver a Firestore después de admitir escrituras SQL, reconciliar esas escrituras actuales, no usar `source_fields` como si fuera una copia al día. También invalidar la caché persistente de Next.js en todos los procesos y revisar las reglas antes de reanudar escrituras en Firestore; reiniciar un proceso no garantiza borrar esa caché. Los helpers siguientes automatizan las fases de Nginx; no automatizan la reconciliación de escrituras posteriores.

### Corte con segunda instancia y recarga de Nginx

El VPS confirmó el build `f4df43b` en `.next-release-f4df43b-20261111T161247`, con Firestore activo y edición habilitada. Nginx apunta a `127.0.0.1:3000`. La siguiente operación evita reiniciar ese proceso mientras atiende tráfico. No requiere otra compilación.

Preparar primero, sin pausar nada:

```bash
node scripts/site-content-green.mjs start-firestore
sudo node scripts/site-content-nginx.mjs prepare
```

La segunda instancia PM2 se llama `game-house-green`, escucha únicamente en `127.0.0.1:3001` y utiliza el mismo build. Hereda el entorno operativo de `game-house`; durante esta prueba usa Firestore con sus propias ediciones deshabilitadas. Se comparan precios y popup con el proceso público. `prepare` guarda originales y propuestas bajo `/var/backups/gamehouse-site-cutover/`, sin aplicar cambios. El plan privado vive en `.env.audit/site-content-nginx-plan.json`. Los comandos rechazan configuración inesperada o cambios respecto del plan.

Después de comprobar el respaldo de MySQL, las migraciones anteriores y la segunda instancia, iniciar la pausa autorizada:

```bash
sudo node scripts/site-content-nginx.mjs pause
```

Este paso instala un `map` temporal y una condición de retorno exclusivamente para los PUT de `/api/admin/prices` y `/api/admin/popup`. Valida con `nginx -t` antes de recargar y prueba la denegación por HTTPS local con SNI. Mantiene las ubicaciones, headers, streaming, TLS, reservas, pagos y lecturas. Como el proceso anterior escucha en todas las interfaces y UFW está inactivo, agrega únicamente una regla INPUT para rechazar conexiones externas al puerto 3000, tanto IPv4 como IPv6, conservando loopback. No activa UFW ni cambia políticas, SSH ni puertos 80/443. Estas reglas son temporales hasta retirar el proceso antiguo y no se guardan como configuración global del firewall.

También bloquear las escrituras del SDK antiguo en las colecciones `precios` y `codigos_descuentos`, manteniendo sus lecturas y el resto de las reglas. `node scripts/site-content-rules.mjs prepare` lee las reglas actuales y guarda la propuesta privada; no la publica. La propuesta cambia exactamente las dos condiciones de escritura `isAdmin()` a `false`. El helper comprueba hashes, versión original y versión publicada. No modifica permisos IAM. Si el propietario publica esos dos cambios desde la consola de Firebase, `node scripts/site-content-rules.mjs adopt` comprueba que la versión desplegada coincide exactamente. `status` permite consultar el estado sin publicar. La operación `restore` requiere la versión congelada conocida y solo debe usarse antes de admitir ediciones SQL o después de reconciliarlas.

La credencial disponible devolvió `PERMISSION_DENIED` para `firebaserules.rulesets.test`. Como alternativa, se probaron las reglas originales y propuestas en el emulador oficial aislado: **160 comprobaciones**, incluyendo usuarios anónimos, administradores, staff y otras cuentas, sobre precios, descuentos, gift cards, estados de reservas y configuración. La propuesta no cambió los permisos de las otras colecciones. El script `scripts/verify-site-rules-emulator.mjs` usa únicamente `127.0.0.1:8086`, el proyecto `demo-gamehouse-restore` y tokens simulados; no carga credenciales ni variables de producción. Requiere un emulador vacío y valida ambos conjuntos de reglas.

Esperar la propagación de las reglas y el drenaje de escrituras en curso antes de tomar la copia final. Firebase documenta hasta un minuto para nuevas consultas y hasta diez minutos para listeners activos. No pausar reservas ni pagos durante esa espera. Una copia acotada reduce el tiempo de captura:

```bash
node scripts/backup-firestore.mjs --collections precios,codigos_descuentos,site-settings
```

Estas copias llevan manifiesto versión 2 con alcance explícito. Conservan los JSON originales y recorren todas las subcolecciones del alcance indicado. La verificación no presenta una copia parcial como respaldo de toda la base. El importador exige las tres colecciones del módulo si recibe una copia acotada. La prueba real previa a la pausa capturó y verificó siete documentos en once páginas. Conservar también el respaldo completo previamente restaurado.

Aplicar la migración aditiva 008 y hacer la importación final en `gamehouse_dashboard`, sin ejecutar las pruebas que editan la base de prueba sobre producción. Verificar todos los campos y que el origen permanece igual al final de la captura. Entonces, mientras Nginx sigue apuntando al proceso anterior:

```bash
node scripts/site-content-green.mjs start-sql
node scripts/site-content-green.mjs status
sudo node scripts/site-content-nginx.mjs switch
```

`start-sql` reinicia únicamente la segunda instancia aislada; exige que el plan siga en `paused-blue`. Cambia sus flags a SQL activo y edición habilitada internamente. El gate externo continúa cerrado. `switch` exige SQL listo y datos públicos iguales; cambia solamente el destino del proxy de 3000 a 3001 y recarga Nginx de forma gradual. El proceso anterior permanece disponible para solicitudes y streams en curso. No se detienen workers ni se ejecutan reservas, cobros o envíos de prueba.

Después de comprobar APIs, SEO y panel por el dominio público:

```bash
sudo node scripts/site-content-nginx.mjs resume
pm2 save
```

`resume` elimina el gate temporal con otra recarga de Nginx, sin reiniciar el servidor SQL. Comprueba que los PUT sin sesión vuelven a devolver 401. Al drenar todos los workers antiguos de Nginx, retirar el proceso anterior y volver a guardar PM2. No detenerlo mientras conserve solicitudes o streams en curso. Revisar que solo la instancia elegida vuelva a arrancar al reiniciar el VPS.

Si algo falla antes de `resume`, `sudo node scripts/site-content-nginx.mjs rollback` restaura el proxy original sin reiniciar Next; revisar/restaurar también las reglas antes de reanudar ediciones en Firestore. El helper rechaza rollback después de habilitar ediciones SQL: los cambios posteriores requieren reconciliación. `status` verifica que los archivos siguen coincidiendo con el plan. Ante error de validación se restauran los archivos previos; ante fallo de recuperación se informa explícitamente para intervención. Un fallo de prueba HTTP deja registrada la fase aplicada y conserva el gate cerrado mientras corresponda.

Resultado real del corte: la migración 008 se aplicó después de confirmar un respaldo MySQL nuevo. Se importaron y compararon los siete documentos finales con destino vacío. Una segunda copia de Firestore comprobó que no hubo cambios tardíos, incluyendo los campos y las fechas de los documentos. El propietario publicó las dos restricciones de escritura y el helper verificó coincidencia exacta. La segunda instancia pasó a SQL, Nginx cambió de destino mediante recarga y se reabrieron las ediciones. Se verificaron por el dominio público precios, descuento, popup y ofertas del JSON-LD contra MySQL; los GET públicos devolvieron 200 y los PUT sin sesión volvieron a 401. El usuario confirmó que la lista administrativa de precios carga correctamente. La revisión inicial SQL quedó en 2. Reservas, pagos y los demás módulos siguen usando sus implementaciones anteriores.

Se detectó un falso error en la primera comprobación del gate: el chequeo adicional de HTTP/puerto 80 no representaba el virtual host HTTPS. Las pruebas directas por TLS/SNI confirmaron los PUT 503 y los GET 200. Se corrigió el helper para usar solamente el virtual host HTTPS y las fases siguientes terminaron con esa verificación.

### Retirar la instancia anterior cuando terminen las conexiones

Tras reabrir las ediciones seguía vivo un worker antiguo de Nginx con conexiones pendientes. No forzar su cierre ni reiniciar la instancia Firestore para liberarlo. El helper de drenaje puede esperar en segundo plano:

```bash
sudo node scripts/site-content-drain.mjs arm
node scripts/site-content-drain.mjs status
```

`arm` verifica que Nginx apunta a SQL, que la instancia SQL está online y que sus APIs responden. Guarda la identidad del proceso anterior (id, PID y fecha de arranque) y los PIDs/tiempos de inicio de los workers antiguos, para detectar reinicios o reutilización de PIDs. Conserva la definición anterior de PM2 en el respaldo privado de Nginx, con permisos 0600. Inicia `game-house-drain` en PM2, sin reiniciar los servidores ni guardar todavía un nuevo dump de PM2.

El monitor consulta cada diez segundos. Solo retira `game-house` cuando desaparecieron aquellos workers y no existen conexiones al puerto 3000 durante un minuto completo. Antes de hacerlo vuelve a comprobar configuración, identidad del proceso e instancia SQL. Después guarda PM2, conservando la instancia `game-house-green` y las compilaciones. Si cambian la configuración o los procesos, se detiene para revisión en vez de intervenir sobre un proceso distinto. Puede permanecer esperando mientras un stream siga abierto; no aplica un tiempo límite que corte conexiones. Si el VPS reinicia antes de terminar esa espera, revisar el estado y rearmar el monitor: aún permanece el dump anterior que conservaba ambos procesos.

El estado privado queda en `.env.audit/site-content-blue-drain.json`; `retired` y `pm2Saved: true` confirman el retiro. La copia de Firestore y sus datos originales se conservan. La suite del proyecto pasó 160 tests después de incorporar los guards del retiro; las 160 comprobaciones de reglas del emulador son una validación separada.

El usuario confirmó el monitor online como proceso PM2 4, con estado `waiting` por el worker 216035. La instancia SQL activa es PM2 3 (`game-house-green`); la anterior sigue online como PM2 0 hasta completar el drenaje. No dar por confirmado el retiro mientras el monitor siga esperando.

Referencias: [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting), [propagación de reglas](https://firebase.google.com/docs/firestore/security/get-started), [pruebas con emulador](https://firebase.google.com/docs/firestore/security/test-rules-emulator).

## 3. Migrar los módulos transaccionales

La preparación está descrita en [el plan de estados de reservas y WhatsApp](booking-state-mysql-plan.md): API autenticada conservando Firestore, registro transaccional de cambios del servidor y aplicador SQL probado en `gamehouse_booking_state_test`. Pasó 194 tests, build y verificaciones reales del SDK y MySQL; se copiaron y compararon 4.137 documentos del respaldo inicial. Sigue sin desplegar y con captura apagada por defecto. Faltan la cobertura de clientes/procesos antiguos, el consumo en vivo, los repositorios y lecturas de la aplicación y la coordinación del corte sin pausar reservas o pagos.

1. Estados de reservas, snapshots, WhatsApp y sus streams: conservar teléfonos corregidos, intentos, entregas, revisiones y deduplicación. También preservar los chats encontrados en producción aunque no tengan consumidores actuales.
2. Gift cards y emails: mantener IDs y códigos originales, unicidad y trabajos pendientes; probar pagos/webhooks repetidos sin envíos reales.
3. Caché, invalidación y rate limits de Bookeo como un conjunto: copiar entradas utilizables y conservar bloqueos de refresco y coordinación entre procesos. No reconstruir datos consultando Bookeo.

Las transacciones SQL deben reclamar un trabajo antes de ejecutar efectos externos, sin mantener el bloqueo durante llamadas a proveedores. Probar concurrencia, fallos del almacenamiento y reconexiones de streams entre procesos.

## 4. Corte por módulo

Antes del corte, verificar las tareas PM2/cron activas, las reglas vigentes y los respaldos restaurados. Definir una breve pausa de escrituras del módulo o un mecanismo de captura de cambios, incluyendo webhooks entrantes. Obtener el delta final, comparar IDs, conteos, valores y pendientes, y activar un único almacenamiento de escritura y un único emisor de mensajes/emails.

Conservar Firestore durante la observación. Documentar cómo recuperar las escrituras posteriores al corte antes de volver a un almacenamiento anterior: revertir Git o restaurar solo la copia inicial no recupera esos cambios.
