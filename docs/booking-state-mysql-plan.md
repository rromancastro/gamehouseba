# Próxima etapa: estados de reservas y WhatsApp

Preparación al 11 de noviembre de 2026. Precios, descuento y popup ya usan SQL en producción. El resto del módulo descrito aquí todavía usa Firestore. Se creó una base separada para verificar la réplica; no se agregaron tablas de este módulo en producción, no se cambiaron reglas y no se desplegó esta preparación.

## Primer cambio preparado

El panel guarda sus estados mediante `PUT /api/admin/booking-status`, en lugar de escribir directamente con el SDK del navegador. La API conserva Firestore como destino y la misma colección `reservas-admin-status`. Las lecturas y los listeners existentes siguen funcionando.

La regla desplegada para esa colección permite escribir a cualquier usuario autenticado. La API mantiene esa política, valida el token Firebase y comprueba revocación; no reutiliza las políticas distintas de precios, popup o WhatsApp. Valida el ID, los tres estados del panel y los campos `bookingNumber`, `productId` y `startTime`. Conserva sus valores/tipos, hace merge y asigna `updatedAt` con el timestamp del servidor. No permite que el cliente inyecte otros campos.

La cancelación real en Bookeo continúa antes de guardar el estado, en el mismo flujo que ya usaba el panel. La nueva API no cancela reservas ni envía mensajes. Si Bookeo rechaza la cancelación, no se guarda un estado cancelado. Si Bookeo la completa y luego falla la escritura del estado, el panel conserva el resultado local y avisa que no se sincronizó.

La primera preparación pasó 168 tests de proyecto, lint y compilación de producción. El servidor compilado devolvió 401 para PUT sin sesión y 405 para GET. Las pruebas de escrituras, permisos y cancelaciones usan dobles de prueba: no escriben datos de producción ni consultan Bookeo, Mercado Pago o WhatsApp. Las comprobaciones adicionales del registro se detallan abajo.

Esto centraliza las escrituras de la versión nueva del panel. El registro del servidor ya está implementado localmente, pero apagado y sin desplegar; las reglas no bloquean clientes antiguos. No habilita un corte a SQL por sí solo.

## Escritores que hay que cubrir antes de copiar

| Datos | Escritores y coordinación actuales |
| --- | --- |
| `reservas-admin-status` | Panel; respuestas y cancelaciones automáticas de WhatsApp; limpieza por lotes de documentos antiguos. |
| `bookeo-booking-snapshots` | Guardado y webhook de Bookeo; corrección de teléfonos desde WhatsApp. El webhook actualiza también la metadata de caché dentro de la misma transacción. |
| `whatsapp-booking-confirmations` | Reclamos para envío, reenvío, teléfonos corregidos, respuestas y estados de entrega. La corrección de teléfono modifica también el snapshot. |
| `whatsapp-booking-photos` | Reclamos, fotos enviadas y estados de entrega. |
| `whatsapp-automated-replies` | Deduplicación y envíos automáticos; operaciones por lotes del panel de mensajes. |

Conservar también los chats y documentos históricos encontrados en el inventario aunque no tengan consumidores actuales. Respetar los IDs existentes, incluyendo hashes derivados de números de reserva/mensajes, y los tipos originales de campos y fechas.

## Registro implementado, pendiente de activar

`app/lib/bookingChangeJournal.mjs` habilita la captura solamente con `BOOKING_CHANGE_JOURNAL_ENABLED=true`. Ausente o con cualquier otro valor, conserva las escrituras nativas sin crear registros. La bandera es privada y se evalúa en el servidor durante la ejecución.

El registro usa `booking-change-journal`, una colección que permanece bajo la denegación general de las reglas de cliente existentes. Cada operación tiene un UUID generado una sola vez por llamada, incluso cuando el SDK reintenta la transacción. El documento del registro se crea dentro de la misma transacción que sus cambios. Un fallo del registro revierte también los cambios de negocio; no hay fallback a una escritura sin registrar. Las operaciones sin cambios no crean una entrada. No se usa un contador global que agregue contención a todos los escritores.

Se capturan reemplazos, merges, creaciones condicionales y borrados, conservando su orden dentro de cada transacción. Los cambios se guardan en un mapa con claves ordinales; esto permite conservar los transforms de serverTimestamp, que Firestore no admite dentro de arrays. Se preservan los valores nativos Timestamp, GeoPoint, referencias y bytes, sin convertirlos a JSON en el servidor. No se relee ni reescribe el documento completo para registrar un parche, por lo que los campos ajenos al cambio, incluidos int64 antiguos, permanecen intactos. Los transforms distintos de serverTimestamp, las actualizaciones por máscaras y `.update()` se rechazan con captura activa: los escritores actuales no los necesitan y no deben registrarse con una semántica incorrecta.

