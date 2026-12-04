// api/_cambios.js
// Cambios de pedido que pide el cliente por el chat de DiMa (decisión de
// Víctor 2026-10-29). Antes solo llegaba un Telegram a los Admin, el cambio no
// se veía en el dashboard ni en la app y el equipo no se enteraba.
// - Al momento: Diana, Víctor y la gerente (si es de El Vaso Maíz) reciben
//   aviso en la app (push con sonido) y por Telegram. A la gerente sin montos.
// - Pedido ya autorizado: el cambio queda pendiente (EVENTOS.Cambio_Cliente)
//   hasta que Diana lo confirma o lo descarta en el dashboard. Al confirmar se
//   aplica (servicios, hora, productos, indicaciones) y se avisa al equipo del
//   evento (brigada, encargada, gerente y producción) con "Confirmar"; si la
//   producción ya se había mandado, se le reenvía la lista actualizada.
// - Con menos de 24 h para el evento el cambio va marcado como URGENTE.

const { ROLES, COLABORADORES_TABLE, esDeSuGerencia, gerenciaDe: gerenciaColaborador, adminSinFinanzas } = require('./_sesion');
const { enviarPushEquipo } = require('./_push');
const { enviarTelegramEquipo } = require('./_telegram');
const { botonConfirmar } = require('./_eventos');
const { camposAgenda, leerCambio } = require('./_pedidos');
const { reenviarPorCambio } = require('./_produccion');

const AIRTABLE_BASE_ID = 'appkpCfDADzQJ5G9H';
const EVENTOS = 'tblzLAin65BZPP2c6';

