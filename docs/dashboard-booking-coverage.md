# Cobertura automática de reservas

El proceso `gamehouse-dashboard-coverage` completa la cobertura del dashboard sin depender de visitas a la web. Complementa los webhooks de reservas y el capturador de turnos; recibir cambios individuales no certifica que se hayan importado todas las reservas de un día.

PM2 ejecuta el chequeo cada hora al minuto 15. Una búsqueda completa cubre hoy y mañana una vez por día, usando fechas de Buenos Aires. También recupera días faltantes del mes corriente y los siete días anteriores al comienzo del mes, en rangos de hasta siete días. Los cambios posteriores siguen llegando por la sincronización existente.

El worker usa el bloqueo compartido con importadores y capturas. Tiene un presupuesto de 20 llamadas por ejecución, pausa mínima de 20 segundos entre llamadas propias, hasta tres intentos diarios por tarea y espera de al menos una hora tras un error, respetando un `Retry-After` mayor. Una ejecución fallida reinicia una búsqueda nueva; no mezcla páginas de distintas generaciones.

Solo publica cobertura completa cuando terminan todas las páginas y coinciden los conteos, sin reservas duplicadas ni fuera de rango. Las páginas parciales pueden actualizar reservas, pero no certifican cobertura. Cada escritura conserva la protección existente frente a versiones más recientes y actualiza la revisión del dashboard.

## Instalación

Subir estos archivos a `/var/www/gamehouseba` conservando sus rutas:

- `app/lib/dashboard/bookingCoverage.mjs`
- `scripts/refresh-dashboard-coverage.mjs`
- `ecosystem.dashboard-coverage.config.cjs`

Usar las credenciales existentes del servidor en `.env.local`; no copiar el perfil SQL local. No requiere migración, compilación ni reinicio de la web.

```bash
cd /var/www/gamehouseba
node --dns-result-order=ipv4first scripts/refresh-dashboard-coverage.mjs
pm2 startOrRestart ecosystem.dashboard-coverage.config.cjs --update-env
pm2 save
```

## Verificación

```sql
SELECT state_value, updated_at_utc
FROM dashboard_sync_state
WHERE state_key = 'booking-coverage:health';
```

`status: ok` y `pending: 0` indican que terminó el trabajo previsto. `calls: 0` es normal después de completar las tareas del día. `busy` indica que otro importador tiene el bloqueo. `failed` o `pending` requieren revisar los logs y las credenciales; el siguiente chequeo respeta el cooldown guardado en MySQL.

El proceso termina entre chequeos: puede aparecer `stopped` en PM2 aunque el cron esté programado. PM2 debe estar habilitado al arrancar el VPS y conservar su lista con `pm2 save`.

El 12 de noviembre de 2026 se instaló y ejecutó en el VPS: primera ejecución `ok`, una llamada y una tarea completada; segunda ejecución `ok`, cero llamadas y cero pendientes. La cobertura quedó hasta el final del 13 de noviembre en Buenos Aires. Se comprobó el cron en ejecución y en `/root/.pm2/dump.pm2`, y se habilitó `pm2-root.service` para el arranque del servidor. No se reinició el VPS ni la web para hacer esta verificación. Se verificaron 25 pruebas de cobertura, importación, ocupación y reporte, además de ESLint.
