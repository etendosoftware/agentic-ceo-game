/* ---------------------------------------------------------------
 * Índice navegable de docs/.
 *
 *   node tools/build-docs-index.mjs [dir]     (dir por defecto: docs)
 *
 * Pages sirve los .md como text/markdown, así que el navegador los
 * descarga en vez de mostrarlos: un índice que enlazara a los .md
 * entregaría descargas, no lectura. Por eso cada documento también se
 * renderiza a .html; los .md quedan donde estaban para quien los quiera
 * crudos.
 *
 * Sin dependencias, igual que el resto del build. El markdown de docs/
 * usa un subconjunto chico —títulos, párrafos, listas, tablas, bloques
 * de código, énfasis y enlaces— y eso es exactamente lo que se soporta.
 * --------------------------------------------------------------- */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || 'docs';

/* ---------- markdown ---------- */

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* Los code spans se apartan detrás de un marcador para que **negrita** y
   *cursiva* no se apliquen adentro de `código`. */
function inline(s) {
  const codes = [];
  let t = esc(s).replace(/`([^`]+)`/g, (_, c) => `@@CODE${codes.push(c) - 1}@@`);
  t = t.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_, txt, href) => `<a href="${href.replace(/^(?!\w+:|\/)(.*)\.md(#.*)?$/, '$1.html$2')}">${txt}</a>`,
  );
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  return t.replace(/@@CODE(\d+)@@/g, (_, i) => `<code>${codes[i]}</code>`);
}

const BLOQUE = /^(#{1,6}\s|```|\||>|\s*[-*+]\s|\s*\d+\.\s|\s*(---+|\*\*\*+)\s*$)/;

function render(md) {
  const lines = md.split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith('```')) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }

    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      i++;
      continue;
    }

    if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }

    /* tabla: la fila de guiones de abajo es lo que la distingue */
    if (line.startsWith('|') && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      const celdas = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = celdas(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(celdas(lines[i++]));
      out.push(
        '<div class="tabla"><table><thead><tr>' +
          head.map((c) => `<th>${inline(c)}</th>`).join('') +
          '</tr></thead><tbody>' +
          rows.map((r) => '<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') +
          '</tbody></table></div>',
      );
      continue;
    }

    const vinieta = /^\s*[-*+]\s+/;
    const numerada = /^\s*\d+\.\s+/;
    if (vinieta.test(line) || numerada.test(line)) {
      const ordenada = numerada.test(line);
      const re = ordenada ? numerada : vinieta;
      const items = [];
      while (i < lines.length && re.test(lines[i])) {
        let item = lines[i++].replace(re, '');
        /* continuación indentada: sigue siendo el mismo ítem */
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !re.test(lines[i])) item += ' ' + lines[i++].trim();
        items.push(item);
      }
      const tag = ordenada ? 'ol' : 'ul';
      out.push(`<${tag}>` + items.map((t) => `<li>${inline(t)}</li>`).join('') + `</${tag}>`);
      continue;
    }

    if (line.startsWith('>')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`);
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    const buf = [];
    while (i < lines.length && lines[i].trim() && !BLOQUE.test(lines[i])) buf.push(lines[i++]);
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }

  return out.join('\n');
}

/* Entrada del índice: el primer H1 y el primer párrafo que le sigue. */
function resumen(md, fallback) {
  const lines = md.split('\n');
  let titulo = fallback;
  const t = lines.findIndex((l) => /^#\s+/.test(l));
  if (t >= 0) titulo = lines[t].replace(/^#\s+/, '').trim();

  const buf = [];
  for (let i = t + 1; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) {
      if (buf.length) break;
      continue;
    }
    if (BLOQUE.test(l)) break;
    buf.push(l.trim());
  }
  let desc = buf.join(' ').replace(/[*`]/g, '');
  if (desc.length > 220) desc = desc.slice(0, 219).replace(/\s+\S*$/, '') + '…';
  return { titulo, desc };
}

/* ---------- página ---------- */

const FONT_LINK =
  '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
  '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
  '<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap" rel="stylesheet">';

/* Misma paleta y mismos bordes duros que el juego. La tipografía de
   píxel queda para títulos y navegación: en un párrafo largo no se lee. */
