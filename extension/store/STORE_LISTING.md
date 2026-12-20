# PisoNeto Side Panel — Ficha para Chrome Web Store y Microsoft Edge Add-ons

Textos SEO en español listos para copiar y pegar, respuestas exactas para el formulario de privacidad y guía paso a paso para publicar en **Chrome Web Store** y **Microsoft Edge Add-ons**.

---

## 1. Textos de la ficha (SEO en español)

### Nombre de la extensión (54 / 75 caracteres)
```text
PisoNeto — Calculadora ITP, Hipoteca y Alquiler España
```

### Descripción corta / Resumen (131 / 132 caracteres)
```text
Panel lateral para calcular ITP/IVA/AJD por CCAA, cuota de hipoteca y rentabilidad neta de alquiler con IRPF en España. 100% local.
```

### Categoría e idioma
- **Categoría principal**: `Productividad` (Chrome Web Store) / `Productividad` o `Herramientas` (Edge Add-ons)
- **Idioma**: `Español (España)`
- **Web oficial**: `https://pisoneto.com/`
- **Política de privacidad**: `https://pisoneto.com/politica-de-privacidad/`

### Descripción detallada (copiar y pegar)
```text
Analiza al instante si un piso te sale a cuenta mientras navegas por portales inmobiliarios en España, directamente desde el panel lateral de tu navegador.

PisoNeto permanece abierto junto a cualquier pestaña para calcular en segundos impuestos por Comunidad Autónoma, cuota de hipoteca, rentabilidad neta después de IRPF y comparar hasta 5 pisos en local sin cambiar de ventana ni crear ninguna cuenta.

QUÉ PUEDES CALCULAR EN UN CLIC

1. Gastos de compra e impuestos por Comunidad Autónoma (17 CCAA + Ceuta y Melilla)
- Escalas y tipos 2026 actualizados: ITP general y reducido orientativo, tramos progresivos (Cataluña, Aragón, Baleares, Castilla y León, Extremadura), umbrales sobre base completa (Comunidad Valenciana > 1 M€, Asturias), IGIC en Canarias, IPSI y bonificaciones de Ceuta/Melilla y exenciones forales en País Vasco.
- Calcula base imponible con valor de referencia de Catastro, IVA/IGIC + AJD en obra nueva, notaría, registro, gestoría, tasación, agencia y reforma.
- Estima al instante tu cuota hipotecaria mensual (sistema francés) y el ahorro inicial total necesario.

2. Rentabilidad neta de alquiler, IRPF 2026 y precio máximo de oferta
- Vinculado automáticamente a los gastos e hipoteca de tu pestaña de Compra (sin volver a teclear importes).
- Soporta alquiler tradicional (vivienda completa) y alquiler por habitaciones con comparativa automática de IRPF (0% temporada vs 50% vivienda habitual LAU).
- Aplica el marco de reducciones IRPF del RDL 29/2026 (del 0% al 100%), amortización fiscal del 3% prorrateada por meses ocupados y test de estrés (+1% TIN, 1 mes extra vacío y combinado).
- Muestra rentabilidad bruta, neta post-IRPF, cashflow mensual, ROCE y precio máximo de oferta para tu rentabilidad objetivo.

3. Comparador local "Mis pisos" (hasta 5 viviendas)
- Guarda hasta 5 pisos mientras comparas anuncios y ordénalos al instante por rentabilidad neta, cashflow mensual o menor ahorro inicial requerido.
- Carga cualquier piso guardado de vuelta en la calculadora con un solo clic.

4. Análisis completo y plantilla Excel en pisoneto.com
- Cuando quieras ver cuadros de amortización a 30 años, simulador de hipoteca mixta/variable o descargar nuestra plantilla Excel gratuita de 5 pestañas, abre tu escenario directamente en pisoneto.com mediante enlace seguro #hash (los datos nunca pasan por el servidor).

PRIVACIDAD TOTAL Y 100% GRATUITA
- Sin registro, sin cuenta y sin suscripciones.
- 100% ejecución local (funciona incluso sin conexión a internet).
- Permisos mínimos: únicamente "sidePanel" y "storage". PisoNeto nunca lee el contenido de las páginas web que visitas, tus pestañas abiertas ni tu historial.
- Sin anuncios, sin enlaces de afiliación y sin telemetría.
```

### Palabras clave / etiquetas (para Microsoft Edge Add-ons)
`calculadora itp espana`, `rentabilidad alquiler`, `simulador hipoteca`, `inversion inmobiliaria`, `gastos compra vivienda`, `irpf alquiler`, `cashflow inmobiliario`, `comparador pisos`

---

