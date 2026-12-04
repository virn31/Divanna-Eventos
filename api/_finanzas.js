// api/_finanzas.js
// Reporte financiero del día (fase 3, decisión de Víctor 2026-10-29). Cada
// brigada (líder) o encargada lo hace al final del día desde la app:
// - gastos con foto del ticket y si se pagaron con dinero del negocio o propio
//   (el propio queda como reembolso pendiente) -> tabla GASTOS;
// - cobros recibidos en sus eventos (efectivo, transferencia, depósito) con
//   foto del comprobante -> tabla COBROS;
// - efectivo entregado a Diana e insumos usados o que sobraron -> REPORTES_DIA.
// Diana lo aprueba o pide aclaración en el dashboard; solo lo aprobado cuenta
// en el balance. Quién ve montos: Diana y Víctor todo; la gerente de El Vaso
// Maíz todo lo de El Vaso Maíz; quien reporta, lo suyo.
// Estados: Abierto (se está llenando) -> Enviado -> Aprobado, o Aclaración
// (Diana pide corregir; se puede editar y volver a enviar). Aprobado ya no cambia.

const { ROLES, COLABORADORES_TABLE, GERENCIAS, gerenciaDe, eleccionDeEvento } = require('./_sesion');
const { enviarRecibo, sheetsConfigurado } = require('./_sheets');
const { enviarTelegram, enviarTelegramEquipo } = require('./_telegram');
const { enviarPushEquipo } = require('./_push');
const { alcanceDe } = require('./_eventos');
const { cerrarSiTermino } = require('./_cargos');

const AIRTABLE_BASE_ID = 'appkpCfDADzQJ5G9H';
const TABLES = {
  REPORTES: 'tbllUK2N9ZDv2Bpdt',
  COBROS: 'tblb8ADFukpm6nRZV',
  GASTOS: 'tblfuEW0oiX4xTw7T',
  EVENTOS: 'tblzLAin65BZPP2c6',
};
const ESTADOS = { ABIERTO: 'Abierto', ENVIADO: 'Enviado', ACLARACION: 'Aclaración', APROBADO: 'Aprobado' };
const NEGOCIOS = { DV: 'Divanna Eventos', VM: 'El Vaso Maiz', AMBOS: 'Ambos' };
const CATEGORIAS = ['Combustible', 'Inventario', 'Brigada', 'Nomina', 'Remodelacion', 'Otros'];
// "Inversión personal" y "Remodelacion": nombres exactos de las opciones de Airtable (no se reembolsa la inversión personal).
const PAGADO_CON = ['Dinero del negocio', 'Dinero propio', 'Inversión personal'];
// GASTOS.Tipo: del evento, general del negocio o extra (pedido de Víctor 2026-11-07).
const TIPOS_GASTO = ['Evento', 'General', 'Extra'];
// De qué negocio es un gasto o cobro (Víctor 2026-11-10): se confirma siempre.
// Casa Isabella se guarda como Negocio = Divanna Eventos + casilla Casa_Isabella,
// para que siga sumando en los totales de Divanna (balance, historial, cuadre).
const CASA = 'Casa Isabella';
const NEGOCIOS_ELEGIR = ['Divanna Eventos', CASA, 'El Vaso Maiz'];
const NOMBRE_NEGOCIO = { 'Divanna Eventos': 'Divanna Eventos', [CASA]: 'Casa Isabella', 'El Vaso Maiz': 'El Vaso Maíz' };
// Campos de Airtable para la elección (o null si no es válida).
function camposNegocio(eleccion) {
  if (!NEGOCIOS_ELEGIR.includes(eleccion)) return null;
  return eleccion === CASA ? { Negocio: 'Divanna Eventos', Casa_Isabella: true } : { Negocio: eleccion, Casa_Isabella: false };
}
// Elección de un registro ya guardado (para mostrarla).
const eleccionDe = (f) => f.Casa_Isabella ? CASA : (f.Negocio || '');
// Negocio de un evento como elección: eleccionDeEvento en api/_sesion.js.
const FORMAS = ['Efectivo', 'Transferencia', 'Depósito'];
const MAX_MONTO = 1000000;
const MAX_FOTO_BYTES = 3 * 1024 * 1024;
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const DIAS_HISTORIAL = 14;

const ID = /^rec[A-Za-z0-9]{14}$/;
const esFecha = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t || '');

