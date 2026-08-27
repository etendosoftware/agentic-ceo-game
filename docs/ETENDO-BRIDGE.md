# El puente entre AGENTIC CEO y Etendo Go

El juego no tiene backend: es un HTML autocontenido. Todo lo que necesita para
convertir jugadores en cuentas reales de Etendo está del lado del cliente
(`src/etendo/link.js`, `src/etendo/rewards.js`, `src/data/missions.js`,
`src/ui/promo.js`). Para que la actividad real quede **verificada** —y por lo
tanto compita en el ranking— hace falta un servicio.

Este documento es su contrato. Es chico a propósito: cuatro endpoints y un
webhook.

> **La implementación de referencia está en [`bridge/`](../bridge/)**, sin
> dependencias: `node bridge/server.mjs`. Cumple todo lo que sigue, más los
> endpoints `/admin/*` para operarlo. Cómo se corre y se despliega:
> [bridge/README.md](../bridge/README.md).

## Qué problema resuelve

El juego enseña que un agente de IA sin ERP agéntico rinde al 45%. La conversión
que buscamos es que el jugador —un CEO, un dueño, un gerente— pruebe esa tesis
en su propia empresa. Para eso hay tres cosas que el navegador no puede hacer
solo:

1. **Atribuir** una cuenta nueva de Etendo Go a un jugador del simulador.
2. **Saber** qué hizo esa cuenta adentro del ERP (cargó un cliente, emitió una
   factura, conectó un asistente de IA).
3. **Firmar** ese progreso para que el ranking no dependa de la palabra del
   cliente.

## Los tres modos del cliente

El juego se degrada solo según lo que esté configurado en
`window.GOES_ETENDO_CONFIG` (ver `index.html`):

| Modo | Configuración | Qué pasa |
|------|---------------|----------|
| `demo` | nada | El jugador declara sus hitos a mano. Suman ventajas de arranque, se muestran como *sin verificar* y no compiten en el ranking verificado. Es lo que corre hoy. |
| `bridge` | `bridgeUrl` | El jugador lleva su código `GOE-XXXX-XXXX` al registrarse; el bridge escucha los webhooks del ERP y el juego consulta el progreso. Hitos **verificados**. |
| `oauth` | `bridgeUrl` + `clientId` | Además, login SSO: el jugador autoriza el juego desde `/authorize` de Etendo Go con OAuth2 + PKCE. Sin pegar códigos. |

```js
window.GOES_ETENDO_CONFIG = {
  appUrl:      'https://go.staging.etendo.cloud/',
  bridgeUrl:   'https://juego.etendo.cloud/api',
  clientId:    'agentic-ceo',
  redirectUri: 'https://juego.etendo.cloud/'   // opcional
};
```

## Identidad del jugador

El juego genera al azar un `player_id` opaco de 20 caracteres y lo guarda en
`localStorage`. De ahí deriva, por hash, el **código de jugador** visible:

```
GOE-00FE-CZ8S
```

Ese código es lo único que viaja fuera del navegador antes de que exista un
vínculo: aparece como `?ref=` en cada enlace que el juego abre hacia Etendo Go,
y el jugador lo puede copiar para pegarlo en el registro. **No contiene datos
personales** — el juego no pide correo ni nombre real en ningún momento.

## Endpoints

Base: el valor de `bridgeUrl`. Todos responden JSON. CORS abierto al origen
donde se publique el juego.

### `GET /players/:player_id/progress`

El único endpoint imprescindible. El juego lo llama al arrancar y cada 45
segundos mientras la pestaña está visible.

```json
{
  "linked": true,
  "account": { "email": "ana@acme.com", "org": "ACME SRL" },
  "missions": [
    { "id": "signup",     "at": "2026-08-24T10:12:00Z" },
    { "id": "customer",   "at": "2026-08-24T10:31:00Z" },
    { "id": "connect-ai", "at": "2026-08-24T11:02:00Z" }
  ]
}
```

La implementación de referencia agrega un campo `code` con el código del jugador
(`GOE-XXXX-XXXX`): el cliente lo ignora, pero sirve para depurar la atribución
por referido.

- `missions[].id` tiene que ser uno de los ids de `src/data/missions.js`
  (`signup`, `org`, `ledger`, `customer`, `invoice`, `connect-ai`,
  `agent-action`, `insight`, `invite`). Los desconocidos se descartan.
- Todo lo que viene por acá se marca como **verificado** en el cliente. Es
  irreversible desde el navegador: el jugador no puede borrarlo.
- Un `player_id` sin vínculo devuelve `{"linked": false, "missions": []}`, no un
  404.

### `POST /oauth/exchange`

Canjea el código de autorización que Etendo Go devuelve en el `redirect_uri`.
Existe para que el `client_secret` nunca toque el navegador.

```json
{
  "code": "…",
  "code_verifier": "…",
  "player_id": "…",
  "redirect_uri": "https://juego.etendo.cloud/"
}
```

