<p align="center">
  <a href="https://anilez.site">
    <img src=".github/assets/banner.svg" alt="ANILEZ API — API REST de catálogo, bibliotecas y colecciones" width="100%">
  </a>
</p>

<p align="center">
  <a href="https://anilez.site"><img alt="Sitio web" src="https://img.shields.io/badge/anilez.site-visitar-946ED9?style=for-the-badge&labelColor=110F1A"></a>
  <a href="https://github.com/EdgarG1013/ANILEZ"><img alt="Frontend" src="https://img.shields.io/badge/frontend-ANILEZ-946ED9?style=for-the-badge&labelColor=110F1A"></a>
  <a href="LICENSE.md"><img alt="Licencia" src="https://img.shields.io/badge/licencia-Apache%202.0-946ED9?style=for-the-badge&labelColor=110F1A"></a>
</p>

<p align="center">
  <img alt="NestJS" src="https://img.shields.io/badge/NestJS-12-E0234E?style=flat-square&logo=nestjs&logoColor=white&labelColor=110F1A">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white&labelColor=110F1A">
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-6-2D3748?style=flat-square&logo=prisma&logoColor=white&labelColor=110F1A">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Supabase-4169E1?style=flat-square&logo=postgresql&logoColor=white&labelColor=110F1A">
  <img alt="Vitest" src="https://img.shields.io/badge/tests-Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white&labelColor=110F1A">
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-serverless-ffffff?style=flat-square&logo=vercel&logoColor=white&labelColor=110F1A">
</p>

<br>

