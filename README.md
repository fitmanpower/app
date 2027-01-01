# App FitManpower

App interna para gestionar el negocio de FitManpower. Primer módulo: **Marketing → Calendario de contenidos** (profile funnel de Instagram).

- Next.js (App Router) + Supabase (base de datos, inicio de sesión y tiempo real).
- Datos en el proyecto de Supabase **CRM coach**, en tablas propias con prefijo `mkt_` (no toca las tablas existentes). Todas con seguridad por filas: cada persona solo ve los datos de su empresa.

## Pantallas

| Ruta | Qué es |
| --- | --- |
| `/login` | Entrar o crear cuenta (email y contraseña) |
| `/marketing/contenido` | Calendario de contenidos: Hoy, Planificar, Resultados y Datos |
| `/salir` | Cerrar sesión |
| `/formularios` | Formularios propios (selección de personal, clientes, tests): editor, asistente de IA, respuestas con puntuación |
| `/f/<slug>` | Formulario público (sin iniciar sesión). `?prueba=1` con sesión de editor prueba el borrador |

## Acceso

Solo entran los emails invitados en la tabla `mkt_invitaciones`. Al iniciar sesión, la app une a la persona a su empresa con el rol de la invitación (`admin`, `editor` o `lector`). Para invitar a alguien:

```sql
insert into mkt_invitaciones (email, empresa_id, rol)
select 'persona@fitmanpower.com', id, 'editor' from mkt_empresas where nombre = 'FitManpower';
```

## Arrancar en local

```bash
cp .env.example .env.local
npm install
npm run dev
```

## Publicar (Vercel)

