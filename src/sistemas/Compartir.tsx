"use client";
// Compartir una carpeta o un documento: abierto a todos los que entran en Sistemas, o privado para las personas
// y equipos elegidos, cada uno para ver o para editar.
import { useEffect, useMemo, useState } from "react";
import { leerGrupos, type GrupoEquipo } from "@/crm/grabaciones";
import { leerPersonasEmpresa, type Acceso } from "./datos";

export function Compartir({ empresaId, titulo, carpeta, privado, acceso, heredado, onGuardar, onCerrar }: {
  empresaId: string; titulo: string; carpeta: boolean; privado: boolean; acceso: Acceso[];
  /** Carpeta de arriba que ya es privada (lo de dentro solo lo ve quien la ve a ella). */
  heredado?: string | null;
  onGuardar: (privado: boolean, acceso: Acceso[]) => Promise<void>; onCerrar: () => void;
}) {
  const [pr, setPr] = useState(privado);
  const [ac, setAc] = useState<Acceso[]>(acceso);
  const [personas, setPersonas] = useState<{ email: string; nombre: string | null }[]>([]);
  const [grupos, setGrupos] = useState<GrupoEquipo[]>([]);
  const [q, setQ] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    leerPersonasEmpresa(empresaId).then(setPersonas, () => {});
    leerGrupos(empresaId).then(setGrupos, () => {});
  }, [empresaId]);

  const nombreDe = (a: Acceso) => a.t === "equipo"
    ? `👥 ${grupos.find((g) => g.id === a.id)?.nombre ?? "Equipo borrado"}`
    : (() => { const p = personas.find((x) => x.email === a.id); return p?.nombre ? `${p.nombre} · ${a.id}` : a.id; })();
  const opciones = useMemo(() => {
    const t = q.trim().toLowerCase();
    const ya = new Set(ac.map((a) => a.t + ":" + a.id));
    return [
      ...grupos.map((g) => ({ a: { t: "equipo" as const, id: g.id, nivel: "ver" as const }, txt: `👥 ${g.nombre}`, sub: `${g.emails.length} personas` })),
      ...personas.map((p) => ({ a: { t: "persona" as const, id: p.email, nivel: "ver" as const }, txt: p.nombre ?? p.email, sub: p.nombre ? p.email : "" })),
    ].filter((o) => !ya.has(o.a.t + ":" + o.a.id) && (!t || (o.txt + " " + o.sub).toLowerCase().includes(t))).slice(0, 12);
  }, [q, ac, grupos, personas]);

  const guardar = async () => {
    setGuardando(true); setError("");
    try { await onGuardar(pr, ac); onCerrar(); } catch (e) { setError((e as Error).message); }
    setGuardando(false);
  };
  const emailSuelto = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(q.trim()) && !ac.some((a) => a.id === q.trim().toLowerCase());

  return (
    <div className="sis-modal" role="dialog" aria-modal="true" aria-label={"Compartir " + titulo} onClick={onCerrar}>
      <div className="sis-modal-c" onClick={(e) => e.stopPropagation()}>
        <h2>Compartir «{titulo}»</h2>
        {heredado && <p className="sis-aviso-b">🔒 Está dentro de «{heredado}», que es privada: solo lo ve quien puede ver esa carpeta.</p>}
        <div className="sis-radio">
          <label><input type="radio" checked={!pr} onChange={() => setPr(false)} /> <span><b>🌐 Todo el equipo</b><small>Lo ve cualquiera que entre en Sistemas. Lo editan los editores y las personas o equipos que pongas abajo con «Puede editar».</small></span></label>
          <label><input type="radio" checked={pr} onChange={() => setPr(true)} /> <span><b>🔒 Solo quien yo elija</b><small>Solo lo ven las personas y equipos de abajo (y los administradores).{carpeta ? " Todo lo que hay dentro de la carpeta queda igual de cerrado." : ""}</small></span></label>
        </div>
        <div className="sis-acc-buscar">
          <input type="search" placeholder="Añadir persona o equipo…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          {(q || opciones.length > 0) && (
            <div className="lista">
              {opciones.map((o) => (
                <button key={o.a.t + o.a.id} type="button" onClick={() => { setAc([...ac, o.a]); setQ(""); }}>{o.txt} {o.sub && <small>{o.sub}</small>}</button>
              ))}
              {emailSuelto && <button type="button" onClick={() => { setAc([...ac, { t: "persona", id: q.trim().toLowerCase(), nivel: "ver" }]); setQ(""); }}>+ {q.trim()}</button>}
            </div>
          )}
        </div>
        <ul className="sis-acc">
          {!ac.length && <li className="sis-mut">{pr ? "Aún no has añadido a nadie: solo lo verán los administradores y quien lo creó." : "Nadie más con permisos especiales."}</li>}
          {ac.map((a, i) => (
            <li key={a.t + a.id}>
              <span>{nombreDe(a)}</span>
              <select value={a.nivel} onChange={(e) => setAc(ac.map((x, j) => (j === i ? { ...x, nivel: e.target.value as Acceso["nivel"] } : x)))}>
                <option value="ver">Puede ver</option><option value="editar">Puede editar</option>
              </select>
              <button type="button" className="btn ghost mini" onClick={() => setAc(ac.filter((_, j) => j !== i))} aria-label="Quitar">✕</button>
            </li>
          ))}
        </ul>
        {error && <p className="sis-aviso">{error}</p>}
        <div className="sis-pie">
          <button type="button" className="btn primary" disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar"}</button>
          <button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button>
          <span className="sp" />
          <span className="sis-mut">Los equipos se crean en Configuración › Usuarios › Equipos.</span>
        </div>
      </div>
    </div>
  );
}
