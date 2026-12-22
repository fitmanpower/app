"use client";
// Automatizaciones de un calendario: una pestaña por resultado de la agenda (cualifica, setteo, no cualifica) y otra para el equipo.
// En cada una, la línea de tiempo de siempre (al reservar → antes de la llamada → si no se presenta → si cambia o cancela)
// con tarjetas de mensaje: canal, cuándo, horas sin escribir, texto fijo o de la IA y «solo si no ha contestado».
import { useRef, useState } from "react";
import { RESULTADOS, VARIABLES_AVISO, resultadosDe, textoDefecto, type CanalAviso, type Momento, type Notificacion, type Persona, type Resultado } from "../logica";

type Pestana = Resultado | "equipo";
const LINEA: { k: Momento; t: string }[] = [
  { k: "reservada", t: "Al reservar" }, { k: "recordatorio", t: "Antes de la llamada" }, { k: "no_asiste", t: "Si no se presenta" },
  { k: "reagendada", t: "Si cambia la hora" }, { k: "cancelada", t: "Si cancela" },
];
/** Avisos al equipo (closer, setter o Slack); el resto van al lead. */
const esEquipo = (n: Notificacion) => n.canal === "slack" || n.para !== "lead";
const nombreRes = (r: Resultado) => RESULTADOS.find((x) => x.k === r)!.t;
/** Aviso al equipo puesto solo para algunos resultados: sale también en la pestaña de esos resultados. */
const soloAlgunos = (n: Notificacion) => resultadosDe(n).length < RESULTADOS.length;
/** Qué avisos salen en cada pestaña: en las de resultado, los del lead y los del equipo solo para ese resultado; en Equipo, todos los del equipo. */
const enPestana = (n: Notificacion, t: Pestana) => (t === "equipo" ? esEquipo(n) : resultadosDe(n).includes(t) && (!esEquipo(n) || soloAlgunos(n)));
/** Los que son solo de esa pestaña (para «Copiar los de…»). */
const soloDe = (n: Notificacion, r: Resultado) => resultadosDe(n).length === 1 && resultadosDe(n)[0] === r;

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