1. En [vercel.com/new](https://vercel.com/new) importa el repositorio `fitmanpower/app`.
2. Añade las dos variables de `.env.example` en *Environment Variables*.
3. Despliega. Después, en *Settings → Domains*, añade el subdominio (por ejemplo `app.fitmanpower.com`).
4. En Supabase → *Authentication → URL Configuration*, añade esa dirección en *Redirect URLs*.

## Base de datos

Las migraciones están en `supabase/migrations/`. Al fusionar en `main`, GitHub aplica solo las que faltan
(`.github/workflows/migraciones.yml` → `scripts/migrar.mjs`) y las apunta en el historial de Supabase. Las de
`supabase/migraciones-anteriores.txt` son anteriores a este sistema y no se ejecutan nunca.

- Un archivo por cambio, `AAAAMMDD_mkt_algo.sql`, con un nombre que no se haya usado antes.
- No edites una migración ya aplicada: no se vuelve a ejecutar. Crea otra.
- Si falla, la marca «Aplicar migraciones» del commit sale en rojo y no se sigue con las demás.
- Necesita el secreto `SUPABASE_ACCESS_TOKEN` en GitHub (*Settings → Secrets and variables → Actions*).

## Puesta en marcha (regla para funciones nuevas)
Todo lo que una función necesite conectar o configurar (claves, conexiones, datos del equipo, DNS…) se añade como paso en
`src/configuracion/pasos.ts`. La pantalla Configuración › Puesta en marcha comprueba cada paso con datos reales y el menú
muestra cuántos faltan.

## Puestos y permisos (Configuración › Usuarios › Puestos)
Cada persona hereda todo de su puesto (`mkt_puestos`): `apartados` (los que ve), `edita` (de esos, los que cambia), `funcion` (setter, closer o coach: en qué
listas sale y para qué es su WhatsApp) y `revisa` (le llegan las revisiones de llamadas). El nivel de `mkt_miembros.rol` se calcula solo. Los preconfigurados están
en `src/configuracion/permisos.ts`.

- En la web, `useMarketing().editor` dice si puede cambiar cosas en la pantalla en la que está; para algo de otro apartado, `edita("calendarios")`.
- En la base de datos, usa `mkt_edita(empresa_id, '{apartado}')` en las tablas y funciones nuevas. `mkt_es_miembro(empresa_id, true)` deja pasar a quien edita cualquier cosa.
- Un apartado nuevo se añade a `APARTADOS` con su grupo. No compares con la clave de un puesto (`"setter"`): mira su `funcion`.
- En las funciones de Supabase (`mkt-…`), `edita(req, empresa, ["apartado"])` de `_compartido/permisos.ts` pregunta lo mismo a `mkt_edita` con la sesión de quien llama (después de cambiarlo, `npm run copiar-permisos`). No mires `mkt_miembros.rol` más que para saber si es administrador.

## Formularios propios
Motor común (tipos, condiciones, recorrido, puntuación) en `src/formularios/motor.ts`. La función `mkt-formularios` lleva una copia:
después de cambiarlo, `npm run copiar-motor-formularios`. Tablas `mkt_frm_*` y bucket privado `mkt-formularios`
(migración `20261216_mkt_frm_formularios.sql`). Independiente de los formularios de las agendas (`mkt_formularios`).

## Lead magnets (/marketing/lead-magnets)
- **Qué es**: Carlos le escribe un encargo a Claude (página, PDF o presentación) o pega el enlace de un artefacto suyo, y la app lo publica en `/lm/<slug>`, guarda los datos de cada persona (`mkt_lm_visitas`, unida a su ficha del CRM) y le manda un email. Código en `src/marketing/leadmagnets`, migración `20270210_mkt_lm_nuevos.sql` (borra la versión anterior, de `20270201` y `20270202`). Las palabras clave del calendario siguen en `mkt_lead_magnets`.
- **Traer el artefacto**: la app no puede leerlo por su enlace. `mkt-lead-magnets?accion=traer` llama a una tarea programada de Claude (credencial `claude_tarea`), que lo lee y lo sube a `?accion=subir` con una clave que vale un día y solo para esa página. Sin conectar, la pantalla da el mensaje para pegárselo a Claude, o se pega el código.
- **Hacerlo desde la app**: la misma tarea recibe `encargoClaude` (`logica.ts`: encargo, casos con permiso, fotos y cómo recoger los datos) y sube la página. «Pedir un cambio» manda lo mismo sobre la página de ahora (GET a `?accion=subir`).
- **Dentro de Instagram, Facebook o TikTok**: su navegador no deja guardar archivos. Al dejar los datos se añade `?v=<visita>` a la dirección, y quien elige «Abrir en el navegador» llega con sus respuestas en `LM.guardado`.
- **Encender, apagar y editar**: el interruptor cambia `publicada`; apagado, `/lm/<slug>` dice que no está disponible y se conserva todo. «Editar» cambia el código a mano (`codigo.ts` pliega las fotos como `[[archivo-1]]` y las devuelve al guardar) o se lo pide a Claude. Cada cambio de `html` deja el de antes en `html_anterior` (`20270216`), para «Volver a la versión anterior».
- **Carpetas**: `mkt_lm_carpetas` (`20270214`), una por lead magnet y sin anidar. Borrar una deja los suyos sin carpeta.
- **Casos de éxito**: `mkt_lm_casos`. Solo se usan los `autorizado`; los que carga Grok por `mkt-api` entran siempre sin permiso y los confirma una persona.
- **CRM** (`20270210_mkt_lm_nuevos.sql`): cada lead crea o encuentra su ficha con `mkt_crm_persona`; quien lo pide lleva la etiqueta «Quiere que la contactemos». `mkt_crm_resumen` usa el lead magnet como origen solo si no hay otro. `LM.contacto({email, telefono, quiere_contacto, consentimiento, respuestas})` manda el contacto y las respuestas de una vez. Como mucho 30 leads a la hora por conexión.
- **Aislamiento**: la página corre en un iframe con `sandbox` sin `allow-same-origin`. Nunca quitarlo: la app guarda la sesión del equipo en el mismo dominio.
- **Qué recoge** (`publico/puente.ts`, se mete dentro de la página): campos de email, teléfono y nombre al pulsar un botón, lo que se elige o escribe en los demás campos y los botones pulsados. Un artefacto puede ser más preciso con `data-lm-pregunta` y `data-lm-valor` en los botones, `LM.lead({nombre, email, telefono, acepta})`, `LM.responder(clave, valor)` y `LM.guardado` (lo que contestó quien vuelve desde el enlace de su email) y `LM.prueba` (vista previa). `claude.use("downloads")` funciona igual que en Claude.
- **Email**: una vez por visita, una al día por dirección y página y 200 a la hora como mucho (`mkt_lm_lead`). Lo que escribe la gente pasa por `datoSeguro` antes de ir en un email.
- **Publicar**: fusionar, esperar a «Aplicar migraciones» y desplegar `mkt-lead-magnets` con `verify_jwt = false`. Tras cambiar `logica.ts` o los envíos, `npm run copiar-lead-magnets`.

## Recurrencia: lanzamientos (fechas y variables de un embudo)

En cada embudo, pestaña **🔁 Recurrencia** (`?ver=recurrencia`). Un lanzamiento es una fila de `mkt_embudo_ediciones` con `fechas` (clases en directo, grabadas u otras) y `variables`; las comunes a todos están en `mkt_embudos.variables`. El cálculo vive en SQL (`20270102_mkt_lanzamientos.sql` y `20270105_mkt_recurrencia.sql`):

- `mkt_lanz_vars(edición)` da todas las variables: `{{fecha_clase_1}}`, `{{dia_…}}`, `{{num_…}}` (14), `{{mes_…}}`, `{{corta_…}}` (14/01), `{{hora_…}}`, `{{enlace_…}}` (entrar), `{{evento_…}}` (añadir al calendario) y las propias. Gana la del lanzamiento; después, la del embudo.
- Se usan en comunidades (`mkt_com_campanas.edicion_id`; se copian a la campaña, y lo que allí tenga otro valor se respeta), secuencias de email (`mkt_em_secuencias.embudo_id`) y calendarios (`mkt_agendas.embudo_id`).
- Cada variable es 📌 igual en todos (`mkt_embudos.variables`) o 🔁 distinta en cada lanzamiento (`mkt_embudo_ediciones.variables`, con sus fechas escritas movidas). Las cambia `mkt_lanz_var`; los lanzamientos terminados conservan el valor que tenían.
- `<ConVariables>` (`src/marketing/vistas/embudos/Variables.tsx`) envuelve cualquier editor de texto y le pone la barra «🔤 Variables»: escribe donde está el cursor y deja crear y cambiar variables ahí mismo. Un campo con `data-sinvar` no la usa. Si se añade un sitio nuevo donde se escriben textos para leads, envolverlo con ella.
- Landings: `ajustes.embudo` y `ajustes.lanz` («capta» = el próximo; «clases» = el que ya ha empezado). La página publicada pide `mkt_lan_vars`, que solo devuelve las variables y fechas que usa, y se renueva cada minuto. La cuenta atrás tiene el modo «lanzamiento» (hasta una clase). Newsletters: `mkt_em_campanas.embudo_id`, con el próximo lanzamiento al enviarse.
- `mkt_lanz_mover` y `mkt_lanz_crear` mueven o copian todo. `mkt_fecha_mover` cambia las fechas escritas en un texto con el mismo formato.
- `/d/<código>/<clase>` lleva siempre a la clase que toca y `/d/<código>/<clase>/evento` la añade al calendario. Los directos se crean en StreamYard y la función `mkt-lanzamientos` los encuentra en YouTube por su hora.
- El cron `mkt-lanzamientos` (cada 10 min) busca los directos, crea los siguientes lanzamientos si está activado y avisa si faltan menos de 24 h y no hay directo.

## Emails masivos (Amazon SES)
Pantalla `/emails` (código en `src/emails`), tablas `mkt_em_*` (migración `20261226_mkt_emails.sql`) y función `mkt-emails`
(desplegar con `verify_jwt = false`). El HTML lo genera `src/emails/email.ts`; después de cambiarlo, `npm run copiar-emails`.

Pestañas: Newsletter, Secuencias, Contactos, Segmentos, Limpieza y Ajustes. El motor de secuencias está en SQL (`20261227_mkt_em_secuencias.sql`, explicado
en su cabecera): el árbol de pasos se aplana al guardar y `mkt_em_tick` mueve a cada persona cada minuto. Cada email de una secuencia es una fila de
`mkt_em_campanas` con `secuencia_id`. Los tipos de paso están en `src/emails/pasos.ts` y las condiciones en `src/emails/reglas.ts`; al añadir uno, hay
que añadirlo también en SQL (`mkt_em_mover` o `mkt_em_regla`).
El cupo diario, las bajas y el freno por rebotes o quejas están en SQL. Direcciones públicas: `/ec` clic, `/eo` apertura, `/eb` baja.

## Enviar desde Conversaciones
Al enviar (texto, archivo, plantilla o conversación nueva) el mensaje se ve al momento con un relojito y sale por detrás: `src/crm/envios.ts` guarda lo que está saliendo
fuera de la pantalla, así que se puede seguir escribiendo o cambiar de chat. En cada chat salen de uno en uno y en orden; los archivos van por otra fila. Si uno falla se queda
en su chat con «Reintentar» (misma clave: por la API oficial no sale dos veces) y «Descartar». Nada se reenvía solo.

## WhatsApp por la API oficial de Meta
La función `mkt-wa-oficial` (desplegar con `verify_jwt = false`; explicada en su cabecera) es el único sitio que envía por la API oficial.
Calendarios, Formularios, Comunidades y Conversaciones se lo piden con `_compartido/wa-oficial.ts` (después de cambiarlo, `npm run copiar-wa-oficial`).
También es el webhook de Meta: recibe mensajes y estados. No llames a Graph `/messages` desde otra función.

- El permiso para enviar lo da SQL (`mkt_wa_oficial_autorizar`, migración `20270111_mkt_wa_oficial.sql`): cuenta que paga, modo prueba, teléfonos
  autorizados, 24 h y repetidos. Todo número nuevo empieza en modo prueba.
- Va aparte de los números por QR: `mkt_wa_desde` no lo tiene en cuenta y solo sale por él lo que se envía eligiéndolo (`mkt_wa_oficiales_de`).
- Un envío sin respuesta clara de Meta queda en «revisar» y no se repite solo.
- El número 623 también está en la cuenta de Funnelchat: no lo registres, no lo des de baja, no cambies su PIN y no toques las suscripciones de esa cuenta.

## Comunidades: envíos a grupos sin duplicar
- La lógica está en `supabase/functions/mkt-comunidades/envio.ts` y se prueba en `src/comunidades/envio.test.ts`. No reenvíes desde otro sitio.
- Sin respuesta clara de Evolution (timeout, 5xx, corte de red) la fila de `mkt_com_cola` queda con `comprobar = true`: se busca el mensaje en el grupo con
  `findMessages` y solo se reenvía si no está, ha pasado el margen y el número ha seguido recibiendo mensajes. Si no se puede saber: `revisar`.
- `mkt_com_tomar_envio()` da un destino cada vez y lo bloquea (`bloqueado_hasta`).
- `findMessages` ignora `fromMe: false` (hay que filtrarlo después) y guarda los mensajes borrados con `deleted`.
- Las notas de voz se convierten a OGG/Opus en el navegador al subirlas (`src/comunidades/audio.ts`, ffmpeg en `public/audio`, copiado al compilar).

- Varios mensajes seguidos («tanda»): cada mensaje es un envío con la misma `mkt_com_envios.tanda` y su `tanda_orden`. Se programan con `mkt_com_guardar_tanda`
  o desde un paso de la secuencia con varios mensajes. La cola va grupo a grupo y `mkt_com_tomar_envio()` no da un mensaje mientras el anterior de su tanda
  siga pendiente en ese grupo. Si el anterior falla o queda por revisar, los demás siguen.

### Plantillas de WhatsApp (Configuración › Plantillas)
- Lista y alta de las plantillas de la cuenta que paga, solo para administradores (`src/configuracion/VistaPlantillasWa.tsx`, servidor en `mkt-wa-oficial/plantillas.ts`).
  La lista se lee de Meta cada vez; crear una la manda a revisión. No se editan ni se borran desde la app: «Duplicar y cambiar» hace otra.
- Lo que admite Meta está en `src/configuracion/plantillas-wa.ts`, que usan la pantalla y la función (después de cambiarlo, `npm run copiar-plantillas-wa`).
- Las que llevan foto, vídeo o PDF arriba necesitan su archivo en cada envío. El de cada plantilla se guarda en `mkt_wa_plantilla_archivos`
  y `mkt-wa-oficial` lo pone solo si el envío no trae otro en `contenido.media`. Sin archivo, no se envía.
  «Traer el de Meta» guarda la muestra con la que se creó la plantilla, sin tener que subirla.

## Comunidades: horas
- Todo se ve y se escribe en hora de España, esté donde esté el ordenador: usa `src/comunidades/horas.ts` y `<CampoFecha>`, no `toLocaleString` ni `datetime-local` a pelo.
- `pasoAt` calcula la hora de cada paso en pantalla y tiene que dar lo mismo que `mkt_com_paso_at` en SQL, que es la que manda al enviar.
- La secuencia enseña cada mensaje como se enviará (`src/comunidades/mensaje.ts`): las variables se ponen igual que en `rellenar` de `mkt-comunidades`.

## Comunidades: carpetas y orden de las campañas
- `mkt_com_carpetas` (`20270215`), una por campaña y sin anidar, como en Lead magnets. Borrar una deja las suyas sin carpeta. Las copias heredan la de la original (disparador `mkt_com_carpeta_heredar`).
- Orden a mano: `mkt_com_campanas.orden`, lo guarda entero `mkt_com_ordenar`. Vacío = sin colocar, sale primera. La lógica está en `src/comunidades/orden.ts`.
- El buscador mira el nombre de la campaña y de sus grupos en todas las carpetas, también en las archivadas.

## Comunidades: mensajes al entrar en un grupo
Es una regla de la campaña (`auto.reglas`, `accion: "flujo"`): bienvenida, respuesta a quien contesta y repesca a quien no. Solo por la API oficial.
- Al apuntarse una entrada en `mkt_com_eventos`, un disparador crea su fila en `mkt_com_flujo_personas` (una por persona, campaña y regla).
- SQL decide a quién le toca y si ha contestado (`mkt_com_flujos_mirar`, `mkt_com_flujo_tomar`, migración `20270211_mkt_com_flujos.sql`); `mkt-comunidades?accion=flujos`
  envía con `mkt-wa-oficial`. Qué va después está en `supabase/functions/mkt-comunidades/flujo.ts` y se prueba en `src/comunidades/flujo.test.ts`.
- Cada mensaje lleva una clave fija (`com-flujo:<persona>:<fase>:<mensaje>`): aunque se pida dos veces, sale una.
- Se para sola si contesta, si el equipo le escribe a mano, si sale del grupo sin contestar o si pide la baja.

## Números de WhatsApp: funciones y acceso
Se gestionan en Configuración › Números de WhatsApp (migración `20270213_mkt_wa_numeros_accesos.sql`, tabla `mkt_wa_numero_cfg`).
- **Funciones** (una o varias): `setting`, `contratacion`, `closer` (llamadas de venta), `soporte` (grupos con clientas) y `comunidades`. Un número sin configurar hace lo de siempre (`mkt_wa_funciones_auto`). Para preguntar: `mkt_wa_con_funcion` y `mkt_wa_funciones`; en la web, `src/configuracion/numeros-wa.ts`. `datos.uso` es solo un resumen: no decidir nada con él.
- **De empresa** (sin `equipo_id`): los administradores siempre, y los puestos y personas que se elijan. Leen sus chats y escriben desde él. Qué pantallas ve cada uno lo sigue marcando su puesto.
- **Personal** (con `equipo_id`): solo escribe su dueño, ni siquiera un administrador. Leen sus chats también su responsable y los administradores. Sus funciones salen de su puesto, salvo que un administrador las cambie.
- Además, el closer lee lo hablado con quien tiene llamada de venta con él (políticas de `mkt_mensajes` y `mkt_wa_grupos`, `20270113_mkt_wa_numeros_personales.sql`).
- En Comunidades solo se ofrecen los números con esa función. Quitarla no para las campañas que ya lo usan.

Una función que lea o envíe mensajes con la clave de servicio en nombre de un usuario tiene que comprobarlo con `mkt_wa_ve_mensaje`, `mkt_wa_ve_grupo`, `mkt_wa_numeros_propios` o `mkt_wa_desde`.

## Tokens de las conexiones
Se guardan cifrados en Supabase Vault. `mkt_credenciales` es una vista solo para el servidor que los descifra al leer y los cifra al escribir;
la tabla es `mkt_credenciales_cifradas`. En una vista no funciona `upsert`: para crear o cambiar una credencial usa la rpc `mkt_credencial_poner`.

## Clases en directo (sala propia)
Panel `/salas` y sala pública `/clase/<slug>` (código en `src/salas`, migración `20270102_mkt_salas.sql`). `mkt_salas` es la clase, que se reutiliza; `mkt_sala_sesiones`,
cada fecha. Qué sale en cada segundo se calcula en `src/salas/modelo.ts`, y cuándo acaba también en SQL (`mkt_sala_fin`): si cambia uno, cambia el otro.
Quien entra usa las rpc `mkt_sala_*` con el id secreto de su visita. El tiempo real va por canales privados `sala:<fecha>`; si no conectan, la sala pregunta cada 4-5 s.
Mientras una clase no tiene ninguna fecha hay una sesión previa (`empieza` null): se entra y se chatea sin cuenta atrás, y la primera fecha que se pone va a esa misma sesión.
Lo programado lleva siempre su etiqueta y el vídeo grabado, su aviso: la sala no simula asistentes ni directos.

## Renovaciones (/servicio/renovaciones)
- Cuánto le queda a cada clienta. Cuenta desde la **semana 0** (el lunes de su primera planificación), no desde la firma, y dura lo que dice el contrato o la venta. En semanas, con la 0 incluida: mes de prueba 5, 3 meses 13, 6 meses 25 y anual 52; las renovaciones no llevan otra semana 0. Las cuentas están en `src/servicio/renovaciones.ts`; los datos y el permiso, en `mkt_renovaciones` (`20270203_mkt_renovaciones.sql`).
- El coach (`renovaciones`) ve las suyas: por `mkt_cl_clientes.coach_id` o, mientras no lo tenga, por su email en la app anterior. Con `renovaciones_todas`, las de todo el equipo.
- Mientras se use la app anterior (`clients`, solo lectura), de ahí salen la semana 0, las renovaciones y las pausas hechas allí, y vale lo que acabe más tarde. Su `start_date` es la semana 1 y su `duration` no cuenta la 0. Al dejarla, quitar esa parte.
- Lo puesto aparte manda: `mkt_cl_renovaciones` (con ficha) y `mkt_cl_renovaciones_anterior` (solo en la app anterior).
- **Renovar** (`Renovar.tsx`, `20270205_mkt_renovar.sql`): «Renueva» apunta la reserva y el programa; al pulsar la reserva se completa el pago con su forma de pago, y sale el contrato vinculado al producto. Es una venta más (`mkt_compras` con `renovacion`, sin llamada): sus cobros llegan a Finanzas como los demás. Finanzas sabe que es una renovación porque el nombre del programa lo dice. A quien solo está en la app anterior se le crea la ficha. Al pagar, lo que duraba queda fijo en `mkt_cl_renovaciones` y lo nuevo se suma detrás.
- La duración de los contratos de GoHighLevel se lee de su PDF: `mkt-ghl-clientes?accion=duraciones` la guarda en `valores.duracion`.

## Onboarding (/productos/onboarding)
- **Qué es**: lo que pasa desde que alguien compra hasta que empieza. Cada onboarding va con uno o varios productos y tiene los pasos del cliente, en su enlace `/bienvenida/<token>`, y una automatización: reglas «cuando pase esto, haz esto» (al empezar, al entrar en el grupo, al terminar un paso, al acabar, si se queda parado) con acciones en el orden que se quiera: WhatsApp, grupo, email, esperar, menú, entrenamiento, seguimiento, etiqueta y webhook. El grupo de WhatsApp es una acción más: puede no haberlo.
- **Motor**: `tocan()` (`onboarding.ts`) dice qué reglas tienen algo que hacer y `correr()` (la función) lo hace, uno a la vez por cliente (`intento_at`). Por dónde va cada regla se guarda en `mkt_onboardings.privado` con la clave `m:<regla>`; cómo ha ido cada acción, en `acciones`. Lo que se manda se intenta una sola vez. Lo que va al grupo espera en `grupo.cola` a que el cliente entre; sin grupo, le llega por privado.
- **Primera versión**: `conBase` convierte lo guardado antes (`grupo` y `acciones`) a reglas al leerlo, y `pantallaAlDia` las explicaciones.
- **Código**: `src/productos/onboarding/` (la lógica, en `onboarding.ts`), función `mkt-onboarding` y tablas `mkt_onb_plantillas`, `mkt_onboardings`, `mkt_onb_guias` y `mkt_onb_archivos`. Los archivos del cliente van al almacén privado `mkt-onboarding`.
- `npm run copiar-onboarding` copia a la función `onboarding.ts` y lo que usa de Clientes: hay que ejecutarlo al cambiarlos y volver a desplegarla.
- **Empieza** solo al cerrar la venta de un producto con un onboarding activo (`AlCerrar.tsx`), o a mano desde la ficha o «Ventas sin empezar». Si tiene el paso «Firmar contrato», el contrato no se manda aparte. Cada cliente se queda con la versión con la que empezó; las explicaciones gráficas sí se actualizan. Se diseñan con piezas (bien y mal, imagen con puntos, lista, texto, recuadro), con fotos propias o con los dibujos de `Dibujo.tsx`.
- **Grupo**: se crea desde un número conectado por QR. Si hay grupo de la prellamada se puede seguir con él. Si WhatsApp no deja añadir al cliente, le llega la invitación por privado y **en el grupo no se escribe nada hasta que entra** (webhook, y una revisión cada 5 minutos).
- **Vídeos**: un WhatsApp puede llevar vídeo, foto, nota de voz o documento (`media`; almacén público `mkt-portadas`, 50 MB). El paso «Test de ejercicios» enseña el vídeo de cada uno y el cliente se graba ahí mismo (el `Grabador` de Formularios) o lo sube. «Explicar lo que viene ahora» es una pantalla entre pasos: ni se numera ni cuenta para acabar. Un paso «oculto» queda preparado sin que lo vea el cliente.
- **Bienvenida completa** (`plantillaBienvenida.ts`): un onboarding ya montado, con sus explicaciones; `revisar()` señala lo que tiene que poner cada empresa.
- **IA**: el asistente puede crear y cambiar onboardings y explicaciones (`asistenteOnb.tsx`); lo que propone pasa por `desdeIA.ts`, que descarta lo que no existe y no pierde lo ya subido. No guarda lo abierto ni activa nada. Los dibujos los hace Gemini (`mkt-onboarding?accion=dibujar`), como mucho 8 por vez.
- **Explicación dentro del paso**: «Subir fotos o archivos» y «Test de ejercicios» pueden llevar su explicación (`guia`); el cliente la ve primero y luego sube, todo en un paso.
- **Desde la llamada** (`ModalResultado.tsx`): resultado, producto, pago y alta, una pregunta por paso. Al guardar una venta empieza su onboarding y `EnMarcha.tsx` enseña en directo qué se ha hecho (`marchaDe()`, `enMarcha.ts`); lo que falla se repite o se marca «Ya lo he hecho yo» (`?accion=amano`). Lo mismo se ve al abrir la llamada. «Apuntar pago» (`ApuntarPago.tsx`) cobra las cuotas pendientes.
- **Reserva**: se pregunta si se crea ya el grupo (`?accion=reservar`). El onboarding queda con `contenido.soloGrupo`: `tocan()` no mueve nada hasta que la venta se cierra; entonces `?accion=crear` sigue con el mismo, conserva el grupo y añade al coach.
- **Sin venta** (`SacarEnlace.tsx`, `?accion=enlace`): un enlace para probarlo o para alguien que no está en ventas. Si el onboarding pide firmar, se elige producto, forma de pago y contrato: se prepara con `mkt-contratos` (sin venta) y su id se guarda en el paso (`Paso.contrato`); también se puede sacar sin contrato. Al corregir ese contrato el paso pasa al nuevo, y al anular el onboarding se anula con él. No crea ficha (`sinVenta()`); el grupo y los mensajes solo salen si se marca. Lo que conteste se lee en su onboarding (`?accion=respuestas`).
- **Orden**: los pasos se hacen en el orden que quiera el cliente, salvo que se marque «Tiene que hacer los pasos en orden».
- **App**: el paso «Descargar la app» se puede poner antes de tenerla. Sin enlaces dice que está casi lista y no frena; al ponerlos en el onboarding les salen también a los que ya tienen su enlace (`appDe`).
- **Textos y vídeos** (`Campos.tsx`): todo texto que ve el cliente lleva las variables para pulsar y la función las rellena al leerlo (`rellenar`, `rellenarPantallas`). Un vídeo puede ser un enlace (YouTube, Loom, Vimeo, Drive), un archivo o una grabación de pantalla de la app; al elegir una de estas se activa su enlace público.
- **Evaluación inicial**: preguntas en `src/clientes/nutri/evaluacion-preguntas.json` y lógica en `cuestionario.ts` (cuáles tocan, validación, lectura; tras cambiarlos, `npm run copiar-onboarding`). La usan el enlace del cliente (una pregunta por pantalla), la ficha y `/formularios/evaluacion-inicial`. Las abiertas se pueden contestar en audio: `mkt-onboarding?accion=dictar` lo pasa a texto con la IA conectada y no guarda el audio.
- **Recetario y base de alimentos**: las 2.028 recetas y los 38.684 alimentos viven en `mkt_nutri_recetas` y `mkt_nutri_alimentos` (este repositorio es público: no subir aquí esos datos). Se leen en `src/clientes/nutri/recetario/base.ts`; `platos.ts` elige y ajusta las recetas a las raciones y `clasificar.ts` tiene el criterio oficial para los alimentos nuevos.
- **WhatsApps con IA** (`redactar.ts`): un mensaje al cliente o a su grupo puede llevar `ia`. Justo antes de salir, la función lee lo último hablado con él (`mkt_mensajes`: privado y grupo, sin notas internas) y la IA adapta el texto. Los enlaces no se le dan: los deja marcados y se ponen después; si se inventa uno o falla, sale el texto del equipo. Con `parar`, si hace falta una persona no se manda y se avisa a su coach (o al closer). «Ver un ejemplo» es `?accion=ejemplo` y no manda nada.
- **Permisos**: los onboardings, quien tenga «Productos» y pueda editar; el seguimiento, «Contratos y onboarding» (cada closer sus ventas, el coach las suyas). Las fotos y la evaluación no las ve el closer.
- **Publicar**: fusionar, esperar a «Aplicar migraciones» y desplegar `mkt-onboarding` con `verify_jwt = false`.
- Un paso se abre a pantalla completa hasta terminarlo; «‹ Mis pasos» o el botón atrás del móvil vuelven a la lista. Contrato, formulario y calendario van directos a su página.
- Llamada con su coach: el calendario de tipo «Clientes» con «solo su coach» recibe el enlace del onboarding (`?volver=`) y usa el coach de esa venta, aunque aún no esté en su ficha.
- Logo en la foto del grupo (`logo.ts`): se le quita el fondo liso y pasan a blanco o negro los colores que se confunden con el color elegido.

## Contratos (/productos/contratos)
- **Qué es**: contratos con firma, sin servicio externo. Plantilla con variables (`{{precio}}`, `{{duracion}}`, `{{forma_pago}}`…) que se rellenan con la venta (`mkt_compras` y `mkt_cobros`); el cliente abre `/firma/<token>`, pone sus datos, lee el contrato ya relleno, lo firma y envía, y recibe el PDF.
- **Código**: `src/productos/contratos/` (la lógica y la lista de variables, en `contrato.ts`), función `mkt-contratos` (envía, firma, hace el PDF, recordatorios) y tablas `mkt_ctr_plantillas`, `mkt_ctr_ajustes`, `mkt_contratos`, `mkt_ctr_eventos`. Los PDF van al almacén privado `mkt-contratos`.
- `contrato.ts`, `rico-texto.ts` y `envio-email.ts` se copian a la función con `npm run copiar-contratos`: hay que ejecutarlo al cambiarlos y volver a desplegarla.
- **Al cerrar una venta** (Llamadas de venta, o «＋ Programa» en la ficha) sale el contrato vinculado al producto y se marca cómo mandarlo: por email, con un enlace o ahora no. Se pide lo mínimo: producto, forma de pago y, si no se sabe, el coach; lo demás va relleno en «Más datos» (`MasDatos.tsx`). Con varios contratos vinculados se elige; sin ninguno no se manda y se avisa. Se vinculan en la página del producto o en la plantilla (`mkt_ctr_plantillas.productos`). Se guarda la venta y sale solo (`AlCerrar.tsx`, `elegir.ts`). Si el contrato falla, la venta queda guardada.
- **Con un enlace** (`via: "enlace"`) queda como enviado y al cliente no se le escribe. Si no se sabe su email, lo pone él al firmar.
- **Duración**: cada producto la escribe en meses, semanas o días (`mkt_productos.unidad`), y así sale en `{{duracion}}`. Se guarda siempre en meses.
- **Fechas**: la de la firma se pone sola. Sin fecha de inicio en la venta, el programa empieza el día que se firma y acaba según lo que dure (`alFirmar`).
- **En cada ficha** (`ContratosPersona.tsx`): la persona del CRM, la clienta en el planificador (Información) y cada persona del equipo (Calendarios › Disponibilidad, y en su «Mi agenda»). Los de clientes se buscan por su ficha o por su email.
- **Contratos del equipo** (`para = 'equipo'`): plantilla propia; los envían y ven los administradores, y cada persona ve los suyos (`mkt_equipo.user_id`).
- **Lo enviado no cambia**: cada contrato guarda su texto, sus datos y la firma de la empresa. «Corregir» anula el anterior y envía otro. Al firmar se guardan la hora, la IP, el navegador y la huella SHA-256, que salen en la última página del PDF.
- **Emails**: salen por el remitente de la app. Quién recibe cada uno, los días de recordatorio y la caducidad se eligen en «Avisos y firma». En los emails, el enlace para firmar solo le llega al cliente.
- **Permisos**: «Contratos» para enviar y ver (cada closer los de sus ventas, el coach los suyos); las plantillas y los avisos, quien tenga «Productos» y pueda editar.
- **Publicar**: fusionar, esperar a «Aplicar migraciones» y desplegar `mkt-contratos` con `verify_jwt = false`.
- **Traídos de GoHighLevel** (`mkt-ghl-clientes`, `mkt_ghl_traer`): los firmados allí, con número `GHL-0001`, su PDF original, sus datos y su firma (el texto solo está en el PDF: la API de GHL no lo da). `?accion=contratos` crea además la ficha de cliente y la persona del CRM de quien no las tenga; `?accion=clientes` trae los contactos con la etiqueta «cliente» (el traspaso total). Se puede repetir: lo ya traído se salta por `ghl_id` y `extra.ghl`. No crea ventas ni avisa a nadie. Activo o archivado sale de la app anterior; si allí no está, activo si firmó hace menos de 6 meses. Con `{"simular": true}` no guarda nada; `omitir` deja fuera documentos de prueba.
