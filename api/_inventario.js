// api/_inventario.js
// 📦 Inventario en la app (Víctor 2026-12-28): Gabriela, Diana y Víctor (Admin)
// ven y corrigen las cantidades sin entrar a Airtable, y le preguntan a DiMa si
// alcanza para un evento.
// - GET  /api/dashboard-eventos?vista=inventario[&fecha=YYYY-MM-DD]: artículos y,
//   con fecha, cuánto está apartado por eventos AUTORIZADOS ese día.
// - POST /api/dashboard-eventos accion inventario_guardar / inventario_nuevo.
// - revisarPiezas: lo que usa DiMa (herramienta revisar_inventario). Las cuentas
//   las hace el servidor con las reglas del semáforo (api/_agenda.js), no el modelo.
// Cada cambio queda en INVENTARIO.Historial (fecha · quién: antes → ahora).

const { CATEGORIAS, ventanaOcupacion } = require('./_productos');
const { cargarEventosCercanos, evaluarDisponibilidad, usoPorPool, poolDe, todasLasPaginas, NIVELES, TITULOS } = require('./_agenda');

const AIRTABLE_BASE_ID = 'appkpCfDADzQJ5G9H';
const TABLA = 'tblG7pqvkyGTzBxx0';
const MAX_CANTIDAD = 100000;
const MAX_PIEZAS = 40;
const MAX_HISTORIAL = 40;
const INSUMO = 'Insumo El Vaso Maíz'; // no es categoría de Airtable: son los artículos "Vaso Maíz - …"
const PREFIJO_INSUMO = 'Vaso Maíz - ';
// 'Copa' es el requisito genérico de los paquetes y el salón no se cuenta en piezas.
const CATEGORIAS_EDITABLES = Object.keys(CATEGORIAS).filter(c => c !== 'Copa' && c !== 'Casa Isabella');

