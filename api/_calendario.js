// api/_calendario.js
// Calendario del equipo (decisión de Víctor 2026-10-29):
// - Todos los de la app ven todos los eventos autorizados (sin montos) y los
//   días bloqueados. Diana y Víctor modifican todo; la gerente de El Vaso Maíz
//   solo lo de El Vaso Maíz.
// - Se puede mover fecha y hora, cambiar horas de servicio, cancelar y
//   bloquear días. Cada cambio avisa al equipo asignado (y al staff que ya
//   confirmó) y se refleja en Google Calendar.
// - Google Calendar (divannaeventos@gmail.com) es un espejo que lleva DiMa:
//   se crea al autorizar y se actualiza o borra con cada cambio
//   (EVENTOS.Google_Evento_ID). Lo que se cambie directo en Google NO regresa
//   a la plataforma.
// Cancelar no borra el expediente: marca Cancelado, Autorizacion_Diana = NO y
// Estado = Cerrado (así el semáforo, producción y staff lo dejan fuera solos).

const { google } = require('googleapis');
const { ROLES, COLABORADORES_TABLE, esVasoMaiz, GERENCIAS, gerenciaDe, esDeSuGerencia, eventoDeGerencia, ocultoParaGerente, negocioDeGerencia, NOMBRE_GERENCIA, adminSinFinanzas } = require('./_sesion');
const { enviarPushEquipo } = require('./_push');
const { enviarTelegram, enviarTelegramEquipo } = require('./_telegram');
const { botonConfirmar } = require('./_eventos');
const { capacidadEvento, leerProductos, normalizarProductos, resumenManteles, infoManteles, PRODUCTOS, CLAVES } = require('./_productos');
const { esDecorador, conDescuento, redondo, MARCA_DECORADOR } = require('./_decorador');
const { buscarClientePorTelefono, camposAgenda, folioNuevo } = require('./_pedidos');
const { origenDePersona, paternidad } = require('./_origen');
const { diasLlenos } = require('./_agenda');
const { reenviarPorCambio } = require('./_produccion');
const { sincronizarSheets, sheetsConfigurado, enviarRecibo } = require('./_sheets');
const { zonaDe } = require('./_zonas');

const AIRTABLE_BASE_ID = 'appkpCfDADzQJ5G9H';
const TABLES = {
  EVENTOS: 'tblzLAin65BZPP2c6',
  BRIGADAS: 'tblwqJrIaC1MsMGNL',
  BLOQUEOS: 'tblHSdMCxW2kkiiC9',
  STAFF_EVENTO: 'tblvTVcC3NMt5ddjr',
};
const NEGOCIOS = { DV: 'Divanna Eventos', VM: 'El Vaso Maiz', AMBOS: 'Ambos' };
const ZONA = 'America/Mazatlan';
const HORAS_DEFAULT = 3;
const ID = /^rec[A-Za-z0-9]{14}$/;
const esFecha = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t || '');
const esHora = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');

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

