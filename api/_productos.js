// api/_productos.js
// Catálogo estructurado de productos y cálculo de capacidad (fase 1 de agenda
// e inventario). Cada producto tiene una clave fija que DiMa usa al registrar
// el pedido y que se guarda en EVENTOS.Productos (JSON).
// - El Vaso Maíz: "piezas" por unidad -> tiempo de preparación y personal.
// - Divanna: "componentes" por unidad -> piezas de mobiliario por categoría
//   (la misma que INVENTARIO.Categoria), para revisar choques de inventario.
// Los precios siguen en _dima-catalogo.js (aquí solo cantidades y tiempos).
// Si se agrega un producto aquí, DiMa lo puede usar sin más cambios.

// Tiempo estándar por pieza de El Vaso Maíz, ya con el montaje descontado
// (decisión de Víctor 2026-10-28: rango de 3 a 4 minutos por pieza).
const MINUTOS_POR_PIEZA = { min: 3, max: 4 };
// Cada paquete de El Vaso Maíz incluye 2 h de servicio.
const HORAS_SERVICIO_VASO_MAIZ = 2;
// Cada equipo de El Vaso Maíz es de 2 personas (se pueden sumar eventuales).
const PERSONAS_POR_EQUIPO = 2;

// Reglas de ocupación del inventario (Víctor, 2026-10-28; ajustadas 2026-11-02):
// - mobiliario: ocupado el día del evento y disponible a las 12 del día siguiente
//   ("si están rentadas para hoy, mañana a medio día ya están disponibles");
// - manteles: 24 h de lavado después de eso (Víctor 2026-11-02; antes 48 h);
// - en cuanto la brigada marca la recolección, ya no apartan nada (_agenda.js);
// - salon (Casa Isabella): solo las horas del evento.
const HORA_REGRESO_SIGUIENTE_DIA = 12;
const HORAS_LAVADO_MANTEL = 24;
const HORAS_SALON = 5;           // Casa Isabella incluye 5 h de evento
const HORA_INICIO_DEFAULT = '14:00'; // si no hay hora, se supone que empieza en la tarde
const ZONA_HORARIA = '-07:00';   // Culiacán (Sinaloa no cambia de horario)
// El equipo de El Vaso Maíz sale unos 30 min antes de que empiece el evento.
const MINUTOS_SALIDA_VASO_MAIZ = 30;

// Categorías donde importa el modelo y el color: cada artículo de INVENTARIO
// es distinto (Copa Globo - Roja no es Copa Globo - Dorada) y la brigada debe
// cargar exactamente lo asignado. Silla Antonella no: grande y chica solo
// cambian el óvalo del respaldo y se mezclan de 10 en 10 por mesa.
const SIN_VARIANTE = ['Silla Antonella', 'Silla Jardín', 'Mesa', 'Tablón', 'Casa Isabella'];
// Requisitos de paquete que aceptan más de una categoría (el paquete dice
// "copa": el cliente elige globo o francesa, y el color).
const ALTERNATIVAS = { 'Copa': ['Copa globo', 'Copa francesa'] };

const CATEGORIAS = {
  'Mesa': 'mobiliario',
  'Silla Jardín': 'mobiliario',
  'Silla Tiffany': 'mobiliario',
  'Silla Antonella': 'mobiliario',
  'Tablón': 'mobiliario',
  'Mantel': 'mantel',
  'Mantel lentejuela': 'mantel',
  'Mantel corrugado': 'mantel',
  'Servilleta': 'mantel',
  'Copa': 'mobiliario',          // requisito genérico de los paquetes (ver ALTERNATIVAS)
  'Copa globo': 'mobiliario',
  'Copa francesa': 'mobiliario',
  'Plato base': 'mobiliario',
  'Plato trinche': 'mobiliario',
  'Plato grueso': 'mobiliario',
  'Vaso': 'mobiliario',
  'Tenedor': 'mobiliario',
  'Cuchara': 'mobiliario',
  'Cuchillo': 'mobiliario',
  'Centro de mesa': 'mobiliario',
  'Aro': 'mobiliario',
  'Mampara': 'mobiliario',
  'Shimmer': 'mobiliario',
  'Mesita': 'mobiliario',
  'Tapete': 'mobiliario',
  'Número LED': 'mobiliario',
  'Letras LED': 'mobiliario',
  'Arco de cerezos': 'mobiliario',
  'Medio arco de cerezos': 'mobiliario',
  'Arco LED': 'mobiliario',
  'Marco de cerezos': 'mobiliario',
  'Túnel de luces': 'mobiliario',
  'Mesa de honor': 'mobiliario',
  'Foto gigante': 'mobiliario',
  'Casa Isabella': 'salon',
};

const VM = 'El Vaso Maiz';
const DV = 'Divanna Eventos';

