/* ---------------------------------------------------------------
 * Rubros jugables.
 *
 * "Agencia de marketing" es el rubro profundo (contenido completo).
 * Los otros tres son jugables con la misma mecánica y su propia
 * economía, mezcla de trabajo y vocabulario.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var SECTORS = [
    {
      id: 'marketing',
      name: 'Agencia de Marketing',
      short: 'AGENCIA',
      depth: 'full',
      tagline: 'Muchas cuentas chicas, plazos cortos, todo urgente.',
      pitch: 'Vivís de campañas. La rutina te come: reportes, pauta, aprobaciones. ' +
             'El talento se quema haciendo planillas en vez de pensar la marca.',
      /* unidad de trabajo que el jugador ve en pantalla */
      unit: 'pedido',
      unitPlural: 'pedidos',
      itemNames: ['Campaña de lanzamiento', 'Reporte mensual de pauta', 'Rediseño de landing',
                  'Plan de contenidos', 'Auditoría de marca', 'Video para redes',
                  'Estrategia de performance', 'Kit de piezas para retail'],
      /* mezcla de la demanda por naturaleza de trabajo */
      mix: { rutina: 0.40, ejecucion: 0.34, relacion: 0.16, estrategia: 0.10 },
      /* GOes por unidad de trabajo entregada */
      valuePerWork: 52,
      volatility: 0.22,
      startCash: 2600,
      startTeam: ['junior', 'junior', 'specialist'],
      startDemand: 40,
      accent: '#e05fd8',
      /* clientes iniciales del rubro */
      clientNames: ['Ferretería Molina', 'Café Austral', 'Gimnasios Titan', 'Óptica Duarte',
                    'Bodega Los Nogales', 'Clínica Sur', 'Retail Nómade', 'Banco Litoral'],
      lesson: 'En una agencia, el 40% del trabajo no crea marca: la sostiene. Ese 40% es de los agentes.'
    },
    {
      id: 'software',
      name: 'Empresa de Software',
      short: 'SOFTWARE',
      depth: 'lite',
      tagline: 'Producto propio y algo de fábrica. Deuda técnica creciendo.',
      pitch: 'Tenés buen equipo pero se va en soporte, tickets y releases manuales. ' +
             'El roadmap estratégico nunca arranca.',
      unit: 'ticket',
      unitPlural: 'tickets',
      itemNames: ['Bug crítico en producción', 'Integración con cliente', 'Release mensual',
                  'Migración de datos', 'Feature de roadmap', 'Auditoría de performance',
                  'Onboarding técnico', 'Deuda técnica del core'],
      mix: { rutina: 0.34, ejecucion: 0.42, relacion: 0.11, estrategia: 0.13 },
      valuePerWork: 56,
      volatility: 0.18,
      startCash: 3000,
      startTeam: ['junior', 'specialist', 'specialist'],
      startDemand: 36,
      accent: '#3fd0c9',
      clientNames: ['Grupo Andes', 'Fintech Pampa', 'LogiCore', 'MutualSur',
                    'EduRed', 'AgroData', 'Turismo Cardinal', 'Municipalidad Norte'],
      lesson: 'El equipo no es lento: está tapado de trabajo que un agente hace mejor y sin quejarse.'
    },
    {
      id: 'legal',
      name: 'Bufete de Abogados',
      short: 'BUFETE',
      depth: 'lite',
      tagline: 'Horas facturables, expedientes, plazos judiciales inamovibles.',
      pitch: 'Cada escrito exige criterio, pero antes hay que buscar, ordenar y controlar plazos. ' +
             'Los socios están adentro del expediente en vez de arriba del cliente.',
      unit: 'expediente',
      unitPlural: 'expedientes',
      itemNames: ['Contrato de distribución', 'Demanda laboral', 'Due diligence',
                  'Escrito de apelación', 'Compliance societario', 'Marca y patente',
                  'Acuerdo de confidencialidad', 'Dictamen impositivo'],
      mix: { rutina: 0.38, ejecucion: 0.30, relacion: 0.20, estrategia: 0.12 },
      valuePerWork: 60,
      volatility: 0.15,
      startCash: 3400,
      startTeam: ['junior', 'junior', 'senior'],
      startDemand: 32,
      accent: '#ffb03a',
      clientNames: ['Constructora Vega', 'Frigorífico Delta', 'Naviera Rueda', 'Seguros Cóndor',
                    'Familia Ibarra', 'Textil Trelew', 'Consorcio Riachuelo', 'Minera Aconcagua'],
      lesson: 'El valor del bufete no está en buscar antecedentes: está en decidir la estrategia del caso.'
    },
    {
      id: 'agro',
      name: 'Distribuidora de Agroquímicos',
      short: 'AGRO',
      depth: 'lite',
      tagline: 'Stock, logística, estacionalidad brutal y márgenes finos.',
      pitch: 'Tu negocio es abastecer a tiempo. Un pedido mal cargado o un stock mal contado ' +
             'te cuesta la campaña entera.',
      unit: 'pedido',
      unitPlural: 'pedidos',
      itemNames: ['Pedido de campaña fina', 'Reposición de herbicida', 'Trazabilidad de lote',
                  'Licitación cooperativa', 'Logística de última milla', 'Habilitación SENASA',
                  'Financiación a productor', 'Ajuste de inventario'],
      mix: { rutina: 0.48, ejecucion: 0.26, relacion: 0.16, estrategia: 0.10 },
      valuePerWork: 54,
      volatility: 0.22,
      seasonal: true,
      startCash: 4900,
      startTeam: ['junior', 'junior', 'specialist'],
      startDemand: 44,
      accent: '#7ed957',
      clientNames: ['Coop. La Esperanza', 'Estancia Pilagá', 'Agro Sembrar', 'Campos del Salado',
                    'Acopio San Justo', 'Don Elías e Hijos', 'Siembra Directa SRL', 'Chacra Verde'],
      lesson: 'Cuando el dato es confiable, el agente pide, controla y avisa antes que vos.'
    }
  ];

  G.SECTORS = SECTORS;
  G.sectorById = function (id) {
    for (var i = 0; i < SECTORS.length; i++) if (SECTORS[i].id === id) return SECTORS[i];
    return SECTORS[0];
  };
})(globalThis.GOES || (globalThis.GOES = {}));