const hoyCuliacan = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date());
const fechaCorta = () => new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short', timeZone: ZONA }).format(new Date());
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fechaTexto(iso) {
  if (!esFecha(iso)) return 'sin fecha';
  const d = new Date(`${iso}T12:00:00Z`);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`;
}

// ¿Puede este colaborador modificar este evento / bloquear este negocio?
// esEditor = captura eventos y ve el catálogo (Admin y gerentes).
const esEditor = (c) => c.rol === ROLES.ADMIN || !!c.gerente;
// Líder de brigada en el calendario (Víctor 2026-11-10): mueve, edita datos y
// productos (sin monto), cancela y bloquea días, solo en los eventos asignados
// a su brigada. Los asistentes y encargadas solo ven.
const esLider = (c) => !!c && c.rol === ROLES.LIDER;
const esDeSuBrigada = (c, f) => esLider(c) && !!c.brigadaId && ((f || {}).Brigada_Asignada || []).includes(c.brigadaId);
// Modifica en el calendario: Admin, gerentes y líderes (cada uno lo suyo).
const modificaCalendario = (c) => esEditor(c) || esLider(c);
// Cada gerente, su negocio; cada líder, los eventos de su brigada. Casa Isabella no bloquea días (es parte de Divanna).
function puedeEditarEvento(c, f) {
  if (c.rol === ROLES.ADMIN) return true;
  if (ocultoParaGerente(c, f)) return false;
  // Gerente asignado en "👷 Asignar" (Encargada): p. ej. Mario en un evento de Divanna que le dio Eden.
  const asignado = !!c.gerente && ((f || {}).Encargada || []).includes(c.id);
  return esDeSuGerencia(c, f) || esDeSuBrigada(c, f) || asignado;
}
// El líder (sin gerencia) bloquea días de Divanna: las brigadas de mobiliario son de Divanna.
const negociosBloqueo = (c) => c.rol === ROLES.ADMIN ? [NEGOCIOS.AMBOS, NEGOCIOS.DV, NEGOCIOS.VM]
  : c.gerente === GERENCIAS.VM ? [NEGOCIOS.VM] : c.gerente === GERENCIAS.DV ? [NEGOCIOS.DV] : esLider(c) && !c.gerente ? [NEGOCIOS.DV] : [];
function puedeBloquear(c, negocio) {
  return negociosBloqueo(c).includes(negocio);
}
// Quitar un bloqueo: el líder solo los que puso él (Creado_Por); Admin y gerentes, los de su negocio.
function puedeQuitarBloqueo(c, bf) {
  const negocio = (bf || {}).Negocio || NEGOCIOS.AMBOS;
  if (!puedeBloquear(c, negocio)) return false;
  return c.rol === ROLES.ADMIN || !!c.gerente || String((bf || {}).Creado_Por || '') === String(c.nombre || '');
}
const textoGerencia = (c) => NOMBRE_GERENCIA[c.gerente] || 'tu negocio';

// ---------- Google Calendar (espejo) ----------

function googleConfigurado() {
  return !!(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY && process.env.GOOGLE_CALENDAR_ID);
}

function calendarioGoogle() {
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/calendar'],
  });
  return google.calendar({ version: 'v3', auth });
}

function sumarHoras(fecha, hora, horas) {
  const [h, m] = hora.split(':').map(Number);
  const total = h * 60 + m + Math.round(horas * 60);
  const dias = Math.floor(total / (24 * 60));
  const resto = total % (24 * 60);
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return { fecha: d.toISOString().slice(0, 10), hora: `${String(Math.floor(resto / 60)).padStart(2, '0')}:${String(resto % 60).padStart(2, '0')}` };
}
const diaSiguiente = (fecha) => sumarHoras(fecha, '00:00', 24).fecha;

// Evento de Google a partir del EVENTO de Airtable (sin montos).
function aGoogle(f, nombres = {}) {
  const vm = esVasoMaiz(f);
  const titulo = `${vm ? '🌽' : '🎉'} ${f.Folio_Evento || 'Evento'}${f.Ubicacion ? ' · ' + f.Ubicacion : ''}`;
  const lineas = [
    `Negocio: ${f.Negocio || (vm ? NEGOCIOS.VM : 'sin especificar')}`,
    nombres.brigada ? `Brigada: ${nombres.brigada}` : 'Brigada: sin asignar',
    nombres.encargadas ? `Encargada: ${nombres.encargadas}` : null,
    f.Invitados ? `Invitados: ${f.Invitados}` : null,
    f.Servicios_Solicitados ? `\nLleva:\n${String(f.Servicios_Solicitados).slice(0, 1500)}` : null,
    f.Instrucciones_Equipo ? `\nInstrucciones:\n${String(f.Instrucciones_Equipo).slice(0, 1000)}` : null,
    '\nLo administra DiMa: los cambios se hacen en la app (lo que se cambie aquí no regresa a la app).',
  ].filter(Boolean);
  const evento = { summary: titulo, location: f.Ubicacion || undefined, description: lineas.join('\n') };
  if (esHora(f.Hora_Inicio)) {
    const fin = sumarHoras(f.Fecha_Evento, f.Hora_Inicio, Number(f.Horas_Servicio) || HORAS_DEFAULT);
    evento.start = { dateTime: `${f.Fecha_Evento}T${f.Hora_Inicio}:00`, timeZone: ZONA };
    evento.end = { dateTime: `${fin.fecha}T${fin.hora}:00`, timeZone: ZONA };
  } else {
    evento.start = { date: f.Fecha_Evento };
    evento.end = { date: diaSiguiente(f.Fecha_Evento) };
  }
  return evento;
}

async function nombresDe(f) {
  const brigadaIds = f.Brigada_Asignada || [];
  const encargadas = f.Encargada || [];
  const [bs, e] = await Promise.all([
    Promise.all(brigadaIds.map(id => airtable(`${TABLES.BRIGADAS}/${id}`).catch(() => null))),
    encargadas.length ? airtable(`${COLABORADORES_TABLE}?filterByFormula=${encodeURIComponent(`OR(${encargadas.map(id => `RECORD_ID()="${id}"`).join(',')})`)}`).catch(() => null) : null,
  ]);
  return {
    brigada: bs.filter(Boolean).map(b => b.fields.Nombre_Brigada || '').filter(Boolean).join(' + '),
    encargadas: e ? e.records.map(r => r.fields.Nombre || '').filter(Boolean).join(', ') : '',
  };
}

// Deja Google igual que el EVENTO: lo crea, lo actualiza o lo borra.
// Devuelve { ok, accion, error } y nunca lanza (el motivo se muestra a quien hizo el cambio).
// Google completo: Calendar + Sheets de pedidos (api/_sheets.js). ok solo si los dos salieron.
async function sincronizarEvento(eventoId) {
  const [cal, sheets] = await Promise.all([sincronizarCalendario(eventoId), sincronizarSheets(eventoId)]);
  if (sheets.ok) return { ...cal, sheets };
  return { ...cal, ok: false, error: [cal.ok ? '' : cal.error, sheets.error].filter(Boolean).join(' · '), sheets };
}

async function sincronizarCalendario(eventoId) {
  if (!googleConfigurado()) return { ok: false, error: 'Google Calendar no está configurado en Vercel.' };
  try {
    const r = await airtable(`${TABLES.EVENTOS}/${eventoId}`);
    const f = r.fields;
    const cal = calendarioGoogle();
    const calendarId = process.env.GOOGLE_CALENDAR_ID;
    const idGoogle = f.Google_Evento_ID || '';
    const debeEstar = f.Autorizacion_Diana === 'SI' && !f.Cancelado && esFecha(f.Fecha_Evento);
    if (!debeEstar) {
      if (!idGoogle) return { ok: true, accion: 'nada' };
      await cal.events.delete({ calendarId, eventId: idGoogle }).catch(err => { if (err.code !== 404 && err.code !== 410) throw err; });
      await airtable(TABLES.EVENTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: eventoId, fields: { Google_Evento_ID: '' } }] }) });
      return { ok: true, accion: 'borrado' };
    }
    const cuerpo = aGoogle(f, await nombresDe(f));
    if (idGoogle) {
      try {
        await cal.events.update({ calendarId, eventId: idGoogle, requestBody: cuerpo });
        return { ok: true, accion: 'actualizado' };
      } catch (err) {
        if (err.code !== 404 && err.code !== 410) throw err; // si lo borraron en Google, se vuelve a crear
      }
    }
    const creado = await cal.events.insert({ calendarId, requestBody: cuerpo });
    await airtable(TABLES.EVENTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: eventoId, fields: { Google_Evento_ID: creado.data.id } }] }) });
    return { ok: true, accion: 'creado' };
  } catch (err) {
    console.error('Error sincronizando Google Calendar:', err.message);
    return { ok: false, error: `Google Calendar: ${err.message}` };
  }
}

// ---------- Lectura (todos) ----------

function rangoMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  const desde = `${mes}-01`;
  const sig = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, '0')}-01`;
  return { desde, sig };
}

