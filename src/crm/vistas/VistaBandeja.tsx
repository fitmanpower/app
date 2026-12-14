"use client";
// Conversaciones (apartado propio del menú): como FunnelChat. A la izquierda las conversaciones ordenadas por el último mensaje (se mueven solas cuando
// alguien escribe), en el centro el chat para leer y escribir, y a la derecha lo esencial de la persona con enlace a su ficha.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { escucharGrupos, escucharMensajes, leerBandeja, leerGrupos, type FiltroBandeja, type GrupoWa } from "../datos";
import { fHora, fuenteTxt, nombreDe, type PersonaCrm } from "../tipos";
import { Etapa, useRetraso } from "./Cabecera";
import { Conversacion } from "./Conversacion";

type Filtro = NonNullable<FiltroBandeja["filtro"]> | "grupos";
const FILTROS: { k: Filtro; t: string }[] = [
  { k: "todas", t: "Todas" }, { k: "sin_leer", t: "Sin leer" }, { k: "sin_responder", t: "Sin responder" },
  { k: "instagram", t: "Instagram" }, { k: "whatsapp", t: "WhatsApp" }, { k: "grupos", t: "Grupos" },
];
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
  const qd = useRetraso(q);

  // Grupos de WhatsApp: su propia lista, también en directo.
  useEffect(() => {
    if (filtro !== "grupos") return;
    let vivo = true;
    leerGrupos(sesion.empresaId, qd).then((g) => vivo && setGrupos(g), (e) => aviso("No se pudieron leer los grupos: " + e.message));
    const parar = escucharGrupos(sesion.empresaId, () => {}, (g) => {
      if (!g?.jid) return;
      setGrupos((x) => x && [{ ...x.find((y) => y.jid === g.jid), ...g }, ...x.filter((y) => y.jid !== g.jid)].sort((a, b) => (b.msg_at ?? "").localeCompare(a.msg_at ?? "")));
    });
    return () => { vivo = false; parar(); };
  }, [sesion.empresaId, filtro, qd, aviso]);

  useEffect(() => {
    if (filtro === "grupos") return;
    let vivo = true;
    leerBandeja(sesion.empresaId, { q: qd, filtro, pagina }).then((r) => {
      if (!vivo) return;
      setHayMas(r.length >= 50);
      setLista((x) => (pagina ? [...(x ?? []), ...r.filter((p) => !x?.some((y) => y.id === p.id))] : r));
    }, (e) => aviso("No se pudo leer la bandeja: " + e.message));
    return () => { vivo = false; };
  }, [sesion.empresaId, qd, filtro, pagina, aviso]);

  // En directo: cuando cambia el último mensaje de alguien, sube arriba (o entra en la lista).
  useEffect(() => escucharMensajes(sesion.empresaId, null, () => {}, (p) => {
    if (!p.msg_at) return;
    setLista((x) => {
      if (!x) return x;
      const resto = x.filter((y) => y.id !== p.id);
      const ok = (filtro !== "sin_leer" || (p.sin_leer ?? 0) > 0) && (filtro !== "sin_responder" || p.msg_nos === false)
        && (filtro !== "instagram" || !!p.ig_id) && (filtro !== "whatsapp" || !!p.telefono) && filtro !== "grupos" && !qd;
      return ok || x.some((y) => y.id === p.id) ? [p, ...resto].sort((a, b) => (b.msg_at ?? "").localeCompare(a.msg_at ?? "")) : x;
    });
  }), [sesion.empresaId, filtro, qd]);

  const persona = lista?.find((p) => p.id === sel) ?? null;
  const abrir = (id: string) => router.replace(`/conversaciones?p=${id}`, { scroll: false });
  const abrirG = (jid: string) => router.replace(`/conversaciones?g=${encodeURIComponent(jid)}`, { scroll: false });
  const gNombre = grupos?.find((g) => g.jid === selG)?.nombre ?? "Grupo";
  const grupo = useMemo(() => (selG ? { jid: selG, nombre: gNombre } : undefined), [selG, gNombre]);
  const abierto = sel || selG;

  return (
    <>
      <div className="crm-cab"><h1>Conversaciones</h1></div>
      <div className={"crm-bandeja" + (abierto ? " con" : "")}>
        <section className="crm-bd-lista" aria-label="Conversaciones">
          <div className="crm-bd-filtros">
            <input type="search" placeholder={filtro === "grupos" ? "Buscar grupo" : "Buscar nombre, @usuario o teléfono"} value={q} onChange={(e) => { setPagina(0); setQ(e.target.value); }} />
            <div className="crm-bd-chips">
              {FILTROS.map((f) => <button key={f.k} className={"crm-bd-chip" + (filtro === f.k ? " on" : "")} onClick={() => { setPagina(0); setFiltro(f.k); }}>{f.t}</button>)}
            </div>
          </div>
          {filtro === "grupos" ? <ul>
            {grupos?.map((g) => (
              <li key={g.jid}>
                <button className={"crm-bd-item" + (g.jid === selG ? " on" : "") + (g.sin_leer > 0 ? " nuevo" : "")} onClick={() => abrirG(g.jid)}>
                  <span className="n">👥 {g.nombre || "Grupo"}</span>
                  <span className="c">{cuando(g.msg_at)}</span>
                  <span className="t">{g.msg_nos ? "Tú: " : ""}{g.msg_texto || ""}</span>
                  {g.sin_leer > 0 && <span className="b">{g.sin_leer}</span>}
                </button>
              </li>
            ))}
            {grupos && !grupos.length && <li><p className="crm-vacio">Aún no hay mensajes de grupos. Llegan en cuanto un número del servidor propio está conectado.</p></li>}
          </ul> : <ul>
            {lista?.map((p) => (
              <li key={p.id}>
                <button className={"crm-bd-item" + (p.id === sel ? " on" : "") + ((p.sin_leer ?? 0) > 0 ? " nuevo" : "")} onClick={() => abrir(p.id)}>
                  <span className="n">{nombreDe(p)}{p.telefono && !p.ig_id ? " · WhatsApp" : ""}</span>
                  <span className="c">{cuando(p.msg_at)}</span>
                  <span className="t">{p.msg_nos ? "Tú: " : ""}{p.msg_texto || "(adjunto)"}</span>
                  {(p.sin_leer ?? 0) > 0 && <span className="b">{p.sin_leer}</span>}
                </button>
              </li>
            ))}
          </ul>}
          {filtro !== "grupos" && !lista && <p className="crm-vacio">Cargando…</p>}
          {filtro !== "grupos" && lista && !lista.length && <p className="crm-vacio">{qd || filtro !== "todas" ? "Nada con este filtro." : "Aún no hay mensajes guardados. Se irán llenando en cuanto Instagram o WhatsApp avisen de cada mensaje."}</p>}
          {filtro !== "grupos" && hayMas && <button className="crm-mas crm-bd-mas" onClick={() => setPagina((x) => x + 1)}>Cargar más</button>}
        </section>

        <section className="crm-bd-chat">
          {abierto ? <>
            <button className="crm-bd-volver btn ghost" onClick={() => router.replace("/conversaciones", { scroll: false })}>← Conversaciones</button>
            {grupo ? <Conversacion key={grupo.jid} personaId="" tieneIg={false} grupo={grupo} docs={[]} alto />
              : <Conversacion key={sel} personaId={sel!} tieneIg={persona ? !!persona.ig_id : true} tieneWa={!!persona?.telefono} docs={[]} alto />}
          </> : <p className="crm-vacio">Elige una conversación.</p>}
        </section>

        {persona && (
          <aside className="crm-bd-persona" aria-label="Persona">
            <h2>{nombreDe(persona)}</h2>
            {persona.instagram && <a href={`https://instagram.com/${persona.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer">@{persona.instagram.replace(/^@/, "")} ↗</a>}
            <dl className="crm-dl">
              <dt>Etapa</dt><dd><Etapa k={persona.etapa} /></dd>
              <dt>Origen</dt><dd>{fuenteTxt(persona.fuente)}{persona.palabra ? ` · ${persona.palabra}` : ""}</dd>
              <dt>Primer contacto</dt><dd>{persona.primer_at ? fHora(persona.primer_at) : "—"}</dd>
              {persona.llamada_at && <><dt>Llamada</dt><dd>{fHora(persona.llamada_at)}{persona.llamada_estado ? ` · ${persona.llamada_estado}` : ""}</dd></>}
              {persona.setter && <><dt>Setter</dt><dd>{persona.setter}</dd></>}
              {persona.closer && <><dt>Closer</dt><dd>{persona.closer}</dd></>}
            </dl>
            <Link className="btn" href={`/crm/persona/${persona.id}`}>Abrir ficha completa</Link>
          </aside>
        )}
      </div>
    </>
  );
}
