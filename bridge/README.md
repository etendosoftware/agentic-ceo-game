# El bridge: de la actividad real al puntaje del juego

Este servicio es la mitad que le faltaba al circuito. El juego ya sabe pedir
progreso, hacer login SSO y convertir hitos en puntos; lo que no puede hacer un
HTML sin backend es **verificar** que el jugador hizo algo de verdad en su
Etendo Go. Eso pasa acá.

Sin él, el juego corre en modo `demo`: el jugador declara sus hitos, suman
ventajas de arranque y aparecen marcados como *sin verificar*. Con él, los
hitos los confirma el propio ERP y compiten en el ranking verificado.

El contrato completo está en [../docs/ETENDO-BRIDGE.md](../docs/ETENDO-BRIDGE.md).
Este archivo es cómo se corre.

## Arrancarlo

Sin dependencias. Node 18 o superior:

```bash
node bridge/server.mjs
```

Con el mínimo útil para producción:

```bash
export ETENDO_WEBHOOK_SECRET=…        # el mismo que se configure en el ERP
export ETENDO_CLIENT_ID=agentic-ceo   # Etendo Go › OAuth2 Clients
export ETENDO_CLIENT_SECRET=…
export BRIDGE_ADMIN_TOKEN=…
node bridge/server.mjs
```

Y en el juego, en `index.html`:

```js
window.GOES_ETENDO_CONFIG = {
  appUrl:    'https://go.staging.etendo.cloud/',
  bridgeUrl: 'https://juego.etendo.cloud/api',   // ← este servicio
  clientId:  'agentic-ceo'                        // habilita el login SSO
};
```

Con `bridgeUrl` solo, el juego entra en modo `bridge` (el jugador lleva su
código). Con `bridgeUrl` + `clientId`, en modo `oauth` (login SSO, sin pegar
códigos).

## Probarlo

```bash
node bridge/test.mjs
```

39 verificaciones de punta a punta contra el servidor real: firma del webhook,
idempotencia, cuarentena de referidos, códigos de canje, autorización de
`/admin`, persistencia tras reinicio. No toca la red externa.

Para probarlo a mano, con webhooks sin firma (solo local):

```bash
BRIDGE_TRUST_UNSIGNED=1 node bridge/server.mjs &

# el juego se presenta
curl localhost:8787/players/abcdefghijkmnpqrstuv/progress

# el ERP avisa que ese jugador se registró
curl -X POST localhost:8787/webhooks/etendo \
  -H 'Content-Type: application/json' \
  -d '{"event":"user.created","ref":"GOE-XXXX-XXXX","email":"ana@acme.com"}'
```

El código `GOE-…` que va en `ref` es el que el juego le muestra al jugador; el
endpoint de progreso lo devuelve en el campo `code`.

## Variables de entorno

| Variable | Por defecto | Para qué |
|----------|-------------|----------|
| `PORT` / `HOST` | `8787` / `0.0.0.0` | dónde escucha |
| `BRIDGE_DATA` | `bridge/data/state.json` | archivo de estado |
| `BRIDGE_ORIGINS` | vacío (cualquiera) | orígenes CORS, separados por coma |
| `ETENDO_APP_URL` | `https://go.staging.etendo.cloud/` | instancia de Etendo Go |
| `ETENDO_TOKEN_URL` | `<app>oauth/token` | endpoint de token OAuth2 |
| `ETENDO_AUTHORIZE_URL` | `<app>authorize` | solo informativo: el juego lo arma solo |
| `ETENDO_USERINFO_URL` | vacío | para mostrar "cuenta conectada: …" |
| `ETENDO_CLIENT_ID` | vacío | client_id del juego en Etendo Go |
| `ETENDO_CLIENT_SECRET` | vacío | **nunca** va al navegador |
| `ETENDO_WEBHOOK_SECRET` | vacío | secreto HMAC compartido con el ERP |
| `BRIDGE_TRUST_UNSIGNED` | `false` | acepta webhooks sin firma (solo desarrollo) |
| `BRIDGE_SIGNATURE_WINDOW` | `300` | tolerancia del timestamp, en segundos |
| `BRIDGE_ADMIN_TOKEN` | vacío | habilita `/admin/*`; sin token responden 404 |
| `BRIDGE_PROBES` | vacío | archivo de reglas de sondeo activo |
| `BRIDGE_PROBE_MS` | `300000` | cada cuánto sondea |
| `BRIDGE_RATE_LIMIT` | `240` | pedidos por IP y por minuto |

