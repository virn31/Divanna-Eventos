# Continuidad entre sesiones de trabajo

Este archivo es la memoria del proyecto entre una sesión de Claude Code y la siguiente.
Víctor dice **"cerrar"** al terminar el día y **"continuar"** al día siguiente.

- Repo de trabajo (fuera de OneDrive): `C:\Users\virn3\Proyectos\Divanna-Eventos`
- Remoto: https://github.com/virn31/Divanna-Eventos
- Rama de trabajo: una rama por tema, que se une a `main` cuando Víctor pide publicar (`main` es producción y Vercel la despliega sola).

## Cuando Víctor dice "cerrar"

1. Correr `npm test` en el repo de trabajo. Si algo falla, decirlo y anotarlo abajo en "Estado".
2. Actualizar la sección **Estado** de este archivo (reemplazarla, no apilar):
   fecha, rama, qué se hizo en la sesión, qué quedó a medias (archivo y qué falta),
   decisiones pendientes de Víctor, y los siguientes pasos concretos en orden.
3. Si se tomó una decisión de diseño, agregar su entrada en `docs/decisiones.md`.
4. `git add -A`, commit con mensaje en español que resuma la sesión, y `git push` de la rama.
   No hacer merge a `main` ni push a `main` sin que Víctor lo pida.
5. Responderle a Víctor en pocas líneas: qué quedó guardado, el commit y lo pendiente.

## Cuando Víctor dice "continuar"

1. Ir al repo de trabajo y sincronizar: `git fetch`, `git checkout <rama de Estado>`, `git pull`.
   Revisar `git status`: si hay cambios sin commitear, avisar antes de tocar nada.
2. Leer `CLAUDE.md`, la sección **Estado** de este archivo y `git log --oneline -10`.
3. Si `package.json` cambió o no existe `node_modules`, correr `npm install`. Luego `npm test`.
4. Decirle a Víctor en pocas líneas dónde quedamos y cuál es el siguiente paso, y seguir con él.

## Estado

**Actualizado:** 2026-12-29 · **Rama de Estado:** `cierre-2026-12-29` (solo este documento; unirla a `main` con la próxima publicación) · **Producción:** `main` en `7ea8bb0`, caché de la app v58. **762 pruebas pasan.**

**Hecho el 2026-12-28, publicado** (detalle en `docs/decisiones.md`):
- **📦 Inventario** en el dashboard (Diana, Víctor y Gabriela): ver, corregir y agregar artículos, y ver qué queda libre un día. DiMa interna (app y Telegram) contesta si alcanza con la herramienta `revisar_inventario`.
- **Rediseño visual** de la app y el dashboard con modo claro/oscuro (`brigadas/tema.js`, `tema.css`). Se publicó antes del 2 de enero porque Víctor lo pidió: el equipo todavía no usa la app, solo Telegram. Para revertir todo: volver a `5a54013`.
- **Telegram:** Diana y Gabriela quedaron con su número y chat actualizados en COLABORADORES.
- **Video** de 82 s para explicar la app y el inventario: `C:\Users\virn3\Videos\DiMa-como-usar-la-app.mp4` (Víctor le puso música aparte). Fuentes en `C:\Users\virn3\Videos\dima-video-app`: con `node srv.js` encendido, `node tomas.js`; `python tts.py` para la voz; `node render.js video` con la variable `FFMPEG`.

**Sin comprobar todavía:** una plática real con DiMa por Telegram sobre inventario (solo se probó con respuestas simuladas) y entrar a la app publicada con una sesión real.

**Siguientes pasos (2026-12-29):**
1. Probar en Telegram: "¿cuántas copas globo hay?" y "¿alcanza para 100 sillas Tiffany el 10 de enero?".
2. Entrar con PIN en el teléfono: cambiar claro/oscuro y guardar una cantidad en Inventario.
3. Gabriela: contar los 114 insumos que están en 0; mientras tanto DiMa no puede decir bien si alcanzan.
4. Víctor decide: ¿DiMa le contesta balances a Gabriela si los pide? (hoy no está bloqueado) y ¿ella ve el precio de reposición?
5. Opcional: versión corta del video solo para brigadas (no tienen la pantalla de Inventario).

**Lo anterior (2026-12-03, noche):** `main` en `4454099`.


- **Cambios de último momento** (publicado): cualquiera de la brigada del evento anota en la app "🔄 El cliente cambió algo" (texto libre). Se guarda en `EVENTOS.Cambios_Ultima_Hora` (fldYLp04sA5dOIVJX) y avisa por Telegram a Diana y Víctor ("💲 revisa si cambia el cobro"), gerente y equipo. Se ve en la app, la ficha del dashboard y Logística. No toca la lista de carga ni el inventario. Pendiente: que una brigada lo use una vez y confirmar que llega el Telegram.

