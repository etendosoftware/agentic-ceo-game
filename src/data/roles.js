/* ---------------------------------------------------------------
 * Roles humanos.
 *
 * Cada persona tiene 1.0 de tiempo por turno y un vector de
 * eficacia: cuántas unidades de trabajo produce si dedicara TODO
 * su tiempo a esa naturaleza de trabajo.
 *
 * Detalle clave del diseño: la experiencia (xp) se gana casi solo
 * haciendo ejecución, relación y estrategia. La rutina casi no
 * enseña nada. Por eso automatizar la rutina no solo libera
 * tiempo: acelera el crecimiento profesional de tu gente.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  function eff(rutina, ejecucion, relacion, estrategia) {
    return { rutina: rutina, ejecucion: ejecucion, relacion: relacion, estrategia: estrategia };
  }

  var ROLES = [
    {
      id: 'junior', name: 'Analista Junior', abbr: 'JR', tier: 1,
      eff: eff(9, 5, 2, 0.5), salary: 190, hireCost: 220, hireable: true,
      shirt: '#5b8dd6',
      desc: 'Manos rápidas, criterio en formación. Hoy sostiene la operación.',
      note: 'Si lo dejás años en rutina, no crece y se va.'
    },
    {
      id: 'specialist', name: 'Especialista', abbr: 'ESP', tier: 2,
      eff: eff(8, 9.5, 3, 1.5), salary: 320, hireCost: 380, hireable: true,
      shirt: '#3fd0c9',
      desc: 'Domina el oficio del rubro. Es tu motor de ejecución.',
      note: 'Rinde el doble cuando no lo interrumpe la rutina.'
    },
    {
      id: 'senior', name: 'Senior Referente', abbr: 'SR', tier: 3,
      eff: eff(7, 12, 5, 3.5), salary: 470, hireCost: 620, hireable: true,
      shirt: '#2f9e8f',
      desc: 'Resuelve lo que nadie más puede y forma a los demás.',
      note: 'Tenerlo cargando datos es la forma más cara de perder plata.'
    },
    {
      id: 'lead', name: 'Team Lead', abbr: 'TL', tier: 3,
      eff: eff(6, 8, 6, 4), salary: 520, hireCost: 640, hireable: true,
      shirt: '#8f7ae5', teamBoost: 0.07, cultureBoost: 0.8,
      desc: 'Coordina, desatasca y sostiene el clima del equipo.',
      note: '+7% de eficacia a todo el equipo y te devuelve una decisión por mes.'
    },
    {
      id: 'strategist', name: 'Estratega', abbr: 'EST', tier: 4,
      eff: eff(3, 7, 7, 9), salary: 620, hireCost: 1100, hireable: false,
      shirt: '#e05fd8', strategyBoost: 1.0,
      desc: 'Decide a qué juega la empresa. Convierte capacidad en propuesta de valor.',
      note: 'No se contrata: se forma. Promoveé un senior. Te devuelve una decisión por mes.'
    },
    {
      id: 'account', name: 'Account Manager', abbr: 'ACC', tier: 2,
      eff: eff(5, 3, 10, 2), salary: 350, hireCost: 400, hireable: true,
      shirt: '#ffb03a', churnShield: 0.25,
      desc: 'La cara ante el cliente. Sostiene el vínculo cuando algo sale mal.',
      note: 'Reduce la fuga de clientes un 25%.'
    },
    {
      id: 'sales', name: 'Comercial', abbr: 'COM', tier: 2,
      eff: eff(4, 2, 9, 3), salary: 330, hireCost: 380, hireable: true,
      shirt: '#f0763a', demandBoost: 0.10,
      desc: 'Trae trabajo. Ojo: trae más trabajo del que podés entregar.',
      note: '+10% de demanda entrante.'
    },
    {
      id: 'agentops', name: 'AI Ops / Orquestador', abbr: 'OPS', tier: 3,
      eff: eff(7, 6, 2, 3), salary: 540, hireCost: 700, hireable: true,
      shirt: '#4fc3f7', supervision: 3.4, agentBoost: 0.10,
      desc: 'El rol que no existía hace tres años: gobierna la flota de agentes.',
      note: 'Supervisa hasta 3,4 agentes y les sube 10% de eficacia.'
    },
    {
      id: 'steward', name: 'Data Steward', abbr: 'DAT', tier: 2,
      eff: eff(8, 4, 2, 2), salary: 420, hireCost: 480, hireable: true,
      shirt: '#9ccc65', dataQuality: 2.6,
      desc: 'Custodia el dato. Sin dato confiable, ningún agente sirve.',
      note: '+2,6 de calidad de dato por turno.'
    },
    {
      id: 'culture', name: 'People & Culture', abbr: 'P&C', tier: 2,
      eff: eff(5, 3, 5, 3), salary: 400, hireCost: 460, hireable: true,
      shirt: '#f48fb1', cultureGain: 2.4, burnoutShield: 0.30,
      desc: 'Cuida a las personas que sostienen todo esto.',
      note: '+2,4 de cultura por turno y -30% de burnout.'
    }
  ];

  /* Caminos de promoción: formar sale más barato que contratar
     y no rompe la cultura como sí lo hace reemplazar gente. */
  var PROMOTIONS = {
    junior:     [{ to: 'specialist', cost: 260, xp: 14 }],
    specialist: [{ to: 'senior', cost: 420, xp: 34 },
                 { to: 'account', cost: 300, xp: 26 },
                 { to: 'steward', cost: 300, xp: 26 }],
    senior:     [{ to: 'strategist', cost: 560, xp: 62 },
                 { to: 'lead', cost: 480, xp: 54 },
                 { to: 'agentops', cost: 520, xp: 50 }],
    account:    [{ to: 'strategist', cost: 620, xp: 66 }],
    steward:    [{ to: 'agentops', cost: 480, xp: 48 }]
  };

  /* cuánta xp da una hora de cada naturaleza de trabajo */
  var XP_PER_WORK = { rutina: 0.22, ejecucion: 1.0, relacion: 1.05, estrategia: 1.7 };

  var FIRST_NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elena', 'Facundo', 'Gala', 'Hugo',
                     'Irina', 'Joaquín', 'Karen', 'Lucas', 'Mara', 'Nico', 'Olivia', 'Pablo',
                     'Rita', 'Sofía', 'Tomás', 'Vera', 'Wanda', 'Ximena', 'Yago', 'Zoe'];
  var LAST_NAMES = ['Aguirre', 'Bianchi', 'Cabrera', 'Duarte', 'Escobar', 'Ferrari', 'Gómez',
                    'Herrera', 'Ibarra', 'Juárez', 'Klein', 'Lombardi', 'Molina', 'Núñez',
                    'Ortiz', 'Paz', 'Quiroga', 'Ríos', 'Sosa', 'Torres'];

  G.ROLES = ROLES;
  G.ROLES_BY_ID = G.U.by(ROLES, 'id');
  G.PROMOTIONS = PROMOTIONS;
  G.XP_PER_WORK = XP_PER_WORK;
  G.FIRST_NAMES = FIRST_NAMES;
  G.LAST_NAMES = LAST_NAMES;
})(globalThis.GOES || (globalThis.GOES = {}));
