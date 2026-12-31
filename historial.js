/* =====================================================================
   historial.js · HISTORIAL DE PRECIOS DE LAS ACCIONES (PANORAMA 593)
   Junta dos archivos y dibuja el panel de Mercados y el de cada ficha:
     historial-2025-2026.json  lo que viene del Excel (fijo, no se toca)
     historico.json            lo que suma /actualizar cada jornada
   Si una fecha está en los dos, manda el precio de historico.json.
   ===================================================================== */
const H593 = (() => {
  const COLORES = ["#1478b8", "#f47230", "#00b894"];        // hasta 3 acciones a la vez
  const MESES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  const RANGOS = [["1m", "1 mes"], ["3m", "3 meses"], ["6m", "6 meses"], ["ano", "Este año"], ["1a", "1 año"], ["todo", "Todo"]];
  const PERIODO = { "1m": "en 1 mes", "3m": "en 3 meses", "6m": "en 6 meses", ano: "este año", "1a": "en 1 año", todo: "en todo el historial" };
  const DIA = 864e5;
  const COLOR_VOL = { 1: "var(--up)", "-1": "var(--dn)", 0: "var(--soft)" };
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ms = f => { const [a, m, d] = f.split("-").map(Number); return Date.UTC(a, m - 1, d); };
  const deMs = t => new Date(t).toISOString().slice(0, 10);
  const fecha = f => { const [a, m, d] = f.split("-"); return `${+d} ${MESES[m - 1]} ${a}`; };
  const num = (x, dec = 2) => Number(x).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const precio = x => x == null ? "—" : "$" + num(x, x < 10 ? 4 : 2).replace(/(\.\d\d)0+$/, "$1");
  const pct = x => x == null ? "—" : (x > 0.005 ? "+" : x < -0.005 ? "−" : "") + num(Math.abs(x)) + "%";
  const clase = x => x == null || Math.abs(x) < .005 ? "" : x > 0 ? "up" : "dn";
  const dinero = x => x >= 1e6 ? "$" + num(x / 1e6, 1) + " mill." : x >= 1e3 ? "$" + num(x / 1e3, x < 1e4 ? 1 : 0) + " mil" : "$" + num(x, 0);

  let guardado = null;
  const pedir = () => guardado ||= fetch("historial-2025-2026.json", { cache: "no-cache" })
    .then(r => r.ok ? r.json() : null).catch(() => null).then(d => d?.acciones || {});

  // Serie de un código: [{ f: fecha, c: precio, m: monto negociado }]
  function serie(codigo, base, hist) {
    const mapa = new Map((base[codigo] || []).map(([f, c, m]) => [f, { f, c, m }]));
    for (const d of hist?.dias || []) {
      const c = d.p?.[codigo]?.[0]; if (c == null) continue;
      mapa.set(d.fecha, { f: d.fecha, c, m: mapa.get(d.fecha)?.m ?? null });
    }
    return [...mapa.values()].sort((a, b) => a.f < b.f ? -1 : 1);
  }
  function restarMeses(f, n) {
    const [a, m, d] = f.split("-").map(Number), t = new Date(Date.UTC(a, m - 1 - n, 1));
    const ult = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(d, ult)); return t.toISOString().slice(0, 10);
  }
  // Precio vigente en una fecha = el último registrado hasta ese día
  const vigente = (s, f) => { let r = null; for (const p of s) { if (p.f > f) break; if (p.c != null) r = p; } return r; };
  const inicioDe = (r, fin) => ({ "1m": () => restarMeses(fin, 1), "3m": () => restarMeses(fin, 3), "6m": () => restarMeses(fin, 6), "1a": () => restarMeses(fin, 12), ano: () => (fin.slice(0, 4) - 1) + "-12-31", todo: () => "0000" })[r]();
  function cambio(s, r, fin) {
    const u = vigente(s, fin), a = r === "todo" ? s.find(p => p.c != null) : vigente(s, inicioDe(r, fin));
    return u && a ? (u.c / a.c - 1) * 100 : null;
  }

  // Lo que se ve de una serie en el periodo. El primer punto es el precio que ya regía.
  function recorte(s, desde, fin) {
    const v = s.filter(p => p.f >= desde && p.f <= fin && p.c != null).map(p => [p.f, p.c]);
    const a = vigente(s, desde);
    if (a && (!v.length || v[0][0] > desde)) v.unshift([desde, a.c]);
    if (v.length && v.at(-1)[0] < fin) v.push([fin, v.at(-1)[1]]);
    return v;
  }
  const pasos = (min, max, n) => {
    const b = (max - min) / n || 1, e = 10 ** Math.floor(Math.log10(b)), p = [1, 2, 2.5, 5, 10].map(x => x * e).find(x => x >= b), l = [];
    for (let v = Math.ceil(min / p) * p; v <= max + p * 1e-6; v += p) l.push(+v.toFixed(8));
    return l;
  };

  /* o = { titulo, subtitulo, fuente, varias (true en Mercados), acciones: [{ codigo, nombre, puntos }] } */
  function montar(host, o) {
    const fin = o.acciones.flatMap(a => a.puntos.length ? [a.puntos.at(-1).f] : []).sort().at(-1);
    if (!fin) return false;
    let pagina = 1;                                          // página abierta en "Datos" (10 fechas por página)
    let rango = "1a", datos = false, volumen = true;            // volumen = true: las barras se ven al abrir
    const lugar = [o.acciones[0].codigo, null, null];       // qué acción usa cada color
    host.innerHTML = `<figure class="graf hp">
      <div class="g-cab"><div><h4>${esc(o.titulo)}</h4><p class="g-sub">${esc(o.subtitulo)}</p></div>
        <div class="g-tabs" role="group" aria-label="Cómo ver"><button type="button" data-hv="0" aria-pressed="true">Gráfico</button><button type="button" data-hv="1" aria-pressed="false">Datos</button></div></div>
      <div class="hp-r" role="group" aria-label="Periodo">${RANGOS.map(([k, t]) => `<button type="button" data-hr="${k}" aria-pressed="${k === rango}">${t}</button>`).join("")}<button type="button" class="hp-v" data-hvol aria-pressed="true">Volumen</button></div>
      ${o.varias ? `<div class="g-chips" role="group" aria-label="Acciones (hasta 3)">${o.acciones.map(a => `<button type="button" data-ha="${esc(a.codigo)}">${esc(a.nombre)}</button>`).join("")}</div>` : ""}
      <div class="g-kpis" aria-live="polite"></div>
      <div class="hp-l"><div class="hp-t" tabindex="0" role="img"></div><p class="hp-n"></p><div class="hp-x" hidden></div></div>
      <div class="g-tabla" hidden></div>
      <figcaption class="g-pie">${esc(o.fuente)}</figcaption></figure>`;
    const $ = s => host.querySelector(s), linea = $(".hp-t"), caja = $(".hp-x");
    let vista = null;

    function pintar() {
      const eleg = lugar.map((c, i) => c && { ...o.acciones.find(a => a.codigo === c), color: COLORES[i] }).filter(Boolean);
      const primero = eleg.flatMap(a => a.puntos.find(p => p.c != null)?.f || []).sort()[0] || fin;
      const pedido = rango === "todo" ? primero : inicioDe(rango, fin), desde = [pedido, primero].sort().at(-1);
      const comparar = eleg.length > 1;
      for (const a of eleg) {
        a.v = recorte(a.puntos, desde, fin);
        a.y = a.v.map(([f, c]) => [f, comparar ? (c / a.v[0][1] - 1) * 100 : c]);
        a.neg = a.puntos.filter(p => p.f >= desde && p.f <= fin && p.m);
        a.monto = a.neg.reduce((t, p) => t + p.m, 0);
      }
      vista = { eleg, desde, comparar };
      host.querySelectorAll("[data-hr]").forEach(b => b.setAttribute("aria-pressed", b.dataset.hr === rango));
      host.querySelectorAll("[data-ha]").forEach(b => {
        const i = lugar.indexOf(b.dataset.ha);
        b.setAttribute("aria-pressed", i >= 0); b.style.setProperty("--c", i >= 0 ? COLORES[i] : "var(--soft)");
      });
      const bv = $("[data-hvol]");                            // el volumen se ve con una sola acción
      bv.disabled = comparar; bv.setAttribute("aria-pressed", volumen && !comparar);
      bv.title = comparar ? "Elige una sola acción para ver su volumen" : "Mostrar u ocultar el volumen";
      $(".g-kpis").innerHTML = eleg.map(a => {
        const cs = a.v.map(x => x[1]), k = cs.length ? (cs.at(-1) / cs[0] - 1) * 100 : null;
        return `<div class="g-kpi" style="--c:${a.color}"><span class="g-kn">${esc(a.nombre)}</span><span class="g-kv">${precio(cs.at(-1))}</span>
          <span class="g-kc ${clase(k) || "eq"}">${pct(k)} <span class="g-km">${a.v.length && a.v[0][0] > pedido && rango !== "todo" ? "en el historial disponible" : PERIODO[rango]}</span></span>
          <span class="g-km">Máx. ${precio(Math.max(...cs))} · Mín. ${precio(Math.min(...cs))}</span>
          <span class="g-km">Negociado: ${dinero(a.monto)} en ${a.neg.length} ${a.neg.length === 1 ? "día" : "días"}</span></div>`;
      }).join("");
      linea.setAttribute("aria-label", `Gráfico de ${eleg.map(a => a.nombre).join(", ")} del ${fecha(desde)} al ${fecha(fin)}. Los números están en Datos.`);
      $(".g-tabla").hidden = !datos; $(".hp-l").hidden = datos; caja.hidden = true;
      if (datos) tabla(); else dibujarLinea();
    }

    function tabla() {
      const { eleg, desde } = vista;
      const f = [...new Set(eleg.flatMap(a => a.puntos.filter(p => p.f >= desde && p.f <= fin).map(p => p.f)))].sort().reverse();
      const m = eleg.map(a => new Map(a.puntos.map(p => [p.f, p])));
      const FILAS = 10, paginas = Math.max(1, Math.ceil(f.length / FILAS)); pagina = Math.min(Math.max(1, pagina), paginas);
      const de = (pagina - 1) * FILAS, a10 = Math.min(de + FILAS, f.length), quedan = Math.min(FILAS, f.length - a10);
      $(".g-tabla").innerHTML = `<table><thead><tr><th>Fecha</th>${eleg.map(a => `<th>${esc(a.nombre)}</th><th>Monto</th>`).join("")}</tr></thead><tbody>${f.slice(de, a10).map(x =>
        `<tr><th scope="row">${fecha(x)}</th>${m.map(k => { const p = k.get(x); return `<td>${precio(p?.c)}</td><td>${p?.m ? "$" + num(p.m, 0) : "—"}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`
        + (paginas > 1 ? `<div class="g-pag"><button type="button" data-hpag="-1"${pagina === 1 ? " disabled" : ""}>‹ Anteriores</button><span aria-live="polite">${de + 1} a ${a10} de ${f.length}</span><button type="button" data-hpag="1"${quedan <= 0 ? " disabled" : ""}>Siguientes${quedan > 0 ? " " + quedan : ""} ›</button></div>` : "");
    }

    // Eje de fechas proporcional al tiempo (no a la cantidad de puntos)
    function ejes(W, izq, der) {
      const a = ms(vista.desde), b = Math.max(ms(fin), a + DIA);
      return { X: f => izq + (ms(f) - a) / (b - a) * (W - izq - der), a, b };
    }
    function marcasX(W, X, y) {
      const { desde } = vista, dias = (ms(fin) - ms(desde)) / DIA, l = [];
      if (dias <= 45) for (let t = ms(desde) + 3 * DIA; t < ms(fin); t += 7 * DIA) l.push(deMs(t));
      else { let [Y, M] = desde.split("-").map(Number); for (;;) { M++; if (M > 12) { M = 1; Y++; } const f = `${Y}-${String(M).padStart(2, "0")}-01`; if (f > fin) break; l.push(f); } }
      const cada = Math.ceil(l.length / Math.max(2, Math.floor(W / 85)));
      return l.filter((_, i) => i % cada === 0).map(f => { const [Y, M, D] = f.split("-"), x = X(f);
        return x > W - 30 || x < 60 ? "" : `<text x="${x}" y="${y}" text-anchor="middle">${dias <= 45 ? +D + " " + MESES[M - 1] : MESES[M - 1] + " " + Y.slice(2)}</text>`; }).join("");
    }
    function dibujarLinea() {
      const W = linea.clientWidth, H = W < 500 ? 270 : 340, izq = 58, der = 12, arr = 12, aba = 28; if (!W) return;
      const { eleg, comparar } = vista, vs = eleg.flatMap(a => a.y.map(p => p[1])); if (!vs.length) return;
      let min = Math.min(...vs), max = Math.max(...vs); const h = (max - min) * .07 || Math.abs(max) * .05 || 1; min -= h; max += h;
      const barras = volumen && !comparar ? barrasDe(eleg[0]) : [], banda = barras.length ? Math.round((H - arr - aba) * .27) : 0;
      const { X } = ejes(W, izq, der), Y = v => arr + (1 - (v - min) / (max - min)) * (H - arr - aba - banda), ps = pasos(min, max, 4);
      const dec = comparar ? 0 : Math.max(2, Math.min(4, -Math.floor(Math.log10(ps[1] - ps[0] || 1))));
      let s = ps.map(v => `<line x1="${izq}" x2="${W - der}" y1="${Y(v)}" y2="${Y(v)}" stroke="${comparar && !v ? "var(--soft)" : "var(--line)"}"/><text x="${izq - 8}" y="${Y(v) + 4}" text-anchor="end">${comparar ? (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), 0) + "%" : "$" + num(v, max >= 20 && ps.every(x => x % 1 === 0) ? 0 : dec)}</text>`).join("") + marcasX(W, X, H - 6);
      $(".hp-n").innerHTML = "";
      let vol = "";
      if (barras.length) {
        const mayor = Math.max(...barras.map(b => b.m)), base = H - aba, alto = banda - 10;
        const px = t => izq + (Math.min(Math.max(t, ms(vista.desde)), ms(fin)) - ms(vista.desde)) / Math.max(DIA, ms(fin) - ms(vista.desde)) * (W - izq - der);
        for (const b of barras) {
          const paso = px(b.t1) - px(b.t0), w = b.dia ? Math.max(1.5, Math.min(12, (W - izq - der) / ((ms(fin) - ms(vista.desde)) / DIA) * .75)) : Math.max(1.5, paso * .78);
          const x = b.dia ? Math.min(W - der - w, Math.max(izq, px(b.t0) - w / 2)) : px(b.t0) + (paso - w) / 2, h = Math.max(1.5, b.m / mayor * alto);
          vol += `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${COLOR_VOL[b.s]}" opacity=".8"/>`;
        }
        vol += `<line x1="${izq}" x2="${W - der}" y1="${base}" y2="${base}" stroke="var(--line)"/><text x="${izq - 8}" y="${base - alto + 8}" text-anchor="end">${dinero(mayor).replace(" mill.", "M").replace(" mil", "k")}</text>`;
        $(".hp-n").innerHTML = `<b>Volumen por ${barras[0].dia ? "día" : "semana"}, en US$</b><span><i style="background:var(--up)"></i>El precio subió</span><span><i style="background:var(--dn)"></i>El precio bajó</span><span><i style="background:var(--soft)"></i>Sin cambio</span>`;
      }
      vista.barras = barras;
      for (const a of eleg) {                               // escalones: el precio rige hasta la próxima negociación
        const d = a.y.map(([f, v], i) => (i ? `H${X(f).toFixed(1)}V` : `M${X(f).toFixed(1)},`) + Y(v).toFixed(1)).join("");
        if (!comparar && d) s += `<path d="${d}V${H - aba - banda}H${X(a.y[0][0])}Z" fill="${a.color}" opacity=".1"/>`;
        s += `<path d="${d}" fill="none" stroke="${a.color}" stroke-width="2" stroke-linejoin="round"/>`;
      }
      s += vol;
      linea.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${s}<g class="hp-c"></g></svg>`;
      Object.assign(vista, { X, Y, W, H, izq, der, arr, aba });
    }
    /* Barras de volumen (monto negociado en US$): por día hasta 6 meses, por semana en periodos largos.
       El Excel no dice quién inició cada operación (toda compra es también una venta), así que el
       color compara el precio con el de la barra anterior: verde subió, roja bajó, gris igual.   */
    function barrasDe(a) {
      const dia = (ms(fin) - ms(vista.desde)) / DIA <= 200, g = new Map();
      for (const p of a.neg) {
        const t = ms(p.f), t0 = dia ? t : t - ((new Date(t).getUTCDay() + 6) % 7) * DIA;
        const b = g.get(t0) || { dia, t0, t1: t0 + (dia ? 1 : 7) * DIA, m: 0 };
        b.m += p.m; g.set(t0, b);
      }
      return [...g.values()].map(b => {
        const antes = vigente(a.puntos, deMs(b.t0 - DIA)), luego = vigente(a.puntos, deMs(b.t1 - DIA));
        b.s = !antes || !luego || Math.abs(luego.c - antes.c) < 1e-9 ? 0 : luego.c > antes.c ? 1 : -1;
        return b;
      });
    }

    // Al pasar el dedo o el mouse (o con las flechas): fecha, precio y monto
    let pos = -1;
    const fechasVista = () => [...new Set(vista.eleg.flatMap(a => a.y.map(p => p[0])))].sort();
    function marcar(f) {
      const { eleg, X, Y, H, W, arr, aba, comparar } = vista; if (!X) return;
      const x = X(f); let c = `<line x1="${x}" x2="${x}" y1="${arr}" y2="${H - aba}" stroke="var(--soft)"/>`, filas = "";
      for (const a of eleg) {
        const i = a.y.findLastIndex(p => p[0] <= f); if (i < 0) continue;
        const p = a.puntos.find(q => q.f === f);
        c += `<circle cx="${x}" cy="${Y(a.y[i][1])}" r="4.5" fill="${a.color}" stroke="var(--bg)" stroke-width="2"/>`;
        filas += `<div><i style="background:${a.color}"></i><b class="num">${precio(a.v[i][1])}</b> ${comparar ? `<span class="num">${pct(a.y[i][1])}</span> ` : ""}<span>${esc(a.nombre)}</span></div><small>${p?.m ? "Volumen del día: $" + num(p.m, 0) : "Sin negociación ese día"}</small>`;
        const b = comparar ? null : vista.barras.find(b => ms(f) >= b.t0 && ms(f) < b.t1);
        if (b) filas += `<small>${b.dia ? "" : `Volumen de la semana: $${num(b.m, 0)}<br>`}${b.s > 0 ? "▲ El precio subió" : b.s < 0 ? "▼ El precio bajó" : "= Precio sin cambio"}${b.dia ? "" : " en la semana"}</small>`;
      }
      linea.querySelector(".hp-c").innerHTML = c;
      caja.innerHTML = `<small>${fecha(f)}</small>${filas}`; caja.hidden = false;
      caja.style.left = Math.max(0, Math.min(W - caja.offsetWidth, x > W / 2 ? x - caja.offsetWidth - 14 : x + 14)) + "px";
    }
    const soltar = () => { caja.hidden = true; pos = -1; const g = linea.querySelector(".hp-c"); if (g) g.innerHTML = ""; };
    linea.addEventListener("pointermove", e => {
      const x = e.clientX - linea.getBoundingClientRect().left, fs = fechasVista(); if (!vista.X || !fs.length) return;
      pos = fs.reduce((m, f, i) => Math.abs(vista.X(f) - x) < Math.abs(vista.X(fs[m]) - x) ? i : m, 0); marcar(fs[pos]);
    });
    linea.addEventListener("pointerleave", soltar); linea.addEventListener("blur", soltar);
    linea.addEventListener("keydown", e => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault();
      const fs = fechasVista(); pos = pos < 0 ? fs.length - 1 : Math.max(0, Math.min(fs.length - 1, pos + d)); marcar(fs[pos]);
    });
    host.querySelector(".hp").addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.hpag) {                                   // 10 fechas anteriores o siguientes
        const m = b.dataset.hpag; pagina += +m; tabla();
        ($(`[data-hpag="${m}"]:not(:disabled)`) || $("[data-hpag]:not(:disabled)"))?.focus({ preventScroll: true });
        return;
      }
      if (b.dataset.hr || b.dataset.ha) pagina = 1;           // otro periodo u otra acción: vuelve al inicio
      if (b.hasAttribute("data-hvol")) volumen = !volumen;
      else if (b.dataset.hr) rango = b.dataset.hr;
      else if (b.dataset.hv) { datos = b.dataset.hv === "1"; host.querySelectorAll("[data-hv]").forEach(x => x.setAttribute("aria-pressed", x === b)); }
      else if (b.dataset.ha) {
        const i = lugar.indexOf(b.dataset.ha);
        if (i >= 0) { if (lugar.filter(Boolean).length > 1) lugar[i] = null; }
        else { const l = lugar.indexOf(null); lugar[l < 0 ? 2 : l] = b.dataset.ha; }
      }
      pintar();
    });
    let ancho = 0;
    const ro = new ResizeObserver(() => { if (linea.clientWidth !== ancho) { ancho = linea.clientWidth; if (!datos) dibujarLinea(); } });
    pintar(); ro.observe(linea);
    return true;
  }

  // Tabla "Cuánto han cambiado" para Mercados. enlace(codigo) = atributos del <a>
  function tablaCambios(acciones, enlace) {
    const fin = acciones.flatMap(a => a.puntos.length ? [a.puntos.at(-1).f] : []).sort().at(-1); if (!fin) return "";
    const y = fin.slice(0, 4), filas = acciones.map(a => ({ a, u: vigente(a.puntos, fin), k: ["1m", "ano", "1a"].map(r => cambio(a.puntos, r, fin)) })).filter(x => x.u)
      .sort((p, q) => (q.k[1] ?? -1e9) - (p.k[1] ?? -1e9));
    return `<h3 style="font-size:20px">Cuánto ha cambiado cada acción</h3><div class="scroll cambio"><table><thead><tr><th>Acción</th><th>Cierre</th><th>1 mes</th><th>En ${y}</th><th>1 año</th></tr></thead><tbody>${filas.map(({ a, u, k }) =>
      `<tr><td><a class="acc" ${enlace(a.codigo)}><b>${esc(a.codigo)}</b><span class="co">${esc(a.nombre)}</span></a></td><td class="num">${precio(u.c)}</td>${k.map(x => `<td class="num ${clase(x)}">${pct(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="note" style="margin-top:8px">Ordenadas por su cambio en ${y}. Solo mide el precio: no incluye dividendos en efectivo ni ajusta por dividendos en acciones.</p>`;
  }
  return { pedir, serie, montar, tablaCambios };
})();
