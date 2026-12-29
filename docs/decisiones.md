# Decisiones del proyecto DiMa OS

Una entrada por decisión. Formato: fecha, decisión, por qué, alternativa descartada.

---

## 2026-10-27 — La app nueva es solo interna

**Decisión:** la app es para el equipo (brigadas, Diana, Víctor). Los clientes siguen pidiendo por la landing y por WhatsApp. *(Actualizada abajo: WhatsApp se eliminó.)*
**Por qué:** es donde está el dolor operativo (alertas, estatus, cobros). El cliente ya tiene un canal que funciona.
**Descartado:** app de clientes (catálogo + cotizador) y hacer ambas a la vez. Se puede retomar después.

## 2026-10-27 — Distribución como PWA

**Decisión:** PWA instalable desde el navegador, sin tiendas.
**Por qué:** ya existe y está instalada en los teléfonos de las brigadas, se actualiza sola con cada deploy y no cuesta cuentas de desarrollador (Apple ~$99 USD/año, Google $25 USD).
**Descartado:** app nativa con Expo/React Native. Su ventaja real es el push confiable en iPhone; se cubre con Fase 3.

## 2026-10-27 — La app unificada vive en `/brigadas/`

**Decisión:** evolucionar la PWA actual en vez de crear `/app/`.
**Por qué:** cambiar scope o `start_url` rompe las instalaciones existentes.
**Descartado:** ruta nueva con redirección. Implica que cada brigada reinstale.

## 2026-10-27 — Seguridad antes de funciones nuevas

**Decisión:** Fase 0 (sesión con token firmado, validación en los POST, escape de fórmulas, CORS restringido) va primero.
**Por qué:** `POST /api/brigada-estatus` hoy no valida nada y dispara WhatsApp masivo; agregar más alertas sobre eso amplía el riesgo.

## 2026-10-27 — Alertas de cliente difícil y semáforo Rojo

**Decisión:** dos alertas nuevas hacia Diana y Víctor (originalmente por WhatsApp; ahora por correo y dashboard): una manual desde la app de brigadas y una automática cuando el semáforo pase a Rojo, sin importar si es antes, durante o después del evento.
**Contexto:** evento en El Vaso Maíz con una invitada que no contrató, prepotente con el equipo; los muchachos cedieron un cobro de manteles por presión. Regla acordada: la brigada nunca cede ni cancela un cobro en el momento, escala a Diana.

## CERRADA (ya no aplica) — ¿A qué evento responde Diana cuando hay varias alertas pendientes?

Sin WhatsApp, Diana responde desde el dashboard sobre la tarjeta de cada evento, así que el folio siempre es explícito. Se conserva el texto original:

Cuando Diana contesta por WhatsApp, DiMa reenvía su instrucción a la brigada que reportó. Si hay dos eventos con alerta activa a la vez:
- **(a)** Diana menciona el folio en su respuesta cuando hay más de una pendiente. Más seguro.
- **(b)** Se asume la alerta más reciente. Más simple, riesgoso si coinciden dos eventos el mismo día.

Recomendación: (a), con una excepción: si solo hay una alerta pendiente no se pide folio. **Víctor debe elegir antes de la Fase 2.**

## 2026-10-27 — Se elimina WhatsApp; pedidos solo por la landing

**Decisión:** quitar todo lo de WhatsApp/Twilio (bot DiMa en `api/whatsapp.js`, alertas, balance, CTAs `wa.me`). Los clientes piden con un formulario en la landing (`api/pedido.js`) que crea el EVENTO con `Autorizacion_Diana` = Pendiente; Diana pone monto y checklist y autoriza o rechaza desde el dashboard.
**Avisos:** por correo (Gmail ya conectado, destinatarios en `EMAILS_EQUIPO`) y dentro de las apps: pedidos y balance en el dashboard, emergencias y alertas de seguridad de otras brigadas en la app de brigadas.
**Por qué:** el número propio de WhatsApp seguía atorado (Twilio error 22300, sandbox), la landing mandaba a los clientes al número personal de Diana, y las plantillas aprobadas complicaban cada aviso nuevo.
**Se pierde:** el estimado automático con IA (Diana cotiza a mano), el aviso instantáneo al celular (el correo es menos inmediato; las brigadas solo ven alertas ajenas al abrir o refrescar la app, lo cubre Fase 3) y el mensaje automático al cliente en alertas de seguridad (la app se lo muestra a la brigada para que llame).
**Descartado:** formulario + estimado con IA (se puede agregar después sin cambiar el flujo) y Web Push inmediato (más trabajo; queda en Fase 3).

## 2026-10-27 — DiMa vuelve como chat en la landing; app con roles y PIN

**Decisión:** el botón de la landing dice "Haz aquí tu cotización" y abre un chat con DiMa (`api/dima-chat.js`). DiMa platica, da un estimado con el catálogo y registra el pedido con `Monto_Estimado_IA`; Diana lo confirma en el dashboard (opción a). La app del equipo pide usuario + PIN (tabla COLABORADORES) y muestra la vista según el rol: Admin, Líder de brigada, Asistente y Encargada de evento (El Vaso Maíz, asignada por evento en `EVENTOS.Encargada`). Se distribuye como APK (TWA de la PWA), porque todo el equipo usa Android.
**Por qué:** Víctor quiere la experiencia de DiMa sin depender de WhatsApp, y que cada colaborador vea solo lo que le corresponde. La sesión firmada cierra los hallazgos de seguridad de la Fase 0.
**Detalles:** modelo `claude-opus-5-5` con esfuerzo bajo (chat corto) y respaldo automático ante rechazos; el historial vive en el navegador y se limita a 40 mensajes; los datos de pago ya no están en el prompt. Admin usa `dashboard.html` con la misma sesión. El formulario queda como respaldo si el chat falla.
**Descartado:** app nativa (el APK de la PWA cubre Android y se actualiza solo con cada deploy); login solo con PIN (con usuario + PIN cuesta mucho más adivinar un acceso); guardar la conversación en el servidor (más costo y complejidad; se guarda en `Notas` al registrar el pedido).

## 2026-10-27 — DiMa con Sonnet 5.5, chat acotado y emergencias con push

**Decisión:** el chat usa `claude-sonnet-5-5` (esfuerzo bajo) en vez de Opus 5.5. La plática se acota con cortesía: desde el mensaje 14 del cliente DiMa recibe la instrucción de ir cerrando (repaso, datos, registrar); pasado el 20 se despide y ofrece el formulario; además, freno por IP (2 s entre mensajes, 40 cada 30 min). Las emergencias y alertas de seguridad llegan como notificación push con sonido y vibración aunque la app esté cerrada, y suenan/vibran también con la app abierta.
**Por qué:** pedido de Víctor: bajar costo del chat público sin cortar feo al cliente, y que una emergencia no dependa de que alguien abra la app o el correo.
**Descartado:** límite duro sin aviso (corta al cliente a media cotización); captcha desde el inicio (fricción para clientes reales; queda como opción si hay abuso); límite por IP en Airtable (una escritura por mensaje, más lento y caro).

## 2026-10-27 — Bot de Telegram para el equipo

**Decisión:** bot interno de Telegram (no para clientes). Cada colaborador lo vincula por chat privado con su usuario y PIN de la app; el bot respeta el rol. Emergencias y alertas de seguridad a todo el equipo (menos quien reporta); pedidos nuevos, cambios de pedido y balance solo a Admin. Consultas por comando (`/hoy`, `/eventos`, `/alertas`, `/pedidos`). Las acciones (checklist, estatus) siguen en la app.
**Por qué:** pedido de Víctor; Telegram es gratis, no requiere aprobación de plantillas como WhatsApp y es un canal más para que una emergencia no pase desapercibida.
**Descartado:** grupo de Telegram para todo el equipo (no respeta roles: un asistente vería pedidos y montos); responder con IA en lenguaje libre (más costo; se puede agregar después sobre los mismos comandos); hacer acciones desde Telegram (duplicaría la app y sus permisos).

## 2026-10-27 — Cobertura fuera de la ciudad e instrucciones para el equipo

**Contexto:** en una prueba, un cliente pidió un evento en San Pedro, Navolato y DiMa lo trató como si fuera en Culiacán.
**Decisión:** DiMa distingue la ciudad de Culiacán de todo lo demás (sindicaturas, Navolato, playas, otros municipios). Fuera de la ciudad no confirma cobertura ni inventa costo de traslado: avisa al cliente que Diana lo confirma y marca el pedido `Fuera_De_Ciudad`, que se resalta en el dashboard, el correo y Telegram. El formulario pregunta si el evento es dentro de la ciudad.
Nuevo campo `Instrucciones_Equipo` por evento: DiMa guarda lo que el cliente indique (horario, acceso, referencias) y Diana agrega o corrige desde el dashboard; al guardar se avisa por push y Telegram solo al equipo asignado. La brigada lo ve en la app y en `/hoy`.
**Descartado:** cálculo automático de distancia/costo de traslado (requiere mapas y tarifas que aún no existen; Diana lo decide caso por caso); chat libre entre Diana y la brigada (las instrucciones por evento cubren el caso sin otra herramienta).

## 2026-10-27 — Ubicación GPS en las alertas y confirmación a quien reporta

**Decisión:** emergencias y alertas de seguridad llevan el GPS del teléfono que reporta: link a Google Maps en Telegram, push y correo, y pin de ubicación en Telegram. Mientras la alerta siga activa y la app esté abierta, la ubicación se actualiza cada minuto (sin avisos nuevos) y el dashboard, la app y `/alertas` muestran la última. Quien reporta recibe en Telegram "✅ Tu alerta se envió" con a cuántos llegó.
**Por qué:** Víctor probó una emergencia y no la vio en su Telegram (el sistema no le avisa a quien reporta); además pidió la ubicación en tiempo real para poder ir a ayudar.
**Límite:** una app web no puede seguir mandando la ubicación con la pantalla apagada; el seguimiento continuo requiere la app abierta. La ubicación inicial siempre va si hay permiso.
**Descartado:** "ubicación en tiempo real" nativa de Telegram (la comparte la persona desde su Telegram, no la app); app nativa con GPS en segundo plano (otro proyecto completo).

## 2026-10-27 — DiMa: explicar eventos foráneos, venta cruzada y agregar a un pedido existente

**Contexto (prueba de Víctor):** DiMa no le explicó al cliente que un evento foráneo se valida, no ofreció mobiliario y decoración, y el cliente no tenía cómo agregar cosas a su pedido después.
**Decisión:**
- Foráneos: DiMa debe explicar, en el mismo mensaje en que se entera, que se validan (traslado del equipo ese día, distancia, costo de traslado) y repetirlo en el repaso. Además el servidor detecta nombres de lugares fuera de la ciudad en lo que escribe el cliente y le recuerda a DiMa explicarlo.
- Venta cruzada obligatoria, una vez y antes de pedir datos: Vaso Maíz ↔ mobiliario y decoración de Divanna.
- Cuadro "¿Ya tienes número de pedido?" en la landing: folio + teléfono abren el chat sobre ese pedido. Los cambios se guardan en el evento (Notas e Instrucciones_Equipo) y se avisa a Diana.
- Seguridad: el chat solo acepta cambios con folio firmado por el servidor (HMAC), o verificado con el teléfono del cliente; un folio inventado se ignora.
**Descartado:** reescribir el pedido automáticamente (servicios/monto) con lo que pide el cliente: Diana sigue confirmando cualquier cambio de cotización.

## 2026-10-27 — Diana responde al cliente a través de DiMa; preferencia de contacto

**Decisión:** en los foráneos DiMa pregunta si el cliente quiere esperar la respuesta en el chat o prefiere mensaje o llamada (`Preferencia_Contacto`, visible en dashboard, correo y Telegram). Diana escribe en el dashboard un "Mensaje para el cliente"; DiMa se lo entrega tal cual: si el cliente sigue con el chat abierto aparece solo (revisión cada 30 s sin costo de IA) y si regresa después con su número de pedido, DiMa se lo da al inicio. Se marca como entregado para no repetirlo.
**Por qué:** pedido de Víctor tras probar un foráneo: el cliente se quedaba sin saber si esperar, y Diana no tenía cómo contestarle por el mismo canal.
**Descartado:** mandar el mensaje al cliente por SMS o WhatsApp (se quitó WhatsApp y SMS cuesta y requiere proveedor; si el cliente prefiere mensaje o llamada, Diana lo contacta directo con el teléfono del pedido).

## 2026-10-27 — Aproximado de traslado para eventos foráneos

**Regla de Víctor:** se mide desde la salida de Culiacán; ~$10 por km, ida y vuelta, en dos ocasiones (llevar y regresar, recoger y regresar) => km x $10 x 4.
**Decisión:** herramienta `estimar_traslado` que DiMa usa solo cuando el cliente pregunta por el traslado. Geocodifica el destino y traza la ruta con OpenStreetMap (gratis, sin llave) y cuenta solo los km desde que la ruta sale del límite oficial de Culiacán Rosales. DiMa lo presenta como estimado y aclara que la cotización final la confirma el equipo de logística.
**Pendiente:** Víctor compara algunos destinos con Google. Prueba inicial: San Pedro 4 km (el límite oficial llega casi a Aguaruto), Navolato 19, Imala 21, Costa Rica 25, Altata 47, Eldorado 54.
**Descartado (por ahora):** Google Maps Distance Matrix (requiere llave y facturación; se puede cambiar después sin tocar el chat); que DiMa calcule distancias de memoria (poco confiable).

## 2026-10-27 — Límite de servicio: 35 km desde la salida de Culiacán

**Decisión (Víctor):** por ahora no se da servicio a más de 35 km, por seguridad del equipo y por costos. DiMa revisa la distancia en cuanto el evento es foráneo y, si pasa el límite, lo explica con amabilidad y no registra el pedido. El servidor lo vuelve a verificar al registrar (chat y formulario). La página lo dice en "Zona de cobertura".
**Detalle:** si el mapa no responde, el pedido se registra y logística valida la distancia (no se pierde un cliente por una falla técnica).

## 2026-10-28 — Precios: paquetes primero

**Contexto (prueba de Víctor):** para 100 personas con sillas Antonella, mantelería y cristalería DiMa sumó piezas sueltas ($5,700 de mesas/sillas + cristalería aparte) en lugar de usar el paquete de 50 personas Antonella ($5,400, que ya incluye mantel, plato, copa, servilletas, cubiertos y personalizados).
**Decisión:** cuando lo pedido coincide con un paquete, DiMa cotiza con paquetes completos y los combina (50 + 20) para llegar a los invitados; solo suma piezas sueltas para lo que el paquete no trae. Ejemplo en el prompt: 100 personas Antonella = 2 x $5,400 = $10,800 + extras.
**Abierto:** el catálogo dice que los paquetes son fijos "excepto diciembre"; falta que Víctor diga cómo se cotiza en diciembre.

