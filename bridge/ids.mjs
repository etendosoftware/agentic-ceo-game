/* ---------------------------------------------------------------
 * Identidad del jugador, del lado del servidor.
 *
 * El juego genera un `player_id` opaco en el navegador y de ahí
 * deriva —por hash— el código visible `GOE-XXXX-XXXX` que el
 * jugador lleva a Etendo Go. El bridge tiene que llegar al mismo
 * código a partir del mismo id, y por eso este archivo replica
 * exactamente `hashString` de `src/core/rng.js`. Si esa función
 * cambia, este archivo cambia con ella o los códigos dejan de
 * coincidir y la atribución por referido se rompe en silencio.
 *
 * El hash no se puede invertir, así que el bridge no deduce el
 * `player_id` a partir del código: lo aprende cuando el juego
 * llama a `/players/:id/progress` —lo hace al arrancar— y guarda
 * el índice `código -> player_id`. Un referido que llega antes de
 * que el jugador haya abierto el juego con el bridge configurado
 * queda en cuarentena hasta que ese id aparezca.
 * --------------------------------------------------------------- */
import { createHmac, timingSafeEqual } from 'node:crypto';

/* FNV-1a de 32 bits, igual que en el cliente. */
export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/* El código visible. Espeja `G.Link.playerCode()`. */
export function playerCode(playerId) {
  let h = hashString(String(playerId)).toString(36).toUpperCase();
  while (h.length < 8) h = '0' + h;
  h = h.slice(-8);
  return 'GOE-' + h.slice(0, 4) + '-' + h.slice(4, 8);
}

/* Normaliza cualquier cosa que venga como referido: el ERP puede
   mandarlo en minúsculas, con espacios o con el prefijo repetido. */
export function normalizeCode(raw) {
  const s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  const m = s.match(/GOE-([A-Z0-9]{4})-([A-Z0-9]{4})/);
  return m ? 'GOE-' + m[1] + '-' + m[2] : null;
}

/* Firma HMAC-SHA256 en hex, con el formato `sha256=<hex>` que usan
   casi todos los webhooks. `timestamp` entra a la firma cuando el
   emisor lo manda, para que un cuerpo capturado no se pueda
   reenviar indefinidamente. */
export function sign(secret, body, timestamp) {
  const h = createHmac('sha256', secret);
  if (timestamp) h.update(String(timestamp) + '.');
  h.update(body);
  return 'sha256=' + h.digest('hex');
}

/* Comparación en tiempo constante: comparar firmas con `===` filtra
   información por el tiempo de respuesta. */
export function sameSignature(a, b) {
  const x = Buffer.from(String(a || ''), 'utf8');
  const y = Buffer.from(String(b || ''), 'utf8');
  if (x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}