## 2. Respuestas de Privacidad y Permisos (Chrome Web Store)

Copia estas respuestas exactas en la pestaña **Prácticas de privacidad** para acelerar la revisión:

- **Descripción de propósito único (Single Purpose)**:
  > Ofrece un panel lateral compacto para calcular gastos de compraventa (ITP/IVA/AJD por Comunidad Autónoma), cuota de hipoteca y rentabilidad neta de alquiler con IRPF en España, permitiendo guardar hasta 5 pisos en local para compararlos.

- **Justificación del permiso `sidePanel`**:
  > Necesario exclusivamente para abrir y mostrar la calculadora de PisoNeto en el panel lateral nativo del navegador cuando el usuario hace clic en el icono de la extensión.

- **Justificación del permiso `storage`**:
  > Necesario únicamente para recordar en el dispositivo del usuario (mediante `chrome.storage.local`) su Comunidad Autónoma preferida, el tema claro/oscuro, los últimos valores introducidos y hasta 5 pisos guardados para comparar.

- **¿Utilizas código remoto? (Remote Code)**:
  > **No**. Todo el código JavaScript, CSS y motor de cálculo está empaquetado localmente dentro del ZIP de la extensión.

- **Certificación de uso de datos**:
  > Marca las casillas según la pregunta exacta del formulario (sin recopilar ni transmitir datos de usuario a servidores externos) y certifica el cumplimiento de las políticas de uso limitado.
  > **Texto aclaratorio para el revisor**: «La extensión no recopila ni transmite datos a nuestros servidores. Procesa y guarda tus valores, preferencias y hasta 5 pisos únicamente en el dispositivo mediante `chrome.storage.local`. Si eliges abrir el análisis completo en pisoneto.com, los valores se pasan en el fragmento `#hash` de la URL, que la página lee localmente en tu navegador sin enviarlo en la petición HTTP.»
  > URL de Política de privacidad: `https://pisoneto.com/politica-de-privacidad/`

---

## 3. Cómo probar en local y publicar

### Paso A — Compilar y verificar el paquete
Desde la raíz del proyecto (`InmoHubES`):
```powershell
node scripts/build-extension.mjs
node --test tests/extension.test.mjs
```
Se generan automáticamente:
- `extension/dist/` — Carpeta descomprimida para probar al instante en Chrome o Edge.
- `extension/pisoneto-extension.zip` — Paquete ZIP listo para subir a ambas tiendas (con `manifest.json` en la raíz).
- `extension/store/icon-128x128.png` — Icono oficial de tienda (`128×128` con margen transparente de 16 px).
- `extension/store/promo-440x280.png` — Mosaico promocional pequeño (`440×280`).
- `extension/store/screenshot-1280x800.png` — Captura real (`1280×800`) de `pisoneto.com` + Panel Lateral lista para subir sin marcas de terceros.

### Paso B — Probar en Chrome o Edge en 1 minuto
1. Abre `chrome://extensions` (o `edge://extensions`).
2. Activa el **Modo de desarrollador** (arriba a la derecha en Chrome; barra lateral izquierda en Edge).
3. Pulsa **Cargar descomprimida** y selecciona `extension/dist` dentro de `InmoHubES`.
4. Fija **PisoNeto** en la barra superior y haz clic en su icono azul marino con tejado verde: se abrirá el Panel Lateral.

### Paso C — Capturas para la ficha (`1280×800`)
Chrome Web Store pide al menos **1 captura de pantalla** (`1280×800` o `640×400`, PNG/JPG):
1. Pon la ventana del navegador a `1280×800`.
2. Abre un portal inmobiliario o `pisoneto.com` a la izquierda y el **Panel Lateral PisoNeto** a la derecha.
3. Haz 2 capturas:
   - Captura 1: Pestaña **Compra** mostrando ITP por CCAA, ahorro necesario y cuota hipotecaria.
   - Captura 2: Pestaña **Alquiler** o **Mis pisos** mostrando rentabilidad neta post-IRPF y comparativa de pisos guardados.

### Paso D — Subir el ZIP
1. **Microsoft Edge Add-ons** (Gratis, 0 €): Partner Center → Extensiones de Edge → Nueva extensión → sube `extension/pisoneto-extension.zip` y pega los textos de la sección 1.
2. **Chrome Web Store** (Si ya tienes cuenta de desarrollador activa, 0 € adicional; si no, 5 $ pago único): Developer Dashboard → Añadir nuevo elemento → sube `extension/pisoneto-extension.zip`, añade el icono `icon-128x128.png`, `promo-440x280.png`, tus capturas y las respuestas de la sección 2.
