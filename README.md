# Autenticación Stateless con JWT (RS256) y Simulación de Microservicios

Sistema desacoplado en Node.js/Express que simula un servidor de identidad
(firma con llave privada RSA) y dos microservicios autónomos
(`service-alpha`, `service-beta`) que verifican la identidad únicamente con
la llave pública, sin consultar al emisor.

## Arquitectura

- `services/jwt.service.js` — firmado y verificación de tokens (RS256/HS256).
- `middlewares/auth.middleware.js` — extracción del Bearer token y control
  de excepciones (token ausente, expirado, firma/algoritmo inválido).
- `controllers/auth.controller.js` — simula el servidor de identidad
  centralizado, emite el token.
- `controllers/resource.controller.js` — simula los recursos privados de
  cada microservicio.
- `routes/` — define `POST /auth/token`, `GET /v1/service-alpha/private`,
  `GET /v1/service-beta/private`.

## Puesta en marcha

```bash
npm install
bash keypair.sh          # genera private.pem y public.pem
cp .env.example .env     # ajustar JWT_ALGORITHM=RS256 y rutas de llaves
node index.js
```

## Pruebas

```bash
# 1. Generar token
curl -X POST http://localhost:3000/auth/token \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

# 2. Acceder a ambos microservicios con el token
curl http://localhost:3000/v1/service-alpha/private -H "Authorization: Bearer <TOKEN>"
curl http://localhost:3000/v1/service-beta/private  -H "Authorization: Bearer <TOKEN>"

# 3. Esperar 1 minuto y repetir -> 401 Token expirado
```

## Investigación Teórica: Refresh Tokens

### 1. ¿Cómo resuelve un Refresh Token la experiencia de usuario sin comprometer la seguridad de los servicios distribuidos?

El Access Token (JWT) se mantiene de vida corta (en esta práctica, 1
minuto) precisamente porque es stateless: una vez emitido, ningún
microservicio puede revocarlo antes de su expiración, ya que la
verificación es local contra la llave pública y no consulta al servidor de
identidad. Cuanto más corta la vida del Access Token, menor la ventana de
riesgo si es robado (XSS, log filtrado, MITM, etc.), pero mayor la
fricción para el usuario si tuviera que reautenticarse cada minuto.

El Refresh Token resuelve esa tensión separando responsabilidades:

- El **Access Token** sigue siendo stateless, de vida corta, y es el que
  viaja en cada request hacia los microservicios (Alpha, Beta, etc.). Estos
  jamás necesitan saber nada del Refresh Token.
- El **Refresh Token** es de vida larga, pero es opaco/stateful: solo el
  servidor de identidad centralizado lo conoce, lo puede validar contra un
  almacén (DB/Redis) y lo puede revocar en cualquier momento (logout,
  compromiso de cuenta, rotación de llaves).

Cuando el Access Token expira, el cliente no le pide credenciales de nuevo
al usuario: envía el Refresh Token al endpoint de identidad (p. ej.
`POST /auth/refresh`), que lo valida contra su almacén, comprueba que no
fue revocado ni reutilizado, y emite un Access Token nuevo (e
idealmente rota el Refresh Token, invalidando el anterior — *refresh
token rotation*). Así:

- La UX no se rompe: la renovación es transparente, sin pedir login.
- La seguridad no se compromete: el artefacto que viaja constantemente
  hacia los microservicios (el Access Token) sigue expirando rápido y es
  imposible de revocar individualmente, pero el artefacto de larga
  duración (el Refresh Token) sí es revocable porque vive en un único
  punto centralizado con estado — el costo de mantener estado se paga solo
  en el servidor de identidad, no en cada microservicio, preservando el
  diseño stateless del resto del ecosistema.
- Si el Refresh Token es robado y reutilizado tras haber sido rotado, el
  servidor de identidad puede detectar el reuso y revocar toda la cadena
  de tokens asociada a esa sesión.

