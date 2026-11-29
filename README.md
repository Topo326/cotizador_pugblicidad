# Agencia Pugblicidad — Cotizador 3D (MVP)

Aplicación web interactiva con visor 3D (Three.js + WebGL) para cotizar, presentar y enviar a taller proyectos de rotulación publicitaria (**Fachadas ACM**, **Letras Corpóreas 3D**, **Cajas de Luz** y **Neón Flex**).

Construida en TypeScript + Vite con **Clean Architecture**, sin dependencias de CDN externas (funciona 100% offline tras compilar).

## Arquitectura

```text
src/
├── domain/                  # Entidades puras, catálogo y cálculos (0 imports externos)
│   ├── model/               # SignSpec, PricingConfig, Quote, catalog, types
│   └── services/            # GeometryCalculator, ElectricalCalculator, QuoteCalculator
├── application/             # Casos de uso, DTOs y puertos (interfaces)
│   ├── dto/                 # QuoteDocument, QuoteItem
│   ├── ports/               # Repositories, QuoteSequence, ClipboardPort, SignRenderer
│   └── use-cases/           # pricing, cart, draft, BuildQuoteDocument, WhatsAppMessage
├── infrastructure/          # Adaptadores concretos
│   ├── rendering/           # ThreeSignRenderer, SignModelBuilder, GraphicFactory, textures + fuente local
│   ├── storage/             # Repositorios sobre Storage (localStorage / MemoryStorage)
│   └── browser/             # BrowserClipboard
├── presentation/            # UI, estilos y estado reactivo (sin lógica de negocio)
│   ├── state/               # AppStore
│   └── views/               # CotizadorView, ClientView, TallerView, CostsView, PrintView, ViewportController, ToastView
├── shared/                  # Utilidades puras de formato (USD, escapeHtml)
└── main.ts                  # Composition Root
```

Los límites de dependencias están verificados automáticamente en `tests/architecture.test.ts`.

## Comandos

```bash
# Instalar dependencias
pnpm install

# Servidor de desarrollo
pnpm dev

# Pruebas unitarias y verificación de arquitectura
pnpm test

# Verificación de tipos TypeScript
pnpm typecheck

# Compilación de producción (dist/)
pnpm build
```

## Funcionalidades del MVP

- **Visor 3D WebGL completo**:
  - Los 4 tipos de proyecto construidos por capas reales: Fachada ACM (con alero/marquesina), Letras Corpóreas 3D, Caja de Luz y Neón Flex con tubos 3D.
  - Extrusión 3D de texto (con soporte para tildes en español) o archivos vectoriales `.SVG` (arrastrar y soltar).
  - Vista **Montada / Explodida** con leyenda dinámica por tipo de trabajo, **Cotas 3D** flotantes, modo **Noche / Día**, **Reflectores superiores** con haces de luz, **Auto-rotación** y captura **PNG**.
- **Cálculo financiero y eléctrico en tiempo real**:
  - Desglose de materiales, faja, bastidor, CNC, módulos LED 12V, transformadores con margen de seguridad +25% y reflectores 110/220V.
  - Margen de ganancia e impuestos (IVA %) configurables.
- **Vista Cliente (3D)**: presentación limpia a pantalla completa sin costos internos, selector de fondo de pared y opción para ocultar/mostrar el precio.
- **Modo Taller (TV)**: orden de producción con medidas en cm/mm, panel eléctrico destacado y checklist de 6 etapas persistente.
- **Presupuestos**: cesta multi-ítem persistente en `localStorage`, correlativo automático (`PUG-YYYY-NNNN`), texto formateado para WhatsApp y vista de impresión / PDF con captura del render 3D.