## 2026-10-28 — Temporada alta de fin de año

**Decisión (Víctor):** una semana antes de Navidad y hasta entrando el año los precios suben 70% y no se manejan paquetes regulares; el aumento se justifica con sutileza por la demanda de trabajo.
**Cómo quedó:** del 18 de diciembre al 1 de enero según la fecha del evento (`api/_temporada.js`); aplica a Divanna y a El Vaso Maíz. DiMa cotiza por pieza x 1.7 y lo explica como "tarifa de temporada". Recordatorio automático si el cliente menciona fechas de temporada; pedidos marcados en Notas, correo, Telegram y dashboard.
**Confirmado:** sube todo, Divanna y El Vaso Maíz. Termina el 1 de enero inclusive. El traslado no sube: se mantiene km x $10 x 4. Las promociones de diciembre llegan en carpetas aparte.

## 2026-10-28 — Agenda e inventario, fase 1: hora y productos estructurados

**Contexto:** Víctor quiere saber en segundos si un evento se puede agendar: El Vaso Maíz depende del personal (6 equipos de 2, más eventuales: 8 a 12 personas por semana) y Divanna del mobiliario disponible. Hasta hoy EVENTOS solo tenía la fecha y lo pedido era texto libre.
**Datos de Víctor:** 3 a 4 minutos por pieza de El Vaso Maíz (ya con montaje); el mobiliario regresa a más tardar a la 1 pm del día siguiente; los manteles tardan 2 días más (lavado); proveedores aliados: ~10% menos que nuestro precio publicado, pedir con 48 h mínimo (ideal una semana); no hay caja chica.
**Decisión:**
- EVENTOS guarda `Hora_Inicio`, `Horas_Servicio` y `Productos` (JSON con claves del catálogo), más lo calculado: `Piezas_Vaso_Maiz`, `Personal_Requerido`, `Resumen_Capacidad`. DiMa pregunta la hora y manda los productos con clave; Diana los ajusta en el dashboard.
- Personal: piezas x 4 min / (horas x 60), redondeado hacia arriba, mínimo un equipo de 2. Se muestra también con 3 min ("3 a 4 personas").
- `INVENTARIO.Categoria` agrupa los artículos (todas las Tiffany, todos los manteles, etc.). Antonella grande y chica cuentan juntas: solo cambia el óvalo del respaldo y se mezclan de 10 en 10 por mesa.
- **Modelo, color y cantidad exactos (Víctor):** generalizar las copas es lo que causa confusión y atrasos. Copa globo y copa francesa son categorías distintas y, en todo lo que tiene más de un artículo en INVENTARIO (copas, manteles, platos base, Tiffany de fierro o plástico), Diana asigna en el dashboard los artículos exactos (`EVENTOS.Articulos`). El dashboard avisa lo que falta asignar ("🎨 Falta asignar modelo y color: 100 Copa") y la brigada ve en la app "📦 Cargar exacto". DiMa anota en la nota el modelo y color que eligió el cliente.
- Ocupación: el mobiliario de Divanna sale en una ruta de logística (2 o 3 pedidos por ruta), así que queda ocupado todo el día del evento y regresa a bodega a más tardar a la 1 pm del día siguiente; manteles y servilletas 48 h más de lavado desde que llegan a bodega; Casa Isabella solo las horas del evento (1 unidad en INVENTARIO). El equipo de El Vaso Maíz sale 30 min antes del evento.
**Por qué:** sin hora no hay choques que detectar y sin productos estructurados no se puede contar nada. Es la base de la fase 2 (semáforo de disponibilidad).
**Descartado:** tablas PRODUCTOS/COMPONENTES/EVENTO_ITEMS en Airtable. El catálogo vive en `api/_productos.js` igual que los precios (`_dima-catalogo.js`), y los productos del evento van en un campo JSON para que la disponibilidad de un rango de fechas salga de una sola consulta a Airtable.
**Confirmado por Víctor:** 1 pm del día siguiente; lavado de 48 h desde la recepción en bodega; El Vaso Maíz sale 30 min antes. Sin hora registrada se supone que el evento empieza a las 2 pm.
**Pendiente para fase 2:** las rutas de Divanna (cuántos pedidos caben en una ruta y por brigada) y el personal disponible por día.

## 2026-10-28 — Agenda, fase 2: semáforo de disponibilidad y respuesta en 12 h

**Decisión (Víctor):** automatizar la revisión de agenda para que Diana vea de inmediato si un pedido está en verde, y que DiMa le diga al cliente que ya están todos los datos y que se le confirma en un lapso no mayor a 12 horas.
**Cómo quedó:**
- Al registrar un pedido (chat o formulario) se calcula el semáforo contra los eventos autorizados que se traslapan y se guarda en `EVENTOS.Disponibilidad` y `Disponibilidad_Detalle`; va al inicio del aviso de Telegram y del correo, con la hora límite para confirmar al cliente. El dashboard lo recalcula en cada carga (cambia si Diana autoriza otro pedido) y muestra el plazo de 12 h o si ya se venció.
- Divanna: piezas por categoría y por artículo exacto contra INVENTARIO, con las ventanas de ocupación de la fase 1; Casa Isabella; más de 9 entregas el mismo día (3 brigadas x 3 pedidos por ruta) es amarillo.
- El Vaso Maíz: pico de personas y equipos ocupados en el horario del evento contra el cupo del día (`PERSONAL_DIA`, 12 si no hay renglón) y los 6 equipos.
- Rojo solo cuando no hay salida: Casa Isabella ocupada, faltan piezas y quedan menos de 48 h para pedirlas a un proveedor, o no queda ni un equipo de El Vaso Maíz.
**Decidido sin respuesta explícita (recomendación aceptada al pedir "vamos a hacerlo"):** cupo base 12 personas; solo los autorizados apartan (los pendientes se avisan como competencia); en rojo DiMa registra igual y Diana decide.
**Descartado:** que DiMa vea el semáforo y le diga algo distinto al cliente (puede equivocarse con datos incompletos y el cliente ya tiene una respuesta clara: 12 h); que los pendientes aparten inventario (un pedido que nunca se paga bloquearía fechas).
**Límite actual:** mientras falten conteos en INVENTARIO (cubiertos, servilletas, decoración), los paquetes salen en amarillo "sin conteo". Los eventos autorizados sin productos registrados también piden revisión a mano.

## 2026-10-28 — Staff de El Vaso Maíz por Telegram (`/staff`)

**Decisión (Víctor):** subequipos: las chicas que trabajan bajo la dirección de Ángela. Todo por Telegram: Ángela escribe `/staff`, elige el evento, elige cuántas y cuáles chicas, y a cada una le llega "Hola Isabella, Ángela te programó un evento … porfa confírmame si puedes acudir".
**Cómo quedó:** Rol nuevo "Staff" (solo Telegram; la app les responde 403) y campo `Coordinadora` en COLABORADORES; tabla STAFF_EVENTO con el estado de cada invitación (Invitada, Confirmó, No puede). Botones de Telegram (inline keyboard) para elegir y para contestar; la selección viaja en el propio botón, sin guardar estado. No se puede invitar a quien ya confirmó otro evento a la misma hora ni a quien no ha vinculado Telegram. Las chicas no ven montos ni datos de pago. El dashboard muestra por evento cuántas confirmaron de las que se necesitan.
**Requisito técnico:** el webhook tenía `allowed_updates: ["message"]`; los botones necesitan `callback_query`. Comando `/configurar` (Admin) lo vuelve a registrar con las variables de Vercel, sin pasos manuales.
**Descartado:** grupo de Telegram con todas las chicas (todas verían todo y no hay confirmación individual); que Ángela escriba los nombres a mano (errores de dedo; los botones evitan elegir a alguien ocupado).
**Permiso (Víctor):** `/staff` solo para Ángela, Diana y Víctor: Admin o la casilla `COLABORADORES.Coordina_Staff` (solo Ángela). La invitación pide confirmar para llegar antes (con la hora de salida) y preparar todo para el evento.
**Alta simplificada (Víctor):** `/staff` tiene dos botones: **Agregar** (nombre y teléfono) y **Asignar** (lista del personal agregado). Las chicas no llevan usuario, PIN ni código: el bot da un enlace personal firmado (HMAC con `SESSION_SECRET`) y con un toque en "Iniciar" queda vinculado su Telegram. Límite de Telegram: un bot no puede escribirle primero a nadie ni buscarlo por teléfono.
**Pendiente:** el reparto equitativo automático (sugerir a quién invitar según su carga) y la disponibilidad que cada chica marque por día, de la propuesta de logística.

## 2026-10-28 — Gerente de El Vaso Maíz, DiMa para el equipo, curso y mensajes directos

**Decisión (Víctor):** Ángela es la gerente de El Vaso Maíz; hay que darle su lugar, capacitarla por Telegram hasta que domine la plataforma, darle un canal exclusivo con DiMa desde su app y que pueda mandarles mensajes directos a Diana y Víctor.
**Cómo quedó (las cuatro opciones recomendadas):**
- Casilla `COLABORADORES.Gerente_Vaso_Maiz` (no un rol nuevo, para no tocar las listas de permisos de cada endpoint): ve y opera todos los eventos autorizados de El Vaso Maíz (negocio o piezas de El Vaso Maíz) aunque no se los asignen, y desde su app asigna brigada y encargada solo en esos eventos (se avisa a los Admin). Sin dashboard, precios ni pagos.
- DiMa interna (`api/_dima-equipo.js`): en la app ("💬 Pregúntale a DiMa", `POST /api/dima-chat` con `modo: "equipo"`, sin función nueva) y en Telegram (mensaje sin comando). Solo gerente y Admin. Conoce el manual de su rol y sus próximos eventos, sin montos; no hace cambios. Límite de 60 preguntas al día por persona (en memoria).
- `/curso`: 6 lecciones para la gerente (4 a 6 según el rol), cada una con práctica y pregunta de opción múltiple; avance en `COLABORADORES.Curso_Avance` y aviso a los Admin por lección. Admin ve el avance y le manda a cada quien su lección.
- `/mensaje`: ida y vuelta por el bot con "↩️ Responder"; el otro Admin recibe copia. El staff no lo usa (habla con su coordinadora).
**Descartado:** rol "Gerente" nuevo (había que agregarlo en cada `requerirSesion`); que la gerente entre al dashboard (tiene precios, pagos y datos de clientes); guardar la plática de DiMa en Airtable (costo y datos; en Telegram el contexto es el mensaje al que se contesta).

## 2026-10-29 — Encargado de producción de El Vaso Maíz

**Decisión (Víctor):** habrá un encargado de producción; la gerente lo designa y por Telegram le llega la lista de producción dos días antes ("verifica el inventario y repórtame las necesidades de insumos") y el mismo día ("confirma si tenemos todos los ingredientes").
**Cómo quedó (opciones elegidas por Víctor):** uno por evento (`EVENTOS.Encargado_Produccion`, se elige en "Asignar" de la app de la gerente); si tiene dos eventos el mismo día le llega un solo mensaje. Cron diario a las 8:00 de Culiacán (`api/produccion-diaria.js`). Las respuestas ("Tenemos todo" / "Reportar insumos" con texto) le llegan a la gerente con copia a Diana y Víctor y quedan en `Produccion_Respuesta`. Puede ser encargado: el staff de la gerente, las encargadas de evento o la gerente.
**Lista de producción:** los paquetes se desglosan con el catálogo real (`PRODUCTOS[].contenido` en `_productos.js`, igual a `_dima-catalogo.js`; si cambia un paquete hay que cambiar ambos). La "pieza suelta" sin desglose sale con su nota tal cual; sin nota, dice que se pregunte a la gerente (no se adivina). Sin montos.
**Descartado:** un encargado fijo para todos los eventos (Víctor prefirió por evento); un cron por cada aviso (el plan Hobby corre crons una vez al día, así que uno solo manda los dos tipos); una función nueva para las respuestas (van por el webhook de Telegram existente).
**Pendiente:** Diana no elige al encargado desde el dashboard (solo la gerente desde la app); confirmar que `CRON_SECRET` existe en Vercel (si no, el endpoint queda abierto, aunque no repite avisos).

## 2026-10-29 — La gerente invita staff desde la app

**Decisión (Víctor):** Ángela, además de asignar brigada, asigna staff desde su app. Caja "🧑‍🍳 Staff" en cada evento autorizado de El Vaso Maíz, con el mismo código que `/staff` (`estadosChicas` / `invitarChicas` en `_staff.js`). El alta de chicas nuevas sigue por `/staff` (necesita el enlace de Telegram). Sin función nueva (`invitar_staff` en `dashboard-eventos`).

## 2026-10-29 — Cambios de pedido visibles y avisados; regla de 24 horas

**Problema (prueba de Víctor):** un cliente cambió su pedido desde la página; llegó el Telegram a los Admin pero no sonó la app (no había push), el cambio solo quedaba al final de Notas (no se veía en el dashboard ni en la app, y `Servicios_Solicitados` seguía con lo viejo) y nadie del equipo se enteraba. Además, si guardar fallaba, DiMa igual decía "listo".
**Decisión (Víctor, opciones recomendadas):** al momento se avisa a Diana, Víctor y la gerente (si es de El Vaso Maíz) por app (push) y Telegram; el equipo del evento se entera cuando Diana confirma el cambio en el dashboard. Los cambios se piden con 24 h de anticipación: con menos, DiMa le dice al cliente que no se puede garantizar y lo pasa como URGENTE (no se rechaza).
**Cómo quedó:** `EVENTOS.Cambio_Cliente` (JSON con estado aplicado/pendiente/confirmado/descartado, lo de antes y lo nuevo). Pedido sin cotizar: se aplica directo. Pedido autorizado: pendiente → Confirmar (aplica servicios, hora, productos e indicaciones, borra Enterado, avisa al equipo con Confirmar y reenvía la producción si ya se había mandado) o Descartar (Diana se lo explica al cliente con "Mensaje para el cliente"). El monto nunca va a la app del equipo.
**Descartado:** avisar a todo el equipo en cuanto el cliente lo pide (podrían preparar algo no aprobado); rechazar los cambios con menos de 24 h (Víctor prefiere que la gerencia decida).
**Pendiente:** al confirmar no se recalculan los artículos exactos (`EVENTOS.Articulos`) ni el monto: Diana los ajusta a mano.

## 2026-10-29 — Diana tiene todas las funciones de la gerente

