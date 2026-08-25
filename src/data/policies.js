/* ---------------------------------------------------------------
 * Políticas de empresa y programas de cultura.
 *
 * Las políticas no cuestan GOes: cuestan foco del CEO. Son las
 * decisiones que definen QUÉ tipo de empresa estás construyendo,
 * y casi todas tienen un canje incómodo.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var POLICIES = [
    {
      id: 'priority', name: 'Prioridad operativa', role: 'ceo',
      desc: '¿A qué le das la capacidad cuando no alcanza para todo?',
      options: [
        { id: 'sla', name: 'Cumplir plazos', hint: 'Primero lo que vence. Reputación estable, estrategia postergada.',
          weights: { rutina: 1.15, ejecucion: 1.15, relacion: 1.0, estrategia: 0.55 }, slaBonus: 0.15 },
        { id: 'value', name: 'Seguir el valor', hint: 'Primero lo que más paga. Buen margen, algún plazo se cae.',
          weights: { rutina: 0.9, ejecucion: 1.15, relacion: 1.1, estrategia: 0.9 }, marginBonus: 0.07 },
        { id: 'strategy', name: 'Proteger la estrategia', hint: 'Se reserva tiempo para pensar aunque duela hoy.',
          weights: { rutina: 0.8, ejecucion: 0.95, relacion: 1.0, estrategia: 1.9 }, slaBonus: -0.12 }
      ],
      def: 'sla'
    },
    {
      id: 'aiPolicy', name: 'Gobierno de la IA', role: 'cto',
      desc: '¿Cuánta autonomía le das a los agentes?',
      options: [
        { id: 'shadow', name: 'Que corra sola', hint: 'Máxima velocidad, cero control. Los incidentes van a llegar.',
          agentCap: 0.16, reliability: -0.14, cultureDelta: -0.7, incidentRisk: 0.18 },
        { id: 'supervised', name: 'Supervisada', hint: 'Humano en el lazo donde importa. El punto de equilibrio.',
          agentCap: 0, reliability: 0, cultureDelta: 0, incidentRisk: 0.05 },
        { id: 'strict', name: 'Todo con visto humano', hint: 'Muy confiable y muy lento. Pagás la seguridad en capacidad.',
          agentCap: -0.22, reliability: 0.12, cultureDelta: 0.3, incidentRisk: 0.01, supervisionExtra: 0.35 }
      ],
      def: 'supervised'
    },
    {
      id: 'workday', name: 'Régimen de trabajo', role: 'chro',
      desc: 'Cómo trabaja tu gente todos los días.',
      options: [
        { id: 'sprint', name: 'Modo sprint permanente', hint: '+12% de capacidad humana y la cultura se desangra.',
          humanCap: 0.12, cultureDelta: -1.6, burnout: 0.25 },
        { id: 'sostenible', name: 'Sostenible', hint: 'Ni héroes ni relojes. Neutral.',
          humanCap: 0, cultureDelta: 0, burnout: 0 },
        { id: 'short', name: 'Semana de 4 días', hint: '-8% de capacidad, cultura y retención muy arriba.',
          humanCap: -0.08, cultureDelta: 2.0, burnout: -0.35, retention: 0.4 }
      ],
      def: 'sostenible'
    },
    {
      id: 'valueShare', name: 'Reparto del valor', role: 'ceo',
      desc: 'Cuando la empresa gana, ¿quién gana?',
      options: [
        { id: 'none', name: 'Todo a caja', hint: 'Maximiza GOes hoy. La gente lo nota.',
          cultureDelta: -0.5, cashKeep: 1.0 },
        { id: 'bonus', name: 'Bono por resultado', hint: 'Se reparte el 12% de la utilidad del turno.',
          cultureDelta: 1.4, profitShare: 0.12 },
        { id: 'equity', name: 'Participación real', hint: 'Se reparte el 20%. Cultura y retención altísimas.',
          cultureDelta: 2.6, profitShare: 0.20, retention: 0.5 }
      ],
      def: 'none'
    },
    {
      id: 'transparency', name: 'Transparencia sobre la IA', role: 'chro',
      desc: '¿Le contás al equipo qué hace cada agente y para qué?',
      options: [
        { id: 'opaque', name: 'Se implementa y punto', hint: 'Rápido de instalar, miedo adentro. Sube el riesgo de conflicto.',
          cultureDelta: -1.5, adoption: -0.12, conflictRisk: 0.16 },
        { id: 'open', name: 'Abierta y explicada', hint: 'El equipo entiende y adopta. Los agentes rinden más.',
          cultureDelta: 1.6, adoption: 0.12, conflictRisk: 0.02 }
      ],
      def: 'opaque'
    }
  ];

  /* Inversiones puntuales en las personas. Cuestan GOes y foco,
     y su efecto es acumulativo: la cultura es un stock, no un evento. */
  var CULTURE_PROGRAMS = [
    { id: 'cross-training', name: 'Formación cruzada', cost: 320, role: 'chro',
      culture: 5, xpBoost: 0.10, effect: 'Todos ganan 10% más experiencia de forma permanente.',
      desc: 'La gente aprende el trabajo del otro. Menos cuellos de botella, más criterio.' },
    { id: 'ai-literacy', name: 'Alfabetización en IA', cost: 380, role: 'chro',
      culture: 4, adoption: 0.14, effect: 'Los agentes rinden 14% más de forma permanente.',
      desc: 'El equipo aprende a delegarle bien a un agente y a desconfiar cuando corresponde.' },
    { id: 'strategy-time', name: 'Tiempo protegido para pensar', cost: 300, role: 'ceo',
      culture: 3, strategyBoost: 0.16, effect: '+16% de capacidad de estrategia de forma permanente.',
      desc: 'Un día al mes sin operación. Suena a lujo hasta que ves los resultados.' },
    { id: 'care', name: 'Cuidado del clima', cost: 260, role: 'chro',
      culture: 8, burnoutShield: 0.22, effect: '-22% de burnout de forma permanente.',
      desc: 'Cargas razonables, escucha real y algo tan raro como agradecer.' },
    { id: 'career-paths', name: 'Planes de carrera', cost: 420, role: 'coo',
      culture: 6, retention: 0.35, promoDiscount: 0.18, effect: 'Promociones 18% más baratas y menos renuncias.',
      desc: 'Cada persona sabe cuál es su próximo escalón y qué le falta para llegar.' },
    { id: 'profit-transparency', name: 'Números abiertos', cost: 180, role: 'cfo',
      culture: 5, effect: 'Cultura +5. Las decisiones difíciles se entienden.',
      desc: 'Todo el equipo ve la caja, el margen y por qué se decide lo que se decide.' }
  ];

  G.POLICIES = POLICIES;
  G.POLICIES_BY_ID = G.U.by(POLICIES, 'id');
  G.CULTURE_PROGRAMS = CULTURE_PROGRAMS;
  G.policyOption = function (policyId, optionId) {
    var p = G.POLICIES_BY_ID[policyId];
    if (!p) return null;
    for (var i = 0; i < p.options.length; i++) if (p.options[i].id === optionId) return p.options[i];
    return p.options[0];
  };
})(globalThis.GOES || (globalThis.GOES = {}));
