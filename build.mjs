/* ---------------------------------------------------------------
 * Build sin dependencias: junta el CSS y los scripts en un solo
 * archivo HTML autocontenido.
 *
 *   dist/index.html    página completa, se abre con doble clic
 *   dist/artifact.html mismo juego sin <html>/<head>/<body>, para
 *                      publicarlo como Artifact
 *
 * Los scripts son planos con namespace global (nada de imports),
 * así que concatenarlos en orden es suficiente: sin bundler.
 * --------------------------------------------------------------- */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(root, 'index.html'), 'utf8');

const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
if (!scripts.length) throw new Error('No se encontraron scripts en index.html');

const css = readFileSync(join(root, 'src/style.css'), 'utf8');
const js = scripts
  .map((p) => `/* ===== ${p} ===== */\n` + readFileSync(join(root, p), 'utf8'))
  .join('\n');

const FONT_LINK =
  '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
  '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
  '<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap" rel="stylesheet">';

/* el cuerpo del juego, sin los <script src> ni el <head> */
const bodyMatch = html.match(/<body>([\s\S]*?)<script src=/);
if (!bodyMatch) throw new Error('No se pudo extraer el cuerpo de index.html');
const body = bodyMatch[1].trim();

const TITLE = 'AGENTIC CEO';
const DESC = 'Simulador de empresa con equipos híbridos (personas + agentes de IA) y ERP agéntico Etendo. Moneda: GOes.';

const full = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TITLE} — simulador de empresa agéntica</title>
<meta name="description" content="${DESC}">
${FONT_LINK}
<style>
${css}
</style>
</head>
<body>
${body}
<script>
${js}
</script>
</body>
</html>
`;

const artifact = `<title>${TITLE}</title>
${FONT_LINK}
<style>
${css}
</style>
${body}
<script>
${js}
</script>
`;

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/index.html'), full, 'utf8');
writeFileSync(join(root, 'dist/artifact.html'), artifact, 'utf8');

const kb = (s) => (Buffer.byteLength(s, 'utf8') / 1024).toFixed(1) + ' KB';
console.log('dist/index.html    ' + kb(full));
console.log('dist/artifact.html ' + kb(artifact));
console.log('scripts inlineados: ' + scripts.length);
