/* =====================================================================
   graficos.js · FOTOS Y GRÁFICOS DENTRO DE LAS NOTICIAS (PANORAMA 593)

   Lo usan la web (index.html) y el editor (redactar/index.html).
   Todo queda guardado en window.G593, para usarlo desde esas páginas.

   CÓMO SE GUARDA UNA NOTICIA CON FOTOS Y GRÁFICOS (en noticias.json):
     "texto": "Primer párrafo...\n\n[[imagen 1]]\n\nOtro párrafo...\n\n[[grafico 1]]"
     "imagenes": [ { "src": "/img/foto.jpg", "alt": "Qué se ve", "pie": "Pie de foto" } ]
     "graficos": [ { "tipo": "barras", "titulo": "...", "etiquetas": [...], "series": [...] } ]
     "tablas":   [ { "titulo": "...", "fuente": "...", "filas": "Empresa | Ventas\nPDN | 18.575.517" } ]
   Cada marca [[imagen N]], [[grafico N]] o [[tabla N]], sola en su línea, pone
   ese elemento justo ahí. Las noticias sin marcas se ven igual que siempre.

   TABLAS: "filas" es texto. Cada línea es una fila y las columnas se separan
   con | (la primera fila son los títulos). Otros campos opcionales:
     "subtitulo", "nota" (va junto a la fuente), "alinear": "izq,der,der"
     (auto si se deja vacío: los números van a la derecha), "resaltar": "3"
     (números de fila a destacar, separados por coma), "encabezado": false
     (la primera fila NO son títulos), "nombres": false (la primera columna
     NO son nombres de fila).
     Diseño (opcional): "estilo": clasica | rayas | bordes | color | minimal,
     "color": "#1478b8" (color de acento), "tamano": compacta | normal | grande,
     "total": true (la última fila es un total), "columna": 3 (columna destacada,
     desde 1), "signos": true (negativos en rojo y cifras con + en verde).

   GRÁFICOS, campos opcionales nuevos:
     "proyeccion": "Ene 2027"  desde esa etiqueta, las líneas van punteadas
                               sobre una franja de otro color ("Escenario").
     "spread": [2, 3]          muestra la diferencia entre dos series (posición
                               desde 0) en cifras, en el tooltip, en la pestaña
                               Datos y como franja sombreada entre las líneas.
     "spreadNombre": "..."     nombre del spread (si no, "Serie A − Serie B").
     series[].discontinua: true  esa serie siempre se dibuja punteada.

   PARTES
     G-A  Colores y formato de números (estilo Ecuador: 1.234,5 · US$)
     G-B  Tipos de gráfico
     G-C  Configuración de Chart.js (la librería que dibuja)
     G-D  HTML de fotos, gráficos y paneles
     G-D2 Tablas dentro de las noticias
     G-E  Montar, actualizar y redibujar
     G-F  Gráfico como imagen PNG (para exportar desde el editor)
   ===================================================================== */
