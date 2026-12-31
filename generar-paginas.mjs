/* =====================================================================
   PANORAMA 593 · Creador de páginas
   GitHub ejecuta este archivo solo, cada vez que publicas algo.
   No tienes que abrirlo ni tocarlo.

   Qué hace: copia la web a una carpeta temporal y le agrega
     noticias/titular/index.html   una página por noticia, con su título,
                                   resumen, foto y texto (lo que lee Google)
     noticias/index.html           la lista de todas las noticias
     acciones/slu/index.html       una página por acción, con precio y datos
     mercados/, economia/, ...     una página por sección del menú
     economia/noticias/, .../2/    todas las noticias de cada sección, por páginas
     quienes-somos/index.html      la página "Quiénes somos", si ya la publicaste
     sitemap.xml y robots.txt      el mapa del sitio para los buscadores
     404.html                      aviso cuando un enlace no existe
   No cambia ningún archivo del repositorio.

   Uso:  node generar-paginas.mjs  carpeta-de-la-web  carpeta-de-salida
   ===================================================================== */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createHash } from "node:crypto";

const SITIO = "https://panorama593.com";
const ORIGEN = path.resolve(process.argv[2] || ".");
const SALIDA = path.resolve(process.argv[3] || "_sitio");
const NO_COPIAR = new Set(["generar-paginas.mjs", "node_modules", "CNAME"]);

/* ---------- 1. Copiar la web tal como está ---------- */
fs.rmSync(SALIDA, { recursive: true, force: true });
fs.mkdirSync(SALIDA, { recursive: true });
for (const nombre of fs.readdirSync(ORIGEN)) {
  const ruta = path.join(ORIGEN, nombre);
  if (nombre.startsWith(".") || NO_COPIAR.has(nombre) || ruta === SALIDA) continue;
  fs.cpSync(ruta, path.join(SALIDA, nombre), { recursive: true });
}
const escribir = (ruta, texto) => {
  const destino = path.join(SALIDA, ruta);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, texto);
};

