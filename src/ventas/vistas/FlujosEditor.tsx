"use client";
// Calendarios › Notificaciones y prellamada: automatizaciones visuales muy simples. Cada flujo empieza con un disparador
// (reserva, cambio de hora, cancelación, no se presenta) y baja paso a paso: mensajes (fijos o escritos por la IA leyendo
// la conversación, con fotos, vídeos o archivos por WhatsApp), esperas, ramas «si… / si no…» (cualifica, necesita setteo,
// ha contestado, la IA revisa…), cambiar el estado o dejar una nota interna para el setter.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useNumerosWa } from "@/formularios/vistas/RecordatoriosEditor";
import { SelectEnvioEmail } from "@/formularios/vistas/EnvioEmail";
import { DISPARADORES, RESULTADOS, ESTADOS_ELEGIBLES, ESTADOS_VISIBLES, flujoRecomendado, idReceta, recetaSugerida, type AdjuntoFlujo, type Agenda, MIEMBROS_GRUPO, type MiembroGrupo, type CondFlujo, type DisparadorFlujo, type Flujo, type PasoFlujo, type Resultado } from "../logica";

const nid = () => "f" + Math.random().toString(36).slice(2, 9);
const VARS = ["nombre", "nombre_completo", "cuando", "fecha", "hora", "closer", "setter", "meet", "enlace", "calendario", "telefono", "email", "no_cualifica", "ficha"];
const TIEMPOS: [number, string][] = [[5, "5 minutos"], [15, "15 minutos"], [30, "30 minutos"], [60, "1 hora"], [120, "2 horas"], [180, "3 horas"], [360, "6 horas"], [720, "12 horas"], [1440, "1 día"], [2880, "2 días"], [4320, "3 días"]];
const tiempoTxt = (m: number) => TIEMPOS.find(([k]) => k === m)?.[1] ?? (m % 1440 === 0 ? `${m / 1440} días` : m % 60 === 0 ? `${m / 60} h` : `${m} min`);
const CONDS: { k: CondFlujo["k"]; t: string }[] = [
  { k: "cualifica", t: "Cualifica (formulario)" }, { k: "setteo", t: "Requiere setteo" }, { k: "no_cualifica", t: "No cualifica" },
  { k: "respondio", t: "Ha contestado (desde la última espera a que conteste)" }, { k: "estado", t: "La llamada está en un estado" }, { k: "ia", t: "La IA revisa la conversación…" },
];
const ESTADO_T = (k: string) => ESTADOS_VISIBLES.find((e) => e.k === k)?.t ?? k;

type TipoNuevo = PasoFlujo["tipo"] | "respuesta" | "aviso" | "hora";
const diaTxt = (d: number) => (d === 0 ? "el día de la llamada" : d === 1 ? "el día antes" : `${d} días antes`);
function nuevoPaso(tipo: TipoNuevo): PasoFlujo {
  if (tipo === "hora") return { id: nid(), tipo: "esperar", modo: "hora", minutos: 0, dia: 1, hora: "10:00" };
  if (tipo === "cada_dia") return { id: nid(), tipo, hora: "10:00", pasos: [{ id: nid(), tipo: "mensaje", canal: "conversacion", para: "lead", modo: "ia", texto: "",
    ia: { instrucciones: "Escríbele un mensaje corto para mantener el contacto hasta la llamada ({cuando}): sigue la conversación, resuelve dudas y aporta algo útil. No repitas lo de días anteriores.", conversacion: true } }] };
  if (tipo === "respuesta") return { id: nid(), tipo: "esperar", modo: "respuesta", minutos: 1440 };
  if (tipo === "aviso") return { id: nid(), tipo: "mensaje", canal: "whatsapp", para: "setter", modo: "fijo", texto: "🔔 {nombre_completo} · llamada {cuando} · {telefono}" };
  if (tipo === "mensaje") return { id: nid(), tipo, canal: "whatsapp", para: "lead", modo: "fijo", texto: "Hola {nombre}, " };
  if (tipo === "esperar") return { id: nid(), tipo, modo: "tiempo", minutos: 60 };
  if (tipo === "si") return { id: nid(), tipo, cond: { k: "cualifica" }, si: [], no: [] };
  if (tipo === "estado") return { id: nid(), tipo, estado: "confirmada" };
  if (tipo === "grupo") return { id: nid(), tipo, nombre: "{nombre} · FitManPower", desde: "", miembros: ["lead", "closer"], admins: ["closer"],
    mensaje: "¡Hola {nombre}! 👋 Este es tu grupo con {closer} para la llamada del {cuando}. Cualquier duda, escríbenos por aquí." };
  return { id: nid(), tipo: "nota", texto: "" };
}
/** Copia profunda con ids nuevos (para duplicar un flujo). */
function conIdsNuevos<T>(x: T): T {
  return JSON.parse(JSON.stringify(x), (k, v) => (k === "id" && typeof v === "string" ? nid() : v));
}

