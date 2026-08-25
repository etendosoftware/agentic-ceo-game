/* ---------------------------------------------------------------
 * Índice Agéntico: el puntaje final.
 *
 * Está construido para que NO se pueda ganar solo con plata ni
 * solo con automatización. La caja pesa un 20%. Cultura y valor
 * estratégico juntos pesan más del 40%. Y hay dos multiplicadores
 * que premian exactamente lo que el juego quiere enseñar:
 *
 *   hibridez  -> tener equipo humano y flota de agentes en
 *                proporción sana, no uno solo de los dos.
 *   elevación -> qué porcentaje de tu gente terminó en roles
 *                estratégicos en vez de tareas repetitivas.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var U = G.U, S = G.State;

  /* Umbrales calibrados contra 160 partidas de bots: la estrategia
     híbrida bien ejecutada aterriza en S. S+ exige además no tener
     incidentes de IA, no perder gente y sacar productividad real
     por integrante: es deliberadamente difícil. */
  var TIERS = [
    { min: 960, code: 'S+', name: 'Empresa Agéntica', desc: 'Equipos híbridos, personas en lo estratégico, un ERP que ejecuta y cero desprolijidades. Esto es el techo.' },
    { min: 830, code: 'S',  name: 'Referente del rubro', desc: 'Operación agéntica madura con gente que crece. Falta afinar el detalle.' },
    { min: 690, code: 'A',  name: 'Empresa sólida', desc: 'Buen balance. La automatización trabaja para las personas, no contra ellas.' },
    { min: 520, code: 'B',  name: 'En transición', desc: 'Arrancaste la transformación pero quedó a mitad de camino.' },
    { min: 350, code: 'C',  name: 'Sobreviviente', desc: 'La empresa sigue en pie. La eficiencia todavía depende de aguantar.' },
    { min: 0,   code: 'D',  name: 'Apagando incendios', desc: 'Nunca salió del modo urgencia. La operación se comió la estrategia.' }
  ];

  var STRATEGIC_ROLES = ['senior', 'lead', 'strategist', 'agentops', 'account', 'steward', 'culture'];

  function compute(s) {
    var h = s.history;
    var n = Math.max(1, h.length);

    var doneSum = 0, spentSum = 0, incidents = 0, quits = 0, deudaSum = 0, veSum = 0;
    var workerSum = 0, routineShareSum = 0, agentWorkSum = 0, humanWorkSum = 0;
    for (var i = 0; i < h.length; i++) {
      doneSum += h[i].done;
      incidents += h[i].incidents;
      quits += h[i].quits;
      deudaSum += h[i].deuda;
      veSum += h[i].valorEstrategico;
      workerSum += h[i].headcount + h[i].agentCount * 0.6;
      routineShareSum += h[i].humanRoutineShare;
      agentWorkSum += h[i].doneByAgent;
      humanWorkSum += h[i].doneByHuman;
    }

    /* --- patrimonio: caja + lo que la empresa vale más allá de la caja --- */
    var patrimonio = s.goes + S.productIncome(s) * 10 + s.contracts.length * 90 +
                     s.valorEstrategico * 28 + s.reputacion * 12;
    var cValor = U.clamp(patrimonio / 340, 0, 100);

    var cRep = s.reputacion;
    var cCult = s.cultura;
    var cVE = s.valorEstrategico;

    var avgWorkers = workerSum / n;
    var avgDone = doneSum / n;
    var throughput = avgDone / Math.max(1, avgWorkers);
    var cEfic = U.clamp((throughput / 13) * 100, 0, 100);

    /* --- multiplicadores --- */
    var humans = s.people.length;
    var agents = s.agents.length;
    var ratio = agents / Math.max(1, humans);
    var hibridez = (humans >= 2 && agents >= 1) ? U.bell(ratio, 1.0, 0.85) : 0;

    var strategic = 0;
    for (var p = 0; p < s.people.length; p++) {
      if (STRATEGIC_ROLES.indexOf(s.people[p].role) >= 0) strategic++;
    }
    var elevacion = humans > 0 ? strategic / humans : 0;

    var mult = 1 + 0.15 * hibridez + 0.15 * elevacion;

    /* --- penalizaciones --- */
    var penal = incidents * 2.2 + quits * 2.6 + (deudaSum / n) * 0.16;
    if (s.flags.gutted) penal += 18;

    var raw = 0.20 * cValor + 0.17 * cRep + 0.20 * cCult + 0.22 * cVE + 0.21 * cEfic;
    /* factor de calibración: la estrategia de referencia (híbrida con
       Etendo, jugada correctamente por un bot) aterriza en rango A.
       S y S+ exigen jugar mejor que eso. */
    var total = (raw * mult - penal) * 8.8;

    if (s.ended && s.ended.reason !== 'completo') total *= 0.45;
    total = Math.max(0, Math.round(total));

    var tier = TIERS[TIERS.length - 1];
    for (var t = 0; t < TIERS.length; t++) if (total >= TIERS[t].min) { tier = TIERS[t]; break; }

    return {
      total: total,
      tier: tier,
      parts: [
        { key: 'valor',      label: 'Patrimonio',        value: Math.round(cValor), weight: 0.20 },
        { key: 'reputacion', label: 'Reputación',        value: Math.round(cRep),  weight: 0.17 },
        { key: 'cultura',    label: 'Cultura',           value: Math.round(cCult), weight: 0.20 },
        { key: 've',         label: 'Estrategia',        value: Math.round(cVE),   weight: 0.22 },
        { key: 'eficiencia', label: 'Eficiencia',        value: Math.round(cEfic), weight: 0.21 }
      ],
      mult: U.round2(mult),
      hibridez: U.round2(hibridez),
      elevacion: U.round2(elevacion),
      penal: Math.round(penal),
      stats: {
        turnos: h.length,
        headcount: humans,
        agentes: agents,
        modulos: s.modules.length,
        productos: s.products.length,
        ratio: U.round2(ratio),
        rolesEstrategicos: strategic,
        incidentes: incidents,
        renuncias: quits,
        rutinaHumanaProm: U.round2(routineShareSum / n),
        trabajoAgentes: Math.round(agentWorkSum),
        trabajoHumano: Math.round(humanWorkSum),
        throughput: U.round1(throughput),
        acciones: s.actions
      },
      verdicts: verdicts(s, {
        hibridez: hibridez, elevacion: elevacion, routine: routineShareSum / n,
        agentWork: agentWorkSum, humanWork: humanWorkSum, incidents: incidents, quits: quits
      })
    };
  }

  /* Lecturas del final de partida: acá se explicita la moraleja
     sin sermonear, con los números de la partida en la mano. */
  function verdicts(s, m) {
    var out = [];
    var busId = s.modules.indexOf('agentic-bus') >= 0;

    if (s.agents.length === 0) {
      out.push({ tone: 'bad', text: 'Nunca desplegaste un agente. Tu gente hizo a mano todo lo que una máquina hace mejor, y lo pagaste en cultura y en techo de crecimiento.' });
    } else if (s.people.length <= 3 && s.agents.length >= 5) {
      out.push({ tone: 'bad', text: 'Reemplazaste gente por agentes. Ganaste margen y perdiste criterio: sin personas en lo estratégico, el valor de la empresa se estanca.' });
    } else if (m.hibridez > 0.6) {
      out.push({ tone: 'good', text: 'Equipo híbrido real: ' + s.people.length + ' personas y ' + s.agents.length + ' agentes trabajando en proporción sana. Es el punto donde la eficiencia no cuesta cultura.' });
    }

    if (!busId && s.agents.length >= 3) {
      out.push({ tone: 'warn', text: 'Tuviste agentes pero nunca activaste el Agentic Bus: trabajaron al ' + Math.round(G.State.agentCeiling(s) * 100) + '% de su capacidad, sugiriendo en vez de ejecutar.' });
    } else if (busId) {
      out.push({ tone: 'good', text: 'Con el ERP agéntico conectado, tus agentes pasaron de sugerir a ejecutar sobre el sistema de registro. Ahí cambió la escala.' });
    }

    if (m.routine > 0.42) {
      out.push({ tone: 'bad', text: 'Tu gente pasó el ' + Math.round(m.routine * 100) + '% de su tiempo en rutina. Casi no ganó experiencia y casi no pudo pensar.' });
    } else if (m.routine < 0.24) {
      out.push({ tone: 'good', text: 'Solo el ' + Math.round(m.routine * 100) + '% del tiempo humano se fue en rutina. Ese es el número que libera estrategia.' });
    }

    if (m.elevacion >= 0.5) {
      out.push({ tone: 'good', text: 'La mitad o más de tu equipo terminó en roles estratégicos o de vínculo. No achicaste: elevaste.' });
    } else if (m.elevacion < 0.25 && s.people.length >= 4) {
      out.push({ tone: 'warn', text: 'Casi nadie subió de rol. Automatizar sin promover deja a la empresa con capacidad y sin criterio.' });
    }

    if (s.valorEstrategico < 25) {
      out.push({ tone: 'warn', text: 'El valor estratégico quedó en ' + Math.round(s.valorEstrategico) + '. Entregaste mucho y decidiste poco: el techo de facturación siempre fue el tamaño del equipo.' });
    }
    if (s.cultura >= 72) {
      out.push({ tone: 'good', text: 'Cultura en ' + Math.round(s.cultura) + '. La gente quiso quedarse, y eso se ve en el puntaje.' });
    }
    if (m.incidents >= 4) {
      out.push({ tone: 'bad', text: m.incidents + ' incidentes de IA. Autonomía sin gobierno se paga en reputación.' });
    }
    if (m.quits >= 3) {
      out.push({ tone: 'bad', text: m.quits + ' renuncias. Cada una se fue con conocimiento que no estaba escrito en ningún lado.' });
    }
    if (s.products.length >= 2) {
      out.push({ tone: 'good', text: 'Lanzaste ' + s.products.length + ' líneas propias: ingreso que ya no depende de las horas de nadie.' });
    }
    return out;
  }

  G.Score = { compute: compute, TIERS: TIERS, STRATEGIC_ROLES: STRATEGIC_ROLES };
})(globalThis.GOES || (globalThis.GOES = {}));