async function airtable(path, options = {}) {
  const res = await fetch(`https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`Airtable error ${res.status}: ${await res.text()}`);
  return res.json();
}

async function todas(path) {
  const registros = [];
  let offset = '';
  do {
    const data = await airtable(`${path}${path.includes('?') ? '&' : '?'}pageSize=100${offset ? '&offset=' + offset : ''}`);
    registros.push(...(data.records || []));
    offset = data.offset || '';
  } while (offset);
  return registros;
}

function hoyCuliacan() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mazatlan' }).format(new Date());
}
function sumarDias(iso, dias) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
const ahoraTexto = () => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mazatlan', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date());
const pesos = (n) => `$${Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`;

function monto(valor) {
  const n = Math.round(Number(String(valor == null ? '' : valor).replace(/[$,\s]/g, '')) * 100) / 100;
  return Number.isFinite(n) && n > 0 && n <= MAX_MONTO ? n : null;
}

// Gastos: cualquiera del equipo (Víctor 2026-11-10). El asistente solo anota
// gastos (sin cobros ni efectivo: no ve el dinero de los eventos).
const puedeReportar = (c) => c.rol === ROLES.LIDER || c.rol === ROLES.ENCARGADA || c.rol === ROLES.ASISTENTE;
const soloGastos = (c) => c.rol === ROLES.ASISTENTE || c.rol === ROLES.STAFF;
// Revisan reportes: Admin todo; la gerente de El Vaso Maíz y la de Divanna, lo
// de su negocio. Casa Isabella no: los reportes del día no separan el salón.
const negocioRevisa = (c) => c.gerente === GERENCIAS.VM ? NEGOCIOS.VM : c.gerente === GERENCIAS.DV ? NEGOCIOS.DV : null;
const veVasoMaiz = (c) => c.rol === ROLES.ADMIN || !!negocioRevisa(c);

// ---------- Lectura ----------

function aGasto(r) {
  const f = r.fields || {};
  const foto = (f.Attachments || [])[0];
  return {
    id: r.id,
    concepto: f.Concepto || '',
    monto: f.Monto || 0,
    categoria: f.Categoria || '',
    negocio: f.Negocio || '',
    negocioElegido: eleccionDe(f),
    negocioTexto: NOMBRE_NEGOCIO[eleccionDe(f)] || f.Negocio || '',
    pagadoCon: f.Pagado_Con || '',
    tipo: f.Tipo || '',
    reembolsado: !!f.Reembolsado,
    eventoId: (f.Evento_Relacionado || [])[0] || '',
    reporteId: (f.Reporte || [])[0] || '',
    reportadoPor: (f.Reportado_Por || [])[0] || '',
    fecha: f.Fecha || '',
    foto: foto ? { url: foto.url, mini: foto.thumbnails && foto.thumbnails.small ? foto.thumbnails.small.url : foto.url } : null,
  };
}

function aCobro(r) {
  const f = r.fields || {};
  const foto = (f.Comprobante || [])[0];
  return {
    id: r.id,
    concepto: f.Concepto || '',
    monto: f.Monto || 0,
    forma: f.Forma || '',
    negocio: f.Negocio || '',
    negocioElegido: eleccionDe(f),
    negocioTexto: NOMBRE_NEGOCIO[eleccionDe(f)] || f.Negocio || '',
    eventoId: (f.Evento || [])[0] || '',
    reporteId: (f.Reporte || [])[0] || '',
    fecha: f.Fecha || '',
    foto: foto ? { url: foto.url, mini: foto.thumbnails && foto.thumbnails.small ? foto.thumbnails.small.url : foto.url } : null,
  };
}

function aReporte(r) {
  const f = r.fields || {};
  return {
    id: r.id,
    fecha: f.Fecha || '',
    colaboradorId: (f.Colaborador || [])[0] || '',
    nombre: f.Nombre || '',
    negocio: f.Negocio || '',
    estado: f.Estado || ESTADOS.ABIERTO,
    eventoIds: f.Eventos || [],
    efectivoEntregado: f.Efectivo_Entregado || 0,
    insumos: f.Insumos || '',
    notas: f.Notas || '',
    revision: f.Revision || '',
    enviadoHora: f.Enviado_Hora || '',
    totalGastos: f.Total_Gastos || 0,
    totalCobros: f.Total_Cobros || 0,
    reembolsoPendiente: f.Reembolso_Pendiente || 0,
    gastoIds: f.GASTOS || [],
    cobroIds: f.COBROS || [],
  };
}

const porIds = (ids) => `OR(${ids.map(id => `RECORD_ID()="${id}"`).join(',')})`;

// Gastos y cobros de una lista de reportes: { gastos: Map(reporteId -> []), cobros: Map }.
async function detalleDe(reportes) {
  const ids = reportes.map(r => r.id);
  const gastos = new Map(ids.map(id => [id, []]));
  const cobros = new Map(ids.map(id => [id, []]));
  if (!ids.length) return { gastos, cobros };
  // Se busca por el vínculo inverso del reporte (IDs), nunca con ARRAYJOIN (devuelve nombres).
  const gastoIds = reportes.flatMap(r => r.gastoIds);
  const cobroIds = reportes.flatMap(r => r.cobroIds);
  const [g, c] = await Promise.all([
    gastoIds.length ? todas(`${TABLES.GASTOS}?filterByFormula=${encodeURIComponent(porIds(gastoIds))}`) : [],
    cobroIds.length ? todas(`${TABLES.COBROS}?filterByFormula=${encodeURIComponent(porIds(cobroIds))}`) : [],
  ]);
  g.map(aGasto).forEach(x => { if (gastos.has(x.reporteId)) gastos.get(x.reporteId).push(x); });
  c.map(aCobro).forEach(x => { if (cobros.has(x.reporteId)) cobros.get(x.reporteId).push(x); });
  return { gastos, cobros };
}

async function reporteDe(colaboradorId, fecha) {
  const formula = `DATESTR({Fecha}) = "${fecha}"`;
  const registros = await todas(`${TABLES.REPORTES}?filterByFormula=${encodeURIComponent(formula)}`);
  // El vínculo se compara por ID en JS (ARRAYJOIN de un vínculo devuelve el nombre).
  const r = registros.find(x => (x.fields.Colaborador || [])[0] === colaboradorId);
  return r ? aReporte(r) : null;
}

// Eventos de quien reporta en esa fecha (también los ya cerrados).
async function eventosDelDia(colaborador, fecha) {
  const { eventoIds } = await alcanceDe(colaborador);
  if (!eventoIds || !eventoIds.length) return [];
  const formula = `AND(DATESTR({Fecha_Evento}) = "${fecha}", ${porIds(eventoIds)})`;
  const data = await todas(`${TABLES.EVENTOS}?filterByFormula=${encodeURIComponent(formula)}`);
  return data.map(r => {
    const vm = r.fields.Negocio === NEGOCIOS.VM || Number(r.fields.Piezas_Vaso_Maiz) > 0;
    return {
      id: r.id,
      folio: r.fields.Folio_Evento || '',
      ubicacion: r.fields.Ubicacion || '',
      negocio: vm && r.fields.Negocio !== NEGOCIOS.DV ? NEGOCIOS.VM : (r.fields.Negocio || NEGOCIOS.DV),
      negocioSugerido: eleccionDeEvento(r.fields),
      montoAdeudado: r.fields.Monto_Adeudado || null,
      estatusPago: r.fields.Estatus_Pago || '',
    };
  });
}

// Negocio del reporte según los eventos del día (o el puesto si no tuvo eventos).
function negocioDe(colaborador, eventos) {
  const set = new Set(eventos.map(e => e.negocio));
  if (set.size > 1) return NEGOCIOS.AMBOS;
  if (set.size === 1) return [...set][0];
  return colaborador.gerente === GERENCIAS.VM || colaborador.rol === ROLES.ENCARGADA || colaborador.rol === ROLES.STAFF ? NEGOCIOS.VM : NEGOCIOS.DV;
}

// La gerente ve de los reportes "Ambos" solo lo de El Vaso Maíz.
function filtrarParaGerente(reporte, gastos, cobros, negocio = NEGOCIOS.VM) {
  const gs = gastos.filter(g => g.negocio === negocio);
  const cs = cobros.filter(c => c.negocio === negocio);
  if (reporte.negocio === negocio) return { reporte, gastos, cobros };
  return {
    reporte: { ...reporte, totalGastos: suma(gs), totalCobros: suma(cs), reembolsoPendiente: suma(gs.filter(g => g.pagadoCon === 'Dinero propio' && !g.reembolsado)), soloVasoMaiz: negocio === NEGOCIOS.VM, soloNegocio: negocio === NEGOCIOS.VM ? 'El Vaso Maíz' : 'Divanna' },
    gastos: gs,
    cobros: cs,
  };
}

const suma = (xs) => Math.round(xs.reduce((t, x) => t + (Number(x.monto) || 0), 0) * 100) / 100;

async function nombresColaboradores(ids) {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return new Map();
  const data = await todas(`${COLABORADORES_TABLE}?filterByFormula=${encodeURIComponent(porIds(unicos))}`);
  return new Map(data.map(r => [r.id, r.fields.Nombre || '']));
}

// Lo que ve la app/dashboard. fecha: día del reporte propio.
async function vista(colaborador, fecha) {
  const salida = { fecha, puedeReportar: puedeReportar(colaborador), categorias: CATEGORIAS, pagadoCon: PAGADO_CON, tiposGasto: TIPOS_GASTO, formas: FORMAS,
    negociosElegir: NEGOCIOS_ELEGIR.map(n => ({ valor: n, texto: NOMBRE_NEGOCIO[n] })) };
  if (salida.puedeReportar) {
    const [mio, eventos, historial] = await Promise.all([
      reporteDe(colaborador.id, fecha),
      eventosDelDia(colaborador, fecha),
      todas(`${TABLES.REPORTES}?filterByFormula=${encodeURIComponent(`NOT(IS_BEFORE({Fecha}, DATETIME_PARSE("${sumarDias(hoyCuliacan(), -DIAS_HISTORIAL)}")))`)}`),
    ]);
    const detalle = await detalleDe(mio ? [mio] : []);
    salida.soloGastos = soloGastos(colaborador);
    salida.eventos = salida.soloGastos ? eventos.map(e => ({ ...e, montoAdeudado: null, estatusPago: '' })) : eventos;
    salida.negocios = eventos.length ? [...new Set(eventos.map(e => e.negocio))] : [negocioDe(colaborador, [])];
    salida.miReporte = mio ? { ...mio, gastos: detalle.gastos.get(mio.id), cobros: detalle.cobros.get(mio.id) } : null;
    salida.misReportes = historial.map(aReporte).filter(r => r.colaboradorId === colaborador.id)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .map(r => ({ id: r.id, fecha: r.fecha, estado: r.estado, totalGastos: r.totalGastos, totalCobros: r.totalCobros, reembolsoPendiente: r.reembolsoPendiente }));
  }
  if (veVasoMaiz(colaborador)) salida.revision = await paraRevision(colaborador);
  return salida;
}

// Reportes enviados / en aclaración y los aprobados de los últimos días, más
// reembolsos pendientes. Admin: todos. Gerente: lo de El Vaso Maíz.
async function paraRevision(colaborador) {
  const desde = sumarDias(hoyCuliacan(), -DIAS_HISTORIAL);
  const formula = `AND({Estado} != "${ESTADOS.ABIERTO}", NOT(IS_BEFORE({Fecha}, DATETIME_PARSE("${desde}"))))`;
  let reportes = (await todas(`${TABLES.REPORTES}?filterByFormula=${encodeURIComponent(formula)}`)).map(aReporte);
  const esAdmin = colaborador.rol === ROLES.ADMIN;
  const suyo = negocioRevisa(colaborador);
  if (!esAdmin) reportes = reportes.filter(r => r.negocio === suyo || r.negocio === NEGOCIOS.AMBOS);
  const detalle = await detalleDe(reportes);
  const nombres = await nombresColaboradores(reportes.map(r => r.colaboradorId));
  const lista = reportes.map(r => {
    const base = esAdmin ? { reporte: r, gastos: detalle.gastos.get(r.id), cobros: detalle.cobros.get(r.id) }
      : filtrarParaGerente(r, detalle.gastos.get(r.id), detalle.cobros.get(r.id), suyo);
    return { ...base.reporte, quien: nombres.get(r.colaboradorId) || '', gastos: base.gastos, cobros: base.cobros };
  }).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.quien.localeCompare(b.quien, 'es'));
  const reembolsos = lista.filter(r => r.estado === ESTADOS.APROBADO)
    .flatMap(r => r.gastos.filter(g => g.pagadoCon === 'Dinero propio' && !g.reembolsado).map(g => ({ ...g, quien: r.quien, fechaReporte: r.fecha })));
  return { pendientes: lista.filter(r => r.estado !== ESTADOS.APROBADO), aprobados: lista.filter(r => r.estado === ESTADOS.APROBADO), reembolsos, puedeAprobar: esAdmin };
}

// ---------- Escritura (quien reporta) ----------

// Devuelve el reporte del día listo para editar (lo crea si no existe) o { error }.
async function reporteEditable(colaborador, fecha, eventos) {
  let r = await reporteDe(colaborador.id, fecha);
  if (r && r.estado === ESTADOS.APROBADO) return { error: 'Este reporte ya fue aprobado por Diana; ya no se puede cambiar.' };
  if (!r) {
    const creado = await airtable(TABLES.REPORTES, {
      method: 'POST',
      body: JSON.stringify({ records: [{ fields: {
        Nombre: `${fecha} · ${colaborador.nombre}`,
        Fecha: fecha,
        Colaborador: [colaborador.id],
        ...(colaborador.brigadaId ? { Brigada: [colaborador.brigadaId] } : {}),
        Negocio: negocioDe(colaborador, eventos),
        Eventos: eventos.map(e => e.id),
        Estado: ESTADOS.ABIERTO,
      } }] }),
    });
    r = aReporte(creado.records[0]);
  } else if (r.estado === ESTADOS.ENVIADO) {
    // Si cambia algo después de enviarlo, hay que volver a enviarlo.
    await airtable(TABLES.REPORTES, { method: 'PATCH', body: JSON.stringify({ records: [{ id: r.id, fields: { Estado: ESTADOS.ABIERTO } }] }) });
    r.estado = ESTADOS.ABIERTO;
  }
  return { reporte: r };
}

function validarFoto(foto) {
  if (!foto) return { ok: true, foto: null };
  const tipo = String(foto.tipo || '');
  const base64 = String(foto.base64 || '');
  if (!TIPOS_FOTO.includes(tipo) || !/^[A-Za-z0-9+/=]+$/.test(base64)) return { ok: false, error: 'La foto no es válida (usa JPG o PNG).' };
  if (base64.length * 0.75 > MAX_FOTO_BYTES) return { ok: false, error: 'La foto pesa demasiado.' };
  return { ok: true, foto: { tipo, base64, nombre: String(foto.nombre || 'foto.jpg').replace(/[^\w.-]/g, '_').slice(0, 60) } };
}

// Sube la foto al campo de adjuntos del registro (API de contenido de Airtable).
async function subirFoto(recordId, campo, foto) {
  const res = await fetch(`https://content.airtable.com/v0/${AIRTABLE_BASE_ID}/${recordId}/${encodeURIComponent(campo)}/uploadAttachment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contentType: foto.tipo, file: foto.base64, filename: foto.nombre }),
  });
  if (!res.ok) throw new Error(`No se pudo subir la foto (${res.status}): ${(await res.text()).slice(0, 200)}`);
}

