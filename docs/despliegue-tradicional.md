# Producción desde main

Carpeta única de código: `/var/www/gamehouseba`. Build: `.next`. PM2: `game-house` para la web en loopback:3004 y `game-house-expenses` para los avisos. Nginx mantiene el mismo upstream que el módulo de gastos publicado.

Los adjuntos siguen en `/var/lib/gamehouse/expense-attachments`, fuera del repositorio y del build. Los archivos `.env*`, los datos locales y los respaldos no se suben a Git.

## Cambio inicial desde la copia de releases

Después de integrar SQL y gastos en `main`, desde el checkout original del VPS:

```bash
cd /var/www/gamehouseba
git switch main
git pull --ff-only origin main
node scripts/restore-traditional-deploy.mjs
```

Si `main` no existe localmente, crearla con `git switch -c main --track origin/main` después de `git fetch origin`.

El helper copia de forma privada la configuración del proceso publicado, conserva SQL como autoridad, fija `.next` y la carpeta persistente de adjuntos. Compila en la carpeta original mientras la copia publicada sigue atendiendo. Detiene el proceso antiguo `game-house-data` para liberar memoria (ese proceso ya no atiende el dominio). Después cambia la web y el worker a la carpeta original. No modifica MySQL, no importa datos ni cambia Nginx. Ante un fallo de arranque vuelve a la copia anterior. Las copias anteriores se conservan hasta verificar el cambio.

La configuración de producción se conserva en los `.env*` privados del VPS; los ajustes del cambio quedan en `.env.production.local`. El ecosystem lee esos archivos y actualiza el entorno al reiniciar.

Después de verificar el panel y los procesos en la carpeta canónica:

```bash
node scripts/restore-traditional-deploy.mjs --cleanup
```

La limpieza exige que `game-house` esté online desde la carpeta canónica con `.next`. Retira únicamente los procesos anteriores detenidos, las carpetas `gamehouse-expenses-<fecha>-<id>`, los builds `.next-release-*` sin referencias de PM2 y el paquete de instalación de gastos en `/root`. Comprueba las rutas absolutas antes de borrar y omite cualquier carpeta todavía referenciada por otro proceso. Conserva MySQL, los adjuntos, `.data`, `.env.audit`, los respaldos y el archivo de recuperación SQL. Informa los MiB aproximados liberados. No vuelve a generar copias de código en despliegues posteriores.

## Actualizaciones posteriores

El descuento público `SOLO_EFECTIVO` se obtiene de Bookeo y se cachea durante
15 minutos. Los simuladores y el bloque de efectivo comparten ese importe;
no requieren actualizar `site_discount_codes` en producción. La comprobación
crea y libera dos bloqueos de 30 segundos, sin crear reservas ni pagos. Si no
se puede comprobar un descuento fijo por jugador, no publica un importe
supuesto. El perfil SQL local conserva su configuración aislada porque bloquea
las escrituras a Bookeo. La validación de “USAR” consulta el turno elegido.

En la PC: commit y push a `main`. En el VPS:

```bash
cd /var/www/gamehouseba
git pull --ff-only origin main
# npm ci solamente si cambiaron package.json/package-lock.json
npm run build
pm2 restart ecosystem.production.config.cjs --update-env
pm2 save
```

Este flujo reutiliza `.next` y no crea carpetas nuevas por despliegue. La compilación usa Webpack y heap de 1 GiB para limitar el consumo de memoria. Al recompilar en la misma carpeta puede haber errores temporales mientras se reemplazan los archivos: para una parada controlada, ejecutar `pm2 stop game-house` antes de instalar dependencias/compilar y volver a iniciar con `pm2 restart ecosystem.production.config.cjs --update-env` cuando finalice. Programar los cambios fuera del horario de mayor uso.

El worker se reinicia junto con la web para que también reciba las actualizaciones de código. Si cambia el esquema SQL, aplicar únicamente las migraciones nuevas que correspondan; un cambio de color no necesita migrar datos.