### 2. ¿Dónde debe almacenarse y gestionarse el ciclo de vida del Refresh Token?

El Refresh Token debe gestionarse principalmente en el **servidor**, con
persistencia limitada en el cliente:

- **Servidor (autoritativo):** el servidor de identidad debe persistir un
  registro del Refresh Token (o su hash) asociado al usuario/dispositivo,
  con metadatos (fecha de emisión, expiración, estado revocado/activo,
  generación para rotación). Esto es lo que permite revocación real,
  detección de reuso y control de sesiones activas — algo que un JWT
  stateless puro no puede ofrecer.
- **Cliente (transporte/posesión):** el Refresh Token debe almacenarse en
  una **cookie HttpOnly, Secure y SameSite=Strict/Lax**, nunca en
  `localStorage` ni `sessionStorage`. Al ser HttpOnly, no es accesible
  desde JavaScript, lo que mitiga robo vía XSS; `Secure` garantiza que solo
  viaje por HTTPS; `SameSite` mitiga CSRF al impedir que se adjunte en
  requests cross-site. El Access Token, en cambio, puede mantenerse en
  memoria (no en storage persistente) en el cliente, ya que su vida es tan
  corta que el riesgo de exfiltración es mucho menor.

En resumen: el **ciclo de vida** (emisión, validación, revocación, rotación)
lo gestiona el servidor de identidad de forma centralizada y con estado;
el **almacenamiento físico** en el cliente debe limitarse a una cookie
segura HttpOnly que el navegador adjunta automáticamente solo al endpoint
de refresh, nunca expuesto a código JavaScript de terceros ni a otros
microservicios.

---

## Observabilidad y Error Tracking con Sentry

Esta práctica añade monitoreo en tiempo real con **Sentry** (`@sentry/node`),
diferenciando **fallos operacionales** de **errores de lógica**.

### Configuración

```bash
npm install
cp .env.example .env   # completa SENTRY_DSN con el DSN de tu proyecto en sentry.io
npm start
```

| Variable                    | Descripción                                     |
| --------------------------- | ----------------------------------------------- |
| `SENTRY_DSN`                | DSN público del proyecto Node.js en sentry.io   |
| `SENTRY_ENVIRONMENT`        | Entorno lógico (`development`, `production`...)  |
| `SENTRY_TRACES_SAMPLE_RATE` | Muestreo de performance (0–1)                   |

> ⚠️ `.env` está en `.gitignore` y nunca se sube. Solo se versiona
> `.env.example` con las claves vacías.

### Instrumentación (el orden importa)

1. `src/instrument.js` ejecuta `Sentry.init()` leyendo DSN y entorno desde `process.env`.
2. En `index.js`, `import './src/instrument.js'` es la **primera línea**, antes de Express.
3. `Sentry.setupExpressErrorHandler(app)` se registra **después de las rutas** y
   antes del middleware de error personalizado.

### Diferenciación Lógico vs. Operacional

| Caso                              | HTTP | ¿Sentry?                  | Dónde                       |
| --------------------------------- | ---- | ------------------------- | --------------------------- |
| Token ausente / expirado          | 401  | No                        | `auth.middleware.js`        |
| Token malformado / inválido       | 403  | No                        | `auth.middleware.js`        |
| Credenciales inválidas            | 401  | No                        | `auth.controller.js`        |
| Fallo BDD en **service-alpha**    | 500  | Sí (automático)           | `resource.controller.js`    |
| Error interno en **service-beta** | 500  | Sí (`captureException`)   | `resource.controller.js`    |

Los errores **lógicos** retornan respuestas limpias y no se lanzan, por lo que
nunca llegan al manejador de Sentry. Los **operacionales** se propagan (alpha)
o se capturan explícitamente con tags y contexto (beta).

### Contexto enviado desde service-beta

- **Tags:** `service=service-beta`, `endpoint=/v1/service-beta/private`
- **Extra:** `userId` (claim `sub`) y `userName` del JWT — sin datos sensibles.
