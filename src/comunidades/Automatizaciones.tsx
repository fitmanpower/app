"use client";
// Automatizaciones de cada campaña (cuando alguien entra o sale, cuando se llenan los grupos, en una fecha)
// y los ajustes generales: protección anti-bloqueo, alertas externas y el registro completo (auditoría).
import { useCallback, useEffect, useState } from "react";
import { VarsCampana } from "./VarsCampana";
import { useMarketing } from "@/marketing/Contexto";
import {
  fechaHora, guardarAjustes, guardarCampana, leerAlertas, leerPrivados, leerTodosNumeros, ofrecidos, probarAlerta, reglasDe, subirArchivo,
  type Ajustes as TAjustes, type Alerta, type Campana, type NumeroTodo, type Regla,
} from "./datos";
import { EditorFlujo, flujoNuevo, resumenFlujo, ResultadosFlujo } from "./Flujo";
import type { Datos } from "./VistaComunidades";

const TIPOS_LOG: Record<string, string> = {
  envio: "Envío", auto: "Automatización", secuencia: "Secuencia", privado: "Privado", flujo: "Mensajes al entrar", fallo: "Fallo", alta: "Alta", baja: "Baja", snapshot: "Foto de hito", movimiento: "Movimiento", sesion: "Número", rotador: "Rotador", grupos: "Grupos", prueba: "Prueba",
};

