// api/_sheets.js
// Google Sheets de pedidos (decisión de Víctor 2026-10-29): una hoja de cálculo
// por negocio, hecha con sus plantillas (Divanna_Pedidos / VasoMaiz_Pedidos).
// Cada una tiene:
//   - "Pedidos": la lista, un renglón por evento (folio EVT, cliente, total,
//     anticipo, resto, estado). Arriba de la fila "Totales".
//   - La plantilla del recibo ("Pedido" en Divanna, "Comanda" en El Vaso Maíz):
//     DiMa la duplica en una pestaña por evento, con el folio como nombre.
// DiMa escribe al autorizar o capturar un evento y lo actualiza con cada cambio
// (mover, confirmar cambio, cancelar). Si la pestaña o el renglón ya existen se
// sobrescriben; lo que se escriba a mano en las celdas amarillas (precio por
// artículo) se respeta salvo en los renglones de artículos, que se rehacen.
// Un evento "Ambos" va a las dos hojas, cada una con sus productos; el total va
// en blanco (Diana lo reparte) y el estado dice el total combinado.
// Variables: GOOGLE_SHEET_DIVANNA y GOOGLE_SHEET_VASOMAIZ (ID de la URL). Sin
// ellas no se hace nada (no es error). La hoja se comparte como Editor con
// GOOGLE_SERVICE_ACCOUNT_EMAIL.

const { google } = require('googleapis');
const { esVasoMaiz, esDeSuGerencia, gerenciaDe, negocioDeGerencia } = require('./_sesion');
const { PRODUCTOS, leerProductos, inventarioRequerido, resumenManteles } = require('./_productos');
const { tieneDescuento, redondo, DESCUENTO_DECORADOR } = require('./_decorador');
const { enviarDocumento } = require('./_telegram');
const { totalDelEvento, leerCargos } = require('./_cargos');

const AIRTABLE_BASE_ID = 'appkpCfDADzQJ5G9H';
const TABLES = { EVENTOS: 'tblzLAin65BZPP2c6', CLIENTES: 'tblgViisKQRG9TVjh', COBROS: 'tblb8ADFukpm6nRZV' };
const DV = 'Divanna Eventos';
const VM = 'El Vaso Maiz';

// Dónde va cada dato en cada plantilla.
const PLANTILLAS = {
  [DV]: {
    variable: 'GOOGLE_SHEET_DIVANNA',
    pestana: 'Pedido',
    // B11-B12 (entrega) se llenan a mano. A33:E35: notas internas de la plantilla (no van al cliente).
    limpiar: ['B5:B10', 'B13', 'A17:E27', 'D29:D30', 'A33:E35'],
    articulos: { desde: 17, hasta: 27 },
  },
  [VM]: {
    variable: 'GOOGLE_SHEET_VASOMAIZ',
    pestana: 'Comanda',
    limpiar: ['B5:B11', 'A15:B15', 'D15:E15', 'A19:E30', 'D33', 'A36:E38'], // A36:E38: notas internas
    articulos: { desde: 19, hasta: 30 },
  },
};

async function airtable(path, options = {}) {
  const res = await fetch(`https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`Airtable error ${res.status}: ${await res.text()}`);
  return res.json();
}

function authGoogle() {
  return new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
}
const sheetsGoogle = () => google.sheets({ version: 'v4', auth: authGoogle() });

const configurado = (negocio) => !!(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY && process.env[PLANTILLAS[negocio].variable]);
const telefonoTexto = (t) => { const d = String(t || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : String(t || ''); };
const hora12 = (h) => { if (!/^\d{2}:\d{2}$/.test(h || '')) return ''; const [a, m] = h.split(':').map(Number); return `${a % 12 || 12}:${String(m).padStart(2, '0')} ${a < 12 ? 'am' : 'pm'}`; };
const rango = (pestana, celdas) => `'${pestana.replace(/'/g, "''")}'!${celdas}`;
const dinero = (n) => `$${Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`;

// ¿A qué hojas va este evento?
function negociosDe(f) {
  if (f.Negocio === 'Ambos') return [DV, VM];
  return [esVasoMaiz(f) ? VM : DV];
}