function resumenCond(c: CondFlujo) {
  if (c.k === "estado") return `¿La llamada está ${c.estados.map(ESTADO_T).join(" o ") || "(elige estado)"}?`;
  if (c.k === "ia") return `🧠 La IA revisa: ${c.pregunta || "(escribe la pregunta)"}`;
  return "¿" + (CONDS.find((x) => x.k === c.k)?.t ?? c.k) + "?";
}
function resumenPaso(p: PasoFlujo): { i: string; t: string } {
  if (p.tipo === "mensaje") {
    const por = p.canal === "email" ? "Email" : p.canal === "conversacion" ? "Mensaje por donde estabais hablando" : "WhatsApp";
    const a = p.para === "lead" ? "al lead" : p.para === "closer" ? "al closer" : "al setter";
    if (p.para !== "lead") return { i: "🔔", t: `Avisar ${a} por ${p.canal === "email" ? "email" : "WhatsApp"} · «${(p.texto || "").slice(0, 60)}${(p.texto || "").length > 60 ? "…" : ""}»` };
    const de = p.desde === "setter" ? " desde el setter" : p.desde === "closer" ? " desde el closer" : p.como === "setter" ? " (como el setter)" : p.como === "closer" ? " (como el closer)" : "";
    const txt = p.modo === "ia" ? "✨ lo escribe la IA" : `«${(p.texto || "").slice(0, 70)}${(p.texto || "").length > 70 ? "…" : ""}»`;
    return { i: p.canal === "email" ? "✉️" : p.canal === "conversacion" ? "🔁" : "💬", t: `${por} ${a}${de} · ${txt}${p.adjuntos?.length ? ` · 📎 ${p.adjuntos.length}` : ""}` };
  }
  if (p.tipo === "cada_dia") return { i: "🔁", t: `Cada día a las ${p.hora || "10:00"} hasta la llamada (${p.pasos.length} paso${p.pasos.length === 1 ? "" : "s"})` };
  if (p.tipo === "esperar" && p.modo === "hora") return { i: "🕘", t: `Esperar hasta las ${p.hora || "10:00"} de ${diaTxt(p.dia ?? 1)}` };
  if (p.tipo === "esperar") return { i: p.modo === "respuesta" ? "💭" : "⏳", t: p.modo === "antes" ? `Esperar hasta ${tiempoTxt(p.minutos)} antes de la llamada` : p.modo === "respuesta" ? `Esperar a que conteste (como mucho ${tiempoTxt(p.minutos)})` : `Esperar ${tiempoTxt(p.minutos)}` };
  if (p.tipo === "si") return { i: "🔀", t: resumenCond(p.cond) };
  if (p.tipo === "estado") return { i: "🏷", t: `Cambiar el estado a «${ESTADO_T(p.estado)}»` };
  if (p.tipo === "grupo") return { i: "👥", t: `Crear grupo de WhatsApp «${p.nombre || "{nombre} · FitManPower"}» con ${p.miembros.map((m) => MIEMBROS_GRUPO.find((x) => x.k === m)?.t.replace(/^El |^Su /, "").replace(/ \(o cliente\)| de la llamada/, "") ?? m).join(", ") || "nadie"}` };
  return { i: "📝", t: `Nota interna: ${p.texto ? p.texto.slice(0, 80) : "(vacía)"}` };
}

type Ctx = { editor: boolean; empresa: string; numeros: { id: string; nombre: string }[]; abierto: string | null; abrir: (id: string | null) => void };