export function Ajustes({ d }: { d: Datos }) {
  const { sesion, aviso, admin } = useMarketing();
  const [a, setA] = useState<TAjustes | null>(d.ajustes);
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    if (!a) return;
    if (a.pausa_min < 2 || a.pausa_max < a.pausa_min) return aviso("La pausa mínima es de 2 s y la máxima no puede ser menor");
    if (a.max_por_minuto < 1 || a.max_por_minuto > 20) return aviso("Entre 1 y 20 mensajes por minuto");
    if (a.alerta_webhook && !/^https:\/\//.test(a.alerta_webhook)) return aviso("El webhook tiene que empezar por https://");
    setGuardando(true);
    try { await guardarAjustes({ ...a, privado_activo: false }); await d.recargar(); aviso("Guardado"); }
    catch (e) { aviso((e as Error).message); }
    setGuardando(false);
  };
  if (!a) return <p className="sis-mut">Cargando…</p>;
  const ed = d.editor;
  return (
    <section className="com-auto">
      <div className="sis-sec">
        <h3>🛡️ Protección anti-bloqueo</h3>
        <div className="com-fila">
          <label>Pausa entre grupos (s)<span className="com-fila"><input type="number" min={2} disabled={!ed} value={a.pausa_min} onChange={(e) => setA({ ...a, pausa_min: Number(e.target.value) })} />a<input type="number" min={2} disabled={!ed} value={a.pausa_max} onChange={(e) => setA({ ...a, pausa_max: Number(e.target.value) })} /></span></label>
          <label>Máx. mensajes por minuto y número<input type="number" min={1} max={20} disabled={!ed} value={a.max_por_minuto} onChange={(e) => setA({ ...a, max_por_minuto: Number(e.target.value) })} /></label>
          <label>Tope por grupo (por defecto)<input type="number" min={10} max={1024} disabled={!ed} value={a.tope} onChange={(e) => setA({ ...a, tope: Math.min(1024, Number(e.target.value) || 850) })} /></label>
          <label>Avisar si quedan menos huecos que<input type="number" min={0} disabled={!ed} value={a.aviso_huecos} onChange={(e) => setA({ ...a, aviso_huecos: Number(e.target.value) })} /></label>
          <label>Bajas que se atribuyen a un mensaje (min después)<input type="number" min={15} max={1440} disabled={!ed} value={a.ventana_baja_min} onChange={(e) => setA({ ...a, ventana_baja_min: Number(e.target.value) || 120 })} /></label>
        </div>
        <p className="sis-mut">Cada envío por grupo tiene una clave única (envío + grupo): nunca se manda dos veces. Si falla, se reintenta solo con espera creciente (30 s, 1, 2, 4 min…) hasta 5 veces y luego salta una alerta. Si un envío se corta a mitad, no se reenvía solo: queda «para revisar».</p>
      </div>
      <div className="sis-sec">
        <h3>🔔 Alertas</h3>
        <p className="sis-mut">Los números se comprueban cada 5 minutos. Si uno se desconecta, falla un envío programado o un grupo se llena, sale arriba en la app y, si pones un webhook, también allí (Slack u otro).</p>
        <div className="com-fila">
          <input disabled={!ed} style={{ flex: 1 }} value={a.alerta_webhook ?? ""} onChange={(e) => setA({ ...a, alerta_webhook: e.target.value || null })} placeholder="https://hooks.slack.com/services/…" />
          {admin && <button type="button" className="btn mini" disabled={!d.ajustes?.alerta_webhook} onClick={() => probarAlerta(sesion.empresaId).then(() => aviso("Alerta de prueba enviada"), (e) => aviso((e as Error).message))}>Probar</button>}
        </div>
      </div>
      {ed && <div className="sis-pie"><span className="sp" /><button type="button" className="btn primary" disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar"}</button></div>}
      <Registro />
    </section>
  );
}

/** Registro completo: envíos, errores, altas, bajas, fotos de hitos y movimientos. */
function Registro() {
  const { sesion } = useMarketing();
  const [log, setLog] = useState<Alerta[]>([]);
  const [tipo, setTipo] = useState("");
  const cargar = useCallback(() => leerAlertas(sesion.empresaId, true).then(setLog, () => {}), [sesion.empresaId]);
  useEffect(() => { void cargar(); }, [cargar]);
  const lista = log.filter((l) => !tipo || l.tipo === tipo);
  return (
    <div className="sis-sec" id="registro">
      <div className="com-fila"><h3>Registro (auditoría)</h3><span className="sp" />
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Filtrar"><option value="">Todo</option>{Object.entries(TIPOS_LOG).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <button type="button" className="btn mini" onClick={cargar}>↻</button>
      </div>
      <ul className="com-log">
        {lista.map((l) => <li key={l.id} className={l.nivel}><span>{l.nivel === "error" ? "🔴" : l.nivel === "aviso" ? "🟡" : "•"}</span><div><b>{TIPOS_LOG[l.tipo] ?? l.tipo}</b> · {l.texto}<small>{fechaHora(l.at)}</small></div></li>)}
        {!lista.length && <li className="sis-mut">Sin registros.</li>}
      </ul>
      <p className="sis-mut">Las altas y bajas de cada persona quedan en su ficha del CRM y en las métricas de la campaña.</p>
    </div>
  );
}

// ─────────────────────────────── automatizaciones de una campaña

const CUANDO: { k: Regla["cuando"]; t: string; ico: string }[] = [
  { k: "entra", t: "Alguien entra en un grupo", ico: "🟢" },
  { k: "sale", t: "Alguien sale de un grupo", ico: "🔴" },
  { k: "lleno", t: "Los grupos se están llenando", ico: "📈" },
  { k: "fecha", t: "Llega una fecha y hora", ico: "⏰" },
];
const ACCIONES: Record<Regla["cuando"], { k: Regla["accion"]; t: string }[]> = {
  entra: [{ k: "flujo", t: "Mandarle una secuencia de mensajes" }, { k: "privado", t: "Mandarle un mensaje privado" }, { k: "etiqueta", t: "Poner una etiqueta en el CRM" }, { k: "webhook", t: "Avisar a otra herramienta (webhook)" }],
  sale: [{ k: "etiqueta", t: "Poner una etiqueta en el CRM" }, { k: "webhook", t: "Avisar a otra herramienta (webhook)" }],
  lleno: [{ k: "crear_grupo", t: "Crear un grupo nuevo automáticamente" }],
  fecha: [
    { k: "cerrar", t: "Cerrar los grupos (solo admins escriben)" }, { k: "abrir", t: "Abrir los grupos (todos escriben)" },
    { k: "nombre", t: "Cambiar el nombre de los grupos" }, { k: "descripcion", t: "Cambiar la descripción" }, { k: "foto", t: "Cambiar la foto" },
  ],
};
const local = (s?: string | null) => { if (!s) return ""; const x = new Date(s); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function resumen(r: Regla) {
  const acc = ACCIONES[r.cuando]?.find((a) => a.k === r.accion)?.t ?? r.accion;
  const cuando = r.cuando === "fecha" ? `El ${fechaHora(r.at)}` : r.cuando === "lleno" ? `Cuando queden menos de ${r.margen ?? 50} huecos libres` : CUANDO.find((c) => c.k === r.cuando)?.t;
  if (r.accion === "flujo") return { cuando, que: resumenFlujo(r) };
  if (r.accion === "privado") return { cuando, que: `Privado ${r.via === "api" ? "por la API oficial" : "por la cola de seguridad"}: «${(r.valor ?? "").slice(0, 60)}${(r.valor ?? "").length > 60 ? "…" : ""}»` };
  const extra = r.accion === "etiqueta" ? ` «${r.valor}»` : r.accion === "nombre" || r.accion === "crear_grupo" ? ` «${r.valor || "…"}»` : r.accion === "webhook" ? ` (${(r.valor ?? "").replace(/^https:\/\//, "").slice(0, 40)})` : "";
  return { cuando, que: acc + extra };
}

export function ReglasCampana({ d, c }: { d: Datos; c: Campana }) {
  const { sesion, aviso } = useMarketing();
  const reglas = reglasDe(c);
  const [ed, setEd] = useState<Regla | null>(null);
  const [priv, setPriv] = useState<Record<string, Record<string, number>>>({});
  const hayPriv = reglas.some((r) => r.accion === "privado");
  useEffect(() => {
    if (!hayPriv) return;
    const leer = () => { leerPrivados(c.id).then(setPriv, () => {}); };
    leer();
    const t = setInterval(leer, 30000);
    return () => clearInterval(t);
  }, [c.id, hayPriv]);
  const guardar = async (rs: Regla[]) => {
    try { await guardarCampana({ id: c.id, empresa_id: sesion.empresaId, auto: { ...(c.auto ?? {}), reglas: rs } }); await d.recargar(); return true; }
    catch (e) { aviso((e as Error).message); return false; }
  };
  const poner = (r: Regla) => guardar(reglas.some((y) => y.id === r.id) ? reglas.map((y) => y.id === r.id ? r : y) : [...reglas, r]);
  return (
    <section className="com-auto">
      <div className="com-fila">
        <p className="sis-mut" style={{ flex: 1, margin: 0 }}>Siempre, sin configurar nada: quien entra se identifica en el CRM por su teléfono (o se crea) y se marca «En WhatsApp»; quien sale queda registrado con el último mensaje enviado antes.</p>
        {d.editor && <button type="button" className="btn primary" onClick={() => setEd(flujoNuevo())}>+ Mensajes al entrar</button>}
        {d.editor && <button type="button" className="btn" onClick={() => setEd({ id: crypto.randomUUID(), cuando: "entra", accion: "etiqueta", valor: "", activa: true })}>+ Otra automatización</button>}
      </div>
      {!reglas.length && !ed && <div className="sis-vacio">Sin automatizaciones. Ejemplos: mandar un vídeo a quien entra y repescar a quien no conteste, crear un grupo nuevo cuando se llenen, poner la etiqueta «rescate» a quien sale o cerrar los grupos al terminar.</div>}
      <ul className="com-reglas">
        {reglas.map((r) => {
          const x = resumen(r);
          return (
            <li key={r.id} className={r.activa === false ? "off" : ""}>
              <span className="ico" aria-hidden>{CUANDO.find((k) => k.k === r.cuando)?.ico}</span>
              <div className="t"><small>{x.cuando}</small><b>→ {x.que}</b>{r.hecho_at ? <small>✓ Hecho el {fechaHora(r.hecho_at)}</small> : null}
                {r.accion === "privado" && priv[r.id] && <small>✓ {priv[r.id].enviado ?? 0} enviados · {(priv[r.id].pendiente ?? 0) + (priv[r.id].enviando ?? 0)} en cola{priv[r.id].fallido ? ` · ${priv[r.id].fallido} fallidos` : ""}{priv[r.id].omitido ? ` · ${priv[r.id].omitido} caducados` : ""}</small>}
                {r.accion === "flujo" && <ResultadosFlujo cid={c.id} regla={r.id} />}</div>
              {d.editor && <>
                <label className="com-check" title="Activa"><input type="checkbox" checked={r.activa !== false} onChange={(e) => {
                  if (r.accion === "flujo" && e.target.checked) { setEd(r); return aviso("Repásala y pulsa «Guardar y encender»"); } // el editor comprueba que no falte nada
                  void guardar(reglas.map((y) => y.id === r.id ? { ...y, activa: e.target.checked } : y)); }} /> Activa</label>
                <button type="button" className="btn mini" onClick={() => setEd(r)}>Editar</button>
                <button type="button" className="btn mini ghost" aria-label="Quitar" onClick={() => { if (confirm("¿Quitar esta automatización?")) void guardar(reglas.filter((y) => y.id !== r.id)); }}>✕</button>
              </>}
            </li>
          );
        })}
      </ul>
      {ed && ed.accion !== "flujo" && <EditorRegla d={d} c={c} r={ed} onCerrar={() => setEd(null)} onGuardar={async (r) => { if (await poner(r)) { setEd(null); aviso("Automatización guardada"); } }}
        onFlujo={() => setEd(flujoNuevo())} />}
      {ed && ed.accion === "flujo" && <EditorFlujo key={ed.id} d={d} c={c} r={ed} otroPrivado={reglas.some((r) => r.cuando === "entra" && r.id !== ed.id && ["privado", "flujo"].includes(r.accion) && r.activa !== false)}
        onCerrar={() => setEd(null)} onGuardar={poner} />}
      <p className="com-nota">🛡️ Los privados al entrar son lo que más bloqueos provoca. Por la cola de seguridad salen de uno en uno (como mucho 1 por minuto), con tope por hora y por día, solo de 9 a 21 h, y a cada persona solo una vez. Con la API oficial de Meta no hay riesgo de bloqueo, pero necesita una plantilla aprobada.</p>
    </section>
  );
}

function EditorRegla({ d, c, r: inicial, onCerrar, onGuardar, onFlujo }: { d: Datos; c: Campana; r: Regla; onCerrar: () => void; onGuardar: (r: Regla) => Promise<void>; onFlujo: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [r, setR] = useState<Regla>(inicial);
  const [foto, setFoto] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const set = (x: Partial<Regla>) => setR((v) => ({ ...v, ...x }));
  const [nums, setNums] = useState<NumeroTodo[]>([]);
  useEffect(() => { leerTodosNumeros(sesion.empresaId).then(setNums, () => {}); }, [sesion.empresaId]);
  const deVia = ofrecidos(nums, r.numero).filter((n) => (r.via === "api" ? n.modo === "api" : n.modo === "evo"));
  const cambiarCuando = (k: Regla["cuando"]) => set({
    cuando: k, accion: k === "entra" ? "etiqueta" : ACCIONES[k][0].k, hecho_at: null,
    valor: k === "lleno" ? `${c.nombre} {n}` : "", margen: k === "lleno" ? 50 : undefined, cerrar: k === "lleno" ? true : undefined, bloquear: k === "lleno" ? true : undefined,
  });
  const listo = async () => {
    if (r.accion === "etiqueta" && !r.valor?.trim()) return aviso("Pon la etiqueta");
    if (r.accion === "privado" && !r.valor?.trim()) return aviso("Escribe el mensaje");
    if (r.accion === "privado" && r.via === "api" && !deVia.length) return aviso("No hay ningún número de la API oficial conectado (Configuración › Conexiones › WhatsApp)");
    if (r.accion === "privado" && r.via === "api" && !deVia.some((n) => n.numero === r.numero)) return aviso("Elige el número oficial desde el que se envía: la app no lo elige sola");
    if (r.accion === "webhook" && !/^https:\/\//.test(r.valor ?? "")) return aviso("La dirección del webhook tiene que empezar por https://");
    if (r.cuando === "fecha" && !r.at) return aviso("Pon la fecha y hora");
    if (r.accion === "nombre" && !r.valor?.trim()) return aviso("Pon el nombre nuevo");
    if (r.accion === "foto" && !foto && !r.foto) return aviso("Elige la foto");
    setOcupado(true);
    try {
      const ruta = foto ? await subirArchivo(sesion.empresaId, foto, foto.name) : r.foto;
      await onGuardar({ ...r, valor: r.valor?.trim(), foto: ruta, hecho_at: r.cuando === "fecha" && r.at !== inicial.at ? null : r.hecho_at });
    } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };
  return (
    <div className="sis-sec com-regla-ed">
<VarsCampana d={d} c={c}>
<div className="sis-ed">
        <label>Cuando
          <select value={r.cuando} onChange={(e) => cambiarCuando(e.target.value as Regla["cuando"])}>
            {CUANDO.map((k) => <option key={k.k} value={k.k}>{k.ico} {k.t}</option>)}
          </select>
        </label>
        {r.cuando === "fecha" && <label>Fecha y hora<input type="datetime-local" value={local(r.at)} onChange={(e) => set({ at: e.target.value ? new Date(e.target.value).toISOString() : null })} /></label>}
        {r.cuando === "lleno" && <label>Cuando queden menos de estos huecos libres en todos los grupos<input type="number" min={1} max={1000} value={r.margen ?? 50} onChange={(e) => set({ margen: Number(e.target.value) || 50 })} /></label>}
        <label>Entonces
          <select value={r.accion} onChange={(e) => { const a = e.target.value as Regla["accion"]; if (a === "flujo") return onFlujo(); set(a === "privado" ? { accion: a, via: "cola", espera_min: 2, por_hora: 20, por_dia: 100, horario: true } : { accion: a }); }}>
            {ACCIONES[r.cuando].map((a) => <option key={a.k} value={a.k}>{a.t}</option>)}
          </select>
        </label>
        {r.accion === "privado" && <>
          <label>Mensaje
            <textarea rows={4} value={r.valor ?? ""} onChange={(e) => set({ valor: e.target.value })} placeholder="¡Hola {nombre}! Bienvenida al grupo 🙌 Si tienes cualquier duda, escríbeme por aquí." />
            <small className="sis-mut">{"{nombre}"} = su nombre (si está en el CRM). Mejor un mensaje corto y que invite a responder.</small>
          </label>
          <div className="com-chips">
            <button type="button" className={"com-chip" + (r.via !== "api" ? " on" : "")} onClick={() => set({ via: "cola", numero: "" })}>🛡️ Cola de seguridad (número por QR)</button>
            <button type="button" className={"com-chip" + (r.via === "api" ? " on" : "")} onClick={() => set({ via: "api", numero: "" })}>✅ API oficial de Meta</button>
          </div>
          <label>Número
            <select value={r.numero ?? ""} onChange={(e) => set({ numero: e.target.value })}>
              <option value="">{r.via === "api" ? "Elige el número oficial…" : "El de la campaña (o el principal)"}</option>
              {deVia.map((n) => <option key={n.numero} value={n.numero}>{n.nombre}</option>)}
            </select>
            {r.via === "api" && !deVia.length && <small className="sis-mut">⚠ No hay ningún número de la API oficial conectado. Añádelo en Configuración › Conexiones › WhatsApp (modo API).</small>}
          </label>
          {r.via === "api" ? (
            <label>Plantilla aprobada en Meta
              <input value={r.plantilla ?? ""} onChange={(e) => set({ plantilla: e.target.value })} placeholder={deVia.find((n) => n.numero === r.numero)?.plantilla || deVia[0]?.plantilla || "nombre_de_la_plantilla"} />
              <small className="sis-mut">Meta solo deja escribir primero con una plantilla aprobada; tu mensaje va en su variable {"{{1}}"}. Vacío = la plantilla del número.</small>
            </label>
          ) : (
            <div className="com-fila">
              <label>Esperar al entrar (min)<input type="number" min={0} max={120} value={r.espera_min ?? 2} onChange={(e) => set({ espera_min: Math.max(0, Number(e.target.value) || 0) })} /></label>
              <label>Máx. por hora<input type="number" min={1} max={60} value={r.por_hora ?? 20} onChange={(e) => set({ por_hora: Math.min(60, Math.max(1, Number(e.target.value) || 20)) })} /></label>
              <label>Máx. por día<input type="number" min={1} max={300} value={r.por_dia ?? 100} onChange={(e) => set({ por_dia: Math.min(300, Math.max(1, Number(e.target.value) || 100)) })} /></label>
              <label className="com-check"><input type="checkbox" checked={r.horario !== false} onChange={(e) => set({ horario: e.target.checked })} /> Solo de 9 a 21 h</label>
            </div>
          )}
          {r.via !== "api" && <small className="sis-mut">Si en un pico entran más personas de las que caben en el tope, el resto espera su turno; lo que no salga en 24 h se descarta.</small>}
        </>}
        {r.accion === "etiqueta" && <label>Etiqueta<input value={r.valor ?? ""} onChange={(e) => set({ valor: e.target.value })} placeholder={r.cuando === "sale" ? "rescate-email" : "en-grupo-webinar"} /></label>}
        {r.accion === "webhook" && <label>Dirección (https://…)<input value={r.valor ?? ""} onChange={(e) => set({ valor: e.target.value })} placeholder="https://…" />
          <small className="sis-mut">Se envía teléfono, campaña, grupo y hora de cada {r.cuando === "entra" ? "entrada" : "salida"}.</small></label>}
        {(r.accion === "nombre" || r.accion === "crear_grupo") && <label>{r.accion === "crear_grupo" ? "Nombre del grupo nuevo" : "Nombre nuevo"}<input value={r.valor ?? ""} onChange={(e) => set({ valor: e.target.value })} />
          <small className="sis-mut">{"{n}"} = número del grupo en la campaña.</small></label>}
        {r.accion === "descripcion" && <label>Descripción nueva<textarea rows={3} value={r.valor ?? ""} onChange={(e) => set({ valor: e.target.value })} /></label>}
        {r.accion === "crear_grupo" && <>
          <label>Descripción<textarea rows={3} value={r.descripcion ?? ""} onChange={(e) => set({ descripcion: e.target.value })} /></label>
          <label className="com-check"><input type="checkbox" checked={r.cerrar !== false} onChange={(e) => set({ cerrar: e.target.checked })} /> Solo los administradores pueden escribir</label>
          <label className="com-check"><input type="checkbox" checked={r.bloquear !== false} onChange={(e) => set({ bloquear: e.target.checked })} /> Solo los administradores pueden cambiar nombre, foto y descripción</label>
        </>}
        {(r.accion === "foto" || r.accion === "crear_grupo") && <label>{r.accion === "foto" ? "Foto" : "Foto del grupo (opcional)"}{r.foto && !foto ? <small className="sis-mut"> (ya hay una elegida)</small> : null}
          <input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} /></label>}
        <div className="com-fila"><span className="sp" />
          <button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="btn primary" disabled={ocupado} onClick={listo}>{ocupado ? "Guardando…" : "Guardar"}</button>
        </div>
      </div>
</VarsCampana>
    </div>
  );
}
