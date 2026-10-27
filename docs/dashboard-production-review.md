# Revisión de entrega del dashboard

## Comprobado el 27 de octubre de 2026

- MySQL responde en el VPS; el webhook devuelve 200 y las reservas se actualizan.
- El usuario confirmó la actualización del dashboard sin recargar.
- Auditoría SQL de solo lectura: 20.923 reservas al ejecutarla, 14 importaciones completas, sin fechas ni importes faltantes, sin monedas distintas de ARS, sin trabajos pendientes en la cola local examinada ni aviso pendiente de webhook perdido. Las cifras cambian con nuevas reservas.
- 46 pruebas del dashboard aprobadas: permisos, sesiones, cola durable, orden de versiones, cancelaciones, disponibilidad, cálculos y actualización SSE.
- La auditoría verifica consistencia interna; no sustituye comparar los totales contra un export independiente de Bookeo ni inspeccionar la cola del VPS.

## Antes de cerrar la entrega

1. Publicar todos los cambios, ejecutar `NODE_ENV=production npm run db:migrate`, compilar y reiniciar la web. La migración 007 ya se aplicó a la base compartida, pero ejecutar el migrador permite verificarlo sin repetir cambios.
2. Ejecutar en el VPS `NODE_ENV=production npm run db:audit`. El comando no consulta Bookeo, no modifica datos y no imprime información de clientes ni credenciales. Un código de salida 1 requiere revisar las advertencias.
3. Comprobar escritorio y celular, acceso denegado con otra cuenta, edición del objetivo y actualización sin recargar. No usar recargas repetidas como prueba de sincronización de Bookeo.
4. Comparar un mes cerrado contra un export independiente: activas, canceladas, facturación y promociones. Efectivo identifica PROMO EFECTIVO o SOLO EFECTIVO; Fiscal es la diferencia y el IVA mostrado extrae el 21% incluido. Es una regla del dashboard, no prueba de cobro efectivo ni validación contable. La ocupación histórica es reconstruida.
5. Resolver las consultas repetidas del admin descritas abajo.
6. Instalar y probar respaldos, una restauración aislada y una copia fuera del VPS.

## Consultas repetidas a Bookeo: causa identificada, pendiente de corrección

`processBookeoWebhookMessage` actualiza `bookingsInvalidatedAt` y `slotsInvalidatedAt` y borra la caché en memoria. El listener del admin recibe la revisión y vuelve a solicitar las listas. `readBookeoCache` rechaza cualquier entrada anterior a esa invalidación aunque no hayan pasado los 30 minutos de reservas o los 5 minutos de disponibilidad. Los horarios del log coinciden con los webhooks recibidos.

Por ello, tener los TTL configurados no garantiza conservar los resultados durante el mínimo solicitado por Bookeo. La corrección debe aplicar los cambios del webhook sobre la vista del admin y separar esa revisión de la caducidad de la lista. Hay que contemplar altas, cancelaciones, cambios de fecha/sala y paginación. Simplemente ignorar la invalidación sin aplicar esos cambios dejaría al admin mostrando reservas antiguas; no se ha aplicado ese atajo. El dashboard SQL ya consume la cola y SSE sin volver a consultar Bookeo.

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