Dos rutas hay que confirmar contra la instancia antes de producción:
`ETENDO_TOKEN_URL` y `ETENDO_USERINFO_URL`. El resto del flujo OAuth2 es
estándar y no depende de la implementación.

## Endpoints

### Los que usa el juego

| Método | Ruta | Qué hace |
|--------|------|----------|
| `GET` | `/players/:id/progress` | el único imprescindible: hitos verificados del jugador |
| `POST` | `/oauth/exchange` | canjea el código de `/authorize` (acá vive el client_secret) |
| `POST` | `/claims` | canje de un código `GOE-…` |

`GET /players/:id/progress` es también donde el bridge **aprende** la relación
`player_id → GOE-XXXX-XXXX`. Es importante: el código es un hash del id y no se
puede invertir, así que hasta que el juego no se presenta una vez, un referido
no se puede resolver. Esa actividad no se pierde — ver *cuarentena*.

### El que usa el ERP

| Método | Ruta | Qué hace |
|--------|------|----------|
| `POST` | `/webhooks/etendo` | traduce eventos reales a hitos |

Cuerpo: un evento, o `{"events": [...]}`, o un array. Cada evento:

```json
{
  "event": "invoice.sales.completed",
  "event_id": "erp-9f2c…",
  "ref": "GOE-00FE-CZ8S",
  "tenant": "ACME",
  "email": "ana@acme.com",
  "at": "2026-08-27T10:31:00Z"
}
```

Firma en `X-Etendo-Signature: sha256=<hex>` sobre el cuerpo crudo, con
`X-Etendo-Timestamp` opcional (si viene, entra a la firma como
`<timestamp>.<cuerpo>`; el bridge acepta las dos convenciones). Un webhook sin
firma válida se rechaza con 401, siempre.

Responde 200 incluso con eventos que no reconoce: el ERP no tiene que
reintentar algo que este bridge nunca va a entender. El detalle por evento viene
en `results`.

### Los de operación

Todos requieren `Authorization: Bearer $BRIDGE_ADMIN_TOKEN`. Sin token
configurado responden 404, para no anunciar que existen.

| Método | Ruta | Qué hace |
|--------|------|----------|
| `GET` | `/admin/stats` | el embudo: cuántos jugadores llegaron a cada hito |
| `GET` | `/admin/players` | listado con hitos y cuenta vinculada |
| `GET` | `/admin/events` | últimos eventos crudos y alias reconocidos |
| `POST` | `/admin/award` | otorgar un hito a mano (`{player_id, mission}`) |
| `POST` | `/admin/claims` | emitir un código de canje (`{mission}`) |
| `POST` | `/admin/reset` | borrar un jugador (`{player_id}`) |

`/admin/stats` es la métrica de negocio del juego: no cuántos jugaron, sino
cuántos terminaron con un asistente conectado a su ERP real.

## Eventos reconocidos

El mapa vive en [`missions.mjs`](missions.mjs) y compara nombres normalizados:
`Invoice.Sales.Completed`, `invoice_sales_completed` e `invoice sales completed`
son lo mismo. También se acepta el id de la misión directamente (`connect-ai`),
por si el ERP prefiere emitir eso.

