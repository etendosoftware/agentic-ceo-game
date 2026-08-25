/* ---------------------------------------------------------------
 * Reloj de tiempo real.
 *
 * El mes sigue siendo la unidad que resuelve la simulación —eso no
 * cambia y por eso el determinismo del motor queda intacto—, pero
 * ahora el mes *transcurre*: 30 días que corren solos y el jugador
 * decide mientras tanto. Puede pausar cuando quiera.
 *
 * El reloj vive FUERA del estado de la partida a propósito. El
 * estado se serializa para el replay y el ranking verificable; el
 * momento en que el jugador apretó pausa no puede cambiar el
 * resultado de nada, así que no tiene por qué estar ahí.
 *
 * Pausas: hay dos, y son distintas.
 *  - la del jugador (speed = 0): es una decisión suya, se respeta.
 *  - el `hold`: una pausa forzada por el juego (hay un modal
 *    abierto, saltó un evento). Se apila por motivo y al soltarse
 *    devuelve la velocidad que el jugador tenía elegida.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var DAYS_PER_MONTH = 30;

  /* milisegundos de tiempo real por día de juego, por velocidad.
     x1 => mes de 45s: hay que poder mirar los KPIs, el equipo y el
     mercado antes de decidir, y a 15s el mes se iba sin leer nada.
     La partida completa de 24 meses ronda los 18 minutos a x1; x2 y
     x4 están para el que ya conoce el tablero, y x½ para el que
     quiere estudiarlo entero. El ritmo de las decisiones no cambia:
     sigue habiendo una por mes, en el día que fija la seed. */
  var SPEEDS = [
    { id: 0, label: '||',  name: 'Pausa',  dayMs: Infinity },
    { id: 1, label: '\u00bd', name: 'x\u00bd',    dayMs: 3000 },
    { id: 2, label: '>',   name: 'x1',     dayMs: 1500 },
    { id: 3, label: '>>',  name: 'x2',     dayMs: 750 },
    { id: 4, label: '>>>', name: 'x4',     dayMs: 375 }
  ];

  /* velocidad de arranque: x1, el ritmo pensado para leer los
     paneles sin apuro. Las otras están para el que ya sabe. */
  var DEFAULT_SPEED = 2;

  var state = {
    day: 0,            /* 0..30, fraccionario: el progreso del mes */
    speed: 2,          /* velocidad elegida por el jugador */
    holds: [],         /* motivos de pausa forzada */
    elapsed: 0         /* ms acumulados dentro del día en curso */
  };

  function reset(speed) {
    state.day = 0;
    state.elapsed = 0;
    state.holds = [];
    state.speed = speed != null ? speed : DEFAULT_SPEED;
  }

  /* arranca un mes nuevo sin tocar la velocidad ni los holds */
  function startMonth() {
    state.day = 0;
    state.elapsed = 0;
  }

  function held() { return state.holds.length > 0; }

  function running() { return state.speed > 0 && !held(); }

  function hold(reason) {
    if (state.holds.indexOf(reason) < 0) state.holds.push(reason);
  }

  function release(reason) {
    var i = state.holds.indexOf(reason);
    if (i >= 0) state.holds.splice(i, 1);
  }

  function releaseAll() { state.holds = []; }

  function setSpeed(v) {
    state.speed = Math.max(0, Math.min(SPEEDS.length - 1, v | 0));
    return state.speed;
  }

  /* La pausa recuerda a qué velocidad estabas: volver de una pausa
     no debería devolverte a un ritmo que no elegiste. */
  var lastSpeed = DEFAULT_SPEED;

  function toggle() {
    if (state.speed > 0) {
      lastSpeed = state.speed;
      state.speed = 0;
    } else {
      state.speed = lastSpeed || DEFAULT_SPEED;
    }
    return state.speed;
  }

  function faster() { return setSpeed(state.speed + 1); }
  function slower() { return setSpeed(state.speed - 1); }

  /* Avanza el reloj. Devuelve cuántos días enteros se cruzaron en
     este frame y si el mes llegó a su fin. El llamador decide qué
     hacer con eso: el reloj no sabe nada de la simulación. */
  function tick(dtMs) {
    var out = { days: 0, monthEnd: false, day: Math.floor(state.day) };
    if (!running() || state.day >= DAYS_PER_MONTH) {
      out.monthEnd = state.day >= DAYS_PER_MONTH;
      return out;
    }
    var dayMs = SPEEDS[state.speed].dayMs;
    state.elapsed += dtMs;
    while (state.elapsed >= dayMs && state.day < DAYS_PER_MONTH) {
      state.elapsed -= dayMs;
      state.day += 1;
      out.days++;
    }
    /* fracción del día en curso: la barra de tiempo avanza suave */
    var frac = state.day < DAYS_PER_MONTH ? Math.min(0.999, state.elapsed / dayMs) : 0;
    out.day = Math.floor(state.day);
    out.progress = Math.min(1, (state.day + frac) / DAYS_PER_MONTH);
    out.monthEnd = state.day >= DAYS_PER_MONTH;
    return out;
  }

  function progress() {
    var dayMs = SPEEDS[state.speed] ? SPEEDS[state.speed].dayMs : Infinity;
    var frac = isFinite(dayMs) && state.day < DAYS_PER_MONTH ? state.elapsed / dayMs : 0;
    return Math.min(1, (state.day + frac) / DAYS_PER_MONTH);
  }

  /* día actual mostrable: 1..30 */
  function day() { return Math.min(DAYS_PER_MONTH, Math.floor(state.day) + 1); }

  function daysLeft() { return Math.max(0, DAYS_PER_MONTH - Math.floor(state.day)); }

  /* salta el resto del mes: el jugador ya decidió todo lo que quería */
  function skipToEnd() { state.day = DAYS_PER_MONTH; state.elapsed = 0; }

  /* El día en que salta el evento del mes.
     Determinista a partir de seed + turno, y calculado con un hash
     propio: no toca el RNG de la partida, así que el resultado de
     la simulación es idéntico con o sin reloj. */
  function eventDay(seed, turn) {
    var h = 2166136261 >>> 0;
    var str = String(seed) + '#' + turn;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return 5 + (h % 19);          /* entre el día 5 y el 23 */
  }

  G.Clock = {
    DAYS_PER_MONTH: DAYS_PER_MONTH,
    SPEEDS: SPEEDS,
    DEFAULT_SPEED: DEFAULT_SPEED,
    state: state,
    reset: reset,
    startMonth: startMonth,
    tick: tick,
    progress: progress,
    day: day,
    daysLeft: daysLeft,
    skipToEnd: skipToEnd,
    eventDay: eventDay,
    hold: hold,
    release: release,
    releaseAll: releaseAll,
    held: held,
    running: running,
    setSpeed: setSpeed,
    toggle: toggle,
    faster: faster,
    slower: slower,
    get speed() { return state.speed; }
  };
})(globalThis.GOES || (globalThis.GOES = {}));