const normal = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim();
const hoyCuliacan = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mazatlan' }).format(new Date());
const fechaValida = (f) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f || '')) return false;
  const d = new Date(`${f}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
};

async function airtable(ruta, opciones = {}) {
  const res = await fetch(`https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${ruta}`, {
    ...opciones,
    headers: { Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`Airtable error ${res.status}: ${await res.text()}`);
  return res.json();
}

const aArticulo = (r) => ({
  id: r.id,
  nombre: r.fields.Item || '',
  categoria: r.fields.Categoria || (normal(r.fields.Item).startsWith('vaso maiz') ? INSUMO : 'Sin categoría'),
  total: r.fields.Cantidad_Total || 0,
  ultimoCambio: String(r.fields.Historial || '').trim().split('\n').pop(),
});

// Todos los artículos (mobiliario e insumos), sin el salón.
async function leerInventario() {
  const registros = await todasLasPaginas(`${TABLA}?filterByFormula=${encodeURIComponent('{Item} != ""')}`);
  return registros.map(aArticulo).filter(a => a.categoria !== 'Casa Isabella')
    .sort((a, b) => a.categoria.localeCompare(b.categoria, 'es') || a.nombre.localeCompare(b.nombre, 'es'));
}

// Eventos autorizados que tienen ocupada esa categoría en la fecha.
function ocupanEn(fecha, categoria, eventos) {
  const v = ventanaOcupacion({ fecha }, categoria);
  return eventos.filter(o => {
    if (o.autorizacion !== 'SI' || o.recogido) return false;
    const w = ventanaOcupacion(o, categoria);
    return v && w && v.desde < w.hasta && w.desde < v.hasta;
  });
}

// Agrega a cada artículo lo apartado (con modelo y color asignados) y lo libre.
// grupos: por categoría, lo apartado en total; "sinAsignar" son piezas de paquetes
// a las que todavía no se les elige modelo y color, así que no salen en ningún artículo.
function apartadoEn(fecha, articulos, eventos) {
  const lista = articulos.map(a => {
    const apartado = ocupanEn(fecha, a.categoria, eventos)
      .reduce((t, o) => t + o.articulos.filter(x => x.id === a.id).reduce((s, x) => s + x.cantidad, 0), 0);
    return { ...a, apartado, libre: a.total - apartado };
  });
  const grupos = {};
  for (const a of lista) {
    if (!CATEGORIAS[a.categoria]) continue;
    const pool = poolDe(a.categoria);
    const g = grupos[pool] = grupos[pool] || { total: 0, asignado: 0 };
    g.total += a.total;
    g.asignado += a.apartado;
  }
  for (const [pool, g] of Object.entries(grupos)) {
    const quienes = ocupanEn(fecha, pool, eventos).filter(o => usoPorPool(o)[pool]);
    g.apartado = Math.max(g.asignado, quienes.reduce((t, o) => t + usoPorPool(o)[pool], 0));
    g.sinAsignar = g.apartado - g.asignado;
    g.libre = g.total - g.apartado;
    g.eventos = quienes.map(o => o.folio).filter(Boolean);
    delete g.asignado;
  }
  // Autorizados de ese día sin productos registrados: no se sabe qué se llevan.
  const sinProductos = eventos.filter(o => o.fecha === fecha && o.autorizacion === 'SI' && !o.recogido && !o.productos.length && !o.articulos.length && o.negocio !== 'El Vaso Maiz').map(o => o.folio || 'sin folio');
  return { articulos: lista, grupos, sinProductos };
}

async function vistaInventario(fecha) {
  if (fecha && !fechaValida(fecha)) return { error: 'Esa fecha no existe.' };
  const articulos = await leerInventario();
  const base = { categorias: [...CATEGORIAS_EDITABLES, INSUMO], insumo: INSUMO };
  if (!fecha) return { ...base, articulos };
  return { ...base, fecha, ...apartadoEn(fecha, articulos, await cargarEventosCercanos(fecha)) };
}

// ---------- Cambios ----------
const cantidadValida = (v) => {
  if (v === '' || v === null || v === undefined || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= MAX_CANTIDAD ? n : null;
};
function renglon(quien, texto) {
  const cuando = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mazatlan', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  return `${cuando} · ${quien || 'Equipo'}: ${texto}`;
}

// "anterior" es lo que veía en pantalla: si alguien lo cambió mientras tanto, no se pisa.
async function guardarCantidad(colaborador, { id, total, anterior }) {
  if (!/^rec[A-Za-z0-9]{14}$/.test(id || '')) return { error: 'Artículo no válido.' };
  const n = cantidadValida(total);
  if (n === null) return { error: 'La cantidad debe ser un número entero, de 0 en adelante.' };
  const r = await airtable(`${TABLA}/${id}`);
  const actual = r.fields.Cantidad_Total || 0;
  if (cantidadValida(anterior) !== actual) {
    return { error: `Alguien ya lo cambió: ahora dice ${actual}. Revisa y vuelve a guardar.`, codigo: 409 };
  }
  if (n === actual) return { articulo: aArticulo(r) };
  const historial = [...String(r.fields.Historial || '').split('\n').filter(Boolean), renglon(colaborador.nombre, `${actual} → ${n}`)].slice(-MAX_HISTORIAL).join('\n');
  const fields = { Cantidad_Total: n, Historial: historial };
  await airtable(TABLA, { method: 'PATCH', body: JSON.stringify({ records: [{ id, fields }] }) });
  return { articulo: aArticulo({ id, fields: { ...r.fields, ...fields } }) };
}

async function nuevoArticulo(colaborador, { nombre, categoria, total }) {
  let item = String(nombre || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (item.length < 2) return { error: 'Escribe el nombre del artículo, con modelo y color.' };
  const esInsumo = categoria === INSUMO;
  if (!esInsumo && !CATEGORIAS_EDITABLES.includes(categoria)) return { error: 'Elige la categoría.' };
  const n = cantidadValida(total);
  if (n === null) return { error: 'La cantidad debe ser un número entero, de 0 en adelante.' };
  if (esInsumo && !normal(item).startsWith('vaso maiz')) item = PREFIJO_INSUMO + item;
  const repetido = (await leerInventario()).find(a => normal(a.nombre) === normal(item));
  if (repetido) return { error: `Ya existe "${repetido.nombre}" con ${repetido.total}. Cambia ahí la cantidad.`, codigo: 409 };
  const fields = { Item: item, Tipo: esInsumo ? 'Consumible' : 'Reutilizable', Cantidad_Total: n, Historial: renglon(colaborador.nombre, `alta con ${n}`) };
  if (!esInsumo) fields.Categoria = categoria;
  const d = await airtable(TABLA, { method: 'POST', body: JSON.stringify({ records: [{ fields }] }) });
  return { articulo: aArticulo({ id: d.records[0].id, fields }) };
}

const ACCIONES = { inventario_guardar: guardarCantidad, inventario_nuevo: nuevoArticulo };

// ---------- DiMa: ¿alcanza para un evento? ----------
const HERRAMIENTA = {
  name: 'revisar_inventario',
  description: 'Consulta el INVENTARIO real. Sin fecha: cuántas piezas hay de cada artículo de las categorías pedidas. Con fecha y piezas: revisa si alcanza para un evento ese día contra los eventos autorizados y devuelve el veredicto ya calculado. Sirve para sillas, mesas, manteles, copas, platos, decoración e insumos de El Vaso Maíz.',
  input_schema: {
    type: 'object',
    properties: {
      fecha: { type: 'string', description: 'Día del evento, YYYY-MM-DD. Omitir si solo preguntan cuántas hay.' },
      hora_inicio: { type: 'string', description: 'Hora de inicio HH:MM en 24 h, si la dijeron.' },
      piezas: {
        type: 'array',
        description: 'Lo que se quiere consultar o llevar al evento, un renglón por modelo y color.',
        items: {
          type: 'object',
          properties: {
            categoria: { type: 'string', enum: [...CATEGORIAS_EDITABLES, INSUMO] },
            articulo: { type: 'string', description: 'Modelo y color, como lo dijeron (ej. "globo dorada", "azul rey"). Omitir si no lo dijeron.' },
            cantidad: { type: 'integer', description: 'Piezas que se necesitan. Omitir si solo preguntan cuántas hay.' },
          },
          required: ['categoria'],
        },
      },
    },
    required: ['piezas'],
  },
};

// Artículos de la categoría que coinciden con lo que dijeron (todas las palabras).
function buscar(articulos, categoria, texto) {
  const deCategoria = articulos.filter(a => a.categoria === categoria);
  const t = normal(texto);
  if (!t) return deCategoria;
  const exacto = deCategoria.filter(a => normal(a.nombre) === t);
  if (exacto.length) return exacto;
  const palabras = t.split(' ');
  return deCategoria.filter(a => { const n = normal(a.nombre).split(' '); return palabras.every(p => n.includes(p)); });
}

// Devuelve el texto para DiMa. ahora: solo para pruebas.
async function revisarPiezas({ fecha, hora_inicio: hora, piezas } = {}, ahora = Date.now()) {
  if (fecha && !fechaValida(fecha)) return 'Fecha no válida: pide el día, mes y año.';
  if (fecha && fecha < hoyCuliacan()) return `La fecha ${fecha} ya pasó: confirma el año.`;
  const pedidas = (Array.isArray(piezas) ? piezas : []).slice(0, MAX_PIEZAS).filter(p => p && HERRAMIENTA.input_schema.properties.piezas.items.properties.categoria.enum.includes(p.categoria));
  if (!pedidas.length) return 'Falta decir qué artículos revisar.';
  const inventario = await leerInventario();
  const otros = fecha ? await cargarEventosCercanos(fecha) : [];
  const { articulos, grupos, sinProductos } = fecha ? apartadoEn(fecha, inventario, otros) : { articulos: inventario, grupos: {}, sinProductos: [] };
  const lineas = [];
  const paraEvaluar = [];
  let porDefinir = false, insuficiente = false;

  for (const p of pedidas) {
    const hallados = buscar(articulos, p.categoria, p.articulo);
    const cantidad = Number.isInteger(p.cantidad) && p.cantidad > 0 ? p.cantidad : 0;
    const nombre = `${p.categoria}${p.articulo ? ` "${String(p.articulo).slice(0, 80)}"` : ''}`;
    const detalle = (a) => `${a.nombre}: hay ${a.total}${fecha && CATEGORIAS[a.categoria] ? `, apartadas ${a.apartado}, libres ${a.libre}` : ''}`;
    if (!hallados.length) {
      const todos = articulos.filter(a => a.categoria === p.categoria);
      lineas.push(`${nombre}: NO está en el inventario.${todos.length ? ` De ${p.categoria} sí hay: ${todos.map(detalle).join('; ')}.` : ' No hay nada contado de esa categoría.'}`);
      porDefinir = true;
      continue;
    }
    lineas.push(`${nombre}${cantidad ? ` (se necesitan ${cantidad})` : ''}: ${hallados.map(detalle).join('; ')}.`);
    if (!cantidad) continue;
    if (p.categoria === INSUMO) {
      // Los insumos se gastan: no se apartan por fecha, solo se compara con lo que hay.
      const hay = hallados.reduce((t, a) => t + a.total, 0);
      if (hallados.length > 1) porDefinir = true;
      else if (cantidad > hay) { insuficiente = true; lineas.push(`  Faltan ${cantidad - hay}: hay que comprar (o todavía no se cuenta).`); }
      continue;
    }
    if (hallados.length === 1) paraEvaluar.push({ id: hallados[0].id, nombre: hallados[0].nombre, categoria: p.categoria, cantidad });
    else {
      paraEvaluar.push({ id: '', nombre: p.categoria, categoria: p.categoria, cantidad });
      const libres = hallados.reduce((t, a) => t + Math.max(0, fecha ? a.libre : a.total), 0);
      if (cantidad > libres) { insuficiente = true; lineas.push(`  Ni juntando todos esos modelos alcanza: ${libres} disponibles, faltan ${cantidad - libres}.`); }
      else { porDefinir = true; lineas.push('  Falta elegir modelo y color: juntando varios sí alcanza, pero revisa cada color por separado.'); }
    }
  }

  if (!fecha) {
    if (paraEvaluar.length || insuficiente) lineas.push('Sin fecha no se puede saber qué está apartado: pide el día del evento para dar el veredicto.');
    return lineas.join('\n');
  }

  for (const pool of new Set(pedidas.map(p => poolDe(p.categoria)))) {
    const g = grupos[pool];
    if (g && g.sinAsignar > 0) lineas.push(`OJO ${pool}: otros eventos (${g.eventos.join(', ')}) tienen ${g.sinAsignar} apartadas sin modelo y color elegido; los libres por color pueden ser menos. Libres de ${pool} en total: ${g.libre}.`);
  }
  let nivel = 'verde';
  if (paraEvaluar.length) {
    // Dos renglones del mismo artículo se suman para revisarlos juntos.
    const juntos = [];
    for (const a of paraEvaluar) { const igual = a.id && juntos.find(x => x.id === a.id); if (igual) igual.cantidad += a.cantidad; else juntos.push(a); }
    const ev = { id: '', fecha, horaInicio: /^\d{2}:\d{2}$/.test(hora || '') ? hora : '', productos: [], articulos: juntos };
    const r = evaluarDisponibilidad(ev, { otros, inventario, ahora });
    nivel = r.nivel;
    lineas.push(...r.motivos.map(m => `• ${m.texto}`));
  } else if (sinProductos.length) nivel = 'amarillo';
  if (insuficiente && nivel === 'verde') nivel = 'amarillo';
  if (porDefinir && nivel === 'verde') {
    lineas.push('VEREDICTO: ⚪ Por definir. Falta aclarar modelo, color o artículo antes de decir que sí.');
  } else if (pedidas.some(p => p.cantidad > 0)) {
    lineas.push(`VEREDICTO: ${NIVELES[nivel]} · ${TITULOS[nivel]}`);
  }
  return lineas.join('\n');
}

module.exports = { vistaInventario, ACCIONES, HERRAMIENTA, revisarPiezas, apartadoEn, INSUMO, hoyCuliacan };
