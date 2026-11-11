# Ejecución de la migración de Firestore a MySQL

Estado al 11 de noviembre de 2026: copias iniciales y restauraciones verificadas; primer módulo implementado y probado con MySQL. La activación sigue apagada y no se ejecutó la migración SQL en la base de producción.

## 1. Respaldos y restauración de prueba

La conexión local configurada a MySQL funciona mediante el túnel existente. La comprobación de solo lectura encontró MySQL 8.4.11, 13 tablas InnoDB y 21.316 reservas en `dashboard_bookings`. Estos valores corresponden a una base activa; no son los conteos de un respaldo.

En el VPS, desde la raíz del proyecto, ejecutar el respaldo existente:

```bash
sudo bash scripts/backup-dashboard.sh
```

El script imprime la ruta exacta del `.sql.gz` y genera un `.sha256` junto a él. Su política existente conserva aproximadamente 14 días. Verificar y restaurar en una base separada siguiendo [la guía de restauración](dashboard-production-review.md#probar-una-restauración-sin-tocar-producción). La verificación de compresión y checksum no sustituye esa prueba. Conservar una copia privada fuera del VPS, además de la cola `.data/dashboard-sync` y la configuración privada del servicio.

El usuario confirmó esta ejecución en el VPS: `/var/backups/gamehouse-dashboard/dashboard-20261111T143537-414527.sql.gz`. Ejecutó el bloque de comprobación de checksum y restauración en una base nueva `gamehouse_restore_20261111_143537` y comunicó un resultado final de **21.316 reservas**, coincidente con la comprobación inicial de la base original. Esto acredita la recuperación del dump y ese conteo; no es una comparación campo por campo de todas las tablas. No conectar la aplicación ni sus tareas a esa base de prueba.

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

## 2. Precios, descuentos y popup: implementado, pendiente de activar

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

La variante Webpack compiló correctamente en la prueba local y se verificó su arranque y la integración HTTP/SQL con la base de prueba. Las opciones utilizadas están descritas en la [guía oficial de memoria de Next.js](https://nextjs.org/docs/app/guides/memory-usage). El resultado en el VPS todavía requiere comprobación.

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

No activar SQL solo cambiando la variable antes de importar. Después del corte, las ediciones deben pasar por los repositorios/API que incrementan la revisión; una edición SQL manual sin esa revisión puede dejar cachés antiguas. Si hubiera que volver a Firestore después de admitir escrituras SQL, reconciliar esas escrituras actuales, no usar `source_fields` como si fuera una copia al día. También invalidar la caché persistente de Next.js en todos los procesos y revisar las reglas antes de reanudar escrituras en Firestore; reiniciar un proceso no garantiza borrar esa caché. No se automatizó este corte ni su reversión.

## 3. Migrar los módulos transaccionales

1. Estados de reservas, snapshots, WhatsApp y sus streams: conservar teléfonos corregidos, intentos, entregas, revisiones y deduplicación. También preservar los chats encontrados en producción aunque no tengan consumidores actuales.
2. Gift cards y emails: mantener IDs y códigos originales, unicidad y trabajos pendientes; probar pagos/webhooks repetidos sin envíos reales.
3. Caché, invalidación y rate limits de Bookeo como un conjunto: copiar entradas utilizables y conservar bloqueos de refresco y coordinación entre procesos. No reconstruir datos consultando Bookeo.

Las transacciones SQL deben reclamar un trabajo antes de ejecutar efectos externos, sin mantener el bloqueo durante llamadas a proveedores. Probar concurrencia, fallos del almacenamiento y reconexiones de streams entre procesos.

## 4. Corte por módulo

Antes del corte, verificar las tareas PM2/cron activas, las reglas vigentes y los respaldos restaurados. Definir una breve pausa de escrituras del módulo o un mecanismo de captura de cambios, incluyendo webhooks entrantes. Obtener el delta final, comparar IDs, conteos, valores y pendientes, y activar un único almacenamiento de escritura y un único emisor de mensajes/emails.

Conservar Firestore durante la observación. Documentar cómo recuperar las escrituras posteriores al corte antes de volver a un almacenamiento anterior: revertir Git o restaurar solo la copia inicial no recupera esos cambios.
