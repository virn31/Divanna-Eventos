// api/_sesion.js
// Sesión de la app interna: cada colaborador entra con su usuario y PIN
// (tabla COLABORADORES) y recibe un token firmado con HMAC que trae su rol.
// Todas las llamadas de la app mandan ese token en el header Authorization.
//
// Requiere SESSION_SECRET en Vercel (texto largo aleatorio). Si se cambia,
// todos tienen que volver a entrar.

const crypto = require('crypto');

const AIRTABLE_BASE_ID = 'appkpCfDADzQJ5G9H';
const COLABORADORES_TABLE = 'tblHdz4vqUIlIdkwc';

// Nombres exactos de las opciones del campo Rol en COLABORADORES.
const ROLES = {
  ADMIN: 'Admin',
  LIDER: 'Lider de brigada',
  ASISTENTE: 'Asistente',
  ENCARGADA: 'Encargada de evento',
  // Chicas de El Vaso Maíz: solo usan Telegram (invitaciones de su coordinadora).
  STAFF: 'Staff',
};

const DURACION_MS = 7 * 24 * 60 * 60 * 1000;

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function firmar(payloadB64) {
  return b64url(crypto.createHmac('sha256', process.env.SESSION_SECRET).update(payloadB64).digest());
}

function crearToken(colaboradorId) {
  const payload = b64url(JSON.stringify({ sub: colaboradorId, exp: Date.now() + DURACION_MS }));
  return `${payload}.${firmar(payload)}`;
}

