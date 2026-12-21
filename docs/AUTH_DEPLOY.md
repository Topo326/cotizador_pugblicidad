# Autenticación, Cookies y Despliegue (Cross-Origin → Dominio Propio)

Este documento describe la arquitectura actual de sesiones de **Agencia Pugblicidad** (`cotizador_pugblicidad`) y los ajustes exactos al migrar a un dominio propio bajo Cloudflare.

---

## 1. Arquitectura actual (cross-origin)

- **Frontend estático**: `https://topo326.github.io` (GitHub Pages).
- **Backend API**: `https://cotizador-pugblicidad.onrender.com` (Render).
- **Transporte de sesión**:
  1. **Cookie `HttpOnly`** (`pug_session`, y `pug_staff_gate` para la puerta de acceso del taller):
     - En producción (`NODE_ENV=production`) se emite por defecto con `HttpOnly; SameSite=None; Secure; Path=/`, indispensable para que el navegador envíe la cookie entre orígenes distintos (`github.io` → `onrender.com`).
     - En desarrollo local (`NODE_ENV !== 'production'`) se emite por defecto con `SameSite=Strict`.
     - El atributo `SameSite` es configurable vía la variable de entorno `COOKIE_SAME_SITE` (`strict` | `lax` | `none`). Siempre que el valor efectivo sea `None`, el servidor añade `; Secure` de forma incondicional.
  2. **`MemoryTokenStore` + `Authorization: Bearer`**:
     - El token devuelto en `POST /api/auth/login` se conserva **solo en memoria** dentro de la pestaña actual (nunca se persiste en `localStorage` ni `sessionStorage`) y se envía en `Authorization: Bearer` junto a `credentials: 'include'`.
     - Esto actúa como respaldo si un navegador bloquea cookies de terceros en peticiones cross-origin.

---

## 2. Bandera `SESSION_HINT_KEY` (`pugblicidad.session_hint`)

Para evitar un `401 Unauthorized` ruidoso en la consola cuando un visitante anónimo abre la landing pública:

- `OperationsStore` guarda únicamente la bandera booleana `'1'` en `localStorage` bajo la clave `pugblicidad.session_hint` tras un login exitoso.
- **Nunca** almacena tokens, contraseñas, usuarios ni roles en `localStorage`.
- Al arrancar (`restoreSession()`), si la bandera no está presente, no se dispara `GET /api/auth/me`.
- Si la bandera está presente, se ejecuta `GET /api/auth/me` para validar la sesión real contra el servidor.
- La bandera se elimina en `logout()`, ante cualquier `401` (`handleUnauthorized()`), o cuando `restoreSession()` recibe `null`/error.

---

## 3. Validación real en servidor (RBAC vivo)

La bandera del cliente y cualquier estado en memoria del frontend son **exclusivamente de UX**. En **cada** petición protegida:

1. El servidor extrae el token desde `Authorization: Bearer` o desde la cookie `pug_session`.
2. Calcula su hash SHA-256 y consulta `sesiones_empleados JOIN empleados JOIN roles` en la base de datos.
3. Verifica en vivo `logout_at IS NULL`, `expires_at > now` y `empleados.activo = 1`.
4. Aplica RBAC usando el rol **actual** almacenado en DB (cambios de rol o desactivación de empleados surten efecto inmediato en la siguiente petición).

---

## 4. Migración a dominio propio en Cloudflare

Cuando el frontend y el backend compartan dominio raíz, endurece `COOKIE_SAME_SITE` y `ALLOWED_ORIGINS` en Render (sin cambios de código):

### Opción A — Subdominio API (`api.tudominio.com`)

Frontend en `https://tudominio.com` (y opcional `https://www.tudominio.com`), backend en `https://api.tudominio.com`:

```env
NODE_ENV=production
COOKIE_SAME_SITE=Lax
ALLOWED_ORIGINS=https://tudominio.com,https://www.tudominio.com
```

### Opción B — Proxy same-origin en Cloudflare Workers / Pages

El mismo origen `https://tudominio.com` sirve el frontend y reenvía `/api/*` hacia el backend:

```env
NODE_ENV=production
COOKIE_SAME_SITE=Strict
ALLOWED_ORIGINS=https://tudominio.com
```

*(En la Opción B también se debe compilar el frontend con `VITE_API_URL` vacío o igual a `https://tudominio.com` para realizar llamadas same-origin.)*

---

## 5. Prohibición estricta de CORS wildcard (`*`)

- **Nunca** configures `ALLOWED_ORIGINS=*` junto con credenciales (`credentials: 'include'` / `Access-Control-Allow-Credentials: true`).
- El backend filtra explícitamente cualquier `*` en `resolveAllowedOrigins()` y responde `403 Forbidden` en preflight `OPTIONS` para cualquier origen no listado.
- Esta garantía está cubierta por la prueba automatizada en `server/tests/security.test.ts`.