export type PestanaAvisos = Pestana;
export function EditorAvisos({ lista, onChange, equipo, editor, pestana, sinPestanas, vars }: { lista: Notificacion[]; onChange: (l: Notificacion[]) => void; equipo: Persona[]; editor: boolean;
  /** Pestaña elegida desde fuera (Automatizar prellamada); con sinPestanas no se pinta la barra de pestañas. */ pestana?: Pestana; sinPestanas?: boolean;
  /** Variables del lanzamiento, si el calendario va con un embudo. */ vars?: Record<string, string> }) {
  const [tabPropia, setTab] = useState<Pestana>("cualifica");
  const tab = pestana ?? tabPropia;
  const [abierta, setAbierta] = useState<string | null>(null);
  const cambiar = (id: string, c: Partial<Notificacion>) => onChange(lista.map((n) => (n.id === id ? { ...n, ...c } : n)));
  const enTab = enPestana;
  const anadir = (m: Momento) => {
    const equipoTab = tab === "equipo";
    const n: Notificacion = {
      id: nuevoId(), activo: true, momento: m, canal: "email", para: equipoTab ? "closer" : "lead", desde: "admin",
      enlaces: !equipoTab && m !== "cancelada" && m !== "no_asiste", ...(equipoTab ? {} : { resultado: [tab] }),
      ...(m === "recordatorio" ? { antes_min: 60, silencio: lista.find((x) => x.momento === "recordatorio" && x.silencio)?.silencio ?? null } : {}),
    };
    onChange([...lista, n]); setAbierta(n.id);
  };
  // Un mensaje que va a varios resultados se puede separar: este se queda solo en esta pestaña y los demás tienen su copia.
  const separar = (n: Notificacion) => {
    if (tab === "equipo") return;
    const otros = resultadosDe(n).filter((r) => r !== tab);
    onChange(lista.flatMap((x) => (x.id !== n.id ? [x] : [{ ...x, resultado: [tab], solo: undefined }, ...otros.map((r) => ({ ...x, id: nuevoId(), resultado: [r], solo: undefined }))])));
  };
  const copiarDe = (de: Resultado) => {
    if (tab === "equipo") return;
    const copias = lista.filter((n) => soloDe(n, de)).map((n) => ({ ...n, id: nuevoId(), resultado: [tab] as Resultado[] }));
    if (copias.length) onChange([...lista, ...copias]);
  };
  // Todos los emails de este calendario por la misma vía (Gmail conectado o gestor de envíos).
  const emails = lista.filter((n) => n.canal === "email");
  const vias = [...new Set(emails.map((n) => n.desde || "admin"))];
  const pestanas: { k: Pestana; t: string }[] = [...RESULTADOS.map((r) => ({ k: r.k as Pestana, t: `${r.i} ${r.t}` })), { k: "equipo", t: "👥 Equipo" }];
  const propios = (r: Resultado) => lista.filter((n) => soloDe(n, r)).length;
  return (
    <div className="av">
      {editor && emails.length > 0 && (!sinPestanas || tab === "equipo") && (
        <div className="av-todos">
          <span>Todos los emails salen por</span>
          <select value={vias.length === 1 ? vias[0] : ""} onChange={(e) => { const v = e.target.value; if (v) onChange(lista.map((n) => (n.canal === "email" ? { ...n, desde: v } : n))); }}>
            {vias.length !== 1 && <option value="">Cada aviso el suyo</option>}
            {desdeOpciones("email", equipo).map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}
          </select>
          <small>Gmail = sale de un correo vuestro; gestor de envíos = Resend, Brevo, SendGrid, Mailgun o Postmark (se conectan en Conexiones). Si falla, se prueba con el siguiente.</small>
        </div>
      )}
      {!sinPestanas && <div className="av-tabs" role="tablist">
        {pestanas.map((p) => (
          <button key={p.k} type="button" role="tab" aria-selected={tab === p.k} className={"av-tab" + (tab === p.k ? " on" : "")} onClick={() => { setTab(p.k); setAbierta(null); }}>
            {p.t}<span className="av-tab-n">{lista.filter((n) => n.activo && enTab(n, p.k)).length}</span>
          </button>
        ))}
      </div>}
      {!sinPestanas && <p className="av-tab-ayuda">{tab === "equipo"
        ? "Avisos al closer, al setter o a Slack. Por defecto salen en todas las llamadas; en cada uno puedes elegir solo un resultado."
        : `Lo que se manda (al lead, al closer, al setter o a Slack) cuando el formulario da «${nombreRes(tab)}». Sin formulario, la llamada cuenta como «Cualifica».`}</p>}
      {editor && tab !== "equipo" && (
        <div className="av-copiar">
          {RESULTADOS.filter((r) => r.k !== tab && propios(r.k) > 0).map((r) => (
            <button key={r.k} type="button" className="ge-mas" onClick={() => copiarDe(r.k)}>Copiar los de «{r.t}» ({propios(r.k)})</button>
          ))}
        </div>
      )}
      <ol className="av-linea">
        {LINEA.map((m) => {
          const de = lista.filter((n) => n.momento === m.k && enTab(n, tab))
            .sort((a, b) => (m.k === "recordatorio" ? (b.antes_min ?? 0) - (a.antes_min ?? 0) : (a.despues_min ?? 0) - (b.despues_min ?? 0)));
          return (
            <li key={m.k} className="av-grupo">
              <div className="av-grupo-t">{m.t}</div>
              {!de.length && <p className="av-vacio">Nada.</p>}
              {de.map((n) => (
                <Aviso key={n.id} vars={vars} n={n} tab={tab} equipo={equipo} editor={editor} abierta={abierta === n.id} onAbrir={() => setAbierta(abierta === n.id ? null : n.id)}
                  onCambio={(c) => cambiar(n.id, c)} onQuitar={() => onChange(lista.filter((x) => x.id !== n.id))} onSeparar={() => separar(n)} />
              ))}
              {editor && <button type="button" className="ge-mas" onClick={() => anadir(m.k)}>+ Añadir mensaje</button>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const cuandoTxt = (n: Notificacion) => n.momento === "recordatorio" ? `${antesTxt(n.antes_min)} antes` : (n.despues_min ?? 0) > 0 ? `a ${antesTxt(n.despues_min)}` : "al momento";

function Aviso({ n, vars, tab, equipo, editor, abierta, onAbrir, onCambio, onQuitar, onSeparar }: { n: Notificacion; vars?: Record<string, string>; tab: Pestana; equipo: Persona[]; editor: boolean; abierta: boolean; onAbrir: () => void; onCambio: (c: Partial<Notificacion>) => void; onQuitar: () => void; onSeparar: () => void }) {
  const equipoTab = tab === "equipo";
  const res = resultadosDe(n);
  const compartido = !equipoTab && res.length > 1;
  const d = n.despues_min ?? 0;
  const dFactor = d === 0 ? 60 : d % 1440 === 0 ? 1440 : d % 60 === 0 ? 60 : 1, dValor = d / dFactor;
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
          <b>{canal.t} · {cuandoTxt(n)}{n.modo === "ia" && n.para === "lead" && n.canal !== "slack" ? " · IA" : ""}</b>
          <span className="av-res">{resumen(n, equipo)}{equipoTab && res.length < 3 ? ` · solo ${res.map(nombreRes).join(" y ").toLowerCase()}` : ""}{compartido ? ` · también en ${res.filter((r) => r !== tab).map(nombreRes).join(" y ")}` : ""}{n.sin_respuesta ? " · si no ha contestado" : ""}</span>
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
            {n.canal !== "slack" && <label className="ge-campo">Para<select value={n.para} disabled={!editor} onChange={(e) => { const para = e.target.value as Notificacion["para"]; onCambio(para === "lead" ? { para } : { para, modo: "fijo", enlaces: false }); }}>
              {!equipoTab && <option value="lead">El lead</option>}<option value="closer">El closer de la llamada</option><option value="setter">El setter de la llamada</option></select></label>}
            <label className="ge-campo">Desde<select value={desde} disabled={!editor} onChange={(e) => onCambio({ desde: e.target.value === "otro" ? "https://hooks.slack.com/services/" : e.target.value })}>
              {desdeOpciones(n.canal, equipo).map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}</select></label>
            {n.momento === "recordatorio" && <label className="ge-campo">Cuánto antes<div className="ge-num av-antes">
              <input type="number" min={1} value={valor} disabled={!editor} onChange={(e) => onCambio({ antes_min: Math.max(1, Math.round(Number(e.target.value) || 1)) * factor })} />
              <select value={factor} disabled={!editor} onChange={(e) => onCambio({ antes_min: valor * Number(e.target.value) })}>
                <option value={1}>minutos</option><option value={60}>horas</option><option value={1440}>días</option></select></div></label>}
            {n.momento !== "recordatorio" && <label className="ge-campo">Cuándo<div className="ge-num av-antes">
              <input type="number" min={0} value={dValor} disabled={!editor} onChange={(e) => onCambio({ despues_min: Math.max(0, Math.round(Number(e.target.value) || 0)) * dFactor })} />
              <select value={dFactor} disabled={!editor} onChange={(e) => onCambio({ despues_min: dValor * Number(e.target.value) })}>
                <option value={1}>min después</option><option value={60}>h después</option><option value={1440}>días después</option></select></div>
              <small>{d === 0 ? "0 = al momento" : `Sale a ${antesTxt(d)}${n.momento === "reservada" || n.momento === "reagendada" ? ", si la llamada sigue en pie" : n.momento === "no_asiste" ? ", si sigue como «no se presentó»" : ", si sigue cancelada"}.`}</small></label>}
            {equipoTab && <label className="ge-campo">Llamadas<select value={res.length === 3 ? "todas" : res[0]} disabled={!editor}
              onChange={(e) => onCambio({ resultado: e.target.value === "todas" ? undefined : [e.target.value as Resultado], solo: undefined })}>
              <option value="todas">Todas</option>{RESULTADOS.map((r) => <option key={r.k} value={r.k}>Solo si {r.t.toLowerCase()}</option>)}</select></label>}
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
          {compartido && <p className="av-nota">Este mensaje es el mismo en {res.map(nombreRes).join(", ")}: si lo cambias, cambia en todas.{editor && <> <button type="button" className="ge-mas" onClick={onSeparar}>Hacer uno propio para «{nombreRes(tab as Resultado)}»</button></>}</p>}
          {!equipoTab && soloAlgunos(n) && esEquipo(n) && <p className="av-nota">Aviso al equipo solo para «{res.map(nombreRes).join("» y «")}». También sale en la pestaña «Avisos al equipo».</p>}
          {!equipoTab && <label className="av-check"><input type="checkbox" checked={!!n.sin_respuesta} disabled={!editor} onChange={(e) => onCambio({ sin_respuesta: e.target.checked })} />
            Solo si no nos ha contestado desde que reservó</label>}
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
            .map((v) => <button key={v.k} type="button" title={v.t} onClick={() => insertar(v.k)}>{`{${v.k}}`}</button>)}
            {Object.entries(vars ?? {}).filter(([k]) => !VARIABLES_AVISO.some((v) => v.k === k)).map(([k, v]) => <button key={k} type="button" title={`Del lanzamiento: ${v}`} onClick={() => insertar(k)}>{`🔁 {${k}}`}</button>)}</div>}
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