El bridge canjea contra el endpoint de token de Etendo Go, guarda el
`refresh_token` asociado al `player_id` y responde `200` con cualquier cuerpo.
El juego llama a `/progress` inmediatamente después.

### `POST /claims`

Canje manual de un código que Etendo Go le muestre al jugador al completar un
hito (útil si no se quiere OAuth). Recibe `{ code, player_id }` y responde
`{ "mission": "invoice", "at": "…" }`.

### `POST /webhooks/etendo`  *(entrada, no la llama el juego)*

Lo llama Etendo Go. Es donde se traduce actividad real a hitos:

| Evento en el ERP | Hito |
|------------------|------|
| alta de usuario / tenant nuevo con `ref=GOE-…` | `signup` |
| organización configurada | `org` |
| primer asiento o factura de compra | `ledger` |
| primer business partner de tipo cliente | `customer` |
| primera factura de venta completada | `invoice` |
| cliente OAuth2 autorizado (*Connect AI assistant*) | `connect-ai` |
| primera escritura hecha por un token de agente | `agent-action` |
| informe financiero abierto | `insight` |
| segundo usuario activo en el tenant | `invite` |

Verificá la firma del webhook y sé idempotente: cada hito se otorga una sola vez
por jugador.

## Cómo se une la cuenta con el jugador

Por orden de preferencia:

1. **OAuth** — el `player_id` viaja en el parámetro `player` de `/authorize` y
   vuelve en el canje. Es el camino limpio.
2. **Referido** — el jugador llega a Etendo Go con `?ref=GOE-XXXX-XXXX`; guardar
   ese valor en el alta y resolverlo contra el hash del `player_id`.
3. **Código pegado a mano** — el jugador copia su código en el registro.

## Cómo entra esto al puntaje

Dos capas separadas, y la separación importa:

```
puntaje final = Índice Agéntico  ×  multiplicador real  +  puntos de misiones
```

- **El Índice Agéntico** sale de la simulación y es determinista. Se valida
  re-simulando el replay (`G.Multiplayer.verify`). El servidor nunca le cree al
  cliente.
- **Las ventajas de arranque (perks)** ganadas con actividad real —más caja, más
  calidad del dato, más reputación— se aplican al crear la partida y **viajan
  dentro del replay** (`replay.perks`). Por eso la re-simulación sigue dando el
  mismo número. Un servidor estricto debe además contrastar `replay.perks`
  contra la actividad que él mismo registró para ese jugador: perks declarados y
  no verificados invalidan la entrada.
- **El multiplicador y los puntos de misiones** se aplican *encima* del Índice
  ya calculado. Nunca tocan la simulación. Máximo: `×1.25` más 370 puntos.

Cada entrada del ranking guarda los dos números —`final` (incluye lo declarado)
y `finalVerified` (solo lo que confirmó el bridge)— así el ranking local puede
ser generoso y el online, estricto, sin recalcular nada.

Calibración: una partida excelente vale ~1000 puntos de Índice. Con Etendo real
al día, esa misma partida vale ~1620. Es una diferencia grande a propósito, pero
no tanta como para que registrarse valga más que jugar bien: entre dos jugadores
conectados sigue ganando el que construyó mejor empresa. Si esa relación se
rompe, el ranking deja de significar algo y el juego deja de convencer a nadie.

## Privacidad

- El juego no pide ni almacena datos personales. El `player_id` es aleatorio.
- El correo y el nombre de la organización solo aparecen si el bridge los manda
  en `account`, y se usan únicamente para mostrar "cuenta conectada: …".
- Todo el estado del vínculo vive en `localStorage` del jugador. `G.Link.reset()`
  —el botón *Desvincular*— lo borra.

## Cómo probarlo sin backend

En la consola del juego:

```js
GOES.Link.declare('signup');            // hito sin verificar
GOES.Link.award('connect-ai', true);    // hito como si viniera del bridge
GOES.Rewards.bonus(false);              // multiplicador y puntos
GOES.Rewards.currentPerks();            // ventajas de arranque desbloqueadas
GOES.Link.reset();                      // volver a cero
```

Y con un bridge de mentira, alcanza con un servidor que responda el JSON de
`/progress`: el resto del circuito —polling, verificación, ranking— ya funciona.

## Cómo probarlo con el bridge de verdad

```bash
node bridge/test.mjs                         # 39 verificaciones de punta a punta
BRIDGE_TRUST_UNSIGNED=1 node bridge/server.mjs   # y apuntar bridgeUrl a localhost:8787
```

La única parte que no se puede probar sin la instancia es el canje OAuth2 contra
Etendo Go, porque hace falta un `client_id` registrado. Todo lo demás —webhooks
firmados, idempotencia, cuarentena de referidos, códigos de canje— corre en
local. Detalle en [bridge/README.md](../bridge/README.md).
