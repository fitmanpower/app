"use client";
// Notificaciones de un calendario: qué se manda, cuándo, a quién, desde qué cuenta y con qué texto.
import { useRef, useState } from "react";
import { MOMENTOS, VARIABLES_AVISO, textoDefecto, type CanalAviso, type Momento, type Notificacion, type Persona } from "../logica";

const CANALES: { k: CanalAviso; t: string; i: string }[] = [
  { k: "email", t: "Email", i: "✉️" }, { k: "whatsapp", t: "WhatsApp", i: "💬" }, { k: "slack", t: "Slack", i: "#" },
];
const nuevoId = () => Math.random().toString(36).slice(2, 9);
const antesTxt = (m = 0) => (m % 1440 === 0 ? `${m / 1440} día${m === 1440 ? "" : "s"}` : m % 60 === 0 ? `${m / 60} h` : `${m} min`);

function desdeOpciones(canal: CanalAviso, equipo: Persona[]) {
  if (canal === "email") return [
    { k: "admin", t: "Tu Gmail (el elegido en Conexiones)" },
    { k: "closer", t: "Gmail del closer de la llamada" },
    ...equipo.filter((p) => p.google?.conectado && p.google.email).map((p) => ({ k: p.google.email!.toLowerCase(), t: `${p.nombre} · ${p.google.email}` })),
    { k: "gestor", t: "Gestor de envíos conectado (Resend, Brevo…)" },
    { k: "resend", t: "Resend (agenda@avisos.fitmanpower.com)" },
    { k: "brevo", t: "Brevo" }, { k: "sendgrid", t: "SendGrid" }, { k: "mailgun", t: "Mailgun" }, { k: "postmark", t: "Postmark" },
  ];
  if (canal === "whatsapp") return [{ k: "empresa", t: "Número de la empresa" }, { k: "closer", t: "Número del closer de la llamada" }];
  return [{ k: "", t: "Slack de Conexiones" }, { k: "otro", t: "Otro canal (webhook de Slack)" }];
}
function resumen(n: Notificacion, equipo: Persona[]) {
  const para = n.canal === "slack" ? "Equipo" : n.para === "lead" ? "Lead" : n.para === "setter" ? "Setter" : "Closer";
  const d = desdeOpciones(n.canal, equipo).find((o) => o.k === (n.canal === "slack" && n.desde ? "otro" : n.desde ?? (n.canal === "email" ? "admin" : n.canal === "whatsapp" ? "empresa" : "")));
  return `${para}${d ? ` · desde ${d.t.split(" (")[0].replace(/^Tu /, "tu ")}` : ""}`;
}

export function EditorAvisos({ lista, onChange, equipo, editor }: { lista: Notificacion[]; onChange: (l: Notificacion[]) => void; equipo: Persona[]; editor: boolean }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const cambiar = (id: string, c: Partial<Notificacion>) => onChange(lista.map((n) => (n.id === id ? { ...n, ...c } : n)));
  const anadir = (m: Momento) => {
    const n: Notificacion = { id: nuevoId(), activo: true, momento: m, canal: "email", para: "lead", desde: "admin", enlaces: m !== "cancelada" && m !== "no_asiste", ...(m === "recordatorio" ? { antes_min: 60, silencio: lista.find((x) => x.momento === "recordatorio" && x.silencio)?.silencio ?? null } : {}) };
    onChange([...lista, n]); setAbierta(n.id);
  };
  // Todos los emails de este calendario por la misma vía (Gmail conectado o gestor de envíos).
  const emails = lista.filter((n) => n.canal === "email");
  const vias = [...new Set(emails.map((n) => n.desde || "admin"))];
  return (
    <div className="av">
      {editor && emails.length > 0 && (
        <div className="av-todos">
          <span>Todos los emails salen por</span>
          <select value={vias.length === 1 ? vias[0] : ""} onChange={(e) => { const v = e.target.value; if (v) onChange(lista.map((n) => (n.canal === "email" ? { ...n, desde: v } : n))); }}>
            {vias.length !== 1 && <option value="">Cada aviso el suyo</option>}
            {desdeOpciones("email", equipo).map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}
          </select>
          <small>Gmail = sale de un correo vuestro; gestor de envíos = Resend, Brevo, SendGrid, Mailgun o Postmark (se conectan en Conexiones). Si falla, se prueba con el siguiente.</small>
        </div>
      )}
      {MOMENTOS.map((m) => {
        const de = lista.filter((n) => n.momento === m.k).sort((a, b) => (b.antes_min ?? 0) - (a.antes_min ?? 0));
        return (
          <div key={m.k} className="av-grupo">
            <div className="av-grupo-t">{m.t}</div>
            {!de.length && <p className="av-vacio">Sin avisos.</p>}
            {de.map((n) => (
              <Aviso key={n.id} n={n} equipo={equipo} editor={editor} abierta={abierta === n.id} onAbrir={() => setAbierta(abierta === n.id ? null : n.id)}
                onCambio={(c) => cambiar(n.id, c)} onQuitar={() => onChange(lista.filter((x) => x.id !== n.id))} />
            ))}
            {editor && <button type="button" className="ge-mas" onClick={() => anadir(m.k)}>+ Añadir aviso</button>}
          </div>
        );
      })}
    </div>
  );
}

