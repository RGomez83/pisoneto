# Guía de uso — Plantilla PisoNeto Análisis de Inversión Inmobiliaria (España)

Archivo: `PisoNeto-Analisis-Inversion-Inmobiliaria-ES.xlsx`

## Compatibilidad
- **Microsoft Excel** (Windows / Mac / Web): abrir directamente. Las fórmulas se recalculan automáticamente (`fullCalcOnLoad="1"`).
- **Google Sheets**: subir a Google Drive → *Abrir con Hojas de cálculo de Google*. Al usar únicamente funciones estándar universales (`SUM`, `IF`, `INDEX`, `MATCH`, `MAX`, `MIN`, `PMT`, `SUMIF`) y cero macros VBA, funciona de forma nativa sin avisos de seguridad.

## Estructura de las 5 pestañas
1. **`Resumen_Ejecutivo`**: Panel de control principal con KPIs conectados (inversión total, ahorro necesario, rentabilidad bruta/neta pre y post-IRPF, ROCE, cashflow mensual, diagnóstico automático y resumen YTD de `Control_Alquileres`).
2. **`Gastos_Compra`**: Introduce Comunidad Autónoma (nombre exacto de la tabla), tipo de vivienda (`"Segunda mano"` o `"Obra nueva"`), perfil (`"General"` o `"Reducido"`), precio, valor de referencia de Catastro y `% LTV`. Calcula impuestos y gastos de escrituración automáticamente.
3. **`Analisis_Alquiler`**: Permite alternar entre `"Tradicional"` y `"Habitaciones"`, introducir OPEX reales, condiciones de hipoteca, `%` de valor de construcción (amortización fiscal del 3%) y reducción de IRPF (`50%`, `60%`, `70%`, `90%` o `0%`).
4. **`Proyeccion_30_Anos`**: Simula año a año durante 3 décadas la evolución de rentas, gastos, intereses, amortización de deuda, saldo hipotecario pendiente, patrimonio neto y ROI total acumulado.
5. **`Control_Alquileres`**: Libro de registro mensual (`Enero`–`Diciembre`) para controlar cobros reales (`"Cobrado"` / `"Pendiente"`) y gastos deducibles de cara a la declaración de la Renta.
