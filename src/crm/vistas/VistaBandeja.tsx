"use client";
// Conversaciones (apartado propio del menú): como FunnelChat. A la izquierda las conversaciones ordenadas por el último mensaje (se mueven solas cuando
// alguien escribe), en el centro el chat para leer y escribir, y a la derecha lo esencial de la persona con enlace a su ficha.
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { escucharGrupos, escucharMensajes, grupoNoLeido, leerBandeja, marcarNoLeido, leerEtiquetas, leerGrupos, pedirFotos, type FiltroBandeja, type GrupoWa } from "../datos";
import { nombreDe, type PersonaCrm } from "../tipos";
import { useRetraso } from "./Cabecera";
import { Conversacion } from "./Conversacion";
import { IcoMicro, IcoReloj } from "./Iconos";
import { Avatar, Etiqueta, PanelChat, colorEtiqueta } from "./PanelChat";

type Filtro = NonNullable<FiltroBandeja["filtro"]> | "grupos";
const FILTROS: { k: Filtro; t: string }[] = [
  { k: "todas", t: "Todas" }, { k: "sin_leer", t: "Sin leer" }, { k: "sin_responder", t: "Sin responder" },
  { k: "instagram", t: "Instagram" }, { k: "whatsapp", t: "WhatsApp" }, { k: "grupos", t: "Grupos" }, { k: "seguimiento", t: "Seguimientos" },
];
/** Último mensaje en la lista: las notas de voz con el micro de WhatsApp, no con emoji. */
const previa = (t: string | null | undefined) => {
  const x = t || "";
  return /^🎤 /.test(x) ? <><IcoMicro t={15} /> Nota de voz</> : x;
};
/** Aviso de seguimiento en la lista: vencido (rojo), hoy (amarillo) o el día. */
const chipSeguimiento = (at?: string | null) => {
  if (!at) return null;
  const f = new Date(at), hoy = new Date(), fin = new Date(hoy); fin.setHours(23, 59, 59, 999);
  const cls = f < hoy ? " vencido" : f <= fin ? " hoy" : "";
  const txt = f < hoy && f.toDateString() !== hoy.toDateString() ? "Seguimiento vencido" : f <= fin ? "Seguimiento hoy " + f.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "Seguimiento " + f.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
  return <span className={"cv-seg" + cls}><IcoReloj t={12} /> {txt}</span>;
};
/** Hora si es de hoy, si no el día. */
const cuando = (d: string | null | undefined) => {
  if (!d) return "";
  const f = new Date(d);
  return f.toDateString() === new Date().toDateString() ? f.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : f.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
};