// Eventos autorizados y días bloqueados de un mes (YYYY-MM), sin montos.
async function vistaMes(colaborador, mes) {
  const { desde, sig } = rangoMes(mes);
  const enRango = (campo) => `AND(NOT(IS_BEFORE({${campo}}, DATETIME_PARSE("${desde}"))), IS_BEFORE({${campo}}, DATETIME_PARSE("${sig}")))`;
  const [eventos, bloqueos, brigadas] = await Promise.all([
    todas(`${TABLES.EVENTOS}?filterByFormula=${encodeURIComponent(`AND({Autorizacion_Diana} = "SI", NOT({Cancelado}), ${enRango('Fecha_Evento')})`)}`),
    todas(`${TABLES.BLOQUEOS}?filterByFormula=${encodeURIComponent(enRango('Fecha'))}`),
    todas(`${TABLES.BRIGADAS}?fields%5B%5D=Nombre_Brigada`),
  ]);
  const nombreBrigada = new Map(brigadas.map(b => [b.id, b.fields.Nombre_Brigada || '']));
  // Nombre y teléfono del cliente en la tarjeta (Víctor 2026-11-10), solo de los eventos que
  // cada quien puede modificar; Diana y Víctor, de todos. Si falla, el calendario sale sin ellos.
  const visibles = eventos.filter(r => !ocultoParaGerente(colaborador, r.fields));
  const idsClientes = [...new Set(visibles.filter(r => puedeEditarEvento(colaborador, r.fields)).map(r => (r.fields.Cliente || [])[0]).filter(id => ID.test(id || '')))];
  const clientes = new Map();
  try {
    for (let i = 0; i < idsClientes.length; i += 50) {
      const formula = `OR(${idsClientes.slice(i, i + 50).map(id => `RECORD_ID()="${id}"`).join(',')})`;
      (await todas(`${TABLA_CLIENTES}?filterByFormula=${encodeURIComponent(formula)}&fields%5B%5D=Nombre&fields%5B%5D=Telefono_WhatsApp`))
        .forEach(c => clientes.set(c.id, { nombre: c.fields.Nombre || '', telefono: c.fields.Telefono_WhatsApp || '' }));
    }
  } catch (err) { console.error('Calendario: no se pudieron leer los clientes:', err.message); }
  // Días sin cupo del mes (con las reglas del semáforo). Si falla, se dice.
  const ultimo = new Date(`${sig}T12:00:00Z`); ultimo.setUTCDate(ultimo.getUTCDate() - 1);
  let llenos = [], llenosError = false;
  try { llenos = (await diasLlenos(desde, ultimo.toISOString().slice(0, 10))).filter(d => d.negocios.length); } catch (err) { console.error('No se pudieron calcular los días llenos:', err.message); llenosError = true; }
  return {
    mes,
    llenos,
    llenosError,
    puedeEditar: esEditor(colaborador),
    // Líder: modifica los eventos de su brigada y bloquea días (sin capturar eventos).
    modifica: modificaCalendario(colaborador),
    puedeCobrar: colaborador.rol === ROLES.ADMIN,
    // Para capturar eventos de El Vaso Maíz (paquetes y piezas del catálogo).
    catalogoVM: esEditor(colaborador) ? CLAVES.filter(k => PRODUCTOS[k].negocio === NEGOCIOS.VM).map(k => ({ clave: k, nombre: PRODUCTOS[k].nombre })) : [],
    // Cada gerente captura en su negocio (Casa Isabella: Divanna, con el salón).
    catalogoGerente: colaborador.rol !== ROLES.ADMIN && colaborador.gerente ? CLAVES.filter(k => k !== 'otro' && PRODUCTOS[k].negocio === negocioDeGerencia(colaborador.gerente)).map(k => ({ clave: k, nombre: PRODUCTOS[k].nombre })) : null,
    negociosGerente: colaborador.rol !== ROLES.ADMIN && colaborador.gerente ? [negocioDeGerencia(colaborador.gerente)] : null,
    negociosBloqueo: negociosBloqueo(colaborador),
    catalogo: colaborador.rol === ROLES.ADMIN ? CLAVES.filter(k => k !== 'otro').map(k => ({ clave: k, nombre: `${PRODUCTOS[k].negocio === NEGOCIOS.VM ? 'VM · ' : 'DV · '}${PRODUCTOS[k].nombre}` })) : null,
    soloVasoMaiz: colaborador.rol !== ROLES.ADMIN,
    // Selector de manteles del ➕ Capturar evento (brigadas/manteles.js).
    manteles: esEditor(colaborador) ? infoManteles() : null,
    eventos: visibles.map(r => {
      const f = r.fields;
      const cli = puedeEditarEvento(colaborador, f) ? clientes.get((f.Cliente || [])[0]) : null;
      return {
        id: r.id,
        folio: f.Folio_Evento || '',
        ...paternidad(f),
        fecha: f.Fecha_Evento,
        hora: f.Hora_Inicio || '',
        horasServicio: f.Horas_Servicio || null,
        negocio: esVasoMaiz(f) ? NEGOCIOS.VM : (f.Negocio || NEGOCIOS.DV),
        ubicacion: f.Ubicacion || '',
        invitados: f.Invitados || null,
        brigada: (f.Brigada_Asignada || []).map(id => nombreBrigada.get(id)).filter(Boolean).join(' + '),
        estatus: f.Estatus_Logistico || '',
        enGoogle: !!f.Google_Evento_ID,
        editable: puedeEditarEvento(colaborador, f),
        clienteNombre: cli ? cli.nombre : '',
        clienteTelefono: cli ? cli.telefono : '',
        // Evento suyo (gerencia, asignado o de su brigada): en la app abre la ficha completa
        // de su pantalla principal (cliente, dinero, ✏️ Editar, 👷 Asignar). Víctor 2026-11-10.
        // Diana y Víctor: todos (la ficha del dashboard). Víctor 2026-11-11.
        propio: puedeEditarEvento(colaborador, f),
      };
    }).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)),
    bloqueos: bloqueos.map(r => ({
      id: r.id, fecha: r.fields.Fecha, negocio: r.fields.Negocio || NEGOCIOS.AMBOS, motivo: r.fields.Motivo || '',
      editable: puedeQuitarBloqueo(colaborador, r.fields),
    })).sort((a, b) => a.fecha.localeCompare(b.fecha)),
  };
}

// Vista de año (YYYY): cuántos eventos hay cada día y de qué negocio, y qué días están
// bloqueados. Solo conteos, sin clientes ni montos (Víctor 2026-12-03: día, mes y año).
async function vistaAnio(colaborador, anio) {
  const desde = `${anio}-01-01`, sig = `${Number(anio) + 1}-01-01`;
  const enRango = (campo) => `AND(NOT(IS_BEFORE({${campo}}, DATETIME_PARSE("${desde}"))), IS_BEFORE({${campo}}, DATETIME_PARSE("${sig}")))`;
  const [eventos, bloqueos] = await Promise.all([
    todas(`${TABLES.EVENTOS}?filterByFormula=${encodeURIComponent(`AND({Autorizacion_Diana} = "SI", NOT({Cancelado}), ${enRango('Fecha_Evento')})`)}`),
    todas(`${TABLES.BLOQUEOS}?filterByFormula=${encodeURIComponent(enRango('Fecha'))}`),
  ]);
  const dias = {};
  eventos.filter(r => !ocultoParaGerente(colaborador, r.fields) && r.fields.Fecha_Evento).forEach(r => {
    const f = r.fields;
    const d = (dias[f.Fecha_Evento] = dias[f.Fecha_Evento] || { total: 0, negocios: [] });
    d.total++;
    d.negocios.push(esVasoMaiz(f) ? NEGOCIOS.VM : (f.Negocio || NEGOCIOS.DV));
  });
  return {
    anio: String(anio),
    dias,
    bloqueos: [...new Set(bloqueos.map(r => r.fields.Fecha).filter(Boolean))].sort(),
  };
}

