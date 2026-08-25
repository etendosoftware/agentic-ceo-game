/* ---------------------------------------------------------------
 * Agentes de IA.
 *
 * Regla central del juego: un agente sin ERP agéntico sugiere,
 * no ejecuta. Su techo de capacidad arranca en el 45% y sube a
 * medida que Etendo le da un sistema de registro sobre el que
 * actuar. Y todo agente necesita supervisión humana: sin ella
 * deriva (drift), se equivoca y te cuesta reputación.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  function eff(rutina, ejecucion, relacion, estrategia) {
    return { rutina: rutina, ejecucion: ejecucion, relacion: relacion, estrategia: estrategia };
  }

  var AGENTS = [
    {
      id: 'a-intake', name: 'Agente de Intake y Datos', abbr: 'INT',
      eff: eff(14, 2, 0, 0), setup: 300, run: 90,
      reliability: 0.92, dataSens: 0.95, supervision: 1.0,
      hue: '#4fc3f7',
      desc: 'Recibe, clasifica y carga. Nunca se aburre, nunca se distrae.',
      lesson: 'Lo primero que hay que sacarle a un humano no es lo difícil: es lo repetitivo.'
    },
    {
      id: 'a-billing', name: 'Agente de Facturación y Cobranzas', abbr: 'FAC',
      eff: eff(12, 1, 1, 0), setup: 340, run: 100,
      reliability: 0.94, dataSens: 0.9, supervision: 1.0,
      cashBoost: 0.05, hue: '#7ed957',
      desc: 'Factura, concilia y persigue la cobranza sin que nadie se lo recuerde.',
      lesson: 'La caja no se pierde por falta de ventas: se pierde por falta de seguimiento.'
    },
    {
      id: 'a-report', name: 'Agente de Reportes y Analítica', abbr: 'REP',
      eff: eff(11, 3, 0, 1.5), setup: 320, run: 95,
      reliability: 0.9, dataSens: 1.0, supervision: 1.0,
      hue: '#9575cd',
      desc: 'Arma el reporte que a tu equipo le lleva dos días. En minutos.',
      lesson: 'Si el dato está sucio, el reporte automático miente más rápido.'
    },
    {
      id: 'a-craft', name: 'Agente de Producción', abbr: 'PRD',
      eff: eff(4, 10, 0, 0), setup: 420, run: 140,
      reliability: 0.82, dataSens: 0.6, supervision: 1.3, errorProne: 0.35,
      hue: '#3fd0c9',
      /* el nombre cambia según el rubro: es el mismo agente haciendo el oficio */
      names: {
        marketing: 'Agente de Contenidos',
        software: 'Agente de Código',
        legal: 'Agente de Escritos',
        agro: 'Agente de Abastecimiento'
      },
      desc: 'Produce borradores del oficio a gran velocidad. Necesita ojo humano encima.',
      lesson: 'Producir sin revisar es la forma más elegante de arruinar una marca.'
    },
    {
      id: 'a-qa', name: 'Agente de Calidad y Revisión', abbr: 'QA',
      eff: eff(6, 5, 0, 0.5), setup: 380, run: 120,
      reliability: 0.93, dataSens: 0.7, supervision: 0.9, errorShield: 0.38,
      hue: '#ffb03a',
      desc: 'Revisa todo lo que sale, humano o no. Baja los errores un 38%.',
      lesson: 'La calidad no se inspecciona al final; se instala en el proceso.'
    },
    {
      id: 'a-account', name: 'Agente de Cuentas', abbr: 'CTA',
      eff: eff(6, 2, 5, 0.5), setup: 400, run: 130,
      reliability: 0.88, dataSens: 0.9, supervision: 1.1,
      requires: ['crm-360'], churnShield: 0.18, hue: '#f0763a',
      desc: 'Prepara cada reunión, anticipa el reclamo, arma el resumen. No reemplaza al account: lo potencia.',
      lesson: 'El vínculo lo sostiene una persona. El agente le devuelve el tiempo para sostenerlo.'
    },
    {
      id: 'a-planner', name: 'Agente Orquestador', abbr: 'ORQ',
      eff: eff(5, 4, 1, 2), setup: 520, run: 170,
      reliability: 0.9, dataSens: 0.85, supervision: 1.0,
      requires: ['agentic-bus'], fleetBoost: 0.16, ceilingBoost: 0.08,
      hue: '#e05fd8',
      desc: 'Coordina a los demás agentes: prioriza, reintenta, escala al humano cuando corresponde.',
      lesson: 'Una flota de agentes sin orquestación es un call center sin conmutador.'
    },
    {
      id: 'a-research', name: 'Agente de Research y Mercado', abbr: 'RSH',
      eff: eff(4, 3, 1, 5), setup: 460, run: 150,
      reliability: 0.86, dataSens: 0.75, supervision: 1.2, strategyAssist: 0.14,
      hue: '#64b5f6',
      desc: 'Trae el contexto que tu estratega no tiene tiempo de buscar.',
      lesson: 'La IA no decide la estrategia: le pone los datos abajo a quien decide.'
    }
  ];

  G.AGENTS = AGENTS;
  G.AGENTS_BY_ID = G.U.by(AGENTS, 'id');
  G.agentName = function (def, sectorId) {
    if (def.names && def.names[sectorId]) return def.names[sectorId];
    return def.name;
  };
})(globalThis.GOES || (globalThis.GOES = {}));
