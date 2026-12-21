# Checklist de SEO Técnico y Despliegue con Dominio Propio — Pugblicidad

Guía paso a paso para migrar desde la URL por defecto de GitHub Pages (`https://topo326.github.io/cotizador_pugblicidad`) hacia un dominio propio (ejemplo: `https://pugblicidad.com`) manteniendo intactos SEO, CORS, cookies y rastreabilidad.

---

## 1. Compra y configuración del dominio propio

- [ ] Comprar el dominio principal (ej. `pugblicidad.com` o `pugblicidad.com.ve`) en un registrador confiable (Cloudflare Registrar, Namecheap, Porkbun, etc.).
- [ ] Agregar el dominio a **Cloudflare** (plan gratuito) y actualizar los *nameservers* en el registrador.
- [ ] Configurar registros DNS en Cloudflare:
  - **Frontend** (GitHub Pages o Cloudflare Pages):
    - Si usas **GitHub Pages**: crear `A` records hacia las IPs oficiales de GitHub Pages para `@` y `CNAME` para `www` apuntando a `topo326.github.io`, luego configurar el dominio en *Settings → Pages → Custom domain* y activar *Enforce HTTPS*.
    - Si usas **Cloudflare Pages**: conectar el repo o subir `dist/` y asignar el dominio personalizado.
  - **Backend API** (Render, opcional subdominio):
    - Crear `CNAME` para `api` apuntando al hostname de Render (ej. `tu-backend.onrender.com`).

---

## 2. SSL/TLS y redirecciones en Cloudflare

- [ ] En **SSL/TLS → Overview**, seleccionar modo **Full (strict)** una vez emitido el certificado en el origen.
- [ ] Activar **Always Use HTTPS** en *SSL/TLS → Edge Certificates*.
- [ ] Configurar **Redirect Rule** (301 permanente) para unificar host canónico:
  - Ejemplo: redirigir `https://www.pugblicidad.com/*` → `https://pugblicidad.com/${1}`.
- [ ] Verificar que la URL final responda `200 OK` sin cadenas de redirección (`http://` → `https://www.` → `https://`).

---

## 3. Variables de entorno (Frontend y Backend)

### Frontend (GitHub Actions → *Settings → Secrets and variables → Actions → Variables*)
- [ ] Definir `VITE_SITE_URL` con la URL pública canónica **sin `/` final**:
  ```
  VITE_SITE_URL=https://pugblicidad.com
  ```
  Durante `pnpm run build`, `vite.config.ts` reemplaza automáticamente `https://topo326.github.io/cotizador_pugblicidad` en:
  - `dist/index.html` (`canonical`, `og:url`, `og:image`, `twitter:image`, JSON-LD)
  - `dist/robots.txt`
  - `dist/sitemap.xml`
  - `dist/llms.txt`
- [ ] Confirmar `VITE_API_URL` apuntando al backend HTTPS (ej. `https://api.pugblicidad.com` o `https://tu-backend.onrender.com`).

### Backend (Render → *Environment*)
- [ ] Actualizar `ALLOWED_ORIGINS` (separados por coma, nunca `*`):
  ```
  ALLOWED_ORIGINS=https://pugblicidad.com,https://topo326.github.io
  ```
- [ ] Configurar `COOKIE_SAME_SITE`:
  - **`None`**: si frontend y backend viven en dominios distintos (`pugblicidad.com` → `onrender.com`, siempre sobre HTTPS).
  - **`Lax`**: si ambos comparten el mismo dominio raíz (`pugblicidad.com` → `api.pugblicidad.com`).
  - **`Strict`**: solo si todo opera en el mismo origen exacto.
- [ ] Guardar y redeployar tanto el backend como el workflow de GitHub Pages (`static.yml`).

---

## 4. Verificación de activos SEO post-despliegue

- [ ] Comprobar que responden `200 OK` con el dominio nuevo:
  - `https://<dominio>/robots.txt`
  - `https://<dominio>/sitemap.xml`
  - `https://<dominio>/llms.txt`
  - `https://<dominio>/images/carrusel/hablador-acrilico-qr-dorado.webp` (`og:image`)
- [ ] Inspeccionar el código fuente HTML publicado y confirmar:
  - `<link rel="canonical" href="https://<dominio>/" />`
  - `og:url`, `og:image`, `twitter:image` apuntando al dominio nuevo
  - JSON-LD `LocalBusiness` con `areaServed` (Venezuela, Zulia, Maracaibo, San Francisco, Cabimas, Barquisimeto) y `sameAs` de Instagram oficial.
- [ ] Validar el JSON-LD en **Google Rich Results Test** (`https://search.google.com/test/rich-results`) sin errores críticos.
- [ ] Validar previsualización social (Open Graph / Twitter Card) en **opengraph.xyz** o depuradores de Meta/WhatsApp.

---

## 5. Alta en Google Search Console

- [ ] Crear propiedad de tipo **Dominio** en Google Search Console (`pugblicidad.com`).
- [ ] Verificar propiedad agregando el registro `TXT` que entrega Google en el DNS de Cloudflare.
- [ ] Ir a **Sitemaps** y enviar `https://<dominio>/sitemap.xml`.
- [ ] Usar **Inspección de URLs** sobre `https://<dominio>/` y solicitar indexación inicial.
- [ ] Revisar semanalmente cobertura, Core Web Vitals y consultas locales (Maracaibo, Zulia, San Francisco, Cabimas, Barquisimeto).