// Agrega la versión a graficos.js, graficos.css, historial.js y ordenes.js (?v=...), para que el navegador de los
// lectores no use una copia vieja guardada cuando esos archivos cambian.
const conVersion = html => html.replace(/((?:src|href)="(?:\.\.\/)?)(graficos\.(?:js|css)|(?:historial|ordenes)\.js)"/g, (todo, antes, archivo) => {
  const ruta = path.join(ORIGEN, archivo);
  return fs.existsSync(ruta) ? `${antes}${archivo}?v=${createHash("sha1").update(fs.readFileSync(ruta)).digest("hex").slice(0, 8)}"` : todo;
});
const plantilla = conVersion(fs.readFileSync(path.join(ORIGEN, "index.html"), "utf8"));
const redactar = path.join(SALIDA, "redactar", "index.html");
if (fs.existsSync(redactar)) fs.writeFileSync(redactar, conVersion(fs.readFileSync(redactar, "utf8")));
if (!plantilla.includes("window.PAGINA")) {
  // index.html antiguo: no sabe usar las páginas nuevas. La web sale como antes.
  console.log("::warning::index.html es una versión antigua: se publicó la web sin páginas por noticia.");
  process.exit(0);
}

/* ---------- 2. Leer los ajustes y las noticias ---------- */
// PARTE 1 (window.DIARIO) y PARTE 2 (window.NOTAS) de index.html
const ventana = {};
for (const [, codigo] of plantilla.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if (/^\s*window\.(DIARIO|NOTAS)\s*=/.test(codigo)) vm.runInNewContext(codigo, { window: ventana });
const NOMBRE = ventana.DIARIO?.nombre || "PANORAMA 593";
const SECS = ventana.DIARIO?.secciones || ["Portada", "Mercados", "Economía"];

// Lee un archivo de datos. Si está mal escrito, se detiene y la web queda como estaba.
function leerDatos(nombre, obligatorio) {
  const ruta = path.join(ORIGEN, nombre);
  if (!obligatorio && !fs.existsSync(ruta)) return null;
  try { return JSON.parse(fs.readFileSync(ruta, "utf8").replace(/^\uFEFF/, "")); }
  catch (e) {
    console.log(`::error::${nombre} tiene un error y no se publicó el cambio (la web sigue como estaba): ${e.message}`);
    process.exit(1);
  }
}
let lista = leerDatos("noticias.json", true);
const vector = leerDatos("vector.json"), cotizaciones = leerDatos("cotizaciones.json"), historico = leerDatos("historico.json");
const quienes = leerDatos("quienes-somos.json"), hayQuienes = !!String(quienes?.presentacion || "").trim();
const PERSONAS = hayQuienes ? (quienes.personas || []).filter(p => p?.nombre?.trim()) : [];
lista = (Array.isArray(lista) ? lista : []).concat(ventana.NOTAS || []);

// Las mismas reglas que index.html (5.2 y 5.5)
const slug = t => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const seccionDe = x => SECS.find(z => slug(z) === slug(x || "") && z !== "Portada")
  || SECS.find(z => z !== "Portada" && z !== "Mercados") || "Economía";
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

const NOTICIAS = lista.filter(n => n && n.titulo).map(n => ({
  id: slug(n.titulo), s: seccionDe(n.seccion), t: String(n.titulo).trim(), d: String(n.entradilla || "").trim(),
  a: n.autor || "Redacción", f: /^\d{4}-\d{2}-\d{2}$/.test(n.fecha || "") ? n.fecha : hoy,
  b: String(n.texto || "").trim(), i: String(n.imagen || "").trim(), p: String(n.pie || "").trim(),
  im: Array.isArray(n.imagenes) ? n.imagenes : [], gr: Array.isArray(n.graficos) ? n.graficos : [], tb: Array.isArray(n.tablas) ? n.tablas : []
})).sort((x, y) => x.f < y.f ? 1 : x.f > y.f ? -1 : 0);
const usados = new Set();
for (const n of [...NOTICIAS].reverse()) {
  const base = n.id || "nota";
  let id = base;
  for (let i = 1; usados.has(id); i++) id = base + "-" + n.f + (i > 1 ? "-" + i : "");
  usados.add(id);
  n.id = id;
}

/* ---------- 3. Convertir el texto de cada noticia en HTML ---------- */
const fecha = (f, opciones) => new Date(f + "T12:00:00Z").toLocaleDateString("es-EC", { timeZone: "UTC", ...opciones });
const fechaLarga = f => fecha(f, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fechaCorta = f => fecha(f, { day: "numeric", month: "long" });

// Copia de textoAHtml (index.html, 5.8)
function textoAHtml(texto) {
  const enLinea = G593?.enLinea || (t => esc(t).replace(/\[([^\[\]]+)\]\([^\s()]+\)/g, "$1").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"));
  let html = "";
  for (const bloque of texto.split(/\n\s*\n/)) {
    let abierta = null, parrafo = [];
    const cerrarParrafo = () => { if (parrafo.length) { html += `<p>${parrafo.map(enLinea).join("<br>")}</p>`; parrafo = []; } };
    const cerrarLista = () => { if (abierta) { html += `</${abierta}>`; abierta = null; } };
    for (let linea of bloque.split("\n")) {
      linea = linea.trim();
      if (!linea) continue;
      const vineta = linea.match(/^(?:[-•]|\*(?!\*))\s*(.+)/), numero = linea.match(/^\d+[.)]\s+(.*)/);
      if (linea.startsWith("### ")) { cerrarParrafo(); cerrarLista(); html += `<h3>${enLinea(linea.slice(4))}</h3>`; }
      else if (vineta || numero) {
        const tipo = vineta ? "ul" : "ol";
        cerrarParrafo();
        if (abierta !== tipo) { cerrarLista(); html += `<${tipo}>`; abierta = tipo; }
        html += `<li>${enLinea((vineta || numero)[1])}</li>`;
      } else { cerrarLista(); parrafo.push(linea); }
    }
    cerrarParrafo(); cerrarLista();
  }
  return html;
}

// graficos.js arma las fotos, tablas y gráficos. Aquí no hay navegador, así que se le
// da uno "de mentira"; si algo falla, la página sale solo con el texto.
let G593 = null;
try {
  const nada = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => "" : k === Symbol.iterator ? function* () {} : nada, apply: () => nada, construct: () => nada, set: () => true });
  const w = { matchMedia: () => nada, addEventListener() {}, navigator: { language: "es-EC" } };
  w.window = w;
  vm.runInNewContext(fs.readFileSync(path.join(ORIGEN, "graficos.js"), "utf8"),
    Object.assign(w, { document: nada, getComputedStyle: () => nada, MutationObserver: nada, ResizeObserver: nada, IntersectionObserver: nada, console, Intl, setTimeout() {}, requestAnimationFrame() {} }));
  G593 = w.G593;
} catch (e) { console.log("::warning::graficos.js no se pudo leer; las páginas salen solo con texto: " + e.message); }

function cuerpo(n) {
  try { if (G593) return G593.cuerpoHtml(n.b, n.im, n.gr, textoAHtml, n.tb); }
  catch (e) { console.log(`::warning::"${n.t}": sale sin tablas ni gráficos para Google: ${e.message}`); }
  return textoAHtml(n.b.replace(/^\s*\[\[.*\]\]\s*$/gm, ""));
}

/* ---------- 4. Armar cada página a partir de index.html ---------- */
const absoluta = src => /^https?:/.test(src) ? src : SITIO + "/" + src.replace(/^\//, "");
const comoJson = o => JSON.stringify(o).replace(/</g, "\\u003c");

function pagina({ info, titulo, descripcion, url, imagen, tipo = "website", indexar = true, extra = "", datos, contenido }) {
  if (hayQuienes) info = { ...info, quienes: true };          // muestra el enlace del pie de página
  const sub = info.tipo !== "inicio";
  // Los enlaces antiguos (#nota-...) saltan a la página nueva antes de dibujar nada
  const salto = sub ? "" : `var m=location.hash.match(/^#nota-([a-z0-9-]+)/);if(m)location.replace("/noticias/"+m[1]+"/");m=location.hash.match(/^#accion-([A-Za-z0-9-]+)/);if(m)location.replace("/acciones/"+m[1].toLowerCase()+"/");if(location.hash==="#archivo")location.replace("/noticias/");`;
  const cabeza = `<base href="/">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
<link rel="canonical" href="${esc(url)}">
<meta name="robots" content="${indexar ? "max-image-preview:large" : "noindex"}">
<meta property="og:type" content="${tipo}">
<meta property="og:site_name" content="${esc(NOMBRE)}">
<meta property="og:locale" content="es_EC">
<meta property="og:title" content="${esc(info.tipo === "nota" ? titulo.replace(` | ${NOMBRE}`, "") : titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(imagen)}">
<meta name="twitter:card" content="summary_large_image">
${extra}<script type="application/ld+json">${comoJson(datos)}</script>
<script>window.PAGINA=${comoJson(info)};${salto}</script>
`;
  let html = plantilla
    .replace(/<title>[\s\S]*?<\/title>\s*/, "")
    .replace(/<meta (?:name="(?:description|robots|twitter:[^"]*)"|property="og:[^"]*")[^>]*>\s*/g, "")
    .replace(/<meta name="viewport"[^>]*>\s*/, m => m + cabeza);
  if (sub) html = html
    .replace(/<h1 class="mast-logo">([\s\S]*?)<\/h1>/, (_, logo) => `<div class="mast-logo"><a href="/">${logo}</a></div>`)
    .replace(/(<div class="wrap" id="view">)(<\/div>)/, (_, a, b) => a + contenido + b);
  return html;
}

const editor = { "@type": "Organization", name: NOMBRE, url: SITIO + "/", logo: { "@type": "ImageObject", url: SITIO + "/img/icono-512.png" } };
const urlDe = n => `${SITIO}/noticias/${n.id}/`;
const similares = n => NOTICIAS.filter(x => x !== n).sort((x, y) => (y.s === n.s) - (x.s === n.s)).slice(0, 6);

/* ---------- 5. Una página por acción, fondo o fideicomiso ----------
   Datos: vector.json, cotizaciones.json (destacadas) e historico.json, los mismos
   que actualizas en /actualizar. El precio de cada página cambia con cada carga. */
const esFecha = f => /^\d{4}-\d{2}-\d{2}$/.test(f || "");
const usd = (x, dec = 2) => "$" + Number(x).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const precio = x => x == null ? "—" : usd(x, x < 10 ? 4 : 2).replace(/(\.\d\d)0+$/, "$1");
const porcentaje = x => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(2) + "%";
const fechaTexto = f => fecha(f, { day: "numeric", month: "long", year: "numeric" });

const titulos = new Map();
for (const [grupo, filas] of [["accion", vector?.acciones], ["fondo", vector?.fondos]])
  for (const t of filas || []) if (t?.codigo) titulos.set(String(t.codigo).trim(), { codigo: String(t.codigo).trim(), grupo, t });
for (const c of cotizaciones?.acciones || []) if (c?.codigo) {
  const codigo = String(c.codigo).trim();
  titulos.set(codigo, { codigo, grupo: "accion", ...titulos.get(codigo), c });
}

const ACCIONES = [];
for (const { codigo, grupo, t, c } of titulos.values()) {
  const id = slug(codigo);
  if (!id || ACCIONES.some(x => x.id === id)) continue;
  const nombre = String(c?.empresa || t?.emisor || codigo).trim();
  const cierre = c ? Number(c.cierre) || null : t.cierre ?? null, anterior = c ? Number(c.anterior) || null : t.anterior ?? null;
  const f = [c ? cotizaciones.fecha : vector.fecha, vector?.fecha].find(esFecha) || hoy;
  const cambio = cierre != null && anterior ? (cierre - anterior) / anterior * 100 : null;
  const precios = (historico?.dias || []).map(d => d.p?.[codigo]?.[0]).filter(x => x != null);
  const ruedas = t ? (t.ruedasUIO || 0) + (t.ruedasGYE || 0) : null;
  const que = grupo === "accion" ? "La acción de " : "El título ";
  const resumen = [
    cierre != null ? `${que}${nombre} (${codigo}) tiene un precio de cierre de ${precio(cierre)} al ${fechaTexto(f)}${cambio == null ? "" : cambio === 0 ? ", sin variación frente al dato anterior" : `, ${porcentaje(cambio)} frente al dato anterior`}.`
      : `${que}${nombre} (${codigo}) no registra precio de cierre en el vector de las bolsas de Quito y Guayaquil al ${fechaTexto(f)}.`,
    t?.vpp ? `Su valor patrimonial proporcional (VPP) es de ${precio(t.vpp)}.` : "",
    ruedas ? `Se negoció en ${ruedas} ${ruedas === 1 ? "rueda" : "ruedas"} en el trimestre, sumando Quito y Guayaquil.` : ""
  ].filter(Boolean).join(" ");
  ACCIONES.push({ id, codigo, c, nombre, grupo, t, cierre, cambio, precios, ruedas, f, resumen,
    conDatos: cierre != null || !!t?.vpp || !!ruedas || precios.length > 0 });
}

const urlAccion = x => `${SITIO}/acciones/${x.id}/`;
for (const x of ACCIONES) {
  const dato = (n, v, nota = "") => `<div class="kpi"><span>${n}</span><b class="num">${esc(v)}</b>${nota ? `<small>${esc(nota)}</small>` : ""}</div>`;
  const titulo = `${x.nombre} (${x.codigo}): precio ${x.grupo === "accion" ? "de la acción" : "del título"} en la bolsa de Ecuador | ${NOMBRE}`;
  escribir(`acciones/${x.id}/index.html`, pagina({
    info: { tipo: "accion", codigo: x.codigo, resumen: x.resumen }, titulo, descripcion: x.resumen, url: urlAccion(x),
    imagen: SITIO + "/img/compartir.png", indexar: x.conDatos,
    datos: { "@context": "https://schema.org", "@type": "WebPage", name: titulo.replace(` | ${NOMBRE}`, ""), description: x.resumen, url: urlAccion(x), dateModified: x.f, inLanguage: "es-EC", publisher: editor,
      breadcrumb: { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Mercados", item: SITIO + "/mercados/" }, { "@type": "ListItem", position: 2, name: x.nombre, item: urlAccion(x) }] } },
    contenido: `<article class="nota"><div class="nh"><h2><a href="/mercados/">Mercados</a></h2></div>
<p class="sk">${esc(x.t?.tipo || "Acción")} · código ${esc(x.codigo)}</p>
<h1 class="nt">${esc(x.nombre)}</h1>
<p class="nd">${esc(x.resumen)}</p>
<p class="by">Datos al ${esc(fechaLarga(x.f))}. Fuente: vector de precios de las bolsas de valores de Quito y Guayaquil.</p>
<div class="kpis">${dato("Último cierre", precio(x.cierre), fechaCorta(x.f))}${dato("Variación", x.cambio == null ? "—" : porcentaje(x.cambio), "frente al dato anterior")}${
  x.precios.length ? dato("Máximo", precio(Math.max(...x.precios)), "del historial") + dato("Mínimo", precio(Math.min(...x.precios)), "del historial") : ""}${
  x.t ? dato("VPP", precio(x.t.vpp), "valor en libros por título") + dato("Ruedas en el trimestre", String(x.ruedas), `Quito ${x.t.ruedasUIO || 0} · Guayaquil ${x.t.ruedasGYE || 0}`) + dato("Valor nominal", precio(x.t.nominal), x.t.tipo) : ""}</div>
<p class="note">Información referencial con fines informativos. No es una recomendación de compra o venta.</p>
<p><a href="/mercados/">Ver todas las acciones</a></p></article>`
  }));
}

/* ---------- 6. Una página por sección: /mercados/, /economia/, ... ---------- */
// Texto con el que cada sección sale en Google. Si agregas una sección en la PARTE 1
// de index.html y no está aquí, se usa un texto general.
const TEXTOS = {
  "mercados": ["Mercados: acciones y bolsa de valores de Ecuador", "Precios de las acciones en las bolsas de Quito y Guayaquil, ECUINDEX, montos negociados y hechos relevantes del mercado de valores de Ecuador."],
  "economia": ["Economía de Ecuador: noticias y análisis", "Noticias de la economía de Ecuador: inflación, empleo, comercio exterior, combustibles y crecimiento."],
  "empresas": ["Empresas de Ecuador: noticias y negocios", "Noticias de empresas en Ecuador: ventas, inversiones, adquisiciones y negocios."],
  "banca": ["Banca de Ecuador: noticias y resultados", "Noticias de la banca en Ecuador: depósitos, créditos y resultados de los bancos."],
  "finanzas-personales": ["Finanzas personales: ahorro e inversión en Ecuador", "Guías sencillas de finanzas personales para Ecuador: ahorro, inversión y cómo entender la bolsa."],
  "internacional": ["Internacional: noticias económicas del mundo", "Noticias económicas internacionales y su efecto en Ecuador."],
  "opinion": ["Opinión: análisis de economía y finanzas", "Columnas y análisis sobre economía, empresas y finanzas de Ecuador."]
};
// Cuántas noticias van en la sección y en cada página de la lista: se leen de index.html (5.10)
const numero = (nombre, plan) => Number(plantilla.match(new RegExp(`const ${nombre} = (\\d+)`))?.[1]) || plan;
const enSeccion = x => x.esMercados ? numero("NOTAS_EN_MERCADOS", 3) : numero("NOTAS_EN_SECCION", 6), POR_PAGINA = numero("NOTAS_POR_PAGINA", 8);
const deSeccion = s => slug(s) === "internacional" ? "internacionales" : "de " + s.toLowerCase();
const LISTAS = [];                                                     // para el mapa del sitio
const SECCIONES = SECS.filter(s => s !== "Portada" && slug(s)).map(s => {
  const notas = NOTICIAS.filter(n => n.s === s), esMercados = slug(s) === "mercados";
  return { s, id: slug(s), url: `${SITIO}/${slug(s)}/`, notas, esMercados, conDatos: notas.length > 0 || (esMercados && ACCIONES.length > 0) };
});
for (const x of SECCIONES) {
  if (fs.existsSync(path.join(SALIDA, x.id))) {
    console.log(`::error::La sección "${x.s}" necesita la dirección /${x.id}/, que ya usa una carpeta de la web. Cámbiale el nombre a la sección.`);
    process.exit(1);
  }
  const [titulo, descripcion] = TEXTOS[x.id] || [`${x.s}: noticias de Ecuador`, `Noticias de ${x.s} en ${NOMBRE}, diario de economía y mercados del Ecuador.`];
  const f = [x.notas[0]?.f, x.esMercados ? vector?.fecha : ""].filter(esFecha).sort().pop();
  Object.assign(x, { f });
  escribir(`${x.id}/index.html`, pagina({
    info: { tipo: "seccion", seccion: x.s }, titulo: `${titulo} | ${NOMBRE}`, descripcion, url: x.url, imagen: SITIO + "/img/compartir.png", indexar: x.conDatos,
    datos: { "@context": "https://schema.org", "@type": "CollectionPage", name: titulo, description: descripcion, url: x.url, inLanguage: "es-EC", publisher: editor },
    contenido: `<div class="blkh"><h2>${esc(x.s)}</h2></div><div class="grid seis">${x.notas.slice(0, enSeccion(x)).map(n =>
      `<a class="card" href="/noticias/${n.id}/"><div><span class="kick">${esc(n.s)}</span> <span class="by">· ${esc(n.a)} · ${esc(fechaCorta(n.f))}</span></div><h3>${esc(n.t)}</h3><p>${esc(n.d)}</p></a>`).join("")}</div>${
      x.notas.length ? `<div class="masn"><a class="btn" href="/${x.id}/noticias/">${x.esMercados ? "Consultar más" : "Más"} noticias ${esc(deSeccion(x.s))} →</a></div>` : ""}${
      x.esMercados ? `<h2>Acciones, fondos y fideicomisos</h2><ul>${ACCIONES.map(a => `<li><a href="/acciones/${a.id}/">${esc(a.nombre)} (${esc(a.codigo)})</a>: ${esc(precio(a.cierre))}</li>`).join("")}</ul>` : ""}`
  }));

  // Todas las noticias de la sección: /economia/noticias/, /economia/noticias/2/, ...
  if (!x.notas.length) continue;
  const total = Math.ceil(x.notas.length / POR_PAGINA), rutaPagina = n => `/${x.id}/noticias/${n > 1 ? n + "/" : ""}`;
  for (let n = 1; n <= total; n++) {
    const url = SITIO + rutaPagina(n), nombre = `Noticias ${deSeccion(x.s)}${n > 1 ? `, página ${n}` : ""}`;
    const notas = x.notas.slice((n - 1) * POR_PAGINA, n * POR_PAGINA);
    const texto = `Todas las noticias ${deSeccion(x.s)} publicadas en ${NOMBRE}, de la más reciente a la más antigua${n > 1 ? ` (página ${n} de ${total})` : ""}.`;
    LISTAS.push([url, notas[0].f]);
    escribir(`${rutaPagina(n).slice(1)}index.html`, pagina({
      info: { tipo: "lista", seccion: x.s, n }, titulo: `${nombre} | ${NOMBRE}`, descripcion: texto, url, imagen: SITIO + "/img/compartir.png",
      datos: { "@context": "https://schema.org", "@type": "CollectionPage", name: nombre, description: texto, url, inLanguage: "es-EC", publisher: editor },
      contenido: `<a class="volver" href="/${x.id}/">← Volver a ${esc(x.s)}</a><div class="blkh"><h2>Todas las noticias ${esc(deSeccion(x.s))}</h2></div><ul class="arcl">${notas.map(a =>
        `<li><a href="/noticias/${a.id}/"><span class="fe">${esc(fechaCorta(a.f))}</span><div><h3>${esc(a.t)}</h3><p>${esc(a.d)}</p></div></a></li>`).join("")}</ul><p>${
        Array.from({ length: total }, (_, i) => `<a href="${rutaPagina(i + 1)}">Página ${i + 1}</a>`).join(" · ")}</p>`
    }));
  }
}
// /acciones/ (sin código) lleva a la sección Mercados, que tiene la lista completa
if (ACCIONES.length) escribir("acciones/index.html", `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Acciones de la bolsa de Ecuador | ${esc(NOMBRE)}</title>
<link rel="canonical" href="${SITIO}/mercados/"><meta http-equiv="refresh" content="0; url=/mercados/"></head>
<body><p><a href="/mercados/">Ver las acciones en Mercados</a></p></body></html>
`);

/* ---------- 7. Una página por noticia ---------- */
// Empresas de la bolsa que se nombran en una noticia: [["Banco Bolivariano", "/acciones/bld/"]]
const plano = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const EMPRESAS = new Map();
for (const x of [...ACCIONES].filter(x => x.grupo === "accion").sort((a, b) => !!b.c - !!a.c || (b.cierre > 0) - (a.cierre > 0))) {
  for (const nombre of [x.nombre, x.t?.emisor || ""]) {
    const corto = plano(nombre).replace(/\s*-\s*(preferidas|cert).*$/, "").replace(/\s+vn [\d.]+$/, "").replace(/[\s.]*(\b(s\.? ?a|c\.? ?a|cn s\.a|bbpc s\.a)\.?)$/, "").trim();
    if (corto.length > 4 && !EMPRESAS.has(corto)) EMPRESAS.set(corto, x);
  }
}
function empresasDe(texto) {
  const limpio = [...texto].map(c => plano(c).slice(0, 1) || c).join(""), pares = [], ya = new Set();
  if (limpio.length !== texto.length) return [];                       // por si hay símbolos raros
  for (const [corto, x] of EMPRESAS) {
    // Nombre completo, y sin número detrás ("Banco Pichincha 5" es una titularización, no el banco)
    const m = limpio.match(new RegExp("(?<![a-z0-9])" + corto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![a-z0-9]| \\d)"));
    if (m && !ya.has(x.id)) { ya.add(x.id); pares.push([texto.slice(m.index, m.index + corto.length), `/acciones/${x.id}/`]); }
  }
  return pares;
}

for (const n of NOTICIAS) {
  const imagen = n.i ? absoluta(n.i) : n.im[0]?.src ? absoluta(n.im[0].src) : SITIO + "/img/compartir.png";
  const empresas = empresasDe(n.b);
  const minutos = Math.max(1, Math.round(n.b.split(/\s+/).length / 200));
  const descripcion = n.d || n.b.replace(/\[\[.*?\]\]|[#*]/g, "").replace(/\[([^\[\]]+)\]\([^\s()]+\)/g, "$1").replace(/\s+/g, " ").trim().slice(0, 160);
  escribir(`noticias/${n.id}/index.html`, pagina({
    info: { tipo: "nota", id: n.id, ...(empresas.length ? { empresas } : {}) }, titulo: `${n.t} | ${NOMBRE}`, descripcion, url: urlDe(n), imagen, tipo: "article",
    extra: `<meta property="article:published_time" content="${n.f}">\n<meta property="article:section" content="${esc(n.s)}">\n`,
    datos: {
      "@context": "https://schema.org", "@type": "NewsArticle", headline: n.t, description: descripcion, image: [imagen],
      datePublished: n.f, articleSection: n.s, inLanguage: "es-EC", mainEntityOfPage: urlDe(n),
      author: slug(n.a) === "redaccion" ? { "@type": "Organization", name: NOMBRE, url: SITIO + "/" } : { "@type": "Person", name: n.a, ...(PERSONAS.some(p => plano(p.nombre).trim() === plano(n.a).trim()) ? { url: SITIO + "/quienes-somos/" } : {}) },
      publisher: editor
    },
    contenido: `<article class="nota"><div class="nh"><h2><a href="/${slug(n.s)}/">${esc(n.s)}</a></h2></div><div class="ng"><div>
<p class="sk">${esc(n.s)}</p>
<h1 class="nt">${esc(n.t)}</h1>
<p class="nd">${esc(n.d)}</p>
<p class="by">Por ${esc(n.a)} · ${esc(fechaLarga(n.f))} · ${minutos} min de lectura</p>
${n.i ? `<figure class="fig-nota"><img src="${esc(n.i)}" alt="${esc(n.p || n.t)}">${n.p ? `<figcaption>${esc(n.p)}</figcaption>` : ""}</figure>` : ""}
<div class="nb">${G593?.enlazar ? G593.enlazar(cuerpo(n), empresas) : cuerpo(n)}</div>
<div class="rel"><h4>Más noticias</h4><ul>${similares(n).map(x => `<li><a href="/noticias/${x.id}/">${esc(x.t)}</a></li>`).join("")}</ul></div>
</div></div></article>`
  }));
}

/* ---------- 8. Quiénes somos (quienes-somos.json, se escribe en /redactar) ---------- */
if (hayQuienes) {
  const url = SITIO + "/quienes-somos/";
  const descripcion = String(quienes.presentacion).trim().split(/\n\s*\n/)[0].replace(/\*\*|^### /g, "").replace(/\[([^\[\]]+)\]\([^\s()]+\)/g, "$1").replace(/\s+/g, " ").trim();
  escribir("quienes-somos/index.html", pagina({
    info: { tipo: "texto" }, titulo: `Quiénes somos | ${NOMBRE}`, descripcion, url, imagen: SITIO + "/img/compartir.png",
    datos: { "@context": "https://schema.org", "@type": "AboutPage", name: "Quiénes somos", description: descripcion, url, inLanguage: "es-EC",
      mainEntity: { ...editor, "@type": "NewsMediaOrganization", email: ventana.DIARIO?.correo, sameAs: Object.values(ventana.DIARIO?.redes || {}).filter(Boolean),
        employee: PERSONAS.map(p => ({ "@type": "Person", name: p.nombre.trim(), jobTitle: p.cargo || undefined, image: p.foto ? absoluta(p.foto) : undefined, sameAs: p.enlace || undefined })) } },
    contenido: `<article class="nota"><h1 class="nt">Quiénes somos</h1><div class="nb" style="margin-top:22px">${G593?.quienesHtml ? G593.quienesHtml(quienes, textoAHtml) : textoAHtml(`${quienes.presentacion}\n\n${quienes.texto || ""}`)}</div></article>`
  }));
}

/* ---------- 9. Portada, lista de noticias, mapa del sitio y página 404 ---------- */
const lema = plantilla.match(/<meta name="description" content="([^"]*)"/)?.[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&") || NOMBRE;
const compartir = SITIO + "/img/compartir.png";
escribir("index.html", pagina({
  info: { tipo: "inicio" }, titulo: `${NOMBRE} · Economía y mercados del Ecuador`, descripcion: lema, url: SITIO + "/", imagen: compartir,
  datos: { "@context": "https://schema.org", "@type": "WebSite", name: NOMBRE, url: SITIO + "/", inLanguage: "es-EC", publisher: editor }
}));
escribir("noticias/index.html", pagina({
  info: { tipo: "archivo" }, titulo: `Archivo de noticias | ${NOMBRE}`, descripcion: `Todas las noticias de economía, mercados y finanzas del Ecuador publicadas en ${NOMBRE}.`,
  url: SITIO + "/noticias/", imagen: compartir,
  datos: { "@context": "https://schema.org", "@type": "CollectionPage", name: "Archivo de noticias", url: SITIO + "/noticias/", inLanguage: "es-EC", publisher: editor },
  contenido: `<div class="blkh"><h2>Archivo de noticias</h2></div><ul class="arcl">${NOTICIAS.map(n =>
    `<li><a href="/noticias/${n.id}/"><span class="fe">${esc(fechaCorta(n.f))}</span><div><span class="kick">${esc(n.s)}</span><h3>${esc(n.t)}</h3><p>${esc(n.d)}</p></div></a></li>`).join("")}</ul>`
}));

const direccion = (url, f) => `  <url><loc>${esc(url)}</loc>${f ? `<lastmod>${f}</lastmod>` : ""}</url>`;
escribir("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[direccion(SITIO + "/"), direccion(SITIO + "/noticias/"), ...(hayQuienes ? [direccion(SITIO + "/quienes-somos/")] : []), ...SECCIONES.filter(x => x.conDatos).map(x => direccion(x.url, x.f)), ...LISTAS.map(([url, f]) => direccion(url, f)),
  ...NOTICIAS.map(n => direccion(urlDe(n), n.f)), ...ACCIONES.filter(x => x.conDatos).map(x => direccion(urlAccion(x), x.f))].join("\n")}
</urlset>
`);
if (!fs.existsSync(path.join(ORIGEN, "robots.txt"))) escribir("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITIO}/sitemap.xml\n`);

if (!fs.existsSync(path.join(ORIGEN, "404.html"))) escribir("404.html", `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Página no encontrada | ${esc(NOMBRE)}</title><meta name="robots" content="noindex">
<link rel="icon" type="image/png" href="/img/favicon.png">
<style>body{font:17px/1.6 system-ui,sans-serif;max-width:640px;margin:0 auto;padding:48px 20px;color:#1b2430;background:#fff}img{width:200px;height:auto}h1{font-size:26px;line-height:1.2}a{color:#1478b8}li{margin:8px 0}</style></head>
<body><a href="/"><img src="/img/logo.png" alt="${esc(NOMBRE)}"></a>
<h1>No encontramos esta página</h1>
<p>Puede que el titular de la noticia haya cambiado.</p>
<div id="s" hidden><p>¿Buscabas una de estas?</p><ul id="l"></ul></div>
<p><a href="/noticias/">Ver todas las noticias</a> · <a href="/mercados/">Mercados</a> · <a href="/">Ir a la portada</a></p>
<script>
// Sugiere las noticias cuyo enlace se parece más al que se escribió
var N=${comoJson(NOTICIAS.map(n => [n.id, n.t]))};
var p=location.pathname.toLowerCase().split(/[^a-z0-9]+/).filter(function(w){return w.length>3&&w!=="noticias"});
N.map(function(n){var q=n[0].split("-");return [p.filter(function(w){return q.indexOf(w)>=0}).length,n]})
.filter(function(x){return x[0]>=Math.max(2,p.length/3)}).sort(function(a,b){return b[0]-a[0]}).slice(0,3)
.forEach(function(x){var a=document.createElement("a"),i=document.createElement("li");a.href="/noticias/"+x[1][0]+"/";a.textContent=x[1][1];i.appendChild(a);document.getElementById("l").appendChild(i);document.getElementById("s").hidden=false});
</script></body></html>
`);

console.log(`Listo: ${NOTICIAS.length} noticias, ${ACCIONES.length} acciones con página propia, ${SECCIONES.length} secciones y el mapa del sitio.`);