function leerToken(token) {
  if (!process.env.SESSION_SECRET || typeof token !== 'string') return null;
  const [payload, firma] = token.split('.');
  if (!payload || !firma) return null;
  const esperada = firmar(payload);
  if (firma.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return null;
  try {
    const datos = JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (!datos.sub || !(datos.exp > Date.now())) return null;
    return datos;
  } catch (e) {
    return null;
  }
}

async function airtableGet(path) {
  const res = await fetch(`https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${path}`, {
    headers: { Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Airtable error ${res.status}: ${await res.text()}`);
  return res.json();
}

function aColaborador(record) {
  const f = record.fields;
  return {
    id: record.id,
    nombre: f.Nombre || '',
    rol: rolDe(f),
    brigadaId: (f.Brigada || [])[0] || null,
    // Negocio que gerencia ('El Vaso Maiz', 'Divanna Eventos', 'Casa Isabella') o null.
    gerente: gerenciaDe(f),
  };
}

// Escapa un texto para usarlo dentro de comillas en filterByFormula.
function textoFormula(valor) {
  return String(valor).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

// Login: devuelve { token, colaborador } o null si el usuario/PIN no coinciden.
async function iniciarSesion(usuario, pin) {
  const formula = encodeURIComponent(
    `AND(LOWER({Usuario}) = "${textoFormula(usuario.toLowerCase())}", {PIN} = "${textoFormula(pin)}", {Activo})`
  );
  const data = await airtableGet(`${COLABORADORES_TABLE}?filterByFormula=${formula}&maxRecords=1`);
  const record = data && data.records[0];
  if (!record || !rolValido(record.fields.Rol)) return null;
  return { token: crearToken(record.id), colaborador: aColaborador(record) };
}

// Valida el token del header y que el colaborador siga activo con un rol
// permitido. Si no, responde 401/403 y devuelve null. Se consulta Airtable en
// cada llamada para que desactivar a alguien o cambiarle el rol aplique de inmediato.
async function requerirSesion(req, res, rolesPermitidos) {
  const header = req.headers['authorization'] || '';
  const datos = leerToken(header.startsWith('Bearer ') ? header.slice(7) : '');
  if (!datos) {
    res.status(401).json({ error: 'Tu sesión expiró, vuelve a entrar con tu PIN.' });
    return null;
  }
  const record = await airtableGet(`${COLABORADORES_TABLE}/${encodeURIComponent(datos.sub)}`);
  if (!record || !record.fields.Activo) {
    res.status(401).json({ error: 'Tu acceso ya no está activo. Habla con Diana o Víctor.' });
    return null;
  }
  const colaborador = aColaborador(record);
  if (!rolesPermitidos.includes(colaborador.rol)) {
    res.status(403).json({ error: 'Tu rol no tiene acceso a esta sección.' });
    return null;
  }
  return colaborador;
}

// Evento con parte de El Vaso Maíz (el negocio o piezas de El Vaso Maíz).
function esVasoMaiz(eventoFields) {
  return eventoFields.Negocio === 'El Vaso Maiz' || Number(eventoFields.Piezas_Vaso_Maiz) > 0;
}

// ---------- Gerentes por negocio (2026-11-03) ----------
// Ángela gerencia El Vaso Maíz, Eden Divanna Eventos y Mario Casa Isabella.
// Casa Isabella no es un negocio aparte: es el salón de Divanna. Un evento es
// "de Casa Isabella" si lleva el salón; esos los ve Mario y NO Eden.
// Se marcan en el campo Rol con una opción por negocio (ROLES_GERENTE). Por
// dentro un gerente es "Lider de brigada" (reporte del día, su brigada, cobros)
// con su negocio en colaborador.gerente. La casilla vieja Gerente_Vaso_Maiz
// sigue valiendo para El Vaso Maíz (Ángela, mientras no se le cambie el Rol).
const GERENCIAS = { VM: 'El Vaso Maiz', DV: 'Divanna Eventos', CI: 'Casa Isabella' };
const NOMBRE_GERENCIA = { 'El Vaso Maiz': 'El Vaso Maíz', 'Divanna Eventos': 'Divanna Eventos', 'Casa Isabella': 'Casa Isabella' };
// Nombres exactos de las opciones del campo Rol -> negocio que gerencian.
const ROLES_GERENTE = {
  'Gerente El Vaso Maiz': GERENCIAS.VM,
  'Gerente Divanna': GERENCIAS.DV,
  'Gerente Casa Isabella': GERENCIAS.CI,
};

// Opción de Rol sin espacios de más (en Airtable se coló " Gerente Divanna"
// con espacio al inicio).
const limpiarRol = (rol) => String(rol || '').trim();

function gerenciaDe(colaboradorFields) {
  const f = colaboradorFields || {};
  const rol = limpiarRol(f.Rol);
  if (ROLES_GERENTE[rol]) return ROLES_GERENTE[rol];
  return f.Gerente_Vaso_Maiz ? GERENCIAS.VM : null;
}

// Admin sin finanzas (casilla COLABORADORES.Sin_Finanzas, Víctor 2026-12-03 para Gabriela):
// en el dashboard ve todo como Admin, pero por Telegram no recibe lo de dinero
// (cobros, cuadre, balance, cargos) y sí los avisos de gerente de los dos negocios.
// Los recibos sí le llegan: ella los reenvía al cliente.
const adminSinFinanzas = (colaboradorFields) => limpiarRol((colaboradorFields || {}).Rol) === ROLES.ADMIN && !!(colaboradorFields || {}).Sin_Finanzas;

// Rol con el que trabaja la plataforma: los gerentes cuentan como líderes.
const rolDe = (colaboradorFields) => {
  const rol = limpiarRol((colaboradorFields || {}).Rol);
  return ROLES_GERENTE[rol] ? ROLES.LIDER : rol;
};
const rolValido = (rol) => Object.values(ROLES).includes(limpiarRol(rol)) || !!ROLES_GERENTE[limpiarRol(rol)];

// ¿El evento lleva el salón Casa Isabella? (producto, artículo asignado o texto).
function usaCasaIsabella(eventoFields) {
  const f = eventoFields || {};
  return String(f.Productos || '').includes('dv_casa_isabella')
    || /casa\s*isabella/i.test(String(f.Articulos || ''))
    || /casa\s*isabella/i.test(String(f.Servicios_Solicitados || ''));
}

// De qué negocio es el dinero de un evento, para gastos, cobros y reportes por
// negocio (Víctor 2026-11-10): con el salón es Casa Isabella; con piezas de El
// Vaso Maíz y sin ser de Divanna, El Vaso Maíz; si no, su Negocio (o Divanna).
function eleccionDeEvento(eventoFields) {
  const f = eventoFields || {};
  if (usaCasaIsabella(f)) return GERENCIAS.CI;
  const vm = f.Negocio === GERENCIAS.VM || Number(f.Piezas_Vaso_Maiz) > 0;
  return vm && f.Negocio !== GERENCIAS.DV ? GERENCIAS.VM : (f.Negocio === GERENCIAS.VM ? GERENCIAS.VM : GERENCIAS.DV);
}

// ¿Este evento le toca a la gerencia indicada?
function eventoDeGerencia(gerencia, eventoFields) {
  const f = eventoFields || {};
  if (gerencia === GERENCIAS.VM) return esVasoMaiz(f);
  if (gerencia === GERENCIAS.CI) return usaCasaIsabella(f);
  if (gerencia === GERENCIAS.DV) return f.Negocio === GERENCIAS.DV && !usaCasaIsabella(f);
  return false;
}

// ¿El colaborador es gerente y el evento es de su negocio?
const esDeSuGerencia = (colaborador, eventoFields) => !!colaborador && !!colaborador.gerente && eventoDeGerencia(colaborador.gerente, eventoFields);

// Igual que eventoDeGerencia, como fórmula de Airtable (para filterByFormula).
const FORMULA_CASA = 'OR(FIND("dv_casa_isabella", {Productos} & ""), FIND("casa isabella", LOWER({Articulos} & "")), FIND("casa isabella", LOWER({Servicios_Solicitados} & "")))';
function formulaGerencia(gerencia) {
  if (gerencia === GERENCIAS.VM) return 'OR({Negocio} = "El Vaso Maiz", {Piezas_Vaso_Maiz} > 0)';
  if (gerencia === GERENCIAS.CI) return FORMULA_CASA;
  if (gerencia === GERENCIAS.DV) return `AND({Negocio} = "Divanna Eventos", NOT(${FORMULA_CASA}))`;
  return 'FALSE()';
}

// "Gerente de El Vaso Maíz" / "Gerente de Casa Isabella"…
const puestoGerente = (gerencia) => gerencia ? `Gerente de ${NOMBRE_GERENCIA[gerencia] || gerencia}` : '';

// Negocio (finanzas/calendario) de una gerencia: Casa Isabella cae en Divanna.
const negocioDeGerencia = (gerencia) => gerencia === GERENCIAS.VM ? GERENCIAS.VM : gerencia ? GERENCIAS.DV : null;

// Eden (gerente de Divanna) no ve Casa Isabella, ni aunque se lo asignen (Víctor 2026-11-09).
const ocultoParaGerente = (colaborador, eventoFields) => !!colaborador && colaborador.rol !== ROLES.ADMIN
  && colaborador.gerente === GERENCIAS.DV && usaCasaIsabella(eventoFields);

// ¿Puede este colaborador operar este evento? Admin todos; la gerente de El
// Vaso Maíz (COLABORADORES.Gerente_Vaso_Maiz) todos los de El Vaso Maíz; líder
// y asistente los de su brigada; encargada los que tiene asignados en Encargada.
function puedeOperarEvento(colaborador, eventoFields) {
  if (colaborador.rol === ROLES.ADMIN) return true;
  if (ocultoParaGerente(colaborador, eventoFields)) return false;
  if (esDeSuGerencia(colaborador, eventoFields)) return true;
  // Encargada o gerente asignado en "👷 Asignar" (campo Encargada).
  if (colaborador.rol === ROLES.ENCARGADA || colaborador.gerente) {
    if ((eventoFields.Encargada || []).includes(colaborador.id)) return true;
    if (colaborador.rol === ROLES.ENCARGADA) return false;
  }
  return !!colaborador.brigadaId && (eventoFields.Brigada_Asignada || []).includes(colaborador.brigadaId);
}

module.exports = {
  ROLES, COLABORADORES_TABLE, iniciarSesion, requerirSesion, puedeOperarEvento, esVasoMaiz,
  GERENCIAS, NOMBRE_GERENCIA, ROLES_GERENTE, gerenciaDe, rolDe, rolValido, usaCasaIsabella, eleccionDeEvento, eventoDeGerencia, esDeSuGerencia, ocultoParaGerente, formulaGerencia, puestoGerente, negocioDeGerencia, adminSinFinanzas,
};
