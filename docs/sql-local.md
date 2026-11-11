# Desarrollo local con SQL

El desarrollo local utiliza únicamente la base `gamehouse_local_sql` en `127.0.0.1:3306`. El servidor ya instalado en esta PC es MariaDB 10.4.32; el VPS utiliza MySQL 8.4. Los accesos de la aplicación pasan por el adaptador SQL, incluidas transacciones, consultas indexadas, lotes, estados y listeners. Firebase Authentication se conserva para iniciar sesión; no se utiliza Firestore para los datos del perfil local.

## Arranque

```bash
npm run db:local-setup
npm run dev
```

Abrir `http://localhost:3000`. El estado del perfil se puede consultar en `http://localhost:3000/api/local-sql-status`. Esa ruta devuelve 404 fuera del perfil y de la base local.

El setup lee exclusivamente los respaldos existentes en `.env.backups`, verifica hashes y campos y crea un usuario limitado a esta base. Importa las once colecciones restantes con sus subcolecciones, precios, descuento y popup. En esta preparación son 5.437 documentos y 7 registros de contenido. No consulta Firestore, no se conecta al VPS y no sobrescribe una base ajena o una copia local que ya tenga datos. Requiere el usuario root local; si tiene contraseña, indicar `LOCAL_SQL_ROOT_PASSWORD` en el entorno del proceso, sin guardarla en Git.

La configuración privada queda en `.env.sql-local.json`, ignorada por Git. El archivo `.env.local` original se conserva. `npm run dev`, `dev:sql`, `build:sql` y `start:sql` cargan primero la configuración de la aplicación y luego fuerzan el destino SQL local. No utilizan el túnel o las credenciales MySQL del VPS. Los artefactos de desarrollo quedan en `.next-sql-local` y la compilación en `.next-sql-local-build`, ambos ignorados.

## Aislamiento

El perfil establece `DOCUMENT_STORE_BACKEND=mysql`, `SITE_CONTENT_MYSQL_ENABLED=true` y desactiva el registro de migración. Cualquier cliente Firestore accidental apunta al puerto local inactivo `127.0.0.1:1`; las peticiones HTTP a Firestore de producción también se rechazan. No se inicializa Firestore en el navegador.

Los pagos y mensajes reales están desactivados. Las credenciales de Mercado Pago y Meta se vacían; SMTP apunta a un puerto local inactivo. Las escrituras externas de Bookeo, Mercado Pago y Meta se bloquean en el servidor. Las consultas de lectura de Bookeo pueden utilizar sus credenciales existentes; no son lecturas de Firestore. Para las pruebas de reservas, pagos y mensajes se utilizan proveedores simulados, evitando crear reservas, cobrar, enviar correos o mensajes reales. La cola de sincronización productiva permanece desactivada.

## Comprobaciones

```bash
npm run db:local-test
npm run build:sql
```

La prueba de base verifica los documentos históricos y ejecuta únicamente operaciones en un namespace temporal propio: consultas y cursores, caché con listas anidadas, concurrencia, rollback, precondiciones de limpieza y actualizaciones entre conexiones. También ejecuta la lógica real de gift cards y fotos con proveedores simulados, comprobando que un pago duplicado o dos envíos concurrentes no dupliquen la operación. Limpia sus registros temporales y conserva el respaldo importado. Los informes quedan en `.env.audit/local-sql-*.json`, fuera de Git.

## Antes del despliegue

Esta copia contiene datos del respaldo del 11 de noviembre de 2026 a las 11:38:34 de Argentina (14:38:34 UTC); no incorpora las reservas posteriores. Probar el código localmente no traslada esos datos nuevos al hosting. El despliegue requiere un plan separado de actualización de datos, con un presupuesto explícito de lecturas y una verificación final, antes de habilitar SQL allí. Las copias y monitores de migración productivos están detenidos; no reiniciarlos como parte del desarrollo local.