// Paquetes de mesas: mesas, sillas, manteles, plato base, copa y servilleta por persona.
function mesas(personas, silla, mantel, conCubiertos) {
  const c = {
    'Mesa': personas / 10,
    [mantel]: personas / 10,
    'Plato base': personas,
    'Copa': personas,
    'Servilleta': personas,
  };
  if (silla) c[silla] = personas;
  if (conCubiertos) Object.assign(c, { 'Tenedor': personas, 'Cuchara': personas, 'Cuchillo': personas });
  return c;
}

const PRODUCTOS = {
  // ---------- El Vaso Maíz (piezas a preparar) ----------
  // Paquetes vigentes desde el 23-nov-2026 (flyer "Nuestros Paquetes" de Diana).
  vm_paq_1: { nombre: 'Paquete 1 de El Vaso Maíz (65 pz)', negocio: VM, piezas: 65, contenido: { 'Esquites': 10, 'Tostiesquites': 10, 'Papas locas': 10, 'Cevichurros': 10, 'Papas salseadas': 10, 'Chimichangas': 15 } },
  vm_paq_2: { nombre: 'Paquete 2 de El Vaso Maíz (80 pz)', negocio: VM, piezas: 80, contenido: { 'Esquites': 15, 'Tostiesquites': 15, 'Papas locas': 15, 'Cevichurros': 10, 'Papas salseadas': 10, 'Chimichangas': 15 } },
  vm_paq_3: { nombre: 'Paquete 3 de El Vaso Maíz (95 pz)', negocio: VM, piezas: 95, contenido: { 'Esquites': 15, 'Tostiesquites': 15, 'Papas locas': 15, 'Cevichurros': 10, 'Papas salseadas': 10, 'Chimichangas': 15, 'Vasos Tostilocos': 15 } },
  vm_paq_4: { nombre: 'Paquete 4 de El Vaso Maíz (110 pz)', negocio: VM, piezas: 110, contenido: { 'Esquites': 15, 'Tostiesquites': 15, 'Papas locas': 15, 'Cevichurros': 10, 'Papas salseadas': 10, 'Chimichangas': 15, 'Vasos Tostilocos': 15, 'Fresas con crema': 15 } },
  vm_paq_5: { nombre: 'Paquete 5 de El Vaso Maíz (120 pz)', negocio: VM, piezas: 120, contenido: { 'Esquites': 20, 'Tostiesquites': 15, 'Papas locas': 20, 'Cevichurros': 10, 'Papas salseadas': 10, 'Chimichangas': 15, 'Vasos Tostilocos': 15, 'Fresas con crema': 15 } },
  vm_paq_6: { nombre: 'Paquete 6 de El Vaso Maíz (140 pz)', negocio: VM, piezas: 140, contenido: { 'Esquites': 20, 'Tostiesquites': 20, 'Papas locas': 20, 'Cevichurros': 15, 'Papas salseadas': 15, 'Chimichangas': 15, 'Fresas con crema': 15, 'Mini hotcakes': 20 } },
  vm_paquete_paletas: { nombre: 'Paquete Paletas de El Vaso Maíz (130 pz)', negocio: VM, piezas: 130, contenido: { 'Fresas con crema': 20, 'Esquites': 20, 'Cevichurros': 20, 'Papas locas': 20, 'Vasos Tostilocos': 20, 'Paletas locas': 10, 'Mitades de chimichanga': 20 } },
  vm_hotcakes_70: { nombre: 'Mini Hotcakes de El Vaso Maíz (70 pz)', negocio: VM, piezas: 70, contenido: { 'Mini hotcakes': 70 } },
  vm_hotcakes_fresas: { nombre: 'Mini Hotcakes con Fresas con crema de El Vaso Maíz (50 + 50 pz)', negocio: VM, piezas: 100, contenido: { 'Mini hotcakes': 50, 'Fresas con crema': 50 } },
  vm_sabritas_preparadas: { nombre: 'Sabritas preparadas (por pieza)', negocio: VM, piezas: 1, contenido: { 'Sabritas preparadas': 1 } },
  vm_raspado: { nombre: 'Raspado (por pieza)', negocio: VM, piezas: 1, contenido: { 'Raspados': 1 } },
  vm_elote_forrado: { nombre: 'Elote forrado (por pieza)', negocio: VM, piezas: 1, contenido: { 'Elotes forrados': 1 } },
  vm_maruchan: { nombre: 'Maruchan preparada (por pieza)', negocio: VM, piezas: 1, contenido: { 'Maruchan preparadas': 1 } },
  // Flyer "Paquete Ramen" de Diana (29-nov-2026): solo se vende de 50.
  vm_ramen: { nombre: 'Paquete Ramen de El Vaso Maíz (50 pz)', negocio: VM, piezas: 50, contenido: { 'Ramen preparados': 50 } },
  vm_pieza: { nombre: 'Otra pieza suelta de El Vaso Maíz que se prepara (fresas, esquite, etc.)', negocio: VM, piezas: 1 },
  // Diseño impreso para el plato o vaso (Víctor 2026-11-02): no se prepara, no cuenta piezas ni personal.
  vm_personalizado: { nombre: 'Personalizado de El Vaso Maíz (diseño para el plato o vaso, no se prepara)', negocio: VM },

  // Lista anterior (hasta el 22-nov-2026): solo para los pedidos que ya la traen.
  // DiMa y la comanda ya no la ofrecen (retirado); no se borra para no cambiar esas comandas.
  vm_paquete_1: { nombre: 'Paquete 1 de El Vaso Maíz (60 pz, lista anterior al 23-nov-2026)', negocio: VM, retirado: true, piezas: 60, contenido: { 'Fresas con crema': 10, 'Cevichurros': 15, 'Papas locas': 15, 'Mitades de chimichanga': 20 } },
  vm_paquete_2: { nombre: 'Paquete 2 de El Vaso Maíz (80 pz, lista anterior al 23-nov-2026)', negocio: VM, retirado: true, piezas: 80, contenido: { 'Fresas con crema': 10, 'Esquites': 15, 'Cevichurros': 15, 'Papas locas': 10, 'Vasos Tostilocos': 10, 'Mitades de chimichanga': 20 } },
  vm_paquete_3: { nombre: 'Paquete 3 de El Vaso Maíz (100 pz, lista anterior al 23-nov-2026)', negocio: VM, retirado: true, piezas: 100, contenido: { 'Fresas con crema': 15, 'Esquites': 20, 'Cevichurros': 15, 'Papas locas': 15, 'Vasos Tostilocos': 15, 'Mitades de chimichanga': 20 } },
  vm_paquete_4: { nombre: 'Paquete 4 de El Vaso Maíz (110 pz, lista anterior al 23-nov-2026)', negocio: VM, retirado: true, piezas: 110, contenido: { 'Fresas con crema': 15, 'Esquites': 20, 'Cevichurros': 15, 'Papas locas': 15, 'Vasos Tostilocos': 15, 'Paletas locas': 10, 'Mitades de chimichanga': 20 } },
  vm_paquete_5: { nombre: 'Paquete 5 de El Vaso Maíz (130 pz, lista anterior al 23-nov-2026)', negocio: VM, retirado: true, piezas: 130, contenido: { 'Fresas con crema': 20, 'Esquites': 20, 'Cevichurros': 20, 'Papas locas': 20, 'Vasos Tostilocos': 20, 'Paletas locas': 10, 'Mitades de chimichanga': 20 } },

  // ---------- Divanna: mobiliario por pieza ----------
  dv_mesa_10_jardin: { nombre: 'Mesa con 10 sillas Jardinera y mantel', negocio: DV, componentes: { 'Mesa': 1, 'Silla Jardín': 10, 'Mantel': 1 } },
  dv_mesa_mantel: { nombre: 'Mesa con mantel, sin sillas', negocio: DV, componentes: { 'Mesa': 1, 'Mantel': 1 } },
  dv_silla_jardin: { nombre: 'Silla Jardinera', negocio: DV, componentes: { 'Silla Jardín': 1 } },
  dv_silla_tiffany: { nombre: 'Silla Tiffany', negocio: DV, componentes: { 'Silla Tiffany': 1 } },
  dv_silla_antonella: { nombre: 'Silla Antonella', negocio: DV, componentes: { 'Silla Antonella': 1 } },
  // Manteles (Víctor 2026-11-06): cada mesa trae su mantel básico incluido. Se
  // cambia a especial cobrando la diferencia contra el básico, y los extras van
  // a precio completo. Esos precios se suman solos al monto contratado
  // (cargoManteles); los paquetes ya traen su mantel y respetan su precio.
  dv_mantel: { nombre: 'Mantel básico extra ($60)', negocio: DV, precio: 60, componentes: { 'Mantel': 1 } },
  dv_mantel_lentejuela: { nombre: 'Mantel lentejuela extra ($200)', negocio: DV, precio: 200, componentes: { 'Mantel lentejuela': 1 } },
  dv_mantel_corrugado: { nombre: 'Mantel corrugado extra ($120)', negocio: DV, precio: 120, componentes: { 'Mantel corrugado': 1 } },
  dv_cambio_lentejuela: { nombre: 'Cambio de mantel básico a lentejuela (+$140 c/u)', negocio: DV, precio: 140, cambioMantel: true, componentes: { 'Mantel': -1, 'Mantel lentejuela': 1 } },
  dv_cambio_corrugado: { nombre: 'Cambio de mantel básico a corrugado (+$60 c/u)', negocio: DV, precio: 60, cambioMantel: true, componentes: { 'Mantel': -1, 'Mantel corrugado': 1 } },
  dv_copa_globo: { nombre: 'Copa globo', negocio: DV, componentes: { 'Copa globo': 1 } },
  dv_copa_francesa: { nombre: 'Copa francesa', negocio: DV, componentes: { 'Copa francesa': 1 } },
  dv_plato_base: { nombre: 'Plato base (porta plato)', negocio: DV, componentes: { 'Plato base': 1 } },
  dv_plato_trinche: { nombre: 'Plato trinche', negocio: DV, componentes: { 'Plato trinche': 1 } },
  dv_vaso: { nombre: 'Vaso', negocio: DV, componentes: { 'Vaso': 1 } },
  dv_servilleta: { nombre: 'Servilleta', negocio: DV, componentes: { 'Servilleta': 1 } },
  dv_kit_cubiertos: { nombre: 'Kit de cubiertos (tenedor, cuchara y cuchillo)', negocio: DV, componentes: { 'Tenedor': 1, 'Cuchara': 1, 'Cuchillo': 1 } },
  dv_tenedor: { nombre: 'Tenedor', negocio: DV, componentes: { 'Tenedor': 1 } },
  dv_cuchara: { nombre: 'Cuchara', negocio: DV, componentes: { 'Cuchara': 1 } },
  dv_cuchillo: { nombre: 'Cuchillo', negocio: DV, componentes: { 'Cuchillo': 1 } },
  dv_personalizado: { nombre: 'Personalizado en plato', negocio: DV },

  // ---------- Divanna: paquetes de mesas por personas ----------
  dv_paq20_jardin_basico: { nombre: 'Paquete 20 personas, sillas Jardín, básico', negocio: DV, componentes: mesas(20, 'Silla Jardín', 'Mantel', false) },
  dv_paq20_antonella: { nombre: 'Paquete 20 personas, sillas Antonella, mantel básico', negocio: DV, componentes: mesas(20, 'Silla Antonella', 'Mantel', true) },
  dv_paq20_antonella_lentejuela: { nombre: 'Paquete 20 personas, sillas Antonella, mantel lentejuela', negocio: DV, componentes: mesas(20, 'Silla Antonella', 'Mantel lentejuela', true) },
  dv_paq20_tiffany_lentejuela: { nombre: 'Paquete 20 personas, sillas Tiffany, mantel lentejuela corrugado', negocio: DV, componentes: mesas(20, 'Silla Tiffany', 'Mantel corrugado', true) },
  dv_paq20_decoracion: { nombre: 'Paquete 20 personas + decoración (aro o mampara), silla a elección', negocio: DV, sillaAEleccion: true, componentes: { ...mesas(20, null, 'Mantel', true), 'Aro': 1, 'Mesita': 1, 'Tapete': 1 } },
  dv_paq50_jardin_basico: { nombre: 'Paquete 50 personas, sillas Jardín, básico', negocio: DV, componentes: mesas(50, 'Silla Jardín', 'Mantel', false) },
  dv_paq50_tiffany_jardin: { nombre: 'Paquete 50 personas, sillas Tiffany o Jardín a elección, con cubiertos', negocio: DV, sillaAEleccion: true, componentes: mesas(50, null, 'Mantel', true) },
  dv_paq50_tiffany_lentejuela: { nombre: 'Paquete 50 personas, sillas Tiffany, mantel lentejuela corrugado', negocio: DV, componentes: mesas(50, 'Silla Tiffany', 'Mantel corrugado', true) },
  dv_paq50_antonella: { nombre: 'Paquete 50 personas, sillas Antonella, mantel básico', negocio: DV, componentes: mesas(50, 'Silla Antonella', 'Mantel', true) },
  dv_paq50_antonella_lujo: { nombre: 'Paquete 50 personas, sillas Antonella, mantel lentejuela de lujo y centro de mesa', negocio: DV, componentes: { ...mesas(50, 'Silla Antonella', 'Mantel lentejuela', true), 'Centro de mesa': 5 } },

  // ---------- Divanna: combos de cristalería ----------
  dv_crist50_trinche: { nombre: 'Cristalería 50 personas: plato trinche, vaso y tenedor', negocio: DV, componentes: { 'Plato trinche': 50, 'Vaso': 50, 'Tenedor': 50 } },
  dv_crist50_grueso: { nombre: 'Cristalería 50 personas: plato grueso, vaso y tenedor', negocio: DV, componentes: { 'Plato grueso': 50, 'Vaso': 50, 'Tenedor': 50 } },
  dv_crist100: { nombre: 'Cristalería 100 personas: plato base, copa, servilleta, cubiertos y personalizado', negocio: DV, componentes: { 'Plato base': 100, 'Copa': 100, 'Servilleta': 100, 'Tenedor': 100, 'Cuchara': 100, 'Cuchillo': 100 } },

  // ---------- Divanna: decoración ----------
  dv_aro: { nombre: 'Decoración Aro', negocio: DV, componentes: { 'Aro': 1, 'Mesita': 1, 'Tapete': 1 } },
  dv_mampara_lisa: { nombre: 'Mampara lisa', negocio: DV, componentes: { 'Mampara': 1, 'Mesita': 2, 'Tapete': 1 } },
  dv_mampara_lona: { nombre: 'Mampara con lona personalizada', negocio: DV, componentes: { 'Mampara': 1, 'Mesita': 2, 'Tapete': 1 } },
  dv_shimmer: { nombre: 'Shimmer panel 3D', negocio: DV, componentes: { 'Shimmer': 1, 'Mesita': 1, 'Tapete': 1 } },
  dv_mesita_extra: { nombre: 'Mesita de herrería extra', negocio: DV, componentes: { 'Mesita': 1 } },
  dv_numero_led: { nombre: 'Número LED gigante (por dígito)', negocio: DV, componentes: { 'Número LED': 1 } },
  dv_lona: { nombre: 'Lona personalizada', negocio: DV },
  dv_figura_coroplast: { nombre: 'Figura de coroplast', negocio: DV },
  dv_tapete_liso: { nombre: 'Tapete liso (upgrade)', negocio: DV },
  dv_arco_cerezos: { nombre: 'Arco de cerezos', negocio: DV, componentes: { 'Arco de cerezos': 1 } },
  dv_tunel_luces: { nombre: 'Túnel de luces 4 m', negocio: DV, componentes: { 'Túnel de luces': 1 } },
  dv_tunel_marco_cerezos: { nombre: 'Túnel de luces 4 m con marco de cerezos', negocio: DV, componentes: { 'Túnel de luces': 1, 'Marco de cerezos': 1 } },
  dv_tunel_6_arcos: { nombre: 'Túnel de 6 medios arcos de cerezos con 3 arcos LED', negocio: DV, componentes: { 'Medio arco de cerezos': 6, 'Arco LED': 3 } },
  dv_paquete_boda: { nombre: 'Paquete de decoración para boda', negocio: DV, componentes: { 'Mesa de honor': 1, 'Marco de cerezos': 1, 'Arco de cerezos': 1, 'Foto gigante': 1, 'Letras LED': 3 } },
  dv_paquete_xv: { nombre: 'Paquete para XV años', negocio: DV, componentes: { 'Mesa de honor': 1, 'Marco de cerezos': 1, 'Arco de cerezos': 1, 'Foto gigante': 1, 'Letras LED': 2 } },
  dv_casa_isabella: { nombre: 'Renta de Casa Isabella (salón)', negocio: DV, componentes: { 'Casa Isabella': 1 } },

  otro: { nombre: 'Otro (descríbelo en la nota)', negocio: null },
};

