# Actualización de seguridad — noviembre de 2026

Se actualizaron Next.js a 16.4.6, su configuración de ESLint a 16.4.6, Sharp a 0.35.5 y Nodemailer a 10.6.0. El lockfile fija DOMPurify 3.4.18 y las correcciones compatibles de las dependencias transitivas. Firebase permanece en la rama 12 y se resuelve a 12.19.0. No se utilizó `npm audit fix --force`.

Los cambios eliminan las alertas anteriores de Next.js, Sharp, DOMPurify, Nodemailer, gRPC, Busboy, fast-xml-parser, source-map-js, brace-expansion, Zod, Glob y Minimatch. El guard del instalador de gastos ahora exige Sharp 0.35.5 y rechaza explícitamente la versión vulnerable 0.35.4.

## Dependencias transitivas fijadas

- `@firebase/firestore` utiliza `@grpc/grpc-js` 1.14.5 mediante un override específico. El SDK sigue fijando una rama antigua vulnerable incluso en su versión más reciente; no se aplicó la sugerencia automática de bajar Firebase a 9.14.0. Una prueba inicializa Firebase Auth y Firestore sin red, comprueba una lectura de caché vacía y verifica las interfaces de gRPC.
- `google-gax@5.0.8`, incluido por `@google-cloud/firestore-api`, utiliza `rimraf` 6.1.4 mediante un override específico. Esto actualiza Glob a 14.0.6 y Minimatch a 11.0.9 sin sustituir la API de Google Cloud. El paquete gax publicado no llama a rimraf desde su código de ejecución; conserva esa dependencia en su manifiesto.

Conservar estos overrides hasta que los paquetes padre incorporen versiones corregidas. Al retirarlos o cambiar sus versiones, repetir la auditoría y las pruebas. El runtime de producción debe cumplir los requisitos de las dependencias: Node 20 LTS o Node 22 o superior; Next requiere al menos Node 20.9 y rimraf 6 no admite Node 21.

## Resultado de la auditoría del 17/11/2026

| Alcance | Antes | Después |
|---|---|---|
| Auditoría completa | 23 alertas, 2 críticas | 15 alertas altas, 0 críticas |
| Dependencias de producción | 15 alertas, 2 críticas | 2 alertas altas, 0 críticas |

Las alertas remanentes corresponden a **un mismo aviso de Picomatch**, propagado a sus dependientes. El [aviso GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf), revisado el 17/11/2026, afecta hasta la versión 4.0.7 y no tiene parche publicado. Requiere evaluar patrones glob controlados por un atacante. En la aplicación revisada no se encontraron llamadas que entreguen patrones recibidos por HTTP a esas herramientas; esto es una evaluación estática, no una garantía de ausencia de exposición.

Las dos entradas que conserva `npm audit --omit=dev` son `picomatch` y `@parcel/watcher`, presentes a través de Sass y next-intl. Las otras trece entradas corresponden a herramientas de lint y sus dependencias. El panel no incorpora un compilador Sass ni un selector de patrones glob para el usuario. No degradar ESLint a la rama 14 para ocultar esta alerta: cambiaría la compatibilidad con Next y no corregiría esas otras dependencias.

## Verificación

La suite de 235 pruebas pasa, incluidas las nuevas pruebas de compatibilidad de Firebase y del generador MIME real de Nodemailer. Los correos de compradores, destinatarios de Gift Cards, autorización de gastos y aviso de transferencia se generan en memoria con logos y PDF; no se envían mensajes de prueba.

El build de producción con Next.js 16.4.6 termina correctamente. Una instancia local de ese build devuelve 200 para `/es/admin` y 401 sin sesión para las APIs de acceso, gastos, Gift Cards y descarga de adjuntos. Esa instancia de verificación se detiene al finalizar.

El lint de los archivos modificados pasa. El lint completo señala 21 errores en archivos no modificados, principalmente patrones de estado dentro de efectos y mutación de variables detectados por las reglas actualizadas de React, además de variables llamadas `module` en pruebas anteriores. Se conservan separados de esta actualización de dependencias.

## Publicación

Después de integrar los cambios a `main`, usar el despliegue existente:

```bash
cd /var/www/gamehouseba
git pull --ff-only origin main
npm ci
npm run build && pm2 restart ecosystem.production.config.cjs --update-env && pm2 save
```

No requiere migraciones de base de datos. La actualización local no modifica el entorno ni reinicia procesos del VPS. Conservar el límite actual de adjuntos y la carpeta privada persistente de archivos. Consultar de nuevo la auditoría cuando se publique una corrección de Picomatch.