// Días bloqueados de hoy en adelante (para DiMa al cotizar).
async function bloqueosProximos(dias = 240) {
  const hoy = hoyCuliacan();
  const hasta = sumarHoras(hoy, '00:00', dias * 24).fecha;
  const formula = `AND(NOT(IS_BEFORE({Fecha}, DATETIME_PARSE("${hoy}"))), IS_BEFORE({Fecha}, DATETIME_PARSE("${hasta}")))`;
  return (await todas(`${TABLES.BLOQUEOS}?filterByFormula=${encodeURIComponent(formula)}`))
    .map(r => ({ fecha: r.fields.Fecha, negocio: r.fields.Negocio || NEGOCIOS.AMBOS, motivo: r.fields.Motivo || '' }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// ---------- Avisos al equipo ----------

// Brigada, encargada(s), gerente (El Vaso Maíz), producción y staff que confirmó.
async function equipoDe(eventoId, f) {
  const brigadas = f.Brigada_Asignada || [];
  const ids = new Set([...(f.Encargada || []), ...(f.Encargado_Produccion || [])]);
  const [colaboradores, staff] = await Promise.all([
    todas(`${COLABORADORES_TABLE}?filterByFormula=${encodeURIComponent('{Activo}')}`),
    todas(`${TABLES.STAFF_EVENTO}?filterByFormula=${encodeURIComponent('{Estado} = "Confirmó"')}`),
  ]);
  colaboradores.forEach(c => {
    if ((c.fields.Brigada || []).some(b => brigadas.includes(b))) ids.add(c.id);
    const g = gerenciaDe(c.fields);
    if ((g && eventoDeGerencia(g, f)) || adminSinFinanzas(c.fields)) ids.add(c.id);
  });
  staff.filter(s => (s.fields.Evento || [])[0] === eventoId).forEach(s => ids.add((s.fields.Colaborador || [])[0]));
  // Diana y Víctor: se les avisa cuando mueve o cancela alguien que no es Admin (líder o gerente).
  const admins = colaboradores.filter(c => String(c.fields.Rol || '').trim() === ROLES.ADMIN).map(c => c.id);
  return { ids: [...ids].filter(Boolean), staff: staff.filter(s => (s.fields.Evento || [])[0] === eventoId), admins };
}

async function avisar(colaborador, ids, titulo, texto, eventoId, conBoton) {
  const destinos = ids.filter(id => id !== colaborador.id);
  if (!destinos.length) return { avisados: 0, porTelegram: 0, porPush: 0 };
  const [porPush, porTelegram] = await Promise.all([
    enviarPushEquipo({ titulo, cuerpo: 'Toca para verlo.', soloColaboradores: destinos }),
    enviarTelegramEquipo({ texto, soloColaboradores: destinos, ...(conBoton ? { botones: botonConfirmar(eventoId) } : {}) }),
  ]);
  return { avisados: destinos.length, porTelegram, porPush };
}

// ---------- Escritura (Diana, Víctor y la gerente) ----------

async function leerEditable(colaborador, eventoId) {
  if (!ID.test(eventoId || '')) return { error: 'Parámetros inválidos' };
  const r = await airtable(`${TABLES.EVENTOS}/${eventoId}`);
  if (!puedeEditarEvento(colaborador, r.fields)) return { error: `Solo puedes modificar eventos de ${textoGerencia(colaborador)}.`, codigo: 403 };
  if (r.fields.Cancelado) return { error: 'Este evento ya está cancelado.', codigo: 409 };
  return { f: r.fields };
}

// Mover fecha/hora y/o cambiar horas de servicio.
async function mover(colaborador, body) {
  const { f, error, codigo } = await leerEditable(colaborador, body.eventoId);
  if (error) return { error, codigo };
  const fecha = body.fecha;
  const hora = body.hora == null ? (f.Hora_Inicio || '') : String(body.hora);
  const horas = body.horasServicio == null || body.horasServicio === '' ? (f.Horas_Servicio || null) : Number(body.horasServicio);
  if (!esFecha(fecha)) return { error: 'Elige la fecha.' };
  if (fecha < hoyCuliacan()) return { error: 'No se puede mover un evento a una fecha que ya pasó.' };
  if (hora && !esHora(hora)) return { error: 'La hora debe ser como 18:00.' };
  if (horas !== null && !(horas >= 1 && horas <= 12)) return { error: 'Las horas de servicio van de 1 a 12.' };
  const antes = `${fechaTexto(f.Fecha_Evento)}${f.Hora_Inicio ? ' ' + f.Hora_Inicio : ''}${f.Horas_Servicio ? ` (${f.Horas_Servicio} h)` : ''}`;
  const ahora = `${fechaTexto(fecha)}${hora ? ' ' + hora : ''}${horas ? ` (${horas} h)` : ''}`;
  if (fecha === f.Fecha_Evento && hora === (f.Hora_Inicio || '') && horas === (f.Horas_Servicio || null)) return { error: 'No cambiaste nada.' };

  const campos = {
    Fecha_Evento: fecha,
    Hora_Inicio: hora,
    Horas_Servicio: horas,
    Enterado_Por: '',
    Enterado_Hora: null,
    Notas: `${f.Notas || ''}\n--- ${colaborador.nombre} movió el evento en el calendario (${fechaCorta()}): ${antes} → ${ahora} ---`.slice(-90000),
  };
  // El personal de El Vaso Maíz depende de las horas de servicio.
  const productos = leerProductos(f.Productos);
  if (productos.length && horas !== (f.Horas_Servicio || null)) {
    const c = capacidadEvento(productos, horas);
    Object.assign(campos, { Piezas_Vaso_Maiz: c.piezas, Personal_Requerido: c.personal, Resumen_Capacidad: c.resumen });
  }
  await airtable(TABLES.EVENTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: body.eventoId, fields: campos }] }) });

  const { ids: equipo, staff, admins } = await equipoDe(body.eventoId, f);
  const ids = colaborador.rol === ROLES.ADMIN ? equipo : [...new Set([...equipo, ...admins])];
  // Las invitaciones del staff llevan la fecha del evento (choques de horario).
  if (staff.length && fecha !== f.Fecha_Evento) {
    await airtable(TABLES.STAFF_EVENTO, { method: 'PATCH', body: JSON.stringify({ records: staff.slice(0, 10).map(s => ({ id: s.id, fields: { Fecha_Evento: fecha } })) }) });
  }
  const titulo = `📅 Se movió ${f.Folio_Evento || 'un evento'}`;
  const texto = `${titulo}\nAntes: ${antes}\nAhora: ${ahora}${f.Ubicacion ? '\n📍 ' + f.Ubicacion : ''}\n\nLo cambió ${colaborador.nombre}. Confirma que lo viste con el botón o en la app ("Enterado").`;
  const avisos = await avisar(colaborador, ids, titulo, texto, body.eventoId, true);
  const google = await sincronizarEvento(body.eventoId);
  const produccion = (f.Encargado_Produccion || []).length ? await reenviarPorCambio(body.eventoId, fecha).catch(() => null) : null;
  const diaLleno = fecha !== f.Fecha_Evento ? await avisarSiLleno(fecha, esVasoMaiz(f) ? NEGOCIOS.VM : (f.Negocio || NEGOCIOS.DV)) : null;
  return { ok: true, ...avisos, google, produccion, diaLleno };
}

