// api/_zonas.js
// Zona de Culiacán para la logística: Norte o Sur de los ríos (Víctor 2026-12-03).
// La línea divisoria es el Río Culiacán al poniente de la confluencia y el Río
// Tamazula al oriente (lo del Humaya cae al Norte). Datos de OpenStreetMap en
// _zonas-datos.json: el perfil del río (latitud del río cada ~200 m de longitud)
// y 313 colonias ya clasificadas.
//
// Cómo se decide la zona de una ubicación (zonaDe):
//   1. Si dice "norte" o "sur" de la ciudad (lo que contestó el cliente a DiMa).
//   2. Si trae una colonia conocida (la más larga que aparezca en el texto).
//   3. Si no, se busca en el mapa (Nominatim) y se compara con el río.
//   Fuera de Culiacán, oriente/poniente sin más datos o sin mapa: null (por definir;
//   se marca a mano en el dashboard).

const DATOS = require('./_zonas-datos.json');
const { geocodificar, dentroDeCiudad } = require('./_traslado');

const ZONAS = { NORTE: 'Norte', SUR: 'Sur' };

const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();

// Latitud del río en esa longitud (interpolada en el perfil).
function latitudRio(lon) {
  const p = DATOS.rio;
  if (lon <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    const [x1, y1] = p[i - 1];
    const [x2, y2] = p[i];
    if (lon <= x2) return y1 + ((y2 - y1) * (lon - x1)) / (x2 - x1);
  }
  return p[p.length - 1][1];
}

// [lng, lat] → 'Norte' | 'Sur'
const zonaDePunto = ([lon, lat]) => (lat > latitudRio(lon) ? ZONAS.NORTE : ZONAS.SUR);

// Sectores urbanos del plano oficial (IMPLAN, Plan Director de Desarrollo Urbano de
// Culiacán, plano M-01, dic-2010) que no vienen como colonia en OpenStreetMap.
// Su zona sale del plano: lo que queda arriba del Tamazula y del Río Culiacán es Norte.
// Fuera: "Centro" y "Río Culiacán" (aparecen en nombres de calles y negocios),
// "Patio de Maniobras" (tiene partes en los dos lados) e Isla Musala (pegado al
// río; lo decide el mapa).
const SECTORES = {
  'loma de rodriguera': ZONAS.NORTE, 'mirador tamazula': ZONAS.NORTE, universitarios: ZONAS.NORTE,
  'la higuerita': ZONAS.NORTE, 'villas del rio': ZONAS.NORTE, 'juntas de humaya': ZONAS.NORTE,
  riberas: ZONAS.NORTE, 'la conquista': ZONAS.NORTE, bacurimi: ZONAS.NORTE,
  aguaruto: ZONAS.SUR, 'la costerita': ZONAS.SUR, abastos: ZONAS.SUR, 'el barrio': ZONAS.SUR,
};
// Nombres cortos que la gente usa y no vienen así en el mapa.
const ALIAS = { 'tres rios': ZONAS.NORTE, 'casa isabella': ZONAS.SUR }; // Casa Isabella: Guadalupe Victoria
// Colonias ordenadas de la más larga a la más corta: "Infonavit Humaya" gana sobre "Humaya".
// Las colonias del mapa mandan sobre el nombre del sector (ej. "Country Tres Ríos").
const COLONIAS = Object.entries({ ...SECTORES, ...ALIAS, ...DATOS.colonias }).sort((a, b) => b[0].length - a[0].length);

// Solo con el texto (sin mapa): lo que dijo el cliente o una colonia conocida.
function zonaDeTexto(texto) {
  const t = ` ${normalizar(texto)} `;
  if (!t.trim()) return null;
  // "al norte", "zona norte", "norte de la ciudad"; "sur" igual. Oriente/poniente no deciden.
  const norte = /\b(zona |al |del |lado )?norte\b/.test(t);
  const sur = /\b(zona |al |del |lado )?sur\b/.test(t);
  if (norte !== sur) return norte ? ZONAS.NORTE : ZONAS.SUR;
  const hallada = COLONIAS.find(([nombre]) => t.includes(` ${nombre} `));
  return hallada ? hallada[1] : null;
}

// Texto y, si no alcanza, el mapa. Nunca lanza: si algo falla, null (por definir).
async function zonaDe(ubicacion) {
  const texto = String(ubicacion || '').trim().slice(0, 200);
  if (!texto) return null;
  const porTexto = zonaDeTexto(texto);
  if (porTexto) return porTexto;
  try {
    const lugar = await geocodificar(`${texto}, Culiacán`);
    if (!lugar || !dentroDeCiudad(lugar.punto)) return null;
    return zonaDePunto(lugar.punto);
  } catch (err) {
    console.error('Zona: no se pudo consultar el mapa:', err.message);
    return null;
  }
}

module.exports = { ZONAS, zonaDe, zonaDeTexto, zonaDePunto, latitudRio, normalizar };