// ---------- Foto del ticket después (Víctor 2026-11-10) ----------
// Quien anotó un gasto a mano (app o /gasto) sube la foto después por Telegram
// (/ticket o el botón 📷 Agregar foto, api/_tickets.js).
const DIAS_TICKET = 14;

// Gastos propios sin foto de los últimos 14 días (más nuevos primero).
async function gastosSinTicket(colaborador) {
  const desde = sumarDias(hoyCuliacan(), -DIAS_TICKET);
  const registros = await todas(`${TABLES.GASTOS}?filterByFormula=${encodeURIComponent(`NOT(IS_BEFORE({Fecha}, DATETIME_PARSE("${desde}")))`)}`);
  // El vínculo se compara por ID en JS (ARRAYJOIN de un vínculo devuelve el nombre).
  return registros.map(aGasto).filter(g => g.reportadoPor === colaborador.id && !g.foto)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

// Le pone la foto a un gasto propio. Devuelve { ok, gasto } o { error }.
async function adjuntarTicket(colaborador, gastoId, foto) {
  if (!ID.test(gastoId || '')) return { error: 'No encontré ese gasto.' };
  const v = validarFoto(foto);
  if (!v.ok || !v.foto) return { error: v.error || 'Manda la foto del ticket.' };
  const g = aGasto(await airtable(`${TABLES.GASTOS}/${gastoId}`));
  if (g.reportadoPor !== colaborador.id) return { error: 'Ese gasto no es tuyo.' };
  if (g.foto) return { error: 'Ese gasto ya tiene su foto.' };
  await subirFoto(gastoId, 'Attachments', v.foto);
  return { ok: true, gasto: g };
}

async function agregarGasto(colaborador, body) {
  const fecha = esFecha(body.fecha) ? body.fecha : hoyCuliacan();
  const concepto = String(body.concepto || '').trim().slice(0, 120);
  const valor = monto(body.monto);
  if (!concepto) return { error: 'Escribe en qué se gastó.' };
  if (!valor) return { error: 'Escribe un monto válido.' };
  if (!CATEGORIAS.includes(body.categoria)) return { error: 'Elige la categoría del gasto.' };
  if (!PAGADO_CON.includes(body.pagadoCon)) return { error: 'Indica si fue con dinero del negocio o con dinero propio (o inversión personal).' };
  const foto = validarFoto(body.foto);
  if (!foto.ok) return { error: foto.error };
  const eventos = await eventosDelDia(colaborador, fecha);
  const negocios = eventos.length ? [...new Set(eventos.map(e => e.negocio))] : [negocioDe(colaborador, [])];
  // De qué negocio es: Divanna Eventos, Casa Isabella o El Vaso Maíz (cualquiera, aunque
  // ese día no tenga eventos de ese negocio). Telegram guarda una sugerencia y pregunta
  // con botones (api/_tickets.js); una app vieja sin la pregunta usa el negocio del día.
  let eleccion = NEGOCIOS_ELEGIR.includes(body.negocio) ? body.negocio : null;
  if (!eleccion && body.autoNegocio) eleccion = colaborador.gerente === GERENCIAS.CI ? CASA : (negocios.includes(negocioDe(colaborador, [])) ? negocioDe(colaborador, []) : negocios[0]);
  if (!eleccion && negocios.length === 1 && body.negocio === undefined) eleccion = negocios[0];
  const campoNegocio = camposNegocio(eleccion);
  if (!campoNegocio) return { error: 'Elige de qué negocio es el gasto: Divanna Eventos, Casa Isabella o El Vaso Maíz.' };
  const negocio = campoNegocio.Negocio;
  let eventoId = ID.test(body.eventoId || '') && eventos.some(e => e.id === body.eventoId) ? body.eventoId : '';
  // Desde Telegram, si ese día tuvo un solo evento, el gasto va a ese evento.
  if (!eventoId && body.autoEvento && eventos.length === 1) eventoId = eventos[0].id;
  // La app pregunta el tipo; una app vieja (sin la pregunta) cae en Evento/General.
  const tipo = TIPOS_GASTO.includes(body.tipo) ? body.tipo : (eventoId ? 'Evento' : 'General');
  const { reporte, error } = await reporteEditable(colaborador, fecha, eventos);
  if (error) return { error };
  await reporteConNegocio(reporte, negocio);
  const creado = await airtable(TABLES.GASTOS, {
    method: 'POST',
    body: JSON.stringify({ records: [{ fields: {
      Concepto: concepto, Monto: valor, Fecha: fecha, ...campoNegocio, Categoria: body.categoria, Tipo: tipo,
      Pagado_Con: body.pagadoCon, Reporte: [reporte.id], Reportado_Por: [colaborador.id],
      ...(eventoId ? { Evento_Relacionado: [eventoId] } : {}),
    } }] }),
  });
  const id = creado.records[0].id;
  // El gasto queda guardado aunque falle la foto: se dice para que la vuelvan a tomar.
  if (foto.foto) {
    try { await subirFoto(id, 'Attachments', foto.foto); } catch (err) {
      console.error(err.message);
      return { ok: true, id, conEventos: eventos.length > 0, avisoFoto: 'El gasto quedó guardado, pero la foto del ticket no se pudo subir. Quítalo y agrégalo otra vez con la foto.' };
    }
  }
  return { ok: true, id, conEventos: eventos.length > 0, negocio: eleccion, tipo };
}

// Si el gasto o cobro es de otro negocio que el del reporte, el reporte pasa a
// "Ambos" para que lo vea la gerencia de los dos negocios.
async function reporteConNegocio(reporte, negocio) {
  if (!reporte || !reporte.id || !reporte.negocio || reporte.negocio === NEGOCIOS.AMBOS || reporte.negocio === negocio) return;
  await airtable(TABLES.REPORTES, { method: 'PATCH', body: JSON.stringify({ records: [{ id: reporte.id, fields: { Negocio: NEGOCIOS.AMBOS } }] }) })
    .then(() => { reporte.negocio = NEGOCIOS.AMBOS; })
    .catch(err => console.error('No se pudo pasar el reporte a Ambos:', err.message));
}

// Gasto de Diana o Víctor: sin reporte del día (cuenta directo en el balance),
// con dinero del negocio y, si viene, la foto del ticket.
async function agregarGastoAdmin(colaborador, { concepto, monto: valor, categoria, tipo = 'General', foto = null, negocio = 'Divanna Eventos' }) {
  if (colaborador.rol !== ROLES.ADMIN) return { error: 'Solo Diana y Víctor.' };
  const campos = { Concepto: String(concepto || '').trim().slice(0, 120) || 'Gasto', Monto: monto(valor), Fecha: hoyCuliacan(), Tipo: TIPOS_GASTO.includes(tipo) ? tipo : 'General',
    ...(camposNegocio(negocio) || camposNegocio('Divanna Eventos')),
    Categoria: CATEGORIAS.includes(categoria) ? categoria : 'Otros', Pagado_Con: 'Dinero del negocio', Reportado_Por: [colaborador.id] };
  if (!campos.Monto) return { error: 'Escribe un monto válido.' };
  const creado = await airtable(TABLES.GASTOS, { method: 'POST', body: JSON.stringify({ records: [{ fields: campos }] }) });
  const id = creado.records[0].id;
  if (foto) {
    try { await subirFoto(id, 'Attachments', foto); } catch (err) {
      console.error(err.message);
      return { ok: true, id, campos, avisoFoto: 'El gasto quedó guardado, pero la foto no se pudo subir.' };
    }
  }
  return { ok: true, id, campos };
}

// Botones de Telegram sobre un gasto ya anotado: "propio" (lo pagó con su
// dinero, se le reembolsa) o "borrar". Solo quien lo anotó y si no está aprobado.
async function cambiarGasto(colaborador, gastoId, accion, negocio = null) {
  if (!ID.test(gastoId || '') || !['propio', 'borrar', 'negocio'].includes(accion)) return { error: 'Parámetros inválidos' };
  const campoNegocio = accion === 'negocio' ? camposNegocio(negocio) : null;
  if (accion === 'negocio' && !campoNegocio) return { error: 'Negocio inválido' };
  const cambio = accion === 'negocio' ? campoNegocio : { Pagado_Con: 'Dinero propio' };
  const g = aGasto(await airtable(`${TABLES.GASTOS}/${gastoId}`));
  if (g.reportadoPor !== colaborador.id) return { error: 'Ese gasto no es tuyo.' };
  if (!g.reporteId) {
    // Gasto directo de Diana o Víctor (sin reporte).
    if (accion === 'borrar') await airtable(`${TABLES.GASTOS}/${gastoId}`, { method: 'DELETE' });
    else await airtable(TABLES.GASTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: gastoId, fields: cambio }] }) });
    return { ok: true, gasto: g };
  }
  if (accion === 'borrar') { const r = await quitar(colaborador, { tipo: 'gasto', id: gastoId }); return r.error ? r : { ok: true, gasto: g }; }
  const rep = aReporte(await airtable(`${TABLES.REPORTES}/${g.reporteId}`));
  if (rep.colaboradorId !== colaborador.id) return { error: 'Ese gasto no es tuyo.' };
  if (rep.estado === ESTADOS.APROBADO) return { error: 'El reporte ya fue aprobado; ya no se puede cambiar.' };
  await airtable(TABLES.GASTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: gastoId, fields: cambio }] }) });
  if (campoNegocio) await reporteConNegocio(rep, campoNegocio.Negocio);
  // Si ya estaba enviado, se reabre (igual que al quitar) para que se vuelva a enviar con el total nuevo.
  if (rep.estado === ESTADOS.ENVIADO) await airtable(TABLES.REPORTES, { method: 'PATCH', body: JSON.stringify({ records: [{ id: rep.id, fields: { Estado: ESTADOS.ABIERTO } }] }) });
  return { ok: true, gasto: g };
}

