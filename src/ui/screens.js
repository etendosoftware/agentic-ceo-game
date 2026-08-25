/* Pantalla de inicio: elegir rubro, nombre y seed. */
(function (G) {
  'use strict';

  var D = G.D, U = G.U, WM = G.WORK_META;

  function mixBar(sector) {
    var bar = D.el('div', 'sector__mix');
    var mix = U.normalizeMix(sector.mix);
    for (var i = 0; i < G.WORK.length; i++) {
      var c = G.WORK[i];
      var seg = D.el('span');
      seg.style.width = (mix[c] * 100) + '%';
      seg.style.background = WM[c].color;
      seg.title = WM[c].name + ' ' + Math.round(mix[c] * 100) + '%';
      bar.appendChild(seg);
    }
    return bar;
  }

  function render(root, onStart) {
    D.clear(root);
    var prof = G.Ranking.profile();

    var head = D.el('div', 'col');
    head.appendChild(D.el('div', 'logo', 'AGENTIC CEO'));
    head.appendChild(D.el('div', 'tagline',
      'Llevá tu empresa de sobrevivir a liderar. Moneda: GOes. ERP: Etendo.'));
    root.appendChild(head);

    var intro = D.el('div', 'panel');
    intro.appendChild(D.el('div', 'panel__title', 'La premisa'));
    intro.appendChild(D.el('div', 'modal__text',
      'Arrancás con el equipo justo para no cerrar. Vas a poder sumar agentes de IA, conectar un ERP ' +
      'agéntico y —esto es lo importante— usar la capacidad que liberás para que tu gente haga trabajo ' +
      'de criterio en vez de tareas repetitivas. No gana quien más automatiza: gana quien construye ' +
      'la mejor empresa.'));
    root.appendChild(intro);

    /* El puente con Etendo Go va acá arriba, antes de elegir rubro:
       las ventajas de arranque solo sirven si el jugador las conoce
       ANTES de empezar la partida. */
    var promoHost = D.el('div');
    function paintPromo() {
      D.clear(promoHost);
      if (G.Promo) promoHost.appendChild(G.Promo.titleBlock(paintPromo));
    }
    paintPromo();
    root.appendChild(promoHost);

    var selected = { sector: 'marketing' };

    var pick = D.el('div', 'panel');
    pick.appendChild(D.el('div', 'panel__title', 'Elegí el rubro'));
    var grid = D.el('div', 'sectors');
    var buttons = [];
    for (var i = 0; i < G.SECTORS.length; i++) {
      var sec = G.SECTORS[i];
      var b = D.el('button', 'sector' + (sec.id === selected.sector ? ' is-sel' : ''));
      b.appendChild(D.el('div', 'sector__name', sec.name));
      b.appendChild(D.el('div', 'sector__tag', sec.tagline));
      b.appendChild(mixBar(sec));
      var meta = D.el('div', 'row row--tight');
      meta.appendChild(D.tag('caja ' + U.fmtGo(sec.startCash)));
      meta.appendChild(D.tag(sec.startTeam.length + ' personas'));
      meta.appendChild(D.tag(sec.valuePerWork + ' GOes/u'));
      if (sec.seasonal) meta.appendChild(D.tag('estacional', 'amber'));
      if (sec.depth === 'full') meta.appendChild(D.tag('contenido completo', 'mag'));
      b.appendChild(meta);
      b.appendChild(D.el('div', 'sector__tag', sec.pitch));
      var lesson = D.el('div', 'card__why', sec.lesson);
      b.appendChild(lesson);
      (function (id, node) {
        D.on(node, 'click', function () {
          selected.sector = id;
          for (var k = 0; k < buttons.length; k++) buttons[k].classList.remove('is-sel');
          node.classList.add('is-sel');
        });
      })(sec.id, b);
      buttons.push(b);
      grid.appendChild(b);
    }
    pick.appendChild(grid);
    root.appendChild(pick);

    var form = D.el('div', 'panel');
    form.appendChild(D.el('div', 'panel__title', 'Tu partida'));
    var frow = D.el('div', 'row');

    var nameWrap = D.el('div', 'col grow');
    nameWrap.appendChild(D.el('div', 'small slate', 'Tu nombre de CEO'));
    var nameIn = D.el('input');
    nameIn.type = 'text';
    nameIn.value = prof.name || '';
    nameIn.placeholder = 'CEO';
    nameIn.maxLength = 16;
    nameWrap.appendChild(nameIn);
    frow.appendChild(nameWrap);

    var compWrap = D.el('div', 'col grow');
    compWrap.appendChild(D.el('div', 'small slate', 'Nombre de la empresa'));
    var compIn = D.el('input');
    compIn.type = 'text';
    compIn.placeholder = 'Mi Empresa';
    compIn.maxLength = 22;
    compWrap.appendChild(compIn);
    frow.appendChild(compWrap);

    var seedWrap = D.el('div', 'col grow');
    seedWrap.appendChild(D.el('div', 'small slate', 'Seed (opcional: misma seed, misma partida)'));
    var seedIn = D.el('input');
    seedIn.type = 'text';
    seedIn.placeholder = G.randomSeed();
    seedIn.maxLength = 12;
    seedWrap.appendChild(seedIn);
    frow.appendChild(seedWrap);

    form.appendChild(frow);

    /* Lo que la cuenta real le regala a ESTA partida, dicho justo
       arriba del botón de empezar. */
    var perks = G.Rewards ? G.Rewards.currentPerks() : [];
    if (perks.length) {
      var pr = D.el('div', 'row row--tight');
      pr.appendChild(D.el('span', 'small t-cyan', 'Arrancás con:'));
      for (var pk = 0; pk < perks.length; pk++) {
        var def = G.Missions.perkById(perks[pk]);
        if (def) pr.appendChild(D.tag(def.short, 'cyan'));
      }
      form.appendChild(pr);
    }

    var foot = D.el('div', 'row');
    foot.appendChild(D.btn('Cómo se juega', 'btn--sm', function () { G.Modals.helpModal(); }));
    foot.appendChild(D.btn('Ranking', 'btn--sm', function () { G.Modals.leaderboardModal(); }));
    if (prof.best) foot.appendChild(D.el('div', 'small t-cyan', 'Tu mejor puntaje: ' + prof.best));
    foot.appendChild(D.el('div', 'grow'));
    foot.appendChild(D.btn('EMPEZAR', 'btn--go btn--big', function () {
      onStart({
        sectorId: selected.sector,
        seed: seedIn.value || seedIn.placeholder,
        ceoName: nameIn.value || 'CEO',
        companyName: compIn.value || defaultCompanyName(selected.sector),
        /* las ventajas ganadas afuera entran a la partida acá, y de
           acá al replay: siguen siendo verificables */
        perks: G.Rewards ? G.Rewards.currentPerks() : []
      });
    }));
    form.appendChild(foot);
    root.appendChild(form);

    var credit = D.el('div', 'small slate');
    credit.textContent = 'Simulación determinista: cada partida se puede reproducir desde su seed. ' +
      'Pensado para crecer a ranking online y a multijugador con roles (CEO, COO, CTO, CFO, CHRO). ' +
      'El ERP que aparece en el juego es Etendo Go, y es real: go.staging.etendo.cloud';
    root.appendChild(credit);
  }

  function defaultCompanyName(sectorId) {
    var map = {
      marketing: 'Agencia Nómade',
      software: 'Cardinal Software',
      legal: 'Estudio Vega & Asoc.',
      agro: 'Distribuidora El Surco'
    };
    return map[sectorId] || 'Mi Empresa';
  }

  G.Screens = { render: render };
})(globalThis.GOES || (globalThis.GOES = {}));
