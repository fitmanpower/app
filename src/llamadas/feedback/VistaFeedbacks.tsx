"use client";
// Grabaciones › Feedbacks: los que me han dado, los que he dado y los del equipo. Junta los de punto a punto y los vídeos de pantalla sobre una llamada.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerPantallas, yo } from "@/pantallas/datos";
import { CabeceraLlamadas } from "../Cabecera";
import { leerFeedbacks } from "./datos";
import { cuenta } from "./logica";
import "./feedback.css";

type Vista = "para_mi" | "dados" | "equipo";
type Fila = { id: string; href: string; titulo: string; de: string; para: string; at: string; que: string; mio: boolean; paraMi: boolean; borrador: boolean; visto: boolean };

export function VistaFeedbacks() {
  const { sesion, admin, aviso } = useMarketing();
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [elegida, setElegida] = useState<Vista | null>(null);
  const [persona, setPersona] = useState("");
  const conPantallas = sesion.apartados.includes("pantallas");

  useEffect(() => {
    let vivo = true;
    (async () => {
      const y = await yo(sesion.empresaId);
      const [fs, ps] = await Promise.all([leerFeedbacks(sesion.empresaId), conPantallas ? leerPantallas(sesion.empresaId, { vista: "feedback" }).catch(() => []) : []]);
      const a: Fila[] = fs.map((f) => {
        const n = cuenta(f.puntos), hechos = f.puntos.filter((p) => p.tipo === "mejorar" && f.hechos.includes(p.id)).length;
        return { id: f.id, href: `/llamadas/feedbacks/${f.id}`, titulo: f.con ? `Llamada con ${f.con}` : "Llamada", de: f.autor_nombre ?? "—", para: f.para_nombre ?? "", at: f.enviado_at ?? f.created_at,
          que: `${n.mejorar} ${n.mejorar === 1 ? "corrección" : "correcciones"}${hechos ? ` · ${hechos} ya las tiene` : ""}`, mio: f.user_id === sesion.userId,
          paraMi: !!f.para_equipo_id && f.para_equipo_id === y.equipoId, borrador: f.estado === "borrador", visto: !!f.visto_at };
      });
      const b: Fila[] = ps.map((p) => ({ id: p.id, href: `/grabaciones-pantalla/${p.id}`, titulo: p.titulo.replace(/^Feedback: /, "").replace(/^./, (c) => c.toUpperCase()), de: p.autor_nombre ?? "—", para: p.para_nombre ?? "", at: p.created_at, que: "🎬 Vídeo de pantalla",
        mio: p.user_id === sesion.userId, paraMi: !!p.para_email && p.para_email.toLowerCase() === y.email, borrador: false, visto: !!p.visto_at }));
      if (vivo) setFilas([...a, ...b].sort((x, z) => z.at.localeCompare(x.at)));
    })().catch((e) => { aviso((e as Error).message); if (vivo) setFilas([]); });
    return () => { vivo = false; };
  }, [sesion.empresaId, sesion.userId, conPantallas, aviso]);

  const vista = elegida ?? (admin ? "equipo" : "para_mi");
  const en = (v: Vista) => (filas ?? []).filter((f) => (v === "para_mi" ? f.paraMi && !f.borrador : v === "dados" ? f.mio : true));
  const personas = useMemo(() => [...new Set((filas ?? []).map((f) => f.para).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [filas]);
  const ver = en(vista).filter((f) => vista !== "equipo" || !persona || f.para === persona);

  return (
    <>
      <CabeceraLlamadas />
      <div className="fb-barra">
        <nav className="crm-tabs gr-tabs" style={{ margin: 0 }}>
          {([["para_mi", "Los míos"], ["dados", "Los que he dado"], ["equipo", "De todo el equipo"]] as [Vista, string][]).map(([k, t]) => (
            <button key={k} type="button" className={"crm-tab" + (vista === k ? " on" : "")} onClick={() => setElegida(k)}>{t}</button>
          ))}
        </nav>
        {vista === "equipo" && personas.length > 1 && <select value={persona} onChange={(e) => setPersona(e.target.value)} aria-label="De quién">
          <option value="">Todas las personas</option>{personas.map((p) => <option key={p}>{p}</option>)}
        </select>}
      </div>
      {!filas ? <p className="crm-vacio">Cargando…</p> : !ver.length ? (
        <p className="crm-vacio">{vista === "para_mi" ? "Todavía no te han dado feedback de ninguna llamada." : <>Aún no hay ninguno. Abre una <Link href="/llamadas">llamada grabada</Link> y pulsa «Dar feedback».</>}</p>
      ) : (
        <ul className="fb-lista">
          {ver.map((f) => {
            const e = f.borrador ? ["", "Borrador"] : f.visto || !f.para ? ["ok", f.para ? "✓ Visto" : "Hecho"] : f.paraMi && !f.mio ? ["nuevo", "Nuevo"] : ["", "Sin abrir"];
            return (
              <li key={f.id}><Link href={f.href}>
                <span><b>{f.titulo}</b><span className="m">{f.para && !(vista === "para_mi") ? `Para ${f.para} · ` : ""}De {f.de} · {new Date(f.at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}</span></span>
                <span className="fb-cuantos">{f.que}</span>
                <span className={"fb-est " + e[0]}>{e[1]}</span>
              </Link></li>
            );
          })}
        </ul>
      )}
    </>
  );
}