async function agregarCobro(colaborador, body) {
  if (soloGastos(colaborador)) return { error: 'Los cobros los anota el líder de brigada o la encargada.', codigo: 403 };
  const fecha = esFecha(body.fecha) ? body.fecha : hoyCuliacan();
  const valor = monto(body.monto);
  if (!valor) return { error: 'Escribe un monto válido.' };
  if (!FORMAS.includes(body.forma)) return { error: 'Elige si fue efectivo, transferencia o depósito.' };
  const foto = validarFoto(body.foto);
  if (!foto.ok) return { error: foto.error };
  const eventos = await eventosDelDia(colaborador, fecha);
  let ev = eventos.find(e => e.id === body.eventoId);
  // Desde la ficha del evento (💰 Dinero) se cobra también un evento de otro día
  // (anticipo antes, o al recoger al día siguiente): entra al reporte de hoy.
  if (!ev && body.desdeFicha && ID.test(body.eventoId || '')) {
    const { eventoIds } = await alcanceDe(colaborador);
    if ((eventoIds || []).includes(body.eventoId)) {
      const r = await airtable(`${TABLES.EVENTOS}/${body.eventoId}`);
      const vm = r.fields.Negocio === NEGOCIOS.VM || Number(r.fields.Piezas_Vaso_Maiz) > 0;
      ev = { id: r.id, folio: r.fields.Folio_Evento || '', negocio: vm && r.fields.Negocio !== NEGOCIOS.DV ? NEGOCIOS.VM : (r.fields.Negocio || NEGOCIOS.DV), negocioSugerido: eleccionDeEvento(r.fields) };
      eventos.push(ev);
    }
  }
  if (!ev) return { error: 'Elige de qué evento es el cobro (solo tus eventos de ese día).' };
  // De qué negocio es el cobro: lo que eligió (la app lo trae marcado según el evento).
  const campoNegocio = camposNegocio(NEGOCIOS_ELEGIR.includes(body.negocio) ? body.negocio : ev.negocioSugerido || ev.negocio);
  if (!campoNegocio) return { error: 'Elige de qué negocio es el cobro: Divanna Eventos, Casa Isabella o El Vaso Maíz.' };
  const { reporte, error } = await reporteEditable(colaborador, fecha, eventos);
  if (error) return { error };
  await reporteConNegocio(reporte, campoNegocio.Negocio);
  const creado = await airtable(TABLES.COBROS, {
    method: 'POST',
    body: JSON.stringify({ records: [{ fields: {
      Concepto: `${ev.folio} · ${body.forma}`, Monto: valor, Forma: body.forma, Fecha: fecha, ...campoNegocio,
      Evento: [ev.id], Reporte: [reporte.id], Reportado_Por: [colaborador.id],
    } }] }),
  });
  const id = creado.records[0].id;
  // Si con este cobro el cliente liquidó y ya se recogió, el evento se cierra.
  const cerrado = await cerrarSiTermino(ev.id).catch(err => { console.error('No se pudo revisar si cerrar el evento:', err.message); return false; });
  if (foto.foto) {
    try { await subirFoto(id, 'Comprobante', foto.foto); } catch (err) {
      console.error(err.message);
      return { ok: true, id, cerrado, avisoFoto: 'El cobro quedó guardado, pero la foto del comprobante no se pudo subir. Quítalo y agrégalo otra vez con la foto.' };
    }
  }
  return { ok: true, id, cerrado };
}