**ANILEZ API** es el backend de [ANILEZ](https://anilez.site): gestiona las cuentas de usuario, las bibliotecas personales de anime y manga, las colecciones (grupos) y sirve el catálogo a partir de la API pública de Tenrai, con caché para no agotar su límite de peticiones.

## Contenido

- [Características](#características)
- [Stack](#stack)
- [Primeros pasos](#primeros-pasos)
- [Variables de entorno](#variables-de-entorno)
- [Scripts](#scripts)
- [Endpoints](#endpoints)
- [Formato de respuesta](#formato-de-respuesta)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Seguridad](#seguridad)
- [Despliegue](#despliegue)
- [Licencia y marca](#licencia-y-marca)

## Características

- **Autenticación completa:** registro con verificación de correo, login con contraseña, Google o Discord, recuperación de contraseña, cambio de correo y eliminación de cuenta.
- **Biblioteca personal:** títulos con estado, progreso, puntuación, favoritos, notas y etiquetas. Las portadas se respaldan en Supabase Storage.
- **Listas personalizadas:** listas con nombre propio que mezclan anime y manga y comparten el estado y el progreso de la biblioteca.
- **Títulos propios:** anime y manga creados a mano (fuera del catálogo) con la misma ficha que el detalle del catálogo, imágenes subidas a Storage y seguimiento propio.
- **Noticias y notificaciones:** noticias de MyAnimeList (vía Tenrai) con detalle completo. Cada hora una tarea guarda las nuevas, las cruza con las bibliotecas y crea notificaciones; cada usuario recibe además un resumen por correo diario o semanal (o ninguno), con baja de un clic.
- **Grupos:** colecciones con portada y listas ordenables, que admiten títulos que no están en la biblioteca.
- **Catálogo:** búsqueda con filtros, detalle de anime y manga, temporada actual, top, próximos estrenos y noticias. Usa caché en memoria y en la CDN, y una cola con reintentos hacia Tenrai.
- **Configuración validada al arrancar** con zod: si falta una variable, la API no levanta y dice cuál falta.
- **Formato de respuesta único** para éxito y error, con mensajes en español.

## Stack

- **[NestJS 12](https://nestjs.com)** sobre Express, desplegado como función serverless en **[Vercel](https://vercel.com)**
- **[Prisma 6](https://www.prisma.io)** + **PostgreSQL** (**[Supabase](https://supabase.com)**)
- **Supabase Storage** para avatares, portadas de grupos y respaldo de imágenes
- **Passport** (JWT, Google OAuth 2.0, Discord) y **bcrypt**
- **Nodemailer** para los correos transaccionales
- **class-validator** para los DTOs, **zod** para la configuración y un guard propio de límite de intentos
- **[Vitest](https://vitest.dev)** + **Supertest** para tests unitarios y e2e

## Primeros pasos

### Requisitos

- [Node.js](https://nodejs.org) 22 o superior
- [pnpm](https://pnpm.io) 10 o superior
- Un proyecto de [Supabase](https://supabase.com) (o cualquier PostgreSQL) con los buckets de Storage `imagenes-anime`, `avatars` y `portadas-grupos`

### Instalación

```bash
# 1. Clonar el repositorio
git clone https://github.com/EdgarG1013/ANILEZ-API.git
cd ANILEZ-API

# 2. Instalar dependencias y generar el cliente de Prisma
pnpm install
pnpm exec prisma generate

# 3. Configurar las variables de entorno
cp .env.example .env

# 4. Aplicar las migraciones a la base de datos
pnpm exec prisma migrate deploy

# 5. Levantar la API en modo desarrollo (http://localhost:8000/api)
pnpm start:dev
```

## Variables de entorno

Se validan al arrancar en [`src/config/entorno.ts`](src/config/entorno.ts). En el código se leen siempre con `ConfigService`, nunca con `process.env`.

| Variable | Obligatoria | Descripción |
|---|:---:|---|
| `DATABASE_URL` | ✅ | Conexión de la app (pooler de Supabase) |
| `DIRECT_URL` | | Conexión directa, usada por `prisma migrate` |
| `SUPABASE_URL` | ✅ | URL del proyecto de Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Clave `service_role` (solo en el servidor) |
| `SUPABASE_STORAGE_BUCKET` | | Bucket de imágenes del catálogo · `imagenes-anime` |
| `SUPABASE_STORAGE_BUCKET_AVATAR` | | Bucket de avatares · `avatars` |
| `SUPABASE_STORAGE_BUCKET_GRUPOS` | | Bucket de portadas de grupos · `portadas-grupos` |
| `JWT_SECRET` | ✅ | Secreto para firmar los JWT |
| `EMAIL_TOKEN_SECRET` | | Secreto de los enlaces de correo (si falta se usa `JWT_SECRET`) |
| `FRONTEND_URL` | | URL pública del frontend · `http://localhost:3000` |
| `BACKEND_URL` | | URL pública de la API con `/api` · `http://localhost:8000/api` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | ✅ | Credenciales OAuth de Google |
| `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` | ✅ | Credenciales OAuth de Discord |
| `MAIL_HOST` / `MAIL_USERNAME` / `MAIL_PASSWORD` | ✅ | Servidor SMTP |
| `MAIL_PORT` | | Puerto SMTP · `587` |
| `MAIL_FROM_ADDRESS` | | Remitente (si falta se usa `MAIL_USERNAME`) |
| `MAIL_NOTICIAS_FROM` | | Remitente de los resúmenes de noticias · `info@anilez.site` (debe estar verificado en el proveedor SMTP) |
| `CRON_SECRET` | | Secreto de las tareas programadas (16+ caracteres). Sin definir, las tareas quedan deshabilitadas |
| `PORT` | | Puerto en local · `8000` |

## Scripts

| Comando | Qué hace |
|---|---|
| `pnpm start:dev` | API en modo desarrollo con recarga |
| `pnpm nest:build` | Compila a `dist/` |
| `pnpm verificar:esm` | Comprueba que el build arranque en Vercel (sin `require()` de módulos ESM) |
| `pnpm start:prod` | Ejecuta el build compilado |
| `pnpm test` | Tests unitarios |
| `pnpm test:e2e` | Tests end-to-end (sin base de datos real) |
| `pnpm test:cov` | Cobertura |
| `pnpm lint` | Lint con oxlint |
| `pnpm format` | Formato con Prettier |
| `pnpm exec prisma migrate deploy` | Aplica las migraciones pendientes |

## Endpoints

Todas las rutas llevan el prefijo `/api`. 🔒 indica que requieren `Authorization: Bearer <token>`.

<details>
<summary><b>Autenticación</b> · <code>/auth</code></summary>

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/auth/registrar` | Crea la cuenta y envía el correo de verificación |
| `POST` | `/auth/verificar-email` | Verifica el correo con el token del enlace |
| `POST` | `/auth/iniciar-sesion` | Login con correo y contraseña |
| `POST` | `/auth/olvidar-contrasena` | Envía el enlace de restablecimiento |
| `POST` | `/auth/restablecer-contrasena` | Cambia la contraseña con el token del enlace |
| `GET` | `/auth/google` · `/auth/discord` | Inicia el login con el proveedor |
| `POST` | `/auth/oauth/intercambiar` | Canjea el código de OAuth por la sesión |
| `GET` | `/auth/perfil` 🔒 | Perfil del usuario autenticado |
| `PATCH` | `/auth/perfil` 🔒 | Cambia el nombre de usuario |
| `PATCH` | `/auth/avatar` 🔒 | Sube la foto de perfil (`multipart/form-data`, máximo 4 MB) |
| `PATCH` | `/auth/preferencias` 🔒 | Actualiza las preferencias (filtro SFW) |
| `POST` | `/auth/solicitar-cambio-correo` 🔒 | Pide el cambio de correo |
| `POST` | `/auth/confirmar-cambio-correo` 🔒 | Confirma el cambio con el token del enlace |
| `POST` | `/auth/cambiar-contrasena` 🔒 | Cambia la contraseña actual |
| `POST` | `/auth/establecer-contrasena` 🔒 | Crea una contraseña en cuentas de Google o Discord |
| `POST` | `/auth/cerrar-sesion` 🔒 | Cierra la sesión |
| `DELETE` | `/auth/cuenta` 🔒 | Elimina la cuenta y todos sus datos |

</details>

<details>
<summary><b>Biblioteca</b> · <code>/lista</code> 🔒</summary>

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/lista?medio=anime\|manga` | Títulos de la biblioteca |
| `POST` | `/lista` | Agrega un título |
| `PATCH` | `/lista/:id` | Actualiza estado, progreso, puntuación, notas… |
| `DELETE` | `/lista/:id` | Quita un título |
| `GET` | `/lista/estadisticas` | Totales por estado y favoritos |

</details>

<details>
<summary><b>Listas personalizadas</b> · <code>/listas-personalizadas</code> 🔒</summary>

Listas con nombre propio (fuera de los grupos). Cada item referencia un título de la biblioteca, así que comparte su estado, progreso y favorito.

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/listas-personalizadas` | Listas del usuario con sus items |
| `POST` | `/listas-personalizadas` | Crea una lista (`nombre` único por usuario, máximo 60 caracteres; `descripcion` opcional) |
| `PATCH` | `/listas-personalizadas/:id` | Renombra o cambia la descripción |
| `DELETE` | `/listas-personalizadas/:id` | Elimina la lista (los títulos siguen en la biblioteca) |
| `POST` | `/listas-personalizadas/:id/items` | Agrega un título de la biblioteca (`entradaId`) |
| `PATCH` | `/listas-personalizadas/:id/items` | Reordena (`entradaIds` en el orden deseado) |
| `DELETE` | `/listas-personalizadas/:id/items/:entradaId` | Quita el título de la lista |

</details>

<details>
<summary><b>Títulos propios</b> · <code>/titulos-propios</code> 🔒</summary>

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/titulos-propios` | Resumen de los títulos del usuario (sin la ficha completa) |
| `GET` | `/titulos-propios/:id` | Ficha completa y seguimiento |
| `POST` | `/titulos-propios` | Crea un título (`medio`, `datos` con la forma del detalle del catálogo; solo `datos.titulo` es obligatorio). Máximo 300 por usuario |
| `PATCH` | `/titulos-propios/:id` | Reemplaza la ficha (`datos`) y/o cambia el seguimiento (`estado`, `progreso`, `puntuacion`, `favorito`, `notas`) |
| `DELETE` | `/titulos-propios/:id` | Elimina el título y las imágenes que se subieron para él |
| `POST` | `/titulos-propios/imagenes` | Sube una imagen (`archivo`, máx. 4 MB) a `propios/{usuario}/` y devuelve su URL. 40 cada 10 min |

</details>

<details>
<summary><b>Noticias</b> · <code>/noticias</code> (público, cacheado en la CDN)</summary>

Noticias de MyAnimeList vía Tenrai, en inglés.

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/noticias` | Listado paginado (`pagina`, `q`, `etiqueta`, `sfw`) |
| `GET` | `/noticias/etiquetas` | Etiquetas más usadas |
| `GET` | `/noticias/:id` | Noticia completa (HTML original) y títulos relacionados |
| `GET` | `/noticias/biblioteca` 🔒 | Noticias de los títulos de la biblioteca del usuario |

</details>

<details>
<summary><b>Notificaciones</b> · <code>/notificaciones</code> 🔒</summary>

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/notificaciones` | Las más recientes y cuántas hay sin leer |
| `PATCH` | `/notificaciones/:id/leida` | Marca una como leída |
| `PATCH` | `/notificaciones/leidas` | Marca todas como leídas |
| `GET` · `POST` | `/notificaciones/baja?u=&f=` | Baja de los correos con el enlace firmado del correo (sin sesión). `GET` pide confirmar; `POST` la aplica (también la usa `List-Unsubscribe-Post`) |

Las preferencias (`notifNoticias`, `correoNoticias`: `nunca` · `diario` · `semanal`) se cambian con `PATCH /auth/preferencias`.

</details>

<details>
<summary><b>Tareas programadas</b> · <code>/tareas/noticias</code> (<code>Authorization: Bearer CRON_SECRET</code>)</summary>

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/tareas/noticias/sincronizar` | Guarda las noticias nuevas y crea las notificaciones |
| `POST` | `/tareas/noticias/correos` | Envía los resúmenes por correo que ya tocan |

Las llama cada hora el workflow `.github/workflows/noticias.yml`. Cada llamada trabaja ~9 s y responde `pendientes: true` si quedó trabajo, para que el workflow la repita.

</details>

<details>
<summary><b>Grupos</b> · <code>/grupo</code> 🔒</summary>

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/grupo` | Grupos del usuario con sus listas |
| `POST` | `/grupo` | Crea un grupo |
| `PATCH` | `/grupo/:id` | Edita título, descripción y etiquetas |
| `DELETE` | `/grupo/:id` | Elimina el grupo |
| `POST` | `/grupo/:id/portada` | Sube la portada (`multipart/form-data`, máximo 4 MB) |
| `GET` · `POST` | `/grupo/:id/listas` | Lista o crea listas dentro del grupo |
| `PATCH` · `DELETE` | `/grupo/listas/:listaId` | Renombra/reordena o elimina una lista |
| `POST` | `/grupo/listas/:listaId/items` | Agrega un título a la lista |
| `PATCH` | `/grupo/listas/:listaId/items` | Reordena los títulos |
| `DELETE` | `/grupo/listas/:listaId/items/:medio/:tenraiId` | Quita un título de la lista |

</details>

<details>
<summary><b>Catálogo</b> · <code>/catalogo</code> (público, cacheado en la CDN)</summary>

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/catalogo/anime` · `/catalogo/manga` | Búsqueda con filtros (`q`, `tipo`, `genero`, `anio`, `estado`, `orden`, `pagina`…) |
| `GET` | `/catalogo/anime/:id` · `/catalogo/manga/:id` | Detalle completo |
| `GET` | `/catalogo/:medio/:id` | Información básica |
| `GET` | `/catalogo/hero` | Destacados del carrusel principal |
| `GET` | `/catalogo/temporada` · `/catalogo/proximos` | En emisión y próximos estrenos |
| `GET` | `/catalogo/top-anime` · `/catalogo/top-manga` | Más populares |
| `GET` | `/catalogo/noticias` | Noticias de la industria |
| `GET` | `/catalogo/buscar?q=` | Búsqueda global (anime + manga) |
| `GET` | `/catalogo/seasons/:year/:season` | Anime de una temporada concreta |

</details>

## Formato de respuesta

Todas las respuestas siguen el mismo formato ([`respuesta.interceptor.ts`](src/compartido/respuesta.interceptor.ts) y [`excepciones.filter.ts`](src/compartido/excepciones.filter.ts)):

```jsonc
// Éxito
{ "ok": true, "mensaje": "Contraseña actualizada exitosamente", "data": { /* … */ } }

// Error
{ "ok": false, "statusCode": 400, "mensaje": "correo must be an email", "errores": ["correo must be an email"] }
```

`mensaje` siempre es un texto listo para mostrar al usuario; `errores` aparece cuando la validación encuentra más de un problema. Los errores no controlados responden un `500` genérico, sin detalles internos.

## Estructura del proyecto

```text
src/
├── autenticacion/        # Registro, login, OAuth, perfil, correos y tokens
│   ├── estrategias/      # Passport: JWT, Google, Discord
│   ├── guards/
│   └── dto/
├── lista/                # Biblioteca personal
├── lista-personalizada/  # Listas personalizadas (sección propia del panel)
├── titulo-propio/        # Títulos propios (anime y manga creados a mano)
├── grupo/                # Grupos, sus listas e items
├── catalogo/             # Catálogo (Tenrai) con caché
├── noticias/             # Noticias, notificaciones, resumen por correo y tareas programadas
├── compartido/           # Interceptor de respuesta, filtro de errores, validación de imágenes, cliente de Tenrai
├── config/entorno.ts     # Esquema y validación de variables de entorno
├── supabase/             # Cliente único de Supabase Storage
├── prisma/               # PrismaService
├── app.module.ts         # Módulo raíz: configuración global
└── main.ts               # Arranque (local) y handler serverless (Vercel)
prisma/
├── schema.prisma
└── migrations/
test/                     # Tests e2e
```

## Seguridad

- Contraseñas con **bcrypt** y tokens de restablecimiento hasheados que expiran en 1 hora.
- **Verificación de correo** obligatoria antes del primer login con contraseña.
- **OAuth seguro:** solo se vinculan cuentas cuyo correo fue verificado por el proveedor, y el token nunca viaja en la URL.
- **Invalidación de sesiones** (`sesion_version`): cambiar o restablecer la contraseña o el correo cierra las demás sesiones.
- **Rate limiting** en los endpoints de autenticación.
- **Subidas validadas** por contenido real (magic numbers), con un máximo de 4 MB.
- Respuestas privadas con `Cache-Control: private, no-store`; solo el catálogo público se cachea en la CDN.

¿Encontraste una vulnerabilidad? Por favor, repórtala de forma privada al autor en lugar de abrir un issue público.

## Despliegue

La API corre en **[Vercel](https://vercel.com)** como función serverless: `api/index.js` reexporta el handler compilado en `dist/main.js` y `vercel.json` redirige todas las rutas hacia él.

1. Configura las [variables de entorno](#variables-de-entorno) en el proyecto de Vercel.
2. **Antes de desplegar una versión con migraciones nuevas**, aplícalas: `pnpm exec prisma migrate deploy`.
3. Para las noticias: define `CRON_SECRET` en Vercel y el mismo valor como secreto `CRON_SECRET` del repositorio en GitHub (el workflow `noticias.yml` corre desde `main`).
4. Cada push a la rama de producción compila (`pnpm nest:build`), verifica que las dependencias sean compatibles con el runtime (`pnpm verificar:esm`) y despliega.

> [!IMPORTANT]
> El frontend y la API deben desplegarse en versiones compatibles: el formato de respuesta y el flujo de OAuth dependen de ambos lados.

## Licencia y marca

El código se distribuye bajo la licencia **Apache 2.0**. El nombre **ANILEZ**, sus logotipos e identidad visual son propiedad del autor y no están cubiertos por esa licencia. Consulta [LICENSE.md](LICENSE.md) para los detalles.

Los datos del catálogo provienen de [Tenrai](https://api.tenrai.org) y pertenecen a sus respectivos dueños.

<br>

<p align="center">
  <img src=".github/assets/isotipo.svg" alt="" width="56"><br>
  <sub>Parte del proyecto <a href="https://anilez.site">ANILEZ</a>.</sub>
</p>
