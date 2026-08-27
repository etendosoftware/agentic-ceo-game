# AGENTIC CEO

Juego de simulación pixel art. Sos el CEO de una empresa que arranca con los recursos justos
para no cerrar, y tenés 24 meses para convertirla en una empresa **agéntica**: equipos híbridos
de personas y agentes de IA, coordinados por un ERP agéntico (Etendo), con la gente haciendo
trabajo de criterio en vez de tareas repetitivas.

La moneda es el **GOe** (en referencia a Etendo Go). No se habla de dinero: se habla de GOes.

## Jugar

La versión publicada de `main` está en
**[etendosoftware.github.io/agentic-ceo-game](https://etendosoftware.github.io/agentic-ceo-game/)**.
No hace falta instalar nada: abrila y jugá.

## Ejecutarlo localmente

Único requisito: **Node.js 18 o superior**, y solo para el build. El juego no tiene
dependencias, no usa npm y no necesita backend.

```bash
git clone https://github.com/etendosoftware/agentic-ceo-game.git
cd agentic-ceo-game

# opción 1 (recomendada): servirlo, así el ranking local no choca con las
# restricciones de file://
node build.mjs
python3 -m http.server 8000
# y abrir http://localhost:8000/dist/index.html

# opción 2: abrir el archivo compilado directamente
node build.mjs && open dist/index.html
```

`node build.mjs` concatena `src/*.js` y `src/style.css` en `dist/index.html`: un solo
archivo HTML autocontenido de ~340 KB. `dist/` no está versionado —se regenera en un
segundo y lo publica GitHub Actions— así que el clone recién hecho necesita ese comando
una vez.

Durante el desarrollo conviene abrir `index.html` de la raíz: carga los módulos sueltos
desde `src/`, así un cambio se ve recargando la página, sin volver a compilar.

## Cómo se juega

Tenés **24 meses** (dos años) y un objetivo: terminar con la empresa convertida en una
empresa agéntica. El puntaje final es el **Índice Agéntico**, no la caja.

La partida está dividida en tres actos, y cada uno pide otra cosa:

| Acto | Meses | Lo que hay que resolver |
|------|-------|-------------------------|
| I — Sobrevivir | 1 – 8 | Que la caja no muera. Sacar el trabajo con lo justo. |
| II — Escalar | 9 – 16 | Automatizar la rutina y liberar personas hacia arriba. |
| III — Liderar | 17 – 24 | Valor estratégico, cultura y contratos premium. |

**El recurso escaso es tu atención, no el dinero.** Cada mes tenés **2 puntos de foco**: dos
acciones, no más. El techo sube hasta 4 a medida que construís liderazgo real y podés delegar.
Elegir qué *no* hacer este mes es la mitad del juego.

Las acciones salen de seis paneles (teclas `1` a `6`):

| Panel | Qué se decide ahí |
|-------|-------------------|
| **Personas** | contratar, promover, capacitar, desvincular |
| **Agentes IA** | desplegar, ajustar y retirar agentes de la flota |
| **Etendo** | instalar los módulos del ERP que le dan manos a los agentes |
| **Mercado** | tomar o soltar contratos, lanzar productos |
| **Políticas** | las reglas con las que opera la empresa |
| **Cultura** | invertir en clima, cómo se reparte el valor |

Mientras el mes corre pasan cosas solas: se entrega trabajo, se cobra, los clientes se quedan
o se van, y en un día fijado por la seed aparece **la decisión del mes**, que congela el reloj
hasta que la resuelvas. Al cierre se liquida el mes y se actualizan los KPIs.

Adentro del juego, `H` abre el tutorial completo en cualquier momento.

### Controles

| Tecla | Acción |
|-------|--------|
| `ESPACIO` | pausa / reanuda el mes |
| `+` y `-` | acelera o frena el reloj (x½, x1, x2, x4) |
| `ENTER` | salta al cierre del mes |
| `V` o `TAB` | alterna vista Oficina / War room |
| `1` … `6` | cambia de panel de acción |
| `H` | cómo se juega |
| `L` | ranking |
| `E` | misiones en tu Etendo real |

## El tiempo corre

El mes no es un turno que cerrás cuando querés: son **30 días que avanzan solos**. A x1 —la
velocidad de arranque— un mes dura unos 90 segundos: hay muchas variables sobre el escritorio
—KPIs, equipo, mercado, agentes, módulos— y el reloj está calibrado para que alcance a leerlas
antes de mover nada. Una partida completa ronda los 36 minutos si no acelerás ni pausás.
Si querés estudiar el tablero con más calma está x½ (3 minutos por mes); si ya lo conocés, x2
y x4 lo despachan en la mitad o la cuarta parte. El ritmo de las decisiones no cambia con la
velocidad: sigue habiendo una por mes, el día que fija la seed.

- **Pausá cuando quieras** (`ESPACIO`). La pausa es libre y gratis: el juego es de decidir bien,
  no de hacer clic rápido. Con el reloj congelado la oficina también se congela.
- **Acelerá** (`+`) cuando ya está todo dicho y solo querés ver el resultado, y **frená** (`-`)
  cuando el mes viene cargado.
- **La decisión del mes entra en caliente.** No espera al balance: salta el día que le toca,
  congela el reloj y no sigue hasta que la resuelvas. El día está fijado por la seed.
- **El foco no se acumula.** Si quedan cuatro días y te sobran decisiones, el juego te avisa una
  vez. Después es problema tuyo.

El reloj es puramente de presentación: vive fuera del estado de la partida y no toca el RNG.
Dos partidas con la misma seed y las mismas decisiones dan el mismo resultado, hayas jugado en
pausa permanente o a x4 todo el tiempo.

## El ERP del juego existe: Etendo Go

Esto no es una ambientación. Los módulos que comprás adentro —el libro contable,
Clientes 360, el *Agentic Bus* que le da manos a los agentes— son Etendo Go, y se
pueden tener andando en una empresa real esta tarde, gratis, en
[go.staging.etendo.cloud](https://go.staging.etendo.cloud/).

El juego está construido para cerrar ese círculo: **lo que hacés en tu Etendo real
suma en la partida**.

- **Nueve misiones reales** (`src/data/missions.js`), cada una espejando un módulo
  del juego: cargar un cliente es Clientes 360, conectar un asistente de IA es el
  Agentic Bus. Suman 370 puntos y desbloquean un multiplicador de hasta **×1.25**
  sobre el Índice Agéntico.
- **Ventajas de arranque**: la cuenta real le da a tu próxima partida más caja,
  mejor calidad del dato y más reputación de largada. Viajan dentro del replay,
  así que el puntaje se sigue pudiendo verificar desde la seed.
- **El empujón llega en el momento justo**: cuando instalás un módulo de Etendo
  adentro del juego, el juego te dice qué es eso mismo afuera. Una vez por módulo,
  nunca más.
- **Verificado vs declarado**: sin backend, el jugador declara sus hitos a mano y
  se muestran como *sin verificar*; no compiten en el ranking verificado. Con el
  bridge conectado los confirma el propio ERP.

Los tres modos de vínculo —declarado, bridge con webhooks, y login SSO con OAuth2
+ PKCE contra `/authorize` de Etendo Go— están implementados en
`src/etendo/link.js` y se activan por configuración, sin recompilar:

```html
<script>
window.GOES_ETENDO_CONFIG = {
  appUrl:    'https://go.staging.etendo.cloud/',
  bridgeUrl: 'https://juego.etendo.cloud/api',  /* opcional */
  clientId:  'agentic-ceo'                      /* opcional: habilita el SSO */
};
</script>
```

El backend que cierra el círculo está en [`bridge/`](bridge/): sin dependencias,
`node bridge/server.mjs`. Recibe los webhooks del ERP, canjea el código de OAuth
—el `client_secret` nunca toca el navegador— y firma el progreso que el juego
consulta. `node bridge/test.mjs` lo verifica de punta a punta.

El contrato —cuatro endpoints, un webhook y el mapeo de eventos del ERP a
hitos— está en [docs/ETENDO-BRIDGE.md](docs/ETENDO-BRIDGE.md); cómo se corre y
se despliega, en [bridge/README.md](bridge/README.md).

## La idea del juego en tres reglas

1. **Los agentes no reemplazan personas: les sacan la rutina de encima.** El asignador de
   capacidad corre en dos pasadas —primero los agentes, después las personas— así que cuando la
   flota cubre la rutina, el tiempo humano se reasigna solo hacia ejecución, relación y
   estrategia. Y la experiencia se gana casi únicamente haciendo ese trabajo de criterio: sacarle
   la rutina a una persona no solo le libera horas, le acelera la carrera.

2. **Un agente sin ERP agéntico rinde al 45%.** Puede analizar y proponer, pero no ejecutar. Los
   módulos de Etendo suben ese techo; el *Agentic Bus* es el salto grande (del 60% al 100%).
   Sin sistema de registro sobre el que actuar, la IA es un chat al costado de la operación.

3. **Toda flota de agentes necesita gobierno humano.** Si la supervisión no alcanza, los agentes
   derivan, se equivocan y cuestan reputación y plata. El rol de *AI Ops / Orquestador* existe
   justamente para eso.

Y una cuarta, que es la que decide la partida: **no se gana solo con caja**. El puntaje final
—el Índice Agéntico— pondera patrimonio (20%), reputación (17%), cultura (20%), valor
estratégico (22%) y eficiencia (21%), y encima aplica dos multiplicadores: *hibridez* (equipo
humano y flota de agentes en proporción sana) y *elevación* (qué porcentaje de tu gente terminó
en roles estratégicos). Automatizar y achicar el equipo humano baja el puntaje.

## Rubros

| Rubro | Dificultad | Particularidad |
|-------|-----------|----------------|
| Bufete de abogados | más accesible | mucho valor por unidad, demanda estable |
| Agencia de marketing | referencia (contenido completo) | 40% de la demanda es rutina pura |
| Empresa de software | media | ejecución intensiva, deuda técnica |
| Distribuidora de agroquímicos | difícil | estacionalidad y márgenes finos |

## Estructura

```
index.html            entrada de desarrollo (carga src/*.js en orden)
build.mjs             junta todo en dist/ sin dependencias
dist/index.html       generado: juego autocontenido, listo para abrir o publicar
dist/artifact.html    generado: misma cosa sin <html>/<head>/<body>, para publicar como Artifact

.github/workflows/
  deploy.yml          verifica motor y bridge en cada PR; compila y publica en Pages en main

src/
  core/     rng determinista (mulberry32) y utilidades puras
  data/     todo el contenido: rubros, roles, agentes, módulos, políticas, mercado, eventos,
            y las misiones reales de Etendo Go (missions.js)
  engine/   reloj, estado, asignación de capacidad, efectos, simulación del turno, puntaje, acciones
  etendo/   el puente con la cuenta real: vínculo (link.js) y cómo se traduce a puntaje (rewards.js)
  render/   paleta, tipografía de mapa de bits 5x7 y la vista Oficina en canvas
  ui/       DOM: barra superior, indicadores, reloj, war room, paneles de acción, modales, pantallas,
            y el embudo hacia Etendo Go (promo.js)
  multiplayer.js  roles jugables, verificación de replays, instantánea para comercio
  ranking.js      ranking local con replay completo guardado

bridge/               el backend que verifica la actividad real en Etendo Go (sin dependencias)
  server.mjs          los cuatro endpoints del contrato + /admin para operarlo
  store.mjs           estado en JSON: jugadores, hitos, cuarentena de referidos
  missions.mjs        lee las misiones de src/data/missions.js y mapea eventos del ERP
  etendo.mjs          canje OAuth2 (acá vive el client_secret) y sondeo de la API
  ids.mjs             replica hashString del cliente + firma HMAC de los webhooks
  config.mjs          toda la configuración por variables de entorno
  test.mjs            prueba de punta a punta contra el servidor real

tools/
  engine.mjs         carga el motor en Node (sin navegador)
  playtest.mjs       corre bots con estrategias distintas y compara el balance
  trace.mjs          traza mes a mes una partida para calibrar la economía
  verify-replay.mjs  juega, exporta el replay y lo re-simula para validar el puntaje
```

Los archivos de `src/` son scripts planos que cuelgan de un único global (`globalThis.GOES`),
sin imports. Eso permite dos cosas: concatenarlos en orden alcanza como "bundler", y el mismo
motor corre en Node sin cambios (ver `tools/engine.mjs`).

## Herramientas de desarrollo

```bash
node build.mjs                      # regenera dist/
node tools/playtest.mjs 50 marketing # 5 estrategias x 50 seeds, tabla comparativa
node tools/trace.mjs SEED marketing  # traza mes a mes
node tools/verify-replay.mjs         # prueba el ranking verificable de punta a punta
```

`playtest.mjs` es la red de seguridad del balance: compara cinco estrategias (híbrida con
Etendo, solo humanos, solo IA, IA sin gobierno, y no hacer nada) y la híbrida tiene que ganarles
a todas. Si un cambio de balance rompe esa relación, el juego dejó de enseñar lo que quiere
enseñar.

Referencia actual (40 seeds por estrategia, rubro marketing):

| Estrategia | Puntaje | Sobrevive |
|------------|---------|-----------|
| híbrida con Etendo | ~890 (S) | 95% |
| no hacer nada | ~240 (D) | 45% |
| solo humanos | ~145 (D) | 8% |
| IA sin gobierno | ~65 (D) | 0% |
| solo IA | ~63 (D) | 0% |

## Verificación y publicación automática

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) corre en cada PR y en cada
push a `main`. La diferencia es que **un PR se verifica, no se despliega**.

Verificación (job `verify`, en los dos casos):

1. **El determinismo del motor.** `node tools/verify-replay.mjs` juega una partida, exporta
   el replay y lo re-simula. Si el puntaje recalculado no coincide con el original, el motor
   perdió el determinismo y el ranking online deja de poder validarse: exit 1.
2. **El bridge.** `node bridge/test.mjs` levanta el servidor y corre las verificaciones de
   punta a punta. El bridge lee las misiones de `src/data/missions.js`, así que un cambio en
   esa lista que rompa el contrato falla acá y no en producción.
3. **La compilación.** `node build.mjs` es en sí una verificación: falla si `index.html`
   quedó sin scripts o sin cuerpo.

Publicación (jobs `build` y `deploy`, solo fuera de los PRs): arma el sitio con el juego en
la raíz, más `artifact.html`, el README y `docs/`, y lo publica en GitHub Pages. `build`
lleva un `if: github.event_name != 'pull_request'`, y como `deploy` depende de él, en un PR
los dos quedan salteados.

No hay secretos ni tokens que configurar: usa el `GITHUB_TOKEN` del run. Los permisos van
por job —`verify` solo lee; `pages: write` e `id-token: write` los piden únicamente los que
publican—. Si entran dos commits seguidos, `concurrency` cancela la corrida en vuelo de esa
misma rama y gana el último. También se puede disparar a mano desde la pestaña Actions
(`workflow_dispatch`).

Requisito de configuración, una sola vez: en **Settings › Pages**, *Source* tiene que estar
en **GitHub Actions**.

## Determinismo y ranking

Toda la aleatoriedad pasa por un RNG sembrado, y el estado es JSON puro. Consecuencia: la misma
seed más la misma secuencia de decisiones dan exactamente el mismo resultado. El ranking local
guarda, junto al puntaje, el replay completo (seed + acciones + elecciones de evento), y
`G.Multiplayer.verify(replay)` vuelve a simular la partida y recalcula el puntaje.

Eso es lo que hace posible lo que viene: un ranking online donde el servidor **no le cree al
cliente**, y un multijugador autoritativo.

El puntaje que ordena el ranking es `Índice Agéntico × multiplicador real + puntos de misiones`.
La primera mitad se verifica re-simulando el replay; la segunda la verifica el propio Etendo. Las
ventajas de arranque ganadas afuera viajan dentro del replay (`replay.perks`), así que la
re-simulación sigue dando el mismo número. Cada entrada guarda `final` (incluye lo declarado por el
jugador) y `finalVerified` (solo lo que confirmó el bridge).

## Lo que viene

- **Conectar el bridge a la instancia real.** El servicio está hecho ([`bridge/`](bridge/)) y
  probado, pero dos cosas se confirman contra Etendo Go antes de producción: la ruta del
  endpoint de token OAuth2 y los nombres exactos de los eventos que emite el ERP. Agregar un
  alias de evento es una línea en `bridge/missions.mjs`.
- **Ranking online.** El replay ya se exporta y se valida; falta el backend que lo reciba.
- **Multijugador por roles.** Cada acción del juego ya declara su rol (CEO, COO, CTO, CFO, CHRO)
  y `G.Multiplayer.canPerform` es el único chequeo que hace falta agregar para que varios
  jugadores compartan una empresa con tableros distintos. El foco pasaría a ser un recurso
  compartido del comité.
- **Compra y venta de servicios entre jugadores.** `G.Multiplayer.snapshotForTrade` ya expone
  la capacidad libre por naturaleza de trabajo, el techo de la flota y un precio de referencia
  por unidad basado en la reputación.

## Detalles técnicos de la presentación

- La vista Oficina es un canvas de **384×216 lógicos** escalado por factores enteros, con
  `image-rendering: pixelated`. Nunca se interpola un píxel.
- No hay assets: el suelo isométrico, los escritorios, las personas, los agentes y el rack de
  Etendo se dibujan por código.
- La tipografía del canvas es un mapa de bits 5×7 dibujado a mano (80 glifos, con mayúsculas
  acentuadas y ocho iconos). Se cachea un atlas por color y se dibuja con `drawImage`.
- La UI en DOM usa Silkscreen desde Google Fonts, con tamaños siempre en múltiplos de 8px y
  bordes duros de 2px. Si la fuente no carga, cae a una pila monoespaciada y sigue siendo legible.