async function cancelar(colaborador, body) {
  const { f, error, codigo } = await leerEditable(colaborador, body.eventoId);
  if (error) return { error, codigo };
  const motivo = String(body.motivo || '').trim().slice(0, 300);
  if (!motivo) return { error: 'Escribe el motivo de la cancelación.' };
  await airtable(TABLES.EVENTOS, {
    method: 'PATCH',
    body: JSON.stringify({ records: [{ id: body.eventoId, fields: {
      Cancelado: true,
      Autorizacion_Diana: 'NO',
      Estado: 'Cerrado',
      Notas: `${f.Notas || ''}\n--- CANCELADO por ${colaborador.nombre} (${fechaCorta()}): ${motivo} ---`.slice(-90000),
    } }] }),
  });
  const { ids: equipo, admins } = await equipoDe(body.eventoId, f);
  const ids = colaborador.rol === ROLES.ADMIN ? equipo : [...new Set([...equipo, ...admins])];
  const titulo = `❌ Se canceló ${f.Folio_Evento || 'un evento'}`;
  const texto = `${titulo} (${fechaTexto(f.Fecha_Evento)}${f.Hora_Inicio ? ' ' + f.Hora_Inicio : ''}${f.Ubicacion ? ' · ' + f.Ubicacion : ''}).\nMotivo: ${motivo}\nYa no hay que ir ni preparar nada. Lo canceló ${colaborador.nombre}.`;
  const avisos = await avisar(colaborador, ids, titulo, texto, body.eventoId, false);
  const google = await sincronizarEvento(body.eventoId);
  return { ok: true, ...avisos, google };
}

// 🗑️ Borrar (solo Diana y Víctor; pedido de Víctor 2026-11-01): para eventos que
// no debían existir (pruebas, duplicados, capturas por error). Cancelar deja el
// expediente; borrar lo quita: primero lo saca de Google Calendar y marca
// "Cancelado" su renglón en la hoja (si estaba), luego borra sus cobros y sus
// invitaciones de staff, y al final el evento. No avisa al equipo.
// Los gastos y las fotos de comanda ligados se quedan (son dinero o papeles
// reales): Airtable solo les quita el vínculo. El cliente también se queda.
// Con revisar: true solo dice qué se borraría. Para borrar hay que escribir el folio.
const TABLAS_LIGADAS = { COBROS: 'tblb8ADFukpm6nRZV', STAFF_EVENTO: TABLES.STAFF_EVENTO };
// Solo se piden campos que existen en esa tabla (un nombre que no existe da error 422).
async function ligadosA(tabla, eventoId, campos = ['Evento']) {
  return (await todas(`${tabla}?${campos.map(c => `fields%5B%5D=${c}`).join('&')}`)).filter(r => (r.fields.Evento || []).includes(eventoId));
}
async function borrarRegistros(tabla, ids) {
  for (let i = 0; i < ids.length; i += 10) {
    await airtable(`${tabla}?${ids.slice(i, i + 10).map(id => `records%5B%5D=${id}`).join('&')}`, { method: 'DELETE' });
  }
}
async function borrar(colaborador, body) {
  if (colaborador.rol !== ROLES.ADMIN) return { error: 'Solo Diana y Víctor pueden borrar eventos.', codigo: 403 };
  if (!ID.test(body.eventoId || '')) return { error: 'Parámetros inválidos' };
  const f = (await airtable(`${TABLES.EVENTOS}/${body.eventoId}`)).fields || {};
  const folio = f.Folio_Evento || 'BORRAR';
  const [cobros, staff] = await Promise.all([ligadosA(TABLAS_LIGADAS.COBROS, body.eventoId, ['Evento', 'Monto']), ligadosA(TABLAS_LIGADAS.STAFF_EVENTO, body.eventoId)]);
  const resumen = {
    folio,
    cobros: cobros.length,
    montoCobros: cobros.reduce((t, c) => t + (Number(c.fields.Monto) || 0), 0),
    staff: staff.length,
    enGoogle: !!f.Google_Evento_ID,
    enSheets: !!f.En_Sheets,
  };
  if (body.revisar) return { ok: true, revisar: resumen };
  if (String(body.confirmar || '').trim().toUpperCase() !== folio.toUpperCase()) return { error: `Para borrar escribe exactamente ${folio}.` };

  // 1) Fuera de Google: se marca cancelado y se sincroniza solo lo que sí estaba.
  const avisosGoogle = [];
  if (resumen.enGoogle || resumen.enSheets) {
    await airtable(TABLES.EVENTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: body.eventoId, fields: { Cancelado: true, Autorizacion_Diana: 'NO', Estado: 'Cerrado' } }] }) });
    if (resumen.enGoogle) { const c = await sincronizarCalendario(body.eventoId); if (!c.ok) avisosGoogle.push(`${c.error} (bórralo a mano en Google Calendar)`); }
    if (resumen.enSheets) { const s = await sincronizarSheets(body.eventoId); if (!s.ok) avisosGoogle.push(`Hoja de Google: ${s.error}`); }
  }
  // 2) Lo que solo existe por este evento; 3) el evento.
  await borrarRegistros(TABLAS_LIGADAS.COBROS, cobros.map(r => r.id));
  await borrarRegistros(TABLAS_LIGADAS.STAFF_EVENTO, staff.map(r => r.id));
  await borrarRegistros(TABLES.EVENTOS, [body.eventoId]);
  console.log(`Evento ${folio} (${body.eventoId}) BORRADO por ${colaborador.nombre}: ${resumen.cobros} cobros, ${resumen.staff} invitaciones.`);
  return { ok: true, borrado: resumen, avisosGoogle };
}

