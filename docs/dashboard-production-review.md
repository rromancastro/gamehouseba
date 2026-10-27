# Revisión de entrega del dashboard

## Comprobado el 27 de octubre de 2026

- MySQL responde en el VPS; el webhook devuelve 200 y las reservas se actualizan.
- El usuario confirmó la actualización del dashboard sin recargar.
- Auditoría SQL de solo lectura: 20.923 reservas al ejecutarla, 14 importaciones completas, sin fechas ni importes faltantes, sin monedas distintas de ARS, sin trabajos pendientes en la cola local examinada ni aviso pendiente de webhook perdido. Las cifras cambian con nuevas reservas.
- 51 pruebas aprobadas, incluyendo la conservación de caché y aplicación de cambios SQL sobre búsquedas completas, además de permisos, sesiones, cola durable, cancelaciones, disponibilidad y SSE.
- La auditoría verifica consistencia interna; no sustituye comparar los totales contra un export independiente de Bookeo ni inspeccionar la cola del VPS.

## Antes de cerrar la entrega

1. Publicar todos los cambios, ejecutar `NODE_ENV=production npm run db:migrate`, compilar y reiniciar la web. La migración 007 ya se aplicó a la base compartida, pero ejecutar el migrador permite verificarlo sin repetir cambios.
2. Ejecutar en el VPS `NODE_ENV=production npm run db:audit`. El comando no consulta Bookeo, no modifica datos y no imprime información de clientes ni credenciales. Un código de salida 1 requiere revisar las advertencias.
3. Comprobar escritorio y celular, acceso denegado con otra cuenta, edición del objetivo y actualización sin recargar. No usar recargas repetidas como prueba de sincronización de Bookeo.
4. Comparar un mes cerrado contra un export independiente: activas, canceladas, facturación y promociones. Efectivo identifica PROMO EFECTIVO, SOLO EFECTIVO o PUERTA; Fiscal es la diferencia y el IVA mostrado extrae el 21% incluido. Es una regla del dashboard, no prueba de cobro efectivo ni validación contable. La ocupación histórica es reconstruida.
5. Publicar y verificar la corrección de caché descrita abajo.
6. Instalar y probar respaldos, una restauración aislada y una copia fuera del VPS.

## Consultas repetidas a Bookeo: corrección preparada, pendiente de verificar en VPS

`processBookeoWebhookMessage` actualiza `bookingsInvalidatedAt` y `slotsInvalidatedAt` y borra la caché en memoria. El listener del admin recibe la revisión y vuelve a solicitar las listas. `readBookeoCache` rechaza cualquier entrada anterior a esa invalidación aunque no hayan pasado los 30 minutos de reservas o los 5 minutos de disponibilidad. Los horarios del log coinciden con los webhooks recibidos.

La corrección conserva la base de `/bookings` durante sus 30 minutos cuando `DASHBOARD_SYNC_ENABLED=true`. La búsqueda por fechas del admin reúne todas las páginas y aplica los registros que cambiaron en MySQL desde el comienzo de la consulta original: altas, cancelaciones, reprogramaciones y cambios de sala. Reordena el conjunto completo y devuelve una lista consolidada para evitar duplicados o pérdidas entre páginas. También se aplica antes de reducir las búsquedas públicas de ocupados a producto y fecha; no se exponen datos de clientes al público.

Antes de combinar datos, se procesa la cola durable ya recibida (sin llamadas a Bookeo). Si la sincronización sigue pendiente o MySQL falla, se informa un error temporal en vez de lanzar consultas adicionales. Si falla la coordinación de caché, tampoco se consulta Bookeo. Se retiraron los reintentos automáticos del refresco de caché.

Las entradas antiguas sin hora original de consulta se reconstruyen una vez al publicar; no sirven de base para este cálculo. Las solicitudes de fechas distintas, rangos diferentes o parámetros distintos conservan sus propias claves de caché. La consulta directa de una reserva y los filtros de última modificación mantienen sus rutas existentes; no afirmar que toda la aplicación dejó de consultar Bookeo.

