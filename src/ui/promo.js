/* ---------------------------------------------------------------
 * El puente hacia Etendo Go, dicho en la interfaz.
 *
 * Un juego que enseña por qué hace falta un ERP agéntico y después
 * no te dice dónde conseguir uno es un folleto caro. Este módulo es
 * la otra mitad: aparece en los cuatro momentos en que el jugador
 * ya entendió algo y por lo tanto está listo para escuchar.
 *
 *   1. ANTES de jugar (pantalla de inicio): "esto se juega mejor
 *      con tu Etendo real conectado", con las ventajas de arranque
 *      a la vista.
 *   2. DURANTE, en el instante exacto en que instala un módulo del
 *      juego: "esto que acabás de comprar existe, y tarda 5 minutos".
 *   3. DURANTE, en el panel de Etendo: el tablero de misiones
 *      reales, siempre a un clic.
 *   4. DESPUÉS (final de partida): el momento de mayor intención,
 *      con el argumento más honesto que tenemos —los puntos que
 *      ESTA partida habría sumado con la cuenta conectada.
 *
 * Regla de tono: nunca interrumpir dos veces por lo mismo, nunca
 * bloquear el juego, y no prometer nada que el módulo de puntaje
 * no cumpla.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var D = G.D;

  /* un empujón contextual por módulo y por sesión: el jugador que
     ya dijo que no, no vuelve a leer lo mismo cinco meses después */
  var nudged = {};

  function L() { return G.Link; }

  /* ---------------- piezas chicas ---------------- */

  function statusTag() {
    var b = G.Rewards.bonus(false);
    if (b.verifiedCount > 0) return D.tag('Etendo verificado', 'green');
    if (b.doneCount > 0) return D.tag('Etendo sin verificar', 'amber');
    return D.tag('sin cuenta real', 'red');
  }

  function progressBar() {
    var b = G.Rewards.bonus(false);
    var wrap = D.el('div', 'col');
    var track = D.el('div', 'bar-track');
    var f = D.el('span', 'bar-seg bar-seg--a');
    f.style.width = Math.round((b.pts / Math.max(1, b.totalPts)) * 100) + '%';
    track.appendChild(f);
    wrap.appendChild(track);
    var row = D.el('div', 'row row--tight');
    row.appendChild(D.el('span', 'small t-magenta', b.pts + ' / ' + b.totalPts + ' puntos Etendo'));
    row.appendChild(D.el('span', 'small mist', b.doneCount + ' de ' + b.totalCount + ' hitos'));
    row.appendChild(D.el('span', 'small t-cyan', 'multiplicador x' + b.mult));
    if (b.verifiedCount < b.doneCount) {
      row.appendChild(D.el('span', 'small t-amber', (b.doneCount - b.verifiedCount) + ' sin verificar'));
    }
    wrap.appendChild(row);
    return wrap;
  }

  function openExternal(u) {
    try { window.open(u, '_blank', 'noopener'); } catch (e) { location.href = u; }
  }

  function copyable(text) {
    var row = D.el('div', 'row row--tight');
    var code = D.el('div', 'code-chip', text);
    row.appendChild(code);
    row.appendChild(D.btn('Copiar', 'btn--sm', function () {
      try {
        if (navigator.clipboard) navigator.clipboard.writeText(text);
        else {
          var ta = D.el('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        G.Modals.toast('Código copiado: ' + text, 'info');
      } catch (e) { G.Modals.toast('Copialo a mano: ' + text, 'warn'); }
    }));
    return row;
  }

  /* Las ventajas de arranque, listadas como lo que son: una razón
     concreta para hacer el trámite antes de la próxima partida. */
  function perkList(compact) {
    var wrap = D.el('div', 'col');
    var have = G.Rewards.currentPerks();
    for (var i = 0; i < G.REAL_PERKS.length; i++) {
      var p = G.REAL_PERKS[i];
      var on = have.indexOf(p.id) >= 0;
      var r = D.el('div', 'perk' + (on ? ' is-on' : ''));
      var head = D.el('div', 'row row--tight');
      head.appendChild(D.el('span', 'small ' + (on ? 't-cyan' : 'slate'), (on ? '[x] ' : '[ ] ') + p.name));
      head.appendChild(D.el('span', 'small t-amber', p.short));
      r.appendChild(head);
      if (!compact) r.appendChild(D.el('div', 'small mist', p.desc));
      wrap.appendChild(r);
    }
    return wrap;
  }

  /* ---------------- 1. pantalla de inicio ---------------- */

  function titleBlock(onChange) {
    var b = G.Rewards.bonus(false);
    var linked = b.doneCount > 0;

    var panel = D.el('div', 'panel panel--promo');
    var title = D.el('div', 'panel__title');
    title.appendChild(D.el('span', null, linked ? 'Tu Etendo real' : 'El ERP de este juego existe'));
    title.appendChild(statusTag());
    panel.appendChild(title);

    if (!linked) {
      panel.appendChild(D.el('div', 'modal__text',
        'Todo lo que vas a comprar acá adentro —el libro contable, el CRM, el Agentic Bus que le da ' +
        'manos a los agentes— es Etendo Go, y podés tenerlo funcionando en tu empresa hoy, gratis. ' +
        'Conectá tu cuenta real y lo que hagas en ella suma en el juego.'));
    } else {
      panel.appendChild(D.el('div', 'modal__text',
        'Tenés ' + b.doneCount + ' de ' + b.totalCount + ' hitos reales cumplidos. Tu próxima partida ' +
        'arranca con las ventajas de abajo y tu puntaje final se multiplica por ' + b.mult + '.'));
    }

    panel.appendChild(progressBar());

    var cols = D.el('div', 'promo-grid');

    var left = D.el('div', 'col');
    left.appendChild(D.el('div', 'panel__title', 'Lo que te llevás al juego'));
    left.appendChild(perkList(true));
    cols.appendChild(left);

    var right = D.el('div', 'col');
    right.appendChild(D.el('div', 'panel__title', 'Lo que te llevás afuera'));
    right.appendChild(D.el('div', 'small mist',
      'Una empresa con su contabilidad, sus clientes y sus pedidos en un solo lugar, y un asistente ' +
      'de IA con permisos para operar sobre eso. La misma tesis del juego, con tus números.'));
    right.appendChild(D.el('div', 'small t-cyan',
      'Cuenta gratuita en go.staging.etendo.cloud · sin tarjeta · cinco minutos.'));
    cols.appendChild(right);

    panel.appendChild(cols);

    var foot = D.el('div', 'row');
    foot.appendChild(D.btn(linked ? 'MIS MISIONES ETENDO' : 'CREAR MI CUENTA Y JUGAR MEJOR', 'btn--go btn--big',
      function () { linkModal(onChange); }));
    if (!linked) {
      foot.appendChild(D.btn('Ya tengo cuenta', 'btn--sm', function () { linkModal(onChange); }));
    }
    foot.appendChild(D.el('div', 'grow'));
    foot.appendChild(D.el('div', 'small slate', 'Tu código de jugador: ' + L().playerCode()));
    panel.appendChild(foot);
    return panel;
  }

  /* ---------------- 2. modal de vinculación y misiones ---------------- */

  function linkModal(onChange) {
    var o = G.Modals.overlay('modal--wide');
    var box = o.box;

    function rerender() {
      D.clear(box);
      build();
    }

    function changed() {
      rerender();
      if (onChange) onChange();
      if (G.App && G.App.redraw && G.App.state) G.App.redraw();
    }

    function build() {
      var st = L().state();
      var b = G.Rewards.bonus(false);
      var md = L().mode();

      box.appendChild(D.el('div', 'modal__speaker', 'Etendo Go · tu cuenta real'));
      box.appendChild(D.el('h2', null, 'Jugá con tu ERP de verdad'));
      box.appendChild(D.el('div', 'modal__text',
        'Cada hito que completás en tu Etendo real suma puntos, multiplica tu Índice Agéntico y ' +
        'te da ventajas de arranque en la próxima partida. No es una recompensa por registrarte: ' +
        'es una recompensa por usarlo.'));

      box.appendChild(progressBar());

      /* --- paso 1: la cuenta --- */
      var step1 = D.el('div', 'panel panel--flat');
      step1.appendChild(D.el('div', 'panel__title', '1 · Tu cuenta'));
      if (L().done('signup')) {
        step1.appendChild(D.el('div', 'verdict good',
          'Cuenta conectada' + (st.account && st.account.email ? ': ' + st.account.email : '') +
          (L().verified('signup') ? ' (verificada).' : ' (declarada por vos, sin verificar).')));
      } else {
        step1.appendChild(D.el('div', 'small mist',
          'Creá tu cuenta gratuita. Llevá este código: es lo que une tu partida con tu cuenta real.'));
        step1.appendChild(copyable(L().playerCode()));
      }
      var r1 = D.el('div', 'row');
      r1.appendChild(D.btn(L().done('signup') ? 'Abrir Etendo Go' : 'CREAR CUENTA GRATIS', 'btn--go',
        function () {
          openExternal(L().signupUrl());
          if (!L().done('signup')) {
            G.Modals.toast('Cuando termines el registro, volvé y marcá el hito.', 'info');
          }
        }));
      if (md === 'oauth') {
        r1.appendChild(D.btn('Vincular con Etendo (SSO)', 'btn--sm', function () {
          L().startOAuth();
        }, false, 'Autoriza el juego en tu cuenta de Etendo Go con OAuth2'));
      }
      if (md !== 'demo') {
        r1.appendChild(D.btn('Sincronizar', 'btn--sm', function () {
          L().sync().then(function (res) {
            if (res.ok) {
              G.Modals.toast(res.gained.length ? ('Nuevos hitos verificados: ' + res.gained.length)
                                               : 'Todo al día.', res.gained.length ? 'info' : 'warn');
            } else {
              G.Modals.toast('No se pudo sincronizar: ' + res.reason, 'bad');
            }
            changed();
          });
        }));
      }
      step1.appendChild(r1);
      box.appendChild(step1);

      /* --- paso 2: las misiones --- */
      var step2 = D.el('div', 'panel panel--flat');
      step2.appendChild(D.el('div', 'panel__title', '2 · Las misiones'));

      var tierIds = [1, 2, 3, 4];
      for (var t = 0; t < tierIds.length; t++) {
        var tier = G.MISSION_TIERS[tierIds[t]];
        var head = D.el('div', 'row row--tight');
        head.appendChild(D.el('span', 'small t-white', tier.name.toUpperCase()));
        head.appendChild(D.el('span', 'small slate', tier.desc));
        step2.appendChild(head);

        var grid = D.el('div', 'cards');
        for (var i = 0; i < G.REAL_MISSIONS.length; i++) {
          var m = G.REAL_MISSIONS[i];
          if (m.tier !== tierIds[t]) continue;
          grid.appendChild(missionCard(m, changed));
        }
        step2.appendChild(grid);
      }
      box.appendChild(step2);

      /* --- paso 3: canje --- */
      var step3 = D.el('div', 'panel panel--flat');
      step3.appendChild(D.el('div', 'panel__title', '3 · Canjear un código'));
      step3.appendChild(D.el('div', 'small mist',
        md === 'demo'
          ? 'Sin servidor de verificación conectado, los hitos que marcás valen para las ventajas de ' +
            'arranque pero se muestran como "sin verificar" y no compiten en el ranking verificado.'
          : 'Si Etendo Go te mostró un código al completar un hito, pegalo acá y queda verificado.'));
      var cr = D.el('div', 'row');
      var input = D.el('input');
      input.type = 'text';
      input.placeholder = 'GOE-XXXX-XXXX';
      input.maxLength = 16;
      cr.appendChild(input);
      cr.appendChild(D.btn('Canjear', 'btn--sm', function () {
        L().claim(input.value).then(function (res) {
          if (res.ok) {
            var mm = G.Missions.byId(res.mission);
            G.Modals.toast('Hito sumado: ' + (mm ? mm.name : res.mission) +
                           (res.verified ? ' (verificado)' : ' (sin verificar)'), 'info');
            changed();
          } else {
            G.Modals.toast(res.reason, 'bad');
          }
        });
      }));
      step3.appendChild(cr);
      box.appendChild(step3);

      /* --- ventajas --- */
      var perks = D.el('div', 'panel panel--flat');
      perks.appendChild(D.el('div', 'panel__title', 'Ventajas de arranque desbloqueadas'));
      perks.appendChild(perkList(false));
      perks.appendChild(D.el('div', 'small slate',
        'Se aplican al empezar una partida nueva y quedan registradas en el replay, así que el ' +
        'puntaje se puede seguir verificando desde la seed.'));
      box.appendChild(perks);

      var foot = D.el('div', 'row');
      foot.appendChild(D.el('div', 'small slate grow',
        'Modo de vínculo: ' + md + ' · código de jugador ' + L().playerCode() +
        (st.lastSync ? ' · última sincronización ' + st.lastSync.slice(0, 16).replace('T', ' ') : '')));
      if (b.doneCount) {
        foot.appendChild(D.btn('Desvincular', 'btn--sm btn--danger', function () {
          L().reset();
          changed();
        }));
      }
      foot.appendChild(D.btn('Listo', 'btn--go btn--big', function () {
        G.Modals.close(o.root);
        if (onChange) onChange();
      }));
      box.appendChild(foot);
    }

    build();
    return G.Modals.mount(o.root);
  }

  function missionCard(m, changed) {
    var isDone = L().done(m.id);
    var isVer = L().verified(m.id);
    var c = D.card(isDone ? 'is-owned' : '');
    var head = D.el('div', 'card__head');
    head.appendChild(D.el('div', 'card__name', m.name));
    head.appendChild(D.el('div', 'card__cost', '+' + m.pts + ' pts'));
    c.appendChild(head);
    c.appendChild(D.el('div', 'card__desc', m.desc));
    c.appendChild(D.el('div', 'card__why', m.why));

    if (m.mirrors && G.MODULES_BY_ID[m.mirrors]) {
      c.appendChild(D.el('div', 'small slate', 'En el juego es: ' + G.MODULES_BY_ID[m.mirrors].name));
    }

    var foot = D.el('div', 'card__foot');
    foot.appendChild(D.btn(m.verb, 'btn--sm', function () { openExternal(L().missionUrl(m)); }));
    if (isDone) {
      foot.appendChild(D.tag(isVer ? 'verificado' : 'declarado', isVer ? 'green' : 'amber'));
      if (!isVer) {
        foot.appendChild(D.btn('Deshacer', 'btn--sm', function () { L().revoke(m.id); changed(); }));
      }
    } else {
      foot.appendChild(D.btn('Ya lo hice', 'btn--sm', function () {
        L().declare(m.id);
        G.Modals.toast('+' + m.pts + ' puntos Etendo (sin verificar)', 'info');
        changed();
      }));
      foot.appendChild(D.el('span', 'small slate', m.where));
    }
    c.appendChild(foot);
    return c;
  }

  /* ---------------- 3. empujón contextual en el juego ---------------- */

  /* Se dispara cuando el jugador instala un módulo de Etendo dentro
     de la partida: es el segundo exacto en que entendió para qué
     sirve. No corta el juego —es un modal chico y voluntario— y
     nunca aparece dos veces por el mismo módulo. */
  function moduleNudge(moduleId) {
    if (!moduleId || nudged[moduleId]) return null;
    var mod = G.MODULES_BY_ID[moduleId];
    var mission = G.Missions.forModule(moduleId);
    if (!mod || !mission) return null;
    if (L().done(mission.id)) return null;
    nudged[moduleId] = true;

    var o = G.Modals.overlay();
    o.box.appendChild(D.el('div', 'modal__speaker', 'Etendo Go · esto existe de verdad'));
    o.box.appendChild(D.el('h2', null, mod.name));
    o.box.appendChild(D.el('div', 'modal__text', mod.why));
    o.box.appendChild(D.el('div', 'verdict good',
      'Acabás de instalarlo en tu empresa de mentira. En la de verdad se llama "' + mission.name +
      '" y está a ' + mission.pts + ' puntos de distancia: ' + mission.desc));
    o.box.appendChild(D.el('div', 'small mist', mission.why));

    var foot = D.el('div', 'row');
    foot.appendChild(D.el('div', 'small slate grow', 'Se abre en otra pestaña. Tu partida queda en pausa.'));
    foot.appendChild(D.btn('Ahora no', 'btn--sm', function () { G.Modals.close(o.root); }));
    foot.appendChild(D.btn('HACERLO DE VERDAD (+' + mission.pts + ')', 'btn--go btn--big', function () {
      openExternal(L().missionUrl(mission));
      G.Modals.close(o.root);
      linkModal();
    }));
    o.box.appendChild(foot);
    return G.Modals.mount(o.root);
  }

  /* ---------------- 4. sección del panel Etendo ---------------- */

  function panelSection(s) {
    var b = G.Rewards.bonus(false);
    var wrap = D.el('div', 'panel panel--promo');
    var title = D.el('div', 'panel__title');
    title.appendChild(D.el('span', null, 'Etendo real — fuera del juego'));
    title.appendChild(statusTag());
    wrap.appendChild(title);

    var next = nextMission();
    wrap.appendChild(D.el('div', 'small mist', next
      ? 'Próximo hito: ' + next.name + ' (+' + next.pts + ' puntos). ' + next.why
      : 'Completaste las ' + b.totalCount + ' misiones reales. Tu multiplicador está al techo: x' + b.mult + '.'));
    wrap.appendChild(progressBar());

    var row = D.el('div', 'row');
    row.appendChild(D.btn(next ? next.verb.toUpperCase() : 'ABRIR ETENDO GO', 'btn--go',
      function () { openExternal(next ? L().missionUrl(next) : L().signupUrl()); }));
    row.appendChild(D.btn('Misiones Etendo', 'btn--sm', function () { linkModal(); }));
    row.appendChild(D.el('div', 'grow'));
    if (s && s.perks && s.perks.length) {
      row.appendChild(D.el('div', 'small t-cyan', 'Esta partida arrancó con ' + s.perks.length + ' ventaja(s) real(es)'));
    }
    wrap.appendChild(row);
    return wrap;
  }

  function nextMission() {
    for (var i = 0; i < G.REAL_MISSIONS.length; i++) {
      if (!L().done(G.REAL_MISSIONS[i].id)) return G.REAL_MISSIONS[i];
    }
    return null;
  }

  /* ---------------- 5. final de partida ---------------- */

  /* El bloque de mayor conversión del juego: el jugador acaba de
     ver su puntaje y por primera vez le importa. Se le muestra el
     mismo número con y sin Etendo real. */
  function endBlock(s, sc) {
    var fin = G.Rewards.finalScore(sc.total, false);
    var up = G.Rewards.upside(sc.total);
    var b = fin.bonus;

    var panel = D.el('div', 'panel panel--promo');
    var title = D.el('div', 'panel__title');
    title.appendChild(D.el('span', null, 'Tu puntaje con Etendo real'));
    title.appendChild(statusTag());
    panel.appendChild(title);

    var row = D.el('div', 'row');
    var col1 = D.el('div', 'col');
    col1.appendChild(D.el('div', 'small slate', 'ÍNDICE AGÉNTICO'));
    col1.appendChild(D.el('div', 'score-mid', String(sc.total)));
    row.appendChild(col1);

    row.appendChild(D.el('div', 'score-op', b.mult > 1 || b.pts ? 'x' + b.mult + ' + ' + b.pts : '+ 0'));

    var col2 = D.el('div', 'col');
    col2.appendChild(D.el('div', 'small slate', 'PUNTAJE FINAL'));
    col2.appendChild(D.el('div', 'score-mid t-cyan', String(fin.total)));
    row.appendChild(col2);
    panel.appendChild(row);

    if (up.gap > 0) {
      panel.appendChild(D.el('div', 'verdict warn',
        'Esta misma partida valía ' + up.max + ' puntos con tu Etendo real al día: te dejaste ' +
        up.gap + ' arriba de la mesa. No por jugar distinto — por no tener conectada la herramienta ' +
        'de la que trata el juego.'));
    } else {
      panel.appendChild(D.el('div', 'verdict good',
        'Tenés el multiplicador al techo. Jugaste el juego y además lo estás haciendo en serio.'));
    }

    var next = nextMission();
    if (next) {
      panel.appendChild(D.el('div', 'small mist',
        'Lo más rentable que podés hacer ahora: ' + next.name + ' (+' + next.pts + ' puntos). ' + next.desc));
    }

    var foot = D.el('div', 'row');
    foot.appendChild(D.btn(b.doneCount ? 'SEGUIR CON MI ETENDO (+' + (next ? next.pts : 0) + ')'
                                       : 'CREAR MI CUENTA GRATIS (+' + G.REAL_MISSIONS[0].pts + ')',
      'btn--go btn--big', function () {
        openExternal(next ? L().missionUrl(next) : L().signupUrl());
        linkModal();
      }));
    foot.appendChild(D.btn('Ver misiones', 'btn--sm', function () { linkModal(); }));
    foot.appendChild(D.el('div', 'grow'));
    foot.appendChild(D.el('div', 'small slate', 'go.staging.etendo.cloud · gratis · sin tarjeta'));
    panel.appendChild(foot);
    return panel;
  }

  /* ---------------- 6. chip para la barra superior ---------------- */

  function hudChip() {
    var b = G.Rewards.bonus(false);
    var chip = D.el('button', 'btn btn--sm btn--etendo');
    chip.textContent = b.doneCount
      ? 'ETENDO x' + b.mult + ' (' + b.doneCount + '/' + b.totalCount + ')'
      : 'CONECTAR ETENDO REAL';
    chip.title = b.doneCount
      ? 'Tu actividad real en Etendo Go multiplica el puntaje final. Clic para ver las misiones.'
      : 'El ERP de este juego es real y es gratis. Clic para conectarlo y jugar con ventajas.';
    D.on(chip, 'click', function () { linkModal(); });
    if (!b.doneCount) chip.classList.add('is-pulse');
    return chip;
  }

  G.Promo = {
    titleBlock: titleBlock,
    linkModal: linkModal,
    moduleNudge: moduleNudge,
    panelSection: panelSection,
    endBlock: endBlock,
    hudChip: hudChip,
    nextMission: nextMission,
    statusTag: statusTag
  };
})(globalThis.GOES || (globalThis.GOES = {}));