async function bloquear(colaborador, body) {
  const negocio = body.negocio;
  if (![NEGOCIOS.DV, NEGOCIOS.VM, NEGOCIOS.AMBOS].includes(negocio)) return { error: 'Elige el negocio.' };
  if (!puedeBloquear(colaborador, negocio)) return { error: 'No puedes bloquear días de ese negocio.', codigo: 403 };
  if (!esFecha(body.fecha) || body.fecha < hoyCuliacan()) return { error: 'Elige una fecha de hoy en adelante.' };
  const motivo = String(body.motivo || '').trim().slice(0, 120);
  if (!motivo) return { error: 'Escribe el motivo (ej. vacaciones, mantenimiento).' };
  const creado = await airtable(TABLES.BLOQUEOS, {
    method: 'POST',
    body: JSON.stringify({ records: [{ fields: { Fecha: body.fecha, Negocio: negocio, Motivo: motivo, Creado_Por: colaborador.nombre } }] }),
  });
  const id = creado.records[0].id;
  let google = { ok: false, error: 'Google Calendar no está configurado en Vercel.' };
  if (googleConfigurado()) {
    try {
      const ev = await calendarioGoogle().events.insert({ calendarId: process.env.GOOGLE_CALENDAR_ID, requestBody: {
        summary: `⛔ No disponible (${negocio === NEGOCIOS.AMBOS ? 'los dos negocios' : negocio}): ${motivo}`,
        start: { date: body.fecha }, end: { date: diaSiguiente(body.fecha) },
      } });
      await airtable(TABLES.BLOQUEOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id, fields: { Google_Evento_ID: ev.data.id } }] }) });
      google = { ok: true, accion: 'creado' };
    } catch (err) {
      console.error('Error bloqueando en Google:', err.message);
      google = { ok: false, error: `Google Calendar: ${err.message}` };
    }
  }
  return { ok: true, id, google };
}

async function desbloquear(colaborador, body) {
  if (!ID.test(body.bloqueoId || '')) return { error: 'Parámetros inválidos' };
  const r = await airtable(`${TABLES.BLOQUEOS}/${body.bloqueoId}`);
  if (!puedeQuitarBloqueo(colaborador, r.fields)) return { error: esLider(colaborador) && !colaborador.gerente ? 'Solo puedes quitar los días que bloqueaste tú.' : 'No puedes quitar bloqueos de ese negocio.', codigo: 403 };
  if (r.fields.Google_Evento_ID && googleConfigurado()) {
    await calendarioGoogle().events.delete({ calendarId: process.env.GOOGLE_CALENDAR_ID, eventId: r.fields.Google_Evento_ID })
      .catch(err => { if (err.code !== 404 && err.code !== 410) console.error('Error quitando bloqueo en Google:', err.message); });
  }
  await airtable(`${TABLES.BLOQUEOS}/${body.bloqueoId}`, { method: 'DELETE' });
  return { ok: true };
}

// ---------- Día lleno ----------
let cacheLlenos = { hasta: 0, datos: [] };
// Después de autorizar, capturar o mover un evento: si su día quedó sin cupo
// para su negocio, avisa a Diana y Víctor (y a la gerente si es El Vaso Maíz).
// Devuelve { lleno, detalle } (o null si no se pudo revisar).
async function avisarSiLleno(fecha, negocio) {
  if (!esFecha(fecha)) return null;
  try {
    const dia = (await diasLlenos(fecha, fecha))[0];
    const negocios = dia ? dia.negocios.filter(n => !negocio || n === negocio || negocio === NEGOCIOS.AMBOS) : [];
    if (!negocios.length) return { lleno: false };
    const nombres = negocios.map(n => n === NEGOCIOS.VM ? 'El Vaso Maíz' : 'Divanna').join(' y ');
    const texto = `📅 El ${fechaTexto(fecha)} ya está LLENO para ${nombres} (${dia.detalle}).\nDiMa ya no ofrecerá ese día a los clientes de ${nombres}. Si aun así quieren meter otro, se puede capturar a mano en el calendario.`;
    // Admin y la gerencia del negocio lleno (se filtra en código con gerenciaDe, ver _sesion.js).
    const gente = await todas(`${COLABORADORES_TABLE}?filterByFormula=${encodeURIComponent('{Activo}')}`);
    const ids = gente.filter(c => {
      if (c.fields.Rol === ROLES.ADMIN) return true;
      const g = gerenciaDe(c.fields);
      return (g === GERENCIAS.VM && negocios.includes(NEGOCIOS.VM)) || (g === GERENCIAS.DV && negocios.includes(NEGOCIOS.DV)) || (g === GERENCIAS.CI && !!dia.casaIsabella);
    }).map(c => c.id);
    await Promise.all([
      enviarTelegramEquipo({ texto, soloColaboradores: ids }),
      enviarPushEquipo({ titulo: `📅 ${fechaTexto(fecha)}: día lleno`, cuerpo: `${nombres} ya no tiene cupo.`, soloColaboradores: ids }),
    ]);
    cacheLlenos.hasta = 0; // DiMa deja de ofrecer el día de inmediato
    return { lleno: true, detalle: dia.detalle, negocios };
  } catch (err) {
    console.error('No se pudo revisar si el día está lleno:', err.message);
    return null;
  }
}

// ---------- Evento nuevo → gerentes ----------
// Al autorizar o capturar un evento, avisa por Telegram y push a los gerentes
// del negocio (Eden, Mario, Ángela), sin montos, menos a quien lo hizo y
// menos lo que ese gerente no ve (Eden y Casa Isabella). Víctor 2026-11-10:
// a Eden no le llegaba nada de los eventos nuevos. Nunca lanza error.
function textoEventoNuevo(f) {
  const negocio = f.Negocio === NEGOCIOS.VM ? 'El Vaso Maíz' : f.Negocio === NEGOCIOS.DV ? 'Divanna' : 'sin negocio';
  const items = String(f.Servicios_Solicitados || '').trim();
  return `🆕 Evento nuevo ${f.Folio_Evento || ''} (${negocio})\n` +
    `📅 ${esFecha(f.Fecha_Evento) ? fechaTexto(f.Fecha_Evento) : 'sin fecha'}${f.Hora_Inicio ? ' · 🕒 ' + f.Hora_Inicio : ''}${f.Invitados ? ' · 👥 ' + f.Invitados : ''}\n` +
    (f.Ubicacion ? `📍 ${f.Ubicacion}\n` : '') +
    (items ? `\n${items.slice(0, 1500)}\n` : '') +
    '\nAsígnale brigada en la app ("👷 Asignar").';
}