export function FlujosEditor({ x, set, editor, aviso }: { x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; editor: boolean; aviso: (t: string) => void }) {
  // Aquí solo las libres: las recetas de cada pestaña se editan en «Automatizar prellamada».
  const recetas = (x.flujos ?? []).filter((f) => f.resultado);
  const flujos = (x.flujos ?? []).filter((f) => !f.resultado);
  const numeros = useNumerosWa(x.empresa_id);
  const [sel, setSel] = useState<string | null>(flujos[0]?.id ?? null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const poner = (l: Flujo[]) => set("flujos", [...recetas, ...l]);
  const cambiar = (id: string, c: Partial<Flujo>) => poner(flujos.map((f) => (f.id === id ? { ...f, ...c } : f)));
  const f = flujos.find((y) => y.id === sel) ?? null;
  const anadir = (nuevo: Flujo) => { poner([...flujos, nuevo]); setSel(nuevo.id); };
  const ctx: Ctx = { editor, empresa: x.empresa_id, numeros, abierto, abrir: setAbierto };

  return (
    <div className="flu">
      <div className="flu-tabs">
        {flujos.map((y) => (
          <button key={y.id} type="button" className={"flu-tab" + (y.id === sel ? " on" : "") + (y.activo === false ? " off" : "")} onClick={() => setSel(y.id)}>
            {y.activo === false ? "⏸" : "▶️"} {y.nombre || "Sin nombre"}
          </button>
        ))}
        {editor && <>
          <button type="button" className="btn mini" onClick={() => anadir({ id: nid(), nombre: `Automatización ${flujos.length + 1}`, activo: false, disparador: "reservada", pasos: [] })}>+ Nueva vacía</button>
          <button type="button" className="btn mini" onClick={() => anadir(flujoRecomendado(nid))}>✨ Usar plantilla de prellamada</button>
        </>}
      </div>
      {!flujos.length && <p className="ge-sub-t">Aún no hay automatizaciones. Empieza con la plantilla de prellamada (bienvenida escrita por la IA, confirmación el día antes y aviso al setter si no contesta) y cámbiala a tu gusto. Se crea apagada: enciéndela cuando la tengas lista.</p>}

      {f && <>
        <div className="flu-cab">
          <input type="text" className="crece" value={f.nombre ?? ""} disabled={!editor} placeholder="Nombre" onChange={(e) => cambiar(f.id, { nombre: e.target.value })} />
          <label className="frm-check"><input type="checkbox" checked={f.activo !== false} disabled={!editor} onChange={(e) => cambiar(f.id, { activo: e.target.checked })} /> Encendida</label>
          {editor && <button type="button" className="btn mini" onClick={() => anadir({ ...conIdsNuevos(f), nombre: (f.nombre || "Automatización") + " (copia)", activo: false })}>Duplicar</button>}
          {editor && <button type="button" className="btn mini danger" onClick={() => { if (confirm(`¿Borrar «${f.nombre || "esta automatización"}»?`)) { poner(flujos.filter((y) => y.id !== f.id)); setSel(flujos.find((y) => y.id !== f.id)?.id ?? null); } }}>Borrar</button>}
        </div>
        <div className="flu-linea">
          <div className="flu-disp">
            <span>⚡</span>
            <select value={f.disparador} disabled={!editor} onChange={(e) => cambiar(f.id, { disparador: e.target.value as Flujo["disparador"] })}>
              {DISPARADORES.map((d) => <option key={d.k} value={d.k}>{d.t}</option>)}
            </select>
          </div>
          <Pasos pasos={f.pasos} poner={(p) => cambiar(f.id, { pasos: p })} ctx={ctx} />
          <div className="flu-fin">🏁 Fin</div>
        </div>
        <p className="flu-ayuda">Todo lo que haga la automatización queda como nota interna en la conversación del lead. Si la llamada se cancela o cambia de hora, las automatizaciones «al reservar» se paran solas. Los mensajes pueden usar {VARS.map((v) => `{${v}}`).join(" ")}.</p>
        <Ejecuciones agenda={x.id} flujo={f.id} aviso={aviso} editor={editor} />
      </>}
    </div>
  );
}

/** Momentos de cada pestaña de «Automatizar prellamada». «Cuando el setter la confirma» solo tiene sentido si pasa por el setter. */
const MOMENTOS_RECETA = (r: Resultado): { k: DisparadorFlujo; t: string; ayuda: string }[] => [
  { k: "reservada", t: "Al reservar", ayuda: "Empieza en cuanto reserva." },
  ...(r !== "cualifica" ? [{ k: "confirmada" as const, t: "Cuando el setter la confirma", ayuda: "Empieza cuando la llamada pasa de «Pendiente de setteo» a «Confirmada por setter»: aquí va la prellamada del closer." }] : []),
  { k: "no_asiste", t: "Si no se presenta", ayuda: "Empieza cuando la llamada se marca como «No se presentó»." },
  { k: "reagendada", t: "Si cambia la hora", ayuda: "Empieza cuando cambia la hora (lo cambie el lead o el equipo)." },
  { k: "cancelada", t: "Si cancela", ayuda: "Empieza cuando se cancela; las de «al reservar» se paran solas." },
];

/** Recetas de una pestaña (cualifica, setteo o no cualifica): una por momento, pasos en orden con esperas y «Si…». */
export function RecetasPrellamada({ x, set, editor, aviso, resultado }: { x: Agenda; set: <K extends keyof Agenda>(k: K, v: Agenda[K]) => void; editor: boolean; aviso: (t: string) => void; resultado: Resultado }) {
  const todas = x.flujos ?? [];
  const numeros = useNumerosWa(x.empresa_id);
  const [abierto, setAbierto] = useState<string | null>(null);
  const ctx: Ctx = { editor, empresa: x.empresa_id, numeros, abierto, abrir: setAbierto };
  const receta = (d: DisparadorFlujo) => todas.find((f) => f.id === idReceta(resultado, d));
  const guardar = (d: DisparadorFlujo, c: Partial<Flujo> | null) => {
    const id = idReceta(resultado, d), ya = receta(d);
    if (!c) return set("flujos", todas.filter((f) => f.id !== id));
    set("flujos", ya ? todas.map((f) => (f.id === id ? { ...f, ...c } : f)) : [...todas, { id, resultado, disparador: d, activo: false, nombre: "", pasos: [], ...c }]);
  };
  // Usar otra pestaña como base: copia sus recetas (con pasos nuevos, apagadas) en los momentos que aquí están vacíos.
  const momentos = MOMENTOS_RECETA(resultado);
  const recetasDe = (r: Resultado) => momentos.map((m) => todas.find((f) => f.id === idReceta(r, m.k))).filter((f): f is Flujo => !!f && f.pasos.length > 0);
  const copiarDe = (r: Resultado) => {
    const vacios = momentos.filter((m) => !(receta(m.k)?.pasos.length));
    const nuevas = recetasDe(r).filter((f) => vacios.some((m) => m.k === f.disparador))
      .map((f) => ({ ...f, id: idReceta(resultado, f.disparador), resultado, activo: false, pasos: conIdsNuevos(f.pasos) }));
    if (!nuevas.length) { aviso("Aquí ya hay pasos en esos momentos: bórralos primero si quieres copiar los de la otra pestaña."); return; }
    const ids = new Set(nuevas.map((f) => f.id));
    set("flujos", [...todas.filter((f) => !ids.has(f.id)), ...nuevas]);
    const saltados = recetasDe(r).length - nuevas.length;
    aviso(`Copiado: ${nuevas.length} momento${nuevas.length === 1 ? "" : "s"}, apagado${nuevas.length === 1 ? "" : "s"}${saltados ? ` (${saltados} no, porque aquí ya tenían pasos)` : ""}. Cámbialo a tu gusto y pulsa «Guardar cambios».`);
  };
  const otras = RESULTADOS.filter((r) => r.k !== resultado && recetasDe(r.k).length > 0);
  return (
    <div className="flu rec">
      {editor && otras.length > 0 && <div className="av-copiar">
        {otras.map((r) => <button key={r.k} type="button" className="ge-mas" onClick={() => copiarDe(r.k)}>⧉ Usar de base las recetas de «{r.t}» ({recetasDe(r.k).length})</button>)}
      </div>}
      {momentos.map((m) => {
        const f = receta(m.k);
        const sugerida = recetaSugerida(resultado, m.k, nid);
        const n = f?.pasos.length ?? 0;
        return (
          <details key={m.k} className="rec-mom" open={m.k === "reservada" || (!!f && n > 0)}>
            <summary>
              <b>{m.t}</b>
              <span className={"rec-est" + (f && f.activo !== false && n ? " on" : "")}>{!f || !n ? "Sin pasos" : f.activo === false ? `Apagada · ${n} pasos` : `Encendida · ${n} pasos`}</span>
            </summary>
            <p className="flu-ayuda">{m.ayuda}</p>
            {(!f || !n) && editor && <div className="rec-empezar">
              {sugerida.length > 0 && <button type="button" className="btn mini" onClick={() => guardar(m.k, { pasos: sugerida, activo: false })}>✨ Usar la receta sugerida</button>}
              <button type="button" className="btn mini" onClick={() => guardar(m.k, { pasos: [nuevoPaso("esperar")], activo: false })}>Empezar vacía</button>
            </div>}
            {f && n > 0 && <>
              <div className="flu-cab">
                <label className="frm-check"><input type="checkbox" checked={f.activo !== false} disabled={!editor} onChange={(e) => guardar(m.k, { activo: e.target.checked })} /> Encendida</label>
                {editor && <button type="button" className="btn mini danger" onClick={() => { if (confirm("¿Borrar todos los pasos de este momento?")) guardar(m.k, null); }}>Borrar pasos</button>}
              </div>
              <div className="flu-linea">
                <div className="flu-disp"><span>⚡</span> {m.t}</div>
                <Pasos pasos={f.pasos} poner={(pasos) => guardar(m.k, { pasos })} ctx={ctx} />
                <div className="flu-fin">🏁 Fin</div>
              </div>
              <Ejecuciones agenda={x.id} flujo={f.id} aviso={aviso} editor={editor} />
            </>}
          </details>
        );
      })}
      <p className="flu-ayuda">Todo lo que se haga queda como nota en la conversación del lead. Los mensajes pueden usar {VARS.map((v) => `{${v}}`).join(" ")}. Se crean apagadas: enciéndelas cuando estén a tu gusto.</p>
    </div>
  );
}

function Pasos({ pasos, poner, ctx }: { pasos: PasoFlujo[]; poner: (p: PasoFlujo[]) => void; ctx: Ctx }) {
  const meter = (i: number, tipo: TipoNuevo) => { const p = nuevoPaso(tipo); poner([...pasos.slice(0, i), p, ...pasos.slice(i)]); ctx.abrir(p.id); };
  return <>
    <Mas ctx={ctx} onElegir={(t) => meter(0, t)} />
    {pasos.map((p, i) => (
      <div key={p.id} className="flu-paso-w">
        <Paso p={p} ctx={ctx}
          cambiar={(c) => poner(pasos.map((y, j) => (j === i ? ({ ...y, ...c } as PasoFlujo) : y)))}
          quitar={() => poner(pasos.filter((_, j) => j !== i))}
          mover={(d) => { const j = i + d; if (j < 0 || j >= pasos.length) return; const l = [...pasos]; [l[i], l[j]] = [l[j], l[i]]; poner(l); }} />
        <Mas ctx={ctx} onElegir={(t) => meter(i + 1, t)} />
      </div>
    ))}
  </>;
}

function Mas({ ctx, onElegir }: { ctx: Ctx; onElegir: (t: TipoNuevo) => void }) {
  const [abierto, setAbierto] = useState(false);
  if (!ctx.editor) return <div className="flu-conector" />;
  return (
    <div className="flu-conector">
      <button type="button" className="flu-mas" onClick={() => setAbierto(!abierto)} title="Añadir un paso">+</button>
      {abierto && <div className="flu-menu" onMouseLeave={() => setAbierto(false)}>
        {([["esperar", "⏳ Esperar"], ["hora", "🕘 Esperar hasta una hora"], ["respuesta", "💭 Esperar a que conteste"], ["cada_dia", "🔁 Cada día hasta la llamada"], ["mensaje", "💬 Mensaje al lead"], ["estado", "🏷 Cambiar estado"], ["nota", "📝 Nota en su ficha"], ["aviso", "🔔 Avisar al equipo"], ["grupo", "👥 Crear grupo de WhatsApp"], ["si", "❓ Si…"]] as const).map(([k, t]) => (
          <button key={k} type="button" onClick={() => { onElegir(k); setAbierto(false); }}>{t}</button>
        ))}
      </div>}
    </div>
  );
}

function Paso({ p, ctx, cambiar, quitar, mover }: { p: PasoFlujo; ctx: Ctx; cambiar: (c: Partial<PasoFlujo>) => void; quitar: () => void; mover: (d: number) => void }) {
  const abierto = ctx.abierto === p.id, r = resumenPaso(p);
  return (
    <div className={"flu-paso t-" + p.tipo + (abierto ? " ab" : "")}>
      <div className="flu-paso-cab" onClick={() => ctx.abrir(abierto ? null : p.id)}>
        <span className="flu-i">{r.i}</span><span className="crece">{r.t}</span>
        {ctx.editor && <span className="flu-acc" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="btn mini" title="Subir" onClick={() => mover(-1)}>↑</button>
          <button type="button" className="btn mini" title="Bajar" onClick={() => mover(1)}>↓</button>
          <button type="button" className="btn mini danger" title="Quitar" onClick={quitar}>✕</button>
        </span>}
      </div>
      {abierto && <div className="flu-paso-cuerpo">
        {p.tipo === "mensaje" && <EdMensaje p={p} ctx={ctx} cambiar={cambiar} />}
        {p.tipo === "esperar" && <div className="frm-fila">
          <label>Cómo<select value={p.modo} disabled={!ctx.editor} onChange={(e) => { const modo = e.target.value as "tiempo" | "antes" | "respuesta" | "hora"; cambiar(modo === "hora" ? { modo, dia: p.dia ?? 1, hora: p.hora || "10:00" } : { modo, minutos: p.minutos || 60 }); }}>
            <option value="tiempo">Esperar un tiempo</option><option value="antes">Hasta un tiempo antes de la llamada</option><option value="hora">Hasta una hora (el día antes, el mismo día…)</option><option value="respuesta">Hasta que conteste (como mucho…)</option></select></label>
          {p.modo === "hora" ? <>
            <label>Qué día<select value={p.dia ?? 1} disabled={!ctx.editor} onChange={(e) => cambiar({ dia: Number(e.target.value) })}>
              {[0, 1, 2, 3, 5, 7].map((d) => <option key={d} value={d}>{diaTxt(d)[0].toUpperCase() + diaTxt(d).slice(1)}</option>)}</select></label>
            <label>A las<input type="time" value={p.hora || "10:00"} disabled={!ctx.editor} onChange={(e) => cambiar({ hora: e.target.value || "10:00" })} /></label>
            <small>En la hora del lead. Si ya ha pasado (reserva para dentro de poco), sigue sin esperar.</small>
          </> : <><label>{p.modo === "antes" ? "Cuánto antes" : p.modo === "respuesta" ? "Como mucho" : "Cuánto"}<select value={TIEMPOS.some(([k]) => k === p.minutos) ? p.minutos : "x"} disabled={!ctx.editor} onChange={(e) => e.target.value !== "x" && cambiar({ minutos: Number(e.target.value) })}>
            {TIEMPOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}{!TIEMPOS.some(([k]) => k === p.minutos) && <option value="x">{tiempoTxt(p.minutos)}</option>}</select></label>
          <label>o minutos exactos<input type="number" min={1} value={p.minutos} disabled={!ctx.editor} onChange={(e) => cambiar({ minutos: Math.max(1, Number(e.target.value) || 1) })} /></label></>}
          {p.modo === "antes" && <small>Si ya ha pasado ese momento (reserva para dentro de poco), sigue sin esperar.</small>}
          {p.modo === "respuesta" && <small>Sigue en cuanto el lead escriba (WhatsApp, Instagram o email) o al acabarse el tiempo. Después, con «Si… ha contestado» o «Si… la IA ve que…» decides qué hacer.</small>}
        </div>}
        {p.tipo === "cada_dia" && <div className="frm-fila">
          <label>Cada día a las<input type="time" value={p.hora || "10:00"} disabled={!ctx.editor} onChange={(e) => cambiar({ hora: e.target.value || "10:00" })} /></label>
          <small>En la hora del lead, desde la próxima vez que sean esas horas y hasta la llamada (si ese día la llamada es antes de esa hora, ese día no). Debajo pones lo que se hace cada día: un mensaje (con IA que lee la conversación o texto fijo, por el chat que quieras), una nota o un «Si…» (por ejemplo, solo si no ha contestado).</small>
        </div>}
        {p.tipo === "si" && <EdCond c={p.cond} editor={ctx.editor} cambiar={(cond) => cambiar({ cond })} />}
        {p.tipo === "estado" && <label className="ge-campo">Nuevo estado<select value={p.estado} disabled={!ctx.editor} onChange={(e) => cambiar({ estado: e.target.value })}>
          {ESTADOS_ELEGIBLES.map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}</select></label>}
        {p.tipo === "grupo" && <EdGrupo p={p} ctx={ctx} cambiar={cambiar} />}
        {p.tipo === "nota" && <label className="ge-campo">Texto de la nota (la ve el setter en la conversación del lead)
          <textarea rows={2} value={p.texto} disabled={!ctx.editor} onChange={(e) => cambiar({ texto: e.target.value })} /></label>}
      </div>}
      {p.tipo === "cada_dia" && <div className="flu-ramas una">
        <div className="flu-rama si"><div className="flu-rama-t">🔁 Cada día</div><Pasos pasos={p.pasos} poner={(pasos) => cambiar({ pasos })} ctx={ctx} /></div>
      </div>}
      {p.tipo === "si" && <div className="flu-ramas">
        <div className="flu-rama si"><div className="flu-rama-t">✅ Sí</div><Pasos pasos={p.si} poner={(si) => cambiar({ si })} ctx={ctx} /></div>
        <div className="flu-rama no"><div className="flu-rama-t">❌ No</div><Pasos pasos={p.no} poner={(no) => cambiar({ no })} ctx={ctx} /></div>
      </div>}
    </div>
  );
}

function EdGrupo({ p, ctx, cambiar }: { p: Extract<PasoFlujo, { tipo: "grupo" }>; ctx: Ctx; cambiar: (c: Partial<PasoFlujo>) => void }) {
  const { editor } = ctx;
  const marcar = (l: MiembroGrupo[] | undefined, k: MiembroGrupo, on: boolean) => (on ? [...new Set([...(l ?? []), k])] : (l ?? []).filter((x) => x !== k));
  return <>
    <label className="ge-campo">Nombre del grupo<input type="text" value={p.nombre} disabled={!editor} maxLength={100} onChange={(e) => cambiar({ nombre: e.target.value })} />
      <small>Puedes usar {"{nombre}"}, {"{closer}"}, {"{calendario}"}, {"{fecha}"}…</small></label>
    <label className="ge-campo">Lo crea el número<select value={p.desde ?? ""} disabled={!editor} onChange={(e) => cambiar({ desde: e.target.value })}>
      <option value="">El número principal de la empresa</option><option value="closer">El WhatsApp del closer</option><option value="setter">El WhatsApp del setter</option>
      {ctx.numeros.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}</select>
      <small>Tiene que ser un número conectado por QR: la API oficial de Meta no crea grupos. Si el elegido no vale, se usa el principal conectado por QR. Ese número entra siempre y queda de administrador.</small></label>
    <p className="ge-lbl">Quién entra</p>
    <div className="frm-fila">
      {MIEMBROS_GRUPO.map((m) => <label key={m.k} className="frm-check"><input type="checkbox" checked={p.miembros.includes(m.k)} disabled={!editor} onChange={(e) => cambiar({ miembros: marcar(p.miembros, m.k, e.target.checked) })} /> {m.t}</label>)}
    </div>
    <label className="ge-campo">Otros teléfonos (opcional)<input type="text" value={p.otros ?? ""} disabled={!editor} placeholder="+34 600 000 000, +34 611 111 111" onChange={(e) => cambiar({ otros: e.target.value })} /></label>
    <p className="ge-lbl">Administradores (además del número que lo crea)</p>
    <div className="frm-fila">
      {MIEMBROS_GRUPO.filter((m) => p.miembros.includes(m.k)).map((m) => <label key={m.k} className="frm-check"><input type="checkbox" checked={!!p.admins?.includes(m.k)} disabled={!editor} onChange={(e) => cambiar({ admins: marcar(p.admins, m.k, e.target.checked) })} /> {m.t}</label>)}
    </div>
    <label className="ge-campo">Descripción del grupo (opcional)<textarea rows={2} value={p.descripcion ?? ""} disabled={!editor} onChange={(e) => cambiar({ descripcion: e.target.value })} /></label>
    <label className="ge-campo">Primer mensaje en el grupo (opcional)<textarea rows={3} value={p.mensaje ?? ""} disabled={!editor} onChange={(e) => cambiar({ mensaje: e.target.value })} /></label>
    <small className="meta">Si WhatsApp no deja añadir a alguien (por su privacidad), le llega por privado el enlace para entrar. El grupo se crea una sola vez por llamada, y el enlace queda en la nota de su conversación. El teléfono del equipo sale de su ficha en Equipo; el del coach, de la ficha del cliente.</small>
  </>;
}

function EdCond({ c, editor, cambiar }: { c: CondFlujo; editor: boolean; cambiar: (c: CondFlujo) => void }) {
  return <>
    <label className="ge-campo">Si…<select value={c.k} disabled={!editor} onChange={(e) => {
      const k = e.target.value as CondFlujo["k"];
      cambiar(k === "estado" ? { k, estados: ["confirmada"] } : k === "ia" ? { k, pregunta: "¿Tiene dudas u objeciones sin resolver antes de la llamada?" } : { k } as CondFlujo);
    }}>{CONDS.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select></label>
    {c.k === "estado" && <div className="flu-chips">{ESTADOS_VISIBLES.map((e) => (
      <label key={e.k} className="frm-check"><input type="checkbox" checked={c.estados.includes(e.k)} disabled={!editor}
        onChange={(ev) => cambiar({ k: "estado", estados: ev.target.checked ? [...c.estados, e.k] : c.estados.filter((s) => s !== e.k) })} /> {e.t}</label>))}</div>}
    {c.k === "ia" && <label className="ge-campo">Pregunta para la IA (lee la conversación con el lead y las respuestas del formulario y contesta sí o no)
      <input type="text" value={c.pregunta} disabled={!editor} onChange={(e) => cambiar({ k: "ia", pregunta: e.target.value })} /></label>}
    {c.k === "respondio" && <small>Mira si el lead ha escrito por WhatsApp, Instagram o email desde que empezó esta automatización.</small>}
  </>;
}

function EdMensaje({ p, ctx, cambiar }: { p: Extract<PasoFlujo, { tipo: "mensaje" }>; ctx: Ctx; cambiar: (c: Partial<PasoFlujo>) => void }) {
  const { editor } = ctx, ia = p.modo === "ia";
  return <>
    <div className="frm-fila">
      <label>Para<select value={p.para} disabled={!editor} onChange={(e) => cambiar({ para: e.target.value as "lead" })}>
        <option value="lead">El lead</option><option value="closer">El closer de la llamada</option><option value="setter">El setter</option></select></label>
      <label>Por<select value={p.canal} disabled={!editor} onChange={(e) => cambiar({ canal: e.target.value as "whatsapp" })}>
        {p.para === "lead" && <option value="conversacion">Por donde estabais hablando</option>}
        <option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></label>
      {p.canal !== "email" && <label>Desde<select value={p.desde ?? ""} disabled={!editor} onChange={(e) => cambiar({ desde: e.target.value || undefined })}>
        <option value="">El número principal</option><option value="closer">El WhatsApp del closer</option><option value="setter">El WhatsApp del setter</option>
        {ctx.numeros.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}</select></label>}
      {(p.canal === "email" || p.canal === "conversacion") && <SelectEnvioEmail titulo={p.canal === "email" ? "Enviar por" : "Si va por email, por"} valor={p.desde_email} editor={editor} onCambio={(v) => cambiar({ desde_email: v })} />}
      <label>Texto<select value={p.modo ?? "fijo"} disabled={!editor} onChange={(e) => cambiar({ modo: e.target.value as "fijo" | "ia" })}>
        <option value="fijo">Fijo (con variables)</option><option value="ia">Lo escribe la IA</option></select></label>
    </div>
    {p.canal === "conversacion" && <small>Instagram si escribió en las últimas 24 h; si no, WhatsApp desde el mismo número por el que hablabais; si no tiene teléfono, email.</small>}
    {(p.canal === "email" || p.canal === "conversacion") && <label className="ge-campo">Asunto (si sale por email)<input type="text" value={p.asunto ?? ""} disabled={!editor} placeholder="FitManPower · {calendario}" onChange={(e) => cambiar({ asunto: e.target.value })} /></label>}
    {ia && p.para === "lead" && <label className="ge-campo">Escribe como<select value={p.como ?? "equipo"} disabled={!editor} onChange={(e) => cambiar({ como: e.target.value as "equipo" })}>
      <option value="equipo">El equipo</option><option value="setter">El setter (en primera persona)</option><option value="closer">El closer (en primera persona)</option></select></label>}
    {ia ? <>
      <label className="ge-campo">Qué tiene que escribir la IA<textarea rows={3} value={p.ia?.instrucciones ?? ""} disabled={!editor}
        placeholder="Dale la bienvenida, recuérdale la hora ({cuando}) y que vea el vídeo antes de la llamada. Corto y cercano."
        onChange={(e) => cambiar({ ia: { ...p.ia, instrucciones: e.target.value } })} /></label>
      <label className="frm-check"><input type="checkbox" checked={p.ia?.conversacion !== false} disabled={!editor} onChange={(e) => cambiar({ ia: { ...p.ia, conversacion: e.target.checked } })} /> Que lea antes la conversación con el lead y sus respuestas del formulario</label>
    </> : <label className="ge-campo">Mensaje<textarea rows={3} value={p.texto} disabled={!editor} onChange={(e) => cambiar({ texto: e.target.value })} /></label>}
    <Adjuntos l={p.adjuntos ?? []} ctx={ctx} poner={(adjuntos) => cambiar({ adjuntos })} email={p.canal === "email"} />
  </>;
}

function tipoDe(nombre: string, mime = ""): AdjuntoFlujo["tipo"] {
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(nombre)) return "imagen";
  if (mime.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(nombre) || /youtu\.?be|vimeo|loom/i.test(nombre)) return "video";
  return "documento";
}
function Adjuntos({ l, ctx, poner, email }: { l: AdjuntoFlujo[]; ctx: Ctx; poner: (l: AdjuntoFlujo[]) => void; email: boolean }) {
  const [subiendo, setSubiendo] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const subir = async (f: File) => {
    if (f.size > 50 * 1024 * 1024) { setError("Máximo 50 MB"); return; }
    setSubiendo(true); setError("");
    const ext = (f.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
    const ruta = `flujos/${ctx.empresa}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error: e } = await supabase().storage.from("mkt-portadas").upload(ruta, f, { upsert: false, contentType: f.type || undefined });
    setSubiendo(false);
    if (e) { setError("No se pudo subir: " + e.message); return; }
    poner([...l, { url: supabase().storage.from("mkt-portadas").getPublicUrl(ruta).data.publicUrl, tipo: tipoDe(f.name, f.type), nombre: f.name }]);
  };
  return (
    <div className="flu-adj">
      {l.map((a, i) => (
        <div key={i} className="flu-adj-f">
          <span>{a.tipo === "imagen" ? "🖼" : a.tipo === "video" ? "🎬" : "📄"}</span>
          <a href={a.url} target="_blank" rel="noreferrer" className="crece">{a.nombre || a.url}</a>
          <select value={a.tipo} disabled={!ctx.editor} onChange={(e) => poner(l.map((y, j) => (j === i ? { ...y, tipo: e.target.value as AdjuntoFlujo["tipo"] } : y)))}>
            <option value="imagen">Imagen</option><option value="video">Vídeo</option><option value="documento">Documento</option></select>
          {ctx.editor && <button type="button" className="btn mini danger" onClick={() => poner(l.filter((_, j) => j !== i))}>✕</button>}
        </div>
      ))}
      {ctx.editor && <div className="flu-adj-n">
        <label className="btn mini">{subiendo ? "Subiendo…" : "📎 Subir foto, vídeo o archivo"}<input type="file" hidden disabled={subiendo} onChange={(e) => { const f = e.target.files?.[0]; if (f) void subir(f); e.target.value = ""; }} /></label>
        <input type="url" value={url} placeholder="o pega un enlace (YouTube, Drive, PDF…)" onChange={(e) => setUrl(e.target.value)} />
        <button type="button" className="btn mini" disabled={!/^https?:\/\//.test(url)} onClick={() => { poner([...l, { url, tipo: tipoDe(url), nombre: "" }]); setUrl(""); }}>Añadir</button>
      </div>}
      {error && <small className="err">{error}</small>}
      <small>{email ? "Por email van como enlaces debajo del texto." : "Por WhatsApp las fotos, vídeos (mp4) y PDF salen como archivo; un enlace de YouTube sale como enlace."}</small>
    </div>
  );
}

type Ejec = { id: string; estado: string; motivo: string | null; created_at: string; disparador: string; log: { at: string; tipo: string; ok?: boolean; detalle?: string }[]; mkt_citas: { nombre: string | null; inicio: string } | null };
function Ejecuciones({ agenda, flujo, aviso, editor }: { agenda: string; flujo: string; aviso: (t: string) => void; editor: boolean }) {
  const [l, setL] = useState<Ejec[] | null>(null);
  const [ver, setVer] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let vivo = true;
    supabase().from("mkt_flujo_ejec").select("id,estado,motivo,created_at,disparador,log,mkt_citas(nombre,inicio)").eq("agenda_id", agenda).eq("flujo_id", flujo)
      .order("created_at", { ascending: false }).limit(20).then(({ data }) => { if (vivo) setL((data ?? []) as unknown as Ejec[]); });
    return () => { vivo = false; };
  }, [agenda, flujo, n]);
  const parar = async (id: string) => {
    const { error } = await supabase().from("mkt_flujo_ejec").update({ estado: "parada", motivo: "Parada a mano" }).eq("id", id);
    if (error) aviso("No se pudo parar: " + error.message); else setN(n + 1);
  };
  if (!l) return null;
  return (
    <div className="flu-ejec">
      <p className="ge-lbl gfc-tit">En marcha y últimas</p>
      {!l.length && <small>Todavía no ha empezado ninguna. Empieza sola en la próxima reserva (si está encendida).</small>}
      {l.map((e) => (
        <div key={e.id} className="flu-ejec-f">
          <div className="flu-ejec-cab" onClick={() => setVer(ver === e.id ? null : e.id)}>
            <span className={"flu-est " + e.estado}>{e.estado === "activa" ? "En marcha" : e.estado === "hecha" ? "Terminada" : e.estado === "parada" ? "Parada" : "Error"}</span>
            <span className="crece">{e.mkt_citas?.nombre ?? "—"} · llamada {e.mkt_citas ? new Date(e.mkt_citas.inicio).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</span>
            <small>{e.log.length} pasos{e.motivo ? ` · ${e.motivo}` : ""}</small>
            {editor && e.estado === "activa" && <button type="button" className="btn mini danger" onClick={(ev) => { ev.stopPropagation(); void parar(e.id); }}>Parar</button>}
          </div>
          {ver === e.id && <ul className="flu-log">{e.log.map((g, i) => (
            <li key={i} className={g.ok === false ? "mal" : ""}>{new Date(g.at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {g.detalle}</li>))}</ul>}
        </div>
      ))}
    </div>
  );
}