async function airtable(path, options = {}) {
  const res = await fetch(`https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`Airtable error ${res.status}: ${await res.text()}`);
  return res.json();
}

const fechaCorta = () => new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Mazatlan' }).format(new Date());

// Admin y el gerente del negocio del evento: { admins: [ids], gerentes: [ids] }.
// La gerencia se filtra aquí con gerenciaDe (ver api/_sesion.js).
async function gerenciaDe(eventoFields) {
  const data = await airtable(`${COLABORADORES_TABLE}?filterByFormula=${encodeURIComponent('{Activo}')}`);
  // Admin sin finanzas: recibe como gerente (sin montos) de los dos negocios.
  const admins = data.records.filter(r => r.fields.Rol === ROLES.ADMIN && !adminSinFinanzas(r.fields)).map(r => r.id);
  const gerentes = data.records.filter(r => adminSinFinanzas(r.fields) || (r.fields.Rol !== ROLES.ADMIN && esDeSuGerencia({ gerente: gerenciaColaborador(r.fields) }, eventoFields || {}))).map(r => r.id);
  return { admins, gerentes };
}

// Manteles corrugados o de lentejuela: el gerente de Divanna sabe que hay que
// pedirlos a un proveedor externo (los Admin ya lo ven en el aviso del pedido).
async function avisarProveedorExterno({ folio, nombre, detalle, servicios, productos }) {
  const { gerentes } = await gerenciaDe({ Negocio: 'Divanna Eventos', Servicios_Solicitados: servicios, Productos: JSON.stringify(productos || []) });
  if (!gerentes.length) return 0;
  return enviarTelegramEquipo({ texto: `🧺 Pedido ${folio}${nombre ? ' (' + nombre + ')' : ''}: hay que pedir a proveedor externo ${detalle}. DiMa le dijo al cliente que se revisa la disponibilidad.`, soloColaboradores: gerentes });
}

// Aviso inmediato de un cambio pedido por el cliente. Devuelve cuántos avisos se entregaron.
async function avisarCambioPedido({ folio, nombre, servicios, montoEstimado, indicaciones, urgente, autorizado, eventoFields }) {
  const { admins, gerentes } = await gerenciaDe(eventoFields);
  const titulo = `${urgente ? '⚠️ URGENTE · ' : ''}✏️ Cambio en el pedido ${folio}`;
  const estado = autorizado
    ? 'Ya estaba autorizado: Diana lo revisa y lo confirma o descarta en el dashboard. El equipo se entera cuando lo confirme.'
    : 'Todavía no se cotiza: ya quedó actualizado en el dashboard.';
  const base = [
    `${titulo}${nombre ? ' (' + nombre + ')' : ''}`,
    urgente ? 'Faltan menos de 24 horas para el evento.' : null,
    estado,
    '',
    `Así lo quiere ahora:\n${servicios}`,
    indicaciones ? `\n📌 ${indicaciones}` : null,
  ].filter(l => l !== null).join('\n');
  const conMonto = montoEstimado > 0 ? `${base}\n\nNuevo estimado de DiMa: $${Number(montoEstimado).toLocaleString('es-MX')}` : base;
  const cuerpo = urgente ? 'Faltan menos de 24 h. Toca para verlo.' : 'Toca para ver lo que cambió.';

  const [tgAdmins, tgGerente, pushAdmins, pushGerente] = await Promise.all([
    admins.length ? enviarTelegramEquipo({ texto: conMonto, soloColaboradores: admins }) : 0,
    gerentes.length ? enviarTelegramEquipo({ texto: base, soloColaboradores: gerentes }) : 0,
    admins.length ? enviarPushEquipo({ titulo, cuerpo, soloColaboradores: admins, url: '/brigadas/dashboard.html' }) : 0,
    gerentes.length ? enviarPushEquipo({ titulo, cuerpo, soloColaboradores: gerentes, url: '/brigadas/' }) : 0,
  ]);
  return { telegram: tgAdmins + tgGerente, push: pushAdmins + pushGerente };
}

// Quien tiene el evento: brigada, encargada(s), gerente (El Vaso Maíz) y producción.
function equipoDelEvento(eventoFields, colaboradores) {
  const brigadas = eventoFields.Brigada_Asignada || [];
  const ids = new Set([...(eventoFields.Encargada || []), ...(eventoFields.Encargado_Produccion || [])]);
  colaboradores.forEach(c => {
    if ((c.fields.Brigada || []).some(b => brigadas.includes(b))) ids.add(c.id);
    if (esDeSuGerencia({ gerente: gerenciaColaborador(c.fields) }, eventoFields)) ids.add(c.id);
  });
  return [...ids];
}

// Diana confirma el cambio pendiente: se aplica y se avisa al equipo.
// Devuelve { error } o { avisados, porTelegram, porPush, produccion }.
async function confirmarCambio(eventoId, f, colaborador, colaboradores) {
  const c = leerCambio(f.Cambio_Cliente);
  if (!c || c.estado !== 'pendiente') return { error: 'Este evento no tiene un cambio pendiente.' };
  const campos = {
    Servicios_Solicitados: c.servicios,
    ...camposAgenda({ horaInicio: c.horaInicio, horasServicio: c.horasServicio, productos: c.productos || [] }),
    Cambio_Cliente: JSON.stringify({ ...c, estado: 'confirmado', confirmadoEl: new Date().toISOString(), confirmadoPor: colaborador.nombre }),
    Notas: `${f.Notas || ''}\n--- Cambio del cliente CONFIRMADO por ${colaborador.nombre} (${fechaCorta()}) ---`.slice(-90000),
    // El equipo vuelve a confirmar que vio el evento con el cambio.
    Enterado_Por: '',
    Enterado_Hora: null,
  };
  if (c.indicaciones && !(f.Instrucciones_Equipo || '').includes(c.indicaciones)) {
    campos.Instrucciones_Equipo = `${f.Instrucciones_Equipo ? f.Instrucciones_Equipo + '\n' : ''}Del cliente: ${c.indicaciones}`;
  }
  await airtable(EVENTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: eventoId, fields: campos }] }) });

  return avisarEquipoCambio(eventoId, f, colaborador, colaboradores, {
    servicios: c.servicios, indicaciones: c.indicaciones, horaInicio: c.horaInicio,
    explicacion: 'El cliente pidió un cambio y la gerencia ya lo confirmó. Ahora lleva:',
  });
}

// Avisa al equipo del evento (menos a quien hizo el cambio) que el pedido
// cambió, con el botón "Confirmar", y reenvía la producción si ya se había
// mandado. Lo usan el cambio del cliente confirmado y ✏️ Editar del dashboard.
async function avisarEquipoCambio(eventoId, f, colaborador, colaboradores, { servicios, indicaciones, horaInicio, explicacion }) {
  const equipo = equipoDelEvento(f, colaboradores).filter(id => id !== colaborador.id);
  let porTelegram = 0, porPush = 0;
  const erroresAvisos = [];
  if (equipo.length) {
    const titulo = `🔄 Cambió el pedido ${f.Folio_Evento || ''}`.trim();
    const hora = horaInicio || f.Hora_Inicio;
    const texto = [
      `${titulo}${f.Fecha_Evento ? ' (' + f.Fecha_Evento + (hora ? ' · ' + hora : '') + ')' : ''}`,
      explicacion,
      '',
      servicios,
      indicaciones ? `\n📌 ${indicaciones}` : null,
      '',
      'Confirma que lo viste con el botón o en la app ("Enterado").',
    ].filter(l => l !== null).join('\n');
    [porPush, porTelegram] = await Promise.all([
      enviarPushEquipo({ titulo, cuerpo: 'La gerencia cambió el pedido. Toca para verlo.', soloColaboradores: equipo }),
      enviarTelegramEquipo({ texto, soloColaboradores: equipo, errores: erroresAvisos, botones: botonConfirmar(eventoId) }),
    ]);
  }
  const produccion = (f.Encargado_Produccion || []).length
    ? await reenviarPorCambio(eventoId, f.Fecha_Evento).catch(err => { console.error('No se pudo reenviar la producción:', err.message); return { enviados: [], fallidos: [{ nombre: 'producción', motivo: 'error al reenviar' }] }; })
    : null;
  return { avisados: equipo.length, porTelegram, porPush, erroresAvisos, produccion };
}

// Diana descarta el cambio: no se aplica nada; queda anotado. Al cliente se
// le explica con "Mensaje para el cliente".
async function descartarCambio(eventoId, f, colaborador) {
  const c = leerCambio(f.Cambio_Cliente);
  if (!c || c.estado !== 'pendiente') return { error: 'Este evento no tiene un cambio pendiente.' };
  await airtable(EVENTOS, {
    method: 'PATCH',
    body: JSON.stringify({ records: [{ id: eventoId, fields: {
      Cambio_Cliente: JSON.stringify({ ...c, estado: 'descartado', descartadoEl: new Date().toISOString(), descartadoPor: colaborador.nombre }),
      Notas: `${f.Notas || ''}\n--- Cambio del cliente DESCARTADO por ${colaborador.nombre} (${fechaCorta()}) ---`.slice(-90000),
    } }] }),
  });
  return {};
}

// Cambio de último momento que anota la brigada (Víctor 2026-12-03): el cliente
// cambia en el evento el color del mantel, la copa, los platos... Cualquiera de
// la brigada lo escribe en la app (texto libre) y se aplica al momento: queda en
// EVENTOS.Cambios_Ultima_Hora (un renglón por cambio) y se avisa por Telegram.
// Diana y Víctor reciben "💲 revisa si cambia el cobro" (la brigada no ve montos);
// el gerente y el equipo del evento, sin esa línea. A quien lo anotó no se le avisa.
// Devuelve { error } o { avisados, historial }.
async function cambioUltimaHora(eventoId, f, colaborador, texto) {
  const limpio = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (limpio.length < 3) return { error: 'Escribe qué cambió (ej. "mantel rosa en vez de beige").' };
  const quien = colaborador.nombre || 'Alguien del equipo';
  const renglon = `${fechaCorta()} · ${quien}: ${limpio}`;
  const historial = [String(f.Cambios_Ultima_Hora || '').trim(), renglon].filter(Boolean).join('\n');
  await airtable(EVENTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: eventoId, fields: { Cambios_Ultima_Hora: historial } }] }) });

  const data = await airtable(`${COLABORADORES_TABLE}?filterByFormula=${encodeURIComponent('{Activo}')}`);
  const colaboradores = data.records;
  const admins = colaboradores.filter(r => r.fields.Rol === ROLES.ADMIN && !adminSinFinanzas(r.fields)).map(r => r.id);
  const resto = new Set(equipoDelEvento(f, colaboradores));
  colaboradores.filter(r => adminSinFinanzas(r.fields)).forEach(r => resto.add(r.id));
  admins.forEach(id => resto.delete(id));
  const quitarAutor = ids => ids.filter(id => id !== colaborador.id);
  const folio = f.Folio_Evento || eventoId;
  const base = `🔄 Cambio de último momento · ${folio}${f.Ubicacion ? ' (' + f.Ubicacion + ')' : ''}\n${quien}: ${limpio}`;
  const errores = [];
  const [a, b] = await Promise.all([
    quitarAutor(admins).length ? enviarTelegramEquipo({ texto: `${base}\n\n💲 Revisa si cambia el cobro.`, soloColaboradores: quitarAutor(admins), errores }) : 0,
    quitarAutor([...resto]).length ? enviarTelegramEquipo({ texto: base, soloColaboradores: quitarAutor([...resto]), errores }) : 0,
  ]);
  if (errores.length) console.error('Avisos de cambio de último momento con error:', errores);
  return { avisados: (a || 0) + (b || 0), historial };
}

module.exports = { avisarProveedorExterno, avisarCambioPedido, confirmarCambio, descartarCambio, equipoDelEvento, avisarEquipoCambio, cambioUltimaHora };