// Quita un gasto o cobro propio de un reporte que todavía se puede editar.
async function quitar(colaborador, body) {
  const tabla = body.tipo === 'gasto' ? TABLES.GASTOS : body.tipo === 'cobro' ? TABLES.COBROS : null;
  if (!tabla || !ID.test(body.id || '')) return { error: 'Parámetros inválidos' };
  const item = (body.tipo === 'gasto' ? aGasto : aCobro)(await airtable(`${tabla}/${body.id}`));
  const rep = item.reporteId ? aReporte(await airtable(`${TABLES.REPORTES}/${item.reporteId}`)) : null;
  if (!rep || rep.colaboradorId !== colaborador.id) return { error: 'Ese registro no es tuyo.' };
  if (rep.estado === ESTADOS.APROBADO) return { error: 'El reporte ya fue aprobado; ya no se puede cambiar.' };
  await airtable(`${tabla}/${body.id}`, { method: 'DELETE' });
  if (rep.estado === ESTADOS.ENVIADO) {
    await airtable(TABLES.REPORTES, { method: 'PATCH', body: JSON.stringify({ records: [{ id: rep.id, fields: { Estado: ESTADOS.ABIERTO } }] }) });
  }
  return { ok: true };
}

async function guardarDatos(colaborador, body) {
  const fecha = esFecha(body.fecha) ? body.fecha : hoyCuliacan();
  const efectivo = body.efectivoEntregado === '' || body.efectivoEntregado == null ? 0 : monto(body.efectivoEntregado);
  if (efectivo === null) return { error: 'El efectivo entregado no es un monto válido.' };
  const eventos = await eventosDelDia(colaborador, fecha);
  const { reporte, error } = await reporteEditable(colaborador, fecha, eventos);
  if (error) return { error };
  await airtable(TABLES.REPORTES, {
    method: 'PATCH',
    body: JSON.stringify({ records: [{ id: reporte.id, fields: {
      Efectivo_Entregado: efectivo,
      Insumos: String(body.insumos || '').trim().slice(0, 3000),
      Notas: String(body.notas || '').trim().slice(0, 3000),
    } }] }),
  });
  return { ok: true };
}

// Totales que se guardan en el reporte (se recalculan desde los registros).
async function recalcular(reporte) {
  const actual = aReporte(await airtable(`${TABLES.REPORTES}/${reporte.id}`));
  const { gastos, cobros } = await detalleDe([actual]);
  const gs = gastos.get(actual.id), cs = cobros.get(actual.id);
  const totales = {
    Total_Gastos: suma(gs),
    Total_Cobros: suma(cs),
    Reembolso_Pendiente: suma(gs.filter(g => g.pagadoCon === 'Dinero propio' && !g.reembolsado)),
  };
  return { actual, gastos: gs, cobros: cs, totales };
}