async function avisarEventoNuevo(colaborador, f) {
  try {
    const gente = await todas(`${COLABORADORES_TABLE}?filterByFormula=${encodeURIComponent('{Activo}')}`);
    const ids = gente.filter(c => {
      if (colaborador && c.id === colaborador.id) return false;
      if (adminSinFinanzas(c.fields)) return true; // Gabriela: como gerente de los dos negocios
      const g = gerenciaDe(c.fields);
      if (!g || !eventoDeGerencia(g, f)) return false;
      return !ocultoParaGerente({ id: c.id, rol: ROLES.LIDER, gerente: g }, f);
    }).map(c => c.id);
    if (!ids.length) return 0;
    const [porTelegram] = await Promise.all([
      enviarTelegramEquipo({ texto: textoEventoNuevo(f), soloColaboradores: ids }),
      enviarPushEquipo({ titulo: `🆕 Evento nuevo ${f.Folio_Evento || ''}`, cuerpo: esFecha(f.Fecha_Evento) ? fechaTexto(f.Fecha_Evento) : 'Toca para verlo.', soloColaboradores: ids }),
    ]);
    return porTelegram;
  } catch (err) {
    console.error('No se pudo avisar el evento nuevo a los gerentes:', err.message);
    return 0;
  }
}

// Días llenos de hoy a 4 meses, para DiMa (se guarda 5 min por instancia).
async function llenosProximos() {
  if (Date.now() < cacheLlenos.hasta) return cacheLlenos.datos;
  const hoy = hoyCuliacan();
  const datos = await diasLlenos(hoy, sumarHoras(hoy, '00:00', 120 * 24).fecha);
  cacheLlenos = { hasta: Date.now() + 5 * 60 * 1000, datos };
  return datos;
}
const olvidarLlenos = () => { cacheLlenos.hasta = 0; };

// ---------- Capturar un evento a mano (➕ en el calendario) ----------
// Para los eventos que se apartaron fuera del chat (teléfono, en persona). Entra
// YA AUTORIZADO (sin cotización), con su checklist de carga; el cliente se busca
// por teléfono (si no existe se crea); el anticipo recibido queda como pago a
// Diana (así el cuadre y "por cobrar" ya lo saben). Diana y Víctor cualquier
// negocio; la gerente solo El Vaso Maíz.
const TABLA_CLIENTES = 'tblgViisKQRG9TVjh';
const TABLA_COBROS = 'tblb8ADFukpm6nRZV';
const FORMAS_PAGO = ['Efectivo', 'Transferencia', 'Depósito'];

function montoValido(valor) {
  const n = Math.round(Number(String(valor == null ? '' : valor).replace(/[$,\s]/g, '')) * 100) / 100;
  return Number.isFinite(n) && n > 0 && n <= 10000000 ? n : null;
}