function Aviso({ n, equipo, editor, abierta, onAbrir, onCambio, onQuitar }: { n: Notificacion; equipo: Persona[]; editor: boolean; abierta: boolean; onAbrir: () => void; onCambio: (c: Partial<Notificacion>) => void; onQuitar: () => void }) {
  const texto = useRef<HTMLTextAreaElement>(null);
  const def = textoDefecto(n);
  const canal = CANALES.find((c) => c.k === n.canal)!;
  const desde = n.canal === "slack" ? (n.desde ? "otro" : "") : n.desde ?? (n.canal === "email" ? "admin" : "empresa");
  const m = n.antes_min ?? 60;
  const factor = m % 1440 === 0 ? 1440 : m % 60 === 0 ? 60 : 1, valor = m / factor;
  const insertar = (v: string) => {
    const el = texto.current, actual = n.texto ?? def.texto;
    const pos = el ? el.selectionStart : actual.length;
    onCambio({ texto: actual.slice(0, pos) + `{${v}}` + actual.slice(pos) });
  };
  return (
    <div className={"av-item" + (n.activo ? "" : " off")}>
      <div className="av-cab">
        <label className="ge-switch" title={n.activo ? "Activo" : "Desactivado"}><input type="checkbox" checked={n.activo} disabled={!editor} onChange={(e) => onCambio({ activo: e.target.checked })} /><span /></label>
        <button type="button" className="av-abrir" onClick={onAbrir}>
          <span className="av-canal">{canal.i}</span>
          <b>{canal.t}{n.momento === "recordatorio" ? ` · ${antesTxt(n.antes_min)} antes` : ""}{n.modo === "ia" && n.para === "lead" && n.canal !== "slack" ? " · IA" : ""}</b>
          <span className="av-res">{resumen(n, equipo)}{n.solo && n.solo !== "todas" ? (n.solo === "cualifica" ? " · solo si cualifica" : " · solo si no cualifica") : ""}</span>
          <span className="av-flecha">{abierta ? "⌃" : "⌄"}</span>
        </button>
        {editor && <button type="button" className="ge-ico" aria-label="Quitar aviso" onClick={onQuitar}>🗑</button>}
      </div>
      {abierta && (
        <div className="av-cuerpo">
          <div className="av-fila">
            <label className="ge-campo">Canal<select value={n.canal} disabled={!editor} onChange={(e) => {
              const c = e.target.value as CanalAviso;
              onCambio({ canal: c, desde: c === "email" ? "admin" : c === "whatsapp" ? "empresa" : "", ...(c === "slack" ? { para: "closer" as const, enlaces: false } : {}) });
            }}>{CANALES.map((c) => <option key={c.k} value={c.k}>{c.t}</option>)}</select></label>
            {n.canal !== "slack" && <label className="ge-campo">Para<select value={n.para} disabled={!editor} onChange={(e) => onCambio({ para: e.target.value as Notificacion["para"] })}>
              <option value="lead">El lead</option><option value="closer">El closer de la llamada</option><option value="setter">El setter de la llamada</option></select></label>}
            <label className="ge-campo">Desde<select value={desde} disabled={!editor} onChange={(e) => onCambio({ desde: e.target.value === "otro" ? "https://hooks.slack.com/services/" : e.target.value })}>
              {desdeOpciones(n.canal, equipo).map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}</select></label>
            {n.momento === "recordatorio" && <label className="ge-campo">Cuánto antes<div className="ge-num av-antes">
              <input type="number" min={1} value={valor} disabled={!editor} onChange={(e) => onCambio({ antes_min: Math.max(1, Math.round(Number(e.target.value) || 1)) * factor })} />
              <select value={factor} disabled={!editor} onChange={(e) => onCambio({ antes_min: valor * Number(e.target.value) })}>
                <option value={1}>minutos</option><option value={60}>horas</option><option value={1440}>días</option></select></div></label>}
            <label className="ge-campo">Llamadas<select value={n.solo ?? "todas"} disabled={!editor} onChange={(e) => onCambio({ solo: e.target.value as Notificacion["solo"] })}>
              <option value="todas">Todas</option><option value="cualifica">Solo si cualifica</option><option value="no_cualifica">Solo si no cualifica</option></select></label>
          </div>
          {n.momento === "recordatorio" && (
            <div className="av-silencio">
              <label className="av-check"><input type="checkbox" checked={!!n.silencio} disabled={!editor}
                onChange={(e) => onCambio({ silencio: e.target.checked ? { desde: "22:00", hasta: "09:00" } : null })} />
                Horas en las que no se escribe</label>
              {n.silencio && <div className="av-fila">
                <label className="ge-campo">Desde las<input type="time" value={n.silencio.desde} disabled={!editor} onChange={(e) => onCambio({ silencio: { ...n.silencio!, desde: e.target.value } })} /></label>
                <label className="ge-campo">Hasta las<input type="time" value={n.silencio.hasta} disabled={!editor} onChange={(e) => onCambio({ silencio: { ...n.silencio!, hasta: e.target.value } })} /></label>
              </div>}
              {n.silencio && <small>Si toca dentro de esas horas (hora {n.para === "lead" && n.canal !== "slack" ? "del lead" : "de España"}), se manda al acabar. Si para entonces ya habría empezado la llamada, se manda un poco antes de que empiecen.</small>}
            </div>
          )}
          {n.canal === "slack" && desde === "otro" && <label className="ge-campo">Webhook del canal de Slack<input type="url" value={n.desde ?? ""} disabled={!editor} placeholder="https://hooks.slack.com/services/…" onChange={(e) => onCambio({ desde: e.target.value })} />
            <small>En Slack: Apps › Incoming Webhooks › Add to Slack › elige el canal y copia la URL.</small></label>}
          {n.canal === "whatsapp" && <p className="av-nota">Sale desde los números conectados en <a href="/configuracion/conexiones?h=whatsapp">Conexiones › WhatsApp</a>. «Número del closer» usa el número de ese closer y, si no tiene, el principal de la empresa.</p>}
          {n.canal === "email" && <label className="ge-campo">Asunto<input type="text" value={n.asunto ?? def.asunto} disabled={!editor} onChange={(e) => onCambio({ asunto: e.target.value })} /></label>}
          {n.para === "lead" && n.canal !== "slack" && (
            <div className="ge-radios av-modo">
              <label><input type="radio" checked={n.modo !== "ia"} disabled={!editor} onChange={() => onCambio({ modo: "fijo" })} /> Texto fijo</label>
              <label><input type="radio" checked={n.modo === "ia"} disabled={!editor} onChange={() => onCambio({ modo: "ia", ia: { conversacion: true, ...(n.ia ?? {}) } })} /> Lo escribe la IA para cada lead</label>
            </div>
          )}
          {n.modo === "ia" && n.para === "lead" && n.canal !== "slack" && <>
            <label className="ge-campo">Qué tiene que decir la IA<textarea rows={3} value={n.ia?.instrucciones ?? ""} disabled={!editor}
              placeholder="Ej.: recuérdale su llamada del {cuando}, que se conecte 5 min antes desde un sitio tranquilo y, si en la conversación nos contó algo, menciónalo."
              onChange={(e) => onCambio({ ia: { ...(n.ia ?? {}), instrucciones: e.target.value } })} /></label>
            <label className="av-check"><input type="checkbox" checked={n.ia?.conversacion !== false} disabled={!editor} onChange={(e) => onCambio({ ia: { ...(n.ia ?? {}), conversacion: e.target.checked } })} />
              Que lea antes su conversación con nosotros (y sus respuestas del formulario)</label>
            <small className="av-ayuda">El texto de abajo le sirve de ejemplo o base. Si la IA falla, sale ese texto tal cual.</small>
          </>}
          <label className="ge-campo">{n.modo === "ia" && n.para === "lead" && n.canal !== "slack" ? "Texto de ejemplo (y de reserva)" : "Texto"}<textarea ref={texto} rows={6} value={n.texto ?? def.texto} disabled={!editor} onChange={(e) => onCambio({ texto: e.target.value })} />
            <small>*negrita* y _cursiva_. Pulsa una variable para meterla donde está el cursor.</small></label>
          {editor && <div className="av-vars">{VARIABLES_AVISO.filter((v) => n.para === "lead" && n.canal !== "slack" ? !["ficha", "titulo", "no_cualifica", "setter"].includes(v.k) : true)
            .map((v) => <button key={v.k} type="button" title={v.t} onClick={() => insertar(v.k)}>{`{${v.k}}`}</button>)}</div>}
          {(n.texto != null || n.asunto != null) && editor && <button type="button" className="ge-mas" onClick={() => onCambio({ texto: undefined, asunto: undefined })}>Volver al texto por defecto</button>}
          {n.para === "lead" && n.canal !== "slack" && n.momento !== "cancelada" && n.momento !== "no_asiste" && (
            <label className="av-check"><input type="checkbox" checked={!!n.enlaces} disabled={!editor} onChange={(e) => onCambio({ enlaces: e.target.checked })} />
              Añadir enlaces para cambiar la hora o cancelar (siempre piden el motivo)</label>
          )}
        </div>
      )}
    </div>
  );
}
