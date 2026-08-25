/* Paleta fija de 32 colores. Toda la pantalla sale de acá:
   es lo que le da unidad al pixel art. */
(function (G) {
  'use strict';

  var P = {
    void0:  '#080a12',
    ink:    '#0e1220',
    ink2:   '#151b2e',
    ink3:   '#1e2740',
    steel:  '#2b3654',
    steel2: '#3b4a70',
    slate:  '#55658f',
    mist:   '#8a97bd',
    fog:    '#c2cbe4',
    white:  '#f2f5ff',

    cyan:   '#3fd0c9',
    cyanD:  '#1f8f8c',
    cyanL:  '#8ff2ee',
    blue:   '#4fa3f7',
    blueD:  '#2b62a8',
    magenta:'#e05fd8',
    magD:   '#9a2f96',
    violet: '#8f7ae5',

    amber:  '#ffb03a',
    amberD: '#b8701a',
    orange: '#f0763a',
    red:    '#e8474b',
    redD:   '#96262f',
    green:  '#7ed957',
    greenD: '#3f8f3a',
    lime:   '#c8e34a',

    skin:   '#f0c39a',
    skinD:  '#c08e66',
    hair:   '#3a2a24',
    wood:   '#6b4a34',
    woodD:  '#4a3323',
    glass:  '#243a55',
    screen: '#1a3a4a'
  };

  /* color por naturaleza de trabajo: se usa en partículas, barras y leyendas */
  P.work = {
    rutina: P.slate,
    ejecucion: P.cyan,
    relacion: P.amber,
    estrategia: P.magenta
  };

  G.PAL = P;
})(globalThis.GOES || (globalThis.GOES = {}));