// Captura manual (calendario, comanda por foto o escrita): lo ÚNICO obligatorio es
// nombre, teléfono y fecha (Víctor 2026-11-07). Lo demás (negocio, qué lleva,
// monto, hora, lugar…) se completa después con ✏️ Editar.
async function capturarEvento(colaborador, b) {
  const nombre = String(b.clienteNombre || '').trim().slice(0, 80);
  const tel = String(b.clienteTelefono || '').replace(/\D/g, '').slice(-10);
  if (!nombre) return { error: 'Escribe el nombre del cliente.' };
  if (tel.length !== 10) return { error: 'El teléfono del cliente debe tener 10 dígitos.' };
  if (!esFecha(b.fecha)) return { error: 'Elige la fecha del evento.' };
  // Sin negocio: el de la gerencia de quien captura; Diana y Víctor pueden dejarlo vacío.
  const negocio = [NEGOCIOS.DV, NEGOCIOS.VM].includes(b.negocio) ? b.negocio
    : (colaborador.gerente ? negocioDeGerencia(colaborador.gerente) : '');
  if (colaborador.rol !== ROLES.ADMIN && !(colaborador.gerente && negocio === negocioDeGerencia(colaborador.gerente))) return { error: `Solo puedes capturar eventos de ${textoGerencia(colaborador)}.`, codigo: 403 };
  const hora = String(b.hora || '');
  if (hora && !esHora(hora)) return { error: 'La hora debe ser como 18:00.' };
  const horas = b.horasServicio === '' || b.horasServicio == null ? null : Number(b.horasServicio);
  if (horas !== null && !(horas >= 1 && horas <= 12)) return { error: 'Las horas de servicio van de 1 a 12.' };
  const servicios = String(b.servicios || '').trim().slice(0, 4000);
  const contratado = montoValido(b.montoContratado) || 0;
  const anticipo = b.anticipo === '' || b.anticipo == null ? null : montoValido(b.anticipo);
  if (b.anticipo && !anticipo) return { error: 'El anticipo no es un monto válido.' };
  if (anticipo && !FORMAS_PAGO.includes(b.formaAnticipo)) return { error: 'Elige cómo se pagó el anticipo.' };
  const productos = normalizarProductos(Array.isArray(b.productos) ? b.productos : []);
  const manteles = resumenManteles(productos);
  if (manteles.error) return { error: manteles.error };
  if (anticipo && contratado && anticipo > contratado + manteles.cargo) return { error: 'El anticipo es mayor que lo contratado.' };
  const invitados = Number(b.invitados) > 0 && Number(b.invitados) < 100000 ? Math.round(Number(b.invitados)) : null;

  // Eden (Divanna) no captura eventos con el salón; Mario (Casa Isabella) solo esos.
  if (colaborador.rol !== ROLES.ADMIN && (servicios || productos.length) && !esDeSuGerencia(colaborador, { Negocio: negocio, Servicios_Solicitados: servicios, Productos: JSON.stringify(productos) })) {
    return { error: colaborador.gerente === GERENCIAS.CI ? 'Solo puedes capturar eventos que lleven Casa Isabella (agrega el salón).' : 'Los eventos con Casa Isabella los captura su gerente o Diana.', codigo: 403 };
  }

  // Cliente: el que ya tenga ese teléfono, o uno nuevo.
  let cliente = await buscarClientePorTelefono(tel);
  const clienteNuevo = !cliente;
  if (!cliente) {
    const nuevo = await airtable(TABLA_CLIENTES, { method: 'POST', body: JSON.stringify({ records: [{ fields: { Nombre: nombre, Telefono_WhatsApp: `+52${tel}`, Tipo_Cliente: 'Particular', Nivel: 'Nuevo' } }] }) });
    cliente = nuevo.records[0];
  }

  // Monto: lo contratado + cambios y extras de mantel; al decorador, 10% menos sobre el total.
  const decorador = esDecorador(cliente.fields);
  const sinDescuento = redondo(contratado + manteles.cargo);
  const total = decorador ? conDescuento(sinDescuento) : sinDescuento;
  if (anticipo && total && anticipo > total) return { error: 'El anticipo es mayor que lo contratado (ya con el 10% de decorador).' };

  const folio = await folioNuevo();
  const items = servicios.split('\n').map(s => s.trim()).filter(Boolean);
  const campos = {
    Folio_Evento: folio,
    Estado: 'Reservacion confirmada',
    Cliente: [cliente.id],
    ...(negocio ? { Negocio: negocio } : {}),
    Fecha_Evento: b.fecha,
    Servicios_Solicitados: servicios,
    Autorizacion_Diana: 'SI',
    ...(total ? { Monto_Estimado_IA: total } : {}),
    Items_Detallados_Cotizacion: items.join('\n'),
    Checklist_Items: items.join('\n'),
    Checklist_Items_Marcados: '[]',
    Notas: `Evento capturado a mano por ${colaborador.nombre} en el calendario (${fechaCorta()}).${decorador ? '\n' + MARCA_DECORADOR : ''}${b.notas ? '\n' + String(b.notas).slice(0, 2000) : ''}`,
    ...camposAgenda({ horaInicio: hora, horasServicio: horas, productos }),
  };
  if (String(b.ubicacion || '').trim()) campos.Ubicacion = String(b.ubicacion).trim().slice(0, 200);
  // Zona Norte/Sur para logística (api/_zonas.js): la que eligieron o la de la colonia/mapa.
  const zona = ['Norte', 'Sur'].includes(b.zona) ? b.zona : (campos.Ubicacion ? await zonaDe(campos.Ubicacion) : null);
  if (zona) campos.Zona = zona;
  if (invitados) campos.Invitados = invitados;
  if (String(b.instrucciones || '').trim()) campos.Instrucciones_Equipo = String(b.instrucciones).trim().slice(0, 2000);
  const creado = await airtable(TABLES.EVENTOS, { method: 'POST', body: JSON.stringify({ records: [{ fields: campos }] }) });
  const eventoId = creado.records[0].id;
  // Origen y quién lo autorizó aparte: si las columnas no existen, el evento ya quedó guardado igual.
  const quien = origenDePersona(colaborador.nombre);
  try {
    await airtable(TABLES.EVENTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: eventoId, fields: { Origen: quien, Autorizado_Por: quien } }], typecast: true }) });
  } catch (err) {
    console.error('No se pudo guardar Origen y Autorizado_Por, reintento solo Origen:', err.message);
    try {
      await airtable(TABLES.EVENTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: eventoId, fields: { Origen: quien } }], typecast: true }) });
    } catch (err2) {
      console.error('No se pudo guardar Origen:', err2.message);
    }
  }

  // El anticipo ya recibido entra como pago a Diana (cuadre y por cobrar).
  let anticipoGuardado = false;
  if (anticipo) {
    await airtable(TABLA_COBROS, { method: 'POST', body: JSON.stringify({ records: [{ fields: {
      Concepto: `${folio} · anticipo a ${colaborador.nombre}`, Monto: anticipo, Forma: b.formaAnticipo, Fecha: hoyCuliacan(),
      ...(negocio ? { Negocio: negocio } : {}), Evento: [eventoId], Recibido_Por: 'Diana', Reportado_Por: [colaborador.id],
    } }] }) });
    anticipoGuardado = true;
  }
  const google = await sincronizarEvento(eventoId);
  const diaLleno = negocio ? await avisarSiLleno(b.fecha, negocio) : null;
  await avisarEventoNuevo(colaborador, campos);
  // Sin recibo automático con el anticipo (Víctor 2026-11-07): se manda con 🧾 Mandar recibo si el cliente lo pide.
  const recibo = null;
  return { ok: true, eventoId, folio, diaLleno, recibo, clienteNuevo, cliente: cliente.fields ? cliente.fields.Nombre || nombre : nombre, anticipoGuardado, google, total, cargoManteles: manteles.cargo, decorador };
}

// Pasa a Google los eventos autorizados de hoy en adelante que todavía no están
// (los autorizados antes de que existiera la sincronización). En tandas, para
// no pasar el tiempo límite de Vercel. Solo Admin.
const TANDA = 20;
async function sincronizarPendientes(colaborador) {
  if (colaborador.rol !== ROLES.ADMIN) return { error: 'Solo Diana y Víctor.', codigo: 403 };
  if (!googleConfigurado()) return { error: 'Google Calendar no está configurado en Vercel.' };
  // Faltan los que no están en Calendar o (si ya hay hojas) no están en Sheets.
  const falta = sheetsConfigurado() ? 'OR({Google_Evento_ID} = "", NOT({En_Sheets}))' : '{Google_Evento_ID} = ""';
  const formula = `AND({Autorizacion_Diana} = "SI", NOT({Cancelado}), ${falta}, NOT(IS_BEFORE({Fecha_Evento}, DATETIME_PARSE("${hoyCuliacan()}"))))`;
  const pendientes = await todas(`${TABLES.EVENTOS}?filterByFormula=${encodeURIComponent(formula)}&fields%5B%5D=Folio_Evento`);
  const tanda = pendientes.slice(0, TANDA);
  const errores = [];
  let pasados = 0;
  for (const r of tanda) {
    const s = await sincronizarEvento(r.id);
    if (s.ok) pasados++; else errores.push(`${r.fields.Folio_Evento || r.id}: ${s.error}`);
  }
  return { ok: true, pasados, faltan: pendientes.length - tanda.length, errores: errores.slice(0, 5) };
}

module.exports = {
  fechaTexto,
  avisarSiLleno,
  avisarEventoNuevo,
  textoEventoNuevo,
  llenosProximos,
  olvidarLlenos,
  capturarEvento,
  sincronizarPendientes,
  NEGOCIOS,
  esEditor,
  esLider,
  esDeSuBrigada,
  modificaCalendario,
  puedeEditarEvento,
  puedeQuitarBloqueo,
  puedeBloquear,
  googleConfigurado,
  sincronizarEvento,
  vistaMes,
  vistaAnio,
  bloqueosProximos,
  mover,
  cancelar,
  borrar,
  bloquear,
  desbloquear,
  aGoogle,
  // Para 🚚 Logística (api/_logistica.js): mismo equipo y mismos avisos que al mover.
  equipoDe,
  avisar,
};