Los lotes se dividen en grupos de hasta 450 cambios, dejando espacio para su documento de registro y transforms. El wrapper mantiene la validación nativa de lecturas antes de escrituras y el resultado del callback de la transacción. Las peticiones a Bookeo o Meta siguen fuera de las transacciones y el registro no emite mensajes ni ejecuta cancelaciones.

Quedaron conectados el guardado del panel, snapshots y webhooks de Bookeo, invalidaciones/metadata de caché, teléfonos, confirmaciones, fotos, respuestas automáticas, revisiones/borrados de mensajes y limpieza de estados. Los contenidos y leases de `bookeo-api-cache` y los rate limits siguen fuera de este alcance; la metadata que participa junto con snapshots sí se registra en la misma operación.

Comprobaciones: **188 tests**, incluyendo las pruebas adicionales de fotos, lint y build de producción. Se probaron el flag apagado, rollback de cambios ante fallo del registro, reintentos, ausencia de entradas para claims rechazados, borrados, tipos de datos, cambios de teléfono entre documentos y webhook repetido. Las pruebas de fotos tenían dos expectativas anteriores desactualizadas: esperaban dos solicitudes aunque la versión de HEAD ya enviaba la recomendación existente además de subir y enviar la foto. Se reprodujeron esos dos fallos sobre HEAD antes de actualizar los tests a tres solicitudes, comprobando también el template de recomendación. No se agregó otro envío a la implementación.

El emulador oficial aislado verificó el SDK real con 12 escrituras concurrentes, 451 cambios por lotes, 18 entradas, serverTimestamp y un fallo forzado de creación del registro que revirtió el cambio de estado. También se verificaron un int64 máximo preexistente y la preservación de la versión tras confirmar una entrada. La prueba no carga `.env`, usa credenciales ficticias y está fijada a `127.0.0.1:8087` y `demo-gamehouse-journal`; aborta si el emulador no está vacío. Ejecutar `node scripts/verify-booking-journal-emulator.mjs` solo con ese emulador dedicado iniciado.

El build conservó la evaluación del flag en ejecución y arrancó localmente con el flag activo después de compilarlo apagado. Los PUT de estados y GET de precios sin sesión devolvieron 401; estas comprobaciones HTTP no accedieron a datos de producción. No se aplicó una migración SQL adicional, no se publicó una regla nueva ni se activó captura en el VPS.

## Réplica SQL de pruebas implementada

El usuario creó `gamehouse_booking_state_test` en el VPS y dio permisos al usuario existente solamente sobre esa base. `scripts/booking-mirror-sql.mjs` comprueba `DATABASE()` antes de crear tablas, importar o reproducir cambios y rechaza la base de producción. El esquema está en `database/testing/booking-mirror.sql`, separado del migrador del dashboard para impedir una aplicación accidental durante sus migraciones normales.

Es un modelo intermedio para verificar la copia y los cambios, no el backend que usa la aplicación. Almacena la ruta completa como bytes con una clave SHA-256 y comprueba posibles colisiones. Conserva campos tipados de Firestore en LONGTEXT con JSON válido: usar el tipo binario JSON de MySQL normalizaría números como `-0`. Las referencias no se remapean; los int64 siguen como cadenas, y las fechas de datos mantienen su representación y precisión. La metadata de creación/actualización de la copia se conserva como evidencia del snapshot, separada de la versión del último cambio reproducido.

La importación requiere destino vacío, compara todos los campos y metadata y publica el estado listo al final de la misma transacción SQL. La reproducción ordena por la versión de creación del evento, deduplica por UUID y hash del contenido y aplica cambios, registro de operaciones y revisión en un único commit. Un UUID con contenido distinto o un evento antiguo todavía no aplicado provoca error y rollback. El merge reproduce mapas anidados, mapas vacíos que reemplazan contenido, arrays, campos con puntos y borrados. Los cambios de varios documentos de una operación se aplican juntos. El verificador no confirma eventos en Firestore y no invoca proveedores.

Se ejecutaron pruebas reales sobre el MySQL del VPS: 18 operaciones producidas por el SDK del emulador, comparación de 454 documentos finales, cuatro casos adicionales de tipos/rutas, repetición sin duplicar, rechazo de contenido modificado, eventos fuera de orden y fallo forzado después de escribir documentos pero antes de insertar el registro de operación. Se verificó que el rollback restauró todos los datos. También se comprobó `-0`, int64 máximo, case y espacios finales en IDs, y un documento hijo sin crear su padre ausente. Solo esa fixture demo se eliminó al finalizar, tras comprobar base, proyecto y rutas; nunca se vacía una copia real importada.