**Hecho el 2026-12-03 (segunda parte), publicado y verificado en producción:**
- **Zonas Norte/Sur** (decisión en `docs/decisiones.md`): divide el Tamazula + Río Culiacán. Campo `EVENTOS.Zona` (fldrU0yZeXahDNKVI). `api/_zonas.js` la deduce de la colonia (colonias de OpenStreetMap en `api/_zonas-datos.json` + sectores del plano IMPLAN M-01 que mandó Víctor + alias como Casa Isabella = Sur); si no, por el mapa; si no, "por definir". Se pone sola al crear pedido/capturar/cambiar ubicación; se corrige en ✏️ Editar del dashboard. Logística: 🧭 en cada movimiento, filtro Norte/Sur/Sin zona y "🧭 Por zona". DiMa pregunta norte/sur/oriente/poniente si el cliente no sabe la colonia.
- Relleno: 30 de 62 eventos abiertos con zona (24 Sur, 6 Norte); 32 por definir (bodega, domicilios sin dirección y salones que el mapa no ubica: Salix, Zafiro, Lisar, Diamante, Puket, Venecia, Inglés, Yaretzi, Alfredito, Los Abuelos, Murza, Confetti Party, Jardín Arias, Casa Juventina, Mi Valentina).
- **Fechas dd/mm/aa en las correcciones** (✏️ Editar evento en dashboard y app, 📅 Mover fecha, día de recolección): campo de texto con diagonales automáticas y la fecha en letra abajo (`window.FechaDMA` en `brigadas/calendario.js`). Motivo: el selector del navegador en inglés salía mes/día/año y Víctor corrigió mal un evento.

**Siguientes pasos (2026-12-03 noche):**
1. Víctor: decir de qué lado del río está cada salón de la lista de arriba → agregarlos a `SECTORES`/`ALIAS` en `api/_zonas.js` y rellenar su Zona.
2. Revisar el evento que se corrigió mal hoy con el selector viejo (Víctor sabe cuál).
3. Pendiente de decidir: ¿el resto de las fechas (listas, calendario, cliente) también a dd/mm/aa? Se recomendó solo las numéricas; la captura de evento nuevo del calendario sigue con el selector del navegador.
4. Dudas de clasificación por confirmar en el mapa: Chapultepec (Norte), Colinas de San Miguel (Sur), Country Tres Ríos (Sur).
5. Siguen los pasos de la primera parte del día (abajo).

**Primera parte del 2026-12-03:** `main` en `4418ff9`.

**Hecho el 2026-12-03** (detalle en `docs/decisiones.md`), todo publicado y verificado en producción (caché de la app v53):
- Calendario con **Día / Mes / Año** (dashboard y app).
- "📋 Abrir ficha completa" desde el calendario ya no dice "puede que se haya cerrado" con eventos recién capturados (pasó con EVT-211007, que estaba abierto).
- **Gabriela** ("Wera Gaby Bastidas", usuario `wera`, Admin): casilla nueva `COLABORADORES.Sin_Finanzas` marcada. Dashboard completo; por Telegram sí recibos y avisos de gerente de los dos negocios, no lo de dinero.
- 🗓️ Eventos: **buscador** por nombre, número de evento o teléfono. **🧾 Mandar recibo** también en la ficha (💰 Dinero).
- EVT-211007: se borró el anticipo de $500 duplicado (el de las 1:29 de Víctor); Víctor corrigió el total a mano.

**Siguientes pasos (2026-12-03):**
1. Gabriela (Telegram ya ligado el 28-dic): mensaje de prueba con ✉️ y que pruebe 🧾 Mandar recibo.
2. Ver en el teléfono el calendario Día/Mes/Año y el buscador.
3. Los pagos que registra Gabriela quedan con `Recibido_Por = Diana` (fijo en el código). Si se quiere su nombre, cambiarlo.

**Lo anterior (2026-11-29):** `main` en `5740010` (Paquete Ramen publicado).

**Siguientes pasos (2026-11-29):**
1. Diana: corregir 2993 → 3926 en los flyers "Paquete 6" y "Sabritas Preparadas" de Drive (siguen del 23-nov) → reemplazar `paquetes/vasomaiz-paquetes-1-a-6.jpg` y `paquetes/vasomaiz-sabritas-preparadas.jpg` (`herramientas-dima/achicar.ps1`, 1200 px).
2. Confirmar que DiMa leyó las 2 imágenes nuevas de Drive (`node lecturas.js`; al cierre: 60 de 62 leídas). Se leen cuando alguien usa el chat.
3. Probar en real lo del 27-28-nov: un evento con 2 brigadas, una comanda de Diana por Telegram (que quede tal cual) y el anticipo con botón.
4. Siguen los pendientes del 2026-11-23 y 2026-11-11 (abajo).

**Lo anterior (2026-11-23):**
- Paquetes de El Vaso Maíz vigentes desde el 23-nov (6 paquetes, Paletas, Mini Hotcakes, elote de 30 a $1,600); los `vm_paquete_1..5` quedan retirados sin borrarse. Dirección buena: 3926.
- Mesa con 10 sillas Jardinera: **$250** (mesa sola $100). Tono de DiMa: de tú, "informal pero no tanto", cada cantidad con su palabra.
- **Acceso:** el push a `main` funciona desde Claude. El conector de Airtable de claude.ai entra a la base DiMa OS aunque el token local dé 403. El conector de Google Drive de claude.ai NO ve la carpeta: usar `herramientas-dima/drive.js`, `lecturas.js` y `bajar-fotos.js`.