// Quien reporta lo manda a Diana.
async function enviar(colaborador, body) {
  const fecha = esFecha(body.fecha) ? body.fecha : hoyCuliacan();
  const r = await reporteDe(colaborador.id, fecha);
  if (!r) return { error: 'Todavía no hay nada en tu reporte de ese día.' };
  if (r.estado === ESTADOS.APROBADO) return { error: 'Este reporte ya fue aprobado.' };
  if (r.estado === ESTADOS.ENVIADO) return { error: 'Ya lo enviaste; Diana lo está revisando.' };
  const { actual, gastos, cobros, totales } = await recalcular(r);
  if (!gastos.length && !cobros.length && !actual.efectivoEntregado && !actual.insumos.trim()) {
    return { error: 'El reporte está vacío: agrega al menos un gasto, un cobro, el efectivo entregado o los insumos.' };
  }
  await airtable(TABLES.REPORTES, {
    method: 'PATCH',
    body: JSON.stringify({ records: [{ id: r.id, fields: { ...totales, Estado: ESTADOS.ENVIADO, Enviado_Hora: new Date().toISOString() } }] }),
  });
  const sinTicket = gastos.filter(g => !g.foto).length;
  const resumen = [
    `💰 Reporte del día de ${colaborador.nombre} (${fecha})${actual.estado === ESTADOS.ACLARACION ? ' · corregido' : ''}`,
    `Gastos: ${pesos(totales.Total_Gastos)} (${gastos.length})${sinTicket ? ` · ⚠️ ${sinTicket} sin ticket` : ''}`,
    `Cobros: ${pesos(totales.Total_Cobros)} (${cobros.length})`,
    `Efectivo entregado a Diana: ${pesos(actual.efectivoEntregado)}`,
    totales.Reembolso_Pendiente ? `Pagó con dinero propio: ${pesos(totales.Reembolso_Pendiente)} (reembolso pendiente)` : null,
    'Revísalo en el dashboard para aprobarlo o pedir aclaración.',
  ].filter(Boolean).join('\n');
  const avisados = await avisarRevisores(actual.negocio, resumen, `Reporte del día de ${colaborador.nombre}`);
  return { ok: true, avisados };
}

// Admin y, si el reporte tiene algo de El Vaso Maíz, la gerente (ella sin lo de Divanna).
async function avisarRevisores(negocio, texto, titulo) {
  // La gerencia se filtra aquí con gerenciaDe (ver api/_sesion.js).
  const data = await airtable(`${COLABORADORES_TABLE}?filterByFormula=${encodeURIComponent('{Activo}')}`).catch(() => ({ records: [] }));
  // Admin sin finanzas (Sin_Finanzas) no recibe los reportes de dinero.
  const admins = data.records.filter(r => r.fields.Rol === ROLES.ADMIN && !r.fields.Sin_Finanzas).map(r => r.id);
  const gerentes = data.records.filter(r => {
    if (r.fields.Rol === ROLES.ADMIN) return false;
    const g = gerenciaDe(r.fields);
    return (g === GERENCIAS.VM && negocio !== NEGOCIOS.DV) || (g === GERENCIAS.DV && negocio !== NEGOCIOS.VM);
  }).map(r => r.id);
  const destinos = [...admins, ...gerentes];
  if (!destinos.length) return 0;
  const [tg] = await Promise.all([
    enviarTelegramEquipo({ texto, soloColaboradores: admins }),
    gerentes.length ? enviarTelegramEquipo({ texto: `${titulo}: ya lo puedes ver en tu app ("💰 Reportes").`, soloColaboradores: gerentes }) : 0,
    enviarPushEquipo({ titulo: `💰 ${titulo}`, cuerpo: 'Toca para revisarlo.', soloColaboradores: admins, url: '/brigadas/dashboard.html' }),
  ]);
  return tg;
}

// ---------- Revisión (Diana / Víctor) ----------

async function revisar(colaborador, body) {
  if (colaborador.rol !== ROLES.ADMIN) return { error: 'Solo Diana y Víctor aprueban reportes.', codigo: 403 };
  if (!ID.test(body.reporteId || '')) return { error: 'Parámetros inválidos' };
  const aprobar = body.accion === 'aprobar';
  const comentario = String(body.comentario || '').trim().slice(0, 1000);
  if (!aprobar && !comentario) return { error: 'Escribe qué hay que aclarar o corregir.' };
  const r = aReporte(await airtable(`${TABLES.REPORTES}/${body.reporteId}`));
  if (r.estado !== ESTADOS.ENVIADO) return { error: r.estado === ESTADOS.APROBADO ? 'Este reporte ya estaba aprobado.' : 'Este reporte todavía no se envía.', codigo: 409 };
  const { totales } = await recalcular(r);
  const linea = `[${ahoraTexto()}] ${colaborador.nombre}: ${aprobar ? '✅ aprobado' : '✏️ pidió aclaración'}${comentario ? ' — ' + comentario : ''}`;
  await airtable(TABLES.REPORTES, {
    method: 'PATCH',
    body: JSON.stringify({ records: [{ id: r.id, fields: { ...totales, Estado: aprobar ? ESTADOS.APROBADO : ESTADOS.ACLARACION, Revision: r.revision ? `${r.revision}\n${linea}` : linea } }] }),
  });
  const persona = r.colaboradorId ? await airtable(`${COLABORADORES_TABLE}/${r.colaboradorId}`).catch(() => null) : null;
  const chat = persona && persona.fields.Telegram_Chat_ID;
  let avisado = false;
  if (chat) {
    const texto = aprobar
      ? `✅ ${colaborador.nombre} aprobó tu reporte del ${r.fecha}.${totales.Reembolso_Pendiente ? ` Te deben ${pesos(totales.Reembolso_Pendiente)} de lo que pagaste con tu dinero.` : ''}${comentario ? '\n' + comentario : ''}`
      : `✏️ ${colaborador.nombre} pidió una aclaración de tu reporte del ${r.fecha}:\n\n${comentario}\n\nCorrígelo en la app ("💰 Reporte del día") y vuelve a enviarlo.`;
    avisado = (await enviarTelegram(chat, texto)).ok;
  }
  await enviarPushEquipo({ titulo: aprobar ? '✅ Reporte aprobado' : '✏️ Diana pidió una aclaración', cuerpo: `Tu reporte del ${r.fecha}`, soloColaboradores: [r.colaboradorId], url: '/brigadas/' }).catch(() => 0);
  // Sin recibos automáticos al aprobar cobros (Víctor 2026-11-07): solo si el cliente lo pide.
  return { ok: true, avisado, recibos: 0 };
}