// Todo lo que se escribe, ya calculado (una vez por evento).
async function leerDatos(eventoId) {
  const r = await airtable(`${TABLES.EVENTOS}/${eventoId}`);
  const f = r.fields || {};
  const [cliente, cobros] = await Promise.all([
    (f.Cliente || [])[0] ? airtable(`${TABLES.CLIENTES}/${f.Cliente[0]}`).catch(() => ({ fields: {} })) : { fields: {} },
    (f.COBROS || []).length
      ? airtable(`${TABLES.COBROS}?filterByFormula=${encodeURIComponent(`OR(${f.COBROS.map(id => `RECORD_ID()="${id}"`).join(',')})`)}`).then(d => d.records || [])
      : [],
  ]);
  const pagado = cobros.reduce((t, c) => t + (Number(c.fields.Monto) || 0), 0);
  const total = totalDelEvento(f); // contratado + cargos extra (daños y faltantes)
  const tipo = ((f.Notas || '').match(/Tipo de evento: ([^\n]+)/) || [])[1] || '';
  let estado = 'Autorizado';
  if (f.Cancelado) estado = 'Cancelado';
  else if (/^Pagado\b/.test(f.Estatus_Pago || '') || f.Estatus_Pago === 'Liquidado 100%' || (total > 0 && pagado >= total)) {
    // Leyenda "Pagado" con la fecha del último pago (Víctor 2026-11-07).
    const ultimo = cobros.map(c => c.fields.Fecha || '').filter(Boolean).sort().pop();
    estado = ultimo ? `Pagado · ${ultimo.split('-').reverse().join('/')}` : 'Pagado';
  }
  else if (pagado > 0) estado = 'Anticipo recibido';
  return {
    f,
    folio: f.Folio_Evento || eventoId,
    recibido: (r.createdTime || '').slice(0, 10),
    cliente: cliente.fields.Nombre || '',
    contacto: telefonoTexto(cliente.fields.Telefono_WhatsApp),
    productos: leerProductos(f.Productos),
    total,
    pagado,
    tipo: tipo === 'sin especificar' ? '' : tipo,
    estado,
  };
}

// Lo que lleva el evento tal como se escribió (Víctor 2026-11-11: el recibo debe
// traer todo lo de la descripción; antes salía solo lo que DiMa pudo pasar al
// catálogo y se perdían cosas como "Letrero LED", "Tapete" o los colores).
// Cada renglón: { cantidad, texto } ("20 sillas Antonella" → 20, "sillas Antonella").
function renglonesDescripcion(f) {
  const texto = f.Items_Detallados_Cotizacion || f.Servicios_Solicitados || f.Checklist_Items || '';
  return String(texto).split('\n').map(t => t.trim().replace(/^[-•*·]+\s*/, '')).filter(Boolean).map(t => {
    const m = t.match(/^(\d{1,4})\s+(.+)$/);
    return m ? { cantidad: Number(m[1]), texto: m[2] } : { cantidad: '', texto: t };
  });
}

