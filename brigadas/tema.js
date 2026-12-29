// brigadas/tema.js
// Apariencia compartida por la app y el dashboard (rediseño 2026-12-28). Solo se ve:
// no guarda ni pide datos. Se carga en <head> para no parpadear al abrir.
// - Modo claro u oscuro: botón .tema-btn; cada teléfono recuerda el suyo.
// - ico(nombre): iconos de trazo. serie(etapas): las 4 etapas como serie de luces.
// - Los emojis con que empieza un texto se pintan como icono, sin cambiar los textos
//   (el manual y Telegram siguen diciendo "✏️ Editar", "📦 Inventario"…).
window.DimaTema = (function(){
  const CLAVE = 'dima_tema';
  const ICONOS = {
    reloj: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    persona: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    campana: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    sinSenal: '<path d="M12 20h.01"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="M16.85 11.25a10 10 0 0 1 2.22 1.68"/><path d="M5 12.86a10 10 0 0 1 5.17-2.69"/><path d="m2 2 20 20"/>',
    calendario: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    dinero: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    lista: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
    aviso: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
    seguridad: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4M12 16h.01"/>',
    emergencia: '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1M18.5 4.5 18 5M2 12h1M12 2v1M4.93 4.93l.71.71M12 12v6"/>',
    retraso: '<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
    lapiz: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    luna: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    casa: '<path d="m3 11 9-8 9 8v10H3z"/><path d="M9 21v-7h6v7"/>',
    grupo: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6"/>',
    fiesta: '<path d="m4 20 5-13 8 8z"/><path d="M14 4v2M20 10h-2M18 5l-2 2"/>',
    caja: '<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
    lugar: '<path d="M12 22s7-7 7-13a7 7 0 0 0-14 0c0 6 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/>',
    listo: '<path d="M20 6 9 17l-5-5"/>',
    chat: '<path d="M21 12a8 8 0 0 1-12 7l-6 2 2-6a8 8 0 1 1 16-3z"/>',
    buscar: '<circle cx="11" cy="11" r="7"/><path d="m21 21-5-5"/>',
    cambio: '<path d="M21 4v6h-6M3 20v-6h6"/><path d="M4 9a8 8 0 0 1 14-3l3 4M20 15a8 8 0 0 1-14 3l-3-4"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    telefono: '<path d="M22 17v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3l2 5-2.5 1.5a12 12 0 0 0 6 6L14 12l5 2z"/>',
    recibo: '<path d="M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    nota: '<path d="M5 3h10l4 4v14H5z"/><path d="M9 11h6M9 15h6"/>',
    camara: '<path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="3.5"/>',
    camion: '<path d="M2 6h12v11H2zM14 10h4l4 4v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    espera: '<path d="M6 2h12M6 22h12M7 2c0 6 10 8 10 20M17 2c0 6-10 8-10 20"/>',
    no: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
    grafica: '<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 6-7"/>',
    olla: '<path d="M4 10h16v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h20M9 3v3M15 3v3"/>',
    correo: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 7 10-7"/>',
    basura: '<path d="M3 6h18M8 6V3h8v3M6 6l1 15h10l1-15"/>',
    foco: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z"/>',
  };
  const ico = (n, clase) => `<svg class="ico${clase ? ' ' + clase : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n]}</svg>`;

  // ---------- Claro / oscuro ----------
  const actual = () => document.documentElement.dataset.tema === 'claro' ? 'claro' : 'oscuro';
  function pintarBotones(){
    const otro = actual() === 'claro' ? 'oscuro' : 'claro';
    document.querySelectorAll('.tema-btn').forEach(b => {
      b.innerHTML = ico(otro === 'claro' ? 'sol' : 'luna');
      b.setAttribute('aria-label', `Cambiar a modo ${otro}`);
      b.title = `Cambiar a modo ${otro}`;
    });
  }
  function aplicar(tema){
    document.documentElement.dataset.tema = tema === 'claro' ? 'claro' : 'oscuro';
    const meta = document.querySelector('meta[name="theme-color"]');
    if(meta) meta.content = actual() === 'claro' ? '#eceaf0' : '#080707';
    pintarBotones();
  }
  function cambiar(){
    const nuevo = actual() === 'claro' ? 'oscuro' : 'claro';
    try { localStorage.setItem(CLAVE, nuevo); } catch(e){}
    aplicar(nuevo);
  }
  let guardado = null;
  try { guardado = localStorage.getItem(CLAVE); } catch(e){}
  aplicar(guardado);
  window.addEventListener('storage', (e) => { if(e.key === CLAVE) aplicar(e.newValue); });

  // ---------- Hora en grande y serie de luces ----------
  function hora(hhmm){
    const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '');
    if(!m) return '<span class="hora-grande sin-hora">Sin hora</span>';
    const h = Number(m[1]);
    const parte = h < 6 ? 'madrugada' : h < 12 ? 'mañana' : h < 19 ? 'tarde' : 'noche';
    return `<span class="hora-grande">${h % 12 || 12}:${m[2]}<small>${parte}</small></span>`;
  }
  const ETAPAS = ['Salida', 'Llegada', 'Montaje', 'Recolección'];
  // hechas: [salida, llegada, montaje, recolección]. La primera pendiente va en contorno.
  function serie(hechas){
    const sigue = hechas.findIndex(x => !x);
    const y = (x) => 4 + 40 * (x / 320) * (1 - x / 320);
    const texto = ETAPAS.filter((_, i) => hechas[i]).join(', ') || 'ninguna';
    return `<svg class="serie" viewBox="0 0 320 34" role="img" aria-label="Etapas listas: ${texto}"><path class="cable" d="M0 4 Q160 24 320 4"/>${[40, 120, 200, 280].map((x, i) =>
      `<rect class="casquillo" x="${x - 3}" y="${y(x) - 1}" width="6" height="5" rx="1"/><ellipse class="foco${hechas[i] ? ' on' : i === sigue ? ' sigue' : ''}" cx="${x}" cy="${y(x) + 11}" rx="7" ry="8"/>`).join('')}</svg>`;
  }
  // Para el dashboard: lo que marcó la brigada o lo que ya implica el estatus (El Vaso Maíz lo marca por Telegram).
  const POR_ESTATUS = { 'Salió del almacén': 1, 'En camino': 1, 'Llegó al lugar': 2, 'Montando': 2, 'Evento en curso': 3, 'Recolectando': 3, 'Cerrado': 4 };
  function etapas(ev){
    const c = ev.checklist || {}, n = POR_ESTATUS[ev.estatusLogistico] || 0;
    return ['salida', 'llegada', 'montaje', 'recoleccion'].map((k, i) => !!c[k] || i < n);
  }

  // ---------- Emojis → iconos ----------
  const DE_EMOJI = {
    '🏠': 'casa', '💰': 'dinero', '💵': 'dinero', '💸': 'dinero', '👥': 'grupo', '🎉': 'fiesta', '📦': 'caja', '📅': 'calendario', '🗓': 'calendario', '📆': 'calendario',
    '📍': 'lugar', '🧭': 'lugar', '✅': 'listo', '👍': 'listo', '💬': 'chat', '👷': 'grupo', '👤': 'persona', '🔎': 'buscar', '🔍': 'buscar', '🔄': 'cambio', '🔁': 'cambio',
    '➕': 'mas', '📞': 'telefono', '🧾': 'recibo', '📝': 'nota', '📋': 'lista', '📷': 'camara', '🚗': 'camion', '🚛': 'camion', '🚚': 'camion', '🛣': 'camion',
    '⏳': 'espera', '🕒': 'reloj', '⏱': 'reloj', '✏': 'lapiz', '⛔': 'no', '⚠': 'aviso', '🆘': 'emergencia', '🚦': 'retraso', '📈': 'grafica', '📊': 'grafica',
    '🍳': 'olla', '✉': 'correo', '📨': 'correo', '🗑': 'basura', '🧠': 'foco', '🔔': 'campana', '📌': 'nota',
  };
  const lista = Object.keys(DE_EMOJI).join('|');
  // Solo al empezar el texto o después de un separador: no toca lo que escribió el cliente a media frase.
  const RE = new RegExp(`(^\\s*|[·•(]\\s*)(${lista})\\uFE0F?`, 'gu');
  const NO_TOCAR = 'script, style, textarea, select, .servicios, .event-services, .dima-msgs, .entrenar-chat, svg';
  function cambiarTexto(nodo){
    const t = nodo.data;
    RE.lastIndex = 0;
    if(!RE.test(t) || !nodo.parentElement || nodo.parentElement.closest(NO_TOCAR)) return;
    RE.lastIndex = 0;
    const trozos = document.createDocumentFragment();
    let desde = 0, m;
    while((m = RE.exec(t))){
      trozos.append(t.slice(desde, m.index) + m[1]);
      const caja = document.createElement('span');
      caja.className = 'ico-caja';
      caja.innerHTML = ico(DE_EMOJI[m[2]]);
      trozos.append(caja);
      desde = RE.lastIndex;
    }
    trozos.append(t.slice(desde));
    nodo.replaceWith(trozos);
  }
  function iconos(raiz){
    if(raiz.nodeType === 3){ cambiarTexto(raiz); return; }
    if(raiz.nodeType !== 1) return;
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), nodos = [];
    while(w.nextNode()) nodos.push(w.currentNode);
    nodos.forEach(cambiarTexto);
  }

  document.addEventListener('DOMContentLoaded', () => {
    pintarBotones();
    document.addEventListener('click', (e) => { if(e.target.closest('.tema-btn')) cambiar(); });
    iconos(document.body);
    new MutationObserver(cambios => cambios.forEach(c => c.addedNodes.forEach(iconos))).observe(document.body, { childList: true, subtree: true });
    // Los botones flotantes se quitan al bajar (no tapan lo que se está leyendo) y vuelven al subir.
    let antes = window.scrollY;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if(Math.abs(y - antes) < 8) return;
      document.body.classList.toggle('bajando', y > antes && y > 80);
      antes = y;
    }, { passive: true });
  });

  return { ico, hora, serie, etapas, cambiar, actual };
})();
