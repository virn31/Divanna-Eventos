// api/brigada-eventos.js
// Devuelve los eventos activos (no cerrados) que el colaborador puede ver según
// su rol -- los de su brigada (líder/asistente) o los que tiene asignados
// (encargada de evento) -- más las emergencias y alertas de seguridad que
// otras brigadas reportaron hoy. Requiere sesión (api/_sesion.js); la lógica
// de alcance por rol está en api/_eventos.js.
//
// Admin ("vista equipo"): ve todos los eventos, o los de una brigada
// (?brigada=rec...) o de una encargada (?encargada=rec...), tal como los ve
// esa persona, y recibe la lista de brigadas y encargadas para elegir.
// La gerente de El Vaso Maíz recibe esa misma lista para asignar sus eventos,
// y el estado de su staff en cada evento (staffEventos) para invitarlas.

const { ROLES, requerirSesion, GERENCIAS, puestoGerente } = require('./_sesion');
const { alcanceDe, leerEventos, alertasEquipoDeHoy, opcionesVista } = require('./_eventos');
const { staffParaApp } = require('./_staff');
const { vistaMes, vistaAnio } = require('./_calendario');
const { vistaLogistica } = require('./_logistica');
const { opcionesProduccion: opcionesDeProduccion } = require('./_produccion');
const { veDinero, inventarioParaCargos } = require('./_cargos');

const ID_REGISTRO = /^rec[A-Za-z0-9]{14}$/;

// Para un Admin que quiere ver la app como una brigada o encargada, arma un
// colaborador "de vista" con ese alcance. Para todos los demás no cambia nada.
function alcanceSolicitado(colaborador, query) {
  if (colaborador.rol !== ROLES.ADMIN) return colaborador;
  const brigada = String(query.brigada || '');
  const encargada = String(query.encargada || '');
  if (ID_REGISTRO.test(brigada)) return { ...colaborador, rol: ROLES.LIDER, brigadaId: brigada };
  if (ID_REGISTRO.test(encargada)) return { ...colaborador, rol: ROLES.ENCARGADA, id: encargada };
  return colaborador;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (req.method !== 'GET') { res.status(405).json({ error: 'Method not allowed' }); return; }

  try {
    const colaborador = await requerirSesion(req, res, [ROLES.LIDER, ROLES.ASISTENTE, ROLES.ENCARGADA, ROLES.ADMIN]);
    if (!colaborador) return;

    // Calendario del equipo (?vista=calendario&mes=YYYY-MM): todos ven todo, sin montos.
    if ((req.query || {}).vista === 'calendario') {
      // Vista de año (?anio=YYYY): solo conteos por día.
      if (/^\d{4}$/.test(req.query.anio || '')) {
        res.status(200).json(await vistaAnio(colaborador, req.query.anio));
        return;
      }
      const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.mes || '') ? req.query.mes : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mazatlan' }).format(new Date()).slice(0, 7);
      res.status(200).json(await vistaMes(colaborador, mes));
      return;
    }

    // 🚚 Logística (?vista=logistica&desde=YYYY-MM-DD&dias=N): todos ven todo, sin montos (api/_logistica.js).
    if ((req.query || {}).vista === 'logistica') {
      res.status(200).json(await vistaLogistica(colaborador, req.query || {}));
      return;
    }

    // Artículos para anotar un daño o faltante (se pide al abrir ese formulario).
    if ((req.query || {}).vista === 'inventario') {
      if (!veDinero(colaborador)) { res.status(403).json({ error: 'Solo el líder o la encargada anotan daños y faltantes.' }); return; }
      res.status(200).json({ articulos: await inventarioParaCargos() });
      return;
    }
    const { brigada, eventoIds } = await alcanceDe(alcanceSolicitado(colaborador, req.query || {}));
    const alertasEquipo = await alertasEquipoDeHoy(eventoIds);
    // En la APK, lo pagado que ya pasó deja de salir (no se cierra: sigue en el dashboard y el cuadre).
    const eventos = await leerEventos(eventoIds, { conDinero: veDinero(colaborador), sinPagadosPasados: true });
    // La gerente también ve e invita al staff de sus eventos. Si no se puede
    // leer, se dice (staffError) en vez de mostrar la lista vacía.
    let staffEventos = null, staffError = false, opcionesProduccion = null;
    // Staff y producción son solo de El Vaso Maíz (Ángela).
    if (colaborador.gerente === GERENCIAS.VM && colaborador.rol !== ROLES.ADMIN) {
      staffEventos = await staffParaApp(colaborador).catch(err => { console.error('No se pudo leer el staff:', err.message); staffError = true; return null; });
      opcionesProduccion = await opcionesDeProduccion(colaborador).catch(err => { console.error('No se pudo leer quién hace producción:', err.message); return null; });
    }

    res.status(200).json({
      colaborador: { id: colaborador.id, nombre: colaborador.nombre, rol: colaborador.rol, gerente: !!colaborador.gerente, gerencia: colaborador.gerente || null, puesto: puestoGerente(colaborador.gerente), veDinero: veDinero(colaborador) },
      brigada,
      eventos,
      alertasEquipo,
      ...(colaborador.rol === ROLES.ADMIN ? { opciones: await opcionesVista() } : {}),
      // Cada gerente asigna brigada y encargada a los eventos de su negocio.
      ...(colaborador.gerente && colaborador.rol !== ROLES.ADMIN ? { opcionesAsignar: { ...(await opcionesVista(true)), produccion: opcionesProduccion }, ...(colaborador.gerente === GERENCIAS.VM ? { staffEventos, staffError } : {}) } : {}),
    });
  } catch (err) {
    console.error('Error en brigada-eventos:', err);
    res.status(500).json({ error: 'Error interno, intenta de nuevo' });
  }
};
