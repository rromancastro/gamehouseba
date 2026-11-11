# Estado previo al despliegue

## Verificado

- El perfil de localhost usa exclusivamente SQL local, con Firestore de producción bloqueado.
- El usuario confirmó que estados de reservas y popup se guardan y persisten al recargar.
- La edición de precios permite cuentas autenticadas y conserva la visibilidad anterior del apartado.
- Las pruebas reales de almacenamiento pasan en MariaDB local y en la base separada MySQL 8.4.11. Incluyen consultas, fechas UTC, concurrencia, rollback, caché, pagos duplicados, fotos, estados de entrega y correcciones de teléfono. Los proveedores se simulan; no se hicieron cobros ni envíos reales.

## Límite actual de lecturas

El usuario informó aproximadamente 42.000 lecturas frente a un límite de 50.000 para el día. El margen de unas 8.000 se reserva a la operación de la web. No ejecutar los helpers de copia, comparación o corte de Firestore con ese margen sin un presupuesto nuevo aprobado. La base local es una copia histórica y no debe sustituir los datos actuales de producción.

## Paso intermedio preparado

`scripts/deploy-read-reduction.mjs deploy` compila la versión nueva en un directorio separado y arranca `game-house-lowreads` en loopback, puerto 3003. Mantiene Firestore nativo para los módulos aún pendientes y SQL para precios/popup. El puente y el registro de migración quedan apagados; no inicia ninguna importación.

La corrección comparte los listeners del panel entre sus reconexiones de 55 segundos y conserva la escucha durante el intervalo entre conexiones. Evita abrir de nuevo la misma consulta en cada reconexión. Las lecturas normales de datos nuevos y de otras consultas seguirán existiendo; este cambio no garantiza un límite absoluto de consumo.

El build apunta Firestore a un puerto local inactivo para impedir consultas accidentales. Las comprobaciones HTTP leen únicamente precios/popup en SQL y prueban rechazos sin sesión antes de acceder a datos. El helper conserva las credenciales del proceso activo, respalda Nginx y el entorno y cambia el upstream mediante una recarga gradual. La instancia anterior se retira solo después del drenaje. El despliegue no se ha ejecutado todavía.

## Corte completo a SQL pendiente

Con margen suficiente hay que preparar una extracción actualizada y acotada, conservar las escrituras recibidas durante ella y validar el destino antes de cambiar la autoridad. Las comprobaciones deben reutilizar el respaldo y SQL siempre que sea posible, evitando recorridos repetidos de Firestore. No activar SQL con la copia histórica de localhost ni reiniciar el puente que consultaba periódicamente.

La instancia SQL deberá conservar las credenciales reales actuales de Bookeo, Mercado Pago, SMTP, Meta y Firebase Authentication, sin las restricciones del perfil local. El cambio de tráfico se prepara en otra instancia; después de aceptar escrituras SQL, una reversión requiere reconciliar esos datos.
