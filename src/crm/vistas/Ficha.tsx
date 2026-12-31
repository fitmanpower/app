"use client";
// Ficha de una persona en el CRM: de dónde vino (reel, anuncio y ángulo), su setting, sus llamadas, su paso a cliente y el historial,
// con la conversación al lado. Cada puesto ve las partes que le tocan.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { estadoDe } from "@/ventas/logica";
import { buscarCliente, guardarPersona, leerPersona, leerTodoPersona, type Reel, type TodoPersona } from "../datos";
import { cerradaSi, colorEstado, entre, euros, fDia, fHora, fuenteTxt, nombreDe, origenPersona, viaDe, viaTxt, type LlamadaCrm, type PersonaCrm, type Via } from "../tipos";
import { duracion, ESTADOS_GRAB, grabacionesDePersona, TEMPERATURA, type GrabacionFila } from "../grabaciones";
import { Chip, Etapa, useApartadosCrm } from "./Cabecera";
import { Conversacion } from "./Conversacion";
import { ContratosPersona } from "@/productos/contratos/ContratosPersona";
import { ProgramasPersona } from "@/productos/ProgramasPersona";

function Dl({ filas }: { filas: [string, React.ReactNode][] }) {
  const f = filas.filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (!f.length) return null;
  return <dl className="crm-dl">{f.map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

/** Enlace para ver la publicación dentro de la app (el reproductor de Instagram). */
const embedDe = (permalink: string | null) => {
  const m = permalink?.match(/instagram\.com\/(?:[\w.]+\/)?(reel|p|tv)\/([\w-]+)/);
  return m ? `https://www.instagram.com/${m[1] === "tv" ? "p" : m[1]}/${m[2]}/embed/captioned/` : null;
};

/** El reel en grande: el vídeo (reproductor de Instagram) y al lado su idea, gancho y texto. */
function VerReel({ r, onCerrar }: { r: Reel; onCerrar: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCerrar]);
  const emb = embedDe(r.permalink);
  return (
    <div className="crm-modal" role="dialog" aria-modal="true" aria-label="Reel" onClick={onCerrar}>
      <div className="crm-modal-caja" onClick={(e) => e.stopPropagation()}>
        <button className="crm-modal-x" onClick={onCerrar} aria-label="Cerrar">✕</button>
        <div className="crm-verreel">
          {emb ? <iframe src={emb} title="Reel" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /> : <img src={r.portada ?? r.thumbnail_url ?? ""} alt="" />}
          <div>
            <dl className="crm-dl">
              <dt>Idea</dt><dd>{r.idea ?? "Sin idea asignada"}</dd>
              <dt>Gancho</dt><dd>{r.gancho ?? "—"}</dd>
              {r.publicado && <><dt>Publicado</dt><dd>{fDia(r.publicado)}</dd></>}
              {r.alcance != null && <><dt>Alcance</dt><dd>{r.alcance.toLocaleString("es-ES")}</dd></>}
            </dl>
            {r.caption && <p className="crm-obs" style={{ maxHeight: 320 }}>{r.caption}</p>}
            {r.permalink && <a className="btn ghost" style={{ marginTop: 10 }} href={r.permalink} target="_blank" rel="noreferrer">Abrir en Instagram ↗</a>}
          </div>
        </div>
      </div>
    </div>
  );
}

function ReelFila({ r, ult, cta, at, onVer }: { r: Reel | undefined; ult: boolean; cta: string | null; at: string; onVer: (r: Reel) => void }) {
  return (
    <div className={"crm-reel" + (ult ? " ult" : "")}>
      <button className="crm-reel-img" onClick={() => r && onVer(r)} disabled={!r} aria-label="Ver el reel">
        {r?.portada || r?.thumbnail_url ? <img src={r.portada ?? r.thumbnail_url ?? ""} alt="" loading="lazy" /> : <img alt="" />}
        {r && <span aria-hidden>▶</span>}
      </button>
      <div>
        {ult && <div className="m" style={{ fontWeight: 700, color: "var(--ink)" }}>Se le atribuye la venta / agenda</div>}
        {r?.idea && <div style={{ fontWeight: 700, fontSize: 13 }}>💡 {r.idea}</div>}
        <div className="t">{r?.caption ?? "Publicación sin texto"}</div>
        <div className="m">
          {[r?.gancho && `Gancho: ${r.gancho}`, cta && `Palabra: ${cta}`, `Escribió el ${fDia(at)}`].filter(Boolean).join(" · ")}
          {r && <> · <button className="crm-mas" style={{ marginTop: 0 }} onClick={() => onVer(r)}>Ver el reel</button></>}
        </div>
      </div>
    </div>
  );
}

/** Todas las vías por las que nos ha contactado, de la más reciente a la primera. Las de un reel se abren dentro de la app. */
function Vias({ vias, reels, onVer }: { vias: Via[]; reels: Record<string, Reel>; onVer: (r: Reel) => void }) {
  return (
    <ul className="crm-vias">
      {[...vias].reverse().map((v, i) => {
        const d = viaDe(v.tipo), r = v.tipo === "reel" && v.ref ? reels[v.ref] : undefined;
        return (
          <li key={i} className={v.tipo === "calendario" ? "cal" : ""}>
            <span className="i" aria-hidden>{d.i}</span>
            <div>
              <b>{d.t}</b>
              {r ? <> · <button className="crm-mas" style={{ marginTop: 0 }} onClick={() => onVer(r)}>{r.idea ? `💡 ${r.idea}` : "Ver el reel"}{v.detalle ? ` (${v.detalle})` : ""}</button></> : v.detalle && <span className="m"> · {v.detalle}</span>}
            </div>
            <span className="cu">{fHora(v.at)}</span>
          </li>
        );
      })}
    </ul>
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
    ev.push({ at: c.created_at, t: "Reserva llamada en la app", d: [viaTxt(c.via) && `por ${viaTxt(c.via)}`, c.enlace, c.momento && `📍 ${c.momento}`].filter(Boolean).join(" · ") || undefined, c: "#f47230" });
    ev.push({ at: c.inicio, t: `Llamada: ${estadoDe(c.estado).t}`, c: estadoDe(c.estado).color ?? "#8a8a8a" });
  }
  for (const l of todo.leadMagnets) ev.push({ at: l.lead_at, t: `Deja sus datos en «${l.mkt_lm_paginas?.nombre || "un lead magnet"}»`, d: l.acepta ? "quiere que la contactemos" : undefined, c: "#d4a017" });
  // Lo que ha hecho en la app (enlace, datos, preguntas, a medias…); la reserva ya sale arriba con la cita.
  for (const a of todo.actividad ?? []) if (!a.texto.startsWith("📅")) {
    const [t, ...d] = a.texto.split("\n");
    ev.push({ at: a.at, t: t.slice(0, 160), d: d.join(" ").slice(0, 200) || undefined, c: "#94a3b8" });
  }
  void p;
  return ev.filter((e) => e.at).sort((a, b) => b.at.localeCompare(a.at));
}

/** Pestañas de la ventana de una llamada en las que sale una parte de esta ficha. */
export type ParteFicha = "origen" | "compras" | "historial";

/** parte: dentro de la ventana de una llamada (Llamadas de venta y Calendarios) sale solo ese trozo, sin cabecera, sin «volver» y sin el chat
 *  (se abre con el botón de WhatsApp); el formulario ya sale en el resumen de la llamada. */
export function Ficha({ id, parte }: { id: string; parte?: ParteFicha }) {
  const incrustada = !!parte, en = (k: ParteFicha) => !parte || parte === k;
  const { sesion, editor, aviso } = useMarketing();
  const vistas = useApartadosCrm();
  const todoVe = vistas.includes("crm_todos");
  const ve = { setting: todoVe || vistas.includes("crm_setting"), llamadas: todoVe || vistas.includes("crm_llamadas"), cliente: todoVe || vistas.includes("crm_clientes"),
    grabaciones: todoVe || sesion.apartados.includes("crm_grabaciones") || vistas.includes("crm_llamadas") };
  const volver = "/crm";
  const chatArriba = useSearchParams().get("chat") === "1";
  const [p, setP] = useState<PersonaCrm | null | undefined>(undefined);
  const [todo, setTodo] = useState<TodoPersona | null>(null);
  const [notas, setNotas] = useState("");
  const [clientePorEmail, setClientePorEmail] = useState<{ id: string; nombre: string } | null>(null);
  const [reelVer, setReelVer] = useState<Reel | null>(null);
  const [grabs, setGrabs] = useState<GrabacionFila[]>([]);
  useEffect(() => { grabacionesDePersona(id).then(setGrabs, () => setGrabs([])); }, [id]);

  useEffect(() => {
    leerPersona(id).then((x) => {
      setP(x); setNotas(x?.notas ?? "");
      return leerTodoPersona(sesion.empresaId, id, x?.reel_id).then(setTodo, (e) => aviso("No se pudo leer todo: " + e.message));
    }, (e) => aviso(e.message));
  }, [id, sesion.empresaId, aviso]);
  // Su ficha en Clientes: la enlazada o, si no, la que tenga su email.
  useEffect(() => {
    if (p && !p.cliente_id) buscarCliente(sesion.empresaId, p.email, null).then(setClientePorEmail, () => {});
  }, [p, sesion.empresaId]);
  const cliente = p?.cliente_id ? { id: p.cliente_id, nombre: nombreDe(p) } : clientePorEmail;

  const ev = useMemo(() => (p && todo ? [...historial(p, todo), ...grabs.filter((g) => g.estado === "lista" && g.inicio).map((g) => ({
    at: g.inicio!, t: `Llamada grabada${g.resumen?.resultado ? ": " + g.resumen.resultado : ""}`, d: g.semana ? `semana ${g.semana}` : undefined, c: "#6a4ce2" }))].sort((a, b) => b.at.localeCompare(a.at)) : []), [p, todo, grabs]);
  if (p === undefined) return <p className="crm-vacio">Cargando…</p>;
  if (!p) return incrustada ? null : <p className="crm-vacio">No existe esta persona. <Link href={volver}>Volver</Link></p>;
  if (!vistas.length) return incrustada ? null : <p className="crm-vacio">No tienes acceso al CRM.</p>;

  const llamadas = todo?.llamadas ?? [];
  const ult = llamadas[0];
  const atr = llamadas.find((l) => Object.keys(l.atribucion ?? {}).length)?.atribucion ?? {};
  const cuali = llamadas.find((l) => Object.keys(l.cualificacion ?? {}).length)?.cualificacion ?? {};
  const respuestasApp = incrustada ? [] : todo?.citas.find((c) => c.respuestas?.length)?.respuestas ?? [];
  const toques = todo?.toques ?? [];
  const reelAtr = p.reel_id ? todo?.reels[p.reel_id] ?? null : null;
  const docs = llamadas.filter((l) => l.conversacion_url).map((l) => ({ url: l.conversacion_url!, t: `Documento (llamada ${fDia(l.llamada_at)})` }));
  const venta = llamadas.find((l) => cerradaSi(l));

  const guardarNotas = async () => {
    try { await guardarPersona(p.id, { notas }); aviso("Notas guardadas"); } catch (e) { aviso((e as Error).message); }
  };

  const chat = <Conversacion personaId={p.id} tieneIg={!!todo?.convs.length} tieneWa={!!p.telefono} docs={docs} />;
  return (
    <>
      {reelVer && <VerReel r={reelVer} onCerrar={() => setReelVer(null)} />}
      {!incrustada && <Link href={volver} className="crm-volver">‹ CRM</Link>}
      {!incrustada && <div className="crm-per">
        <h1>{nombreDe(p)}</h1>
        <Etapa k={p.etapa} />
        <div className="crm-datos">
          {p.instagram && <a href={`https://instagram.com/${p.instagram}`} target="_blank" rel="noreferrer">@{p.instagram}</a>}
          {p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}
          {p.telefono && <a href={`https://wa.me/${p.telefono.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{p.telefono}</a>}
          {p.primer_at && <span>Primer contacto: {fHora(p.primer_at)}</span>}
        </div>
      </div>}
      {chatArriba && <div style={{ marginBottom: 14 }} className="crm-solo-movil" />}
      <div className={incrustada ? undefined : "crm-ficha"}>
        <div>
          {en("origen") && <section className="crm-sec">
            <h2>📍 De dónde viene</h2>
            <Dl filas={[
              ["Canal", p.canal], ["Entró por", p.captacion || p.fuente ? origenPersona(p) : null],
              ["Reel", reelAtr ? <button className="crm-reel-mini" onClick={() => setReelVer(reelAtr)}>
                {(reelAtr.portada || reelAtr.thumbnail_url) && <img src={reelAtr.portada ?? reelAtr.thumbnail_url ?? ""} alt="" />}
                <span><b>{reelAtr.idea ?? "Sin idea asignada"}</b><small>{(reelAtr.caption ?? "").slice(0, 70) || "Ver el reel"} ▶</small></span>
              </button> : null],
              ["Idea del reel", reelAtr?.idea ?? null], ["Palabra / lead magnet", p.palabra],
              ["Anuncio", atr.Anuncio ?? p.anuncio], ["Ángulo", atr["Ángulo anuncio"] ?? atr["Ángulo"] ?? p.angulo], ["Campaña", atr["Campaña"] ?? p.campana],
              ["Conjunto", atr["Audiencia (conjunto)"]], ["Frío / templado", atr["Frío/Templado"]], ["Protagonista", atr.Protagonista],
              ["Atribución", atr["Tipo de atribución"]], ["Detalle", atr["Anuncio origen"]],
              ["Enlace del anuncio", atr["Enlace anuncio"]?.startsWith("http") ? <a href={atr["Enlace anuncio"]} target="_blank" rel="noreferrer">Ver anuncio ↗</a> : null],
              ["Registro → agenda", atr["Registro→agenda (h)"] ? atr["Registro→agenda (h)"] + " h" : null],
            ]} />
            {!!toques.length && (
              <>
                <h3 style={{ fontSize: 13, margin: "14px 0 4px" }}>Publicaciones por las que escribió</h3>
                {[...toques].reverse().map((t) => <ReelFila key={t.conv_id + t.ig_media_id + t.at} r={todo?.reels[t.ig_media_id]} ult={t.ig_media_id === p.reel_id} cta={t.cta} at={t.at} onVer={setReelVer} />)}
              </>
            )}
          </section>}

          {en("origen") && !!todo?.vias.length && (
            <section className="crm-sec">
              <h2>🧭 Vías de contacto <span className="m" style={{ fontWeight: 500 }}>({todo.vias.length})</span></h2>
              {p.ciclo_at && <p className="crm-pronto" style={{ marginTop: 0 }}>Canceló o no vino y volvió a entrar el {fDia(p.ciclo_at)}: la fase empieza de nuevo desde ahí.</p>}
              <Vias vias={todo.vias} reels={todo.reels} onVer={setReelVer} />
            </section>
          )}

          {en("origen") && !!todo?.leadMagnets.length && (
            <section className="crm-sec">
              <h2>🧲 Lead magnets</h2>
              {todo.leadMagnets.map((l) => (
                <div key={l.id} className="crm-llam">
                  <div className="crm-llam-cab"><b>{l.mkt_lm_paginas?.nombre || "Lead magnet"}</b><span className="m">{fHora(l.lead_at)}</span>{l.acepta && <Chip t="Quiere que la contactemos" c="#1d8a4b" />}</div>
                  <Dl filas={[["Palabra clave", l.mkt_lm_paginas?.palabra], ...Object.entries(l.respuestas).map(([k, v]) => [k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, " "), v] as [string, string])]} />
                </div>
              ))}
            </section>
          )}

          {en("historial") && ve.setting && !!todo?.convs.length && (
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

          {en("historial") && ve.llamadas && (!!llamadas.length || !!todo?.citas.length) && (
            <section className="crm-sec">
              <h2>📞 Llamadas</h2>
              {todo?.citas.map((c) => (
                <div key={c.id} className="crm-llam">
                  <div className="crm-llam-cab"><b>{fHora(c.inicio)}</b><Chip t={estadoDe(c.estado).t} c={estadoDe(c.estado).color ?? "#8a8a8a"} /><span className="m">Reservada en la app</span></div>
                  <Dl filas={[["Reservó", fHora(c.created_at)], ["Agendó por", viaTxt(c.via) ?? "—"], ["Setter", c.setter], ["Enlace", c.enlace], ["Momento del embudo", c.momento], ["Nota de lead", c.nota_lead != null ? `${String(c.nota_lead).replace(".", ",")}/10 · ${c.nota_frase ?? ""}` : c.nota_frase]]} />
                </div>
              ))}
              {llamadas.map((l) => <Llamada key={l.id} l={l} veNotas />)}
            </section>
          )}

          {en("compras") && (ve.llamadas || ve.cliente || sesion.apartados.includes("conv_closer")) && <><ProgramasPersona personaId={p.id} eid={sesion.empresaId} />
            <section className="crm-sec"><h2>📄 Contratos</h2><ContratosPersona eid={sesion.empresaId} persona={p.id} nombre={p.nombre ?? ""} email={p.email} telefono={p.telefono} /></section></>}

          {en("historial") && ve.grabaciones && !!grabs.length && (
            <section className="crm-sec">
              <h2>🎥 Llamadas grabadas <span className="m" style={{ fontWeight: 500 }}>({grabs.length})</span></h2>
              {grabs.map((g) => (
                <div key={g.id} className="crm-llam">
                  <div className="crm-llam-cab">
                    <b>{fHora(g.inicio)}</b>
                    <Chip t={ESTADOS_GRAB[g.estado].t} c={ESTADOS_GRAB[g.estado].c} />
                    {g.semana && <span className="m">Semana {g.semana}</span>}
                    {g.duracion_s && <span className="m">{duracion(g.duracion_s)}</span>}
                    {g.analisis && <span className="m">Nota {Math.round(g.analisis.total)}/{g.analisis.max}</span>}
                    <span style={{ flex: 1 }} />
                    <Link className="btn mini" href={`/llamadas/grabacion/${g.id}`}>Ver llamada ›</Link>
                  </div>
                  {g.resumen?.resultado && <p style={{ margin: "4px 0", fontWeight: 700, fontSize: 13 }}>{g.resumen.resultado}{g.resumen.temperatura && <span className="m"> · {TEMPERATURA[g.resumen.temperatura]?.t}</span>}</p>}
                  {(g.resumen?.nota || g.resumen?.resumen) && <div className="crm-obs">{g.resumen.nota || g.resumen.resumen}</div>}
                  {g.estado === "sin_grabacion" && g.motivo && <p className="crm-pronto">{g.motivo}</p>}
                </div>
              ))}
            </section>
          )}

          {en("origen") && (ve.llamadas || ve.cliente) && (Object.keys(cuali).length > 0 || respuestasApp.length > 0 || ult?.avatar) && (
            <section className="crm-sec">
              <h2>📝 Cualificación</h2>
              <Dl filas={[...Object.entries(cuali) as [string, string][], ...respuestasApp.map((r) => [r.titulo, Array.isArray(r.valor) ? r.valor.join(", ") : r.valor] as [string, string]), ["Avatar", ult?.avatar ?? null]]} />
            </section>
          )}

          {en("compras") && ve.cliente && (p.etapa === "cliente" || venta) && (
            <section className="crm-sec">
              <h2>🏋️ Cliente<span className="sp" />{cliente && <Link className="btn" href={`/clientes/ficha/${cliente.id}/planificacion`}>Abrir ficha de cliente</Link>}</h2>
              <Dl filas={[["Coach", p.coach ?? venta?.coach], ["Compra", venta?.pago_at ? fDia(venta.pago_at) : fDia(p.venta_at)], ["Oferta", venta?.oferta],
                ["Importe", euros(p.importe)], ["Inicio del programa", venta?.inicio_programa ? fDia(venta.inicio_programa) : null], ["Objetivo y notas", venta?.objetivo]]} />
              {!cliente && <p className="crm-pronto">Aún no tiene ficha en Clientes con este email.</p>}
              <p className="crm-pronto">Próximamente aquí: evolución de peso, entrenos, seguimientos y fotos, y enlazarlo con el contenido para casos de éxito.</p>
            </section>
          )}

          {en("historial") && <section className="crm-sec">
            <h2>🕑 Historial</h2>
            {!todo ? <p className="crm-pronto">Cargando…</p> : !ev.length ? <p className="crm-pronto">Sin movimientos.</p> : (
              <ul className="crm-hist">
                {ev.map((e, i) => <li key={i} style={{ "--c": e.c } as React.CSSProperties}><b>{e.t}</b>{e.d && <span className="cu"> · {e.d}</span>}<div className="cu">{fHora(e.at)}</div></li>)}
              </ul>
            )}
          </section>}

          {en("historial") && <section className="crm-sec">
            <h2>🗒️ Notas</h2>
            <textarea className="crm-notas" value={notas} onChange={(e) => setNotas(e.target.value)} disabled={!editor} placeholder="Notas internas sobre esta persona" />
            {editor && notas !== (p.notas ?? "") && <button className="btn primary" onClick={guardarNotas} style={{ marginTop: 8 }}>Guardar notas</button>}
          </section>}
        </div>
        {!incrustada && chat}
      </div>
    </>
  );
}