**Decisión (Víctor):** "Diana es la jefa de todo": todo lo que puede hacer Ángela lo puede hacer Diana. Como Admin ya asignaba brigada y encargada, recibía las respuestas de producción y los cambios de pedido; faltaban en su dashboard invitar staff por evento (antes solo por /staff), elegir al encargado de producción y "Pregúntale a DiMa" (antes solo en Telegram). Se agregaron con el mismo código que usa la app de la gerente; Diana ve a todo el staff, no solo al de una coordinadora.

## 2026-10-29 — Reporte financiero del día (fase 3)

**Decisión (Víctor):** cada brigada hace su reporte **al final del día** en la app: gastos con foto del ticket y si se pagaron con **dinero del negocio o propio** (el propio queda como reembolso pendiente), cobros recibidos (con comprobante), efectivo entregado a Diana e insumos usados o sobrantes. **Diana aprueba** cada reporte o pide aclaración; solo lo aprobado cuenta en el balance. Diana y Víctor ven todo; **Ángela ve la administración completa de El Vaso Maíz** (de un reporte con los dos negocios, solo lo suyo) y no aprueba.
**Cómo quedó:** tablas REPORTES_DIA y COBROS; GASTOS (que ya existía y estaba vacía) ganó Reporte, Pagado_Con, Reembolsado y Reportado_Por. Lo hacen el líder de brigada y la encargada (no el asistente). Se puede reportar hoy o ayer. Fotos reducidas en el teléfono y subidas con la API de contenido de Airtable. El balance semanal ahora separa gastos aprobados, cobros reales, efectivo entregado, reembolsos pendientes y lo que falta aprobar, y avisa si no pudo leer algo (antes un fallo daba $0 en silencio).
**Costo:** `api/finanzas.js` usa la última función del plan Hobby (12 de 12).
**Pendiente:** recordatorio automático en la noche a quien no haya enviado su reporte; los insumos son texto libre (no descuentan inventario).

## 2026-10-29 — Dashboard de Diana más claro, historial por empresa y temporadas con DiMa

**Decisión (Víctor):** el dashboard de Diana debe ser más amigable y claro: letra más grande, gastos en rojo y en negritas, saldo a favor en azul y en negritas, y una gráfica del balance con historial mensual de las dos empresas; si Diana le pide un balance a DiMa, que le diga las mejores temporadas de cada una.
**Cómo quedó:** letra del dashboard +12.5%; montos que salen en rojo (`--gasto`) y lo que entra en azul (`--favor`), en negritas; el balance semanal como tres cifras grandes (ingresos, gastos, saldo a favor/en contra). Gráfica "Cómo van las empresas, mes por mes" (`GET /api/finanzas?vista=historial`, solo Admin, sin función nueva): Divanna azul `#3987e5` y El Vaso Maíz naranja `#d95926` (validados para daltonismo), una sola escala, selector ingresos/gastos/utilidad/eventos/cobrado, detalle al pasar el mouse, tabla y los 3 mejores meses de cada empresa. DiMa (solo con Admin) recibe el historial y puede hablar de dinero; con menos de 12 meses dice que es lo que se ve hasta ahora, no una temporada que se repite.
**Definiciones:** "ingresos contratados" = monto de eventos autorizados por mes del evento (lo pactado, no lo cobrado); gastos = capturados a mano o de reportes aprobados; cobrado = cobros de reportes aprobados. Eventos sin negocio definido no se adivinan: se cuentan aparte.

## 2026-10-29 — Calendario del equipo y Google Calendar controlado por DiMa

**Decisión (Víctor):** terminar Google Calendar para que DiMa lo controle; que todos vean el calendario en su app y solo Diana, Ángela y Víctor lo modifiquen. Opciones elegidas: todos ven todo (sin montos); Ángela solo modifica El Vaso Maíz; se puede mover fecha y hora, cambiar horas de servicio, cancelar y bloquear días.
**Cómo quedó:** calendario mensual propio en la app y el dashboard (no un Google embebido: obligaría a hacer público el calendario o a dar cuenta de Google a cada brigada). Google es espejo de un solo sentido: lo crea/actualiza/borra la plataforma; lo que se edite en Google no regresa. Cancelar no borra el expediente. Días bloqueados respetados por DiMa y por el servidor (pedidos nuevos).
**Google:** la llave que estaba en Vercel no correspondía a la cuenta de servicio (invalid_grant: account not found) y el calendario no estaba compartido con ella. Se carga la del JSON `dima-os-513103-eb75c647cb3d.json` y `GOOGLE_CALENDAR_ID=divannaeventos@gmail.com`.
**Descartado:** sincronización de dos sentidos con Google (requiere webhooks y otra función de Vercel; ya son 12 de 12).

## 2026-10-29 — "Por cobrar" en el balance

**Decisión (Víctor):** el balance de la semana debe mostrar lo por cobrar, en verde oliva, antes del saldo a favor.
**Cálculo (evento por evento, eventos autorizados de la semana):** Pagado o Liquidado 100% = 0; si hay `Monto_Adeudado`, ese; si no, contratado menos cobros de reportes aprobados. Cancelados no cuentan. Se guarda en `BALANCES.Por_Cobrar` el lunes y el dashboard lo recalcula en vivo (si no puede, muestra el del lunes y lo dice).
**Límite conocido:** los anticipos pagados directo a Diana no están registrados como cobro; en esos eventos sale de más hasta marcarlo pagado o capturar el monto adeudado.

## 2026-10-29 — Cuadre del dinero por excepción

**Decisión (Víctor):** al final todo debe cuadrar y se debe detectar si algo no cuadra; solo Diana y Víctor lo ven; DiMa ayuda a analizar (contratado, abonado, pagado, gasto) y a ver dónde hay fuga y si se mete "dinero bueno al malo". **No un solo libro:** eso es lo que Diana hace hoy y por eso hay fugas (mucha carga). Mejor: cuando un evento cierra incompleto, preguntarle a Diana si le pagaron a ella o dónde quedó el dinero. Ella es la jefa y hace lo que quiera con el dinero, pero debe quedar dónde, cómo y cuándo.
**Cómo quedó (opciones elegidas):** pregunta al día siguiente del evento a las 8:00 (mismo cron de producción, sin función nueva), por Telegram con botones y en el dashboard ("🔍 Cuadre"); los lunes, el efectivo sin destino (depósito, gasto del negocio, retiro personal, sigue en caja). Sus respuestas se registran como cobro recibido por Diana, deuda, descuento o nota. El cuadre arranca el 2026-10-29 (antes no hay cobros registrados). DiMa (Admin) analiza fugas, eventos con pérdida y clientes que deben o cancelan; propone correcciones y las aplica Diana. "Por cobrar" ya descuenta lo pagado a Diana y los descuentos.

## 2026-10-29 — Rediseño visual del equipo (estilo Pulse)

