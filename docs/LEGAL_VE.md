# Cumplimiento Legal — República Bolivariana de Venezuela (Pugblicidad)

- **Versión de documentos:** `2026-01`
- **Fecha de actualización:** `23 de diciembre de 2026`
- **Jurisdicción:** Maracaibo, Estado Zulia, República Bolivariana de Venezuela

## 1. Documentos legales implementados

| ID (`LegalDocId`) | Título | Cobertura principal |
| --- | --- | --- |
| `privacidad` | Política de Privacidad y Seguridad de la Información | Responsable, categorías de datos, finalidades (cotización, fabricación, seguimiento, facturación SENIAT), controles técnicos de seguridad, derechos de habeas data (Art. 28 CRBV), conservación y no comercialización. |
| `terminos` | Términos y Condiciones de Uso y Contratación | Consentimiento electrónico, naturaleza referencial del cotizador 3D en USD, producción personalizada a medida, aprobación de arte, anticipos, garantías, no devolución tras inicio de fabricación (salvo defecto imputable), propiedad intelectual (`.SVG`/logos), confidencialidad de código de comanda, uso aceptable y jurisdicción Maracaibo. |
| `cookies` | Política de Cookies y Almacenamiento Local | Explicación de cookies HTTP y `localStorage`/`sessionStorage`, categorías, inventario exacto de 8 entradas (`0` rastreadores de terceros activos), revocación mediante **Configurar preferencias de cookies** y gestión desde navegador. |

## 2. Arquitectura y seguridad de renderizado

- **Contenido estructurado:** [`src/presentation/legal/legalContent.ts`](../src/presentation/legal/legalContent.ts) (`LEGAL_VERSION`, `LEGAL_UPDATED_AT`, `COOKIE_INVENTORY`, `LEGAL_DOCUMENTS`).
- **Vista de presentación:** [`src/presentation/views/LegalView.ts`](../src/presentation/views/LegalView.ts).
  - Construye todo el DOM exclusivamente con `document.createElement`, `textContent` y `replaceChildren()` (cero uso de `innerHTML`).
  - Utiliza `<h2>` como título principal del documento para preservar un único `<h1>` en `index.html`.
  - Incluye tabla responsiva (`legal-table-wrap` > `legal-table`) y botón para abrir la configuración de cookies (`onOpenCookieSettings`).

## 3. Marco normativo venezolano referenciado

| Norma | Referencia | Aplicación en la plataforma |
| --- | --- | --- |
| Constitución de la República Bolivariana de Venezuela (CRBV) | Arts. 28, 48, 60 y 117 | Habeas data (acceso, actualización, rectificación y supresión), inviolabilidad de comunicaciones, privacidad e intimidad, e información clara y no engañosa al usuario/consumidor. |
| Ley Especial contra los Delitos Informáticos (LECDI) | G.O. N.º 37.313 — Arts. 6, 7, 11, 20, 21 y 22 | Prohibición de acceso indebido, sabotaje, espionaje informático, violación y revelación indebida de datos/comunicaciones; respaldo del deber de resguardo técnico. |
| Decreto con Fuerza de Ley sobre Mensajes de Datos y Firmas Electrónicas | G.O. N.º 37.148 — Arts. 4, 15 y 16 | Eficacia probatoria, validez y atribuibilidad del consentimiento electrónico, aceptaciones y registros digitales. |
| Ley Orgánica de Telecomunicaciones (LOTEL) | Marco general vigente | Principios de confidencialidad e integridad en comunicaciones electrónicas. |
| Ley sobre el Derecho de Autor | G.O. N.º 4.638 Ext. | Garantía de titularidad o autorización sobre logotipos, imágenes y archivos `.SVG` suministrados por el cliente. |
| Normativa tributaria SENIAT | Vigente | Facturación formal sujeta a validación final del presupuesto definitivo (el cotizador 3D es referencial). |

## 4. Medidas técnicas de seguridad reflejadas

- Comunicación cifrada mediante **HTTPS/TLS**.
- Contraseñas del personal almacenadas con hash **`scrypt`**.
- Cookies de sesión **`HttpOnly`** gestionadas por servidor (`pug_session`, `pug_staff_gate`).
- Control de acceso **RBAC** validado en base de datos y servidor.
- **Enmascaramiento de nombres** en la vista pública de consulta de comandas.
- **Consultas parametrizadas** para mitigación de inyección SQL.
- **CSP**, renderizado seguro anti-**XSS** y protección anti-**CSRF**.
- **Rate limiting** en endpoints sensibles contra fuerza bruta y abuso.

## 5. Flujo de consentimiento e inventario de almacenamiento

- Registro de consentimiento almacenado en `localStorage` bajo `pugblicidad.cookie_consent` (12 meses).
- Categorías soportadas:
  - **Estrictamente necesarias:** `pug_session`, `pug_staff_gate`, `pugblicidad.cookie_consent`.
  - **Preferencias:** `pugblicidad.theme`, `pugblicidad.session_hint`, `pugblicidad.staff_gate`, `Borrador y cesta del cotizador 3D`.
  - **Analítica:** sin rastreadores activos (`0` cookies de terceros).
- El usuario puede revocar o actualizar preferencias en cualquier momento desde el botón **Configurar preferencias de cookies** en la pestaña **Política de Cookies**.

## 6. Checklist pendiente antes del lanzamiento comercial oficial

- [ ] Completar **Razón social exacta** (reemplazar marcador `[COMPLETAR RAZÓN SOCIAL / RIF / DOMICILIO FISCAL]` en `legalContent.ts`).
- [ ] Completar **RIF** vigente registrado ante el SENIAT.
- [ ] Completar **Domicilio fiscal completo** en Maracaibo, Estado Zulia, Venezuela.
- [ ] Definir y publicar **correo legal / canal oficial** para solicitudes de habeas data e incidentes de seguridad (reemplazar `[COMPLETAR CORREO LEGAL]`).
- [ ] Realizar **revisión final por abogado venezolano colegiado** antes de publicar comercialmente.
