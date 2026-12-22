"use client";
// Lista de grabaciones de pantalla: todas, mías, para mí (feedback), SOPs y feedback; con buscador en lo que se dice.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { borrarCarpetaPan, duracionTxt, enlacePublico, guardarCarpetaPan, guardarPantalla, leerCarpetasPan, leerPantallas, posters, rutaCarpeta, TIPOS_PANTALLA, yo, type CarpetaPan, type FiltroPantallas, type PantallaFila } from "./datos";
import { useGrabador } from "./Grabador";

type Vista = NonNullable<FiltroPantallas["vista"]>;
const VISTAS: [Vista, string][] = [["todas", "Todas"], ["mias", "Mías"], ["para_mi", "Para mí"], ["clientas", "📤 Enviadas a clientas"], ["sop", "📋 SOPs"], ["feedback", "💬 Feedback de llamadas"]];

export function VistaPantallas() {
  const { sesion, aviso } = useMarketing();
  const { abrir, puede } = useGrabador();
  const [vista, setVista] = useState<Vista>("todas");
  const [q, setQ] = useState("");
  const [filas, setFilas] = useState<PantallaFila[] | null>(null);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [email, setEmail] = useState("");
  const [carpetas, setCarpetas] = useState<CarpetaPan[]>([]);
  const [carpeta, setCarpeta] = useState<string | null>(null);
  const [nueva, setNueva] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);
  useEffect(() => { leerCarpetasPan(sesion.empresaId).then(setCarpetas, () => {}); }, [sesion.empresaId, recarga]);
  useEffect(() => { void yo(sesion.empresaId).then((y) => setEmail(y.email)); }, [sesion.empresaId]);

  useEffect(() => {
    if (vista === "para_mi" && !email) return;
    let vivo = true;
    const t = setTimeout(() => {
      leerPantallas(sesion.empresaId, { vista, q, email, userId: sesion.userId, carpeta }).then((f) => {
        if (!vivo) return;
        setFilas(f);
        posters(f).then((m) => { if (vivo) setFotos(m); }, () => {});
      }, (e) => aviso((e as Error).message));
    }, q ? 300 : 0);
    return () => { vivo = false; clearTimeout(t); };
  }, [sesion.empresaId, sesion.userId, vista, q, email, carpeta, recarga, aviso]);

  const crearCarpeta = async (nombre: string) => {
    setNueva(null);
    if (!nombre.trim()) return;
    try { const c = await guardarCarpetaPan({ empresa_id: sesion.empresaId, nombre: nombre.trim(), padre_id: carpeta, orden: carpetas.length }); setCarpetas([...carpetas, c]); }
    catch (e) { aviso((e as Error).message); }
  };
  const mover = async (id: string, cid: string | null) => {
    try { await guardarPantalla(id, { carpeta_pan_id: cid }); aviso(cid ? `Movida a «${rutaCarpeta(carpetas, cid)}»` : "Sacada de la carpeta"); setRecarga((x) => x + 1); }
    catch (e) { aviso((e as Error).message); }
  };
  const hijas = (padre: string | null) => carpetas.filter((c) => c.padre_id === padre);
  const actual = carpetas.find((c) => c.id === carpeta) ?? null;
  const soltar = (cid: string | null) => ({
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes("fmp/pantalla")) { e.preventDefault(); e.currentTarget.classList.add("sobre"); } },
    onDragLeave: (e: React.DragEvent) => e.currentTarget.classList.remove("sobre"),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); e.currentTarget.classList.remove("sobre"); const id = e.dataTransfer.getData("fmp/pantalla"); if (id) void mover(id, cid); },
  });
  const arbol = (padre: string | null, n = 0): React.ReactNode => hijas(padre).map((c) => (
    <div key={c.id}>
      <button type="button" className={"pan-carp" + (carpeta === c.id ? " on" : "")} style={{ paddingLeft: 10 + n * 14 }} onClick={() => setCarpeta(c.id)} {...soltar(c.id)}>
        {c.icono ?? "📁"} {c.nombre}
      </button>
      {arbol(c.id, n + 1)}
    </div>
  ));

  return (
    <div className="pan-pag">
      <div className="pan-cab">
        <h1 style={{ margin: 0 }}>🎬 Grabaciones de pantalla</h1>
        <span className="sp" />
        {puede ? <button className="btn primary" onClick={() => abrir()}>⏺ Grabar</button> : <span className="m">Para grabar, usa Chrome o Edge en el ordenador.</span>}
      </div>
      <p className="m">Graba tu pantalla con tu voz y tu cámara: la app lo transcribe, lo resume y lo puedes recortar y compartir. También sirve para hacer SOPs (van a Sistemas) y para dar feedback de las llamadas grabadas.</p>
      <div className="pan-con-carpetas">
      <aside className="pan-carpetas" aria-label="Carpetas">
        <button type="button" className={"pan-carp" + (carpeta === null ? " on" : "")} onClick={() => setCarpeta(null)} {...soltar(null)}>🗂️ Todas las carpetas</button>
        {arbol(null)}
        {nueva === null
          ? <button type="button" className="pan-carp nueva" onClick={() => setNueva("")}>＋ Nueva carpeta{actual ? ` en «${actual.nombre}»` : ""}</button>
          : <input className="pan-carp-in" autoFocus value={nueva} placeholder="Nombre de la carpeta" onChange={(e) => setNueva(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void crearCarpeta(nueva); if (e.key === "Escape") setNueva(null); }} onBlur={() => void crearCarpeta(nueva)} />}
        {actual && (
          <div className="pan-carp-acc">
            <button type="button" className="crm-mas" onClick={async () => { const n = window.prompt("Nuevo nombre", actual.nombre); if (n?.trim()) { await guardarCarpetaPan({ id: actual.id, empresa_id: actual.empresa_id, nombre: n.trim() }).catch((e) => aviso(e.message)); setRecarga((x) => x + 1); } }}>Renombrar</button>
            <button type="button" className="crm-mas" onClick={async () => { if (!window.confirm(`¿Borrar la carpeta «${actual.nombre}»? Las grabaciones no se borran: quedan sin carpeta.`)) return; await borrarCarpetaPan(actual.id).catch((e) => aviso(e.message)); setCarpeta(actual.padre_id); setRecarga((x) => x + 1); }}>Borrar</button>
          </div>
        )}
        <p className="m pan-carp-ayuda">Arrastra un vídeo a una carpeta para moverlo.</p>
      </aside>
      <div style={{ minWidth: 0 }}>
      <div className="pan-filtros">
        <nav className="crm-tabs gr-tabs">
          {VISTAS.map(([k, t]) => <button key={k} className={"crm-tab" + (vista === k ? " on" : "")} onClick={() => setVista(k)}>{t}</button>)}
        </nav>
        <input type="search" placeholder="Buscar en títulos, resúmenes y lo que se dice" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {filas === null ? <p className="m">Cargando…</p> : !filas.length ? (
        <div className="pan-vacio">
          <p>{q ? "No hay grabaciones con eso." : carpeta ? "Esta carpeta está vacía. Arrastra aquí vídeos desde «Todas las carpetas»." : vista === "para_mi" ? "Nadie te ha mandado feedback todavía." : "Todavía no hay grabaciones."}</p>
          {puede && !q && <button className="btn primary" onClick={() => abrir(vista === "sop" ? { tipo: "sop" } : {})}>⏺ {vista === "sop" ? "Grabar un SOP" : "Grabar la primera"}</button>}
          {vista === "clientas" && <p className="m">Desde cualquier vídeo, «📤 Enviar a clienta» lo manda por su grupo de soporte o su WhatsApp y queda en su ficha.</p>}
          {vista === "feedback" && <p className="m">El feedback se graba desde una llamada grabada: ábrela en <Link href="/llamadas">Llamadas grabadas</Link> y pulsa «Grabar feedback».</p>}
        </div>
      ) : (
        <div className="pan-rejilla">
          {filas.map((f) => {
            const nuevo = f.tipo === "feedback" && !f.visto_at && !!email && f.para_email === email && f.user_id !== sesion.userId;
            return (
              <Link key={f.id} href={`/grabaciones-pantalla/${f.id}`} className={"pan-tarjeta" + (nuevo ? " nuevo" : "")} draggable
                onDragStart={(e) => { e.dataTransfer.setData("fmp/pantalla", f.id); e.dataTransfer.effectAllowed = "move"; }}>
                <div className="pan-mini">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {fotos[f.id] ? <img src={fotos[f.id]} alt="" loading="lazy" /> : <span aria-hidden>{TIPOS_PANTALLA[f.tipo].ico}</span>}
                  <span className="pan-dur">{duracionTxt(f.duracion_s)}</span>
                  {f.estado !== "lista" && <span className="pan-est">{f.estado === "procesando" ? "Transcribiendo…" : f.estado === "grabando" ? "⏺ Grabando" : "⚠️ Error"}</span>}
                  {nuevo && <span className="pan-nuevo">Nuevo</span>}
                  {f.tipo !== "feedback" && (f.publico || f.user_id === sesion.userId) && (
                    <button type="button" className="pan-copiar" title="Copiar el enlace para que lo vea cualquiera, sin entrar en la app" onClick={async (e) => {
                      e.preventDefault(); e.stopPropagation();
                      const u = enlacePublico(f);
                      try {
                        if (!f.publico) { await guardarPantalla(f.id, { publico: true }); setFilas((l) => l?.map((x) => (x.id === f.id ? { ...x, publico: true } : x)) ?? l); }
                        await navigator.clipboard.writeText(u); aviso("Enlace copiado: lo puede ver cualquiera que lo tenga");
                      } catch { window.prompt("Copia el enlace:", u); }
                    }}>🔗 Copiar enlace</button>
                  )}
                </div>
                <div className="pan-info">
                  <b>{f.titulo || "Sin título"}</b>
                  <span className="m">{TIPOS_PANTALLA[f.tipo].ico} {f.tipo === "feedback" && f.para_nombre ? `Para ${f.para_nombre} · ` : ""}{f.autor_nombre ?? "—"} · {new Date(f.created_at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}{f.compartir === "privado" ? " · 🔒" : ""}{f.sistema_id ? " · 📋 SOP hecho" : ""}</span>
                  {!!f.enviada?.length && <span className="pan-cliente">📤 {f.enviada[f.enviada.length - 1].nombre}{f.coach_nombre ? ` · coach ${f.coach_nombre}` : ""}</span>}
                  {f.carpeta_pan_id && !carpeta && <span className="m">📁 {rutaCarpeta(carpetas, f.carpeta_pan_id)}</span>}
                  {f.trozo ? <span className="pan-trozo">…{f.trozo}…</span> : f.resumen?.resumen ? <span className="pan-trozo">{f.resumen.resumen}</span> : null}
                </div>
              </Link>
            );
          })}
        </div>
      )}
      </div>
      </div>
    </div>
  );
}
