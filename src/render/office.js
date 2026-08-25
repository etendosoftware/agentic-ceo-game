/* ---------------------------------------------------------------
 * Vista OFICINA: la empresa dibujada píxel por píxel.
 *
 * Todo es procedural, sin assets: el suelo isométrico, los
 * escritorios, las personas, los agentes flotando en el aire y el
 * rack de Etendo con una luz por módulo instalado.
 *
 * La escena no es decorativa: cada cosa que se ve es un dato del
 * estado. Los paquetes que cruzan la pantalla son el trabajo que
 * se hizo el mes pasado, con el color de su naturaleza, saliendo
 * de la persona o del agente que realmente lo hizo. Cuando el
 * Agentic Bus está activo, los haces que bajan del rack a los
 * agentes se vuelven sólidos: ahí se ve que dejaron de sugerir y
 * empezaron a ejecutar.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var P = G.PAL, F = G.Font, U = G.U;

  var VW = 384, VH = 216;

  /* ---- geometría isométrica ---- */
  var TW = 32, TH = 16;          /* ancho y alto de la baldosa */
  var GX = 6, GY = 4;            /* baldosas a lo ancho y a lo profundo */
  var OX = 176, OY = 118;        /* origen de la grilla en pantalla */

  function isoX(gx, gy) { return OX + (gx - gy) * (TW / 2); }
  function isoY(gx, gy) { return OY + (gx + gy) * (TH / 2); }

  var AIR_Y = 38;                /* la franja de aire donde flotan los agentes */
  var BUS_Y = 54;                /* el bus horizontal del ERP */
  var RACK = { x: 334, y: 62, w: 24, h: 80 };
  var BOARD = { x: 232, y: 60, w: 90, h: 32 };
  var INBOX = { x: 14, y: 158 };
  var OUTBOX = { x: 366, y: 158 };

  /* Si el sistema pide menos movimiento, la escena se congela: sigue
     mostrando exactamente la misma información, sin animación. */
  var reducedMotion = false;
  try {
    reducedMotion = typeof matchMedia === 'function' &&
                    matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) { reducedMotion = false; }

  var state = {
    t: 0,
    packets: [],
    shake: 0,
    flash: 0,
    flashColor: P.white,
    hotspots: [],
    lastTurnRendered: -1,
    sparks: []
  };

  /* ---------- primitivas ---------- */

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function tile(ctx, gx, gy, top, side) {
    var x = isoX(gx, gy), y = isoY(gx, gy);
    /* rombo dibujado por filas de píxeles: nada de antialias */
    for (var i = 0; i < TH; i++) {
      var half = i < TH / 2 ? i : (TH - 1 - i);
      var w = (half + 1) * 4;
      px(ctx, x - w / 2, y + i - TH / 2, w, 1, i === TH - 1 ? side : top);
    }
  }

  /* caja isométrica sencilla: tapa, frente y lateral */
  function isoBox(ctx, cx, cy, w, d, h, top, front, side) {
    var y0 = cy - h;
    for (var i = 0; i < d; i++) {
      var ww = w - i * 2;
      px(ctx, cx - ww / 2, y0 + i, ww, 1, top);
    }
    px(ctx, cx - w / 2 + 1, y0 + d, w - 2, h, front);
    px(ctx, cx - w / 2, y0 + d, 1, h, side);
    px(ctx, cx + w / 2 - 1, y0 + d, 1, h, side);
  }

  function glow(ctx, cx, cy, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (var rr = r; rr > 0; rr--) {
      ctx.globalAlpha = alpha * (1 - rr / (r + 1));
      ctx.fillRect(Math.round(cx - rr), Math.round(cy - rr), rr * 2, rr * 2);
    }
    ctx.restore();
  }

  /* ---------- sprites ---------- */

  function drawDesk(ctx, cx, cy, lit, hue) {
    isoBox(ctx, cx, cy, 22, 8, 5, P.wood, P.woodD, P.void0);
    /* monitor */
    px(ctx, cx + 3, cy - 16, 8, 6, P.ink3);
    px(ctx, cx + 4, cy - 15, 6, 4, lit ? (hue || P.screen) : P.glass);
    px(ctx, cx + 6, cy - 10, 2, 2, P.steel);
  }

  function drawChair(ctx, cx, cy) {
    px(ctx, cx - 4, cy - 3, 9, 3, P.steel);
    px(ctx, cx - 1, cy, 2, 3, P.ink3);
    px(ctx, cx - 4, cy + 3, 9, 1, P.void0);
  }

  function drawPerson(ctx, cx, cy, person, tt) {
    var role = G.ROLES_BY_ID[person.role];
    var bob = Math.sin(tt * 0.004 + (person.pid.charCodeAt(1) || 1)) > 0.6 ? 1 : 0;
    var y = cy - 14 - bob;
    var shirt = role.shirt;
    var tired = person.moral < 40;
    var burning = person.util > 1.0;

    /* sombra */
    px(ctx, cx - 3, cy - 1, 7, 1, P.void0);
    /* piernas */
    px(ctx, cx - 2, y + 9, 2, 4, P.steel);
    px(ctx, cx + 1, y + 9, 2, 4, P.steel);
    /* torso */
    px(ctx, cx - 3, y + 4, 7, 6, shirt);
    px(ctx, cx - 3, y + 4, 1, 6, P.ink3);
    /* brazos */
    px(ctx, cx - 4, y + 5, 1, 4, shirt);
    px(ctx, cx + 4, y + 5, 1, 4, shirt);
    /* cabeza */
    px(ctx, cx - 2, y, 5, 4, P.skin);
    px(ctx, cx - 2, y, 5, 2, P.hair);
    px(ctx, cx - 1, y + 2, 1, 1, P.ink);
    px(ctx, cx + 1, y + 2, 1, 1, P.ink);
    if (tired) px(ctx, cx - 1, y + 3, 3, 1, P.skinD);

    /* insignia del rol: dice de un vistazo quién es quién */
    px(ctx, cx + 3, y + 4, 2, 2, role.tier >= 4 ? P.magenta : (role.tier >= 3 ? P.amber : P.mist));

    /* burbuja de estado */
    if (burning) {
      var blink = Math.floor(tt / 260) % 2 === 0;
      if (blink) F.text(ctx, '!', cx - 1, y - 9, P.red);
    } else if (tired) {
      F.text(ctx, '.', cx - 1, y - 8, P.amber);
    } else if (person.lastAlloc && person.lastAlloc.estrategia > 0.35) {
      F.text(ctx, F.ICON.star, cx - 2, y - 9, P.magenta);
    }
  }

  function drawAgent(ctx, cx, cy, agent, tt, ceiling) {
    var def = G.AGENTS_BY_ID[agent.def];
    var hue = def.hue;
    var bob = Math.sin(tt * 0.0022 + (agent.aid.charCodeAt(1) || 2) * 1.7) * 2;
    var y = cy + bob;
    var weak = ceiling < 0.7;

    glow(ctx, cx, y, weak ? 3 : 6, hue, weak ? 0.16 : 0.30);
    /* núcleo en rombo */
    px(ctx, cx - 1, y - 4, 2, 1, hue);
    px(ctx, cx - 2, y - 3, 4, 1, hue);
    px(ctx, cx - 3, y - 2, 6, 3, hue);
    px(ctx, cx - 2, y + 1, 4, 1, hue);
    px(ctx, cx - 1, y + 2, 2, 1, hue);
    px(ctx, cx - 1, y - 2, 2, 2, P.white);

    /* confiabilidad: tres marcas debajo */
    var rel = U.clamp(agent.reliability, 0, 1);
    for (var i = 0; i < 3; i++) {
      px(ctx, cx - 3 + i * 3, y + 5, 2, 1, rel > (i + 1) / 3 - 0.12 ? hue : P.steel);
    }
    /* sin ERP agéntico: el agente sugiere, no ejecuta */
    if (weak && Math.floor(tt / 700) % 2 === 0) {
      F.text(ctx, '?', cx - 1, y - 12, P.amber);
    }
  }

  function drawRack(ctx, s, tt) {
    var r = RACK;
    px(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, P.void0);
    px(ctx, r.x, r.y, r.w, r.h, P.ink3);
    px(ctx, r.x, r.y, r.w, 1, P.steel2);
    F.textCenter(ctx, 'ERP', r.x + r.w / 2, r.y + 3, P.mist);

    for (var i = 0; i < G.MODULES.length; i++) {
      var m = G.MODULES[i];
      var on = s.modules.indexOf(m.id) >= 0;
      var by = r.y + 12 + i * 7;
      px(ctx, r.x + 2, by, r.w - 4, 5, P.ink2);
      var col = on ? (m.keystone ? P.magenta : P.cyan) : P.steel;
      var pulse = on && (Math.floor(tt / 300 + i) % 4 === 0);
      px(ctx, r.x + 3, by + 1, 3, 3, pulse ? P.white : col);
      for (var k = 0; k < 4; k++) {
        px(ctx, r.x + 8 + k * 3, by + 2, 2, 1, on ? col : P.ink3);
      }
    }
    /* pie del rack: techo de capacidad de los agentes */
    var ceil = G.State.agentCeiling(s);
    F.textCenter(ctx, Math.round(ceil * 100) + '%', r.x + r.w / 2, r.y + r.h + 3,
                 ceil >= 0.85 ? P.green : (ceil >= 0.6 ? P.amber : P.slate));
  }

  function drawBus(ctx, s, agentPositions, tt) {
    var hasBus = s.modules.indexOf('agentic-bus') >= 0;
    var hasCore = s.modules.indexOf('core-ledger') >= 0;
    if (!hasCore && !s.agents.length) return;

    var col = hasBus ? P.magenta : (hasCore ? P.cyanD : P.steel);
    /* riel horizontal */
    for (var x = 56; x < RACK.x; x += 2) {
      var on = hasBus ? true : (Math.floor((x + tt * 0.03) / 6) % 2 === 0);
      if (on) px(ctx, x, BUS_Y, 2, 1, col);
    }
    /* pulsos viajando hacia el rack */
    if (hasBus) {
      for (var p = 0; p < 3; p++) {
        var t = ((tt * 0.00035) + p / 3) % 1;
        var pxx = 56 + (RACK.x - 56) * t;
        px(ctx, pxx, BUS_Y - 1, 3, 3, P.white);
      }
    }
    /* bajada del riel a cada agente */
    for (var i = 0; i < agentPositions.length; i++) {
      var a = agentPositions[i];
      for (var y = a.y + 6; y < BUS_Y; y += hasBus ? 1 : 3) {
        px(ctx, a.x, y, 1, 1, hasBus ? col : P.steel);
      }
    }
    px(ctx, RACK.x - 2, BUS_Y, 3, 1, col);
  }

  /* ---------- flujo de trabajo ---------- */

  function spawnFlow(s) {
    if (!s.last) return;
    var h = s.last;
    var slots = layout(s);
    var packets = state.packets;
    var classes = G.WORK;

    for (var ci = 0; ci < classes.length; ci++) {
      var c = classes[ci];
      var byHuman = h.humanByClass[c] || 0;
      var byAgent = h.agentByClass[c] || 0;
      addPackets(packets, slots.people, byHuman, P.work[c], c);
      addPackets(packets, slots.agents, byAgent, P.work[c], c);
    }
    /* trabajo que se cayó: paquetes que salen de la pantalla por abajo */
    var lost = Math.min(10, Math.round(h.dropped / 3));
    for (var l = 0; l < lost; l++) {
      packets.push({
        x: INBOX.x + 8, y: INBOX.y, t: 0, spd: 0.006 + l * 0.0004,
        wp: [{ x: 120 + l * 12, y: 170 }, { x: 130 + l * 14, y: 230 }],
        color: P.redD, lost: true
      });
    }
  }

  function addPackets(packets, positions, amount, color, kind) {
    if (!positions.length || amount <= 0) return;
    var n = U.clamp(Math.round(amount / 2.4), 1, 14);
    for (var i = 0; i < n; i++) {
      var pos = positions[i % positions.length];
      packets.push({
        x: INBOX.x + 8, y: INBOX.y, t: 0, spd: 0.0055 + (i % 5) * 0.0006,
        wp: [{ x: pos.x, y: pos.y - 6 }, { x: OUTBOX.x - 6, y: OUTBOX.y }],
        color: color, kind: kind, delay: i * 90
      });
    }
  }

  function stepPackets(dt) {
    var ps = state.packets;
    for (var i = ps.length - 1; i >= 0; i--) {
      var p = ps[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += p.spd * dt;
      if (p.t >= 1) { ps.splice(i, 1); continue; }
    }
    if (ps.length > 220) ps.splice(0, ps.length - 220);
  }

  function packetPos(p) {
    /* dos tramos: entrada -> puesto -> salida */
    var a = { x: INBOX.x + 8, y: INBOX.y };
    var b = p.wp[0], c = p.wp[1];
    if (p.t < 0.5) {
      var t = p.t / 0.5;
      return { x: U.lerp(a.x, b.x, t), y: U.lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * 18 };
    }
    var t2 = (p.t - 0.5) / 0.5;
    return { x: U.lerp(b.x, c.x, t2), y: U.lerp(b.y, c.y, t2) - Math.sin(t2 * Math.PI) * 14 };
  }

  /* ---------- distribución de la gente y los agentes ---------- */

  function layout(s) {
    var people = [], agents = [];
    var i;
    for (i = 0; i < s.people.length; i++) {
      var slot = i % (GX * GY);
      var gx = slot % GX, gy = Math.floor(slot / GX);
      people.push({ ref: s.people[i], gx: gx, gy: gy, x: isoX(gx, gy), y: isoY(gx, gy) });
    }
    var n = s.agents.length;
    for (i = 0; i < n; i++) {
      var row = Math.floor(i / 8), col = i % 8;
      agents.push({
        ref: s.agents[i],
        x: 72 + col * 27 + (row % 2) * 13,
        y: AIR_Y - row * 14
      });
    }
    return { people: people, agents: agents };
  }

  /* ---------- fondo ---------- */

  function drawPlant(ctx, x, y) {
    px(ctx, x, y, 7, 5, P.woodD);
    px(ctx, x + 1, y, 5, 1, P.wood);
    px(ctx, x + 3, y - 4, 1, 4, P.greenD);
    px(ctx, x + 1, y - 6, 5, 2, P.green);
    px(ctx, x, y - 8, 3, 2, P.greenD);
    px(ctx, x + 4, y - 9, 3, 3, P.green);
  }

  function drawCooler(ctx, x, y) {
    px(ctx, x, y - 14, 8, 14, P.steel);
    px(ctx, x + 1, y - 22, 6, 8, P.cyanD);
    px(ctx, x + 2, y - 21, 4, 6, P.cyanL);
    px(ctx, x + 1, y - 8, 3, 2, P.ink);
  }

  /* Pizarrón: el objetivo del acto, escrito en la pared.
     Es la forma más barata y más clara de recordarle al jugador
     a qué está jugando este tramo de la partida. */
  function drawBoard(ctx, s) {
    var b = BOARD;
    px(ctx, b.x - 1, b.y - 1, b.w + 2, b.h + 2, P.woodD);
    px(ctx, b.x, b.y, b.w, b.h, P.ink3);
    var act = G.State.actOf(s.turn);
    F.text(ctx, 'MES ' + s.turn + '/' + G.CONFIG.TURNS, b.x + 3, b.y + 3, P.cyanL);
    F.text(ctx, act.name.split(' - ')[1] || act.name, b.x + 3, b.y + 12, P.white);
    /* tres marcas de progreso del acto */
    var span = act.to - act.from + 1;
    var doneN = s.turn - act.from;
    for (var i = 0; i < span; i++) {
      px(ctx, b.x + 3 + i * 5, b.y + 23, 4, 4, i < doneN ? P.cyan : P.steel);
    }
  }

  function drawBackdrop(ctx, s, tt) {
    /* pared: el tono cambia con la cultura, de frío a cálido */
    var warm = U.clamp01(s.cultura / 100);
    px(ctx, 0, 0, VW, VH, P.void0);
    px(ctx, 0, 0, VW, 100, warm > 0.66 ? P.ink2 : P.ink);
    /* banda de aire un tono más oscuro: separa el "cielo" de los agentes */
    px(ctx, 0, 0, VW, 50, P.ink);

    /* ventanal a la izquierda */
    for (var i = 0; i < 3; i++) {
      var wx = 20 + i * 64;
      px(ctx, wx, 62, 52, 30, P.glass);
      px(ctx, wx, 62, 52, 1, P.steel2);
      px(ctx, wx + 25, 62, 1, 30, P.steel2);
      px(ctx, wx, 77, 52, 1, P.steel2);
      /* luz que entra: más cálida si la cultura está alta */
      px(ctx, wx + 2, 64, 22, 12, warm > 0.62 ? P.blueD : P.ink3);
      if (warm > 0.8) px(ctx, wx + 27, 64, 22, 12, P.blueD);
    }

    drawBoard(ctx, s);

    /* zócalo y piso */
    px(ctx, 0, 98, VW, 2, P.steel);
    px(ctx, 0, 100, VW, VH - 100, P.ink);

    /* baldosas isométricas */
    for (var gy = GY - 1; gy >= 0; gy--) {
      for (var gx = 0; gx < GX; gx++) {
        var alt = (gx + gy) % 2 === 0;
        tile(ctx, gx, gy, alt ? P.ink3 : P.ink2, P.void0);
      }
    }

    /* mobiliario fijo: la oficina no es una grilla vacía */
    drawPlant(ctx, 12, 118);
    drawPlant(ctx, 318, 176);
    drawCooler(ctx, 30, 130);
  }

  function drawTrays(ctx, s) {
    /* bandeja de entrada: la demanda que llega */
    px(ctx, INBOX.x, INBOX.y - 4, 18, 12, P.ink3);
    px(ctx, INBOX.x, INBOX.y - 4, 18, 1, P.steel2);
    var stack = U.clamp(Math.round(s.backlogTotal / 6), 0, 8);
    for (var i = 0; i < stack; i++) {
      px(ctx, INBOX.x + 2, INBOX.y + 4 - i * 2, 14, 1, i > 5 ? P.red : P.amber);
    }
    F.textCenter(ctx, 'ENTRA', INBOX.x + 9, INBOX.y + 11, P.slate);
    px(ctx, OUTBOX.x - 10, OUTBOX.y - 4, 18, 12, P.ink3);
    px(ctx, OUTBOX.x - 10, OUTBOX.y - 4, 18, 1, P.steel2);
    F.textCenter(ctx, 'SALE', OUTBOX.x - 1, OUTBOX.y + 11, P.slate);
  }

  /* ---------- API ---------- */

  function onTurnAdvance(s) {
    state.packets.length = 0;
    if (reducedMotion) { state.lastTurnRendered = s.turn; return; }
    spawnFlow(s);
    if (s.last && s.last.incidents > 0) { state.shake = 340; state.flash = 160; state.flashColor = P.red; }
    state.lastTurnRendered = s.turn;
  }

  function shake(ms) { if (!reducedMotion) state.shake = ms; }
  function flash(ms, color) {
    if (reducedMotion) return;
    state.flash = ms;
    state.flashColor = color || P.white;
  }

  function render(ctx, s, dt) {
    if (reducedMotion) dt = 0;
    state.t += dt;
    var tt = state.t;
    stepPackets(dt);

    var offx = 0, offy = 0;
    if (state.shake > 0) {
      state.shake -= dt;
      var m = U.clamp(state.shake / 340, 0, 1) * 2;
      offx = Math.round(Math.sin(tt * 0.06) * m);
      offy = Math.round(Math.cos(tt * 0.05) * m);
    }

    ctx.save();
    ctx.translate(offx, offy);

    drawBackdrop(ctx, s, tt);
    var slots = layout(s);
    drawBus(ctx, s, slots.agents, tt);
    drawRack(ctx, s, tt);
    drawTrays(ctx, s);

    state.hotspots = [];

    /* escritorios y personas, de atrás hacia adelante */
    var ordered = slots.people.slice().sort(function (a, b) {
      return (a.gx + a.gy) - (b.gx + b.gy);
    });
    for (var i = 0; i < ordered.length; i++) {
      var sl = ordered[i];
      var busy = sl.ref.util > 0.2;
      var hue = sl.ref.lastAlloc ? dominantColor(sl.ref.lastAlloc) : null;
      drawChair(ctx, sl.x - 8, sl.y + 1);
      drawPerson(ctx, sl.x - 7, sl.y - 1, sl.ref, tt);
      drawDesk(ctx, sl.x, sl.y, busy, hue);
      state.hotspots.push({ kind: 'person', ref: sl.ref, x: sl.x - 14, y: sl.y - 24, w: 28, h: 28 });
    }

    /* agentes en el aire */
    var ceil = G.State.agentCeiling(s);
    for (var a = 0; a < slots.agents.length; a++) {
      drawAgent(ctx, slots.agents[a].x, slots.agents[a].y, slots.agents[a].ref, tt, ceil);
      state.hotspots.push({ kind: 'agent', ref: slots.agents[a].ref,
                            x: slots.agents[a].x - 6, y: slots.agents[a].y - 8, w: 13, h: 16 });
    }

    /* paquetes de trabajo por encima de todo */
    for (var p = 0; p < state.packets.length; p++) {
      var pk = state.packets[p];
      if (pk.delay > 0) continue;
      var pos = packetPos(pk);
      px(ctx, pos.x, pos.y, 3, 3, pk.color);
      px(ctx, pos.x, pos.y, 1, 1, P.white);
    }

    /* leyenda de naturalezas de trabajo */
    var lx = 8, ly = 196;
    for (var w = 0; w < G.WORK.length; w++) {
      var meta = G.WORK_META[G.WORK[w]];
      px(ctx, lx, ly + 1, 4, 4, meta.color);
      F.text(ctx, meta.abbr, lx + 6, ly, P.mist);
      lx += 6 + F.measure(meta.abbr) + 10;
    }

    /* aviso cuando los agentes están sin gobierno */
    if (s.supervisionRatio > 1.05 && s.agents.length) {
      var blink = Math.floor(tt / 380) % 2 === 0;
      F.textRight(ctx, 'SIN SUPERVISIÓN', VW - 8, 196, blink ? P.red : P.redD);
    } else if (s.agents.length && ceil < 0.6) {
      F.textRight(ctx, 'IA SUGIERE, NO EJECUTA', VW - 8, 196, P.amber);
    }

    ctx.restore();

    if (state.flash > 0) {
      state.flash -= dt;
      ctx.save();
      ctx.globalAlpha = U.clamp(state.flash / 300, 0, 0.35);
      ctx.fillStyle = state.flashColor;
      ctx.fillRect(0, 0, VW, VH);
      ctx.restore();
    }
  }

  function dominantColor(alloc) {
    var best = null, bv = 0;
    for (var i = 0; i < G.WORK.length; i++) {
      var c = G.WORK[i];
      if (alloc[c] > bv) { bv = alloc[c]; best = c; }
    }
    return best ? P.work[best] : null;
  }

  function hitTest(x, y) {
    for (var i = state.hotspots.length - 1; i >= 0; i--) {
      var h = state.hotspots[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  G.Office = {
    VW: VW, VH: VH,
    render: render,
    onTurnAdvance: onTurnAdvance,
    hitTest: hitTest,
    reducedMotion: function () { return reducedMotion; },
    shake: shake,
    flash: flash,
    state: state
  };
})(globalThis.GOES || (globalThis.GOES = {}));