// Renglones de artículos de un negocio: [articulo/cantidad, ...].
function articulosDe(d, negocio) {
  const propios = d.productos.filter(p => (PRODUCTOS[p.clave].negocio || DV) === negocio);
  // Daños y faltantes que anotó la brigada (api/_cargos.js): en la hoja del primer negocio.
  const primero = negocio === negociosDe(d.f)[0];
  const cargos = primero ? leerCargos(d.f.Cargos_Extra) : [];
  // Descuento de decorador (api/_decorador.js): el monto ya lo trae restado; en el
  // recibo se ve cuánto fue. Va en la hoja del primer negocio, como los cargos.
  const monto = Number(d.f.Monto_Estimado_IA) || 0;
  const descuento = primero && tieneDescuento(d.f) && monto > 0 ? redondo(monto / (1 - DESCUENTO_DECORADOR) - monto) : 0;
  // Con descripción (y de un solo negocio): un renglón por cada línea escrita;
  // después, con su precio, los cambios y extras de mantel, los cargos y el
  // descuento. En "Ambos" la descripción mezcla los dos negocios: sigue por catálogo.
  const escrito = negociosDe(d.f).length === 1 ? renglonesDescripcion(d.f) : [];
  if (escrito.length) {
    const conPrecio = propios.filter(p => PRODUCTOS[p.clave].precio);
    if (negocio === VM) {
      return escrito.map(r => [r.cantidad, r.texto, '', null, ''])
        .concat(conPrecio.map(p => [p.cantidad, PRODUCTOS[p.clave].nombre, '', null, p.nota || '']))
        .concat(cargos.map(c => [c.cantidad, `Cargo extra: ${c.descripcion}`, '', c.total, c.nota || '']))
        .concat(descuento ? [[1, 'Descuento decorador 10%', '', -descuento, `-$${descuento.toLocaleString('es-MX')} (ya restado del total)`]] : []);
    }
    return escrito.map(r => [r.texto, r.cantidad, ''])
      .concat(conPrecio.map(p => [PRODUCTOS[p.clave].nombre.replace(/ \([^)]*\$[^)]*\)$/, ''), p.cantidad, p.nota || '', PRODUCTOS[p.clave].precio]))
      .concat(cargos.map(c => [`Cargo extra: ${c.descripcion}`, c.cantidad, `$${c.total.toLocaleString('es-MX')}${c.nota ? ' · ' + c.nota : ''}`]))
      .concat(descuento ? [['Descuento decorador 10%', 1, 'Ya restado del total', -descuento]] : []);
  }
  if (negocio === VM) {
    return propios.map(p => [p.cantidad, PRODUCTOS[p.clave].nombre, '', null, p.nota || ''])
      .concat(cargos.map(c => [c.cantidad, `Cargo extra: ${c.descripcion}`, '', c.total, c.nota || '']))
      .concat(descuento ? [[1, 'Descuento decorador 10%', '', -descuento, `-$${descuento.toLocaleString('es-MX')} (ya restado del total)`]] : []);
  }
  // Divanna: como el recibo de papel, por artículo (mesas, sillas, manteles...).
  // En los manteles va el tipo y color que se anotó en la nota de las mesas o el
  // paquete (ej. "mantel básico beige"): solo el pedazo que habla del mantel.
  // Cada tipo se queda con lo que habla de él: "mantel lentejuela rosa" va en
  // Mantel lentejuela; en los cambios y extras de mantel, su nota completa (el color).
  const tipoDe = (t) => /lentejuela/i.test(t) ? 'Mantel lentejuela' : /corrugad/i.test(t) ? 'Mantel corrugado' : 'Mantel';
  const detalleMantel = (cat) => !/^Mantel/.test(cat) ? '' : [...new Set(propios.flatMap(p => {
    const nota = String(p.nota || '').trim();
    if (PRODUCTOS[p.clave].precio) return nota && (PRODUCTOS[p.clave].componentes || {})[cat] > 0 ? [nota] : [];
    return nota.split(/[,;·]/).map(t => t.trim()).filter(t => /mantel/i.test(t) && tipoDe(t) === cat);
  }))].join(' · ');
  const lineas = Object.entries(inventarioRequerido(propios)).filter(([, n]) => n > 0).map(([cat, n]) => [cat, n, detalleMantel(cat)]);
  for (const p of propios) {
    if (!Object.keys(PRODUCTOS[p.clave].componentes || {}).length) lineas.push([PRODUCTOS[p.clave].nombre, p.cantidad, p.nota || '']);
  }
  // Manteles (Víctor 2026-11-06): cuántos van en total y, con su precio, los
  // cambios a especial (la diferencia) y los extras; ya van sumados al total.
  const m = resumenManteles(propios);
  if (m.total) {
    const tipos = [['básico', m.porTipo.basico], ['lentejuela', m.porTipo.lentejuela], ['corrugado', m.porTipo.corrugado]].filter(([, n]) => n).map(([t, n]) => `${n} ${t}`).join(' · ');
    lineas.push(['Manteles en total', m.total, `${tipos}${m.incluidos ? ` (${m.incluidos} incluidos con las mesas)` : ''}`]);
  }
  for (const p of propios) {
    if (PRODUCTOS[p.clave].precio) lineas.push([PRODUCTOS[p.clave].nombre.replace(/ \([^)]*\$[^)]*\)$/, ''), p.cantidad, p.nota || '', PRODUCTOS[p.clave].precio]);
  }
  // Pedidos viejos sin productos: lo que Diana escribió al autorizar.
  if (!lineas.length) {
    (d.f.Items_Detallados_Cotizacion || d.f.Checklist_Items || '').split('\n').map(t => t.trim()).filter(Boolean).forEach(t => lineas.push([t, '', '']));
  }
  for (const c of cargos) lineas.push([`Cargo extra: ${c.descripcion}`, c.cantidad, `$${c.total.toLocaleString('es-MX')}${c.nota ? ' · ' + c.nota : ''}`]);
  if (descuento) lineas.push(['Descuento decorador 10%', 1, 'Ya restado del total', -descuento]);
  return lineas;
}