**Decisión (Víctor):** solo apariencia, más amigable para el colaborador: negro puro, tarjetas flotantes, feed vertical, fichas con pestañas, carga animada y tipografía Inter, respetando los colores que ya tenemos y lo hecho para el dashboard de Diana. Sin redes sociales ni fotos de clientes.
**Cómo quedó:** `brigadas/tema.css` (lo cargan app y dashboard al final): fondo `#080707`, tarjetas `#1A1A1A`/`#222222` de 20 px con sombra, títulos `#F8F7F6` en Inter 800, secundarios `#B1A5A3`; esqueletos animados en lugar de "Cargando…"; tarjetas que entran suave y el pedido autorizado se desvanece. En la app, cada evento es una ficha con pestañas Resumen · Cargar (con contador) · Tareas (etapas); Retraso/Emergencia/Seguridad y "Enterado" quedan siempre fuera de las pestañas; el asistente abre en Cargar. Respeta `prefers-reduced-motion`.
**Descartado:** cambiar colores de datos (el rojo de acción #C82D32 chocaba con el de gastos); deslizar para aprobar (se mantiene el botón, más seguro con dinero).

## 2026-10-29 — Aviso de día lleno

**Decisión:** un día está lleno cuando ya no cabe un evento más del negocio: Divanna con 9 entregas autorizadas (3 brigadas x 3 pedidos por ruta, el mismo umbral que pone el semáforo en amarillo); El Vaso Maíz con 6 equipos ocupados o cuando el personal del día ya no alcanza para otro equipo de 2. Solo cuentan los eventos autorizados y no cancelados. Al llenarse (al autorizar, capturar a mano o mover un evento) se avisa por Telegram y push a Diana y Víctor, y a la gerente si es El Vaso Maíz; el calendario lo marca LLENO; DiMa deja de ofrecer ese día y el servidor no registra pedidos nuevos de ese negocio ahí. La captura manual sí lo permite, con advertencia.

**Por qué:** Víctor pidió saber cuándo ya no se pueden agregar más eventos; con bloqueos manuales dependía de que alguien se acordara.

**Descartado:** contar por turnos/horas (más exacto, pero hoy no se sabe cómo se reparten las brigadas en el día; es conservador a propósito) y bloquear también la captura manual (Diana es la jefa y a veces mete uno más con proveedor o personal extra).

## 2026-10-29 — Mensaje al cliente en día lleno y Casa Isabella apartada

**Decisión:** con día lleno DiMa dice "Lamentablemente esa fecha la tenemos llena y ya no podemos cubrir tu evento"; si lo que se pide es Casa Isabella y ya está apartada, "esa fecha ya no está disponible". En los dos casos el servidor ofrece hasta 3 fechas libres a una semana o menos. Casa Isabella se considera ocupada todo el día si hay un evento autorizado con el salón.

**Por qué:** lo pidió Víctor; antes DiMa no sabía si el salón estaba apartado y solo Diana lo veía en el semáforo después de recibir el pedido.

**Descartado:** revisar el salón por horas (podrían caber dos eventos de 5 h en un día, pero se deja conservador como el resto del día lleno). Se usa "tu" en vez de "su" porque DiMa le habla de tú al cliente.

## 2026-10-29 — Google Sheets de pedidos con las plantillas de Diana

**Decisión:** una hoja de Google por negocio, hecha con las plantillas Divanna_Pedidos y VasoMaiz_Pedidos. Por cada evento autorizado DiMa crea una pestaña de recibo (copia de la plantilla, nombre = folio EVT) y un renglón en la lista "Pedidos"; lo actualiza con cada cambio del evento. Solo se usa el folio EVT (se deja la numeración del recibo de papel). Sustituye el renglón que se agregaba en `GOOGLE_SHEET_ID`.

**Por qué:** lo pidió Víctor con las dos plantillas; así los recibos salen solos con los datos de la app.

**Descartado:** solo la lista (el recibo seguiría a mano), PDF (más trabajo y otra ruta; se puede descargar de Sheets), y numeración propia en Sheets o dos números (Víctor eligió solo el folio EVT). En "Ambos" no se reparte el total entre negocios: queda en blanco y Diana lo divide.

**Nota:** la plantilla de El Vaso Maíz restaba `B32-B33` (celdas vacías) en "Resto a pagar"; en las pestañas que crea DiMa se escribe `D32-D33`.

## 2026-10-29 — Recibo en PDF por Telegram y comandas en papel por foto

**Decisión:** (1) Cuando se registra un anticipo o un pago, DiMa actualiza la hoja del negocio y manda la pestaña del recibo en PDF por Telegram a Diana y Víctor (y a la gerente si es de El Vaso Maíz); ellos se la reenvían al cliente. (2) Diana puede seguir llenando comandas a mano: manda la foto al bot o la sube en "➕ Capturar evento"; DiMa la lee con visión, muestra lo leído y las dudas, y solo se guarda al confirmar. La foto queda en el evento. (3) En el chat DiMa pide también nombre completo, dirección exacta y modelo/color de cada producto para que la comanda salga completa.

**Por qué:** lo pidió Víctor: el recibo debe salir en cuanto hay anticipo y Diana necesita tiempo para dejar el papel.

**Descartado:** mandar el recibo directo al cliente (no hay WhatsApp ni canal al cliente; lo reenvía el equipo), imagen en vez de PDF (el PDF sale directo de Sheets, sin librerías), y guardar la comanda sin confirmar (la letra a mano se lee mal a veces; un error crea un evento falso).

## 2026-10-30 — Dinero del evento en la ficha de la app, daños y faltantes

**Decisión:** en la app del equipo cada evento se ve primero como una ficha corta (negocio, folio, lugar, hora, cliente y lo que falta por cobrar) y al tocarla se abre todo. Una pestaña "💰 Dinero" muestra contratado, daños y faltantes, descuento, pagado y lo que falta, con el nombre y teléfono del cliente. Desde ahí se registra el cobro (anticipo, abono o liquidación) y se anotan daños o faltantes, que se suman al total al momento con `INVENTARIO.Precio_Reposicion` (si el artículo no tiene precio, quien lo anota escribe el monto y queda marcado para que Diana lo revise). Lo ven líder, encargada y gerente; el asistente y el staff no. El cobro de la brigada entra a su reporte del día (Diana lo aprueba al recibir el dinero); el de Diana o Víctor queda como pago a Diana con recibo por Telegram. Los cargos se guardan en `EVENTOS.Cargos_Extra` (JSON) y `Cargos_Extra_Total`, que se suma a lo contratado en el cuadre y en el recibo. Cada cargo avisa a los Admin por Telegram; lo quita Diana o quien lo anotó.

**Por qué:** lo pidió Víctor: las brigadas entregan y cobran en efectivo en el momento, y deben poder marcar el pago y cobrar los daños sin llamar a Diana. Cambia la regla anterior de "la gerente sin precios ni pagos".

**Descartado:** que el encargado escriba siempre el monto del daño (cada quien cobraría distinto), que el cobro cuente directo sin pasar por el reporte del día (Diana perdería el control del efectivo) y que también lo vea el asistente.

## 2026-10-30 — Comanda por foto: forma de pago sin null

**Decisión:** `forma_anticipo` en la herramienta `datos_comanda` es una lista de texto con "No se sabe" en vez de `['string', 'null']` con `null` en el enum.

**Por qué:** la API de Claude rechaza ese esquema (error 400): la foto de la comanda fallaba siempre, en la app ("Error interno") y en Telegram. Hay una prueba que revisa que ningún enum lleve null.

## 2026-10-30 — Homepage nuevo inspirado en DuoFankaar

**Decisión:** titular editorial grande, cinta de fotos en dos filas, servicios numerados (mobiliario, snacks, Casa Isabella, DiMa), paquetes con precio "desde", galería real, preguntas frecuentes y botón flotante "Cotiza con DiMa" en el celular. Las fotos salen de `referencias/` recortadas sin texto ni teléfonos (`img/home/`, 19–77 KB cada una); no se usan los volantes con WhatsApp ni la foto con el nombre de un niño. Los botones de cada paquete abren el chat con la pregunta escrita (no se envía sola). El chat, "Agregar a mi pedido" y el formulario no cambian.

**Por qué:** lo pidió Víctor con la referencia https://www.awwwards.com/duofankaar/ y las observaciones de la revisión (galería vacía, sin botón de cotizar a la mano, sin precios, "3,000 eventos" repetido, tono defensivo, Casa Isabella ausente, sin preguntas frecuentes).

**Descartado:** GSAP u otra librería de animación (sin paso de compilación; bastan CSS e IntersectionObserver, y se respeta "reducir movimiento"), pantalla de carga (frena al cliente) y testimonios (no hay reales que mostrar).

## 2026-10-30 — Carpeta de Google Drive para que la página y DiMa estén al día

**Decisión:** Diana mantiene una carpeta de Google Drive (`GOOGLE_DRIVE_CARPETA`, compartida como Lector con la cuenta de servicio, Google Drive API activa en `dima-os-513103`). Sin formato especial: cada subcarpeta es un tema (se lee un nivel más adentro); los Documentos de Google los lee DiMa tal cual y, si contradicen el catálogo del código, manda Drive (precios, paquetes, temporadas, promociones con sus fechas); en las fotos el nombre del archivo es la descripción y DiMa las puede mostrar. Las fotos de una carpeta con "galeria" en el nombre reemplazan la galería fija de la página, y lo de una carpeta "promo..." (textos y fotos) sale en una sección Promociones que solo aparece si hay algo. Todo vive en `api/_drive.js`, se cachea 10 minutos y, si Drive falla, el chat sigue con el catálogo del código. Se sirve desde `dima-chat` por GET (`?contenido=1`, `?foto=<id>`) porque ya están las 12 funciones; la foto sale como miniatura de 1600 px (el original de un celular puede pasar el límite de 4.5 MB de respuesta) y solo si está en la carpeta.

**Por qué:** lo pidió Víctor: que Diana actualice paquetes, precios por temporada y promociones sin pedir un cambio de código.

**Descartado:** una Hoja de Google con columnas (Diana tendría que respetar un formato y la página tampoco ganaba mucho), Airtable (Diana ya usa Drive para sus fotos), hacer pública la carpeta para enlazar las fotos directo (se expone todo lo que suba) y que la temporada alta del código (`_temporada.js`) se lea de Drive (sigue fija; un documento de temporada en Drive solo lo lee DiMa).

## 2026-10-30 — Letreros genéricos, política de pago y depósito del mobiliario en la plática de DiMa

**Decisión:** el letrero que incluyen el aro, la mampara lisa, el shimmer y los paquetes es genérico según el evento (Happy Birthday, XV Años, Baby Shower…), sin el nombre del festejado. Si el cliente quiere el nombre, un personaje o un diseño de su tema, DiMa lo ofrece como mejora con cargo extra (mampara con lona personalizada o lona aparte). Los personalizados son diseños circulares sobre el porta plato. Los detalles del diseño los coordina con el cliente el encargado asignado; DiMa anota en la nota del producto lo que el cliente ya dijo. Política de pago, dicha en su momento y con naturalidad: anticipo (El Vaso Maíz $500; Divanna mínimo $500 para asegurar la fecha), el total se liquida al menos 24 h antes (en efectivo, en la oficina o con el encargado de la brigada) y, si lleva mobiliario de Divanna, un depósito en garantía estándar de $1,000 que se paga con la liquidación y se regresa al recoger si todo está completo; si el daño pasa del depósito se cobra la diferencia a precio de reposición (ejemplos solo si el cliente pregunta: silla desde $700, copa $100, mesa $2,500). En pedidos con mobiliario DiMa pregunta quién va a estar para entregarlo en la recolección (`responsable_recoleccion`, se guarda en `Instrucciones_Equipo`). Los montos viven en `HORAS_LIQUIDACION`, `ANTICIPO_DIVANNA` y `DEPOSITO_MOBILIARIO` (`api/_dima-catalogo.js`); en null, DiMa dice que la gerencia confirma el monto.

**Por qué:** lo pidió Víctor: DiMa prometía letreros con nombre, no explicaba las mamparas personalizadas y no decía la política de pago; además ya pasó que al recoger no había nadie que respondiera por el mobiliario.

**Descartado:** decir toda la política en un solo mensaje (suena a letra chiquita), cobrar el depósito en efectivo al montar (decisión de Víctor: va con la liquidación) y un campo nuevo en Airtable para quien recibe en la recolección (en las instrucciones ya lo ven la brigada y `/hoy`).

## 2026-10-30 — Daños: perdido al 100%, daño menor al 10%, y DiMa los calcula por Telegram

**Decisión:** lo roto, perdido o que ya no sirve se cobra al 100% del precio de reposición (`INVENTARIO.Precio_Reposicion`); el daño menor (mancha, rayón, se limpia o se repara) al 10%. La brigada puede anotarlo platicando con DiMa por Telegram (`/daño EVT-… qué pasó`): DiMa reconoce el evento y los artículos, el servidor hace la cuenta y muestra el desglose con ✅ Registrar / ❌ Cancelar. El borrador vive en `EVENTOS.Cargos_Extra` marcado `pendiente` (sin campos nuevos en Airtable) y no suma al total hasta confirmarse. En la app, 💰 Dinero pide "¿Qué pasó?" (completo o daño menor).

**Por qué:** lo pidió Víctor: "la brigada debe mandar un mensaje a DiMa, hacer el cálculo rápido y dar un monto". El 10% lo propuso Víctor; se aplicó solo al daño menor porque a todo daño cobraría $10 por una copa rota.

**Descartado:** que DiMa calcule el monto (el modelo puede equivocarse en cuentas; el servidor usa el precio de inventario), registrar sin confirmar (un artículo mal reconocido se cobraría al cliente) y una tabla nueva para los borradores (no se podía crear el campo desde aquí y el JSON ya existía).

## 2026-10-31 — Buenos días diario a Diana

**Decisión:** el cron de las 8:00 manda todos los días a los Admin con Telegram un saludo (escrito por DiMa, sin cifras) y un resumen con números del sistema: eventos de hoy y mañana (hora, folio, cliente, negocio, lo que falta), total por cobrar y si las cuentas cuadran. Si hay eventos que no cuadran, siguen las preguntas con botones como antes.

**Por qué:** Víctor esperaba que Diana recibiera un mensaje cada mañana; antes solo salía cuando algo no cuadraba y, sin pendientes, no le llegaba nada.

**Descartado:** dejarlo solo por excepción.

## 2026-10-31 — DiMa lee las imágenes de Drive

**Decisión:** cada imagen de la carpeta de Diana se lee una vez con Claude (visión): qué es y todo su texto (precios, piezas, fechas, condiciones). La lectura se guarda en la descripción del archivo en Drive con la marca `[Leído por DiMa · <md5>]`; si la imagen cambia (otro md5) se relee. Corre después de responder al cliente (`waitUntil`), 6 por vuelta. DiMa recibe la lectura como "Contiene:" de cada foto y manda sobre el catálogo, igual que un documento.

**Por qué:** Víctor: "DiMa debe poder leer las imágenes; no puede solo tirar fotos sin saber qué contienen". Diana sube flyers de WhatsApp con precios y nombres sin sentido; DiMa los mandaba sin saber qué decían y daba precios viejos.

**Descartado:** pedir a Diana que renombre o escriba documentos (no lo hace), leer en cada mensaje (lento y caro), guardar en Airtable (otra tabla; la descripción de Drive la ve y corrige Diana), cron diario (Hobby solo permite uno al día; tardaría hasta 24 h).

## 2026-11-01 — Precios de Casa Isabella: los de los flyers

**Decisión:** de lunes a jueves, 30 personas $1,800 (3 mesas y 30 sillas, sin mantel, salida máxima 10 pm, mesa extra $400). Viernes a domingo, 30 personas $3,000 y 50 personas $4,000, con mantel básico (mesa extra $500). Se mantiene el tope de $4,500 para 70 a 80 personas. Están en `api/_dima-catalogo.js` y en la tarjeta de la página.

**Por qué:** Víctor: "los precios buenos son los del flyer". Los flyers de Diana en Drive decían $1,800 / $3,000 / $4,000 y el catálogo $1,500 / $2,500. Como lo de Drive manda sobre el catálogo, DiMa y la página podían dar precios distintos.

**Descartado:** dejar solo el flyer en Drive (la página seguía diciendo "desde $1,500"). El tope de $4,500 y la mesa extra de $500 en fin de semana no vienen en los flyers: se conservaron del catálogo anterior (cuadran con 50 personas = $4,000) y quedan por confirmar.

## 2026-11-01 — Borrar eventos desde el dashboard (solo Diana y Víctor)

**Decisión:** botón "🗑️ Borrar evento" al final de cada ficha y de cada pedido por cotizar. Primero "Revisar qué se borra" (cobros y monto, staff, Google); para confirmar hay que escribir el folio. Lo quita de Google Calendar, marca Cancelado su renglón en la hoja de Google, borra sus cobros e invitaciones de staff y el evento. No avisa al equipo. Gastos, fotos de comanda y el cliente se quedan (Airtable solo les quita el vínculo).

**Por qué:** Víctor: "en este momento visualizo eventos que no deben de existir, debe todo estar limpio". Cancelar deja el expediente (sigue en el cuadre y en las listas); para pruebas y duplicados hacía falta quitarlos de verdad.

**Descartado:** borrar sin confirmar (un toque equivocado borra un evento real con su dinero); borrar también gastos (son dinero real gastado aunque el evento sobrara); dejarlo a la gerente (solo Admin).

## 2026-11-02 — Aviso cuando DiMa se queda sin saldo en Anthropic

**Decisión:** si la API de Claude contesta "credit balance is too low", el bot ya no dice "intenta de nuevo en un momento": explica que DiMa se quedó sin saldo y que ya se avisó. A Diana y Víctor (Admin) les llega un Telegram con qué deja de funcionar y dónde recargar, máximo uno por hora por instancia. Aplica en el bot (fotos, mensajes, botones), en "Leer comanda" de la app y en el chat de la página (ahí el cliente ve el mensaje de siempre con el formulario; solo se avisa al equipo). Helper `esSinSaldo` / `avisarSinSaldo` en `api/_telegram.js`.

**Por qué:** el 2-nov las fotos de comandas dejaron de leerse y el bot solo decía "intenta más tarde"; en los logs el motivo real era falta de saldo. Nadie se entera hasta que alguien se queja, y mientras tanto tampoco cotiza el chat de la página.

**Descartado:** guardar la hora del último aviso en Airtable (una escritura más por cada falla; el aviso por instancia basta); avisar también a la gerente (no maneja la cuenta). La solución de fondo es activar la recarga automática en console.anthropic.com.

## 2026-11-02 — Comanda por Telegram: se guarda sin la forma de pago del anticipo

**Decisión:** en Telegram el botón ✅ Guardar evento ya no espera la forma de pago del anticipo. Si la comanda no la dice, el evento se guarda sin registrar el cobro y el anticipo queda en las notas del evento ("falta registrarlo en la app con 💵 Registrar pago"); el recibo sale cuando se registre en la app. DiMa ya no pone la forma de pago en "dudas". En el formulario de la app se sigue pidiendo.

**Por qué:** Víctor: "me pregunta el anticipo como fue si deposito efectivo o transferencia, eso no importa en ese momento, eso se hace en la apk". Sin la forma solo salía Descartar y había que mandar una corrección (otra llamada a Claude) solo para eso.

**Descartado:** registrar el cobro con forma vacía (el cuadre separa efectivo de transferencia y quedaría un cobro sin clasificar).

## 2026-11-02 — Mantel: en la comanda va tipo y color, no la cantidad

**Decisión:** el espacio de "Mantel" de la comanda lleva el tipo (básico, lentejuela, corrugado) y el color; la cantidad sale de las mesas (uno por mesa). DiMa lo pregunta en el chat y lo lee en la foto, lo anota en la nota del producto de las mesas y el recibo lo muestra en el renglón de manteles. Si en la comanda solo hay un número, no se agrega "Mantel extra" y avisa que falta tipo y color; además un candado en `_comanda.js` le quita a "Mantel extra" lo que exceda los manteles escritos.

**Por qué:** un recibo salió con 20 manteles en vez de 10: en la comanda se escribió "10" en el espacio de Mantel y DiMa lo sumó como "Mantel extra" encima de las 10 mesas con mantel. Víctor: "en el área de mantel debe decir el tipo y color no el número de manteles".

**Descartado:** contar manteles aparte de las mesas (se duplican con las mesas y paquetes que ya los traen).

## 2026-11-02 — Comanda por foto: que no se caiga al abrir o mandar la foto

**Decisión:** en la app la foto se prepara por tres caminos (createImageBitmap → <img> → la foto tal cual si es JPG/PNG/WebP de menos de 3 MB) y se manda con límite de 70 s y un reintento si se cae la señal o el servidor da 5xx. Lo que falla en el teléfono se anota en los registros de Vercel (`accion: falla_foto`). En el servidor, Claude tiene un límite de 50 s (Vercel corta a los 60) y se reintenta si la falla es pasajera (529, 5xx, red); si no se puede leer, la app y Telegram reciben un mensaje claro y Diana y Víctor un aviso por Telegram (máx. uno por hora). Imágenes mandadas como archivo en formato que Claude no lee (HEIC) se rechazan con explicación.

**Por qué:** Víctor: "la apk me dice que no puede leer la foto… que se mantenga siempre funcional". En los registros no llegó ninguna foto al servidor: fallaba en el teléfono (Android 10) antes de mandarla, y el mensaje genérico no decía por qué.

**Descartado:** subir la foto original sin achicar (fotos de cámara pasan el límite de 4.5 MB de Vercel).

## 2026-11-02 — El Vaso Maíz: hasta 10 eventos por día; personalizados no son piezas

**Decisión:** el día de El Vaso Maíz se llena con 10 eventos (antes 6 equipos o el personal del día). Si el personal no alcanza, el semáforo sale 🟡 "sumar eventuales", ya no 🔴 ni bloquea el día. Nuevo producto `vm_personalizado` (diseño para el plato o vaso) sin piezas: no cuenta personal ni sale en la lista de producción. La lectura de comandas y el chat los registran así, y un candado en `_comanda.js` cambia a personalizado los "N personalizados" que Claude haya puesto como pieza suelta.

**Por qué:** EVT-004762 bloqueó el día pidiendo 11 personas: 155 personalizados se contaron como piezas a preparar (4 min c/u en 2 h). Víctor: "esos personalizados son los diseños para los platos… este evento lo hacen solo dos personas en 2 hrs". Diana: "es posible hacer hasta 10 eventos por día ya que podemos aumentar el staff".

**Descartado:** subir el cupo de personal del día (seguiría bloqueando por personas cuando el staff sí se puede aumentar). Divanna sigue en 9 entregas por día (3 brigadas x 3).

## 2026-11-02 — Divanna sin límite de entregas; inventario libre a las 12 del día siguiente o al recoger

**Decisión:** Divanna ya no tiene tope de entregas por día (antes 9: 3 brigadas x 3): el día nunca se llena por entregas y el semáforo ya no avisa por eso. Solo marca el inventario (amarillo/rojo como antes), sin bloquear. El mobiliario y los manteles quedan ocupados el día del evento hasta las 12 del día siguiente (antes 1 pm y los manteles 48 h más de lavado), y en cuanto la brigada marca la recolección (o el evento pasa a Cerrado) dejan de apartar. Casa Isabella sigue apartando el día.

**Por qué:** Víctor: "imagínate que solo pidan 1 o 2 mesas por pedido y tenemos más en bodega"; lo que falte se pide a proveedores aliados. "Si están rentadas para hoy, en teoría mañana a medio día ya están disponibles."

**Descartado:** subir el tope de entregas (seguiría bloqueando pedidos chicos). Mantener las 48 h de lavado de manteles (Víctor pidió reducir el bloqueo del almacén a 12 h; si el lavado lo necesita, se regresa con `HORAS_LAVADO_MANTEL` en `_productos.js`).

## 2026-11-02 — Manteles: 24 h de lavado

**Decisión:** los manteles quedan 24 h en lavado después de las 12 del día siguiente al evento (`HORAS_LAVADO_MANTEL = 24`). Ej.: evento el sábado → disponibles el lunes a las 12. Al marcar la recolección se liberan igual que el mobiliario.

**Por qué:** Víctor: "los manteles déjalos en 24 horas de lavado" (antes 48 h; en el cambio anterior quedaron en 0).

## 2026-11-02 — Producción y staff separados; etapas y SOS por Telegram (El Vaso Maíz)

**Decisión (Víctor):** Ángela separa por evento quién produce y quién va al evento. Elige en la app el **equipo de producción** (1, 2 o más según la carga) y a su **encargado**; una persona puede estar en producción y en el staff. Los colaboradores no usan la app: todo por Telegram. Solo el encargado tiene **🚀 Listo para staff**; al tocarlo, al staff confirmado le llegan los botones de las etapas que ya existían en la app (Salió del almacén, En camino, Llegó al lugar, Evento en curso, Evento terminado = Cerrado) y cualquiera de ellas las marca. Ángela solo lo ve en la app (sin avisos por Telegram de cada etapa). **🆘 SOS** abierto a todos los colaboradores en cualquier momento, con ubicación, y le llega a todos como la emergencia de la app.
**Cómo quedó:** `api/_etapas.js`; campos nuevos `EVENTOS.Equipo_Produccion` (vínculo múltiple a COLABORADORES) y `EVENTOS.Produccion_Lista` (fecha y hora). Las etapas se guardan en `Estatus_Logistico`, solo hacia adelante, con el mismo bloqueo de carga que la app. Quién puede estar en producción: las mismas opciones que el encargado (staff de la coordinadora, encargadas y la gerente). El SOS usa el teclado de Telegram con `request_location` (un toque + aceptar compartir); `/sos` ofrece mandarlo sin ubicación. El aviso de emergencia se movió a `api/_alertas.js` para que app y Telegram manden lo mismo.
**Descartado:** que solo un responsable del staff marque las etapas (Víctor: cualquiera); SOS sin ubicación por defecto (Víctor: con ubicación); avisar a Ángela por Telegram en cada etapa; nuevas opciones en `Estatus_Logistico` para "Listo para staff" (habría cambiado la app de las brigadas).
**Límite conocido:** el botón "Listo para staff" llega en la lista de producción del día (cron 8:00); si un evento empieza muy temprano y producción termina antes, el encargado tiene que esperar a ese mensaje. Cualquier ubicación que alguien mande al bot se toma como SOS. El resto del equipo de producción (que no es encargado) no recibe la lista de producción, solo su aviso.

## 2026-11-02 — Teléfono del cliente para todos y ✏️ Editar evento

**Decisión:** en la app todos los roles ven nombre, teléfono (toca para llamar) y correo del cliente de sus eventos (`api/_eventos.js`, `bloqueCliente`). Diana y Víctor (dashboard) y la gerente de El Vaso Maíz (solo eventos de El Vaso Maíz) tienen **✏️ Editar evento y cliente**: nombre, teléfono, correo, ubicación, fecha, invitados y fuera de la ciudad (`accion: 'editar'` en `api/dashboard-eventos.js`). Fecha o lugar nuevos se pasan a Google Calendar.

**Por qué:** Víctor: "cada encargado de brigada se contactará con el cliente de principio a fin"; los datos llegaban incompletos y no había cómo corregirlos a mano.

**Alternativa:** dejar el teléfono solo a quien cobra (`veDinero`). Ojo: nombre/teléfono/correo son del registro de CLIENTES; cambiarlos en un evento los cambia en todos los eventos de ese cliente.

## 2026-11-03 — ✏️ Editar también el pedido

- **Decisión:** el botón ✏️ (ahora "Editar evento, cliente y pedido") deja cambiar qué lleva el pedido (un artículo por línea) y, solo Diana y Víctor, el monto contratado (`Monto_Estimado_IA`). Ángela lo hace en la app, solo en eventos de El Vaso Maíz y sin monto. En un evento autorizado lo que lleva es también la lista de carga (`Checklist_Items`): se conservan las palomitas de los artículos que no cambiaron y, si está marcada la casilla "avisar al equipo" (viene marcada), se avisa igual que un cambio del cliente confirmado (Telegram con Confirmar, push, se borra "Enterado", se reenvía la producción). Google Calendar se actualiza.
- **Por qué:** Víctor lo pidió; antes solo se corregían los datos del cliente y del evento, y la hora y los productos.
- **Alternativa descartada:** formulario aparte de "pedido"; se prefirió el mismo ✏️ para no sumar otra caja.

## 2026-11-03 — Gerentes por negocio: Eden (Divanna) y Mario (Casa Isabella)

- **Decisión:** Eden es gerente de Divanna y Mario de Casa Isabella, con lo mismo que Ángela en El Vaso Maíz: ven todos los eventos autorizados de su negocio, asignan brigada y encargada, editan (sin monto), capturan en el calendario y por comanda, reciben avisos de cambios, día lleno y recibos, y platican con DiMa interna. Casa Isabella no es un negocio aparte: un evento "es de Casa Isabella" si lleva el salón (producto `dv_casa_isabella`, artículo asignado o el texto en lo que lleva). **Eden no ve los de Casa Isabella** (los lleva Mario). Dinero igual que Ángela: Eden revisa los reportes del día de Divanna; Mario no (los reportes no separan el salón), solo los cobros de sus eventos. El staff por Telegram y la producción siguen siendo solo de El Vaso Maíz. En "👷 Asignar" aparecen también los tres gerentes (para asignarse a sí mismos o entre ellos, p. ej. Eden pone a Mario a apoyar un evento de Divanna) y el gerente asignado ve y opera ese evento aunque no sea de su negocio. Mario también ve los eventos de la brigada a la que pertenezca.
- **Cómo se marca (Víctor lo pidió así):** con tres opciones nuevas del campo `COLABORADORES.Rol`: `Gerente El Vaso Maiz`, `Gerente Divanna`, `Gerente Casa Isabella`. Por dentro el gerente trabaja como "Lider de brigada" (reporte del día, su brigada, cobros) con su negocio en `colaborador.gerente` (`rolDe` / `gerenciaDe` en `api/_sesion.js`). La casilla vieja `Gerente_Vaso_Maiz` sigue valiendo para Ángela mientras no se le cambie el Rol.
- **Por qué:** Víctor lo pidió (2026-11-03): Eden lleva Divanna y Mario Casa Isabella, pero Mario sigue apoyando a Divanna como brigada.
- **Alternativa descartada:** que Eden viera también Casa Isabella (Víctor eligió separarlos); un campo aparte `Gerente_De` (primera versión del mismo día) o casillas sueltas por negocio; Víctor prefirió el Rol.

## 2026-11-03 — 💵 Cobrar en cada tarjeta y cierre automático al liquidar

- **Decisión:** cada evento trae en su tarjeta (sin abrir la ficha) una caja corta **💵 Cobrar**: forma de pago, "Liquidó todo · $X" o un abono. El cobro queda ligado al evento y entra al reporte del día; al guardar, la tarjeta se pliega. No sale si ya está pagado. Si con el cobro el cliente liquidó **y ya se recogió** (Checklist_Recoleccion o Estatus_Logistico Cerrado), el evento pasa a `Estado = Cerrado` (`cerrarSiTermino` en `api/_cargos.js`). Si liquida antes, se cierra solo al marcar la recolección.
- **Por qué:** Víctor lo pidió "muy simple" y que el evento se cierre al cobrar; eligió "cerrar si liquidó". Se exige la recolección porque `Cerrado` lo saca de la app de la brigada, producción, staff y semáforo: cerrar un anticipo liquidado antes del evento haría que nadie lo atendiera.
- **Alternativa descartada:** cerrar con cualquier cobro, o cerrar al liquidar sin esperar la recolección. Los pagos que Diana registra desde el dashboard no cierran solos (por ahora).

## 2026-11-04 — Columna Origen en EVENTOS (de dónde llega cada pedido)

- **Decisión:** `EVENTOS.Origen` (selección única: `Chat DiMa`, `Formulario`, `Manual`). La escriben `crearPedido` (`api/_pedidos.js`, chat o formulario) y la captura a mano del calendario y la comanda (`api/_calendario.js`) en un PATCH **aparte** con `typecast`, dentro de try/catch: si la columna no existe, el pedido se guarda igual. Los eventos sin Origen (de antes) se clasifican por el primer renglón de `Notas` (`origenDeEvento` en `api/_origen.js`, módulo sin dependencias para evitar requires circulares). El balance semanal agrega "eventos de la semana por origen" y "pedidos que entraron esta semana" (por `CREATED_TIME()`), con cuántos autorizó Diana y el monto.
- **Por qué:** Víctor quiere medir si DiMa es rentable (operación ~$900–1 300 MXN/mes contra >20 eventos de ~$1 900): hay que saber cuántos pedidos y cuánto dinero trae el chat. DiMa empezó el 2026-11-03.
- **Alternativa descartada:** escribir Origen en el mismo POST del evento (si la columna faltara, Airtable rechaza el pedido completo); contar solo por el texto de Notas (frágil si alguien edita Notas).

## 2026-11-06 — Origen por persona, selector de manteles, recibo al editar y descuento de decorador

- **Origen:** `EVENTOS.Origen` ahora dice quién creó el evento: `DiMa`, `Formulario` o el primer nombre de quien lo capturó en la app o por foto de comanda (`Diana`, `Eden`, `Mario`, `Ángela`, `Víctor`). Los valores viejos se leen con el nombre nuevo (`origenDeEvento`): `Chat DiMa` → `DiMa`, `Manual` → el nombre que está en Notas ("Evento capturado a mano por …"). `typecast` crea las opciones nuevas en Airtable. Por qué: Víctor quiere ver cuánto vende cada quien, no solo "Manual".
- **Manteles (precios de renta, en cualquier evento y lugar):** básico $60, corrugado $120, lentejuela $200. Cada mesa trae 1 básico incluido. Cambiarlo a especial cobra la diferencia (`dv_cambio_lentejuela` +$140, `dv_cambio_corrugado` +$60, con componentes `Mantel: -1` para que el inventario no cuente doble); los extras van a precio completo (`dv_mantel`, `dv_mantel_lentejuela`, `dv_mantel_corrugado`). Los paquetes respetan su precio aunque traigan lentejuela o corrugado. No se pueden cambiar más manteles de los que traen las mesas. Selector en `brigadas/manteles.js` (➕ Capturar evento y "Hora y productos" del dashboard). Lo de manteles se suma solo al monto: al capturar (monto escrito + manteles) y al cambiar productos de un evento (se suma o resta la diferencia). En los pedidos por cotizar Diana escribe el total; el selector solo le dice cuánto son. La comanda por foto resta los manteles del total del papel para no sumarlos dos veces.
- **Recibo:** se sigue sobrescribiendo la pestaña del folio (no hay versiones viejas, para no confundir). Lo nuevo: al editar un evento autorizado desde la web (✏️ Editar, "Hora y productos", mover fecha/hora) se rehace y se manda solo por Telegram. El recibo dice cuántos manteles van de cada tipo, los cambios y extras con su precio y el descuento de decorador.
- **Decorador:** `CLIENTES.Tipo_Cliente = "Decorador"` (la opción "Profesional" se renombra; mientras tanto también vale) → 10% sobre el total del evento, también en DiMa (al registrar el pedido le dice al cliente el total con descuento; en los cambios del chat también). Queda la marca "🏷️ Cliente decorador…" en Notas para el recibo y para que los cambios de manteles posteriores lleven el 10%. Si Diana escribe el monto a mano (✏️ Editar o al autorizar), ese es el final.
- **Alternativa descartada:** versiones del recibo (`EVT-123 v2`): Víctor prefirió que el viejo desaparezca. Columna nueva para el descuento: la marca en Notas evita crear campos en Airtable antes de publicar.

## 2026-11-06 — Se queda el formulario; aparte se guarda quién autorizó

- **Decisión:** el formulario de respaldo de la página se queda (se probó quitarlo y Víctor prefirió dejarlo). Sus pedidos conservan Origen `Formulario` (y los del chat, `DiMa`). Aparte, la columna nueva `EVENTOS.Autorizado_Por` (texto) guarda el primer nombre de quien autorizó en el dashboard; en los capturados a mano es quien los capturó. El balance semanal trae "Eventos de la semana por quién los autorizó" además de "por origen".
- **Por qué:** ver las dos cosas: de dónde llegan los clientes (DiMa, formulario, captura) y quién los cerró.
- **Seguro:** si la columna no existe todavía en Airtable, la autorización y la captura se guardan igual sin ese dato (se reintenta sin el campo). Los eventos autorizados antes salen como "Sin dato".

## 2026-11-06 — App sin precios de manteles; pedido sin dudas antes de guardar

- **Decisión:** el selector de manteles de la app y el dashboard ya no muestra precios (solo cuántos cambian, extras y color); los precios se calculan solos y salen desglosados en el recibo. Al leer una comanda (foto) o un pedido escrito (nuevo: `/comanda …` en Telegram y "📝 Llenar con el pedido escrito" en la app), DiMa hace "preguntas" por lo que falte (tipo y color del mantel, que el estilo escrito coincida con lo que se cobra, color de cerezos, temática de personalizados, colores de globos, números LED, sabores, "otro") y **no se puede guardar** hasta contestarlas (en Telegram encima del borrador; en la app en la caja "Preguntas de DiMa"). Además de lo que pregunte Claude, hay una revisión fija en código (`preguntasFijas` en `api/_comanda.js`) para manteles, cerezos y personalizados. Si la respuesta es "todavía no se sabe", la pregunta se quita y queda en notas como pendiente.
- **Por qué:** Víctor: "más simple siempre es mejor" en la app, y el negocio tiene muchas variables: el pedido debe quedar 100% claro para prepararlo.
- **Ajuste (mismo día):** el apartado se llama solo "🧺 Mantel": renglones con tipo (básico, lentejuela, corrugado), color libre y cantidad; al poner mesas aparece solo el básico con la cantidad de mesas. Por dentro (`repartir` en `brigadas/manteles.js`) los especiales usan primero los básicos incluidos (cambio) y lo que sobra es extra; el total cobrado es el mismo en cualquier orden.

## 2026-11-07 — Cierre, reembolsos, cuadre, recibos y dashboard en ventanas (rama `cierre-cuadre-reembolsos`)
- **Cierre:** un evento se cierra (Estado = Cerrado) cuando Estatus_Logistico = Cerrado y Cuadre_Estado ≠ "Por aclarar" (`tocaCerrar` en `api/_cargos.js`). Se aplica al tocar 🏁 Terminado (Telegram y app) y cuando Diana aclara el cuadre. "Debe" cierra y el saldo sigue en cobranza. Nunca se recorren eventos viejos para cerrarlos.
- **Reembolsos** (`api/_reembolsos.js`): GASTOS con Pagado_Con = Dinero propio y sin Reembolsado, excluye Pagado_Con = "Inversión personal", una fila por Reportado_Por. Cada pago crea un registro en PAGOS_REEMBOLSO ligado a los gastos pendientes; los gastos se marcan del más viejo al más nuevo cuando lo pagado los cubre; el sobrante queda a cuenta. Lo pagado en efectivo descuenta del efectivo sin destino.
- **Cuadre:** destinos del efectivo = Lo deposité, Gasto del negocio, Retiro personal, Gasto externo (remodelación) [MOVIMIENTOS_CAJA.Tipo = "Gasto externo"], Reembolso, Sigue en caja (+ Otro), iguales en Telegram y app. Botones por evento: Efectivo a Diana, Efectivo a la brigada, Transferencia, Otro monto, Sigue debiendo, Cortesía, Otro. Un botón viejo no repite lo contestado.
- **Recibos PDF:** nunca automáticos (ni al cobrar, aprobar reporte, anticipo o editar). El pago solo deja COBROS, Monto_Adeudado y Estatus_Pago = "Liquidado 100%" si ya no resta. El PDF sale con 🧾 Mandar recibo cuando el cliente lo pide, con "Pagado · fecha del último pago".
- **Gastos:** GASTOS.Tipo (Evento/General/Extra) se pregunta en la app y en `/gasto 350 concepto` (Admin) con botones.
- **Dashboard:** ventanas Inicio / Finanzas / Clientes / Eventos. Por cobrar, Pagos pendientes y la tabla de cobranza salen del mismo cálculo (eventos sin cliente en su propia fila). Margen "—" si no hay gastos. "En curso hoy" = eventos con fecha de hoy.

## 2026-10-28 — Entrenar a DiMa desde el dashboard

**Pedido de Víctor:** poder chatear con DiMa desde el dashboard para corregirla rápido, porque está dando información incorrecta.
**Cómo quedó:** panel "🧠 Entrenar a DiMa" (solo Admin). Diana o Víctor le escriben como cliente para probarla y la corrigen en el mismo chat; DiMa confirma lo que entendió y guarda la regla (`guardar_correccion`) en CORRECCIONES_DIMA. Las activas se agregan al final de sus instrucciones con prioridad sobre el catálogo y aplican de inmediato en el chat de la página. Lista de correcciones guardadas con botón "Quitar" (se desactivan, no se borran).
**Por qué así:** corregir sin esperar un cambio de código; queda registro de quién enseñó qué.
**Riesgo y cuidado:** muchas reglas acumuladas pueden contradecirse; las que sean permanentes (precios) conviene pasarlas a `_dima-catalogo.js` y quitarlas de la lista.
**Descartado:** que DiMa aprenda sola de las conversaciones con clientes (podría aprender errores del cliente); editar el prompt desde el dashboard en texto libre (fácil de romper).

## 2026-11-09 — /entrenamiento en Telegram, nota de colores y selector de manteles

**Pedido de Víctor:** entrenar a DiMa por Telegram con confirmación, nota de colores sin campos nuevos y manteles por tipo y color.
**Cómo quedó:** `/entrenamiento`, `/reglas` y `/desactivar N` solo para Admin, reconocido por su `Telegram_Chat_ID` (`api/_entrenamiento.js`). DiMa interpreta y pregunta "¿lo guardo?"; solo se escribe en CORRECCIONES_DIMA con ✅ o con "sí" contestado encima del borrador. Se rechazan indicaciones de identidad, cobro y datos de clientes también en el dashboard (`motivoRechazo`). La nota va en `EVENTOS.Instrucciones_Equipo` con el prefijo `PENDIENTE COLORES:` y se reemplaza por `COLORES DEFINIDOS:` (`api/_colores.js`). Corrugado y lentejuela dejan `PROVEEDOR EXTERNO:` y avisan al gerente de Divanna. En la app el básico se llama Liso (la clave interna sigue siendo `basico`) y solo ofrece los 16 colores.
**Por qué así:** el borrador viaja en el mensaje del bot porque las funciones serverless no guardan estado y no se quiso escribir nada antes del sí.
**Límite:** un "sí" suelto, sin contestar encima del borrador, no confirma: lo atiende la plática normal con DiMa.
**Descartado:** guardar el borrador en Airtable con Activa = false (sería escribir antes de confirmar); campos nuevos para los colores.

## 2026-11-09 — Gerentes, Eden sin Casa Isabella y compras de insumos de Ángela

**Pedido de Víctor:** Eden, Mario y Ángela ven todo su negocio; Eden sin Casa Isabella; Origen manual con el nombre de quien capturó; Ángela recibe por Telegram los insumos una semana y dos días antes.
**Cómo quedó:** el alcance por negocio no cambia. A Eden se le quita Casa Isabella en `alcanceDe`, `puedeOperarEvento` y el calendario (`ocultoParaGerente`), aunque le llegue por brigada o por Asignar. Origen ya guardaba el primer nombre. `avisosCompras` (`api/_produccion.js`, cron diario) avisa a la gerente de El Vaso Maíz a 7 y a 2 días, sin depender de que haya encargado; anota en `Produccion_Avisos` (`compras7:`/`compras2:`).
**Límite:** no hay recetas en el sistema: el aviso dice qué se va a producir (productos y piezas), no kilos de insumo.
**Descartado:** avisar solo el día exacto (un evento capturado a menos de una semana no recibiría aviso); una columna nueva para la bitácora.

## 2026-11-09 — La APK deja de mostrar los eventos pagados que ya pasaron

**Pedido de Víctor:** que un evento pagado ya no se vea en la pantalla de eventos de la APK. Eligió "pagado y ya pasado".
**Cómo quedó:** sale desde 2 días después de la fecha del evento (el mobiliario se recoge al día siguiente) si está liquidado por cobros o por `Estatus_Pago` (`Liquidado 100%` o `Pagado - …`). Con daños por cobrar, abonos o crédito de decorador se queda. Solo filtra la lista de `api/brigada-eventos.js`: no toca `Estado`, así que el dashboard, el cuadre, el calendario y Telegram siguen igual.
**Descartado:** ocultar al pagar (los clientes liquidan 24 h antes y la brigada no vería qué entregar); cerrar el evento (`Cerrado` también cambia cuadre y semáforo).

## 2026-11-10 — Marcar la carga sin repintar y tema sobrio de la app

**Pedido de Víctor:** que marcar un artículo en "Cargar" no saque a la brigada de donde va (repintaba la lista y regresaba el scroll arriba), y que la app se vea sobria y profesional sin tocar lógica ni datos.
**Cómo quedó:** `toggleCargaItem` marca al instante (contador "Cargar N/M" y aviso "Falta marcar todo" incluidos), ignora el doble toque mientras guarda y revierte con mensaje si falla; ya no llama `loadEventos()`. Tema: solo Inter con pesos 400 a 700; tres radios (`--radio-sm/md/lg`: 10/14/18 px); iconos de estado en SVG de trazo (`ICONOS`/`ico()` en `brigadas/index.html`) con su color de estado; colores de marca solo como acento (filete, texto, botón), nunca fondo de tarjeta; campos de 16 px y controles de 44 px; login sin degradado; `theme-color` `#080707`. `tema.css` sin `!important`: gana con `body` delante del selector.
**Efecto en el dashboard:** los `!important` tapaban colores de estado; ahora vuelven la franja de color de cada evento, el fondo rojo de emergencias y alertas, y las rayas de días bloqueados del calendario.
**Pendiente:** emojis que vienen de `dinero.js`/`alertas.js` y los de toasts y mensajes de texto (van con `textContent`; pasarlos a HTML sería tocar lógica). La barra del dashboard ya se salía de la pantalla en teléfono (estilo propio de `dashboard.html`).
**Descartado:** ganar especificidad con `:not(#id)` u otros trucos; repintar en silencio con `loadEventos(true)` (sigue repintando todo y pierde lo escrito en otras cajas).

## 2026-11-10 — Evento nuevo a los gerentes y cierre de eventos pasados con Diana

- **Evento nuevo → gerentes:** al autorizar un pedido (dashboard, solo la primera vez) o capturar un evento (calendario o comanda), Eden, Mario o Ángela reciben por Telegram y push "🆕 Evento nuevo" de su negocio, sin montos, menos quien lo hizo; Eden no recibe los de Casa Isabella (`avisarEventoNuevo` en `api/_calendario.js`). Por qué: a Eden no le llegaba nada; el aviso de pedido nuevo solo iba a los Admin y al autorizar solo se avisaba si el día se llenaba. Alternativa: avisar también los pedidos sin autorizar (se descartó: el gerente no los ve en su app hasta que Diana los autoriza).
- **Cierre de eventos pasados:** casi nadie marcaba Estado = Cerrado y los eventos que ya pasaron seguían en las vistas del equipo. En el cron de las 8:00 (`api/produccion-diaria.js` → `api/_cierre.js`) DiMa le pregunta **solo a Diana** por los autorizados de antes de hoy que siguen abiertos (hasta 20 botones, `ce:s:<evento>`, "Cerrar todos" `ce:t:<fecha>`, "Luego" `ce:n`). Al confirmar: Estado = Cerrado y deja de salir en app, Telegram, producción y staff. El cuadre no depende del Estado, así que lo que falte por cobrar sigue saliendo. Si no contesta, se le pregunta al día siguiente. Alternativa: ocultarlos solos por fecha (se descartó: Víctor pidió que Diana confirme).

## 2026-11-10 — Gastos fáciles para todo el equipo (foto del ticket)

- **Decisión:** cualquiera del equipo anota gastos aunque ese día no tenga eventos. **Telegram:** se manda la foto del ticket al bot; DiMa lee total, concepto y categoría (Claude con visión, herramienta `datos_ticket` strict, esfuerzo low) y lo guarda de una vez con la foto en el reporte del día, con dinero del negocio; abajo 👛 "Lo pagué yo" (`gt:p`, dinero propio → reembolso) y 🗑️ "Borrar" (`gt:x`). Si el pie trae el monto ("350 gasolina") no se llama a Claude. `/gasto 350 gasolina` para todos (Diana y Víctor siguen con su pregunta de tipo). Diana, Víctor y gerentes: una foto es gasto solo si el pie dice "gasto" o "ticket"; si no, sigue siendo comanda. Sin eventos ese día el reporte se manda solo a Diana; con eventos sale "📨 Enviar reporte a Diana". **App:** el 💰 también para el asistente (solo gastos: sin cobros ni efectivo); al elegir la foto, DiMa llena monto, concepto y categoría (`leer_ticket`); el tipo viene marcado (Evento si tuvo eventos, General si no). Módulo `api/_tickets.js`; caché `dima-brigadas-v39`.
- **Por qué:** Víctor pidió que para todos sea muy fácil subir gastos desde Telegram y la APK, aunque no haya eventos. Antes solo líder/encargada en la app (formulario largo) y `/gasto` solo para Admin.
- **Alternativas descartadas:** preguntar cada vez si fue dinero propio (un toque más en el 90% de los casos); guardar un borrador y confirmar (dos pasos); que toda foto de Diana se pregunte "¿comanda o gasto?" (cambiaba su flujo de comandas).

## 2026-11-10 — Negocio en gastos y cobros, y reportes por negocio

- **Decisión:** cada gasto y cobro confirma de qué negocio es: Divanna Eventos, Casa Isabella o El Vaso Maíz. Casa Isabella se guarda como `Negocio = Divanna Eventos` + casilla nueva `Casa_Isabella` (GASTOS y COBROS), para que siga sumando en Divanna donde el sistema solo conoce dos negocios. App: el gasto exige elegirlo; el cobro (reporte y ficha) lo trae marcado según el evento (con salón = Casa Isabella). Telegram: botones de negocio después de guardar el gasto; sin eventos ese día, el reporte se manda a Diana al elegirlo. Si el negocio no es el del reporte, el reporte pasa a "Ambos".
- **Reportes por negocio** (`api/_por-negocio.js`): ingresos contratados, gastos, utilidad (ingresos − gastos) y cobrado de cada negocio y el General. Un evento con el salón cuenta completo para Casa Isabella. Van en el balance semanal (lunes, solo lo aprobado), en el historial de Finanzas del dashboard (Casa Isabella como tercera línea `#199e70`, validada en oscuro, y tabla del mes por negocio con el General) y en el buenos días de las 8:00 (ayer y lo que va del mes, todo lo anotado aunque no esté aprobado).
- **Por qué:** Víctor quiere saber cuánto gasta y cuánto gana cada negocio, además del balance general.
- **Límite conocido:** lo anotado antes de hoy no tiene la casilla y cuenta en Divanna; los ingresos de eventos con salón sí se separan hacia atrás (se deducen del evento). Los eventos con salón y mobiliario no reparten el monto: todo es de Casa Isabella.
- **Alternativa descartada:** agregar "Casa Isabella" como tercera opción de `Negocio` (habría sacado esos montos de los totales de Divanna y de la vista de la gerencia).

## 2026-11-10 — Gasto a mano y foto del ticket después por Telegram

- **Decisión:** quien anota un gasto sin foto (app o `/gasto`) la sube después por Telegram: el gasto sin foto trae **📷 Agregar foto del ticket** (`gt:f:<gasto>`), y **`/ticket`** lista los gastos propios sin foto de los últimos 14 días (botón por gasto). El bot pide la foto con "responder" (`force_reply`, marca "📷 Foto para el gasto (<id>)"); la foto que llega respondiendo se adjunta a ese gasto (`adjuntarTicket`), sin crear otro ni llamar a Claude. Solo quien lo anotó; un gasto que ya tiene foto no se toca. Menú del bot: `/gasto` ya no dice "(Admin)" y se agrega `/ticket` (requiere `/configurar` una vez).
- **Por qué:** Víctor pidió poder anotar el gasto a mano y mandar la foto después.
- **Alternativa descartada:** pegar sola a un gasto sin foto cualquier foto que llegue (riesgo de ponerla en el gasto equivocado o de duplicar el gasto).

## 2026-11-10 — El líder de brigada modifica sus eventos desde el calendario

- **Decisión (respuestas de Víctor):** solo líderes de brigada, solo los eventos asignados a su brigada (`Brigada_Asignada`), con ficha completa (cliente y dinero, como ya la ven en la app). Pueden: mover fecha/hora/horas, cancelar (no se borra), editar datos y productos (cliente, lugar, fecha, invitados, lo que lleva; sin monto), mandar el recibo y bloquear días de Divanna (solo quitan los que bloquearon ellos, `Creado_Por`). No capturan eventos nuevos ni sincronizan Google. Asistentes y encargadas siguen solo viendo. En el calendario sus eventos traen "📋 Ver ficha completa" (abre la ficha de la app con ✏️ Editar). Los gerentes que son líderes de una brigada (Mario) también modifican los eventos que les asignan a esa brigada; Eden sigue sin Casa Isabella.
- **Avisos:** mover y cancelar hechos por alguien que no es Admin ahora avisan también a Diana y Víctor; una edición del líder les manda qué cambió.
- **Por qué:** Víctor pidió que las brigadas puedan hacer todas las modificaciones en el calendario con fichas completas.
- **Riesgo y cómo revertir:** un líder puede cancelar un evento de su brigada; queda en Notas quién y por qué, y Diana recibe el aviso. Revertir = quitar `esDeSuBrigada` de `puedeEditarEvento` y la lista `DEL_LIDER` en `api/dashboard-eventos.js`.

## 2026-11-10 — Calendario: ficha completa de los eventos propios para gerentes, y arreglo urgente

- **Decisión:** en el calendario todos ven todos los eventos, y cada quien abre "📋 Abrir ficha completa" (la misma ficha de su pantalla principal: dinero, cliente, ✏️ Editar, 👷 Asignar) en los suyos: Eden lo de Divanna (sin Casa Isabella), Mario Casa Isabella y lo que Eden le asigne (Encargada), Ángela El Vaso Maíz, el líder lo de su brigada. El gerente asignado en "👷 Asignar" a un evento de otro negocio también lo modifica.
- **Incidente:** la publicación `9179f6c` dejó un salto de línea dentro de un texto de `api/_instrucciones.js`; el bot de Telegram y el chat de la página (que lo cargan) no arrancaban. Las pruebas se cortaban antes de imprimir FALLA y se contó 0. Arreglo: el texto corregido y una prueba al inicio que compila todos los `.js` de `api/` y `brigadas/` y los `<script>` de las páginas. **Regla:** revisar que `npm test` termine (código de salida 0 y la última prueba impresa), no solo contar FALLA.

## 2026-11-10 — WhatsApp del cliente desde el WhatsApp de cada colaborador

- **Decisión:** junto al teléfono del cliente (tarjeta del calendario en los eventos propios y 👤 Cliente de la ficha completa) hay un enlace **💬 WhatsApp** (`https://wa.me/52…`) que abre el WhatsApp del teléfono de quien lo toca, en el chat con ese cliente. No pasa por DiMa ni por el número de Víctor.
- **Por qué no rompe "Sin WhatsApp ni Twilio":** el sistema no manda ni recibe nada por WhatsApp; es solo un enlace que abre la app del colaborador. Los avisos del sistema siguen por correo, push y Telegram.
- **Límite:** la vista previa de la tarjeta principal no lleva el enlace (toda la vista previa es un botón que abre la ficha).

## 2026-11-11 — El recibo trae todo lo de la descripción

- **Decisión:** los renglones de artículos del recibo (Sheets/PDF) salen de lo que lleva el evento tal como se escribió (`Items_Detallados_Cotizacion`, si no `Servicios_Solicitados`), un renglón por línea con su cantidad; después, con su precio, los cambios y extras de mantel, los cargos extra y el descuento de decorador. Sin descripción se sigue armando por catálogo (`EVENTOS.Productos`) como antes.
- **Por qué:** Víctor: "los recibos están incompletos". Solo salía lo que DiMa pudo pasar al catálogo: en EVT-732433 faltaban mampara, letrero LED, tapete y mesita de pastel; en EVT-453853 las copas y los colores.
- **Límite:** en "Ambos" sigue por catálogo (la descripción mezcla los dos negocios).
- **Renglones que faltan:** la plantilla tiene 11 renglones (Divanna) / 12 (El Vaso Maíz). Si no caben, se insertan renglones dentro del bloque de artículos (copian el formato; las sumas de la plantilla los abarcan) y el total, lo pagado y las notas bajan otro tanto. Cuántos se agregaron se guarda en los metadatos de la pestaña (`dima_renglones_extra`); nunca se quitan (si el pedido se achica quedan vacíos). Si se agregan renglones a mano en una pestaña, DiMa no lo sabe y escribiría el total en la fila vieja: no hacerlo.
- **Alternativa descartada:** comparar descripción y catálogo para agregar solo lo que falte (frágil con texto libre).

## 2026-11-11 — Abonos de reembolso, deshacer pago y ficha completa para Admin

- **Reembolsos:** en 🔍 Cuadre → 💵 Reembolso (app y Telegram), después de elegir a la persona se pregunta "¿todo o cuánto?" (Telegram: `cj:rt:<id>` = todo, `cj:ra:<id>` = abono escrito encima de "💵 Abono de reembolso"). En 🔁 Reembolsos ya existía el monto (vacío = todo). Nuevo **🧾 Últimos pagos** con **↩️ Deshacer** (`reembolso_deshacer`, `deshacerPago` en `_reembolsos.js`): solo el último pago de cada persona; borra el registro de PAGOS_REEMBOLSO, quita `Reembolsado` a los gastos que tenía ligados y marcados, y avisa a la persona por Telegram.
- **Por qué:** el 10-nov se registró a Mario como pagado completo ($2,218.84) cuando solo se le abonaron $1,118.84; se corrigió a mano en Airtable (pago a $1,118.84 y Resistol, Gasolina y Cable otra vez pendientes = $1,100).
- **Calendario:** Diana y Víctor también tienen "📋 Abrir ficha completa" (`propio` ya no excluye Admin); en el dashboard lleva a la ficha en 🗓️ Eventos.
- **Origen:** los eventos nuevos siempre lo llevan (chat, formulario, captura y comanda pasan por `_pedidos.js` o `capturarEvento`). A los viejos (2 al 5 de noviembre) no se les llena: Víctor decidió dejarlos así.
- **Alternativa descartada:** editar el monto de un pago ya registrado (más casos raros con lo que queda "a cuenta"); deshacer y volver a registrar es más claro.

## 2026-11-11 — 🚚 Logística en el calendario

- **Pedido de Víctor:** una pestaña de logística en el calendario de la app para los eventos que son entregas, visible para todos y editable solo por Ángela (El Vaso Maíz), Eden (Divanna), Diana y Víctor (todo).
- **Decisión:** entran todos los de Divanna y todos los de El Vaso Maíz (el staff va a domicilios y salones); Casa Isabella no (es un lugar fijo). Vista por día con entregas y recolecciones en una sola línea de tiempo, agrupable por vehículo, con avisos de vehículo faltante, hora sin confirmar y choque del mismo vehículo (< 90 min). El vehículo es el de cada brigada (ya está en `BRIGADAS.Vehiculo`), así que elegir vehículo = asignar la brigada. Campos nuevos en EVENTOS: `Entrega_Hora`, `Recoleccion_Fecha`, `Recoleccion_Hora`, `Logistica_Notas`, `Logistica_Bitacora`. Módulo `api/_logistica.js`, sin función serverless nueva (`vista=logistica` en `brigada-eventos`, `logistica_guardar` en `dashboard-eventos`). Caché `dima-brigadas-v48`.
- **Por qué:** Víctor lo pidió para coordinar los traslados; el mismo vehículo se usa para varios eventos el mismo día y hoy no había dónde ver ni la hora de llegada ni la recolección.
- **Alternativa descartada:** un campo de vehículo aparte de la brigada (se duplicaría con `BRIGADAS.Vehiculo`); un campo `Tipo_Servicio` para marcar "entregas" (Víctor: son todos los de Divanna y El Vaso Maíz menos Casa Isabella).
- **Revertir:** `git revert` del commit; los campos nuevos de Airtable quedan vacíos y no los usa nada más.

## 2026-11-11 — Tarjeta "Quién te atenderá" al cerrar el pedido (excepción a "DiMa no nombra a nadie")

- **Pedido de Víctor:** que el cierre diga quién se va a comunicar (Divanna → Eden, Casa Isabella → Mario, El Vaso Maíz → Ángela) y, si lleva decoración o entrega, que la brigada también puede marcarle. Que sea elegante y profesional, porque hay muchos fraudes.
- **Decisión (respuestas de Víctor):** excepción a la regla de no nombrar al equipo, solo en esta tarjeta: primer nombre y puesto, **sin teléfonos**. Mixto: los dos gerentes, cualquiera cobra el anticipo. Sale **siempre**: chat, formulario y correo de cotización confirmada. Con el salón la lleva el gerente de Casa Isabella aunque tenga decoración (Eden no ve Casa Isabella). Línea contra fraude: "quien te llame sabrá tu número de pedido; si no lo sabe, no le des datos ni hagas depósitos". Por eso el equipo debe decir su nombre y el EVT al llamar (manual y `/instrucciones`).
- **Cómo:** `api/_contacto.js` (nombres de COLABORADORES por Rol de gerente); el texto es fijo del servidor, no lo escribe Claude. Va como `contacto` aparte del texto y no regresa a DiMa en el historial.
- **Alternativa descartada:** nombre y teléfono del gerente con "Guardar contacto" (Víctor: teléfonos privados); meter los nombres en el texto de DiMa (DiMa los repetiría en la plática).

## 2026-11-11 — Seguridad de la página donde el cliente cotiza

- **Pedido de Víctor:** que no nos hackeen la página pública (la app ya la considera segura). Aprobó los 6 puntos.
- **Hallazgos y decisión:** (1) folios `EVT-` con los últimos 6 dígitos del reloj: se repiten cada ~17 min y el cambio de un cliente podía caer en el evento de otro → al azar y revisando que no exista (`folioNuevo`). (2) "¿Ya tienes número de pedido?" se podía probar a fuerza con el teléfono de otra persona y DiMa le daba dirección y fecha del evento → 5 fallos por teléfono / 10 por conexión en 1 h bloquean y avisan a los Admin. (3) límites del chat solo en memoria y formulario sin límite (gasto de saldo de Claude, pedidos basura) → topes diarios en Airtable (`api/_limites.js`, LIMITES_WEB). (4) el navegador podía inventar lo que "dijo" DiMa (precios, descuentos) → cada respuesta va firmada y se rechazan historiales editados. (5) cabeceras de seguridad en `vercel.json`. (6) Nodemailer 6 con fallas conocidas → 10.5 (pide Node 20: `engines` a `>=20`).
- **Por qué topes holgados:** en Culiacán muchos teléfonos salen con la misma IP de la compañía; por eso por conexión hay margen y el tope fuerte es por teléfono.
- **Efecto al publicar:** quien tenga el chat abierto en ese momento debe tocar "Nueva" (sus mensajes viejos no traen firma).
- **Alternativa descartada:** Turnstile (anti-robot) por ahora: requiere cuenta y llave de Cloudflare; queda para después. Vercel KV/Upstash para los contadores: otro servicio y otra llave; Airtable ya está.
- **Pendiente de Víctor:** límite de gasto mensual en la consola de Anthropic.
- **Modo medición del chat (Víctor, mismo día):** los topes del chat no se activan todavía: Víctor quiere medir ~2 meses el tráfico real antes de fijarlos y de poner el límite de gasto en Anthropic, para no dejar a DiMa sin créditos. El chat cuenta por día (mensajes, conversaciones, por conexión) sin bloquear y el buenos días trae la línea "🌐 DiMa ayer". Lo demás (folios, bloqueo de "¿Ya tienes número de pedido?", 3 pedidos por teléfono, firma, cabeceras, Nodemailer) sí queda activo: no gasta créditos. Revisar a mediados de enero 2027 y activar con `CONFIG.bloquearChat = true`.


## 2026-11-11 — Homepage: ajustes chicos de la visual

- **Pedido de Víctor:** revisar la visual de la página donde cotiza el cliente y empezar por los cambios chicos.
- **Cambios:** Casa Isabella en "Lo que hacemos" ya trae foto (la alberca) en vez de un recuadro con texto; si la carpeta de Galería de Drive tiene fotos del salón, el portarretrato las rota encima. El botón flotante "Cotiza con DiMa" se esconde mientras haya otro botón de cotizar a la vista (ya no tapa "Cotizar este paquete") y el pie deja espacio abajo. La música solo suena con su botón (antes arrancaba con el primer toque en cualquier parte). La cifra "2 marcas" cambió a "1 chat · para cotizar mobiliario, decoración y snacks juntos". El logo del pie usa el mismo logo ligero del encabezado (64 KB en vez de 788 KB).
- **Pendiente:** foto en la primera pantalla y página más corta en el teléfono (con las skills de diseño); reseñas reales de clientes (Víctor las consigue).

## 2026-11-15 — Paternidad junto al folio

- **Pedido de Víctor:** en las fichas ver quién hizo cada evento junto al folio (Diana, Eden, DiMa, Ángela…), captado solo según quién estaba conectado. Todos lo ven, y también quién lo autorizó.
- **Decisión:** se muestra `EVT-###### · <origen> · ✓ <quién autorizó>` en la ficha de la APK, el dashboard (eventos y pedidos por cotizar), las tarjetas del calendario y 🚚 Logística. Sale de `EVENTOS.Origen` y `EVENTOS.Autorizado_Por`, que ya se guardaban solos desde el 2026-11-06 (`paternidad()` en `api/_origen.js`). Si lo capturó y autorizó la misma persona sale una vez; sin autorizar no sale el ✓; eventos viejos se leen de sus notas o no muestran nada. Caché `dima-brigadas-v49`.
- **Alternativa descartada:** un campo nuevo de "autor": ya existía `Origen`.

## 2026-11-15 — DiMa sabe cuántos eventos hizo cada quien

- **Pedido de Víctor:** poder preguntarle a DiMa cuántos eventos hizo cada quien.
- **Decisión:** solo a Diana y Víctor (Admin), DiMa interna recibe "QUIÉN HACE LOS EVENTOS" (`paternidadParaDima` en `api/_dima-equipo.js`): por mes de creación del evento (cuándo se vendió o capturó, no la fecha de la fiesta), últimos 6 meses, quién los hizo con su monto contratado (autorizados), quién los autorizó, pendientes por origen y cancelados. Sale de `Origen`/`Autorizado_Por` (y de las notas en los eventos viejos, `paternidad()`).
- **Datos:** el 2026-11-15 se llenó `Origen` y `Autorizado_Por` = Diana en 82 eventos viejos (capturados por Diana o subidos por Víctor desde sus comandas); EVT-226468 (DiMa) quedó autorizado por Diana; EVT-631147 y EVT-357523 (Eden) se dejaron como estaban, por decisión de Víctor.

## 2026-11-18 — El recibo no sale con un anticipo de comanda sin registrar

- **Decisión:** `enviarRecibo` (`_sheets.js`) no manda el PDF si `EVENTOS.Notas` dice "Anticipo según la comanda: $X (falta registrarlo…" y el evento no tiene cobros: devuelve el error "regístralo con 💵 Registrar pago". Al guardar una comanda por Telegram sin forma de pago, a Diana y Víctor les sale ahí mismo "💵 Registrar el anticipo" (`cd:pm:<evento>`, el mismo "✍️ Otro monto" del cuadre: escriben "300 efectivo").
- **Por qué:** EVT-854491 se capturó por foto de comanda; el anticipo quedó solo en Notas y el recibo le llegó al cliente con Pagado $0. El cliente avisó del error.
- **Alternativa descartada:** registrar el anticipo solo con lo que leyó DiMa (la forma de pago y a veces el monto salen mal de la foto: en EVT-854491 leyó $1,000 y Víctor dice que fueron $300).


## 2026-11-23 — El Vaso Maíz: paquetes nuevos (flyers de Drive)

- **Pedido de Víctor:** revisar los 3 flyers que Diana subió a Drive / Paquetes, Vaso Maíz. Vigentes desde el 23-nov-2026.
- **Cambios:** 6 paquetes (65/80/95/110/120/140 pz: $1,895/$2,450/$2,900/$3,390/$3,650/$4,350); el antiguo Paquete 5 (130 pz, $3,900) pasa a llamarse **Paquete Paletas**; Mini Hotcakes (70 = $2,250; 50 + 50 fresas = $3,600); elote forrado de 30 = $1,600. Paquetes 1 y 2 traen 1.5 h de servicio y los demás 2 h. Sabritas Preparadas, Raspados y Maruchan no cambian.
- **Lista anterior:** las claves `vm_paquete_1..5` no se borran: quedan con `retirado: true` y la etiqueta "lista anterior", para que los pedidos que ya las traen conserven su comanda y su conteo de personal. DiMa y la comanda solo ven `CLAVES_VIGENTES`; los paquetes nuevos son `vm_paq_1..6`, `vm_paquete_paletas`, `vm_hotcakes_70` y `vm_hotcakes_fresas`.
- **Dirección:** la buena es **3926** (Víctor). Dos flyers dicen 2993 por error: el catálogo le dice a DiMa que dé siempre la 3926. Diana tiene que corregir esos flyers.
- **Topping repetido:** "Serpiente" y "Serpentina" son lo mismo (Víctor); en el catálogo queda solo "serpentina".
- **Fotos:** las que manda DiMa (`paquetes/`) se reemplazaron por los 3 flyers nuevos.

## 2026-11-27 — Varias brigadas en un evento

- **Decisión:** en 👷 Asignar (dashboard y app de gerentes) las brigadas son casillas: un evento puede llevar varias (`EVENTOS.Brigada_Asignada` ya era vínculo múltiple en Airtable). Se avisa a los de todas; cada líder ve y modifica el evento; el calendario, Google, el cuadre y el dashboard muestran "Brigada A + Brigada B". `asignar` acepta `brigadaIds` (y `brigadaId` sigue valiendo).
- **Logística:** con varias brigadas se muestran todos los vehículos y el vehículo no se cambia ahí (el servidor lo rechaza): se cambia en 👷 Asignar, para no borrar las otras brigadas sin querer.
- **Por qué:** lo pidió Víctor: hay eventos grandes que necesitan varias brigadas.
- **Alternativa descartada:** una brigada principal y "apoyos" aparte (otra columna y más reglas).

## 2026-11-28 — Al editar el pedido, lo escrito manda

**Decisión:** al guardar ✏️ Editar con otro texto en lo que lleva, los productos del catálogo (`EVENTOS.Productos`, resumen "🪑 Divanna: ...", inventario) se vuelven a leer de ese texto con el lector de comandas (máx. 25 s); el monto no cambia. Si la lectura falla, se guarda el texto y se avisa para revisar 🗓️ Hora y productos. Candado nuevo en la comanda (`sinRepetirPaquete`): no se repite lo que ya trae un paquete y sin la palabra "túnel" no hay túnel. EVT-463812 se corrigió a mano en Airtable (solo `dv_paquete_xv`).
**Por qué:** Diana corregía el texto pero la tarjeta seguía mostrando lo que leyó la comanda (2 arcos, 2 marcos y un túnel que no cotizó); de 11 eventos editados a mano, 4 tenían el resumen distinto a lo escrito.
**Descartado:** borrar los productos al editar (se pierde el conteo de inventario) o pedirle a Diana editar en dos lugares.

## 2026-11-28 — Comandas de Diana por Telegram: tal cual

**Decisión:** en las comandas que Diana manda al bot (foto, texto o corrección encima del borrador) DiMa copia los renglones exactamente como ella los escribió. En Divanna solo pasan al catálogo mesas, sillas, platos, copas, vasos, servilletas, cubiertos, personalizados y Casa Isabella; la decoración, los paquetes, los manteles extra o cambios y lo que ella nombre a su manera se quedan solo en el texto (candado `CLAVES_TAL_CUAL` en `aCaptura`). Lo que no se entienda, DiMa lo pregunta. La tarjeta del dashboard de esos eventos muestra sus renglones (`resumenTalCual`). Al editar uno de esos eventos se vuelve a leer en el mismo modo.
**Por qué:** Diana (vía Víctor): "ella le pone nombre a las cosas y se entiende; no intentes modificar cómo lo escribió". EVT-526052: "Marco cuadrado con flor cerezos blancos" salió como túnel de luces.
**Ampliado el mismo día (Víctor):** también "Leer comanda" de la app y todo evento capturado a mano (Notas empiezan con "Evento capturado a mano").
**Descartado:** agregar más claves al catálogo para cada nombre de Diana. **No cambia:** la DiMa de la página (pedidos de clientes).

## 2026-11-28 — Anticipo de comanda por Telegram con un toque

**Decisión:** al guardar una comanda por Telegram cuyo papel no dice cómo se pagó el anticipo, el bot pregunta con botones 💵 Efectivo / 🏦 Transferencia / 🏧 Depósito (`cd:ae|at|ad`) y lo registra con el monto leído del papel (mismo cobro que el cuadre: pago a Diana). Si fue otro monto, ✍️ como antes. La nota "falta registrarlo" pasa a "registrado", así un botón tocado dos veces no cobra doble.
**Por qué:** Diana tenía que ir a la app a 💵 Registrar pago después de cada comanda (Víctor).
**Descartado:** registrar el anticipo sin preguntar la forma (el cuadre la necesita).

## 2026-11-29 — Paquete Ramen y menú nuevo de El Vaso Maíz

- **Decisión:** se agrega el Paquete Ramen (50 piezas, $2,750; clave `vm_ramen`, 3 toppings a elegir) al catálogo de DiMa, a la comanda y a las fotos de paquetes (`paquetes/vasomaiz-paquete-ramen.jpg`). Del menú nuevo "Paquetes y Antojitos": el Maruchan de 30 ($1,050) solo se vende como complemento de otro paquete, y los raspados se eligen 5 de 8 sabores (se listan). Se cambia la foto `vasomaiz-paletas-raspados-maruchan-elote.jpg` por la nueva. En la página: "Paquetes de 65 a 140 piezas", etiqueta Ramen y "de hora y media a 2 horas de servicio".
- **Por qué:** Diana subió los dos flyers a Drive / Paquetes, Vaso Maíz el 29-nov.
- **Alternativa descartada:** vender el ramen por pieza (el flyer solo trae el de 50).

## 2026-12-03 — Calendario con vista de día, mes y año

**Decisión:** el calendario (dashboard y app) tiene selector Día / Mes / Año. El año muestra los 12 meses con los días de evento pintados por negocio y los bloqueados tachados; solo conteos (`/api/brigada-eventos?vista=calendario&anio=YYYY`), sin clientes ni montos.
**Por qué:** Víctor lo pidió para ver la carga de trabajo de un vistazo.
**Descartado:** una vista de semana (no se pidió).

## 2026-12-03 — "Abrir ficha completa" ya no dice "puede que se haya cerrado"

**Decisión:** si el evento no está en la lista de Eventos (recién capturado, la lista se repinta cada 30 s), se recarga y se busca otra vez; si aun así no está, se dice la causa real.
**Por qué:** con EVT-211007 dijo "puede que ya se haya cerrado" y estaba abierto.

## 2026-12-03 — Admin sin finanzas (Gabriela)

**Decisión:** casilla `COLABORADORES.Sin_Finanzas`. Ese Admin ve todo el dashboard, pero por Telegram no recibe lo de dinero (buenos días con cuadre, caja de los lunes, balance semanal, cargos y daños, reportes del día). Sí recibe los recibos (ella los reenvía) y los avisos de gerente de los dos negocios (evento nuevo, compras de insumos, proveedor externo, cambios de pedido sin montos, cambios de fecha y cancelaciones). Los avisos de dinero se marcan con `enviarTelegramEquipo({ finanzas: true })`.
**Por qué:** Víctor: "los mensajes de finanzas solo a Diana y a mí"; a Gabriela le llegan los del día como a Ángela y Eden.
**Descartado:** darle otro rol (perdería el dashboard completo) o filtrar por nombre en el código.

## 2026-12-03 — Buscador en Eventos y 🧾 Mandar recibo en la ficha

**Decisión:** en 🗓️ Eventos, caja para buscar por nombre del cliente, número de evento o teléfono (sin acentos; filtra pedidos y eventos ya pintados; los cerrados no salen). El botón 🧾 Mandar recibo también está en la ficha (💰 Dinero) para los Admin, no solo en el calendario.
**Por qué:** Víctor lo pidió; Gabriela no encontraba el botón de recibo.

## 2026-12-03 — Zonas Norte/Sur para logística
- **Decisión:** Culiacán se divide en 2 zonas por los ríos Tamazula y Culiacán (arriba = Norte, abajo = Sur). Campo `EVENTOS.Zona`. Se deduce sola de la colonia (`api/_zonas.js`: colonias de OpenStreetMap + sectores del plano IMPLAN M-01 2010 + alias); si no se reconoce, el mapa (Nominatim) y si tampoco, queda "por definir" y se marca a mano en ✏️ Editar. DiMa pregunta norte/sur/oriente/poniente solo si el cliente no sabe la colonia.
- **Por qué:** organizar las salidas de entrega y recolección por lado de la ciudad (lo pidió Víctor).
- **Alternativa descartada:** 4 zonas (oriente/poniente) y una línea recta por avenida; los ríos son la barrera real para el tráfico.

## 2026-12-03 — Cambios de último momento por la brigada
- **Decisión:** cualquiera de la brigada del evento (líder o asistente) anota en la app, en texto libre, lo que el cliente cambió en el momento (mantel, copa, platos, cubiertos). Se aplica al instante: queda en `EVENTOS.Cambios_Ultima_Hora` (historial "fecha · quién: qué") y avisa por Telegram a Diana y Víctor ("💲 revisa si cambia el cobro"), al gerente y al equipo. El cobro lo decide Diana.
- **Por qué:** los clientes cambian a última hora y no se puede esperar confirmación.
- **Alternativa descartada:** elegir el artículo de la lista de inventario (más exacto para inventario, más lento en el evento); que Diana confirme antes de aplicar.

## 2026-12-28 — Inventario en la app y DiMa dice si alcanza

- **Decisión:** pestaña 📦 Inventario en el dashboard (solo Admin: Diana, Víctor y Gabriela) para ver, corregir y agregar artículos. DiMa interna (app y Telegram) consulta el inventario con la herramienta `revisar_inventario`: el servidor hace las cuentas con el semáforo de siempre y DiMa solo explica el veredicto. Cada cambio queda en el campo nuevo `INVENTARIO.Historial`; si alguien cambió la cantidad mientras tanto, no se pisa.
- **Por qué:** Víctor quiere que Gabriela controle el inventario y resuelva con DiMa si un evento se puede, sin entrar a Airtable (ahí están los PIN y el dinero).
- **Alternativa descartada:** darle acceso a Airtable (interfaz con plan de pago); que DiMa cambie cantidades por chat (un artículo mal entendido descuadra la agenda); borrar o renombrar desde la app (rompería lo ya asignado en eventos; se hace en Airtable).
- **Pruebas:** el reloj de `pruebas/api.test.js` queda fijo en 2026-12-03, porque varias pruebas traen fechas de diciembre y se cortaban al pasar esos días.

## 2026-12-28 — Rediseño visual de la app y modo claro/oscuro

- **Decisión:** se cambia solo lo visual de la app de brigadas y del dashboard; pantallas, textos y botones siguen en su lugar. La ficha del evento muestra la hora en grande y una serie de luces con las 4 etapas (Salida, Llegada, Montaje, Recolección). Botón de sol/luna para cambiar entre claro y oscuro: se guarda por teléfono y la primera vez abre en oscuro. Todo vive en `brigadas/tema.js` y `brigadas/tema.css`.
- **Por qué:** Víctor aprobó la propuesta en imágenes con la condición de no mover la estructura.
- **Los emojis se quedan en el código:** `tema.js` los pinta como iconos al mostrarlos, porque el manual, Telegram y las pruebas citan esos textos.
- **Alternativa descartada:** seguir el modo del teléfono en automático (la app cambiaría de aspecto sin que nadie lo pida); rehacer las pantallas (obligaría al equipo a reaprenderlas en temporada alta).
- **Publicación:** 2026-12-28, por petición de Víctor (el plan era esperar al 2 de enero): el equipo todavía no usa la app, solo Telegram. Para revertir basta con revertir el commit: no cambia datos.
