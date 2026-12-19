"use client";
// Lista de recordatorios a quien deja un formulario a medias: cuándo, por dónde (email, WhatsApp desde el número que
// se elija o Instagram), y si se manda un texto fijo o lo escribe la IA para esa persona (leyendo antes su conversación).
// Se usa en el editor de Formularios y en la pestaña Formulario de cada calendario («Si lo deja a medias»).
import { useEffect, useState } from "react";
import { SelectEnvioEmail } from "./EnvioEmail";
import { supabase } from "@/lib/supabase";
import { nid, type Recordatorio } from "../motor";

const HORAS = [[0.25, "15 minutos"], [0.5, "30 minutos"], [1, "1 hora"], [3, "3 horas"], [6, "6 horas"], [12, "12 horas"], [24, "1 día"], [48, "2 días"], [72, "3 días"], [168, "1 semana"]] as const;
const ICONO: Record<Recordatorio["tipo"], string> = { email: "✉️", whatsapp: "💬", instagram: "📸", conversacion: "🔁" };
const NOMBRE: Record<Recordatorio["tipo"], string> = { email: "Email", whatsapp: "WhatsApp", instagram: "Instagram", conversacion: "Mensaje" };
const INSTRUCCIONES = "Escríbele un mensaje corto y cercano, como lo haría el setter, para que termine y reserve su llamada. Si en la conversación dijo algo concreto (una duda, su objetivo), menciónalo. Sin presionar.";

export type NumeroWa = { id: string; nombre: string };
/** Números de WhatsApp conectados (Conexiones › WhatsApp). */
export function useNumerosWa(empresa: string): NumeroWa[] {
  const [l, setL] = useState<NumeroWa[]>([]);
  useEffect(() => {
    supabase().from("mkt_conexiones").select("herramienta,estado,cfg").eq("empresa_id", empresa).like("herramienta", "wa\\_%").then(({ data }) =>
      setL((data ?? []).filter((x) => x.estado !== "pendiente").map((x) => ({
        id: x.herramienta as string,
        nombre: [x.cfg?.nombre, x.cfg?.numero].filter(Boolean).join(" · ") + (x.cfg?.principal ? " (principal)" : "") || (x.herramienta as string),
      }))));
  }, [empresa]);
  return l;
}

export function nuevoRecordatorio(tipo: Recordatorio["tipo"], primero: boolean): Recordatorio {
  return {
    id: nid("rc"), activo: true, tipo, horas: primero ? 1 : 24, desde: new Date().toISOString(),
    nombre: tipo === "conversacion" ? "Seguir la conversación" : `${NOMBRE[tipo]} para terminar`,
    ...(tipo === "email" || tipo === "conversacion" ? { asunto: "{nombre}, te queda poco para terminar" } : {}),
    texto: "Hola {nombre}, has empezado «{formulario}» pero no lo has terminado. Puedes seguir justo por donde lo dejaste aquí:\n{enlace}",
  };
}