// Renglones agregados (Víctor 2026-11-11): si los artículos no caben en la
// plantilla, se insertan renglones dentro del bloque de artículos (copian su
// formato y las sumas de la plantilla los abarcan). Cuántos lleva cada pestaña
// se guarda en sus metadatos (clave RENGLONES_EXTRA); nunca se quitan, los que
// sobren quedan vacíos.
const RENGLONES_EXTRA = 'dima_renglones_extra';

// Baja otro tanto las filas de `ref` que están del último renglón de artículos
// para abajo ("D29" → "D32" con 3 extra; también rangos y fórmulas).
function abajo(ref, negocio, extra) {
  if (!extra) return ref;
  const hasta = PLANTILLAS[negocio].articulos.hasta;
  return ref.replace(/([A-Z]+)(\d+)/g, (t, col, fila) => Number(fila) >= hasta ? `${col}${Number(fila) + extra}` : t);
}

// Lo que va en la pestaña del recibo: [[rango, [[valores]]], ...].
// `extra`: renglones de artículos que se le agregaron a la pestaña (ver
// renglonesExtra); lo que está debajo de los artículos baja otro tanto.
function celdasRecibo(d, negocio, pestana, extra = 0) {
  const p = PLANTILLAS[negocio];
  const compartido = negociosDe(d.f).length > 1;
  const total = compartido ? '' : d.total;
  const lineas = articulosDe(d, negocio);
  const caben = p.articulos.hasta - p.articulos.desde + 1 + extra;
  const sobran = lineas.slice(caben);
  const out = [];
  const poner = (celda, valor) => out.push({ range: rango(pestana, abajo(celda, negocio, extra)), values: [[valor]] });
  if (negocio === DV) {
    poner('B5', d.folio);
    poner('B6', d.cliente);
    poner('B7', d.contacto);
    poner('B8', d.f.Fecha_Evento || '');
    poner('B9', hora12(d.f.Hora_Inicio));
    poner('B10', d.f.Ubicacion || '');
    const paquetes = d.productos.filter(x => (PRODUCTOS[x.clave].negocio || DV) === DV && Object.keys(PRODUCTOS[x.clave].componentes || {}).length)
      .map(x => `${x.cantidad} × ${PRODUCTOS[x.clave].nombre}`);
    const extra = [paquetes.join(', '), sobran.map(l => `${l[1] ? l[1] + ' ' : ''}${l[0]}`).join(', '), compartido ? `Evento compartido con El Vaso Maíz: total combinado ${dinero(d.total)}` : ''].filter(Boolean).join(' · ');
    poner('B13', extra);
    lineas.slice(0, caben).forEach((l, i) => {
      const n = p.articulos.desde + i;
      out.push({ range: rango(pestana, `A${n}:E${n}`), values: [[l[0], l[1], l[2], l[3] == null ? '' : l[3], `=IF(D${n}="","",B${n}*D${n})`]] });
    });
    poner('D29', total);
    poner('D30', d.pagado);
  } else {
    poner('B5', d.recibido);
    poner('B6', d.tipo || 'Evento de snacks');
    poner('B7', d.f.Fecha_Evento || '');
    poner('B8', hora12(d.f.Hora_Inicio));
    poner('B9', d.cliente);
    poner('B10', d.contacto);
    poner('B11', d.f.Ubicacion || '');
    out.push({ range: rango(pestana, 'A15:B15'), values: [[Number(d.f.Piezas_Vaso_Maiz) || '', lineas.length ? 'Pedido (ver detalle)' : 'Pedido']] });
    out.push({ range: rango(pestana, 'D15:E15'), values: [[total, compartido ? `Evento compartido con Divanna: total combinado ${dinero(d.total)}` : 'Total contratado']] });
    lineas.slice(0, caben).forEach((l, i) => {
      const n = p.articulos.desde + i;
      out.push({ range: rango(pestana, `A${n}:E${n}`), values: [[l[0], l[1], '', `=IF(C${n}="",0,A${n}*C${n})`, l[4]]] });
    });
    if (sobran.length) poner(`E${p.articulos.hasta}`, `+ ${sobran.map(l => `${l[0]} ${l[1]}`).join(', ')}`);
    poner('D33', d.pagado);
    poner('D34', abajo('=D32-D33', negocio, extra)); // la plantilla restaba B32-B33 (celdas vacías)
  }
  return out;
}