const CLAVES = Object.keys(PRODUCTOS);
// Lo que se puede ofrecer en pedidos nuevos (DiMa y comanda).
const CLAVES_VIGENTES = CLAVES.filter(k => !PRODUCTOS[k].retirado);
const MAX_RENGLONES = 40;
const MAX_CANTIDAD = 5000;

// Limpia lo que manda DiMa o el dashboard: solo claves conocidas, cantidades
// enteras positivas, nota corta. Junta renglones repetidos sin nota.
function normalizarProductos(lista) {
  if (!Array.isArray(lista)) return [];
  const salida = [];
  for (const p of lista.slice(0, MAX_RENGLONES)) {
    if (!p || !PRODUCTOS[p.clave]) continue;
    const cantidad = Math.floor(Number(p.cantidad));
    if (!(cantidad > 0) || cantidad > MAX_CANTIDAD) continue;
    const nota = String(p.nota == null ? '' : p.nota).trim().slice(0, 150);
    const igual = !nota && salida.find(s => s.clave === p.clave && !s.nota);
    if (igual) igual.cantidad = Math.min(MAX_CANTIDAD, igual.cantidad + cantidad);
    else salida.push(nota ? { clave: p.clave, cantidad, nota } : { clave: p.clave, cantidad });
  }
  return salida;
}