const CSS = `
:root {
  --void:#080a12; --ink:#0e1220; --ink2:#151b2e; --ink3:#1e2740;
  --steel:#2b3654; --slate:#55658f; --mist:#8a97bd; --fog:#c2cbe4; --white:#f2f5ff;
  --cyan:#3fd0c9; --amber:#ffb03a;
  --pixel:'Silkscreen','Courier New',ui-monospace,monospace;
  --texto:ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace;
}
* { box-sizing:border-box; }
html,body { margin:0; padding:0; background:var(--void); color:var(--fog); }
body { font-family:var(--texto); font-size:15px; line-height:26px; }
.marco { max-width:900px; margin:0 auto; padding:32px 24px 96px; }
nav { display:flex; gap:16px; align-items:center; flex-wrap:wrap; border-bottom:2px solid var(--steel); padding-bottom:16px; margin-bottom:40px; }
nav a { font-family:var(--pixel); font-size:13px; color:var(--mist); text-decoration:none; text-transform:uppercase; letter-spacing:1px; }
nav a:hover { color:var(--cyan); }
nav .sep { color:var(--steel); }
h1,h2,h3,h4,h5,h6 { font-family:var(--pixel); color:var(--white); line-height:1.5; margin:40px 0 16px; font-weight:400; }
h1 { font-size:24px; color:var(--cyan); margin-top:0; }
h2 { font-size:18px; border-bottom:2px solid var(--ink3); padding-bottom:8px; }
h3 { font-size:15px; color:var(--amber); }
p { margin:16px 0; }
a { color:var(--cyan); }
strong { color:var(--white); }
em { color:var(--mist); font-style:normal; text-decoration:underline; text-decoration-color:var(--steel); }
code { background:var(--ink2); border:1px solid var(--ink3); padding:1px 5px; font-size:13px; color:var(--amber); }
pre { background:var(--ink); border:2px solid var(--ink3); padding:16px; overflow-x:auto; }
pre code { background:none; border:0; padding:0; color:var(--fog); }
hr { border:0; border-top:2px solid var(--ink3); margin:40px 0; }
blockquote { border-left:4px solid var(--steel); margin:16px 0; padding:0 0 0 16px; color:var(--mist); }
ul,ol { margin:16px 0; padding-left:24px; }
li { margin:8px 0; }
.tabla { overflow-x:auto; margin:24px 0; }
table { border-collapse:collapse; width:100%; font-size:14px; }
th,td { border:1px solid var(--steel); padding:8px 12px; text-align:left; vertical-align:top; }
th { background:var(--ink2); font-family:var(--pixel); font-size:12px; font-weight:400; color:var(--white); text-transform:uppercase; }
.intro { color:var(--mist); margin-bottom:40px; }
.lista { list-style:none; margin:0; padding:0; }
.lista li { margin:0 0 16px; }
.lista a { display:block; background:var(--ink); border:2px solid var(--ink3); padding:16px 20px; text-decoration:none; }
.lista a:hover { border-color:var(--cyan); background:var(--ink2); }
.lista .t { font-family:var(--pixel); font-size:15px; color:var(--cyan); display:block; margin-bottom:8px; }
.lista .d { color:var(--fog); display:block; }
.lista .f { color:var(--slate); font-size:13px; display:block; margin-top:8px; }
`;

const pagina = (titulo, contenido, nav) => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo}</title>
${FONT_LINK}
<style>${CSS}</style>
</head>
<body>
<div class="marco">
<nav>${nav}</nav>
${contenido}
</div>
</body>
</html>
`;

/* ---------- build ---------- */

const archivos = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort();
if (!archivos.length) throw new Error(`No hay documentos .md en ${dir}`);

const entradas = archivos.map((f) => {
  const md = readFileSync(join(dir, f), 'utf8');
  const { titulo, desc } = resumen(md, f.replace(/\.md$/, ''));
  const salida = f.replace(/\.md$/, '.html');

  writeFileSync(
    join(dir, salida),
    pagina(
      `${titulo} — AGENTIC CEO`,
      render(md),
      '<a href="../index.html">← el juego</a><span class="sep">/</span><a href="index.html">docs</a>' +
        `<span class="sep">/</span><a href="${f}">ver en markdown</a>`,
    ),
    'utf8',
  );

  return { f, salida, titulo, desc };
});

const lista =
  '<ul class="lista">' +
  entradas
    .map(
      (e) =>
        `<li><a href="${e.salida}"><span class="t">${esc(e.titulo)}</span>` +
        `<span class="d">${esc(e.desc)}</span><span class="f">${e.f}</span></a></li>`,
    )
    .join('') +
  '</ul>';

writeFileSync(
  join(dir, 'index.html'),
  pagina(
    'Documentación — AGENTIC CEO',
    '<h1>Documentación</h1>\n<p class="intro">Cómo está pensado el simulador y cómo se conecta con Etendo Go.</p>\n' + lista,
    '<a href="../index.html">← el juego</a><span class="sep">/</span><a href="../README.md">readme</a>',
  ),
  'utf8',
);

console.log(`${dir}/index.html  (${entradas.length} documentos)`);
for (const e of entradas) console.log(`  ${e.salida.padEnd(20)} ${e.titulo}`);
