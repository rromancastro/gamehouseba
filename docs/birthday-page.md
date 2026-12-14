# Página de cumpleaños

La página mantiene el header, la galería, el diseño de reseñas y el footer compartido. Los packs, preguntas y formulario siguen la nueva propuesta. Full se abre por defecto en mobile y solo se expande un pack a la vez.

## Administración

El apartado **Cumpleaños** permite editar precios por chico de Full, Smart y Play, elegir el pack con “Más elegido” y administrar entre 1 y 12 reseñas (nombre, fecha, estrellas, texto y enlace a Google Maps).

Acceden las cuentas existentes de Macarena, Daniela, Iván y Flor. El permiso se verifica tanto en el menú como en la API con un token de Firebase vigente y no revocado. No se agregan cuentas ni se amplían otros permisos.

Los valores iniciales provisorios, autorizados para desarrollar la propuesta, son Full $56.000, Smart $43.000 y Play $29.000. Se usan únicamente si la lectura confirma que todavía no hay una configuración guardada. El header usa el precio más bajo. Si la base no responde, la página permite consultar sin mostrar un precio inventado ni ofertas con importes incorrectos.

## Persistencia e historial

Se usa el backend existente de contenido del sitio: `site_settings` en MySQL o `site-settings` en Firestore. La configuración tiene la clave `birthday-page`; cada entrada de historial tiene una clave única `birthday-history-*`. No hacen falta tablas nuevas ni migraciones manuales.

Cada guardado registra UID y email autenticados, fecha del servidor, versión y valores anteriores/nuevos de los campos modificados. Configuración e historial se confirman en una misma transacción. Las versiones impiden que dos editores se sobreescriban. El panel muestra los últimos 50 eventos; los anteriores permanecen guardados. Las entradas se incluyen en los respaldos existentes de la colección o tabla de configuración.

La revisión SQL compartida y la invalidación del caché hacen que la página pública y sus ofertas JSON-LD usen los nuevos precios después de guardar.

## Consultas

Los botones del header, menú y packs llevan a `#consulta-cumple`. El formulario envía pack, fecha y cantidad de chicos al WhatsApp de eventos `5491153258977`. El botón flotante y el WhatsApp del menú usan ese mismo destino solo en esta página. No se crea ni confirma una reserva desde la web. El popup promocional queda excluido de cumpleaños.

El evento `birthday_whatsapp_click` se envía al dataLayer existente con pack y origen, sin fecha, cantidad ni datos personales del visitante.

El header conserva la información solicitada: 9 a 13 años, Recoleta, 10 a 32 chicos. Play conserva “para grupos chicos”; no se inventó un rango propio.

## Verificación

### Sello de Google

El puntaje y la cantidad de opiniones se editan manualmente en **Admin → Cumpleaños → Sello de Google**, con los mismos permisos e historial que los precios. Valores iniciales: 4,8 estrellas y 3.516 opiniones. La web muestra siempre el signo `+` antes de la cantidad.

Las configuraciones anteriores reciben estos valores iniciales al leerlas, sin modificar precios ni reseñas. Los cambios quedan registrados con valores anteriores/nuevos y se propagan a la página después de guardar.

Google Places está eliminado: no hay consultas, temporizadores ni endpoint de Places. Se conservan el logo y el enlace público a Maps; no se requieren claves ni facturación de Google Cloud para el sello.

```powershell
node --experimental-vm-modules --test tests/birthdays.test.mjs tests/birthdays-api.test.mjs tests/birthday-render.test.mjs tests/expenses.test.mjs
node scripts/verify-birthdays-local.mjs http://127.0.0.1:3000
node scripts/local-sql.mjs build
```

La verificación SQL exige el perfil `127.0.0.1:3306/gamehouse_local_sql`, comprueba persistencia, historial, conflictos y propagación a HTML/JSON-LD en español e inglés y restaura la configuración original. Nunca utiliza la base de producción.