// Lee EVENTOS.Productos (JSON). Si está vacío o roto, lista vacía.
function leerProductos(texto) {
  try { return normalizarProductos(JSON.parse(texto || '[]')); } catch (e) { return []; }
}

// Lista de producción de El Vaso Maíz: cuánto de cada cosa hay que preparar
// (los paquetes se desglosan según el catálogo). Lo que no tiene desglose
// (pieza suelta) va aparte con su nota tal cual: no se adivina qué es.
// { productos: [{ nombre, cantidad }], sinDesglose: [{ cantidad, nota }], piezas }
function produccionVasoMaiz(lista) {
  const totales = new Map();
  const sinDesglose = [];
  for (const p of lista) {
    const prod = PRODUCTOS[p.clave];
    if (!prod || prod.negocio !== VM || !prod.piezas) continue; // los personalizados no se preparan
    if (!prod.contenido) { sinDesglose.push({ cantidad: p.cantidad, nota: p.nota || '' }); continue; }
    for (const [nombre, n] of Object.entries(prod.contenido)) totales.set(nombre, (totales.get(nombre) || 0) + n * p.cantidad);
  }
  return {
    productos: [...totales].map(([nombre, cantidad]) => ({ nombre, cantidad })),
    sinDesglose,
    piezas: piezasVasoMaiz(lista),
  };
}