| Hito | Eventos que lo otorgan |
|------|------------------------|
| `signup` | `user.created`, `tenant.created`, `account.created`, `signup.completed` |
| `org` | `organization.created`, `organization.configured`, `organization.updated` |
| `ledger` | `journal.created`, `journalentry.created`, `gljournal.created`, `invoice.purchase.completed`, `purchaseinvoice.completed` |
| `customer` | `businesspartner.customer.created`, `customer.created`, `bpartner.customer.created` |
| `invoice` | `invoice.sales.completed`, `salesinvoice.completed`, `salesorder.invoiced` |
| `connect-ai` | `oauth.client.authorized`, `oauthclient.authorized`, `ai.assistant.connected`, `assistant.connected`, `mcp.client.authorized` |
| `agent-action` | `agent.action.completed`, `agent.write`, `agent.token.write`, `assistant.action.completed` |
| `insight` | `report.opened`, `report.financial.opened`, `reportviewer.opened` |
| `invite` | `user.invited`, `user.second.active`, `role.assigned`, `teammember.activated` |

Agregar un alias es una línea en `EVENT_MAP`. La lista de hitos, en cambio, se
lee de `src/data/missions.js` — el mismo archivo que consume el juego, así que
el bridge no puede otorgar un hito que el cliente descarte por desconocido.

## Cómo se resuelve a qué jugador pertenece un evento

Por orden de confianza:

1. `player_id` explícito (lo que pasa con OAuth: el juego lo manda en
   `/authorize` y vuelve en el canje).
2. `ref` — el código `GOE-XXXX-XXXX` con el que el jugador llegó al alta.
3. `tenant` — si ese tenant ya quedó vinculado a un jugador.
4. `email` — si esa cuenta ya quedó vinculada.

**Cuarentena.** Si no se resuelve por ninguna de las cuatro pero hay un `ref`
con forma válida, el hito se guarda contra el código y se acredita la primera
vez que ese `player_id` consulta su progreso. Es el caso real de alguien que se
registra en Etendo Go desde un juego en modo demo y vuelve al juego después: sin
esto, se perdería una conversión ya lograda.

## Idempotencia

Tres capas, porque el ERP va a reintentar:

- `event_id` repetido → se responde lo mismo, no se hace nada.
- Hito ya otorgado → no se vuelve a otorgar (y no se puede degradar).
- Código de canje → se usa una vez, y solo por el jugador que lo usó primero.

Un hito verificado **no se borra** desde el cliente ni por un evento posterior.
Solo `POST /admin/reset`.

## Sondeo activo (opcional)

Si el ERP no emite webhooks para algún evento, el bridge puede preguntar. Con el
refresh token del jugador consulta rutas de la API y otorga el hito cuando la
respuesta trae algo:

```bash
cp bridge/probes.example.json bridge/probes.json
# ajustar las rutas contra la instancia real
BRIDGE_PROBES=bridge/probes.json node bridge/server.mjs
```

Viene apagado porque las rutas de la plantilla hay que confirmarlas. Un hito ya
otorgado no se vuelve a consultar, así que el costo baja a medida que el jugador
avanza.

## Privacidad

- El `player_id` es aleatorio y lo genera el navegador. No hay correo ni nombre
  hasta que el propio jugador conecta su cuenta.
- El bridge guarda correo, organización y tenant solo si el ERP los manda, y el
  endpoint de progreso los devuelve únicamente a quien tiene el `player_id`,
  que es un secreto del navegador de ese jugador.
- El refresh token de OAuth vive solo acá y nunca sale en ninguna respuesta.
- `POST /admin/reset` borra todo lo de un jugador.

## Despliegue

Un proceso, un archivo de estado, sin base de datos. Detrás de un proxy con
TLS; el rate limit de acá es un piso, no un reemplazo del que va adelante.

El estado se guarda con escritura atómica y se hace `flush` en `SIGINT`/`SIGTERM`,
así que reiniciar es seguro. Un `state.json` corrupto no impide arrancar: se
aparta como `state.json.corrupto-<timestamp>` y se empieza limpio.

Para pasar a Postgres, el único archivo que cambia es
[`store.mjs`](store.mjs) — todo el acceso al estado pasa por ahí.