**Lo anterior (2026-11-11):**

**Hecho el 2026-11-11** (detalle en `docs/decisiones.md`, entradas de esa fecha):
- Recibo (`api/_sheets.js`): los artículos salen de la descripción del evento (`Items_Detallados_Cotizacion` / `Servicios_Solicitados`), un renglón por línea; después los cambios y extras de mantel con precio, cargos y descuento. "Ambos" sigue por catálogo. Si no caben, se insertan renglones en la pestaña (metadato `dima_renglones_extra`) y el total y lo pagado bajan.
- Reembolsos: en 🔍 Cuadre → 💵 Reembolso (app y Telegram) pregunta "¿todo o cuánto?"; 🔁 Reembolsos tiene 🧾 Últimos pagos con ↩️ Deshacer (solo el último pago de cada persona).
- Mario: corregido a mano en Airtable (pago del 10-nov a $1,118.84; Resistol, Gasolina y Cable otra vez pendientes = $1,100). A él le llegó "ya quedas al corriente": avisarle.
- Calendario: Diana y Víctor también tienen "📋 Abrir ficha completa" (lleva a la ficha en 🗓️ Eventos del dashboard).
- Origen: todos los caminos nuevos lo guardan; los eventos del 2 al 5 de noviembre se quedan sin llenar (decisión de Víctor).
- Se revisó qué le llega a Ángela por Telegram (gerente VM + producción + coordinadora de staff + Brigada El Vaso Maíz). Sin cambios.

**Siguientes pasos, en orden:**
1. Víctor: mandar 🧾 Mandar recibo de EVT-715919 (debe traer las 6 cosas) y revisar que el total quede en su lugar la primera vez que salga un pedido largo (ej. EVT-732433, 13 líneas): la inserción de renglones no se probó contra la hoja real.
2. Avisarle a Mario que se le deben $1,100; probar un abono en Cuadre y ↩️ Deshacer en un caso real.
3. Preguntarle a Eden qué eventos capturó el 11-nov: en Airtable solo hay 2 suyos (EVT-933849, EVT-566367, del 10-nov) y ninguna comanda en borrador.
4. Pendientes visuales: emojis de `dinero.js`/`alertas.js` y de toasts; `manifest.json` aún con `#0c0b10`.
5. Lo que seguía del 2026-11-09: `/configurar` y `/reglas` (deben salir 4); probar `/entrenamiento` y `/desactivar`; Eden, Mario y Ángela prueban en el teléfono; en ~4 semanas decidir si DiMa es rentable.

**Decisiones pendientes de Víctor:**
- Recibo de eventos "Ambos": hoy sale por catálogo (la descripción mezcla los dos negocios). ¿Se reparte a mano o se deja así?
- CONVERSACIONES: 37 filas vacías (la última del 17-jul) y ningún código la usa; las pláticas van en `EVENTOS.Notas`. ¿Se deja o se vuelve a llenar?
- Recetas por producto, si se quiere que el aviso de compras diga kilos y litros.
- "(ayer)" en el resumen: la cuenta incluye todos los eventos pasados sin aclarar, no solo los de ayer. ¿Se deja o se cuenta solo ayer?
- `api/_dima-catalogo.js:111` aún dice "mesa cuadrada o redonda"; hoy manda la regla de sillas. ¿Se corrige el catálogo?
- Casa Isabella: confirmar mesa extra de fin de semana ($500) y tope de $4,500 para 70 a 80 personas, que no vienen en los flyers.

**Idea aprobada para después (2026-11-06):** decirle a DiMa "agrega tambor plateado, $250, tenemos 4" y que quede en una tabla PRODUCTOS de Airtable. Requiere pasar el catálogo a Airtable. Faltan tambores y figuras de coroplast de varias medidas.

**Pendientes viejos de Víctor:** precios en `INVENTARIO.Precio_Reposicion`; borrar en Google Calendar EVT-182088, EVT-750236, EVT-413125, EVT-581563; los 2 flyers de Casa Isabella leídos como "de la competencia" (borrar su descripción en Drive para que se relean); probar en teléfono `/daño`, cobro desde la ficha, foto de comanda y "Activar alertas".

**Reglas:** nunca poner en Airtable un Rol que producción no conozca todavía (incidente 2026-11-03). No agregar renglones a mano en la pestaña de un recibo: DiMa escribiría el total en la fila vieja.

**Acceso:** Vercel por CLI (`vercel ls`, `vercel env ls`, `vercel logs`, `vercel curl --deployment <url>`). Claude no puede `vercel env add` ni redesplegar producción: comando para `!` de Víctor. Google: cuenta de servicio `dima-calendar-sheets@dima-os-513103.iam.gserviceaccount.com`, llave local en Downloads (nunca al repo). Herramientas locales fuera del repo en `Proyectos\herramientas-dima`. El token de `keys\airtable dima os.txt` da 403 en esta base. Git en esta máquina: commit y merge con `-c user.name=virn31 -c user.email=virn31@gmail.com`. En las sesiones en la nube Airtable se usa por el conector (MCP), sin token.