export function VistaBandeja() {
  const { sesion, aviso } = useMarketing();
  const router = useRouter();
  const params = useSearchParams();
  const sel = params.get("p");
  const selG = params.get("g");
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>(selG ? "grupos" : "todas");
  const [grupos, setGrupos] = useState<GrupoWa[] | null>(null);
  const [pagina, setPagina] = useState(0);
  const [lista, setLista] = useState<PersonaCrm[] | null>(null);
  const [hayMas, setHayMas] = useState(false);
  const [etq, setEtq] = useState("");
  const [todas, setTodas] = useState<string[]>([]);
  const qd = useRetraso(q);

  useEffect(() => {
    let vivo = true;
    leerEtiquetas(sesion.empresaId).then((r) => vivo && setTodas(r.map((x) => x.etiqueta)), () => {});
    return () => { vivo = false; };
  }, [sesion.empresaId]);

  // Grupos de WhatsApp: su propia lista, también en directo.
  useEffect(() => {
    if (filtro !== "grupos") return;
    let vivo = true;
    leerGrupos(sesion.empresaId, qd, etq).then((g) => vivo && setGrupos(g), (e) => aviso("No se pudieron leer los grupos: " + e.message));
    const parar = escucharGrupos(sesion.empresaId, () => {}, (g) => {
      if (!g?.jid) return;
      setGrupos((x) => x && [{ ...x.find((y) => y.jid === g.jid), ...g }, ...x.filter((y) => y.jid !== g.jid)].sort((a, b) => (b.msg_at ?? "").localeCompare(a.msg_at ?? "")));
    });
    return () => { vivo = false; parar(); };
  }, [sesion.empresaId, filtro, qd, etq, aviso]);

  useEffect(() => {
    if (filtro === "grupos") return;
    let vivo = true;
    leerBandeja(sesion.empresaId, { q: qd, filtro, pagina, etiqueta: etq }).then((r) => {
      if (!vivo) return;
      setHayMas(r.length >= 50);
      setLista((x) => (pagina ? [...(x ?? []), ...r.filter((p) => !x?.some((y) => y.id === p.id))] : r));
    }, (e) => aviso("No se pudo leer la bandeja: " + e.message));
    return () => { vivo = false; };
  }, [sesion.empresaId, qd, filtro, pagina, etq, aviso]);

  // En directo: cuando cambia el último mensaje de alguien, sube arriba (o entra en la lista).
  useEffect(() => escucharMensajes(sesion.empresaId, null, () => {}, (p) => {
    if (!p.msg_at) return;
    setLista((x) => {
      if (!x) return x;
      const resto = x.filter((y) => y.id !== p.id);
      const ok = (filtro !== "sin_leer" || (p.sin_leer ?? 0) > 0) && (filtro !== "sin_responder" || p.msg_nos === false)
        && filtro !== "seguimiento" && (filtro !== "instagram" || !!p.ig_id) && (filtro !== "whatsapp" || !!p.telefono) && filtro !== "grupos" && !qd && (!etq || (p.etiquetas ?? []).includes(etq));
      return ok || x.some((y) => y.id === p.id) ? [p, ...resto].sort((a, b) => (b.msg_at ?? "").localeCompare(a.msg_at ?? "")) : x;
    });
  }), [sesion.empresaId, filtro, qd, etq]);

  const persona = lista?.find((p) => p.id === sel) ?? null;
  const abrir = (id: string) => router.replace(`/conversaciones?p=${id}`, { scroll: false });
  const abrirG = (jid: string) => router.replace(`/conversaciones?g=${encodeURIComponent(jid)}`, { scroll: false });
  const grupoSel = grupos?.find((g) => g.jid === selG) ?? null;
  const gNombre = grupoSel?.nombre ?? "Grupo";
  const grupo = useMemo(() => (selG ? { jid: selG, nombre: gNombre } : undefined), [selG, gNombre]);
  const abierto = sel || selG;

  // Fotos de perfil: se piden una vez por persona o grupo si no hay o tienen más de 3 días (los enlaces de WhatsApp e Instagram caducan).
  const pedidas = useRef(new Set<string>());
  useEffect(() => {
    const viejo = (at?: string | null) => !at || Date.now() - Date.parse(at) > 3 * 864e5;
    const ps = (filtro === "grupos" ? [] : lista ?? []).filter((p) => viejo(p.foto_at) && !pedidas.current.has(p.id)).map((p) => p.id).slice(0, 40);
    const gs = (filtro === "grupos" ? grupos ?? [] : []).filter((g) => viejo(g.foto_at) && !pedidas.current.has(g.jid)).map((g) => g.jid).slice(0, 40);
    if (!ps.length && !gs.length) return;
    [...ps, ...gs].forEach((k) => pedidas.current.add(k));
    const ahora = new Date().toISOString();
    pedirFotos(sesion.empresaId, ps, gs).then((r) => {
      if (ps.length) setLista((x) => x?.map((p) => (p.id in (r.personas ?? {}) ? { ...p, foto: r.personas[p.id], foto_at: ahora } : p)) ?? x);
      if (gs.length) setGrupos((x) => x?.map((g) => (g.jid in (r.grupos ?? {}) ? { ...g, foto: r.grupos[g.jid], foto_at: ahora } : g)) ?? x);
    }, () => {});
  }, [sesion.empresaId, filtro, lista, grupos]);

  // Al cambiar notas o etiquetas en el panel, la lista se actualiza sin recargar.
  // «Marcar como no leído»: se cierra el chat (si no, al seguir abierto se volvería a marcar leído) y queda con el contador.
  const noLeido = async () => {
    try {
      if (selG) { await grupoNoLeido(sesion.empresaId, selG); setGrupos((x) => x?.map((g) => (g.jid === selG ? { ...g, sin_leer: Math.max(g.sin_leer ?? 0, 1) } : g)) ?? x); }
      else if (sel) { await marcarNoLeido(sel); setLista((x) => x?.map((p) => (p.id === sel ? { ...p, sin_leer: Math.max(p.sin_leer ?? 0, 1) } : p)) ?? x); }
      router.replace("/conversaciones", { scroll: false });
    } catch (e) { aviso("No se pudo marcar como no leído: " + (e as Error).message); }
  };
  const cambiado = (c: { etiquetas?: string[]; notas?: string | null; fuente?: string | null; fuente_manual?: string | null; seguimiento_at?: string | null; seguimiento_nota?: string | null }) => {
    if (selG) setGrupos((x) => x?.map((g) => (g.jid === selG ? { ...g, ...c } : g)) ?? x);
    else if (sel) setLista((x) => x?.map((p) => (p.id === sel ? { ...p, ...c } : p)) ?? x);
    setTodas((t) => [...t, ...(c.etiquetas ?? []).filter((e) => !t.includes(e))]);
  };
  const chipsEtq = (l?: string[]) => (l?.length ? <span className="e">{l.slice(0, 3).map((t) => <i key={t} style={{ ["--c" as string]: colorEtiqueta(t) }}>{t}</i>)}{l.length > 3 ? <i>+{l.length - 3}</i> : null}</span> : null);

  return (
    <div className={"cv" + (abierto ? " con" : "")}>
      <section className="cv-lista" aria-label="Conversaciones">
        <div className="cv-lista-cab">
          <h1>Conversaciones</h1>
          <input type="search" placeholder={filtro === "grupos" ? "Buscar grupo" : "Buscar nombre, @usuario o teléfono"} value={q} onChange={(e) => { setPagina(0); setQ(e.target.value); }} />
          <div className="crm-bd-chips">
            {FILTROS.map((f) => <button key={f.k} className={"crm-bd-chip" + (filtro === f.k ? " on" : "")} onClick={() => { setPagina(0); setFiltro(f.k); }}>{f.t}</button>)}
          </div>
          {!!todas.length && (
            <select className="cv-filtro-etq" value={etq} onChange={(e) => { setPagina(0); setEtq(e.target.value); }} aria-label="Filtrar por etiqueta">
              <option value="">Todas las etiquetas</option>
              {todas.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          )}
          {etq && <div className="cv-etqs"><Etiqueta t={etq} quitar={() => { setPagina(0); setEtq(""); }} /></div>}
        </div>
        {filtro === "grupos" ? <ul>
          {grupos?.map((g) => (
            <li key={g.jid}>
              <button className={"crm-bd-item" + (g.jid === selG ? " on" : "") + (g.sin_leer > 0 ? " nuevo" : "")} onClick={() => abrirG(g.jid)}>
                <Avatar mini grupo nombre={g.nombre || g.jid} foto={g.foto} />
                <span className="n">{g.nombre || "Grupo"}</span>
                <span className="c">{cuando(g.msg_at)}</span>
                <span className="t">{g.msg_nos ? "Tú: " : ""}{previa(g.msg_texto)}</span>
                {g.sin_leer > 0 ? <span className="b">{g.sin_leer}</span> : <span />}
                {chipsEtq(g.etiquetas)}
                {chipSeguimiento(g.seguimiento_at)}
              </button>
            </li>
          ))}
          {grupos && !grupos.length && <li><p className="crm-vacio">{qd || etq ? "Nada con este filtro." : "Aún no hay mensajes de grupos. Llegan en cuanto un número del servidor propio está conectado."}</p></li>}
        </ul> : <ul>
          {lista?.map((p) => (
            <li key={p.id}>
              <button className={"crm-bd-item" + (p.id === sel ? " on" : "") + ((p.sin_leer ?? 0) > 0 ? " nuevo" : "")} onClick={() => abrir(p.id)}>
                <Avatar mini nombre={nombreDe(p)} foto={p.foto} />
                <span className="n">{nombreDe(p)}{p.telefono && !p.ig_id ? " · WhatsApp" : ""}</span>
                <span className="c">{cuando(p.msg_at)}</span>
                <span className="t">{p.msg_nos ? "Tú: " : ""}{p.msg_texto ? previa(p.msg_texto) : "(adjunto)"}</span>
                {(p.sin_leer ?? 0) > 0 ? <span className="b">{p.sin_leer}</span> : <span />}
                {chipsEtq(p.etiquetas)}
                {chipSeguimiento(p.seguimiento_at)}
              </button>
            </li>
          ))}
        </ul>}
        {filtro !== "grupos" && !lista && <p className="crm-vacio">Cargando…</p>}
        {filtro !== "grupos" && lista && !lista.length && <p className="crm-vacio">{qd || etq || filtro !== "todas" ? "Nada con este filtro." : "Aún no hay mensajes guardados. Se irán llenando en cuanto Instagram o WhatsApp avisen de cada mensaje."}</p>}
        {filtro !== "grupos" && hayMas && <button className="crm-mas crm-bd-mas" onClick={() => setPagina((x) => x + 1)}>Cargar más</button>}
      </section>

      <section className="cv-chat">
        {abierto ? <>
          <button className="crm-bd-volver btn ghost" onClick={() => router.replace("/conversaciones", { scroll: false })}>← Conversaciones</button>
          {grupo ? <Conversacion key={grupo.jid} personaId="" tieneIg={false} grupo={grupo} foto={grupoSel?.foto} docs={[]} alto alNoLeido={() => void noLeido()} />
            : <Conversacion key={sel} personaId={sel!} titulo={persona ? nombreDe(persona) : undefined} foto={persona?.foto} tieneIg={persona ? !!persona.ig_id : true} tieneWa={!!persona?.telefono} docs={[]} alto alNoLeido={() => void noLeido()} />}
        </> : <div className="cv-nada wa-fondo"><p>Elige una conversación de la lista.</p></div>}
      </section>

      <PanelChat key={sel ?? selG ?? ""} persona={sel ? persona : null} grupo={selG ? grupoSel : null} todas={todas} alCambiar={cambiado} />
    </div>
  );
}