(function () {
"use strict";

/* ---------- G-A · Colores y números ---------- */

// Librería de gráficos: Chart.js 4.5.1 (licencia MIT). Solo se descarga
// si la noticia tiene gráficos, para que las demás carguen más rápido.
const CHARTJS = "https://cdn.jsdelivr.net/npm/chart.js@4.5.1/dist/chart.umd.min.js";
const MAX_SERIES = 8;

// Colores de las series (probados para daltonismo). El primero es el celeste
// de la marca. Cada uno tiene su versión para el modo oscuro.
const PALETA_CLARO  = ["#1478b8","#f47230","#00b894","#f2a600","#ee7fac","#008a17","#6a4ce2","#ec4647"];
const PALETA_OSCURO = ["#3d9be0","#e76624","#00a888","#d28e05","#e24d8b","#0aac23","#9887ef","#eb6263"];
const TEMA = {
  claro:  { bg:"#ffffff", ink:"#111418", soft:"#545c66", line:"#d9dee3", up:"#0a7d43", dn:"#c8272d", tip:"#111418", tipInk:"#ffffff" },
  oscuro: { bg:"#0e1216", ink:"#eef2f5", soft:"#a9b3bd", line:"#29323b", up:"#3ddc84", dn:"#ff6b6b", tip:"#eef2f5", tipInk:"#0e1216" }
};
const raiz = document.documentElement;
const mqOscuro = matchMedia("(prefers-color-scheme: dark)");
const mqQuieto = matchMedia("(prefers-reduced-motion: reduce)");
let forzarClaro = false;            // true mientras se exporta un PNG (siempre en modo claro)
const esOscuro = () => !forzarClaro && (raiz.dataset.theme === "dark" || (raiz.dataset.theme !== "light" && mqOscuro.matches));
const tema = () => esOscuro() ? TEMA.oscuro : TEMA.claro;

// Color de una serie: si es de la paleta, en modo oscuro usa su pareja oscura
function colorSerie(hex, i) {
  const h = (hex || PALETA_CLARO[i % MAX_SERIES]).toLowerCase();
  const k = PALETA_CLARO.indexOf(h);
  return esOscuro() && k >= 0 ? PALETA_OSCURO[k] : h;
}

const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

// 1234567.891 → "1.234.567,89"
function numEC(n, dec) {
  let [ent, dc] = Math.abs(n).toFixed(dec).split(".");
  ent = ent.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (n < 0 && Number(Math.abs(n).toFixed(dec)) !== 0 ? "-" : "") + ent + (dc ? "," + dc : "");
}
// Valor con el formato del gráfico: "US$ 1.234,5 millones", "12,5%", "116,2"
function fmt(n, g, op = {}) {
  if (n == null || isNaN(n)) return "–";
  const dec = op.dec ?? +g.decimales;
  const signo = n < 0 ? "-" : (op.signo && n > 0 ? "+" : "");
  const s = numEC(Math.abs(n), dec);
  const u = op.sinUnidad || !g.unidad ? "" : " " + g.unidad;
  if (g.formato === "moneda") return signo + "US$ " + s + u;
  if (g.formato === "porcentaje") return signo + s + "%" + u;
  return signo + s + u;
}
// Lee "1.234,5", "1234.5", "US$ 812,4", "12,5%", "(3)" (negativo).
// Regla: la coma es decimal; un punto seguido de 3 cifras es de miles.
function leerNum(t) {
  t = String(t ?? "").trim().replace(/US\$|\$|%|\s| /g, "").replace(/^\((.*)\)$/, "-$1");
  if (!t) return null;
  const c = t.lastIndexOf(","), p = t.lastIndexOf(".");
  if (c >= 0 && p >= 0) t = c > p ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (c >= 0) t = t.split(",").length > 2 ? t.replace(/,/g, "") : t.replace(",", ".");
  else if (p >= 0 && (t.split(".").length > 2 || /^-?\d{1,3}\.\d{3}$/.test(t))) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/* ---------- G-B · Tipos de gráfico ----------
   una: usa una sola serie (cada fila es una porción o un paso).        */
const TIPOS = {
  barras:    { nombre: "Barras" },
  barrasH:   { nombre: "Barras horizontales" },
  apiladas:  { nombre: "Barras apiladas" },
  lineas:    { nombre: "Líneas" },
  area:      { nombre: "Área" },
  combinado: { nombre: "Barras + línea" },
  cascada:   { nombre: "Cascada", una: true },
  pastel:    { nombre: "Pastel", una: true },
  dona:      { nombre: "Dona", una: true }
};
const esCircular = g => g.tipo === "pastel" || g.tipo === "dona";
const admitePanel = g => !TIPOS[g.tipo]?.una;   // periodo, selector y cifras clave

/* ---------- G-C · Configuración de Chart.js ---------- */

// Carga la librería una sola vez
let promesaChart = null;
function cargarChart() {
  if (window.Chart) return Promise.resolve(window.Chart);
  return promesaChart ||= new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = CHARTJS; s.async = true;
    s.onload = () => {
      Chart.defaults.font.family = '"Public Sans", system-ui, sans-serif';
      Chart.defaults.font.size = 13;
      ok(window.Chart);
    };
    s.onerror = () => mal(new Error("Chart.js no cargó"));
    document.head.appendChild(s);
  });
}

// Línea vertical que sigue al cursor en líneas y áreas
const pluginGuia = {
  id: "guia",
  afterDatasetsDraw(ch) {
    const act = ch.tooltip?.getActiveElements?.() || [];
    if (!act.length) return;
    const x = act[0].element.x, { top, bottom } = ch.chartArea, ctx = ch.ctx;
    ctx.save(); ctx.strokeStyle = tema().soft; ctx.globalAlpha = .5; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke(); ctx.restore();
  }
};
// Dona: en el centro, el valor de la porción señalada (o de la más grande)
const pluginCentro = {
  id: "centro",
  afterDraw(ch) {
    const g = ch.$g; if (!g || g.tipo !== "dona") return;
    const meta = ch.getDatasetMeta(0), datos = ch.data.datasets[0].data;
    let i = ch.getActiveElements()[0]?.index;
    if (i == null) { let max = -Infinity; datos.forEach((v, k) => { if (ch.getDataVisibility(k) && v > max) { max = v; i = k; } }); }
    if (i == null || !meta.data[i]) return;
    const { x, y, innerRadius } = meta.data[i], ctx = ch.ctx, t = tema();
    ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = t.ink; ctx.font = `700 ${Math.max(16, innerRadius * .36)}px "Public Sans", sans-serif`;
    ctx.fillText(fmt(datos[i], g, { sinUnidad: true }), x, y - innerRadius * .1);
    ctx.fillStyle = t.soft; ctx.font = `500 ${Math.max(11, innerRadius * .15)}px "Public Sans", sans-serif`;
    let etq = String(ch.data.labels[i]); const maxW = innerRadius * 1.6;
    while (ctx.measureText(etq).width > maxW && etq.length > 4) etq = etq.slice(0, -2) + "…";
    ctx.fillText(etq, x, y + innerRadius * .26);
    ctx.restore();
  }
};
// Cascada: el eje empieza un poco por debajo del menor valor, para que los cambios se vean
function minCascada(barras) {
  const vals = barras.flat().filter(v => v !== 0), min = Math.min(...vals), max = Math.max(...vals);
  if (min <= 0) return undefined;
  const paso = 10 ** Math.floor(Math.log10(Math.max(1, (max - min) || min)));
  return Math.max(0, Math.floor((min - (max - min) * .25) / paso) * paso);
}
// "Certificados de depósito" → ["Certificados", "de depósito"] (etiquetas en varias líneas)
function partirEtiqueta(l) {
  const out = []; let linea = "";
  for (const p of l.split(" ")) { if ((linea + " " + p).trim().length > 12 && linea) { out.push(linea); linea = p; } else linea = (linea + " " + p).trim(); }
  if (linea) out.push(linea);
  return out.length > 1 ? out : l;
}

// Franja de "Escenario": desde la etiqueta de proyección hasta el final, en otro color
const pluginProy = i0 => ({
  id: "proy",
  beforeDatasetsDraw(ch) {
    const x = ch.scales.x, area = ch.chartArea; if (!x || ch.options.indexAxis === "y") return;
    const paso = ch.data.labels.length > 1 ? x.getPixelForValue(1) - x.getPixelForValue(0) : 0;
    const x0 = Math.max(area.left, x.getPixelForValue(i0) - paso / 2), ctx = ch.ctx;
    ctx.save(); ctx.fillStyle = esOscuro() ? "rgba(242,166,0,.10)" : "rgba(242,166,0,.13)";
    ctx.fillRect(x0, area.top, area.right - x0, area.bottom - area.top);
    ctx.fillStyle = esOscuro() ? "#f2c14e" : "#8a5a00"; ctx.font = '600 12px "Public Sans", sans-serif'; ctx.textBaseline = "top";
    ctx.fillText("Escenario", x0 + 6, area.top + 4); ctx.restore();
  }
});
// Posición (entre las series visibles) de las dos series del spread
function posSpread(g) {
  if (!Array.isArray(g.spread) || g.spread.length < 2) return null;
  const a = g.series.findIndex(s => s._i === +g.spread[0]), b = g.series.findIndex(s => s._i === +g.spread[1]);
  return a >= 0 && b >= 0 && a !== b ? [a, b] : null;
}
// Spread en puntos porcentuales si el gráfico es de porcentajes
const fmtSpread = (d, g) => g.formato === "porcentaje"
  ? (d > 0 ? "+" : d < 0 ? "-" : "") + numEC(Math.abs(d), 2) + " pp"
  : fmt(d, g, { signo: true });

// Arma la configuración de Chart.js para un gráfico (g) ya filtrado por el panel
function configGrafico(g, animar, ancho) {
  const t = tema(), circ = esCircular(g), horiz = g.tipo === "barrasH", apil = g.tipo === "apiladas";
  const series = g.series.slice(0, TIPOS[g.tipo].una ? 1 : MAX_SERIES);
  const etiquetas = g.etiquetas.slice();
  const iProy = !circ && g.tipo !== "cascada" && g.proyeccion ? etiquetas.indexOf(g.proyeccion) : -1;
  let datasets;

  if (circ) {
    datasets = [{ label: series[0]?.nombre, data: series[0]?.datos || [], backgroundColor: etiquetas.map((_, i) => colorSerie(null, i)),
      borderColor: t.bg, borderWidth: 2, hoverOffset: 8 }];
  } else if (g.tipo === "cascada") {
    // Primera fila = punto de partida; las demás suben o bajan; al final, el total
    const s = series[0], barras = [], colores = [], cambios = [];
    let acum = 0;
    (s?.datos || []).forEach((v, i) => {
      v = v || 0;
      if (i === 0) { barras.push([0, v]); acum = v; colores.push(colorSerie(s.color, 0)); }
      else { barras.push([acum, acum + v]); acum += v; colores.push(v >= 0 ? t.up : t.dn); }
      cambios.push(v);
    });
    barras.push([0, acum]); colores.push(colorSerie(s?.color, 0)); cambios.push(acum);
    etiquetas.push(g.total || "Total");
    datasets = [{ type: "bar", label: s?.nombre, data: barras, backgroundColor: colores, borderRadius: 3, borderSkipped: false, maxBarThickness: 56, cambios }];
  } else {
    datasets = series.map((s, i) => {
      const c = colorSerie(s.color, i);
      const linea = g.tipo === "lineas" || g.tipo === "area" || (g.tipo === "combinado" && s.tipo === "linea");
      return linea
        ? { type: "line", label: s.nombre, data: s.datos, borderColor: c, backgroundColor: g.tipo === "area" ? c + "33" : c,
            fill: g.tipo === "area" ? "origin" : false, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, pointHitRadius: 12,
            pointBackgroundColor: c, pointHoverBorderColor: t.bg, pointHoverBorderWidth: 2, tension: g.spread ? 0 : .25, spanGaps: true, order: 0,
            borderDash: s.discontinua ? [6, 4] : undefined,
            // Desde la etiqueta de proyección: tramo punteado y más claro
            segment: iProy >= 0 ? { borderDash: ctx => ctx.p1DataIndex >= iProy ? [6, 4] : (s.discontinua ? [6, 4] : undefined),
              borderColor: ctx => ctx.p1DataIndex >= iProy ? c + "b3" : c } : undefined }
        : { type: "bar", label: s.nombre, data: s.datos, maxBarThickness: 48, order: 1,
            // s.colores (opcional) = un color por barra, por ejemplo para pintar distinto las negativas
            backgroundColor: Array.isArray(s.colores) ? s.colores.map(x => colorSerie(x, i))
              : iProy >= 0 || s.discontinua ? s.datos.map((_, k) => s.discontinua || k >= iProy ? c + "80" : c) : c,
            borderRadius: apil ? 0 : 4, borderSkipped: "start", borderColor: t.bg, borderWidth: apil ? { top: 2 } : 0 };
    });
    // Spread: franja sombreada entre las dos series (si ambas están a la vista)
    const sp = posSpread(g);
    if (sp && datasets[sp[0]]?.type === "line" && datasets[sp[1]]?.type === "line") {
      Object.assign(datasets[sp[0]], { fill: { target: sp[1], above: colorSerie(g.series[sp[0]].color, sp[0]) + "22", below: t.dn + "22" } });
    }
  }

  const ejeValor = horiz ? "x" : "y", ejeCat = horiz ? "y" : "x";
  const fmtEje = v => fmt(v, g, { dec: Number.isInteger(v) ? 0 : Math.min(+g.decimales, 2), sinUnidad: true });
  const valorDe = ctx => circ ? ctx.parsed : ctx.parsed[ejeValor];
  const suma = arr => arr.reduce((a, b) => a + (+b || 0), 0) || 1;
  // Con selector de series, los botones de colores hacen de leyenda
  const leyenda = circ || (series.length > 1 && g.tipo !== "cascada" && !g.selector);

  return {
    type: circ ? (g.tipo === "dona" ? "doughnut" : "pie") : "bar",
    data: { labels: etiquetas, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      indexAxis: horiz ? "y" : "x",
      animation: animar && !mqQuieto.matches ? { duration: 900, easing: "easeOutQuart" } : false,
      interaction: circ ? { mode: "nearest", intersect: true } : { mode: "index", intersect: false, axis: horiz ? "y" : "x" },
      layout: { padding: { top: 4, right: 8 } },
      cutout: g.tipo === "dona" ? "62%" : 0,
      scales: circ ? {} : {
        [ejeCat]: { stacked: apil, grid: { display: false }, border: { color: t.line },
          ticks: { color: t.soft, maxRotation: 0, autoSkip: true, autoSkipPadding: 10, font: { size: 12.5 },
            callback(v) { const l = String(this.getLabelForValue(v)); return horiz || l.length < 11 ? l : partirEtiqueta(l); } } },
        [ejeValor]: { stacked: apil, beginAtZero: g.tipo !== "lineas" && g.tipo !== "cascada", grace: "4%",
          min: g.tipo === "cascada" ? minCascada(datasets[0].data) : undefined,
          grid: { color: t.line, drawTicks: false }, border: { display: false },
          ticks: { color: t.soft, padding: 8, maxTicksLimit: 6, callback: fmtEje, font: { size: 12.5 } } }
      },
      plugins: {
        legend: {
          display: leyenda,
          position: circ ? ((ancho || 800) >= 560 ? "right" : "bottom") : "top", align: "start",
          labels: {
            color: t.ink, usePointStyle: true, pointStyle: "rectRounded", boxWidth: 10, boxHeight: 10, padding: 14, font: { size: 13 },
            // Pastel y dona: la leyenda muestra también el valor de cada porción
            generateLabels: circ ? ch => Chart.overrides.doughnut.plugins.legend.labels.generateLabels(ch).map(it => {
              const d = ch.data.datasets[0].data, v = d[it.index];
              it.text = `${it.text}  ${fmt(v, g)}${g.formato !== "porcentaje" ? ` (${numEC(v / suma(d) * 100, 1)}%)` : ""}`;
              return it;
            }) : undefined
          },
          onHover: e => { e.native.target.style.cursor = "pointer"; },
          onLeave: e => { e.native.target.style.cursor = ""; }
        },
        tooltip: {
          backgroundColor: t.tip, titleColor: t.tipInk, bodyColor: t.tipInk, footerColor: t.tipInk,
          padding: 10, cornerRadius: 4, boxPadding: 4, usePointStyle: true,
          titleFont: { weight: "600" }, footerFont: { weight: "600" },
          callbacks: {
            label: ctx => {
              if (circ) return ` ${ctx.label}: ${fmt(ctx.parsed, g)}` + (g.formato !== "porcentaje" ? ` (${numEC(ctx.parsed / suma(ctx.dataset.data) * 100, 1)}%)` : "");
              if (g.tipo === "cascada") {
                const i = ctx.dataIndex, ult = ctx.dataset.data.length - 1, v = ctx.dataset.cambios[i];
                return ` ${i === 0 || i === ult ? fmt(v, g) : fmt(v, g, { signo: true })}`;
              }
              return ` ${ctx.dataset.label}: ${fmt(ctx.parsed[ejeValor], g)}`;
            },
            footer: items => {
              if (apil && items.length > 1) return `Total: ${fmt(items.reduce((s, it) => s + (Number(valorDe(it)) || 0), 0), g)}`;
              const d = g.spreadDatos?.[items[0]?.dataIndex];
              return d == null ? "" : `${g.spreadNombre}: ${fmtSpread(d, g)}`;
            }
          }
        }
      },
      // Pastel/dona: leyenda a la derecha en pantallas anchas, abajo en celular
      onResize: circ ? (ch, size) => {
        const pos = size.width >= 560 ? "right" : "bottom";
        if (ch.options.plugins.legend.position !== pos) { ch.options.plugins.legend.position = pos; ch.update("none"); }
      } : undefined
    },
    plugins: (g.tipo === "lineas" || g.tipo === "area" ? [pluginGuia] : g.tipo === "dona" ? [pluginCentro] : []).concat(iProy >= 0 ? [pluginProy(iProy)] : [])
  };
}

/* ---------- G-D · HTML de fotos, gráficos y paneles ---------- */

// Lo que el lector eligió en el panel: qué series ve y cuántos periodos
// g.inicio (opcional) = posiciones de las series que se ven al abrir, ej. [0]
function estadoInicial(g) {
  const ini = Array.isArray(g.inicio) && g.inicio.length ? g.inicio : null;
  return { sel: g.series.map((_, i) => ini ? ini.includes(i) : g.selector === "uno" ? i === 0 : true), n: 0, tab: "graf", pag: 1 };          // pag = página abierta en "Datos"
}
// El gráfico recortado según el panel. Cada serie conserva su color.
function vistaDe(g, est) {
  const total = g.etiquetas.length;
  const n = g.periodo && est.n && est.n < total ? est.n : total, desde = total - n;
  const series = g.series
    .map((s, i) => ({ ...s, _i: i, color: s.color || PALETA_CLARO[i], datos: s.datos.slice(desde, total), colores: Array.isArray(s.colores) ? s.colores.slice(desde, total) : undefined }))
    .filter((_, i) => !g.selector || est.sel[i]);
  const v = { ...g, etiquetas: g.etiquetas.slice(desde), series };
  const sa = Array.isArray(g.spread) && g.series[+g.spread[0]], sb = Array.isArray(g.spread) && g.series[+g.spread[1]];
  if (sa && sb && sa !== sb && admitePanel(g)) {
    v.spreadNombre = g.spreadNombre || `${sa.nombre} − ${sb.nombre}`;
    v.spreadDatos = v.etiquetas.map((_, k) => { const x = sa.datos[desde + k], y = sb.datos[desde + k]; return x == null || y == null ? null : +(x - y).toFixed(6); });
  } else { delete v.spread; }
  return v;
}
// Opciones de periodo según cuántos datos hay: 3, 6, 12... y "Todo"
const opcionesPeriodo = g => [3, 6, 12, 24].filter(n => n < g.etiquetas.length);

// Cifras clave de cada serie visible: último valor, variación, máximo y mínimo
function cifrasHtml(v) {
  return v.series.slice(0, 4).map(s => {
    const d = s.datos.map((x, i) => [x, i]).filter(([x]) => x != null);
    if (!d.length) return "";
    const [ult, iu] = d.at(-1), [pri] = d[0], vals = d.map(([x]) => x);
    const cambio = pri ? (ult / pri - 1) * 100 : null;
    const cls = cambio == null || Math.abs(cambio) < .05 ? "eq" : cambio > 0 ? "up" : "dn";
    const flecha = cls === "up" ? "▲" : cls === "dn" ? "▼" : "=";
    return `<div class="g-kpi" style="--c:${colorSerie(s.color, 0)}">
      <span class="g-kn">${esc(s.nombre)}</span>
      <span class="g-kv">${fmt(ult, v, { sinUnidad: true })}</span>
      ${cambio == null ? "" : `<span class="g-kc ${cls}">${flecha} ${numEC(Math.abs(cambio), 1)}% <span class="g-km">desde ${esc(v.etiquetas[d[0][1]])}</span></span>`}
      <span class="g-km">Máx. ${fmt(Math.max(...vals), v, { sinUnidad: true })} · Mín. ${fmt(Math.min(...vals), v, { sinUnidad: true })} · Último: ${esc(v.etiquetas[iu])}</span>
    </div>`;
  }).join("");
}
// Indicador del spread: el primer dato, el último real y el último del escenario
function spreadHtml(v) {
  const d = v.spreadDatos; if (!d) return "";
  const iProy = v.proyeccion ? v.etiquetas.indexOf(v.proyeccion) : -1;
  const ok = (desde, hasta) => { for (let k = hasta; k >= desde; k--) if (d[k] != null) return k; return -1; };
  const pri = d.findIndex(x => x != null), real = ok(0, iProy > 0 ? iProy - 1 : d.length - 1), fut = iProy > 0 ? ok(iProy, d.length - 1) : -1;
  if (pri < 0) return "";
  const caja = (k, txt, cls = "") => k < 0 ? "" : `<div class="g-sp-c${cls}"><span class="g-km">${esc(txt)} · ${esc(v.etiquetas[k])}</span><span class="g-kv">${fmtSpread(d[k], v)}</span></div>`;
  const cambio = real > pri ? d[real] - d[pri] : null;
  return `<div class="g-spread" aria-live="polite"><span class="g-sp-n">Spread: ${esc(v.spreadNombre)}</span>
    <div class="g-sp-f">${caja(pri, "Inicio")}${real !== pri ? caja(real, "Último dato") : ""}${caja(fut, "Escenario", " esc")}</div>
    ${cambio == null ? "" : `<span class="g-km">${cambio >= 0 ? "Se amplió" : "Se redujo"} ${fmtSpread(Math.abs(cambio), v).replace(/^\+/, "")} desde ${esc(v.etiquetas[pri])}</span>`}</div>`;
}
// Tabla con los mismos datos que muestra el gráfico, de FILAS_DATOS en FILAS_DATOS.
// Si el gráfico es por fechas (tiene selector de periodo), va primero lo más reciente.
const FILAS_DATOS = 10;
function tablaHtml(v, pag = 1) {
  const total = v.etiquetas.length, paginas = Math.max(1, Math.ceil(total / FILAS_DATOS));
  pag = Math.min(Math.max(1, pag), paginas);
  const desde = (pag - 1) * FILAS_DATOS, hasta = Math.min(desde + FILAS_DATOS, total), quedan = Math.min(FILAS_DATOS, total - hasta);
  const orden = v.etiquetas.map((_, i) => i);
  if (v.periodo && !v.proyeccion) orden.reverse();
  const series = v.series.slice(0, TIPOS[v.tipo].una ? 1 : MAX_SERIES), sp = v.spreadDatos;
  return `<table><thead><tr><th scope="col"></th>${series.map(s => `<th scope="col">${esc(s.nombre)}</th>`).join("")}${sp ? `<th scope="col">Spread</th>` : ""}</tr></thead><tbody>`
    + orden.map((i, k) => `<tr${k >= desde && k < hasta ? "" : " hidden"}><th scope="row">${esc(v.etiquetas[i])}${v.proyeccion && i >= v.etiquetas.indexOf(v.proyeccion) && v.etiquetas.indexOf(v.proyeccion) >= 0 ? " (esc.)" : ""}</th>${series.map(s => `<td>${fmt(s.datos[i], v)}</td>`).join("")}${sp ? `<td>${sp[i] == null ? "–" : fmtSpread(sp[i], v)}</td>` : ""}</tr>`).join("")
    + `</tbody></table>`
    + (paginas > 1 ? `<div class="g-pag"><button type="button" data-gpag="-1"${pag === 1 ? " disabled" : ""}>‹ Anteriores</button>`
      + `<span aria-live="polite">${desde + 1} a ${hasta} de ${total}</span>`
      + `<button type="button" data-gpag="1"${quedan <= 0 ? " disabled" : ""}>Siguientes${quedan > 0 ? " " + quedan : ""} ›</button></div>` : "");
}
// Caja completa de un gráfico. El dibujo se hace cuando entra en pantalla.
function htmlGrafico(g, i) {
  const circ = esCircular(g), panel = admitePanel(g);
  const alto = g.tipo === "barrasH" ? ` style="height:${Math.max(220, g.etiquetas.length * 38 + 60)}px"` : "";
  const desc = `Gráfico de ${TIPOS[g.tipo].nombre.toLowerCase()}: ${g.titulo}. Los números están en la pestaña Datos.`;
  const est = estadoInicial(g);
  const chips = panel && g.selector && g.series.length > 1
    ? `<div class="g-chips" role="group" aria-label="${g.selector === "uno" ? "Elige una serie" : "Elige qué comparar"}">${g.series.map((s, k) =>
        `<button type="button" data-gsel="${k}" aria-pressed="${est.sel[k]}" style="--c:${colorSerie(s.color, k)}">${esc(s.nombre)}</button>`).join("")}</div>` : "<span></span>";
  const periodos = panel && g.periodo && opcionesPeriodo(g).length
    ? `<div class="g-per" role="group" aria-label="Periodo">Ver: ${opcionesPeriodo(g).map(n => `<button type="button" data-gper="${n}" aria-pressed="false">Últ. ${n}</button>`).join("")}<button type="button" data-gper="0" aria-pressed="true">Todo</button></div>` : "";
  const v = vistaDe(g, est);
  return `<figure class="graf" data-g="${i}">
    <div class="g-cab"><div><h4>${esc(g.titulo)}</h4>${g.subtitulo ? `<p class="g-sub">${esc(g.subtitulo)}</p>` : ""}</div>
      <div class="g-tabs" role="tablist" aria-label="Cómo ver"><button type="button" role="tab" data-gtab="graf" aria-selected="true">Gráfico</button><button type="button" role="tab" data-gtab="datos" aria-selected="false">Datos</button></div></div>
    ${chips !== "<span></span>" || periodos ? `<div class="g-ctl">${chips}${periodos}</div>` : ""}
    ${panel && g.kpis ? `<div class="g-kpis" aria-live="polite">${cifrasHtml(v)}</div>` : ""}
    ${panel && v.spreadDatos ? `<div class="g-sp-hueco">${spreadHtml(v)}</div>` : ""}
    <div class="g-lienzo${circ ? " circ" : ""}"${alto}><canvas role="img" aria-label="${esc(desc)}"></canvas></div>
    <div class="g-tabla" hidden>${tablaHtml(v)}</div>
    ${g.fuente ? `<figcaption class="g-pie">Fuente: ${esc(g.fuente)}</figcaption>` : ""}
  </figure>`;
}
function htmlFoto(im, i) {
  return `<figure class="foto"><button type="button" data-gzoom aria-label="Ampliar foto"><img src="${esc(im.src)}" alt="${esc(im.alt || "")}" loading="lazy"></button>${im.pie ? `<figcaption>${esc(im.pie)}</figcaption>` : ""}</figure>`;
}

// Recorre el texto: los párrafos pasan por textoAHtml (de la página);
// cada marca [[imagen N]] / [[grafico N]] / [[tabla N]] se cambia por su elemento.
const MARCA = /^\[\[\s*(imagen|grafico|gráfico|tabla)\s+(\d+)\s*\]\]$/i;
function cuerpoHtml(texto, imagenes, graficos, textoAHtml, tablas) {
  let html = "", trozo = [];
  const soltar = () => { if (trozo.length) { html += textoAHtml(trozo.join("\n")); trozo = []; } };
  for (const linea of String(texto || "").split("\n")) {
    const m = linea.trim().match(MARCA);
    if (!m) { trozo.push(linea); continue; }
    soltar();
    const n = +m[2] - 1;
    if (/^imagen$/i.test(m[1])) { const im = imagenes?.[n]; if (im?.src) html += htmlFoto(im, n); }
    else if (/^tabla$/i.test(m[1])) { const tb = tablas?.[n]; if (tb?.filas) html += htmlTabla(tb, n); }
    else { const g = graficos?.[n]; if (g?.series?.length) html += htmlGrafico(g, n); }
  }
  soltar();
  return html;
}

// Página "Quiénes somos" (quienes-somos.json). La usan la web y la vista previa de /redactar.
// ruta = función que ajusta la dirección de las fotos (en /redactar están un nivel arriba).
function quienesHtml(d, textoAHtml, ruta = x => x) {
  const personas = (d?.personas || []).filter(p => p?.nombre?.trim());
  return textoAHtml(String(d?.presentacion || ""))
    + (personas.length ? `<h3>${personas.length === 1 ? "Quién hace el diario" : "Quiénes hacen el diario"}</h3><div class="equipo">${personas.map(p => `<div class="persona">
        ${p.foto ? `<img src="${esc(ruta(p.foto))}" alt="${esc("Foto de " + p.nombre)}" loading="lazy">` : ""}
        <div><h4>${esc(p.nombre)}</h4>${p.cargo ? `<p class="cargo">${esc(p.cargo)}</p>` : ""}${textoAHtml(String(p.bio || ""))}${/^https?:\/\//.test(p.enlace || "") ? `<p class="cargo"><a href="${esc(p.enlace)}" target="_blank" rel="noopener">Ver perfil</a></p>` : ""}</div></div>`).join("")}</div>` : "")
    + textoAHtml(String(d?.texto || ""));
}

// Negrita y enlaces dentro de una línea (los usan la web, el creador de páginas y /redactar):
//   **palabras**                       = negrita
//   [palabras](/noticias/titular/)     = enlace a otra página del diario
//   [palabras](https://sitio.com/...)  = enlace a otra web (se abre en pestaña nueva)
const RE_ENLACE = /\[([^\[\]]+)\]\((https?:\/\/[^\s()]+|\/(?!\/)[^\s()]*)\)/g;
const enLinea = t => esc(t)
  .replace(RE_ENLACE, (_, texto, url) => `<a href="${url}"${url[0] === "/" ? "" : ' target="_blank" rel="noopener"'}>${texto}</a>`)
  .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

// Enlaza la primera mención de cada empresa con su ficha de la bolsa.
// pares = [["Banco Bolivariano", "/acciones/bld/"], ...] los calcula generar-paginas.mjs.
// Solo toca párrafos y viñetas: nunca títulos, tablas, gráficos ni los enlaces que pusiste tú.
function enlazar(html, pares) {
  if (!pares?.length) return html;
  const faltan = pares.filter(([, url]) => !html.includes(`href="${url}"`)).map(([nombre, url]) => [esc(nombre), url]);
  return html.replace(/<(p|li)>([\s\S]*?)<\/\1>/g, (todo, et, dentro) => {
    const trozos = dentro.split(/(<a [\s\S]*?<\/a>|<[^>]+>)/);        // los impares son enlaces o etiquetas
    for (let i = 0; i < faltan.length; i++) {
      const [nombre, url] = faltan[i], t = trozos.findIndex((x, n) => n % 2 === 0 && x.includes(nombre));
      if (t < 0) continue;
      const k = trozos[t].indexOf(nombre);
      trozos.splice(t, 1, trozos[t].slice(0, k), `<a href="${esc(url)}">${nombre}</a>`, trozos[t].slice(k + nombre.length));
      faltan.splice(i--, 1);
    }
    return `<${et}>${trozos.join("")}</${et}>`;
  });
}

/* ---------- G-D2 · Tablas dentro de las noticias ---------- */

// "a | b\nc | d" → [["a","b"],["c","d"]]. Todas las filas quedan del mismo ancho.
function leerFilas(txt) {
  const filas = String(txt || "").replace(/\r/g, "").split("\n").filter(l => l.trim()).map(l => l.split("|").map(c => c.trim()));
  const n = Math.max(0, ...filas.map(f => f.length));
  return filas.map(f => f.concat(Array(n - f.length).fill("")));
}
const escribirFilas = celdas => celdas.map(f => f.map(c => String(c ?? "").replace(/\|/g, "/").replace(/\n/g, " ").trim()).join(" | ")).join("\n");
// ¿La celda es una cifra? (1.234,5 · 12,5% · (3) · 0,53x · 29 días · US$ 10 · -1,9 · –)
const RE_CIFRA = /^[(+\-−]?\s*(US\$|USD|\$)?\s*[\d.,]+\s*(%|x|veces|días|dias|pp|pb|p\.p\.|millones|mill\.|M|mil)?\)?$/i;
const esCifra = c => RE_CIFRA.test(String(c).replace(/\*\*/g, "").trim());
// Alineación de cada columna: la indicada o, en "auto", a la derecha si casi todo son cifras
function alineaciones(t, celdas) {
  const pedidas = String(t.alinear || "").split(",").map(x => x.trim().toLowerCase());
  const cuerpo = t.encabezado === false ? celdas : celdas.slice(1);
  return (celdas[0] || []).map((_, j) => {
    const p = pedidas[j];
    if (p === "izq" || p === "der" || p === "centro") return p;
    if (j === 0 && t.nombres !== false) return "izq";
    const llenas = cuerpo.map(f => f[j]).filter(c => c && c !== "–" && c !== "-");
    return llenas.length && llenas.filter(esCifra).length / llenas.length >= .6 ? "der" : "izq";
  });
}
const enLineaT = enLinea;
let nTabla = 0;
const ESTILOS_TABLA = ["clasica", "rayas", "bordes", "color", "minimal"];
// Texto blanco o negro sobre el color de acento, el que se lea mejor
function tintaSobre(hex) {
  const m = String(hex || "").match(/^#?([0-9a-f]{6})$/i); if (!m) return "#ffffff";
  const n = parseInt(m[1], 16), lin = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
  const L = .2126 * lin(n >> 16 & 255) + .7152 * lin(n >> 8 & 255) + .0722 * lin(n & 255);
  return (1.05) / (L + .05) >= (L + .05) / .05 ? "#ffffff" : "#111418";
}
// ¿Negativa? -3 · (3) · −3% ; ¿positiva marcada? +3
const esNegativa = c => /^\s*(\(|-|−)\s*(US\$|USD|\$)?\s*\d/.test(String(c).replace(/\*\*/g, ""));
const esPositivaMarcada = c => /^\s*\+\s*\d/.test(String(c).replace(/\*\*/g, ""));
function htmlTabla(t, i) {
  const celdas = leerFilas(t.filas); if (!celdas.length) return "";
  const al = alineaciones(t, celdas), conCab = t.encabezado !== false, conNombres = t.nombres !== false;
  const resaltar = new Set(String(t.resaltar || "").split(",").map(x => parseInt(x, 10)).filter(n => n > 0));
  const cab = conCab ? celdas[0] : null, cuerpo = conCab ? celdas.slice(1) : celdas;
  const id = "tb-" + (++nTabla);
  const colD = parseInt(t.columna, 10) - 1;
  const clase = (j, c) => ` class="a-${al[j]}${al[j] === "der" ? " num" : ""}${j === colD ? " col-d" : ""}${c != null && t.signos ? (esNegativa(c) ? " neg" : esPositivaMarcada(c) ? " pos" : "") : ""}"`;
  const titulo = t.titulo ? `<h4 id="${id}">${esc(t.titulo)}</h4>` : "";
  const estilo = ESTILOS_TABLA.includes(t.estilo) ? t.estilo : "clasica";
  const tam = t.tamano === "compacta" || t.tamano === "grande" ? t.tamano : "normal";
  const color = /^#[0-9a-f]{6}$/i.test(t.color || "") ? t.color : "";
  const vars = color ? ` style="--tc:${color};--tc-ink:${tintaSobre(color)}"` : "";
  return `<figure class="tabla t-${estilo} t-${tam}${t.total ? " t-total" : ""}" data-t="${i}"${vars}>
    ${titulo || t.subtitulo ? `<div class="t-cab">${titulo}${t.subtitulo ? `<p class="g-sub">${esc(t.subtitulo)}</p>` : ""}</div>` : ""}
    <div class="t-scroll" role="region" tabindex="0" ${t.titulo ? `aria-labelledby="${id}"` : `aria-label="Tabla"`}>
      <table${conNombres ? ' class="t-nombres"' : ""}>${t.titulo ? `<caption class="vh">${esc(t.titulo)}</caption>` : ""}
        ${cab ? `<thead><tr>${cab.map((c, j) => `<th scope="col"${clase(j)}>${enLineaT(c)}</th>`).join("")}</tr></thead>` : ""}
        <tbody>${cuerpo.map((f, k) => `<tr${resaltar.has(k + 1) ? ' class="res"' : ""}>${f.map((c, j) => j === 0 && conNombres
          ? `<th scope="row"${clase(j)}>${enLineaT(c)}</th>` : `<td${clase(j, c)}>${enLineaT(c) || "–"}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>
    <p class="t-desliza" aria-hidden="true">Desliza para ver todas las columnas →</p>
    ${t.fuente || t.nota ? `<figcaption class="g-pie">${t.fuente ? `Fuente: ${esc(t.fuente)}` : ""}${t.fuente && t.nota ? " · " : ""}${t.nota ? esc(t.nota) : ""}</figcaption>` : ""}
  </figure>`;
}
// Marca las tablas más anchas que la pantalla (muestra el aviso "Desliza")
const vigiaTablas = typeof ResizeObserver === "function" ? new ResizeObserver(ents => ents.forEach(e => {
  const sc = e.target; sc.closest(".tabla")?.classList.toggle("desborda", sc.scrollWidth > sc.clientWidth + 2);
})) : null;
function montarTablas(cont) { cont.querySelectorAll(".tabla .t-scroll").forEach(sc => vigiaTablas?.observe(sc)); }

/* ---------- G-E · Montar, actualizar y redibujar ---------- */

const yaAnimados = new Set();          // un gráfico se anima solo la primera vez
const alVer = new IntersectionObserver(ents => ents.forEach(e => {
  if (e.isIntersecting) { alVer.unobserve(e.target); crear(e.target); }
}), { rootMargin: "0px 0px -8% 0px" });

// Prepara los gráficos de un contenedor (después de poner su HTML)
function montar(cont, graficos) {
  montarTablas(cont);
  const figs = cont.querySelectorAll(".graf");
  figs.forEach(f => { f._g = graficos[+f.dataset.g]; f._est = estadoInicial(f._g); alVer.observe(f); });
  if (figs.length) cargarChart().catch(() => figs.forEach(f => {
    const l = f.querySelector(".g-lienzo"); if (l) l.outerHTML = `<div class="g-falla">No se pudo cargar el gráfico. Los números están en la pestaña Datos.</div>`;
  }));
}
// Quita los gráficos de un contenedor antes de cambiar su HTML
function destruir(cont) {
  cont.querySelectorAll(".graf").forEach(f => { alVer.unobserve(f); f._chart?.destroy(); f._chart = null; });
  cont.querySelectorAll(".tabla .t-scroll").forEach(sc => vigiaTablas?.unobserve(sc));
}
async function crear(fig, sinAnimar) {
  if (fig._chart || !fig._g) return;
  try { await cargarChart(); } catch { return; }
  if (fig._chart || !fig.isConnected) return;
  const v = vistaDe(fig._g, fig._est), clave = JSON.stringify(fig._g);
  fig._chart = new Chart(fig.querySelector("canvas"), configGrafico(v, !sinAnimar && !yaAnimados.has(clave), fig.clientWidth));
  fig._chart.$g = v;
  yaAnimados.add(clave);
}
// El lector cambió algo en el panel: se actualizan cifras, tabla y gráfico (con animación)
function actualizar(fig) {
  const v = vistaDe(fig._g, fig._est);
  const kp = fig.querySelector(".g-kpis"); if (kp) kp.innerHTML = cifrasHtml(v);
  const sp = fig.querySelector(".g-sp-hueco"); if (sp) sp.innerHTML = spreadHtml(v);
  fig.querySelector(".g-tabla").innerHTML = tablaHtml(v, fig._est.pag);
  const ch = fig._chart; if (!ch) return;
  const cfg = configGrafico(v, true, fig.clientWidth);
  ch.data.labels = cfg.data.labels;
  // Mantiene los objetos de cada serie para que el cambio sea animado
  ch.data.datasets = cfg.data.datasets.map(d => Object.assign(ch.data.datasets.find(x => x.label === d.label) || {}, d));
  ch.options = cfg.options; ch.$g = v;
  ch.update();
}
// Cambio de modo claro/oscuro: se redibuja todo con los colores nuevos
function redibujarTodo() {
  document.querySelectorAll(".graf").forEach(f => {
    if (!f._chart) return;
    f._chart.destroy(); f._chart = null; crear(f, true);
    f.querySelectorAll("[data-gsel]").forEach(b => b.style.setProperty("--c", colorSerie(f._g.series[+b.dataset.gsel].color, +b.dataset.gsel)));
  });
}
mqOscuro.addEventListener("change", redibujarTodo);
new MutationObserver(redibujarTodo).observe(raiz, { attributes: true, attributeFilter: ["data-theme"] });

// Clics en paneles, pestañas y fotos
let zoom = null;
document.addEventListener("click", e => {
  const fig = e.target.closest(".graf");
  const sel = e.target.closest("[data-gsel]"), per = e.target.closest("[data-gper]"), tab = e.target.closest("[data-gtab]"), pag = e.target.closest("[data-gpag]");
  if (fig && sel) {
    const k = +sel.dataset.gsel, est = fig._est;
    if (fig._g.selector === "uno") est.sel = est.sel.map((_, i) => i === k);
    else if (!(est.sel[k] && est.sel.filter(Boolean).length === 1)) est.sel[k] = !est.sel[k];   // siempre queda al menos una
    fig.querySelectorAll("[data-gsel]").forEach(b => b.setAttribute("aria-pressed", est.sel[+b.dataset.gsel]));
    actualizar(fig);
  } else if (fig && per) {
    fig._est.n = +per.dataset.gper; fig._est.pag = 1;
    fig.querySelectorAll("[data-gper]").forEach(b => b.setAttribute("aria-pressed", b === per));
    actualizar(fig);
  } else if (fig && pag) {
    // Anteriores o siguientes 10 datos: cambia solo la tabla de este gráfico
    const zona = fig.querySelector(".g-tabla"), mover = pag.dataset.gpag;
    fig._est.pag += +mover;
    zona.innerHTML = tablaHtml(vistaDe(fig._g, fig._est), fig._est.pag);
    (zona.querySelector(`[data-gpag="${mover}"]:not(:disabled)`) || zona.querySelector("[data-gpag]:not(:disabled)"))?.focus({ preventScroll: true });
  } else if (fig && tab) {
    const datos = tab.dataset.gtab === "datos";
    fig.querySelectorAll("[data-gtab]").forEach(b => b.setAttribute("aria-selected", b === tab));
    fig.querySelector(".g-tabla").hidden = !datos;
    const lienzo = fig.querySelector(".g-lienzo"); if (lienzo) lienzo.hidden = datos;
  } else if (e.target.closest("[data-gzoom]")) {
    // Foto ampliada (solo para ver; no hay botón de descarga)
    const b = e.target.closest("[data-gzoom]"), img = b.querySelector("img"), pie = b.closest("figure").querySelector("figcaption");
    if (!zoom) {
      zoom = document.createElement("dialog"); zoom.className = "g-zoom";
      zoom.addEventListener("click", ev => { if (ev.target === zoom || ev.target.closest("button")) zoom.close(); });
      document.body.appendChild(zoom);
    }
    zoom.innerHTML = `<img src="${esc(img.src)}" alt="${esc(img.alt)}">${pie ? `<p>${esc(pie.textContent)}</p>` : ""}<button type="button" aria-label="Cerrar">✕</button>`;
    zoom.showModal();
  }
});

/* ---------- G-F · Gráfico como imagen PNG ----------
   Dibuja el gráfico fuera de la pantalla, en modo claro y sin animación, con
   título, subtítulo y fuente, y devuelve una imagen PNG (data:image/png...).
   Solo la usa el editor para exportar; la web no muestra botones de descarga. */
async function aImagen(g, ancho = 1000, alto = 560) {
  await cargarChart();
  forzarClaro = true;
  try {
  const caja = document.createElement("div");
  caja.style.cssText = `position:fixed;left:-20000px;top:0;width:${ancho}px;height:${alto}px`;
  const cv = document.createElement("canvas"); caja.appendChild(cv); document.body.appendChild(caja);
  const v = vistaDe(g, estadoInicial(g)), cfg = configGrafico(v, false, ancho);
  const cab = 30 + (g.subtitulo ? 24 : 0) + (v.spreadDatos ? 22 : 0), pie = g.fuente ? 28 : 8;
  cfg.options.responsive = false; cfg.options.devicePixelRatio = 2;
  if (!esCircular(v) && v.tipo !== "cascada" && v.series.length > 1) cfg.options.plugins.legend.display = true;   // en la imagen no hay botones: va la leyenda
  cfg.options.layout = { padding: { top: cab + 6, right: 16, bottom: pie, left: 10 } };
  cfg.plugins = (cfg.plugins || []).concat([{ id: "marco",
    beforeDraw(ch) { const c = ch.ctx; c.save(); c.fillStyle = "#ffffff"; c.fillRect(0, 0, ch.width, ch.height); c.restore(); },
    afterDraw(ch) {
      const c = ch.ctx; c.save(); c.textBaseline = "top"; c.fillStyle = "#111418";
      c.font = '700 20px "Public Sans", sans-serif'; c.fillText(g.titulo || "", 10, 6);
      let y = 32;
      if (g.subtitulo) { c.fillStyle = "#545c66"; c.font = '400 15px "Public Sans", sans-serif'; c.fillText(g.subtitulo, 10, y); y += 24; }
      if (v.spreadDatos) {
        const k = v.spreadDatos.map((x, i) => [x, i]).filter(([x, i]) => x != null && (!v.proyeccion || i < v.etiquetas.indexOf(v.proyeccion) || v.etiquetas.indexOf(v.proyeccion) < 0)).at(-1);
        if (k) { c.fillStyle = "#1478b8"; c.font = '600 14px "Public Sans", sans-serif'; c.fillText(`Spread ${v.spreadNombre}: ${fmtSpread(k[0], v)} (${v.etiquetas[k[1]]})`, 10, y); }
      }
      if (g.fuente) { c.fillStyle = "#545c66"; c.font = '400 13px "Public Sans", sans-serif'; c.fillText("Fuente: " + g.fuente, 10, ch.height - 22); }
      c.restore();
    } }]);
  cv.width = ancho; cv.height = alto; cv.style.width = ancho + "px"; cv.style.height = alto + "px";
  const ch = new Chart(cv, cfg); ch.$g = v;
  const url = ch.toBase64Image("image/png");
  ch.destroy(); caja.remove();
  return url;
  } finally { forzarClaro = false; }
}

window.G593 = { TIPOS, PALETA_CLARO, MAX_SERIES, esCircular, admitePanel, colorSerie, numEC, fmt, leerNum, MARCA,
  cuerpoHtml, enLinea, enlazar, quienesHtml, htmlGrafico, montar, destruir, cargarChart,
  leerFilas, escribirFilas, alineaciones, htmlTabla, aImagen, ESTILOS_TABLA };
})();
