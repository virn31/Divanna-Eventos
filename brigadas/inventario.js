// 📦 Inventario en el dashboard (api/_inventario.js): ver y corregir cantidades,
// dar de alta artículos y ver qué queda libre en una fecha.
window.DimaInventario = (function(){
  let o = null;          // { api, esc, contenedor, preguntar }
  let datos = null;
  let fecha = '';
  let texto = '';
  let cargando = false;
  const abiertos = new Set();
  const cambios = new Map(); // id -> lo escrito sin guardar

  const normal = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const sumar = (lista, campo) => lista.reduce((t, a) => t + a[campo], 0);
  const $ = (sel) => o.contenedor.querySelector(sel);
  const enviar = (cuerpo) => o.api('/api/dashboard-eventos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });

  function iniciar(opciones){
    o = opciones;
    o.contenedor.addEventListener('click', clic);
    o.contenedor.addEventListener('input', escribir);
    // toggle no burbujea: se escucha en captura para recordar qué categorías están abiertas.
    o.contenedor.addEventListener('toggle', (ev) => {
      const g = ev.target;
      if(!g.matches || !g.matches('.inv-grupo') || texto) return;
      if(g.open) abiertos.add(g.dataset.cat); else abiertos.delete(g.dataset.cat);
    }, true);
  }

  async function cargar(){
    if(!o || cargando) return;
    cargando = true;
    if(!datos) o.contenedor.innerHTML = '<div class="loader"><span class="spinner"></span> Cargando inventario…</div>';
    try {
      datos = await o.api('/api/dashboard-eventos?vista=inventario' + (fecha ? '&fecha=' + fecha : ''));
      pintar();
    } catch(e){
      if(e.message === 'sesion') return;
      if(!datos) o.contenedor.innerHTML = '<div class="empty-state">📡<br>No se pudo cargar el inventario. <button class="instr-guardar" data-inv="recargar">Reintentar</button></div>';
      else aviso('⚠️ ' + (e.message || 'No se pudo actualizar.'));
    } finally { cargando = false; }
  }
  function aviso(t){ const m = $('.inv-aviso'); if(m) m.textContent = t; }

  function pintar(){
    const e = o.esc;
    o.contenedor.innerHTML = `
      <h2 class="section-title">📦 Inventario</h2>
      <div class="evento-sub">Corrige aquí las cantidades cuando cuentes, se rompa algo o compren más. DiMa usa estos números para saber si alcanza.</div>
      <div class="hist-card" style="margin-top:12px;">
        <b>¿Qué queda libre un día?</b>
        <div class="instr-fila inv-dia"><div>${FechaDMA.campo('inv-fecha', fecha)}</div>
          <button class="instr-guardar" data-inv="ver-dia">Ver ese día</button>
          ${fecha ? '<button class="entrenar-sec inv-sec" data-inv="quitar-dia">Quitar fecha</button>' : ''}
          <button class="msgcli-enviar" data-inv="dima">💬 ¿Alcanza? Pregúntale a DiMa</button></div>
        ${(datos.sinProductos || []).length ? `<div class="motivo aviso-fuera">Ese día hay eventos autorizados sin productos registrados (${e(datos.sinProductos.join(', '))}): revisa a mano lo que se llevan.</div>` : ''}
      </div>
      <details class="entrenar inv-alta"><summary>➕ Agregar un artículo nuevo</summary>
        <div class="entrenar-fila"><select class="inv-campo inv-n-cat"><option value="">Categoría…</option>${datos.categorias.map(c => `<option>${e(c)}</option>`).join('')}</select>
          <input class="inv-campo inv-n-nombre" maxlength="120" placeholder="Nombre con modelo y color, ej. Mantel - Vino">
          <input class="inv-campo inv-n-total" type="number" inputmode="numeric" min="0" step="1" placeholder="Cantidad">
          <button data-inv="crear">Agregar</button></div>
        <div class="instr-msg inv-n-msg"></div></details>
      <div class="buscar-ev"><input type="search" class="inv-buscar" placeholder="Buscar: silla, mantel azul, copa…" autocomplete="off" aria-label="Buscar en el inventario" value="${e(texto)}"></div>
      <div class="instr-msg inv-aviso" role="status"></div>
      <div class="inv-lista"></div>`;
    pintarLista();
  }

  function pintarLista(){
    const e = o.esc;
    const palabras = normal(texto).split(/\s+/).filter(Boolean);
    const visibles = datos.articulos.filter(a => { const n = normal(a.nombre + ' ' + a.categoria); return palabras.every(p => n.includes(p)); });
    const grupos = new Map();
    visibles.forEach(a => { if(!grupos.has(a.categoria)) grupos.set(a.categoria, []); grupos.get(a.categoria).push(a); });
    // Los insumos de El Vaso Maíz van al final.
    const orden = [...grupos.keys()].sort((x, y) => (x === datos.insumo) - (y === datos.insumo) || x.localeCompare(y, 'es'));
    $('.inv-lista').innerHTML = orden.map(cat => {
      const lista = grupos.get(cat);
      const pool = cat.startsWith('Copa ') ? 'Copa' : cat;
      const g = datos.fecha && datos.grupos ? datos.grupos[pool] : null;
      const resumen = cat === datos.insumo ? `${lista.length} artículos` : datos.fecha ? `${sumar(lista, 'libre')} libres de ${sumar(lista, 'total')}` : `${sumar(lista, 'total')} piezas`;
      return `<details class="inv-grupo" data-cat="${e(cat)}" ${texto || abiertos.has(cat) ? 'open' : ''}>
        <summary><span>${e(cat)}</span><b>${resumen}</b></summary>
        ${g && g.sinAsignar > 0 ? `<div class="motivo aviso-fuera">Además hay ${g.sinAsignar} ${e(pool.toLowerCase())} apartadas sin modelo y color elegido (${e(g.eventos.join(', '))}). Libres de verdad: ${g.libre}.</div>` : ''}
        ${lista.map(a => fila(a)).join('')}</details>`;
    }).join('') || '<div class="empty-state">No encontré ese artículo.</div>';
  }

  function fila(a){
    const e = o.esc;
    const escrito = cambios.has(a.id) ? cambios.get(a.id) : a.total;
    const conFecha = datos.fecha && a.categoria !== datos.insumo;
    return `<div class="inv-fila" data-id="${e(a.id)}"><div class="inv-nombre">${e(a.nombre)}
        ${conFecha ? `<small class="${a.libre < 0 ? 'inv-falta' : ''}">${a.apartado} apartadas · ${a.libre} libres</small><i class="inv-nivel ${a.libre < a.total * 0.25 ? 'bajo' : ''}" style="--n:${a.total > 0 ? Math.max(0, a.libre / a.total * 100) : 0}%;"></i>` : ''}
        ${a.ultimoCambio ? `<small>${e(a.ultimoCambio)}</small>` : ''}<small class="inv-msg"></small></div>
      <input class="inv-campo inv-total" type="number" inputmode="numeric" min="0" step="1" value="${e(escrito)}" aria-label="Cantidad de ${e(a.nombre)}">
      <button class="instr-guardar" data-inv="guardar" ${String(escrito) === String(a.total) ? 'hidden' : ''}>Guardar</button></div>`;
  }

  function escribir(ev){
    if(ev.target.matches('.inv-buscar')){ texto = ev.target.value.trim(); pintarLista(); return; }
    if(!ev.target.matches('.inv-total')) return;
    const caja = ev.target.closest('.inv-fila');
    const a = datos.articulos.find(x => x.id === caja.dataset.id);
    const igual = ev.target.value === String(a.total);
    if(igual) cambios.delete(a.id); else cambios.set(a.id, ev.target.value);
    caja.querySelector('[data-inv="guardar"]').hidden = igual;
  }

  async function clic(ev){
    const b = ev.target.closest('[data-inv]');
    if(!b) return;
    const accion = b.dataset.inv;
    if(accion === 'recargar') return cargar();
    if(accion === 'quitar-dia'){ fecha = ''; return cargar(); }
    if(accion === 'ver-dia'){
      const f = FechaDMA.leer($('.inv-fecha'));
      if(!f){ aviso('⚠️ Escribe la fecha como día/mes/año, ej. 15/01/27.'); return; }
      fecha = f; aviso('Revisando ese día…');
      return cargar();
    }
    if(accion === 'dima') return o.preguntar(datos.fecha || '');
    if(accion === 'guardar') return guardar(b);
    if(accion === 'crear') return crear(b);
  }

  async function guardar(b){
    const caja = b.closest('.inv-fila');
    const a = datos.articulos.find(x => x.id === caja.dataset.id);
    const msg = caja.querySelector('.inv-msg'), campo = caja.querySelector('.inv-total');
    if(campo.value.trim() === ''){ msg.textContent = '⚠️ Escribe la cantidad.'; return; }
    b.disabled = true; msg.textContent = 'Guardando…';
    try {
      const d = await enviar({ accion: 'inventario_guardar', id: a.id, total: campo.value.trim(), anterior: a.total });
      a.total = d.articulo.total; a.ultimoCambio = d.articulo.ultimoCambio;
      if(datos.fecha) a.libre = a.total - (a.apartado || 0);
      cambios.delete(a.id);
      // Con fecha se vuelve a leer para recalcular los libres de la categoría.
      if(datos.fecha) await cargar(); else pintarLista();
      aviso(`✅ ${a.nombre}: ${a.total}`);
    } catch(e){
      if(e.message === 'sesion') return;
      if(e.status === 409){ cambios.delete(a.id); await cargar(); aviso(`⚠️ ${a.nombre}: ${e.message}`); return; }
      msg.textContent = '⚠️ ' + (e.message || 'No se pudo guardar.');
      b.disabled = false;
    }
  }

  async function crear(b){
    const msg = $('.inv-n-msg');
    b.disabled = true; msg.textContent = 'Guardando…';
    try {
      const d = await enviar({ accion: 'inventario_nuevo', categoria: $('.inv-n-cat').value, nombre: $('.inv-n-nombre').value, total: $('.inv-n-total').value.trim() });
      abiertos.add(d.articulo.categoria);
      await cargar();
      aviso(`✅ Se agregó ${d.articulo.nombre}: ${d.articulo.total}`);
    } catch(e){
      if(e.message === 'sesion') return;
      msg.textContent = '⚠️ ' + (e.message || 'No se pudo agregar.');
      b.disabled = false;
    }
  }

  return { iniciar, cargar };
})();
