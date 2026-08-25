/* ---------------------------------------------------------------
 * Misiones reales: el puente entre la partida y Etendo Go.
 *
 * El juego enseña una tesis —"un agente sin ERP agéntico rinde al
 * 45%"— y esa tesis solo se termina de entender cuando el jugador
 * la prueba en un ERP de verdad. Por eso cada misión de esta lista
 * ESPEJA un módulo o una mecánica del juego (`mirrors`): la
 * pantalla no dice "registrate", dice "esto que acabás de instalar
 * en tu empresa de mentira, hacelo una vez en la de verdad".
 *
 * Los puntos están calibrados contra el Índice Agéntico, cuyo techo
 * ronda los 1000: las nueve misiones suman 370 y desbloquean un
 * multiplicador de hasta x1.25. Un CEO con su Etendo real conectado
 * termina bastante arriba del que solo juega —esa es la idea— pero
 * entre dos jugadores conectados sigue ganando el que mejor juega.
 * Si registrarse valiera más que jugar bien, el ranking dejaría de
 * significar algo y el juego dejaría de convencer a nadie.
 *
 * `tier` ordena el embudo:
 *   1 cuenta      -> fricción mínima, el sí más barato
 *   2 operación   -> ya cargó datos: el ERP dejó de ser una demo
 *   3 agéntico    -> conectó un asistente y lo dejó ejecutar
 *   4 equipo      -> metió a otra persona adentro: eso ya es adopción
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var APP = 'https://go.staging.etendo.cloud/';

  var REAL_MISSIONS = [
    {
      id: 'signup', tier: 1, pts: 25, mirrors: null,
      name: 'Crear tu cuenta en Etendo Go',
      verb: 'Registrate y entrá',
      where: 'go.staging.etendo.cloud',
      path: '',
      desc: 'Una cuenta real, gratis, con tu correo de trabajo.',
      why: 'En el juego arrancás con la empresa ya montada. En la vida real, el primer paso es tener dónde.'
    },
    {
      id: 'org', tier: 1, pts: 20, mirrors: null,
      name: 'Configurar tu organización',
      verb: 'Cargá tu empresa',
      where: 'Settings › Organization',
      path: 'organization',
      desc: 'Nombre fiscal, moneda y calendario contable de tu empresa.',
      why: 'Es el equivalente real del nombre que le pusiste a tu empresa en la pantalla de inicio.'
    },
    {
      id: 'ledger', tier: 2, pts: 35, mirrors: 'core-ledger',
      name: 'Registrar tu primer asiento o factura de compra',
      verb: 'Cargá un movimiento',
      where: 'Finance',
      path: 'report-viewer?category=finance',
      desc: 'Un gasto real, con su cuenta y su impuesto.',
      why: 'Es Etendo Core: el libro de verdad. Sin sistema de registro no hay nada que un agente pueda ejecutar.'
    },
    {
      id: 'customer', tier: 2, pts: 30, mirrors: 'crm-360',
      name: 'Dar de alta un cliente real',
      verb: 'Cargá un cliente',
      where: 'Business Partners',
      path: 'business-partner',
      desc: 'Un cliente de verdad, con sus datos y su historia.',
      why: 'Es Clientes 360: la memoria de la empresa deja de vivir en la cabeza del account.'
    },
    {
      id: 'invoice', tier: 2, pts: 45, mirrors: 'projects-ops',
      name: 'Emitir tu primera factura de venta',
      verb: 'Facturá una vez',
      where: 'Quick Sales Order',
      path: 'quick-sales-order',
      desc: 'Un pedido y su factura, de punta a punta.',
      why: 'El ciclo completo en cinco minutos. Es la prueba de que el ERP ya opera, no solo guarda.'
    },
    {
      id: 'connect-ai', tier: 3, pts: 70, mirrors: 'agentic-bus',
      name: 'Conectar tu asistente de IA al ERP',
      verb: 'Conectá el asistente',
      where: 'Connections › Connect AI assistant',
      path: 'authorize',
      desc: 'Autorizá a un asistente (Claude, ChatGPT, el tuyo) a leer y escribir en tu Etendo con permisos y trazas.',
      why: 'Este es el Agentic Bus del juego, tal cual. Es el momento en que la IA deja de sugerir y empieza a ejecutar.'
    },
    {
      id: 'agent-action', tier: 3, pts: 65, mirrors: 'agentic-bus',
      name: 'Dejar que el agente haga una tarea real',
      verb: 'Pedile algo al agente',
      where: 'tu asistente, ya conectado',
      path: 'authorize',
      desc: 'Pedile que cargue un pedido, arme un informe o concilie algo. Y miralo hacerlo.',
      why: 'En el juego esto sube el techo del 45% al 100%. Afuera es exactamente la misma diferencia.'
    },
    {
      id: 'insight', tier: 3, pts: 35, mirrors: 'insight-engine',
      name: 'Sacar un informe y tomar una decisión con él',
      verb: 'Mirá tus números',
      where: 'Finance Reports',
      path: 'report-viewer?category=finance',
      desc: 'Márgenes, caja, desvíos. Los tuyos, no los del simulador.',
      why: 'Es el Motor de Decisión Agéntica: la estrategia deja de ser anual y pasa a ser mensual.'
    },
    {
      id: 'invite', tier: 4, pts: 45, mirrors: 'copilot-workspace',
      name: 'Invitar a alguien de tu equipo',
      verb: 'Sumá a un colega',
      where: 'Settings › Roles',
      path: 'roles',
      desc: 'Con su rol y sus permisos. Una persona más adentro del sistema.',
      why: 'Es el Copiloto en el Puesto de Trabajo: la herramienta sirve cuando la usa el equipo, no el CEO solo.'
    }
  ];

  /* Los perks son la otra mitad del trato: no solo sumás puntos
     afuera, la partida de adentro te queda mejor. Se aplican al
     crear la partida y quedan registrados en el replay, así que
     un servidor puede re-simularla y el puntaje sigue siendo
     verificable. Son ventajas de arranque, nunca de puntaje final:
     el Índice Agéntico se sigue ganando jugando. */
  var REAL_PERKS = [
    {
      id: 'founder-credit', needs: ['signup'],
      name: 'Crédito de fundador', short: '+450 GOes de caja inicial',
      desc: 'Por tener cuenta real en Etendo Go, tu empresa del juego arranca con más aire.',
      apply: function (s) { s.goes += 450; s.startCash += 450; }
    },
    {
      id: 'clean-books', needs: ['ledger', 'customer'],
      name: 'Libros ordenados', short: '+12 de calidad del dato inicial',
      desc: 'Cargaste movimientos y clientes reales: tu empresa del juego empieza con datos limpios.',
      apply: function (s) { s.dataQuality = G.U.clamp(s.dataQuality + 12, 0, 100); }
    },
    {
      id: 'wired-bus', needs: ['connect-ai'],
      name: 'Bus cableado', short: '+700 GOes y +6 de reputación',
      desc: 'Conectaste un asistente a tu ERP real. En el juego eso se paga como reputación y espalda.',
      apply: function (s) {
        s.goes += 700; s.startCash += 700;
        s.reputacion = G.U.clamp(s.reputacion + 6, 0, 100);
      }
    },
    {
      id: 'real-team', needs: ['invite'],
      name: 'Equipo adentro', short: '+8 de cultura inicial',
      desc: 'Metiste a alguien más en el sistema. La adopción real arranca ahí.',
      apply: function (s) { s.cultura = G.U.clamp(s.cultura + 8, 0, 100); }
    }
  ];

  function missionById(id) {
    for (var i = 0; i < REAL_MISSIONS.length; i++) {
      if (REAL_MISSIONS[i].id === id) return REAL_MISSIONS[i];
    }
    return null;
  }

  function perkById(id) {
    for (var i = 0; i < REAL_PERKS.length; i++) {
      if (REAL_PERKS[i].id === id) return REAL_PERKS[i];
    }
    return null;
  }

  /* La misión que espeja un módulo del juego: es lo que permite
     decirle al jugador, en el momento exacto en que instala algo,
     qué es eso mismo afuera del simulador. */
  function missionForModule(moduleId) {
    for (var i = 0; i < REAL_MISSIONS.length; i++) {
      if (REAL_MISSIONS[i].mirrors === moduleId) return REAL_MISSIONS[i];
    }
    return null;
  }

  function totalPoints() {
    var t = 0;
    for (var i = 0; i < REAL_MISSIONS.length; i++) t += REAL_MISSIONS[i].pts;
    return t;
  }

  var TIERS = {
    1: { name: 'Cuenta', desc: 'Tener dónde. Cinco minutos.' },
    2: { name: 'Operación', desc: 'Que el ERP registre tu empresa de verdad.' },
    3: { name: 'Agéntico', desc: 'Que la IA ejecute sobre ese registro. Acá está el salto.' },
    4: { name: 'Equipo', desc: 'Que lo use alguien más que vos.' }
  };

  G.ETENDO_APP = APP;
  G.REAL_MISSIONS = REAL_MISSIONS;
  G.REAL_PERKS = REAL_PERKS;
  G.MISSION_TIERS = TIERS;
  G.Missions = {
    byId: missionById,
    perkById: perkById,
    forModule: missionForModule,
    totalPoints: totalPoints
  };
})(globalThis.GOES || (globalThis.GOES = {}));
