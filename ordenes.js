/* =====================================================================
   ordenes.js · QUIÉN QUIERE COMPRAR Y QUIÉN QUIERE VENDER (PANORAMA 593)
   Lee ordenes.json (boletín de ofertas y demandas de la Bolsa de Quito).
   Son órdenes PENDIENTES, no negociaciones: en una negociación siempre se
   compra y se vende la misma cantidad.
     verde = quieren comprar (demandas)   rojo = quieren vender (ofertas)
     azul  = la misma cantidad en los dos lados
   Barras verticales, separadas. Se ve un instrumento a la vez, o hasta 5
   con el botón "Comparar instrumentos" (según el ancho: 2 en el celular).
   PARA RETIRAR ESTE GRÁFICO DE LA WEB: borra ordenes.json del repositorio.
   Sin ese archivo el gráfico no aparece en ninguna página y lo demás sigue igual.
   ===================================================================== */
const O593 = (() => {
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const MESES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  const fecha = f => { const [a, m, d] = f.split("-"); return `${+d} ${MESES[m - 1]} ${a}`; };
  const num = x => Number(x).toLocaleString("en-US");
  const precio = x => !x ? "—" : "$" + Number(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const suma = l => l.reduce((t, [n]) => t + n, 0), valor = l => l.reduce((t, [n, p]) => t + n * p, 0);
  const limpio = t => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  let guardado = null;
  const pedir = () => guardado ||= fetch("ordenes.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null);

  const texto = (c, v) => !c ? "Solo hay vendedores" : !v ? "Solo hay compradores" : c === v ? "Misma cantidad en los dos lados" : c > v ? "Más compra que venta" : "Más venta que compra";
  const PIE = "Fuente: Bolsa de Valores de Quito, boletín de ofertas y demandas. Son órdenes pendientes, no negociaciones cerradas.";
  // Cuántos se comparan a la vez: los que caben con 200 px cada uno, de 2 a TOPE
  const TOPE = 5, maximoEn = ancho => Math.max(2, Math.min(TOPE, Math.floor((ancho - 76) / 200)));

  // Resume un instrumento: l = órdenes de cada lado, n = acciones, u = dólares, p = mejor precio
  const lado = (l, mejor) => ({ l, n: suma(l), u: valor(l), p: l.length ? mejor(...l.map(y => y[1])) : 0 });
  const resumir = (k, x, info = {}) => ({ k, n: info.n || x.n, p: info.p, c: lado(x.c, Math.max), v: lado(x.v, Math.min) });

  // Marcas del eje: números redondos de 0 al máximo
  function marcas(m) {
    const b = m / 4 || 1, d = 10 ** Math.floor(Math.log10(b)), paso = Math.max(1, [1, 2, 2.5, 5, 10].find(x => x * d >= b) * d);
    return Array.from({ length: Math.ceil(m / paso) + 1 }, (_, i) => i * paso);
  }

  // Barras verticales. xs = instrumentos; u = "n" (acciones) o "u" (dólares)
  function grafico(xs, u) {
    const f = x => (u === "u" ? "$" : "") + num(Math.round(x)), ejes = marcas(Math.max(...xs.flatMap(x => [x.c[u], x.v[u]]))), tope = ejes.at(-1);
    const una = (x, k) => {
      const s = x[k], compra = k === "c", clase = x.c[u] === x.v[u] ? "eq" : compra ? "co" : "ve", nombre = compra ? "Compra" : "Venta";
      if (!s.n) return `<div class="ov-c"><span class="ov-0">Sin órdenes</span></div>`;
      return `<div class="ov-c"><button type="button" class="ov-b ${clase}" data-ov="${esc(x.k)}|${k}" aria-pressed="false" style="height:${Math.max(1, s[u] / tope * 100).toFixed(2)}%" aria-label="${esc(x.k)}, ${nombre.toLowerCase()}: ${num(s.n)} acciones, $${num(Math.round(s.u))}. Ver órdenes"><b class="num">${f(s[u])}</b><span class="ov-i"><b>${esc(x.k)} · ${nombre}</b>${num(s.n)} acciones<br>$${num(Math.round(s.u))}<br>${s.l.length} ${s.l.length === 1 ? "orden" : "órdenes"}, ${compra ? "hasta" : "desde"} ${precio(s.p)}</span></button></div>`;
    };
    const pie = (x, k) => `<span><b class="${k === "c" ? "up" : "dn"}">${k === "c" ? "Compra" : "Venta"}</b>${x[k].n ? `<small><span>${k === "c" ? "hasta" : "desde"}</span> <span>${precio(x[k].p)}</span></small>` : ""}</span>`;
    return `<div class="ov-g${xs.length > 1 ? " varios" : ""}"><div class="ov-e" aria-hidden="true">${ejes.map(e => `<span style="bottom:${e / tope * 100}%">${f(e)}</span>`).join("")}</div>
      <div class="ov-a">${ejes.map(e => `<i style="bottom:${e / tope * 100}%"></i>`).join("")}<div class="ov-z">${xs.map(x => `<div class="ov-p">${una(x, "c")}${una(x, "v")}</div>`).join("")}</div></div>
      <div class="ov-x">${xs.map(x => `<div><div class="ov-n">${pie(x, "c")}${pie(x, "v")}</div>${xs.length > 1 ? `<p><b>${esc(x.k)}</b>${esc(x.n)}</p>` : ""}</div>`).join("")}</div></div>`;
  }
  const leyenda = xs => `<p class="od-l"><span><i class="co"></i>Quieren comprar</span><span><i class="ve"></i>Quieren vender</span>${xs.some(x => x.c.n === x.v.n) ? `<span><i class="eq"></i>Misma cantidad</span>` : ""}</p>`;
  const unidades = u => `<div class="ov-u" role="group" aria-label="Medir en">${[["n", "Acciones"], ["u", "Dólares"]].map(([k, t]) => `<button type="button" data-u="${k}" aria-pressed="${u === k}">${t}</button>`).join("")}</div>`;
  const tabla = (t, s, k) => `<div><h5 class="${k}">${t}: <span class="num">${num(s.n)}</span> acciones</h5>${s.l.length ? `<table><thead><tr><th>Precio</th><th>Acciones</th></tr></thead><tbody>${s.l.map(([n, p]) => `<tr><td class="num">${precio(p)}</td><td class="num">${num(n)}</td></tr>`).join("")}</tbody></table>` : `<p class="by">Sin órdenes ese día.</p>`}</div>`;

  // Panel de Mercados. infoDe(código) = { n: nombre, p: último cierre }; destacadas = códigos que van primero
  function panel(host, datos, infoDe, enlace, destacadas = []) {
    const d = datos?.dias?.at(-1); if (!d) return;
    const lugar = x => destacadas.includes(x.k) ? 0 : 1;
    const todos = Object.entries(d.p).map(([k, x]) => resumir(k, x, infoDe(k)))
      .sort((a, b) => lugar(a) - lugar(b) || (b.c.n && b.v.n ? 1 : 0) - (a.c.n && a.v.n ? 1 : 0) || (b.c.u + b.v.u) - (a.c.u + a.v.u));
    if (!todos.length) return;
    const sin = destacadas.filter(k => !d.p[k]).map(k => ({ k, ...infoDe(k) }));     // destacadas sin órdenes ese día
    let i = 0, comparar = false, elegidos = [], u = "n", abierta = "";
    const grupo = (t, l) => l.length ? `<optgroup label="${t}">${l.map(x => `<option value="${todos.indexOf(x)}">${esc(x.k)} · ${esc(x.n)}</option>`).join("")}</optgroup>` : "";
    const fila = x => `<label class="ov-f" data-t="${esc(limpio(x.k + " " + x.n))}"><input type="checkbox" value="${esc(x.k)}"${x.c ? "" : " disabled data-sin"}><span><b>${esc(x.k)}</b><small>${esc(x.n)}</small></span><span class="num">${precio(x.p)}</span></label>`;
    const lista = (t, l) => l.length ? `<div class="ov-gr"><h5>${t}</h5>${l.map(fila).join("")}</div>` : "";
    const des = todos.filter(x => !lugar(x)), otros = todos.filter(lugar);

    host.innerHTML = `<figure class="graf od"><div class="g-cab ov-cab"><div><h4>Quién quiere comprar y quién quiere vender</h4><p class="g-sub">Órdenes pendientes al ${fecha(d.fecha)}.</p></div><button type="button" class="btn ghost ov-m" aria-expanded="false">Comparar instrumentos</button></div>
      <label class="ov-s">Elige un instrumento<select>${grupo("Acciones destacadas", des)}${grupo(des.length ? "Otros instrumentos" : "Instrumentos", otros)}</select></label>
      <div class="ov-w"><div class="ov-l" hidden><input type="search" placeholder="Buscar por nombre o código" aria-label="Buscar instrumento"><p class="ov-q" aria-live="polite"></p>
        <div class="ov-r">${lista("Acciones destacadas", [...des, ...sin])}${lista(des.length ? "Otros instrumentos" : "Instrumentos", otros)}<p class="by ov-no" hidden>No hay instrumentos con ese nombre.</p></div></div>
        <div class="ov-v"></div></div><figcaption class="g-pie">${PIE}</figcaption></figure>`;
    const maximo = () => maximoEn(host.clientWidth);
    const $ = q => host.querySelector(q), vista = $(".ov-v"), marca = [...host.querySelectorAll(".ov-r input")];

    const detalle = () => {
      const [k, s] = abierta.split("|"), x = todos.find(y => y.k === k), z = $(".ov-d");
      host.querySelectorAll("[data-ov]").forEach(b => b.setAttribute("aria-pressed", b.dataset.ov === abierta));
      z.innerHTML = x ? tabla(`${esc(k)}, quieren ${s === "c" ? "comprar" : "vender"}`, x[s], s === "c" ? "up" : "dn") : `<p class="by">Pulsa una barra para ver sus órdenes, precio por precio.</p>`;
    };
    const pinta = () => {
      if (comparar) elegidos = elegidos.slice(0, maximo());
      const xs = comparar ? elegidos.map(k => todos.find(x => x.k === k)) : [todos[i]], x = xs[0];
      if (!xs.some(y => abierta.startsWith(y.k + "|"))) abierta = "";
      const titulo = comparar ? "" : `<div class="ov-t"><h5><a ${enlace(x.k)}>${esc(x.k)} · ${esc(x.n)}</a></h5><p class="by">${x.p ? `Último cierre <b class="num">${precio(x.p)}</b> · ` : ""}${texto(x.c.n, x.v.n)}</p></div>`;
      vista.innerHTML = !xs.length ? `<p class="empty">Elige un instrumento de la lista.</p>`
        : `<div class="ov-h">${titulo || leyenda(xs)}${unidades(u)}</div>${comparar ? "" : leyenda(xs)}${grafico(xs, u)}`
          + (comparar ? "" : `<div class="g-pag ov-nav"><button type="button" data-ir="-1" aria-label="Instrumento anterior">‹ Anterior</button><span aria-live="polite">${i + 1} de ${todos.length}</span><button type="button" data-ir="1" aria-label="Instrumento siguiente">Siguiente ›</button></div>`)
          + `<div class="ov-d"></div>`;
      if (xs.length) detalle();
      $("select").value = i;
      marca.forEach(m => { m.checked = elegidos.includes(m.value); m.disabled = "sin" in m.dataset || (!m.checked && elegidos.length >= maximo()); });
      $(".ov-q").textContent = `${elegidos.length} de ${maximo()} elegidos.` + (elegidos.length >= maximo() ? " Quita uno para elegir otro." : "");
    };
    pinta();

    $("select").addEventListener("change", e => { i = +e.target.value; pinta(); });
    $(".ov-m").addEventListener("click", e => {
      comparar = !comparar; elegidos = comparar ? [todos[i].k] : [];
      u = comparar ? "u" : "n";                            // en dólares se pueden comparar precios muy distintos
      e.currentTarget.textContent = comparar ? "Ver uno a la vez" : "Comparar instrumentos";
      e.currentTarget.setAttribute("aria-expanded", comparar);
      $(".ov-l").hidden = !comparar; $(".ov-s").hidden = comparar; $(".ov-w").classList.toggle("dos", comparar); pinta();
    });
    $(".ov-r").addEventListener("change", e => {
      const k = e.target.value; elegidos = e.target.checked ? [...elegidos, k] : elegidos.filter(y => y !== k);
      pinta();
    });
    $("input[type=search]").addEventListener("input", e => {
      const t = limpio(e.target.value.trim()); let n = 0;
      host.querySelectorAll(".ov-gr").forEach(g => { let v = 0; g.querySelectorAll(".ov-f").forEach(l => { l.hidden = !l.dataset.t.includes(t); v += !l.hidden; }); g.hidden = !v; n += v; });
      $(".ov-no").hidden = n > 0;
    });
    vista.addEventListener("click", e => {
      const b = e.target.closest("[data-ov],[data-ir],[data-u]"); if (!b) return;
      if (b.dataset.ov) { abierta = abierta === b.dataset.ov ? "" : b.dataset.ov; detalle(); return; }
      if (b.dataset.ir) i = (i + +b.dataset.ir + todos.length) % todos.length; else u = b.dataset.u;
      pinta(); vista.querySelector(b.dataset.ir ? `[data-ir="${b.dataset.ir}"]` : `[data-u="${u}"]`).focus({ preventScroll: true });
    });
    let antes = maximo();                                  // al girar el celular o cambiar el tamaño de la ventana
    new ResizeObserver(() => { if (maximo() !== antes) { antes = maximo(); if (comparar) pinta(); } }).observe(host);
  }

  // Ficha de una acción: sus barras y la lista de órdenes
  function ficha(host, datos, codigo) {
    const d = datos?.dias?.at(-1); if (!d?.p[codigo]) return;
    const x = resumir(codigo, d.p[codigo]);
    host.innerHTML = `<figure class="graf od"><div class="g-cab"><div><h4>Quién quiere comprar y quién quiere vender</h4><p class="g-sub">Número de acciones en órdenes pendientes al ${fecha(d.fecha)}. ${texto(x.c.n, x.v.n)}.</p></div></div>${leyenda([x])}
      <div class="ov-fi">${grafico([x], "n")}</div><div class="od-o">${tabla("Quieren comprar", x.c, "up")}${tabla("Quieren vender", x.v, "dn")}</div>${porDia(dias(datos, codigo))}<figcaption class="g-pie">${PIE}</figcaption></figure>`;
  }
  const dias = (datos, k) => datos.dias.filter(d => d.p[k]).map(d => [d.fecha, suma(d.p[k].c), suma(d.p[k].v)]);

  // Barras por día, compra y venta lado a lado (aparecen cuando hay 2 días o más). l = [[fecha, compra, venta]]
  function porDia(l) {
    if (l.length < 2) return "";
    const W = 900, H = 230, izq = 58, aba = 24, arr = 8, m = Math.max(...l.flatMap(x => [x[1], x[2]])), paso = (W - izq) / l.length, w = Math.min(26, paso * .38);
    const y = n => arr + (1 - n / m) * (H - arr - aba), cada = Math.ceil(l.length / 7);
    const r = (x, n, k) => n ? `<rect x="${x.toFixed(1)}" y="${y(n).toFixed(1)}" width="${w.toFixed(1)}" height="${(H - aba - y(n)).toFixed(1)}" fill="var(--${k})"/>` : "";
    return `<div class="od-d"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Órdenes de compra y de venta de cada día">
      ${[1, .5].map(k => `<line x1="${izq}" x2="${W}" y1="${y(m * k)}" y2="${y(m * k)}" stroke="var(--line)"/><text x="${izq - 8}" y="${y(m * k) + 4}" text-anchor="end">${num(Math.round(m * k))}</text>`).join("")}<line x1="${izq}" x2="${W}" y1="${H - aba}" y2="${H - aba}" stroke="var(--ink)"/>
      ${l.map(([f, c, v], i) => { const x = izq + paso * (i + .5);
        return `<g><title>${fecha(f)}: compra ${num(c)}, venta ${num(v)}</title><rect x="${(x - paso / 2).toFixed(1)}" y="0" width="${paso.toFixed(1)}" height="${H - aba}" fill="transparent"/>${r(x - w - 1, c, c === v ? "cel" : "up")}${r(x + 1, v, c === v ? "cel" : "dn")}</g>${i % cada ? "" : `<text x="${x}" y="${H - 6}" text-anchor="middle">${fecha(f).slice(0, -5)}</text>`}`; }).join("")}</svg></div>`;
  }
  return { pedir, panel, ficha, porDia };
})();