function piezasVasoMaiz(lista) {
  return lista.reduce((t, p) => t + (PRODUCTOS[p.clave].piezas || 0) * p.cantidad, 0);
}

// Personal para preparar las piezas en las horas de servicio. "personas" usa
// el tiempo alto (4 min) para no quedarse corto; nunca menos de un equipo.
function personalVasoMaiz(piezas, horas) {
  if (!(piezas > 0)) return null;
  const h = horas > 0 ? horas : HORAS_SERVICIO_VASO_MAIZ;
  const minutos = { min: piezas * MINUTOS_POR_PIEZA.min, max: piezas * MINUTOS_POR_PIEZA.max };
  const necesarias = m => Math.max(PERSONAS_POR_EQUIPO, Math.ceil(m / (h * 60)));
  return {
    piezas,
    horas: h,
    personas: necesarias(minutos.max),
    personasMin: necesarias(minutos.min),
    // Cuánto tardaría un solo equipo (2 personas) en preparar todo.
    horasUnEquipo: { min: minutos.min / PERSONAS_POR_EQUIPO / 60, max: minutos.max / PERSONAS_POR_EQUIPO / 60 },
  };
}

// Piezas de inventario de Divanna por categoría.
function inventarioRequerido(lista) {
  const total = {};
  for (const p of lista) {
    for (const [cat, n] of Object.entries(PRODUCTOS[p.clave].componentes || {})) {
      total[cat] = (total[cat] || 0) + n * p.cantidad;
    }
  }
  return total;
}

