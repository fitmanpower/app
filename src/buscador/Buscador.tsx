"use client";
// Buscador general (menú lateral o Ctrl/⌘ + K): pantallas, clientas, personas del CRM y contenido, según lo que ve cada puesto.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMarketing } from "@/marketing/Contexto";
import { puedeVer } from "@/configuracion/permisos";
import { buscarPersonasCrm, leerFichas, type Ficha } from "./datos";
import { filtrar, PANTALLAS, telefono, type Hallazgo } from "./logica";
import "./buscador.css";

const Lupa = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;

/** Botón del menú y la ventana del buscador. */
export function Buscador({ alAbrir }: { alAbrir: () => void }) {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k") return;
      e.preventDefault(); setAbierto((a) => !a);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const abrir = () => { alAbrir(); setAbierto(true); };
  return (
    <>
      <button type="button" className="bus-boton" onClick={abrir}><Lupa /><span>Buscar</span><kbd>Ctrl K</kbd></button>
      {/* Fuera del menú: con el menú oculto, dentro no se vería. */}
      {abierto && createPortal(<Ventana cerrar={() => setAbierto(false)} />, document.body)}
    </>
  );
}

/** Con el menú oculto (ordenador), la lupa queda debajo del botón ☰. */
export const LupaSuelta = () => (
  <button type="button" className="lat-mostrar bus-suelta" title="Buscar (Ctrl K)" aria-label="Buscar"
    onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, cancelable: true }))}><Lupa /></button>
);

function Ventana({ cerrar }: { cerrar: () => void }) {
  const { sesion, admin } = useMarketing();
  const router = useRouter();
  const dlg = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [fichas, setFichas] = useState<{ fichas: Ficha[]; falta: boolean } | null>(null);
  const [gente, setGente] = useState<{ q: string; xs: Hallazgo[]; error?: boolean }>({ q: "", xs: [] });
  const texto = q.trim(), veCrm = puedeVer(sesion.apartados, "/crm"), buscaGente = veCrm && texto.length >= 2;

  useEffect(() => { const d = dlg.current; if (d && !d.open) d.showModal(); }, []);
  useEffect(() => { let vivo = true; void leerFichas(sesion.empresaId, sesion.apartados).then((f) => vivo && setFichas(f)); return () => { vivo = false; }; }, [sesion.empresaId, sesion.apartados]);
  useEffect(() => {
    if (!buscaGente) return;
    let vivo = true;
    const t = setTimeout(() => buscarPersonasCrm(sesion.empresaId, sesion.apartados, texto)
      .then((xs) => vivo && setGente({ q: texto, xs }), () => vivo && setGente({ q: texto, xs: [], error: true })), 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [buscaGente, texto, sesion.empresaId, sesion.apartados]);

  const pantallas = useMemo(() => PANTALLAS.filter(([h]) => puedeVer(sesion.apartados, h) && (admin || !h.startsWith("/configuracion/") || h === "/configuracion/conexiones")), [sesion.apartados, admin]);
  const grupos = useMemo(() => {
    const tel = telefono(texto), de = (g: Ficha["grupo"]) => filtrar((fichas?.fichas ?? []).filter((f) => f.grupo === g), tel ?? texto, (f) => f.t, (f) => f.mas ?? "", 6);
    return [
      { t: "Pantallas", xs: filtrar(pantallas, texto, (p) => p[1], (p) => `${p[2]} ${p[4] ?? ""}`, 5).map(([href, t, d, icono]): Hallazgo => ({ id: href, href, t, d, icono })) },
      { t: "Clientas", xs: de("clientas") as Hallazgo[] },
      { t: "Personas del CRM", xs: buscaGente ? gente.xs : [] },
      { t: "Contenido", xs: de("contenido") as Hallazgo[] },
    ].filter((g) => g.xs.length);
  }, [texto, pantallas, fichas, gente, buscaGente]);
  const todos = grupos.flatMap((g) => g.xs), activo = Math.min(sel, todos.length - 1);
  const cargando = !!texto && (!fichas || (buscaGente && gente.q !== texto));
  const fallo = !!texto && (fichas?.falta || (buscaGente && gente.q === texto && gente.error));

  const tecla = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || !todos.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = (activo + (e.key === "ArrowDown" ? 1 : -1) + todos.length) % todos.length;
      setSel(n); document.getElementById("bus-" + n)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") { e.preventDefault(); router.push(todos[activo].href); cerrar(); }
  };

  return (
    <dialog ref={dlg} className="bus" aria-label="Buscar en la app" onClose={cerrar} onClick={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
      <div className="bus-caja">
        <div className="bus-campo"><Lupa />
          <input type="text" autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={tecla} placeholder="Buscar en la app" autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded={!!todos.length} aria-controls="bus-lista" aria-activedescendant={todos.length ? "bus-" + activo : undefined} aria-label="Buscar en la app" />
          <button type="button" onClick={cerrar} aria-label="Cerrar el buscador">✕</button>
        </div>
        <div className="bus-lista" id="bus-lista" role="listbox" aria-label="Resultados">
          {grupos.map((g) => (
            <div key={g.t} role="group" aria-label={g.t}>
              <div className="bus-grupo" aria-hidden>{g.t}</div>
              {g.xs.map((x) => { const i = todos.indexOf(x); return (
                <Link key={x.id} id={"bus-" + i} href={x.href} role="option" aria-selected={i === activo} tabIndex={-1} prefetch={false} onMouseMove={() => i !== activo && setSel(i)}
                  onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) cerrar(); }}>
                  <span className="bus-ico" aria-hidden>{x.icono}</span><b>{x.t}</b>{x.d && <small>{x.d}</small>}
                </Link>
              ); })}
            </div>
          ))}
          <p className="bus-nota" role="status">{!texto ? "Escribe el nombre de una pantalla, una persona, un programa…"
            : fallo ? "No se ha podido buscar en todo. Vuelve a abrir el buscador para probar otra vez."
            : cargando ? "Buscando…" : !todos.length ? `No hay nada con «${texto}».` : ""}</p>
        </div>
      </div>
    </dialog>
  );
}