export function RecordatoriosEditor({ rs, poner, numeros, editor = true, calendario }: {
  rs: Recordatorio[]; poner: (rs: Recordatorio[]) => void; numeros: NumeroWa[]; editor?: boolean;
  /** En un calendario el enlace lleva a su página de reserva (sigue por donde lo dejó y elige hora). */
  calendario?: boolean;
}) {
  const set = (i: number, x: Partial<Recordatorio>) => poner(rs.map((a, j) => (j === i ? { ...a, ...x } : a)));
  return <>
    {rs.map((a, i) => {
      const ia = a.modo === "ia";
      return (
        <section key={a.id} className={"frm-bloque rce" + (a.activo === false ? " off" : "")}>
          <div className="bar">
            <span>{ICONO[a.tipo]}</span>
            <input type="text" className="crece" value={a.nombre ?? ""} disabled={!editor} onChange={(e) => set(i, { nombre: e.target.value })} placeholder="Nombre del mensaje" />
            <label className="frm-check"><input type="checkbox" checked={a.activo !== false} disabled={!editor} onChange={(e) => set(i, { activo: e.target.checked })} /> Activo</label>
            {editor && <button type="button" className="btn mini danger" onClick={() => poner(rs.filter((_, j) => j !== i))}>Borrar</button>}
          </div>
          <div className="frm-fila">
            <label>Esperar<select value={HORAS.some(([h]) => h === a.horas) ? a.horas : "otro"} disabled={!editor} onChange={(e) => e.target.value !== "otro" && set(i, { horas: Number(e.target.value) })}>
              {HORAS.map(([h, t]) => <option key={h} value={h}>{t}</option>)}{!HORAS.some(([h]) => h === a.horas) && <option value="otro">{a.horas} horas</option>}</select></label>
            <label>u horas exactas<input type="number" min={0.25} step={0.25} value={a.horas} disabled={!editor} onChange={(e) => set(i, { horas: Math.max(0.25, Number(e.target.value) || 1) })} /></label>
            <label>Y mandar por<select value={a.tipo} disabled={!editor} onChange={(e) => set(i, { tipo: e.target.value as Recordatorio["tipo"] })}>
              <option value="conversacion">Por donde estabais hablando</option><option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option><option value="email">Email</option></select></label>
            {a.tipo === "whatsapp" && <label>Desde el número<select value={a.numero ?? ""} disabled={!editor} onChange={(e) => set(i, { numero: e.target.value || undefined })}>
              <option value="">El principal</option>{numeros.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}</select></label>}
          </div>
          {a.tipo === "conversacion" && <small className="frm-mut">Sigue la conversación por el último canal por el que hablasteis: Instagram (si escribió en las últimas 24 horas) o WhatsApp, desde el mismo número. Si no teníais conversación, va por WhatsApp y, si no dejó teléfono, por email.</small>}
          {a.tipo === "instagram" && <small className="frm-mut">Solo llega a quien ya tiene conversación con vosotros por Instagram y os escribió en las últimas 24 horas (norma de Instagram). Si no, queda apuntado como no enviado.</small>}
          <div className="ge-radios rce-modo">
            <label><input type="radio" checked={!ia} disabled={!editor} onChange={() => set(i, { modo: "fijo" })} /> Texto fijo</label>
            <label><input type="radio" checked={ia} disabled={!editor} onChange={() => set(i, { modo: "ia", ia: { instrucciones: a.ia?.instrucciones ?? INSTRUCCIONES, conversacion: a.ia?.conversacion ?? true } })} /> Lo escribe la IA para cada persona</label>
          </div>
          {(a.tipo === "email" || a.tipo === "conversacion") && <label>Asunto{a.tipo === "conversacion" ? " (si acaba yendo por email)" : ""}<input type="text" value={a.asunto ?? ""} disabled={!editor} onChange={(e) => set(i, { asunto: e.target.value })} /></label>}
          {(a.tipo === "email" || a.tipo === "conversacion") && <SelectEnvioEmail valor={a.envio} editor={editor} onCambio={(v) => set(i, { envio: v })} />}
          {ia ? <>
            <label>Qué tiene que escribir la IA<textarea rows={3} value={a.ia?.instrucciones ?? ""} disabled={!editor} onChange={(e) => set(i, { ia: { ...a.ia, instrucciones: e.target.value } })} /></label>
            <label className="frm-check"><input type="checkbox" checked={!!a.ia?.conversacion} disabled={!editor} onChange={(e) => set(i, { ia: { ...a.ia, conversacion: e.target.checked } })} /> Antes de escribir, la IA lee su conversación con vosotros (Instagram y WhatsApp)</label>
            <label>Ejemplo o base (opcional)<textarea rows={3} value={a.texto} disabled={!editor} onChange={(e) => set(i, { texto: e.target.value })} /></label>
            <small className="frm-mut">La IA ve también sus respuestas del formulario y siempre añade al final el enlace para seguir{calendario ? " y reservar" : ""}.</small>
          </> : <>
            <label>Mensaje<textarea rows={4} value={a.texto} disabled={!editor} onChange={(e) => set(i, { texto: e.target.value })} /></label>
            <small className="frm-mut">Puedes usar {"{nombre}"} {"{formulario}"} {"{enlace}"} y *negrita*. {"{enlace}"} es el enlace para seguir por donde lo dejó{calendario ? " y reservar" : ""}: ponlo siempre.</small>
            {!a.texto.includes("{enlace}") && <small className="frm-aviso">Falta {"{enlace}"}: sin él no podrá seguir donde lo dejó.</small>}
          </>}
        </section>
      );
    })}
    {editor && <div className="frm-fila">
      <button type="button" className="btn mini" onClick={() => poner([...rs, nuevoRecordatorio("conversacion", !rs.length)])}>+ Por donde estabais hablando</button>
      <button type="button" className="btn mini" onClick={() => poner([...rs, nuevoRecordatorio("whatsapp", !rs.length)])}>+ Por WhatsApp</button>
      <button type="button" className="btn mini" onClick={() => poner([...rs, nuevoRecordatorio("instagram", !rs.length)])}>+ Por Instagram</button>
      <button type="button" className="btn mini" onClick={() => poner([...rs, nuevoRecordatorio("email", !rs.length)])}>+ Por email</button>
    </div>}
  </>;
}