Después se importaron y compararon **4.137 documentos** del respaldo inicial verificado, cuyo readTime es `2026-11-11T14:38:34Z`. Incluye los seis conjuntos activos y los chats/metadata históricos con sus subcolecciones. Es una copia histórica de prueba, no una réplica en vivo ni una base habilitada para la web. El resultado privado está en `.env.audit/booking-mirror-sql-verification.json`.

La comprobación local se ejecutó con `node scripts/verify-booking-mirror-mysql.mjs RUTA_DEL_RESPALDO`. Requiere previamente la fixture privada creada por el emulador. Si ya existe una copia importada del mismo respaldo, la verifica sin sobrescribirla; si el destino corresponde a otra copia, se detiene. Ni el respaldo ni las fixtures privadas forman parte de Git. Las pruebas unitarias y regresiones suman 194 casos; la aplicación conserva la compilación verificada del registro.

## Consumo en vivo que todavía falta implementar

Antes de importar este bloque hay que desplegar y verificar la cobertura completa del registro. Cada modificación debe quedar junto con su operación en la misma transacción Firestore, incluyendo actualizaciones de varios documentos y borrados. Un listener o una escritura separada a SQL no brinda esa garantía.

El aplicador SQL ya prueba la idempotencia y el orden, pero falta conectar la lectura paginada consistente de pendientes y su confirmación después del commit. Si falla SQL, el cambio debe seguir pendiente en el origen. La réplica no debe ejecutar envíos, cancelaciones ni consultas de reconstrucción a Bookeo. La metadata de caché que participa en las transacciones de snapshots necesita conservar esa coordinación; no debe separarse silenciosamente del cambio de reserva.

La versión de origen debe tomarse de la metadata `createTime` del documento del registro, conservando segundos y nanosegundos, no de su UUID ni de `recordedAt`. El serverTimestamp de REQUEST_TIME tiene precisión de milisegundos y no distingue todos los commits; la metadata de creación identifica el commit original. La prueba real comprobó su coincidencia con el updateTime del documento fuente y que no cambia al actualizar `pending`.

Cada entrada nace con `pending: true`. El consumidor futuro debe leer todos los pendientes a un instante fijo, con todas las páginas, antes de ordenarlos por createTime y operación; ordenar solo una página elegida por UUID puede alterar el orden. Debe aplicar cada grupo atómicamente, deduplicar por UUID en SQL y confirmar `pending: false` únicamente después del commit SQL. Las pruebas o bases alternativas no deben consumir la cola de producción. Al importar una copia a un instante fijo, usar esa misma precisión temporal para excluir los commits que ya están incluidos en la copia. No usar un cursor basado en el timestamp de milisegundos.

Cubrir todos los escritores anteriores antes de declarar completa la captura. Las pestañas antiguas aún pueden escribir estados por SDK sin pasar por el registro. Hace falta resolver esa cobertura sin pausar las operaciones autorizadas antes de iniciar el corte: versión compatible en todos los clientes/procesos o una captura durable al nivel de la base. No declarar completo el registro solo porque las escrituras del servidor ya estén conectadas, ni cambiar reglas dejando clientes válidos sin un camino funcional. Las APIs mantienen la autorización vigente.

## Condiciones para el corte posterior

1. Importar una copia consistente en una base de prueba y reproducir todos los cambios concurrentes y borrados.
2. Comparar IDs, campos y tipos, teléfonos corregidos, pendientes, intentos, estados de entrega y claves de deduplicación.
3. Probar webhooks repetidos, dos procesos reclamando el mismo envío, caídas entre commit y confirmación del consumo, y reconexión de streams. Usar proveedores simulados, sin mensajes ni cobros reales.
4. Diseñar y probar la coordinación del cambio de autoridad entre procesos compatibles. Debe existir un único escritor autorizado y un único ejecutor de efectos externos; cambiar una variable después de copiar no resuelve las escrituras simultáneas.
5. Compilar aparte y comprobar otra instancia antes de mover tráfico. Conservar las solicitudes en curso y los flags SQL de precios ya activos. Los helpers del primer corte están ligados a sus nombres, puertos y plan: no reutilizarlos cambiando parámetros a ciegas para otro despliegue.

La pausa autorizada anteriormente fue solo para precios y popup. Esta etapa no debe detener reservas, pagos ni webhooks. El mecanismo de captura, coordinación y recuperación debe estar implementado y probado antes de proponer su activación. Una vuelta a Firestore después de admitir escrituras SQL requiere reconciliar los cambios posteriores.

Referencias: [atomicidad y reintentos](https://firebase.google.com/docs/firestore/manage-data/transactions), [REQUEST_TIME y timestamps de servidor](https://docs.cloud.google.com/firestore/docs/reference/rpc/google.firestore.v1).
