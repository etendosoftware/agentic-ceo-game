/* ---------------------------------------------------------------
 * Constantes del dominio.
 *
 * El corazón pedagógico del juego son las CUATRO NATURALEZAS DEL
 * TRABAJO. Toda la demanda de cualquier rubro se descompone en
 * ellas, y cada tipo de recurso (humano / agente / modulo ERP)
 * rinde distinto en cada una:
 *
 *   RUTINA     -> los agentes de IA con ERP agéntico la devoran.
 *   EJECUCIÓN  -> humano + copiloto: el mejor rendimiento es mixto.
 *   RELACIÓN   -> humano casi puro; la IA asiste, no reemplaza.
 *   ESTRATEGIA -> solo humanos con tiempo y contexto liberado.
 *
 * Ganar exige las cuatro. Automatizar rutina no es el fin: es lo
 * que libera personas para relación y estrategia, que es donde
 * se generan los GOes grandes y el valor de la empresa.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var WORK = ['rutina', 'ejecucion', 'relacion', 'estrategia'];

  var WORK_META = {
    rutina:     { key: 'rutina',     name: 'Rutina',     abbr: 'RUT', color: '#8a93a6', desc: 'Carga de datos, facturación, seguimiento, reportes. Trabajo necesario y repetitivo.' },
    ejecucion:  { key: 'ejecucion',  name: 'Ejecución',  abbr: 'EJE', color: '#3fd0c9', desc: 'La producción del servicio. Oficio. Rinde mejor con humano + copiloto.' },
    relacion:   { key: 'relacion',   name: 'Relación',   abbr: 'REL', color: '#ffb03a', desc: 'Clientes, confianza, negociación. La IA asiste; la persona sostiene el vínculo.' },
    estrategia: { key: 'estrategia', name: 'Estrategia', abbr: 'EST', color: '#e05fd8', desc: 'Decidir a qué jugar. Requiere personas con tiempo, contexto y criterio.' }
  };

  var CONFIG = {
    TURNS: 24,               /* 24 meses = 2 años */
    FOCUS_PER_TURN: 2,       /* acciones por turno: el foco del CEO es el recurso escaso */
    FOCUS_MAX: 4,            /* techo del foco: se gana delegando en liderazgo real */
    ACT_BREAKS: [8, 16],     /* fin de acto I y II */
    START_REPUTATION: 45,
    START_CULTURE: 60,
    START_DATA: 25,
    MAX_HEADCOUNT: 24,
    MAX_AGENTS: 16,
    /* fallo por caja: se pierde si la caja queda negativa dos turnos seguidos */
    BANKRUPT_GRACE: 2,
    LOSE_REPUTATION: 12,
    LOSE_CULTURE: 12,
    /* techo de capacidad de un agente sin ERP agéntico:
       sin sistema de registro sobre el que actuar, la IA sugiere pero no ejecuta */
    AGENT_CAP_NO_ERP: 0.45,
    /* unidades de supervisión humana que consume cada agente desplegado */
    SUPERVISION_PER_AGENT: 0.5,
    /* utilización a partir de la cual el equipo se quema */
    BURNOUT_UTIL: 0.92
  };

  var ROLES_PLAYER = {
    ceo:  { id: 'ceo',  name: 'CEO',  desc: 'Rumbo, contratos, políticas, cierre de turno.' },
    coo:  { id: 'coo',  name: 'COO',  desc: 'Personas, contrataciones, promociones, formación.' },
    cto:  { id: 'cto',  name: 'CTO',  desc: 'Agentes de IA, módulos Etendo, calidad del dato.' },
    cfo:  { id: 'cfo',  name: 'CFO',  desc: 'Caja, inversion, margen, licencias.' },
    chro: { id: 'chro', name: 'CHRO', desc: 'Cultura, clima, reparto de valor.' }
  };

  var ACTS = [
    { id: 1, name: 'Acto I - Sobrevivir',  from: 1,  to: 8,  hint: 'Que la caja no muera. Sacar el trabajo con lo justo.' },
    { id: 2, name: 'Acto II - Escalar',    from: 9,  to: 16, hint: 'Automatizar la rutina y liberar personas hacia arriba.' },
    { id: 3, name: 'Acto III - Liderar',   from: 17, to: 24, hint: 'Valor estratégico, cultura y contratos premium.' }
  ];

  G.WORK = WORK;
  G.WORK_META = WORK_META;
  G.CONFIG = CONFIG;
  G.ROLES_PLAYER = ROLES_PLAYER;
  G.ACTS = ACTS;
})(globalThis.GOES || (globalThis.GOES = {}));