const H = 3600 * 1000;

function inicioEvento(fecha, horaInicio) {
  const hora = /^\d{2}:\d{2}$/.test(horaInicio || '') ? horaInicio : HORA_INICIO_DEFAULT;
  const inicio = Date.parse(`${fecha}T${hora}:00${ZONA_HORARIA}`);
  return Number.isNaN(inicio) ? null : inicio;
}

// Ventana en la que una categoría queda ocupada por un evento (ms desde epoch).
function ventanaOcupacion({ fecha, horaInicio, horasServicio }, categoria) {
  const inicio = inicioEvento(fecha, horaInicio);
  if (inicio === null) return null;
  const regla = CATEGORIAS[categoria] || 'mobiliario';
  if (regla === 'salon') {
    return { desde: inicio - H, hasta: inicio + Math.max(horasServicio || 0, HORAS_SALON) * H + H };
  }
  const dia = Date.parse(`${fecha}T00:00:00${ZONA_HORARIA}`);
  const regreso = dia + (24 + HORA_REGRESO_SIGUIENTE_DIA) * H;
  return { desde: dia, hasta: regla === 'mantel' ? regreso + HORAS_LAVADO_MANTEL * H : regreso };
}

// Ventana en la que el personal de El Vaso Maíz está ocupado: sale 30 min antes
// y termina al acabar el servicio (el regreso se cuenta en la fase de agenda).
function ventanaPersonalVasoMaiz({ fecha, horaInicio, horasServicio }) {
  const inicio = inicioEvento(fecha, horaInicio);
  if (inicio === null) return null;
  const h = horasServicio > 0 ? horasServicio : HORAS_SERVICIO_VASO_MAIZ;
  return { desde: inicio - MINUTOS_SALIDA_VASO_MAIZ * 60 * 1000, hasta: inicio + h * H };
}

// Artículos exactos (modelo y color) que Diana asigna a un evento, tomados de
// INVENTARIO: [{ id, nombre, categoria, cantidad }]. "inventario" es la lista
// de INVENTARIO con categoría; solo se aceptan artículos que existan ahí.
function normalizarArticulos(lista, inventario) {
  if (!Array.isArray(lista)) return [];
  const porId = new Map((inventario || []).map(i => [i.id, i]));
  const salida = [];
  for (const a of lista.slice(0, MAX_RENGLONES)) {
    const item = a && porId.get(a.id);
    const cantidad = Math.floor(Number(a && a.cantidad));
    if (!item || !(cantidad > 0) || cantidad > MAX_CANTIDAD) continue;
    const igual = salida.find(s => s.id === item.id);
    if (igual) igual.cantidad = Math.min(MAX_CANTIDAD, igual.cantidad + cantidad);
    else salida.push({ id: item.id, nombre: item.nombre, categoria: item.categoria, cantidad });
  }
  return salida;
}

function leerArticulos(texto) {
  try {
    const lista = JSON.parse(texto || '[]');
    return Array.isArray(lista) ? lista.filter(a => a && a.id && a.nombre && a.cantidad > 0) : [];
  } catch (e) { return []; }
}

