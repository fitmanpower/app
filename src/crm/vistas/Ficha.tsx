"use client";
// Ficha de una persona en el CRM: de dónde vino (reel, anuncio y ángulo), su setting, sus llamadas, su paso a cliente y el historial,
// con la conversación al lado. Cada puesto ve las partes que le tocan.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { estadoDe } from "@/ventas/logica";
import { buscarCliente, guardarPersona, leerPersona, leerTodoPersona, type Reel, type TodoPersona } from "../datos";
import { cerradaSi, colorEstado, entre, euros, fDia, fHora, fuenteTxt, nombreDe, type LlamadaCrm, type PersonaCrm } from "../tipos";
import { Chip, Etapa, useVistasCrm } from "./Cabecera";
import { Conversacion } from "./Conversacion";

function Dl({ filas }: { filas: [string, React.ReactNode][] }) {
  const f = filas.filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (!f.length) return null;
  return <dl className="crm-dl">{f.map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

function ReelFila({ r, ult, cta, at }: { r: Reel | undefined; ult: boolean; cta: string | null; at: string }) {
  return (
    <div className={"crm-reel" + (ult ? " ult" : "")}>
      {r?.portada || r?.thumbnail_url ? <img src={r.portada ?? r.thumbnail_url ?? ""} alt="" loading="lazy" /> : <img alt="" />}
      <div>
        {ult && <div className="m" style={{ fontWeight: 700, color: "var(--ink)" }}>Se le atribuye la venta / agenda</div>}
        <div className="t">{r?.caption ?? "Publicación sin texto"}</div>
        <div className="m">
          {[r?.idea && `Idea: ${r.idea}`, r?.gancho && `Gancho: ${r.gancho}`, cta && `Palabra: ${cta}`, `Escribió el ${fDia(at)}`].filter(Boolean).join(" · ")}
          {r?.permalink && <> · <a href={r.permalink} target="_blank" rel="noreferrer">Ver en Instagram ↗</a></>}
        </div>
      </div>
    </div>
  );
}

function Llamada({ l, veNotas }: { l: LlamadaCrm; veNotas: boolean }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <div className="crm-llam">
      <div className="crm-llam-cab">
        <b>{fHora(l.llamada_at)}</b>
        <Chip t={l.estado} c={colorEstado(l.estado)} />
        {cerradaSi(l) && <Chip t={l.cerrada === "Depósito" ? "Depósito" : "Cerrada"} c="#1d8a4b" />}
        {l.cerrada && !cerradaSi(l) && <span className="m">{l.cerrada}</span>}
      </div>
      <Dl filas={[
        ["Reservó", fHora(l.agenda_at)], ["Closer", l.closer], ["Setter", l.setter], ["Sistema", [l.sistema, l.subtipo].filter(Boolean).join(" · ")],
        ["Oferta", l.oferta], ["Contratado", l.contratado ? euros(l.contratado) : null], ["Cobrado", l.recolectado ? euros(l.recolectado) : null],
        ["Pago", l.pago_at ? fDia(l.pago_at) + (l.pago_fup ? " (en follow up)" : "") : null], ["Follow up", [l.fup, l.fup_at && fDia(l.fup_at)].filter(Boolean).join(" · ")],
      ]} />
      {veNotas && l.observaciones && (
        <>
          {abierta ? <div className="crm-obs">{l.observaciones}</div> : <div className="crm-obs" style={{ maxHeight: 80, overflow: "hidden" }}>{l.observaciones.slice(0, 260)}{l.observaciones.length > 260 ? "…" : ""}</div>}
          {l.observaciones.length > 260 && <button className="crm-mas" onClick={() => setAbierta(!abierta)}>{abierta ? "Ver menos" : "Ver todas las notas"}</button>}
        </>
      )}
    </div>
  );
}

type Evento = { at: string; t: string; d?: string; c: string };
function historial(p: PersonaCrm, todo: TodoPersona): Evento[] {
  const ev: Evento[] = [];
  for (const c of todo.convs) {
    ev.push({ at: c.primer_at, t: `Escribe por Instagram (${fuenteTxt(c.fuente)}${c.subtipo ? " · " + c.subtipo : ""})`, c: "#8a8a8a" });
    if (c.respuesta_at) ev.push({ at: c.respuesta_at, t: "Responde a la primera pregunta", d: entre(c.primer_at, c.respuesta_at), c: "#257de0" });
    if (c.propuesta_at) ev.push({ at: c.propuesta_at, t: "Le proponemos la llamada", c: "#6a4ce2" });
    if (c.enlace_at) ev.push({ at: c.enlace_at, t: "Le enviamos el enlace para reservar", c: "#0e9fb5" });
    if (c.agenda_aviso_at) ev.push({ at: c.agenda_aviso_at, t: "Dice en el chat que ha reservado", c: "#f47230" });
  }
  for (const t of todo.toques) if (!todo.convs.some((c) => c.primer_at === t.at)) ev.push({ at: t.at, t: `Vuelve a escribir por una publicación${t.cta ? " (" + t.cta + ")" : ""}`, c: "#8a8a8a" });
  for (const l of todo.llamadas) {
    if (l.agenda_at) ev.push({ at: l.agenda_at, t: "Reserva llamada", d: [l.sistema, l.atribucion?.Canal].filter(Boolean).join(" · "), c: "#f47230" });
    if (l.llamada_at) ev.push({ at: l.llamada_at, t: `Llamada: ${l.estado ?? "sin estado"}${cerradaSi(l) ? " · cerrada" : ""}`, d: l.closer ?? undefined, c: colorEstado(l.estado) });
    if (l.pago_at) ev.push({ at: l.pago_at + "T12:00:00", t: `Pago${l.contratado ? " · " + euros(l.contratado) : ""}`, d: l.oferta ?? undefined, c: "#1d8a4b" });
    if (l.inicio_programa) ev.push({ at: l.inicio_programa + "T12:00:00", t: "Empieza el programa", d: l.coach ?? undefined, c: "#1d8a4b" });
  }
  for (const c of todo.citas) {
    ev.push({ at: c.created_at, t: "Reserva llamada en la app", d: c.enlace ?? undefined, c: "#f47230" });
    ev.push({ at: c.inicio, t: `Llamada: ${estadoDe(c.estado).t}`, c: estadoDe(c.estado).color ?? "#8a8a8a" });
  }
  void p;
  return ev.filter((e) => e.at).sort((a, b) => b.at.localeCompare(a.at));
}

export function Ficha({ id }: { id: string }) {
  const { sesion, editor, aviso } = useMarketing();
  const vistas = useVistasCrm().map((v) => v.k);
  const todoVe = vistas.includes("crm_todos");
  const ve = { setting: todoVe || vistas.includes("crm_setting"), llamadas: todoVe || vistas.includes("crm_llamadas"), cliente: todoVe || vistas.includes("crm_clientes") };
  const volver = vistas[0] ? `/crm/${vistas[0].replace("crm_", "")}` : "/crm";
  const chatArriba = useSearchParams().get("chat") === "1";
  const [p, setP] = useState<PersonaCrm | null | undefined>(undefined);
  const [todo, setTodo] = useState<TodoPersona | null>(null);
  const [notas, setNotas] = useState("");
  const [clientePorEmail, setClientePorEmail] = useState<{ id: string; nombre: string } | null>(null);

  useEffect(() => {
    leerPersona(id).then((x) => { setP(x); setNotas(x?.notas ?? ""); }, (e) => aviso(e.message));
    leerTodoPersona(sesion.empresaId, id).then(setTodo, (e) => aviso("No se pudo leer todo: " + e.message));
  }, [id, sesion.empresaId, aviso]);
  // Su ficha en Clientes: la enlazada o, si no, la que tenga su email.
  useEffect(() => {
    if (p && !p.cliente_id) buscarCliente(sesion.empresaId, p.email, null).then(setClientePorEmail, () => {});
  }, [p, sesion.empresaId]);
  const cliente = p?.cliente_id ? { id: p.cliente_id, nombre: nombreDe(p) } : clientePorEmail;

  const ev = useMemo(() => (p && todo ? historial(p, todo) : []), [p, todo]);
  if (p === undefined) return <p className="crm-vacio">Cargando…</p>;
  if (!p) return <p className="crm-vacio">No existe esta persona. <Link href={volver}>Volver</Link></p>;
  if (!vistas.length) return <p className="crm-vacio">No tienes acceso al CRM.</p>;

  const llamadas = todo?.llamadas ?? [];
  const ult = llamadas[0];
  const atr = llamadas.find((l) => Object.keys(l.atribucion ?? {}).length)?.atribucion ?? {};
  const cuali = llamadas.find((l) => Object.keys(l.cualificacion ?? {}).length)?.cualificacion ?? {};
  const respuestasApp = todo?.citas.find((c) => c.respuestas?.length)?.respuestas ?? [];
  const toques = todo?.toques ?? [];
  const docs = llamadas.filter((l) => l.conversacion_url).map((l) => ({ url: l.conversacion_url!, t: `Documento (llamada ${fDia(l.llamada_at)})` }));
  const venta = llamadas.find((l) => cerradaSi(l));

  const guardarNotas = async () => {
    try { await guardarPersona(p.id, { notas }); aviso("Notas guardadas"); } catch (e) { aviso((e as Error).message); }
  };

  const chat = <Conversacion personaId={p.id} tieneIg={!!todo?.convs.length} docs={docs} />;
  return (
    <>
      <Link href={volver} className="crm-volver">‹ CRM</Link>
      <div className="crm-per">
        <h1>{nombreDe(p)}</h1>
        <Etapa k={p.etapa} />
        <div className="crm-datos">
          {p.instagram && <a href={`https://instagram.com/${p.instagram}`} target="_blank" rel="noreferrer">@{p.instagram}</a>}
          {p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}
          {p.telefono && <a href={`https://wa.me/${p.telefono.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{p.telefono}</a>}
          {p.primer_at && <span>Primer contacto: {fHora(p.primer_at)}</span>}
        </div>
      </div>
      {chatArriba && <div style={{ marginBottom: 14 }} className="crm-solo-movil" />}
      <div className="crm-ficha">
        <div>
          <section className="crm-sec">
            <h2>📍 De dónde viene</h2>
            <Dl filas={[
              ["Canal", p.canal], ["Entró por", p.fuente ? fuenteTxt(p.fuente) : null], ["Palabra / lead magnet", p.palabra],
              ["Anuncio", atr.Anuncio ?? p.anuncio], ["Ángulo", atr["Ángulo anuncio"] ?? atr["Ángulo"] ?? p.angulo], ["Campaña", atr["Campaña"] ?? p.campana],
              ["Conjunto", atr["Audiencia (conjunto)"]], ["Frío / templado", atr["Frío/Templado"]], ["Protagonista", atr.Protagonista],
              ["Atribución", atr["Tipo de atribución"]], ["Detalle", atr["Anuncio origen"]],
              ["Enlace del anuncio", atr["Enlace anuncio"]?.startsWith("http") ? <a href={atr["Enlace anuncio"]} target="_blank" rel="noreferrer">Ver anuncio ↗</a> : null],
              ["Registro → agenda", atr["Registro→agenda (h)"] ? atr["Registro→agenda (h)"] + " h" : null],
            ]} />
            {!!toques.length && (
              <>
                <h3 style={{ fontSize: 13, margin: "14px 0 4px" }}>Publicaciones por las que escribió</h3>
                {[...toques].reverse().map((t) => <ReelFila key={t.conv_id + t.ig_media_id + t.at} r={todo?.reels[t.ig_media_id]} ult={t.ig_media_id === p.reel_id} cta={t.cta} at={t.at} />)}
              </>
            )}
          </section>

          {ve.setting && !!todo?.convs.length && (
            <section className="crm-sec">
              <h2>💬 Setting</h2>
              {todo.convs.map((c) => (
                <ul key={c.conv_id} className="crm-linea">
                  {([["Primer contacto", c.primer_at, null], ["Primera respuesta", c.respuesta_at, c.primer_at], ["Propuesta de llamada", c.propuesta_at, c.respuesta_at],
                    ["Enlace enviado", c.enlace_at, c.propuesta_at], ["Agenda", c.agenda_at ?? c.agenda_aviso_at, c.enlace_at]] as [string, string | null, string | null][]).map(([t, at, antes]) => (
                    <li key={t} className={at ? "on" : ""}><span className="pt" /><span><b>{t}</b>{at && <span className="cu"> · {fHora(at)}</span>}</span><span className="cu">{at && antes ? "+" + entre(antes, at) : ""}</span></li>
                  ))}
                </ul>
              ))}
              <Dl filas={[["Setter", p.setter ?? ult?.setter]]} />
            </section>
          )}

          {ve.llamadas && (!!llamadas.length || !!todo?.citas.length) && (
            <section className="crm-sec">
              <h2>📞 Llamadas</h2>
              {todo?.citas.map((c) => (
                <div key={c.id} className="crm-llam">
                  <div className="crm-llam-cab"><b>{fHora(c.inicio)}</b><Chip t={estadoDe(c.estado).t} c={estadoDe(c.estado).color ?? "#8a8a8a"} /><span className="m">Reservada en la app</span></div>
                  <Dl filas={[["Reservó", fHora(c.created_at)], ["Setter", c.setter], ["Enlace", c.enlace]]} />
                </div>
              ))}
              {llamadas.map((l) => <Llamada key={l.id} l={l} veNotas />)}
            </section>
          )}

          {(ve.llamadas || ve.cliente) && (Object.keys(cuali).length > 0 || respuestasApp.length > 0 || ult?.avatar) && (
            <section className="crm-sec">
              <h2>📝 Cualificación</h2>
              <Dl filas={[...Object.entries(cuali) as [string, string][], ...respuestasApp.map((r) => [r.titulo, Array.isArray(r.valor) ? r.valor.join(", ") : r.valor] as [string, string]), ["Avatar", ult?.avatar ?? null]]} />
            </section>
          )}

          {ve.cliente && (p.etapa === "cliente" || venta) && (
            <section className="crm-sec">
              <h2>🏋️ Cliente<span className="sp" />{cliente && <Link className="btn" href={`/clientes/ficha/${cliente.id}/planificacion`}>Abrir ficha de cliente</Link>}</h2>
              <Dl filas={[["Coach", p.coach ?? venta?.coach], ["Compra", venta?.pago_at ? fDia(venta.pago_at) : fDia(p.venta_at)], ["Oferta", venta?.oferta],
                ["Importe", euros(p.importe)], ["Inicio del programa", venta?.inicio_programa ? fDia(venta.inicio_programa) : null], ["Objetivo y notas", venta?.objetivo]]} />
              {!cliente && <p className="crm-pronto">Aún no tiene ficha en Clientes con este email.</p>}
              <p className="crm-pronto">Próximamente aquí: evolución de peso, entrenos, seguimientos y fotos, y enlazarlo con el contenido para casos de éxito.</p>
            </section>
          )}

          <section className="crm-sec">
            <h2>🕑 Historial</h2>
            {!todo ? <p className="crm-pronto">Cargando…</p> : !ev.length ? <p className="crm-pronto">Sin movimientos.</p> : (
              <ul className="crm-hist">
                {ev.map((e, i) => <li key={i} style={{ "--c": e.c } as React.CSSProperties}><b>{e.t}</b>{e.d && <span className="cu"> · {e.d}</span>}<div className="cu">{fHora(e.at)}</div></li>)}
              </ul>
            )}
          </section>

          <section className="crm-sec">
            <h2>🗒️ Notas</h2>
            <textarea className="crm-notas" value={notas} onChange={(e) => setNotas(e.target.value)} disabled={!editor} placeholder="Notas internas sobre esta persona" />
            {editor && notas !== (p.notas ?? "") && <button className="btn primary" onClick={guardarNotas} style={{ marginTop: 8 }}>Guardar notas</button>}
          </section>
        </div>
        {chat}
      </div>
    </>
  );
}