// Renglón de la lista "Pedidos".
function renglonLista(d, negocio, n) {
  const compartido = negociosDe(d.f).length > 1;
  const total = compartido ? '' : d.total;
  const estado = compartido ? `${d.estado} · Ambos: total ${dinero(d.total)}` : d.estado;
  if (negocio === DV) {
    return [d.folio, d.cliente, d.contacto, d.f.Ubicacion || '', d.f.Fecha_Evento || '', total, d.pagado, `=IF(F${n}="","",F${n}-G${n})`, estado];
  }
  return [d.folio, d.recibido, d.cliente, d.contacto, d.tipo || 'Evento de snacks', d.f.Fecha_Evento || '', total, d.pagado, `=IF(G${n}="","",G${n}-H${n})`, estado];
}

async function escribirEnHoja(d, negocio) {
  const sheets = sheetsGoogle();
  const spreadsheetId = process.env[PLANTILLAS[negocio].variable];
  const meta = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets(properties,developerMetadata)' });
  const hojas = meta.data.sheets.map(s => ({ ...s.properties, metadatos: s.developerMetadata || [] }));
  const plantilla = hojas.find(h => h.title === PLANTILLAS[negocio].pestana);
  const lista = hojas.find(h => h.title === 'Pedidos');
  if (!plantilla || !lista) throw new Error(`a la hoja le falta la pestaña "${!plantilla ? PLANTILLAS[negocio].pestana : 'Pedidos'}"`);

  // 1. Pestaña del recibo (se crea copiando la plantilla).
  let accion = 'actualizado';
  let pestana = hojas.find(h => h.title === d.folio);
  if (!pestana) {
    const r = await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ duplicateSheet: { sourceSheetId: plantilla.sheetId, newSheetName: d.folio, insertSheetIndex: hojas.length } }] } });
    pestana = { sheetId: ((((r || {}).data || {}).replies || [])[0] || {}).duplicateSheet?.properties?.sheetId, metadatos: [] };
    accion = 'creado';
  }
  // Renglones que faltan para que quepan todos los artículos.
  const p = PLANTILLAS[negocio];
  const ya = Number((pestana.metadatos.find(m => m.metadataKey === RENGLONES_EXTRA) || {}).metadataValue) || 0;
  const faltan = articulosDe(d, negocio).length - (p.articulos.hasta - p.articulos.desde + 1) - ya;
  let extra = ya;
  if (faltan > 0 && pestana.sheetId != null) {
    extra = ya + faltan;
    const inicio = p.articulos.hasta - 1 + ya; // antes del último renglón de artículos (0 = fila 1)
    await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [
      { insertDimension: { range: { sheetId: pestana.sheetId, dimension: 'ROWS', startIndex: inicio, endIndex: inicio + faltan }, inheritFromBefore: true } },
      ...(ya ? [{ deleteDeveloperMetadata: { dataFilter: { developerMetadataLookup: { metadataKey: RENGLONES_EXTRA, metadataLocation: { sheetId: pestana.sheetId } } } } }] : []),
      { createDeveloperMetadata: { developerMetadata: { metadataKey: RENGLONES_EXTRA, metadataValue: String(extra), location: { sheetId: pestana.sheetId }, visibility: 'DOCUMENT' } } },
    ] } });
  }
  await sheets.spreadsheets.values.batchClear({ spreadsheetId, requestBody: { ranges: p.limpiar.map(c => rango(d.folio, abajo(c, negocio, extra))) } });
  await sheets.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: 'USER_ENTERED', data: celdasRecibo(d, negocio, d.folio, extra) } });

  // 2. Renglón en "Pedidos": el del folio si ya está; si no, el primero libre arriba de "Totales".
  const filas = (await sheets.spreadsheets.values.get({ spreadsheetId, range: rango('Pedidos', 'A1:J1000') })).data.values || [];
  let n = filas.findIndex(fila => fila[0] === d.folio) + 1;
  if (!n) {
    const totales = filas.findIndex(fila => fila.some(c => /^Totales$/i.test(String(c).trim()))) + 1 || filas.length + 2;
    // Se deja libre el renglón de separación justo arriba de Totales (fuera de las sumas).
    for (let i = 2; i < totales - 1; i++) {
      const fila = filas[i - 1] || [];
      if (!fila[0] && !fila[1] && !fila[2]) { n = i; break; }
    }
    if (!n) {
      // Lista llena: se mete un renglón dentro del rango de las sumas (antes del último).
      n = Math.max(2, totales - 2);
      await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ insertDimension: { range: { sheetId: lista.sheetId, dimension: 'ROWS', startIndex: n - 1, endIndex: n }, inheritFromBefore: true } }] } });
    }
  }
  const fila = renglonLista(d, negocio, n);
  await sheets.spreadsheets.values.update({
    spreadsheetId, range: rango('Pedidos', `A${n}:${negocio === DV ? 'I' : 'J'}${n}`), valueInputOption: 'USER_ENTERED', requestBody: { values: [fila] },
  });
  return accion;
}