// Por cada categoría que pide el evento: cuántas piezas requiere, cuántas ya
// tienen modelo y color asignados, y si hace falta asignarlos (la categoría
// tiene más de un artículo en INVENTARIO, o el paquete deja elegir el modelo).
function coberturaArticulos(requerido, articulos, inventario) {
  const asignables = {};
  for (const a of articulos) asignables[a.categoria] = (asignables[a.categoria] || 0) + a.cantidad;
  const variantes = (cat) => (inventario || []).filter(i => i.categoria === cat).length;
  // Primero las categorías específicas, después las genéricas ("Copa"), para no contar dos veces.
  const orden = Object.keys(requerido).sort((a, b) => (ALTERNATIVAS[a] ? 1 : 0) - (ALTERNATIVAS[b] ? 1 : 0));
  return orden.map(cat => {
    const req = Math.ceil(requerido[cat]);
    let asignado = 0;
    for (const c of ALTERNATIVAS[cat] || [cat]) {
      const usar = Math.min(asignables[c] || 0, req - asignado);
      asignado += usar;
      asignables[c] = (asignables[c] || 0) - usar;
    }
    const necesitaVariante = !SIN_VARIANTE.includes(cat) && (!!ALTERNATIVAS[cat] || variantes(cat) > 1);
    return { categoria: cat, requerido: req, asignado, necesitaVariante };
  });
}

// Lo que falta asignar con modelo y color, en texto: "100 Copa (50 asignadas), 10 Mantel".
function textoPorAsignar(cobertura) {
  return cobertura
    .filter(c => c.necesitaVariante && c.asignado < c.requerido)
    .map(c => `${c.requerido} ${c.categoria}${c.asignado ? ` (${c.asignado} asignadas)` : ''}`)
    .join(', ');
}

function horasTexto(h) {
  const redondo = Math.round(h * 2) / 2;
  return `${String(redondo).replace('.5', '½')} h`;
}

function nombreProducto(clave) {
  return PRODUCTOS[clave] ? PRODUCTOS[clave].nombre : clave;
}

// Líneas legibles de los productos: "2 × Paquete 50 personas... (nota)".
function textoProductos(lista) {
  return lista.map(p => `${p.cantidad} × ${nombreProducto(p.clave)}${p.nota ? ' (' + p.nota + ')' : ''}`).join('\n');
}

// Lo que se guarda en EVENTOS al registrar o ajustar un pedido.
function capacidadEvento(lista, horasServicio) {
  const piezas = piezasVasoMaiz(lista);
  const personal = personalVasoMaiz(piezas, horasServicio);
  const inventario = inventarioRequerido(lista);
  const lineas = [];
  if (personal) {
    lineas.push(`🌽 El Vaso Maíz: ${piezas} piezas · ${personal.personasMin === personal.personas ? personal.personas : personal.personasMin + ' a ' + personal.personas} personas para ${horasTexto(personal.horas)} de servicio` +
      ` (un equipo de ${PERSONAS_POR_EQUIPO} tardaría ${horasTexto(personal.horasUnEquipo.min)} a ${horasTexto(personal.horasUnEquipo.max)})`);
  }
  const cats = Object.entries(inventario);
  if (cats.length) lineas.push('🪑 Divanna: ' + cats.map(([c, n]) => `${Math.ceil(n)} ${c}`).join(', '));
  if (lista.some(p => PRODUCTOS[p.clave].sillaAEleccion) && !Object.keys(inventario).some(c => c.startsWith('Silla'))) {
    lineas.push('⚠️ Falta indicar la silla elegida del paquete.');
  }
  if (lista.some(p => p.clave === 'otro')) lineas.push('ℹ️ Hay productos fuera del catálogo: revísalos a mano.');
  return {
    piezas,
    personal: personal ? personal.personas : 0,
    inventario,
    resumen: lineas.join('\n'),
  };
}

// Lista para el dashboard (selector de productos).
function catalogoParaDashboard() {
  return CLAVES.map(clave => {
    const p = PRODUCTOS[clave];
    const c = { clave, nombre: p.nombre, negocio: p.negocio || '' };
    // Para el selector de manteles: cuántos básicos trae cada unidad y el precio de los de mantel.
    const basicos = (p.componentes || {})['Mantel'] || 0;
    if (basicos > 0 && !p.precio) c.mantelesBasicos = basicos;
    if (p.precio) c.precio = p.precio;
    return c;
  });
}

// ---------- Manteles ----------
const PRECIO_MANTEL = { basico: 60, lentejuela: 200, corrugado: 120 };
const CLAVES_MANTEL = { extra: { basico: 'dv_mantel', lentejuela: 'dv_mantel_lentejuela', corrugado: 'dv_mantel_corrugado' }, cambio: { lentejuela: 'dv_cambio_lentejuela', corrugado: 'dv_cambio_corrugado' } };
const esClaveMantel = (clave) => !!(PRODUCTOS[clave] && PRODUCTOS[clave].precio && PRODUCTOS[clave].negocio === DV && (/mantel/.test(clave) || PRODUCTOS[clave].cambioMantel));