async function marcarReembolsado(colaborador, body) {
  if (colaborador.rol !== ROLES.ADMIN) return { error: 'Solo Diana y Víctor marcan reembolsos.', codigo: 403 };
  if (!ID.test(body.gastoId || '')) return { error: 'Parámetros inválidos' };
  const g = aGasto(await airtable(`${TABLES.GASTOS}/${body.gastoId}`));
  if (g.pagadoCon !== 'Dinero propio') return { error: 'Ese gasto se pagó con dinero del negocio.' };
  if (g.reembolsado) return { error: 'Ya estaba marcado como reembolsado.', codigo: 409 };
  await airtable(TABLES.GASTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: g.id, fields: { Reembolsado: true } }] }) });
  if (g.reporteId) {
    const { totales } = await recalcular({ id: g.reporteId });
    await airtable(TABLES.REPORTES, { method: 'PATCH', body: JSON.stringify({ records: [{ id: g.reporteId, fields: { Reembolso_Pendiente: totales.Reembolso_Pendiente } }] }) });
  }
  const persona = g.reportadoPor ? await airtable(`${COLABORADORES_TABLE}/${g.reportadoPor}`).catch(() => null) : null;
  if (persona && persona.fields.Telegram_Chat_ID) {
    await enviarTelegram(persona.fields.Telegram_Chat_ID, `💵 ${colaborador.nombre} te reembolsó ${pesos(g.monto)} (${g.concepto}, ${g.fecha}).`);
  }
  return { ok: true };
}

// ---------- Por cobrar (balance de la semana) ----------
// Lo que todavía deben los clientes de los eventos autorizados de un periodo,
// evento por evento (pedido de Víctor 2026-10-29):
// 1. Estatus de pago "Pagado - …" o "Liquidado 100%" -> 0.
// 2. Si se capturó Monto_Adeudado -> ese.
// 3. Si no -> contratado menos cobros (de reportes aprobados o declarados por Diana) menos descuento.
// Los anticipos que se pagan directo a Diana no están registrados como cobro:
// en esos eventos sale de más hasta que se marque pagado o se capture lo adeudado.
const PAGADO = (estatus) => /^Pagado\b/.test(estatus || '') || estatus === 'Liquidado 100%';

function calcularPorCobrar(eventos, cobros, aprobados) {
  const cobradoPorEvento = new Map();
  for (const c of cobros) {
    const f = c.fields || {};
    // Cuentan los cobros de reportes aprobados y lo que Diana declaró que le pagaron.
    if (!aprobados.has((f.Reporte || [])[0]) && f.Recibido_Por !== 'Diana') continue;
    const ev = (f.Evento || [])[0];
    if (ev) cobradoPorEvento.set(ev, (cobradoPorEvento.get(ev) || 0) + (Number(f.Monto) || 0));
  }
  let total = 0, conSaldo = 0;
  for (const e of eventos) {
    const f = e.fields || {};
    if (f.Cancelado) continue;
    let debe;
    if (PAGADO(f.Estatus_Pago)) debe = 0;
    else if (typeof f.Monto_Adeudado === 'number') debe = f.Monto_Adeudado;
    else debe = Math.max(0, (Number(f.Monto_Estimado_IA) || 0) - (cobradoPorEvento.get(e.id) || 0) - (Number(f.Descuento) || 0));
    if (debe > 0) { total += debe; conSaldo++; }
  }
  return { total: Math.round(total * 100) / 100, eventos: conSaldo };
}

// Por cobrar de un periodo, leído en vivo (dashboard). fin es inclusivo.
async function porCobrarPeriodo(inicio, fin) {
  const desde = `NOT(IS_BEFORE({Fecha_Evento}, DATETIME_PARSE("${inicio}")))`;
  const hasta = `NOT(IS_AFTER({Fecha_Evento}, DATETIME_PARSE("${fin}")))`;
  const eventos = await todas(`${TABLES.EVENTOS}?filterByFormula=${encodeURIComponent(`AND({Autorizacion_Diana} = "SI", ${desde}, ${hasta})`)}`);
  if (!eventos.length) return { total: 0, eventos: 0 };
  // Cobros de esos eventos por el vínculo inverso EVENTOS.COBROS (IDs; ARRAYJOIN daría nombres).
  const cobroIds = eventos.flatMap(e => e.fields.COBROS || []);
  const [cobros, aprobados] = await Promise.all([
    cobroIds.length ? todas(`${TABLES.COBROS}?filterByFormula=${encodeURIComponent(porIds(cobroIds))}`) : [],
    cobroIds.length ? todas(`${TABLES.REPORTES}?filterByFormula=${encodeURIComponent(`{Estado} = "${ESTADOS.APROBADO}"`)}&fields%5B%5D=Estado`) : [],
  ]);
  return calcularPorCobrar(eventos, cobros, new Set(aprobados.map(r => r.id)));
}

// ---------- Historial mensual por empresa (gráfica del dashboard y DiMa) ----------
// Por mes y por negocio (Divanna Eventos, Casa Isabella, El Vaso Maíz) más el
// general: eventos autorizados, ingresos contratados (lo pactado, no lo cobrado),
// gastos (capturados a mano o de reportes aprobados), utilidad y cobrado (de
// reportes aprobados y pagos que recibió Diana). Reglas en api/_por-negocio.js.
// Los eventos sin negocio claro se cuentan aparte (sinNegocio) en vez de adivinarlo.
const MAX_MESES = 24;
const PorNegocio = require('./_por-negocio');
const SERIES_HISTORIAL = [...PorNegocio.NEGOCIOS, 'General'];
const campos = (lista) => lista.map(c => `fields%5B%5D=${c}`).join('&');

async function historialMensual() {
  const [eventos, gastos, cobros, aprobados] = await Promise.all([
    todas(`${TABLES.EVENTOS}?filterByFormula=${encodeURIComponent(`AND({Autorizacion_Diana} = "SI", {Fecha_Evento}, NOT({Cancelado}))`)}&${campos(['Fecha_Evento', 'Negocio', 'Monto_Estimado_IA', 'Piezas_Vaso_Maiz', 'Productos', 'Articulos', 'Servicios_Solicitados'])}`),
    todas(`${TABLES.GASTOS}?filterByFormula=${encodeURIComponent('{Fecha}')}&${campos(['Fecha', 'Negocio', 'Casa_Isabella', 'Monto', 'Reporte'])}`),
    todas(`${TABLES.COBROS}?filterByFormula=${encodeURIComponent('{Fecha}')}&${campos(['Fecha', 'Negocio', 'Casa_Isabella', 'Monto', 'Reporte', 'Recibido_Por'])}`),
    todas(`${TABLES.REPORTES}?filterByFormula=${encodeURIComponent(`{Estado} = "${ESTADOS.APROBADO}"`)}&fields%5B%5D=Estado`),
  ]);
  const ok = new Set(aprobados.map(r => r.id));
  const mesDe = (fecha) => (esFecha(fecha) ? fecha.slice(0, 7) : null);
  const porMes = new Map();
  const del = (mes) => { if (!porMes.has(mes)) porMes.set(mes, { eventos: [], gastos: [], cobros: [] }); return porMes.get(mes); };
  let sinNegocio = 0;
  for (const r of eventos) {
    const mes = mesDe(r.fields.Fecha_Evento);
    if (!mes) continue;
    if (!PorNegocio.negocioDeEvento(r.fields)) { sinNegocio++; continue; }
    del(mes).eventos.push(r);
  }
  for (const r of gastos) {
    const reporte = (r.fields.Reporte || [])[0];
    const mes = mesDe(r.fields.Fecha);
    if (!mes || (reporte && !ok.has(reporte)) || !PorNegocio.negocioDeMovimiento(r.fields)) continue;
    del(mes).gastos.push(r);
  }
  for (const r of cobros) {
    const reporte = (r.fields.Reporte || [])[0];
    const cuenta = reporte ? ok.has(reporte) : r.fields.Recibido_Por === 'Diana';
    const mes = mesDe(r.fields.Fecha);
    if (!mes || !cuenta || !PorNegocio.negocioDeMovimiento(r.fields)) continue;
    del(mes).cobros.push(r);
  }
  // Meses seguidos desde el primero con datos hasta el actual (los vacíos en 0).
  const conDatos = [...porMes.keys()].sort();
  const lista = [];
  if (conDatos.length) {
    const finMes = hoyCuliacan().slice(0, 7) > conDatos[conDatos.length - 1] ? hoyCuliacan().slice(0, 7) : conDatos[conDatos.length - 1];
    let [a, m] = conDatos[0].split('-').map(Number);
    for (;;) {
      const clave = `${a}-${String(m).padStart(2, '0')}`;
      const t = PorNegocio.resumir(porMes.get(clave) || {});
      const fila = { mes: clave, General: t.general };
      PorNegocio.NEGOCIOS.forEach(n => { fila[n] = t[n]; });
      lista.push(fila);
      if (clave >= finMes) break;
      m++; if (m > 12) { m = 1; a++; }
    }
  }
  const redondear = (c) => ({ eventos: c.eventos, ingresos: Math.round(c.ingresos), gastos: Math.round(c.gastos), cobrado: Math.round(c.cobrado), utilidad: Math.round(c.ingresos - c.gastos) });
  return {
    meses: lista.slice(-MAX_MESES).map(x => Object.fromEntries([['mes', x.mes], ...SERIES_HISTORIAL.map(n => [n, redondear(x[n])])])),
    negocios: SERIES_HISTORIAL,
    sinNegocio,
  };
}

