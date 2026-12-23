import { RENTAL_PRESETS, SORTED_CCAA_ENTRIES } from './taxes.mjs';
import { calculatePurchaseCosts, calculateRentalYield } from '../lib/calculators.mjs';

const PAGE_EUR = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
const fmtP = (n) => `${PAGE_EUR.format(Math.round(n))} €`;
const fmtPctP = (n) => `${n.toFixed(1).replace('.', ',')}%`;

const EX_MADRID_280 = calculatePurchaseCosts({
  ccaa: 'madrid',
  propertyType: 'segunda-mano',
  price: 280000,
  hasMortgage: true,
  mortgageLtvPct: 80,
});
const EX_RENT_TRAD = calculateRentalYield(RENTAL_PRESETS.piso_tradicional);
const EX_RENT_ROOMS_0 = calculateRentalYield({ ...RENTAL_PRESETS.piso_habitaciones, irpfReductionPct: 0 });
const EX_RENT_ROOMS_50 = calculateRentalYield({ ...RENTAL_PRESETS.piso_habitaciones, irpfReductionPct: 50 });

const BASE_PAGES = [
  {
    id: 'home',
    path: '/',
    calculator: 'hub',
    title: 'PisoNeto — Calculadoras de Inversión Inmobiliaria e Hipotecas en España',
    description:
      'Calcula gratis tus gastos de compra (ITP, IVA y AJD en las 17 CCAA, Ceuta y Melilla), rentabilidad neta de alquiler tradicional o por habitaciones con IRPF, cuota hipotecaria y esfuerzo máximo.',
    h1: 'Calculadoras de inversión inmobiliaria y vivienda en España',
    lead:
      'Calcula en segundos una estimación desglosada de ITP/IVA por Comunidad Autónoma, la rentabilidad neta estimada tras IRPF, tu cuota hipotecaria con amortizaciones y la entrada que necesitas sin registrarte.',
    faqs: [
      {
        q: '¿Son gratuitas las calculadoras de PisoNeto?',
        a: 'Sí. Todas las calculadoras funcionan al 100% en tu navegador de forma gratuita, sin registros, sin publicidad invasiva y sin enviar tus datos económicos a ningún servidor.',
      },
      {
        q: '¿Incluye los impuestos de todas las Comunidades Autónomas?',
        a: 'Sí. Integramos el ITP (incluyendo escalas progresivas por tramos en Cataluña, Baleares, Aragón, Castilla y León y Extremadura, y tarifas por umbral en Asturias y Comunidad Valenciana), el IVA/IGIC/IPSI de obra nueva y el AJD en las 17 autonomías más Ceuta y Melilla.',
      },
      {
        q: '¿Cómo calcula PisoNeto la rentabilidad neta y el IRPF del alquiler?',
        a: 'Resta todos los gastos reales (comunidad, IBI, seguros, mantenimiento, suministros e intereses hipotecarios) y aplica una amortización fiscal estimada del 3% sobre construcción y la reducción de IRPF vigente (escala del RDL 29/2026 del 15% al 100% o régimen transitorio del 50%-60%) cuando corresponde.',
      },
    ],
  },
  {
    id: 'purchase-costs',
    path: '/gastos-compra-vivienda/',
    calculator: 'purchase',
    title: 'Calculadora Gastos de Compra Vivienda + ITP, IVA y AJD por CCAA | PisoNeto',
    description:
      'Calcula los gastos de compraventa de vivienda en España: ITP por tramos o tipo reducido, IVA (10%), IGIC (7%), IPSI, AJD, notaría, registro, gestoría y tasación según tu Comunidad Autónoma.',
    h1: 'Calculadora de Gastos de Compra e Impuestos (ITP / IVA / AJD)',
    lead:
      'Desglosa impuestos autonómicos, valor de referencia de Catastro, notaría, registro, gestoría y tasación en las 17 Comunidades Autónomas, Ceuta y Melilla.',
    workedExample: {
      heading: 'Caso práctico comparado: piso de segunda mano de 220.000 € (sin tipo reducido)',
      intro: 'Un mismo piso de 220.000 € con hipoteca al 80% cambia miles de euros en efectivo necesario según la Comunidad Autónoma:',
      rows: [
        { label: 'Madrid (ITP 6% + notaría/registro/gestoría/tasación)', value: '15.502 € gastos (7,0%)' },
        { label: 'Comunidad Valenciana (ITP 9% desde 01/06/2026 + formalidades)', value: '22.102 € gastos (10,0%)' },
        { label: 'Cataluña (ITP 10% primer tramo + formalidades)', value: '24.302 € gastos (11,0%)', total: true },
      ],
      note: 'Si el valor de referencia de Catastro supera el precio escriturado, la base imponible del ITP sube automáticamente al valor catastral de referencia.',
    },
    officialSources: [
      { label: 'BOE — Ley 5/2019, de Crédito Inmobiliario (reparto de gastos hipotecarios)', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2019-3814' },
      { label: 'Agencia Tributaria — Valor de referencia y normativa ITPAJD', url: 'https://sede.agenciatributaria.gob.es/' },
    ],
    seoSections: [
      {
        heading: 'Segunda mano (ITP) vs Obra nueva (IVA / IGIC / IPSI + AJD)',
        body: 'En España, comprar una vivienda usada tributa por el Impuesto de Transmisiones Patrimoniales (ITP), cedido a las Comunidades Autónomas (entre el 4% habitual en País Vasco y el 10%-13% progresivo en Cataluña o Baleares). La obra nueva tributa por IVA del 10% en península y Baleares (7% IGIC en Canarias, 4% IPSI en Ceuta/Melilla) más Actos Jurídicos Documentados (AJD) entre el 0,5% y el 2%.',
      },
      {
        heading: 'Impacto del valor de referencia de Catastro y Ley Hipotecaria 5/2019',
        body: 'Para el ITP se toma como base imponible el mayor valor entre el precio escriturado y el valor de referencia de Catastro. Además, desde la Ley 5/2019 de Crédito Inmobiliario, el banco asume la notaría, registro, gestoría y AJD de la escritura de hipoteca; el comprador solo abona la tasación y la escritura de compraventa.',
      },
    ],
    faqs: [
      {
        q: '¿Qué porcentaje extra necesito ahorrar además del 20% de entrada?',
        a: 'Como regla general en España necesitas entre un 7% y un 12% adicional sobre el precio de compraventa para cubrir ITP o IVA+AJD, notaría, registro, gestoría y tasación. En comunidades con ITP bajo (Madrid 6%) ronda el 7%, en Comunidad Valenciana (9% desde junio 2026) ~10%, y en Cataluña (10%) ~11%.',
      },
      {
        q: '¿Qué ocurre si el valor de referencia de Catastro es superior al precio de compra?',
        a: 'Hacienda autonómica liquida el ITP sobre el valor de referencia de Catastro si este es mayor que el precio pactado en escritura. Introduce ambos importes en la calculadora para ver el impacto exacto.',
      },
      {
        q: '¿Quién paga los gastos de la hipoteca?',
        a: 'Según la Ley 5/2019, la entidad financiera paga el AJD, notaría, registro y gestoría de la escritura de préstamo hipotecario. El comprador asume la tasación homologada (habitualmente 300-500 €) y los gastos propios de la compraventa.',
      },
    ],
  },
  {
    id: 'rental-yield',
    path: '/rentabilidad-alquiler/',
    calculator: 'rental',
    title: 'Calculadora Rentabilidad Alquiler Neta, Habitaciones e IRPF España | PisoNeto',
    description:
      'Calcula la rentabilidad bruta, neta antes y después de impuestos (IRPF con reducciones del RDL 29/2026 y régimen transitorio), cashflow mensual y ROCE en alquiler tradicional o por habitaciones.',
    h1: 'Calculadora de Rentabilidad de Alquiler (Tradicional y Habitaciones)',
    lead:
      'Compara alquiler tradicional frente a alquiler por habitaciones con gastos detallados (OPEX), hipoteca, amortización estimada del 3% y reducciones de IRPF vigentes en España.',
    workedExample: {
      heading: 'Casos prácticos calculados: alquiler tradicional (165.000 €) vs por habitaciones (185.000 €)',
      intro: 'Resultados calculados con los mismos supuestos que los ejemplos rápidos superiores (marginal IRPF 30%, hipoteca al 80%):',
      rows: [
        {
          label: 'Tradicional (165.000 € · 900 €/mes · 11,5 meses · reducción 50% LAU)',
          value: `${fmtPctP(EX_RENT_TRAD.netYieldPostTaxPct)} neta post-IRPF · ${fmtP(EX_RENT_TRAD.cashflowPostTaxMonthly)}/mes`,
        },
        {
          label: 'Habitaciones (185.000 € · 4 × 390 €/mes · 11 meses · 0% temporada)',
          value: `${fmtPctP(EX_RENT_ROOMS_0.netYieldPostTaxPct)} neta post-IRPF · ${fmtP(EX_RENT_ROOMS_0.cashflowPostTaxMonthly)}/mes`,
        },
        {
          label: 'Habitaciones (185.000 € · 4 × 390 €/mes · 11 meses · 50% si habitual LAU)',
          value: `${fmtPctP(EX_RENT_ROOMS_50.netYieldPostTaxPct)} neta post-IRPF · ${fmtP(EX_RENT_ROOMS_50.cashflowPostTaxMonthly)}/mes`,
          total: true,
        },
      ],
      note: 'La amortización fiscal del 3% anual en IRPF se calcula sobre el mayor valor entre el coste de adquisición satisfecho y el valor catastral de la construcción (excluido el valor del suelo) y se prorratea por los meses efectivamente alquilados.',
    },
    officialSources: [
      { label: 'BOE — Real Decreto-ley 29/2026 (nueva escala de reducciones IRPF alquiler desde 01/12/2026)', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2026-20823' },
      { label: 'BOE — Ley 35/2006 del IRPF consolidada (arts. 23.1.b y 23.2)', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764' },
      { label: 'AEAT — Manual Renta 2025: reducción alquiler vivienda (referencia régimen anterior)', url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-ayuda-presentacion/irpf-2025/7-cumplimentacion-irpf/7_3-rendimientos-derivados-inmuebles/7_3_1-rendimientos-capital-inmobiliario/7_3_1_4-reduccion-arrendamiento-viviendas.html' },
      { label: 'AEAT — Cantidades destinadas a la amortización (regla del 3% y mobiliario)', url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c04-rendimientos-capital-inmobiliario/gastos-deducibles/cantidades-destinadas-amortizacion.html' },
    ],
    seoSections: [
      {
        heading: 'Diferencia entre rentabilidad bruta, neta y ROCE (Cash-on-Cash)',
        body: 'La rentabilidad bruta divide la renta anual entre la inversión total (precio + gastos de compra + reforma) y sirve como primer filtro realista. La rentabilidad neta descuenta comunidad, IBI, seguros, provisión de mantenimiento y vacancia, y calcula el retorno tras IRPF (prorrateando gastos fijos y amortización a los meses alquilados, sin deducir fiscalmente la reserva de mantenimiento). Si financias con hipoteca, el ROCE mide el rendimiento sobre tu capital propio aportado.',
      },
      {
        heading: 'Amortización fiscal del 3% y reducciones de IRPF (RDL 29/2026 y régimen transitorio)',
        body: 'En rendimientos del capital inmobiliario puedes deducir los gastos reales del periodo alquilado (comunidad, IBI, seguros, reparaciones pagadas e intereses hipotecarios con su límite conjunto legal) más un 3% anual prorrateado del mayor valor entre coste de adquisición y valor catastral de la construcción (art. 23.1.b LIRPF y art. 14 RIRPF). Sobre el rendimiento neto positivo aplica la escala del art. 23.2 LIRPF (actualizada por el RDL 29/2026 hasta el 95%-100% en nuevos contratos elegibles, junto al régimen transitorio del 50%-60%).',
      },
    ],
    faqs: [
      {
        q: '¿El alquiler por habitaciones tiene derecho a reducción en el IRPF?',
        a: 'Según consultas vinculantes de la Dirección General de Tributos, puede aplicarse la reducción siempre que cada contrato de habitación esté sujeto a la LAU con destino de vivienda habitual permanente del inquilino (no alquiler de temporada ni turístico) y no constituya actividad económica.',
      },
      {
        q: '¿Qué rentabilidad neta mínima buscan los inversores en España?',
        a: 'En mercados prime (Madrid centro, Barcelona, San Sebastián) las rentabilidades netas suelen situarse entre el 3,5% y el 5% con menor riesgo de vacancia; en ciudades secundarias o estrategias por habitaciones se buscan rentabilidades netas a partir del 6%-8% para compensar gestión y riesgo.',
      },
    ],
  },
  {
    id: 'mortgage-sim',
    path: '/simulador-hipoteca/',
    calculator: 'mortgage',
    title: 'Simulador de Hipoteca Fija, Variable y Mixta + Amortización Anticipada | PisoNeto',
    description:
      'Simula tu cuota mensual en hipoteca fija, variable (Euríbor + diferencial) o mixta, consulta el cuadro anual de amortización y calcula cuánto ahorras amortizando anticipadamente.',
    h1: 'Simulador de Hipoteca y Amortización Anticipada',
    lead:
      'Calcula tu cuota mensual en hipoteca fija, variable o mixta, visualiza intereses frente a capital año a año y comprueba cuánto ahorras reduciendo plazo o cuota.',
    seoSections: [
      {
        heading: 'Cómo funciona el sistema de amortización francés en España',
        body: 'Casi todas las hipotecas en España utilizan el sistema francés de cuota constante: al principio del préstamo pagas una proporción alta de intereses y menos capital; a medida que baja el capital pendiente, crece la parte destinada a amortizar deuda. Por eso, amortizar anticipadamente en los primeros años genera un ahorro de intereses mucho mayor.',
      },
      {
        heading: '¿Reducir plazo o reducir cuota al amortizar?',
        body: 'Reducir plazo mantiene tu cuota mensual actual pero recorta meses del final de la hipoteca, maximizando el ahorro total de intereses. Reducir cuota alivia tu presupuesto mensual de inmediato (o mejora el cashflow de un piso en alquiler), aunque el ahorro acumulado en intereses sea menor.',
      },
    ],
    faqs: [
      {
        q: '¿Qué ocurre en una hipoteca mixta cuando termina el tramo fijo?',
        a: 'Durante los primeros años (habitualmente 3, 5 o 10 años) pagas una cuota fija con el TIN inicial. Al empezar el tramo variable, el capital pendiente en ese momento se recalcula al Euríbor vigente más el diferencial pactado para los años restantes.',
      },
      {
        q: '¿Cuánto se ahorra aportando 2.000 € al año de amortización anticipada?',
        a: 'En una hipoteca media de 190.000 € a 30 años, aportar 2.000 € anuales reduciendo plazo puede recortar entre 6 y 8 años de vida del préstamo y ahorrar más de 20.000 € en intereses totales. Compruébalo arriba con tus cifras exactas.',
      },
    ],
  },
  {
    id: 'mortgage-effort',
    path: '/esfuerzo-hipotecario/',
    calculator: 'effort',
    title: 'Calculadora de Esfuerzo Hipotecario y Entrada Necesaria en España | PisoNeto',
    description:
      'Descubre qué precio máximo de vivienda puedes comprar según tus ingresos netos (regla del 30%-35%), tus deudas actuales y tus ahorros disponibles según tu Comunidad Autónoma.',
    h1: 'Calculadora de Esfuerzo Hipotecario y Entrada Necesaria',
    lead:
      'Comprueba qué te limita antes en España: tu capacidad de cuota mensual (endeudamiento máximo del 30%-35%) o tus ahorros para cubrir el 20% de entrada más impuestos.',
    seoSections: [
      {
        heading: 'La doble barrera al comprar vivienda en España: cuota vs ahorros',
        body: 'Los bancos en España suelen exigir dos condiciones simultáneas: que la suma de cuotas de hipoteca y otros préstamos no supere el 30%-35% de los ingresos netos del hogar, y que aportes al menos el 20% del precio de compra más todos los impuestos y gastos de escrituración (salvo avales ICO jóvenes o financiación >80%).',
      },
    ],
    faqs: [
      {
        q: '¿Qué porcentaje de endeudamiento recomiendan el Banco de España y los bancos?',
        a: 'La referencia prudencial estándar es no superar el 30%-35% de los ingresos netos mensuales destinando ese porcentaje a la suma de cuota hipotecaria y otras deudas financieras (coche, tarjetas, préstamos personales).',
      },
      {
        q: '¿Por qué influye tanto la Comunidad Autónoma en el precio máximo?',
        a: 'Con 60.000 € ahorrados y una financiación del 80%, en Madrid (ITP 6%) necesitas ~27% del precio en ahorros totales, mientras que en Cataluña (ITP 10%) necesitas ~31%, reduciendo sensiblemente el precio máximo accesible.',
      },
    ],
  },
  {
    id: 'ccaa-cataluna',
    path: '/comunidades/cataluna/',
    calculator: 'purchase',
    defaultCcaa: 'cataluna',
    title: 'Calculadora ITP y Gastos de Compra en Cataluña (2026) | PisoNeto',
    description:
      'Calcula el ITP progresivo en Cataluña (10%, 11%, 12%, 13%), tipos reducidos del 5% para jóvenes y familias, IVA + AJD (1,5%) en obra nueva, notaría y registro.',
    h1: 'Gastos de compra e ITP en Cataluña',
    lead:
      'Simula al instante el Impuesto de Transmisiones Patrimoniales progresivo en Cataluña (10% hasta 600.000 € y tramos superiores), tipo reducido del 5% o IVA + AJD del 1,5% en obra nueva.',
    workedExample: {
      heading: 'Caso práctico en Cataluña: tramos progresivos y valor de referencia Catastro',
      intro: 'Ejemplo real de cómo tributa la segunda mano cuando el valor de referencia catastral supera el precio pactado (650.000 € precio, 700.000 € valor Catastro):',
      rows: [
        { label: 'Primer tramo hasta 600.000 € (al 10%)', value: '60.000 €' },
        { label: 'Segundo tramo de 600.000 € a 700.000 € (100.000 € al 11%)', value: '11.000 €' },
        { label: 'ITP total devengado (10,14% efectivo)', value: '71.000 €', total: true },
      ],
      note: 'Los tipos reducidos (ej. 5% para jóvenes de hasta 35 años, inclusive) exigen cumplir límites de base imponible de IRPF y destino a vivienda habitual; usa la opción de tipo reducido solo como simulación orientativa.',
    },
    officialSources: [
      { label: 'Agència Tributària de Catalunya (ATC) — Tarifas y tipos TPO / AJD vigentes', url: 'https://atc.gencat.cat/es/tributs/itpajd/tpo/tarifes-tipus/' },
    ],
    seoSections: [
      {
        heading: 'Tramos del ITP y tipos bonificados en Cataluña',
        body: 'En Cataluña el ITP general parte del 10% hasta 600.000 €, sube al 11% entre 600.000 € y 900.000 €, al 12% hasta 1.500.000 € y al 13% por el exceso (con tipo especial del 20% aplicable a grandes tenedores en determinados supuestos). Para vivienda habitual de jóvenes de hasta 35 años, inclusive, que cumplan el límite de renta, familias numerosas, monoparentales o discapacidad existe el tipo reducido del 5%.',
      },
      {
        heading: 'Obra nueva en Cataluña: IVA 10% + AJD 1,5%',
        body: 'Si compras obra nueva en Barcelona, Girona, Tarragona o Lleida, el ITP se sustituye por el 10% de IVA más un 1,5% de Actos Jurídicos Documentados (AJD), lo que sitúa la carga fiscal en el 11,5% antes de notaría y registro.',
      },
    ],
    faqs: [
      {
        q: '¿Cuánto son los gastos totales al comprar un piso de 250.000 € en Cataluña?',
        a: 'En segunda mano con tipo general del 10%, el ITP asciende a 25.000 €. Sumando notaría, registro, gestoría y tasación (~2.600 €), los gastos totales rondan los 27.600 € (aprox. un 11%).',
      },
    ],
  },
  {
    id: 'ccaa-madrid',
    path: '/comunidades/madrid/',
    calculator: 'purchase',
    defaultCcaa: 'madrid',
    title: 'Calculadora ITP y Gastos de Compra en Madrid (2026) | PisoNeto',
    description:
      'Calcula el ITP del 6% en Madrid, bonificación de vivienda habitual, IVA + AJD del 0,75% en obra nueva y gastos de notaría y registro.',
    h1: 'Gastos de compra e ITP en Madrid',
    lead:
      'Simula tus impuestos de compraventa en Madrid: ITP general del 6%, obra nueva con IVA 10% + AJD 0,75% y desglose completo de notaría, registro y tasación.',
    workedExample: {
      heading: 'Caso práctico en Madrid: 2.ª mano de 280.000 € con hipoteca al 80%',
      intro: 'Desglose orientativo de costes para una compra estándar a tipo general del 6% en la Comunidad de Madrid:',
      rows: [
        { label: 'ITP Comunidad de Madrid (6,00%)', value: fmtP(EX_MADRID_280.primaryTaxAmount) },
        { label: 'Notaría, Registro, Gestoría y Tasación (est.)', value: fmtP(EX_MADRID_280.totalFormalities) },
        { label: 'Entrada (20% no financiado) + gastos totales', value: `${fmtP(EX_MADRID_280.cashRequired)} en ahorros`, total: true },
      ],
      note: 'Si es vivienda habitual y su valor no supera 250.000 €, la Comunidad de Madrid contempla una bonificación del 10% sobre la cuota del ITP.',
    },
    officialSources: [
      { label: 'Comunidad de Madrid — Transmisiones Patrimoniales Onerosas (ITP y AJD)', url: 'https://www.comunidad.madrid/atencion-contribuyente/transmisiones-patrimoniales-onerosas' },
    ],
    seoSections: [
      {
        heading: 'Fiscalidad de la compraventa en Madrid: uno de los ITP más bajos',
        body: 'La Comunidad de Madrid mantiene un tipo general de ITP del 6% para vivienda de segunda mano (con bonificación del 10% en cuota para vivienda habitual hasta 250.000 € y tipo del 4% para familias numerosas). En obra nueva, además del 10% de IVA estatal, el AJD autonómico general es del 0,75%.',
      },
    ],
    faqs: [
      {
        q: '¿Cuántos ahorros necesito para comprar un piso de 300.000 € en Madrid?',
        a: 'Con una hipoteca al 80% (240.000 €), necesitarás 60.000 € de entrada más unos 21.000 € de ITP (18.000 € al 6%) y gastos de notaría, registro, gestoría y tasación: aproximadamente 81.000 € en total.',
      },
    ],
  },
  {
    id: 'ccaa-andalucia',
    path: '/comunidades/andalucia/',
    calculator: 'purchase',
    defaultCcaa: 'andalucia',
    title: 'Calculadora ITP y Gastos de Compra en Andalucía (2026) | PisoNeto',
    description:
      'Calcula el ITP único del 7% en Andalucía, tipo reducido del 3,5% para jóvenes y vivienda habitual, IVA + AJD del 1,2% en obra nueva y gastos de escritura.',
    h1: 'Gastos de compra e ITP en Andalucía',
    lead:
      'Calcula el ITP general del 7% en Andalucía (Málaga, Sevilla, Granada, Córdoba, Cádiz, Almería, Huelva y Jaén), tipos reducidos del 3,5% y obra nueva con AJD del 1,2%.',
    seoSections: [
      {
        heading: 'ITP único del 7% y bonificaciones en Andalucía',
        body: 'Andalucía aplica un tipo general único del 7% en el ITP para vivienda usada, eliminando la antigua escala progresiva superior. Además, contempla un tipo reducido del 3,5% para menores de 35 años o determinados colectivos cuando la vivienda habitual no supera los límites establecidos.',
      },
    ],
    faqs: [
      {
        q: '¿Qué impuesto paga la obra nueva en Andalucía?',
        a: 'Tributa por IVA del 10% más un AJD autonómico general del 1,2% sobre el precio escriturado.',
      },
    ],
  },
  {
    id: 'ccaa-valencia',
    path: '/comunidades/comunidad-valenciana/',
    calculator: 'purchase',
    defaultCcaa: 'comunidad-valenciana',
    title: 'Calculadora ITP y Gastos de Compra en Comunidad Valenciana (2026) | PisoNeto',
    description:
      'Calcula el ITP en la Comunidad Valenciana (9% hasta 1M € desde junio 2026 y 11% superior, tipos reducidos 6%-8%), IVA + AJD del 1,4% en obra nueva y gastos reales.',
    h1: 'Gastos de compra e ITP en Comunidad Valenciana',
    lead:
      'Desglosa el ITP valenciano vigente desde el 1 de junio de 2026 (9% general hasta 1.000.000 € y 11% sobre toda la base si supera 1.000.000 €), tipos reducidos y obra nueva con AJD del 1,4%.',
    workedExample: {
      heading: 'Caso práctico Comunidad Valenciana: rebaja fiscal desde el 1 de junio de 2026',
      intro: 'Con la entrada en vigor de la Ley 5/2025, la compra de una vivienda usada de 220.000 € reduce su carga fiscal:',
      rows: [
        { label: 'ITP al nuevo tipo general del 9% (antes 10% = 22.000 €)', value: '19.800 € (-2.200 €)' },
        { label: 'Notaría, Registro, Gestoría y Tasación (est.)', value: '2.302 €' },
        { label: 'Gastos totales de compra estimados (10,0%)', value: '22.102 €', total: true },
      ],
      note: 'En obra nueva, además del 10% de IVA, el tipo general de AJD bajó del 1,5% al 1,4% desde el 1 de junio de 2026 (con tipo superreducido del 0,1% para vivienda habitual).',
    },
    officialSources: [
      { label: 'BOE — Ley 13/1997 de la Generalitat Valenciana, art. 13 (redacción vigente 2026)', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-1998-8202#a13' },
    ],
    seoSections: [
      {
        heading: 'ITP del 9% (y 11% si supera 1M € sobre toda la base) y AJD del 1,4%',
        body: 'El tipo general del ITP en la Comunitat Valenciana se sitúa en el 9% hasta 1.000.000 € desde el 1 de junio de 2026 conforme a la Ley 5/2025. Si el valor supera 1.000.000 €, el tipo del 11% se aplica sobre toda la base imponible (no solo sobre el exceso), con tipos reducidos del 6% u 8% para jóvenes menores de 35 años en primera vivienda habitual dentro de los límites vigentes.',
      },
    ],
    faqs: [
      {
        q: '¿Qué porcentaje extra suponen los gastos de compra en Comunidad Valenciana en 2026?',
        a: 'En segunda mano con el nuevo tipo general del 9%, el coste total de impuestos y formalidades suele situarse alrededor del 10% del precio de compra (aprox. 22.100 € para un piso de 220.000 €).',
      },
    ],
  },
  {
    id: 'ccaa-pais-vasco',
    path: '/comunidades/pais-vasco/',
    calculator: 'purchase',
    defaultCcaa: 'pais-vasco',
    title: 'Calculadora ITP y Gastos de Compra en País Vasco (2026) | PisoNeto',
    description:
      'Calcula el ITP foral en País Vasco (4% vivienda en segunda mano, 2,5% bonificado y 0% AJD en primera transmisión de vivienda nueva sujeta a IVA).',
    h1: 'Gastos de compra e ITP en País Vasco',
    lead:
      'Simula el régimen foral vasco (referencia Bizkaia): 4% en vivienda de segunda mano, 2,5% bonificado en vivienda habitual y exención de AJD (0%) en primera transmisión de obra nueva sujeta a IVA.',
    seoSections: [
      {
        heading: 'Régimen foral del País Vasco: 4% en vivienda y exención de AJD en obra nueva',
        body: 'En el régimen foral vasco (referencia Bizkaia), la compraventa de vivienda de segunda mano tributa al 4% con carácter ordinario (2,5% en vivienda habitual que cumpla los requisitos forales de superficie/valor). Además, la primera transmisión de vivienda nueva sujeta a IVA está exenta de AJD (0%).',
      },
    ],
    faqs: [
      {
        q: '¿Por qué el AJD sale a 0 € en obra nueva en País Vasco?',
        a: 'Porque la normativa foral establece la exención del AJD en las escrituras de primera transmisión de vivienda sujetas a IVA (a diferencia de la mayoría de comunidades de régimen común).',
      },
    ],
  },
  {
    id: 'ccaa-canarias',
    path: '/comunidades/canarias/',
    calculator: 'purchase',
    defaultCcaa: 'canarias',
    title: 'Calculadora ITP, IGIC y Gastos de Compra en Canarias (2026) | PisoNeto',
    description:
      'Calcula el ITP del 6,5% en segunda mano o el IGIC del 7% + AJD 0,75% en obra nueva en Canarias, junto con notaría, registro y tasación.',
    h1: 'Gastos de compra, ITP e IGIC en Canarias',
    lead:
      'Calcula tus impuestos en Tenerife, Gran Canaria, Lanzarote y resto de islas: ITP general del 6,5% en segunda mano o IGIC del 7% + AJD del 0,75% en obra nueva.',
    workedExample: {
      heading: 'Caso práctico en Canarias: Obra nueva (IGIC 7% + AJD 0,75%) vs Segunda mano (ITP 6,5%)',
      intro: 'Para una vivienda de 210.000 € con hipoteca al 80% en Canarias, la fiscalidad es notablemente más baja que en la península:',
      rows: [
        { label: 'Segunda mano: ITP 6,5% (13.650 €) + notaría/registro/gestoría/tasación', value: '15.916 € gastos (7,6%)' },
        { label: 'Obra nueva: IGIC 7% (14.700 €) + AJD 0,75% (1.575 €) + formalidades', value: '18.541 € gastos (8,8%)', total: true },
      ],
      note: 'A diferencia de la península (IVA 10%), en Canarias la obra nueva tributa por el Impuesto General Indirecto Canario (IGIC) al tipo general del 7%.',
    },
    officialSources: [
      { label: 'Agencia Tributaria Canaria — Portal de tributos (ITP, IGIC y AJD)', url: 'https://www.gobiernodecanarias.org/tributos/' },
    ],
    seoSections: [
      {
        heading: 'Por qué Canarias paga IGIC en lugar de IVA en obra nueva',
        body: 'Gracias al Régimen Económico y Fiscal de Canarias, la compra de vivienda nueva tributa por IGIC al 7% general (frente al 10% de IVA en la península) más un AJD del 0,75%. En segunda mano, el ITP general es del 6,5% (4% o 1% en supuestos reducidos).',
      },
    ],
    faqs: [
      {
        q: '¿Es más barato comprar obra nueva en Canarias que en la península?',
        a: 'Fiscalmente sí: la combinación IGIC (7%) + AJD (0,75%) suma un 7,75%, frente al 10,75%-12% habitual en las comunidades peninsulares.',
      },
    ],
  },
  {
    id: 'comp-ccaa-itp',
    path: '/comparativas/itp-por-comunidad-autonoma/',
    calculator: 'ccaa-ranking',
    title: 'Comparativa de ITP, IVA y AJD por Comunidad Autónoma en España (2026) | PisoNeto',
    description:
      'Ranking interactivo y tabla oficial 2026 de dónde es más barato y más caro comprar vivienda en las 17 Comunidades Autónomas, Ceuta y Melilla según precio, segunda mano u obra nueva.',
    h1: 'Comparativa de ITP e impuestos de compra por Comunidad Autónoma (2026)',
    lead:
      'Introduce el precio de una vivienda y ordena al instante los 19 territorios (17 Comunidades Autónomas, Ceuta y Melilla) de más barato a más caro en impuestos y gastos estimados de compraventa a tipo general.',
    officialSources: [
      { label: 'Ministerio de Hacienda — Tributación Autonómica 2026 (ITP y AJD)', url: 'https://www.hacienda.gob.es/SGFAL/FinanciacionTerritorial/Autonomica/Capitulo-I-Tributacion-Autonomica-2026.pdf' },
      { label: 'BOE — Ley 5/2019 de Crédito Inmobiliario (gastos asumidos por el banco)', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2019-3814' },
    ],
    seoSections: [
      {
        heading: '¿Dónde es más barato y más caro comprar piso de segunda mano en España en 2026?',
        body: 'En vivienda de segunda mano a tipo general, las autonomías con menor carga fiscal son Ceuta y Melilla (3% efectivo con la bonificación del 50% del art. 57 bis), País Vasco (4% referencia foral Bizkaia), Madrid y Navarra (6%) y Canarias (6,5%). En el extremo opuesto se sitúan Cataluña (10% hasta 600.000 € y hasta el 13% progresivo), Cantabria, Castilla-La Mancha y Comunidad Valenciana (9% general, con salto al 11% sobre toda la base si supera 1 M€ en Valencia) e Islas Baleares (8% a 13% por tramos).',
      },
      {
        heading: 'Diferencias clave en obra nueva: IVA 10%, IGIC 7%, IPSI 4% y AJD',
        body: 'Al comprar obra nueva, el impuesto principal es el IVA estatal del 10% en península y Baleares, frente al IGIC del 7% en Canarias o el IPSI (ref. 4%) en Ceuta y Melilla. A esto se suma el AJD autonómico, que va desde el 0% exento en País Vasco, 0,25% efectivo en Ceuta/Melilla, 0,5% en Navarra y 0,75% en Madrid/Canarias hasta el 1,5% general en la mayoría de regiones (2% en Baleares desde 1 M€).',
      },
    ],
    faqs: [
      {
        q: '¿Cuánto se ahorra en impuestos comprando un piso de 250.000 € en Madrid frente a Cataluña?',
        a: 'En segunda mano a tipo general, un piso de 250.000 € paga 15.000 € de ITP en Madrid (6%) frente a 25.000 € en Cataluña (10%), una diferencia directa de 10.000 € en impuestos antes de notaría y registro.',
      },
      {
        q: '¿Qué comunidades tienen escala progresiva por tramos y cuáles aplican umbral sobre toda la base?',
        a: 'Cataluña, Islas Baleares, Aragón, Castilla y León y Extremadura aplican escalas progresivas por tramos marginales. En cambio, Asturias y Comunidad Valenciana (desde el 1 de junio de 2026 para bases superiores a 1.000.000 €) aplican el tipo superior sobre toda la base imponible.',
      },
      {
        q: '¿Incluye esta tabla los gastos de notaría, registro y tasación?',
        a: 'Sí. El ranking muestra por separado los impuestos autonómicos estimados según el tipo general vigente y los gastos totales estimados (sumando notaría, registro, gestoría y tasación con hipoteca), para que veas el desembolso orientativo completo.',
      },
    ],
  },
  {
    id: 'comp-mortgages',
    path: '/comparativas/hipoteca-fija-vs-mixta-vs-variable/',
    calculator: 'comparison',
    title: 'Hipoteca Fija vs Mixta vs Variable en España (2026): Comparativa Neutral | PisoNeto',
    description:
      'Comparativa práctica entre hipoteca fija, mixta y variable en España: riesgo de Euríbor, estabilidad de cuota, comisiones de amortización y cuándo conviene cada una.',
    h1: 'Hipoteca Fija vs Mixta vs Variable: ¿cuál conviene según tu perfil?',
    lead:
      'Análisis neutral de ventajas, riesgos, comisiones máximas por ley y escenarios reales de Euríbor para decidir sin sesgos comerciales.',
    comparisonTable: {
      columns: ['Criterio', 'Hipoteca Fija', 'Hipoteca Mixta', 'Hipoteca Variable'],
      rows: [
        ['Cuota mensual', '100% estable toda la vida', 'Fija 3-10 años; luego Euríbor + diferencial', 'Revisión semestral o anual con Euríbor'],
        ['Tipo inicial orientativo', 'Medio (estabilidad total)', 'Más bajo en el tramo fijo inicial', 'Depende del Euríbor vigente + diferencial'],
        ['Riesgo de tipos de interés', 'Nulo', 'Medio (diferido tras el tramo fijo)', 'Alto (exposición directa a subidas)'],
        ['Comisión máxima desistimiento (Ley 5/2019)', '2% primeros 10 años; 1,5% después', 'Según tramo fijo/variable vigente', '0,25% (3 años) o 0,15% (5 años); 0% después'],
        ['Ideal para…', 'Compradores de vivienda habitual a largo plazo', 'Quien prevé amortizar fuerte los primeros 5-10 años', 'Perfiles con alto colchón o venta a corto plazo'],
      ],
    },
    seoSections: [
      {
        heading: 'Cómo decidir con números y no con predicciones',
        body: 'Una hipoteca mixta suele ofrecer un TIN inicial inferior al de la fija durante los primeros 5 años. Si utilizas ese ahorro de cuota para amortizar capital anticipadamente antes de entrar en el tramo variable, reduces drásticamente tu exposición futura al Euríbor. Puedes probar ambos escenarios directamente en nuestro Simulador de Hipoteca.',
      },
    ],
    relatedLinks: [
      { href: '/simulador-hipoteca/', label: 'Probar tu caso en el Simulador de Hipoteca' },
      { href: '/esfuerzo-hipotecario/', label: 'Calcular tu Esfuerzo Hipotecario máximo' },
    ],
    faqs: [
      {
        q: '¿Qué pasa si amortizo capital durante el tramo fijo de una mixta?',
        a: 'Llegas al cambio a tipo variable con un capital pendiente mucho menor, por lo que incluso una subida moderada del Euríbor tendrá un impacto reducido en tu cuota.',
      },
    ],
  },
  {
    id: 'comp-rental',
    path: '/comparativas/alquiler-tradicional-vs-habitaciones/',
    calculator: 'comparison',
    title: 'Alquiler Tradicional vs Alquiler por Habitaciones en España: Comparativa | PisoNeto',
    description:
      'Compara ingresos, gastos (suministros, desgaste, rotación), gestión, riesgo de impago y fiscalidad IRPF entre alquiler tradicional de vivienda completa y por habitaciones.',
    h1: 'Alquiler Tradicional vs Alquiler por Habitaciones en España',
    lead:
      'Comparativa transparente de rentabilidad neta real, esfuerzo de gestión, suministros y requisitos de la Agencia Tributaria para aplicar reducciones de IRPF.',
    comparisonTable: {
      columns: ['Factor clave', 'Alquiler Tradicional (vivienda completa)', 'Alquiler por Habitaciones'],
      rows: [
        ['Ingresos brutos', '1 renta mensual única', '+25% a +55% de ingresos brutos en pisos de 3-4 hab.'],
        ['Suministros (luz, agua, internet)', 'Los paga el inquilino', 'Habitualmente los asume o prorratea el propietario'],
        ['Tiempo de gestión y rotación', 'Bajo (estancias de 3-5 años)', 'Medio-alto (alta rotación anual, limpieza zonas comunes)'],
        ['Riesgo de vacancia total', '0% o 100% al cambiar inquilino', 'Diversificado entre 3-4 habitaciones independientes'],
        ['Reducción IRPF (RDL 29/2026 y transitorio)', 'Aplicable como vivienda habitual (art. 23.2 LIRPF: 15%-100%)', 'Aplicable si son contratos LAU de vivienda habitual (no temporada/turístico)'],
      ],
    },
    seoSections: [
      {
        heading: 'No mires solo el ingreso bruto por habitación',
        body: 'Aunque alquilar 4 habitaciones a 390 € genera 1.560 € frente a 950 € en alquiler tradicional, debes descontar 150-220 €/mes en suministros e internet, mayor mantenimiento de mobiliario y un mes de vacancia media por rotación. Usa nuestra Calculadora de Rentabilidad en modo "Por habitaciones" para ver el cashflow neto real.',
      },
    ],
    relatedLinks: [
      { href: '/rentabilidad-alquiler/', label: 'Simular Tradicional vs Habitaciones en la Calculadora' },
      { href: '/plantillas/excel-inversion-inmobiliaria/', label: 'Descargar Plantilla Excel de Control y 30 años' },
    ],
    faqs: [
      {
        q: '¿Qué tipo de piso funciona mejor para alquiler por habitaciones?',
        a: 'Viviendas de 3 o 4 dormitorios reales (con buena iluminación y al menos 1,5-2 baños si hay 4 inquilinos) cerca de universidades, hospitales o nodos de transporte público.',
      },
    ],
  },
  {
    id: 'comp-tools',
    path: '/comparativas/mejores-herramientas-propietarios/',
    calculator: 'comparison',
    title: 'Mejores Herramientas para Propietarios e Inversores Inmobiliarios (2026) | PisoNeto',
    description:
      'Comparativa neutral de herramientas para propietarios e inversores en España: hojas de cálculo propias, calculadoras locales, gestores de cobros y software de cartera.',
    h1: 'Herramientas para propietarios e inversores inmobiliarios en España',
    lead:
      'Comparativa práctica entre calculadoras online gratuitas, hojas de Excel/Google Sheets y plataformas de gestión de alquileres según el tamaño de tu cartera.',
    comparisonTable: {
      columns: ['Tipo de herramienta', 'Coste orientativo', 'Ideal para', 'Limitación principal'],
      rows: [
        ['Calculadoras web PisoNeto', '0 € (sin registro)', 'Filtrar operaciones, ITP por CCAA e IRPF en 1 minuto', 'Análisis operación por operación (no guarda base de datos)'],
        ['Excel / Google Sheets especializado', 'Plantilla propia sin suscripción', '1 a 10 inmuebles: proyección 30 años y control mensual', 'Registro manual de recibos y gastos cada mes'],
        ['Software SaaS de gestión patrimonial', '15 € - 60 €/mes', 'Carteras de +10 viviendas o gestión delegada', 'Coste recurrente mensual y curva de configuración'],
        ['Portales de tasación automática (AVM)', 'Gratis / freemium', 'Estimar precio orientativo de mercado por zona', 'No sustituyen la tasación homologada ni analizan fiscalidad'],
      ],
    },
    seoSections: [
      {
        heading: 'Flujo recomendado para el inversor particular (1 a 5 pisos)',
        body: 'Para empezar no necesitas suscripciones mensuales de software: filtra oportunidades rápidamente en las calculadoras web gratuitas y lleva el análisis detallado a 30 años y el control anual de ingresos/gastos (de cara a la Renta) en una hoja de cálculo estructurada compatible con Excel y Google Sheets.',
      },
    ],
    relatedLinks: [
      { href: '/plantillas/excel-inversion-inmobiliaria/', label: 'Ver Plantilla Excel / Google Sheets de PisoNeto' },
      { href: '/gastos-compra-vivienda/', label: 'Ir a Calculadora de Gastos e ITP' },
    ],
    faqs: [
      {
        q: '¿Por qué no incluir enlaces de afiliado ni promociones patrocinadas ahora mismo?',
        a: 'PisoNeto publica estas guías con criterio estrictamente informativo y neutral en Fase 1, sin publicidad ni comisiones comerciales.',
      },
    ],
  },
  {
    id: 'template',
    path: '/plantillas/excel-inversion-inmobiliaria/',
    calculator: 'template',
    title: 'Plantilla Excel y Google Sheets Inversión Inmobiliaria España (.xlsx) | PisoNeto',
    description:
      'Descarga nuestra plantilla profesional sin macros (.xlsx, 5 pestañas con fórmulas vivas): gastos de compra por CCAA, rentabilidad neta e IRPF, cashflow a 30 años y control de alquileres.',
    h1: 'Plantilla Excel / Google Sheets de Inversión Inmobiliaria en España',
    lead:
      'Archivo .xlsx nativo sin macros, compatible con Microsoft Excel y Google Sheets: 5 pestañas conectadas con fórmulas vivas para analizar compras, simular 30 años y controlar cobros.',
    faqs: [
      {
        q: '¿Funciona en Google Sheets y en Excel en español?',
        a: 'Sí. El archivo .xlsx utiliza fórmulas estándar universales sin macros VBA ni funciones exclusivas modernas, por lo que tanto Microsoft Excel (en cualquier idioma) como Google Sheets traducen y calculan todas las pestañas automáticamente al abrirlo.',
      },
      {
        q: '¿Qué incluye cada una de las 5 pestañas?',
        a: '1) Resumen Ejecutivo (KPIs y semáforo de la operación), 2) Gastos de Compra (tabla automática con las 17 CCAA + Ceuta y Melilla), 3) Análisis de Alquiler (tradicional o habitaciones + IRPF), 4) Proyección a 30 Años (cashflow, saldo hipotecario y patrimonio acumulado) y 5) Control de Alquileres (registro mensual de rentas y gastos deducibles).',
      },
    ],
  },
  {
    id: 'about',
    path: '/sobre-nosotros/',
    calculator: 'static',
    title: 'Sobre Nosotros y Metodología Fiscal | PisoNeto',
    description:
      'Conoce el proyecto PisoNeto: herramientas gratuitas, transparentes y locales en el navegador para analizar vivienda e inversión inmobiliaria en España.',
    h1: 'Sobre PisoNeto y nuestra metodología',
    lead:
      'Calculadoras inmobiliarias independientes para el mercado español: rápidas, transparentes y sin registro obligatorio.',
    seoSections: [
      {
        heading: 'Cómo funcionan nuestros cálculos',
        body: 'Todo el código matemático de PisoNeto se ejecuta localmente en tu navegador. Aplicamos el sistema francés de amortización hipotecaria, las escalas y tipos vigentes de ITP/IVA/IGIC/IPSI/AJD por Comunidad Autónoma, la Ley 5/2019 de Crédito Inmobiliario para gastos hipotecarios, el art. 23.1.b LIRPF y art. 14 RIRPF para la amortización fiscal del 3% y el art. 23.2 LIRPF (modificado por el RDL 29/2026) para las reducciones del alquiler.',
      },
      {
        heading: 'Transparencia y gratuidad',
        body: 'PisoNeto es una herramienta gratuita, sin cuentas de usuario, sin anuncios publicitarios y sin enlaces de afiliación. Las cifras son orientativas para planificación financiera y no sustituyen el asesoramiento de un asesor fiscal o notario.',
      },
    ],
  },
  {
    id: 'privacy',
    path: '/politica-de-privacidad/',
    calculator: 'static',
    title: 'Política de Privacidad | PisoNeto',
    description:
      'Política de privacidad de PisoNeto: cálculos 100% locales en tu navegador, ausencia de cookies publicitarias y uso mínimo de almacenamiento local para preferencias visuales.',
    h1: 'Política de Privacidad',
    lead:
      'Tus datos financieros nunca salen de tu dispositivo: todas las simulaciones se calculan localmente en JavaScript dentro de tu propio navegador.',
    seoSections: [
      {
        heading: '1. Cero recopilación de datos financieros personales',
        body: 'PisoNeto no dispone de base de datos ni solicita registro. Los importes de compra, ingresos, ahorros o rentas que introduces en las calculadoras se procesan exclusivamente en tu navegador. Si decides pulsar "Copiar enlace con mis datos", los valores se incluyen únicamente en el fragmento de URL (#hash), que los navegadores no transmiten a los servidores web.',
      },
      {
        heading: '2. Almacenamiento local y cookies',
        body: 'Únicamente utilizamos almacenamiento técnico local en tu navegador (pn_theme en localStorage para el modo claro/oscuro y pn_transfer_rental en sessionStorage al pasar datos entre calculadoras sin exponerlos en la URL). No instalamos cookies publicitarias ni píxeles de perfilado en Fase 1.',
      },
      {
        heading: '3. Alojamiento estático y contacto',
        body: 'Esta web estática se sirve a través de GitHub Pages (CDN Fastly) con resolución DNS en Cloudflare, que pueden registrar métricas técnicas estándar de red (como cabeceras HTTP agregadas para seguridad y protección DDoS). Para cualquier consulta puedes escribir a hola@pisoneto.com.',
      },
      {
        heading: '4. Extensión de navegador PisoNeto (Chrome y Edge)',
        body: 'La extensión oficial de panel lateral PisoNeto para Google Chrome y Microsoft Edge funciona 100% en local y offline. Solo solicita los permisos mínimos "sidePanel" (para abrir el panel lateral) y "storage" (para guardar localmente en chrome.storage.local tu Comunidad Autónoma preferida, el tema claro/oscuro, tus últimos valores y hasta 5 pisos guardados para comparar). No solicita permisos de acceso a páginas web (cero host_permissions), no lee el contenido de tus pestañas ni tu historial de navegación y no envía telemetría ni datos financieros a ningún servidor. Cuando pulsas "Ver análisis completo en pisoneto.com", tus importes se pasan únicamente mediante el fragmento de URL (#hash), que los navegadores nunca transmiten a los servidores web.',
      },
    ],
  },
];

const EXISTING_CCAA_SLUGS = new Set(BASE_PAGES.filter((p) => p.defaultCcaa).map((p) => p.defaultCcaa));

const GENERATED_CCAA_PAGES = SORTED_CCAA_ENTRIES.filter(([slug]) => !EXISTING_CCAA_SLUGS.has(slug)).map(
  ([slug, info]) => {
    const ajdStr = info.ajdRate.toString().replace('.', ',');
    const redStr = info.itpReducedRate.toString().replace('.', ',');
    return {
      id: `ccaa-${slug}`,
      path: `/comunidades/${slug}/`,
      calculator: 'purchase',
      defaultCcaa: slug,
      title: `Calculadora ITP y Gastos de Compra en ${info.name} (2026) | PisoNeto`,
      description: `Calcula el ITP (${info.itpDisplay}), tipo reducido (${redStr}%), ${info.newBuildTaxName} (${info.newBuildTaxRate}%) + AJD (${ajdStr}%) y gastos de notaría y registro en ${info.name}.`,
      h1: `Gastos de compra e ITP en ${info.name}`,
      lead: `Simula al instante los impuestos de compraventa de vivienda en ${info.name}: ITP ${info.itpDisplay} en segunda mano, ${info.newBuildTaxName} ${info.newBuildTaxRate}% + AJD ${ajdStr}% en obra nueva, notaría, registro y tasación.`,
      officialSources: [
        ...(info.officialSource ? [info.officialSource] : []),
        { label: 'BOE — Ley 5/2019, de Crédito Inmobiliario (gastos hipotecarios)', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2019-3814' },
      ],
      seoSections: [
        {
          heading: `Fiscalidad de compraventa en ${info.name} (ITP, ${info.newBuildTaxName} y AJD)`,
          body: `${info.notes} Además, existen supuestos bonificados: ${info.itpReducedNote}`,
        },
        {
          heading: 'Valor de referencia de Catastro y gastos de escritura',
          body: `En segunda mano, la base imponible del ITP en ${info.name} será el mayor importe entre el precio escriturado y el valor de referencia de Catastro. Los gastos de notaría, registro y gestoría de la escritura de hipoteca los asume el banco según la Ley 5/2019.`,
        },
      ],
      faqs: [
        {
          q: `¿Cuánto se paga de ITP en ${info.name} en 2026?`,
          a: `El tipo general de ITP en ${info.name} es ${info.itpDisplay} para vivienda de segunda mano, con un tipo reducido de referencia del ${redStr}% para colectivos o requisitos bonificados.`,
        },
        {
          q: `¿Qué impuestos paga la obra nueva en ${info.name}?`,
          a: `La vivienda nueva en ${info.name} tributa por ${info.newBuildTaxName} al ${info.newBuildTaxRate}% más Actos Jurídicos Documentados (AJD) al ${ajdStr}% sobre el precio de escritura.`,
        },
      ],
    };
  }
);

export const PAGES = [...BASE_PAGES, ...GENERATED_CCAA_PAGES];
