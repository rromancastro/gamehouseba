# Captura automática de ocupación

La captura vive en un proceso de PM2 separado de Next.js y del worker de reservas.
No depende de visitas al dashboard ni de que la computadora local siga encendida.

## Instalar en el VPS

Subir estos archivos conservando sus rutas:

- `app/lib/dashboard/slotCapture.mjs`
- `scripts/capture-dashboard-slots.mjs`
- `ecosystem.dashboard-slots.config.cjs`

El VPS debe tener la versión existente de `bookeoClient.js`, los módulos de MySQL y
slots, sus dependencias y la migración `006_slot_historical_imports.sql` aplicada.
Usa el `.env.local` del proyecto en el servidor: MySQL interno, `BOOKEO_API_KEY` y
`BOOKEO_SECRET_KEY`. No copiar la configuración del túnel local al VPS.

```bash
cd /var/www/gamehouseba
NODE_ENV=production node --dns-result-order=ipv4first scripts/capture-dashboard-slots.mjs
pm2 startOrRestart ecosystem.dashboard-slots.config.cjs --update-env
pm2 save
pm2 logs gamehouse-dashboard-slots --lines 20 --nostream
```

La primera línea ejecuta una captura verificable antes de programarla. El arranque
de PM2 vuelve a ejecutar el script; si ya terminó el día, hace cero consultas.
No requiere recompilar ni reiniciar la web. PM2 debe tener su servicio de arranque
configurado en ese VPS para restaurar la lista guardada después de un reinicio.

## Frecuencia y recuperación

PM2 ejecuta el chequeo cada hora, al minuto 5. El día se calcula en UTC−3,
independientemente de la zona del servidor. Una búsqueda completa en modo backend
cubre hoy y mañana una vez por día; el calendario de mañana se conserva antes del
primer turno. Las consultas del admin siguen pudiendo agregar observaciones.

En cada chequeo se buscan días sin una captura válida del mes corriente y de los
siete días anteriores al comienzo del mes. Se recuperan en rangos de hasta siete
días y se identifican como **histórico reconstruido**, manteniendo la fecha real de
la consulta. No es evidencia de que el calendario no cambió desde el día del turno.
No se importan reservas ni se altera ninguna reserva o bloqueo en Bookeo.

Los checkpoints en MySQL evitan repetir búsquedas completas entre procesos,
reinicios y máquinas. El bloqueo de sesión `bookeo-import` impide coincidir con
importadores manuales. Se publica una captura solo cuando están todas las páginas
y sus conteos son válidos; la revisión del dashboard se actualiza al publicarla.

Hay un máximo de 20 llamadas por ejecución y una pausa mínima de 20 segundos entre
inicios. Un error detiene la ejecución sin reintentos inmediatos; permite hasta
tres intentos por tarea y día, con una espera de al menos una hora y respetando un
`Retry-After` mayor. Un intento incompleto vuelve a iniciar una generación nueva
después de la espera, nunca combina páginas de búsquedas diferentes.

## Verificar

En los logs, `status: ok` y `pending: 0` indican que las tareas previstas terminaron.
Un `calls: 0` en ejecuciones posteriores del día es normal. `busy` significa que
hay otro importador ejecutándose; se vuelve a comprobar la siguiente hora.
`failed` o `pending` requieren revisar el error, las credenciales o el límite de la
API. El proceso finaliza y puede figurar detenido entre ejecuciones; el cron de PM2
permanece programado aunque `autorestart` esté desactivado.

Consulta de solo lectura para el último chequeo:

```sql
SELECT state_value, updated_at_utc
FROM dashboard_sync_state
WHERE state_key = 'slot-capture:health';
```

El 6 de noviembre de 2026 se recuperó el rango 1–6 de noviembre en una llamada de
Bookeo: 288 slots, captura completa. La automatización se probó contra Bookeo y
MySQL con una llamada adicional para el calendario 6–7 de noviembre. La activación
del proceso programado en el VPS queda a cargo de la instalación anterior.
La verificación posterior mostró cobertura de 6/6 días de noviembre, 87 turnos
jugados sobre 170 habilitados y ocupación 51,2 % al instante del corte. Una segunda
ejecución de la automatización terminó con cero llamadas a Bookeo.
