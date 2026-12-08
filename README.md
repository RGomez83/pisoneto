# PisoNeto (`pisoneto.com`) — Hub de Calculadoras e Inversión Inmobiliaria en España

Web estática 100% gratuita, sin dependencias externas ni consumo de IA en tiempo de ejecución, diseñada para compilar a `dist/` y desplegar en **Cloudflare Pages** (0 €/mes en Fase 1).

## Características de Fase 1
- **4 calculadoras interactivas locales en el navegador** (sin backend ni registro):
  - **Gastos de compra e impuestos** (`/gastos-compra-vivienda/`): ITP por tramos progresivos o tipo fijo, IVA/IGIC/IPSI y AJD en las 17 Comunidades Autónomas + Ceuta y Melilla, valor de referencia de Catastro y gastos de Ley Hipotecaria 5/2019.
  - **Rentabilidad neta de alquiler** (`/rentabilidad-alquiler/`): modo **tradicional** y **por habitaciones**, OPEX realistas, hipoteca, amortización fiscal del 3% sobre construcción, IRPF y reducciones vigentes (50%, 60%, 70%, 90% y 0%).
  - **Simulador de hipoteca y amortización** (`/simulador-hipoteca/`): hipoteca fija, variable o mixta, tabla anual hasta 30 años y ahorro exacto en intereses y meses por amortización anticipada (reducción de plazo o cuota).
  - **Esfuerzo hipotecario y entrada necesaria** (`/esfuerzo-hipotecario/`): techo máximo por ingresos (regla del 30-35%) frente a techo real por ahorros (entrada + impuestos según CCAA).
- **6 páginas SEO por Comunidades Autónomas** (`/comunidades/cataluna/`, `madrid`, `andalucia`, `comunidad-valenciana`, `pais-vasco`, `canarias`) con calculadora preseleccionada.
- **3 comparativas neutrales** (`/comparativas/hipoteca-fija-vs-mixta-vs-variable/`, `alquiler-tradicional-vs-habitaciones`, `mejores-herramientas-propietarios`).
- **Plantilla Excel / Google Sheets nativa** (`/plantillas/excel-inversion-inmobiliaria/`): archivo `.xlsx` de 5 pestañas sin macros con fórmulas vivas (`PisoNeto-Analisis-Inversion-Inmobiliaria-ES.xlsx`).
- **Páginas legales e informativas**: `/sobre-nosotros/`, `/politica-de-privacidad/` y `404.html`.

## Comandos en Windows PowerShell
> Nota: En entornos Windows donde PowerShell bloquea archivos `.ps1` (como `npm.ps1`), ejecuta siempre `node` directamente:

```powershell
# 1. Generar la plantilla .xlsx (5 pestañas con fórmulas vivas)
node scripts/generate-template.mjs

# 2. Compilar el sitio estático completo en dist/
node scripts/build.mjs

# 3. Ejecutar la batería completa de tests automatizados
node --test tests/calculators.test.mjs tests/build.test.mjs tests/verify-xlsx.test.mjs

# 4. Levantar servidor local en http://127.0.0.1:4174/
node scripts/dev-server.mjs
```

## Despliegue en Cloudflare Pages (GitHub `RGomez83`)
1. Subir el repositorio a GitHub (`RGomez83`).
2. En **Cloudflare Pages** → *Create application* → *Connect to Git*:
   - **Build command**: `node scripts/build.mjs`
   - **Build output directory**: `dist`
   - **Environment variable (opcional)**: `NODE_VERSION = 22` (o `20`)
3. Conectar el dominio (`pisoneto.com`) y enviar `https://pisoneto.com/sitemap.xml` en **Google Search Console**.