// Escribe (o actualiza) el evento en la hoja de su negocio. Solo eventos
// autorizados o cancelados después de autorizar. Nunca lanza.
async function sincronizarSheets(eventoId) {
  if (!configurado(DV) && !configurado(VM)) return { ok: true, accion: 'sin configurar' };
  try {
    const d = await leerDatos(eventoId);
    if (d.f.Autorizacion_Diana !== 'SI' && !d.f.Cancelado) return { ok: true, accion: 'nada' };
    const negocios = negociosDe(d.f).filter(configurado);
    if (!negocios.length) return { ok: true, accion: 'sin configurar' };
    const errores = [];
    const acciones = [];
    for (const negocio of negocios) {
      try {
        acciones.push(await escribirEnHoja(d, negocio));
      } catch (err) {
        console.error(`Error escribiendo en Sheets (${negocio}):`, err.message);
        errores.push(`Sheets ${negocio === VM ? 'El Vaso Maíz' : 'Divanna'}: ${err.message}`);
      }
    }
    if (errores.length) return { ok: false, error: errores.join(' · ') };
    // Marca para "Pasar los eventos a Google" (así sabe cuáles faltan en Sheets).
    if (!d.f.En_Sheets) {
      await airtable(TABLES.EVENTOS, { method: 'PATCH', body: JSON.stringify({ records: [{ id: eventoId, fields: { En_Sheets: true } }] }) })
        .catch(err => console.error('No se pudo marcar En_Sheets:', err.message));
    }
    return { ok: true, accion: acciones.join(', ') };
  } catch (err) {
    console.error('Error en Sheets:', err.message);
    return { ok: false, error: `Sheets: ${err.message}` };
  }
}

const sheetsConfigurado = () => configurado(DV) || configurado(VM);

