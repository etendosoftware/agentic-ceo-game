/* ---------------------------------------------------------------
 * Módulos de Etendo (el ERP agéntico).
 *
 * Los módulos hacen tres cosas distintas y hay que entenderlas
 * separadas:
 *   1. suben la CALIDAD DEL DATO  -> todo agente rinde más
 *   2. suben el TECHO DE LOS AGENTES -> pasan de sugerir a ejecutar
 *   3. suben la capacidad de LAS PERSONAS -> copiloto y contexto
 *
 * El salto de la partida es "agentic-bus": es el momento en que
 * la IA deja de ser un chat al costado y se vuelve parte de la
 * operación.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var MODULES = [
    {
      id: 'core-ledger', name: 'Etendo Core — Finanzas y Libro Mayor', abbr: 'CORE',
      setup: 700, monthly: 70, tier: 1,
      dataQualityJump: 14, dataQualityPerTurn: 1.2, ceiling: 0.15, debtRelief: 0.35,
      desc: 'Un único libro de verdad: asientos, cuentas, impuestos, caja.',
      why: 'Sin sistema de registro no hay nada que un agente pueda ejecutar. Este módulo es la base de todo.'
    },
    {
      id: 'crm-360', name: 'Clientes 360', abbr: 'CRM',
      setup: 600, monthly: 80, tier: 1,
      dataQualityJump: 8, dataQualityPerTurn: 0.6, churnShield: 0.24, relationBoost: 0.10,
      desc: 'Toda la historia del cliente en un lugar: pedidos, reclamos, promesas.',
      why: 'La relación se sostiene con memoria. La memoria de la empresa es el CRM, no la cabeza del account.'
    },
    {
      id: 'projects-ops', name: 'Proyectos y Servicios', abbr: 'PROJ',
      setup: 650, monthly: 85, tier: 1,
      executionBoost: 0.09, slaShield: 0.30, dataQualityPerTurn: 0.5,
      desc: 'Planificación, partes de horas, avance y rentabilidad por proyecto.',
      why: 'Sin visibilidad del avance, el atraso se descubre cuando el cliente ya se enojó.'
    },
    {
      id: 'supply', name: 'Compras y Abastecimiento', abbr: 'SUP',
      setup: 620, monthly: 80, tier: 1,
      costCut: 0.08, dataQualityPerTurn: 0.5, sectorBonus: { agro: { costCut: 0.07, executionBoost: 0.06 } },
      desc: 'Proveedores, stock, reposición y trazabilidad de lote.',
      why: 'Cada punto de margen que ganás acá no depende de vender más.'
    },
    {
      id: 'hr-people', name: 'Personas y Talento', abbr: 'HR',
      setup: 560, monthly: 70, tier: 1,
      promotionDiscount: 0.30, culturePerTurn: 1.2, xpBoost: 0.12,
      desc: 'Legajos, formación, planes de carrera y desempeño.',
      why: 'Para que la gente suba de rol hay que poder ver quién está listo.'
    },
    {
      id: 'agentic-bus', name: 'Etendo Agentic Bus (MCP)', abbr: 'BUS',
      setup: 1200, monthly: 130, tier: 2, requires: ['core-ledger'],
      ceiling: 0.40, supervisionRelief: 0.20, dataQualityPerTurn: 0.8,
      keystone: true,
      desc: 'La capa que le da manos a los agentes: leen y escriben en el ERP con permisos, auditoría y trazas.',
      why: 'Acá el agente deja de sugerir y empieza a ejecutar. Es el salto más grande de la partida.'
    },
    {
      id: 'copilot-workspace', name: 'Copiloto en el Puesto de Trabajo', abbr: 'COPI',
      setup: 780, monthly: 110, tier: 2, requires: ['core-ledger'],
      humanBoost: { rutina: 0.16, ejecucion: 0.12, relacion: 0.06, estrategia: 0.06 },
      culturePerTurn: 1.0, xpBoost: 0.08,
      desc: 'Cada persona con un copiloto adentro de su pantalla, con el contexto de la empresa.',
      why: 'No es reemplazar a la persona: es que la persona haga en una hora lo que hacía en tres.'
    },
    {
      id: 'insight-engine', name: 'Motor de Decisión Agéntica', abbr: 'INSI',
      setup: 900, monthly: 130, tier: 2, requires: ['agentic-bus'],
      strategyValuePerTurn: 2.6, humanBoost: { estrategia: 0.18 }, ceiling: 0.10, forecast: true,
      desc: 'Simula escenarios, detecta desvíos y propone la próxima jugada.',
      why: 'La estrategia deja de ser una intuición anual y pasa a ser una práctica mensual.'
    }
  ];

  G.MODULES = MODULES;
  G.MODULES_BY_ID = G.U.by(MODULES, 'id');
})(globalThis.GOES || (globalThis.GOES = {}));
