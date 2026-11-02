# Verificación de Firestore para migración a MySQL

Fecha: 29 de octubre de 2026. Proyecto consultado: `game-house-5c6ee`, base `(default)`.

Se accedió al servicio real con las credenciales locales de Firebase Admin. Se leyeron documentos, metadatos, reglas e índices; no se escribieron datos ni se ejecutaron flujos de Bookeo, Meta, Mercado Pago o SMTP. Los conteos corresponden al recorrido de una base activa, no a una instantánea transaccional ni a un respaldo.

## Inventario observado

| Colección | Documentos |
|---|---:|
| bookeo-api-cache | 39 |
| bookeo-api-cache-meta | 1 |
| bookeo-api-rate-limits | 165 |
| bookeo-booking-snapshots | 1.621 |
| codigos_descuentos | 1 |
| gift-cards | 12 |
| precios | 5 |
| reservas-admin-status | 17 |
| site-settings | 1 |
| whatsapp-automated-replies | 10 |
| whatsapp-booking-confirmations | 927 |
| whatsapp-booking-photos | 658 |
| whatsapp-chat-meta | 1 |
| whatsapp-chats | 3 |

Además se encontraron tres subcolecciones bajo documentos de `whatsapp-chats`, con un documento cada una. Total leído: **3.464 documentos**, aproximadamente **2,42 MB de JSON**, excluyendo índices y sobrecarga del formato Firestore. El documento mayor observado ocupa aproximadamente 102 KB de JSON, en la caché de Bookeo. Estos tamaños no equivalen a disco SQL ni al tamaño facturado por Firestore.

El análisis anterior omitía `codigos_descuentos`, `whatsapp-chat-meta` y `whatsapp-chats` con sus subcolecciones. No se encontraron referencias a esos nombres en el código de aplicación revisado; deben conservarse hasta conocer su propietario y uso externo. El alcance no puede limitarse a las once colecciones detectadas previamente en código.

## Datos y compatibilidad

- Se recorrieron todos los documentos contados en las colecciones descubiertas; no se alcanzó el límite de seguridad de 20.000 lecturas de documentos del script.
- Las 12 gift cards tienen código, importe numérico no negativo y fechas Firestore Timestamp. No hay códigos repetidos. Ambas marcas de email enviado están en `true` en las 12. Esto comprueba marcas persistidas, no entrega efectiva del correo.
- Ninguna de las 12 gift cards contiene `paymentId` o `payment_id`. El código actual usa `external_reference` o `payment-<id>` como ID del documento. La migración debe preservar los IDs originales; no puede dar por existente una columna histórica con el ID de Mercado Pago.
- No se detectaron repeticiones de los `messageId` no vacíos dentro de cada colección revisada de confirmaciones, fotos y respuestas automáticas. Tampoco de `attemptId` en fotos. No se certificó unicidad global entre colecciones ni dentro de objetos anidados.
- `reservas-admin-status.updatedAt` mezcla 13 números compatibles con milisegundos Unix y cuatro Timestamp. Requiere conversión por tipo, sin interpretar todos los valores como segundos o cadenas.
- `startTime` y `eventTimestamp` de los 1.621 snapshots son cadenas. Las fechas de gift cards son Timestamp. `sentAt` de confirmaciones tiene 905 números, 13 valores nulos y nueve documentos sin el campo. Deben mantenerse las diferencias entre ausencia, nulo y valor válido.
- El perfil de tipos recorre campos del primer nivel. No constituye validación semántica completa de fechas, teléfonos, campos anidados ni referencias entre reservas.

## Reglas desplegadas

Se obtuvo la versión activa mediante la API de Firebase Rules; la publicación informa actualización del 28 de julio de 2026.

| Recurso | Lectura desde SDK cliente | Escritura desde SDK cliente |
|---|---|---|
| precios | Pública | Administrador |
| gift-cards | Administrador | Borrado por administrador; creación y actualización denegadas |
| codigos_descuentos | Pública | Administrador |
| reservas-admin-status | Cualquier usuario autenticado | Cualquier usuario autenticado |
| Resto | Denegada | Denegada |

La función de administrador admite un email concreto o el patrón `.*@staff.*`. No comprueba `email_verified` en esa función. El patrón es amplio y no representa una lista de dominios exactos. No se probaron operaciones no autorizadas ni se cambiaron reglas.

Firebase Admin accede con IAM y no está limitado por estas reglas de cliente. Las rutas servidor actuales tienen políticas distintas: algunas aceptan fragmentos `@admin`, `@staff` y `@dev`, mientras el dashboard usa una dirección exacta. La nueva API debe definir permisos por operación y resolver esas diferencias expresamente. Sustituir todas las reglas por el acceso actual del dashboard cambiaría el comportamiento.

La API de índices compuestos respondió correctamente sin índices listados ni cursor de continuación. La consulta de configuraciones de campos devolvió la configuración automática predeterminada (ascendente, descendente y arrays); no se observaron excepciones específicas en esa respuesta. Esto no determina qué índices SQL necesita la aplicación: deben derivarse también de sus consultas.

## MySQL y verificaciones pendientes

La configuración local apunta a un host de loopback; el intento de conexión respondió **ECONNREFUSED**. Por tanto, esta ejecución **no verificó** versión, tablas, permisos, conteos, capacidad ni estado del MySQL del VPS. Tampoco verificó procesos PM2, cron, proxy, backups o restauración remotos. No se encontró una configuración SSH local con destino y credenciales utilizables para continuar esa inspección.

Los conteos históricos y permisos MySQL del documento anterior siguen siendo antecedentes, no hechos revalidados en esta ejecución. Para completar esa parte hace falta ejecutar las consultas de lectura en el VPS o disponer de un acceso privado a su MySQL.

Todavía se necesita una copia privada verificable y una prueba de importación/restauración antes del corte. El informe agregado no es una exportación de los datos y no permite recuperarlos. La inspección de subcolecciones del script parte de documentos existentes y tiene una profundidad máxima de cinco; no certifica por sí sola la ausencia de descendientes huérfanos.

## Evidencia y repetición

El script `scripts/audit-firestore-migration.mjs` hace un inventario de lectura y guarda metadatos en `.env.audit/firestore-migration.json`, excluido por la regla `.env*` de Git. El archivo privado incluye el perfil de campos y las reglas recuperadas; no incluye valores de clientes ni cuerpos completos de documentos. Las comprobaciones suplementarias de emails, importes y referencias se ejecutaron también en lectura y se agregaron al informe privado.

Validación local: ejecución contra Firestore completada y `node --check scripts/audit-firestore-migration.mjs` correcto. No se modificó código de la aplicación.

**Conclusión:** el volumen observado es pequeño y no revela un obstáculo de tamaño para la migración. El alcance debe ampliarse a los chats y descuentos, y el importador debe preservar IDs, estados y tipos. El corte todavía depende de verificar MySQL en el VPS, preparar el respaldo y probar la migración.