const MESES_NOMBRE = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const nombreMes = (clave) => `${MESES_NOMBRE[Number(clave.slice(5, 7)) - 1]} ${clave.slice(0, 4)}`;

// Texto para DiMa (solo Admin): tabla mensual y los mejores meses de cada negocio.
function historialParaDima(h) {
  if (!h.meses.length) return 'Todavía no hay eventos autorizados con fecha: no hay historial para comparar.';
  const nombre = (n) => PorNegocio.NOMBRE[n] || n;
  const filas = h.meses.map(x => SERIES_HISTORIAL.map(n => {
    const c = x[n];
    return `${nombreMes(x.mes)} · ${nombre(n)}: ${c.eventos} eventos, ingresos contratados ${pesos(c.ingresos)}, gastos ${pesos(c.gastos)}, utilidad ${pesos(c.utilidad)}, cobrado ${pesos(c.cobrado)}`;
  }).join('\n')).join('\n');
  const mejores = PorNegocio.NEGOCIOS.map(n => {
    const top = h.meses.filter(x => x[n].eventos > 0).sort((a, b) => b[n].ingresos - a[n].ingresos || b[n].eventos - a[n].eventos).slice(0, 3);
    return `${nombre(n)}: ${top.length ? top.map(x => `${nombreMes(x.mes)} (${x[n].eventos} eventos, ${pesos(x[n].ingresos)})`).join(', ') : 'sin eventos todavía'}`;
  }).join('\n');
  return `Meses con historial: ${h.meses.length} (de ${nombreMes(h.meses[0].mes)} a ${nombreMes(h.meses[h.meses.length - 1].mes)}). Negocios: Divanna Eventos, Casa Isabella (eventos con el salón) y El Vaso Maíz; "General" es la suma. Los gastos y cobros de Casa Isabella anotados antes del 10-nov-2026 están dentro de Divanna.` +
    (h.sinNegocio ? ` Hay ${h.sinNegocio} eventos autorizados sin negocio definido que no están en las cifras.` : '') +
    `\n${filas}\n\nMEJORES MESES POR INGRESOS CONTRATADOS:\n${mejores}`;
}

// ---------- /gasto por Telegram (Diana y Víctor) ----------
// "/gasto 350 gasolina" → DiMa pregunta el tipo con botones (gs:<tipo>) y guarda
// el gasto con lo que dice el mensaje. Sin estado guardado: monto y concepto
// viajan en el texto del mensaje. Se paga con dinero del negocio.
const MARCA_GASTO = '🧾 Gasto: ';

function comandoGasto(colaborador, texto) {
  if (colaborador.rol !== ROLES.ADMIN) return 'Los gastos del equipo van en el reporte del día de la app (💰). Por aquí los capturan Diana y Víctor.';
  const m = /^\$?\s*([\d.,]+)\s+(.+)$/.exec(String(texto || '').trim());
  const valor = m ? monto(m[1]) : null;
  const concepto = m ? m[2].trim().slice(0, 120) : '';
  if (!valor || !concepto) return 'Escríbelo así: /gasto 350 gasolina';
  return {
    texto: `${MARCA_GASTO}${pesos(valor)} · ${concepto}\n¿De qué tipo es?`,
    botones: [TIPOS_GASTO.map(t => ({ texto: t, dato: `gs:${t}` }))],
  };
}

async function botonGasto(colaborador, tipo, textoMensaje) {
  if (colaborador.rol !== ROLES.ADMIN) return { aviso: 'Esto es solo para Diana y Víctor.', alerta: true };
  if (!TIPOS_GASTO.includes(tipo)) return { aviso: '' };
  const t = String(textoMensaje || '');
  const m = t.startsWith(MARCA_GASTO) ? /^\$([\d.,]+) · ([^\n]+)/.exec(t.slice(MARCA_GASTO.length)) : null;
  const valor = m ? monto(m[1]) : null;
  if (!valor) return { aviso: 'No encontré el gasto; escríbelo otra vez con /gasto.', alerta: true };
  // Negocio: Divanna por omisión; abajo salen los botones para confirmarlo (api/_tickets.js, gt:n).
  const campos = { Concepto: m[2].trim(), Monto: valor, Fecha: hoyCuliacan(), Tipo: tipo, Categoria: 'Otros', Pagado_Con: 'Dinero del negocio', Reportado_Por: [colaborador.id], ...camposNegocio('Divanna Eventos') };
  const creado = await airtable(TABLES.GASTOS, { method: 'POST', body: JSON.stringify({ records: [{ fields: campos }] }) });
  const id = creado && creado.records && creado.records[0] && creado.records[0].id;
  return { aviso: 'Guardado', id, textoFinal: `✅ Guardado: ${pesos(valor)} · ${campos.Concepto} · tipo ${tipo} · ${campos.Fecha} · dinero del negocio.\n¿De qué negocio es?` };
}

module.exports = {
  comandoGasto,
  botonGasto,
  TIPOS_GASTO,
  historialMensual,
  calcularPorCobrar,
  porCobrarPeriodo,
  historialParaDima,
  ESTADOS,
  NEGOCIOS,
  TABLES,
  puedeReportar,
  soloGastos,
  NEGOCIOS_ELEGIR,
  NOMBRE_NEGOCIO,
  camposNegocio,
  eleccionDeEvento,
  agregarGastoAdmin,
  cambiarGasto,
  CATEGORIAS,
  monto,
  validarFoto,
  gastosSinTicket,
  adjuntarTicket,
  vista,
  agregarGasto,
  agregarCobro,
  quitar,
  guardarDatos,
  enviar,
  revisar,
  marcarReembolsado,
  hoyCuliacan,
};