// ---------- Recibo en PDF (pestaña del folio) ----------
// Se exporta solo esa pestaña, tamaño carta, ajustada al ancho.
async function reciboPdf(folio, negocio) {
  const spreadsheetId = process.env[PLANTILLAS[negocio].variable];
  const meta = await sheetsGoogle().spreadsheets.get({ spreadsheetId, fields: 'sheets.properties' });
  const hoja = meta.data.sheets.map(s => s.properties).find(h => h.title === folio);
  if (!hoja) throw new Error(`no está la pestaña ${folio}`);
  const { token } = await authGoogle().getAccessToken();
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=pdf&gid=${hoja.sheetId}&size=letter&portrait=true&fitw=true&gridlines=false&printtitle=false&sheetnames=false&pagenum=false&fzr=false`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Google no dio el PDF (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

// Actualiza la hoja y manda el recibo en PDF por Telegram a Diana y Víctor (y a
// al gerente del negocio del evento). Solo cuando el cliente lo pide (🧾 Mandar
// recibo); nunca automático al registrar un cobro (Víctor 2026-11-07).
// Devuelve { ok, enviados } o { ok: false, error }. Nunca lanza.
async function enviarRecibo(eventoId, motivo = '') {
  if (!sheetsConfigurado()) return { ok: false, error: 'Google Sheets todavía no está configurado.' };
  try {
    const s = await sincronizarSheets(eventoId);
    if (!s.ok) return s;
    const d = await leerDatos(eventoId);
    // Anticipo de la comanda anotado en Notas pero sin cobro registrado: el recibo
    // saldría con "Pagado $0" (EVT-854491, Víctor 2026-11-18). No se manda hasta registrarlo.
    const anotado = (String(d.f.Notas || '').match(/Anticipo según la comanda: (\$[\d,.]+) \(falta registrarlo/) || [])[1];
    if (anotado && !(d.pagado > 0)) {
      return { ok: false, error: `No mandé el recibo: el anticipo de ${anotado} que dice la comanda todavía no está registrado. Regístralo con 💵 Registrar pago (con el monto real) y vuelve a mandar el recibo.` };
    }
    const negocios = negociosDe(d.f).filter(configurado);
    // Admin y el gerente del negocio del evento (gerenciaDe, ver _sesion.js).
    const gente = ((await airtable(`tblHdz4vqUIlIdkwc?filterByFormula=${encodeURIComponent('{Activo}')}`)).records || [])
      // Incluye al Admin sin finanzas (Gabriela): ella reenvía los recibos (Víctor 2026-12-03).
      .filter(c => c.fields.Telegram_Chat_ID && (c.fields.Rol === 'Admin' || esDeSuGerencia({ gerente: gerenciaDe(c.fields) }, d.f)));
    if (!gente.length) return { ok: false, error: 'Nadie tiene Telegram vinculado para recibir el recibo.' };
    const resta = Math.max(0, d.total - d.pagado);
    const texto = `🧾 Recibo ${d.folio}${motivo ? ' · ' + motivo : ''}\n${d.cliente || 'Cliente'} · ${d.f.Fecha_Evento || ''}\nTotal ${dinero(d.total)} · Pagado ${dinero(d.pagado)} · Resta ${dinero(resta)}\nEl cliente lo pidió: mándaselo.`;
    let enviados = 0;
    const errores = [];
    for (const negocio of negocios) {
      const pdf = await reciboPdf(d.folio, negocio);
      const nombre = `Recibo ${d.folio}${negocios.length > 1 ? (negocio === VM ? ' El Vaso Maiz' : ' Divanna') : ''}.pdf`;
      for (const c of gente) {
        if (c.fields.Rol !== 'Admin' && negocioDeGerencia(gerenciaDe(c.fields)) !== negocio) continue; // cada gerente solo el recibo de su negocio
        const r = await enviarDocumento(c.fields.Telegram_Chat_ID, pdf, nombre, texto);
        if (r.ok) enviados++; else errores.push(`${c.fields.Nombre || 'alguien'}: ${r.error}`);
      }
    }
    return enviados ? { ok: true, enviados, errores } : { ok: false, error: errores.join(' · ') || 'No se envió.' };
  } catch (err) {
    console.error('Error mandando el recibo:', err.message);
    return { ok: false, error: `Recibo: ${err.message}` };
  }
}

module.exports = { sincronizarSheets, sheetsConfigurado, enviarRecibo, celdasRecibo, renglonLista, articulosDe, negociosDe, renglonesDescripcion };