// Resumen de manteles de un evento: básicos incluidos por las mesas y paquetes,
// cambios a especial, extras, cuántos van de cada tipo y lo que se cobra aparte.
function resumenManteles(lista) {
  const r = { incluidos: 0, especiales: { lentejuela: 0, corrugado: 0 }, cambios: { lentejuela: 0, corrugado: 0 }, extras: { basico: 0, lentejuela: 0, corrugado: 0 }, cargo: 0 };
  for (const p of lista || []) {
    const prod = PRODUCTOS[p.clave];
    if (!prod) continue;
    if (prod.precio) r.cargo += prod.precio * p.cantidad;
    if (prod.cambioMantel) r.cambios[p.clave === CLAVES_MANTEL.cambio.lentejuela ? 'lentejuela' : 'corrugado'] += p.cantidad;
    else if (prod.precio && esClaveMantel(p.clave)) {
      const tipo = Object.keys(CLAVES_MANTEL.extra).find(t => CLAVES_MANTEL.extra[t] === p.clave);
      r.extras[tipo] += p.cantidad;
    } else {
      // Mesas y paquetes: sus básicos (se pueden cambiar) y los especiales que ya traen los paquetes.
      const c = prod.componentes || {};
      r.incluidos += (c['Mantel'] || 0) * p.cantidad;
      r.especiales.lentejuela += (c['Mantel lentejuela'] || 0) * p.cantidad;
      r.especiales.corrugado += (c['Mantel corrugado'] || 0) * p.cantidad;
    }
  }
  r.incluidos = Math.round(r.incluidos);
  const cambiados = r.cambios.lentejuela + r.cambios.corrugado;
  r.porTipo = {
    basico: Math.max(0, r.incluidos - cambiados) + r.extras.basico,
    lentejuela: Math.round(r.especiales.lentejuela) + r.cambios.lentejuela + r.extras.lentejuela,
    corrugado: Math.round(r.especiales.corrugado) + r.cambios.corrugado + r.extras.corrugado,
  };
  r.total = r.porTipo.basico + r.porTipo.lentejuela + r.porTipo.corrugado;
  r.error = cambiados > r.incluidos
    ? `Se cambian ${cambiados} manteles pero las mesas solo traen ${r.incluidos} básicos. Si son más, agrégalos como extra.`
    : '';
  return r;
}

// Si hay más cambios a especial que básicos en las mesas (ej. lo leído de una
// comanda), lo que sobra pasa a extra de ese tipo: así siempre se puede guardar.
function ajustarManteles(lista) {
  let libres = resumenManteles(lista).incluidos;
  const salida = [];
  for (const p of lista || []) {
    const prod = PRODUCTOS[p.clave];
    if (!prod || !prod.cambioMantel) { salida.push(p); continue; }
    const cambio = Math.min(p.cantidad, libres);
    libres -= cambio;
    if (cambio) salida.push({ ...p, cantidad: cambio });
    if (p.cantidad - cambio) {
      const tipo = p.clave === CLAVES_MANTEL.cambio.lentejuela ? 'lentejuela' : 'corrugado';
      salida.push({ ...p, clave: CLAVES_MANTEL.extra[tipo], cantidad: p.cantidad - cambio });
    }
  }
  return salida;
}

// Lo que se cobra aparte por manteles (cambios + extras), en pesos.
const cargoManteles = (lista) => resumenManteles(lista).cargo;

// Para el selector de manteles de la app y el dashboard (brigadas/manteles.js).
function infoManteles() {
  const basicos = {};
  const especiales = {};
  const precios = {};
  for (const clave of CLAVES) {
    const p = PRODUCTOS[clave];
    const c = p.componentes || {};
    if (p.precio && esClaveMantel(clave)) precios[clave] = p.precio;
    else {
      if ((c['Mantel'] || 0) > 0) basicos[clave] = c['Mantel'];
      if (c['Mantel lentejuela'] || c['Mantel corrugado']) especiales[clave] = { lentejuela: c['Mantel lentejuela'] || 0, corrugado: c['Mantel corrugado'] || 0 };
    }
  }
  return { basicos, especiales, precios, claves: CLAVES_MANTEL };
}

module.exports = {
  MINUTOS_POR_PIEZA,
  HORAS_SERVICIO_VASO_MAIZ,
  PERSONAS_POR_EQUIPO,
  CATEGORIAS,
  SIN_VARIANTE,
  ALTERNATIVAS,
  PRODUCTOS,
  CLAVES,
  CLAVES_VIGENTES,
  normalizarProductos,
  leerProductos,
  piezasVasoMaiz,
  produccionVasoMaiz,
  personalVasoMaiz,
  inventarioRequerido,
  inicioEvento,
  ventanaOcupacion,
  ventanaPersonalVasoMaiz,
  normalizarArticulos,
  leerArticulos,
  coberturaArticulos,
  textoPorAsignar,
  textoProductos,
  capacidadEvento,
  catalogoParaDashboard,
  PRECIO_MANTEL,
  CLAVES_MANTEL,
  esClaveMantel,
  resumenManteles,
  cargoManteles,
  infoManteles,
  ajustarManteles,
};