La disponibilidad ahora conserva también su TTL mínimo de cinco minutos, aun ante invalidaciones repetidas por operación local y webhook. Los pedidos autenticados de slots sin `mode` usan `backend`, igual que el admin actual; se evita una segunda búsqueda de pestañas antiguas del admin. No se unifica con la disponibilidad pública: los modos pueden tener reglas diferentes. La turnera combina las reservas activas actualizadas con la disponibilidad cacheada y marca ocupado un horario que figura reservado, aunque la caché todavía lo indique libre. Normaliza las fechas para que offsets equivalentes representen el mismo turno. No reabre por deducción un turno al cancelarse: puede haber un bloqueo manual. Liberaciones y cambios de bloqueo pueden tardar hasta cinco minutos en reflejarse, hasta la siguiente consulta solicitada después de caducar la caché; no se agregó polling.

El 403 de `/holds` no permite determinar la causa con el log original. Esa operación se usa al validar promociones en la turnera. Ahora los rechazos registran únicamente el estado y el `errorId` de Bookeo, sin cuerpos, códigos de descuento ni datos de clientes. El mensaje detallado sigue llegando a la UI por la respuesta existente. No se alteraron permisos ni se cambió el flujo de reservas para ocultar ese rechazo. Su causa concreta queda pendiente si vuelve a producirse.

Prueba local con API simulada: una búsqueda de dos páginas produce dos consultas; tras una invalidación y cambios de reserva, la segunda lectura reutiliza esas páginas sin aumentar el contador y refleja los cambios SQL. Los tests no realizaron consultas a Bookeo real.

Para publicar, subir la versión completa y ejecutar `npm run build` y `pm2 restart game-house --update-env`. Después de un cambio real en Bookeo, comprobar que el admin muestra la modificación y que no aparece otra consulta `/bookings` del mismo rango y parámetros durante esos 30 minutos. No provocar reservas falsas ni hacer recargas repetidas. Este control remoto sigue pendiente.

## Instalar respaldo diario en Ubuntu

Los archivos están preparados pero no instalados ni ejecutados en el VPS. Requieren `mysqldump`, `gzip`, `flock` y acceso root local a MySQL por socket, igual que `sudo mysql`. El respaldo incluye la base completa `gamehouse_dashboard`; no incluye Firestore, archivos de la cola ni variables de entorno.

Desde `/var/www/gamehouseba`, después de subir los archivos:

```bash
sudo install -m 0700 scripts/backup-dashboard.sh /usr/local/sbin/gamehouse-dashboard-backup
sudo install -m 0644 ops/gamehouse-dashboard-backup.service /etc/systemd/system/
sudo install -m 0644 ops/gamehouse-dashboard-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start gamehouse-dashboard-backup.service
sudo journalctl -u gamehouse-dashboard-backup.service -n 15 --no-pager
sudo systemctl enable --now gamehouse-dashboard-backup.timer
sudo systemctl list-timers gamehouse-dashboard-backup.timer --no-pager
```

Se ejecuta a las 06:00 UTC (03:00 Argentina), con hasta 15 minutos de desfase. Conserva aproximadamente 14 días en `/var/backups/gamehouse-dashboard`, con permisos privados, compresión y checksum. Una ejecución fallida no publica el archivo final ni elimina respaldos anteriores. `gzip -t` solo comprueba compresión; no certifica restaurabilidad.

La copia local no protege de perder el VPS: configurar una copia cifrada externa antes de considerar terminada la política de respaldo. Conservar también la cola durable y configuración privada del servicio mediante el mecanismo de respaldo del servidor.

## Probar una restauración sin tocar producción

Elegir el archivo exacto generado por el servicio y asignar su ruta a `backup_file`. Usar una base nueva de nombre fijo, sin reutilizar ni borrar la base de producción. Si la base de prueba ya existe, el primer comando falla: detenerse y revisar, no continuar automáticamente sobre una base existente.

```bash
backup_file=/var/backups/gamehouse-dashboard/dashboard-FECHA.sql.gz
sudo sha256sum -c "$backup_file.sha256"
sudo mysql -e 'CREATE DATABASE gamehouse_dashboard_restore_check;'
```

Solo si los dos controles anteriores terminan correctamente:

```bash
set -o pipefail
sudo gzip -dc "$backup_file" | sudo mysql gamehouse_dashboard_restore_check
sudo mysql gamehouse_dashboard_restore_check -e 'SELECT COUNT(*) AS reservas FROM dashboard_bookings; SELECT version FROM dashboard_schema_migrations ORDER BY version;'
```

Comparar con el estado del momento del respaldo; cambios posteriores en producción son normales. Mantener la restauración aislada para inspeccionarla. No conectar a ella la web, el worker ni los servicios de WhatsApp/pagos. No hay un comando de borrado automático en esta guía.
