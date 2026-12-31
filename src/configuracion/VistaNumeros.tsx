"use client";
// Números de WhatsApp: qué hace cada uno (una o varias funciones) y quién tiene acceso (puestos o personas).
// · De empresa: los administradores siempre, y los puestos y personas que se elijan aquí.
// · Personales: los conecta cada persona desde Mi agenda y son solo suyos; sus funciones salen de su puesto, salvo que se cambien aquí.
// Conectar, vincular por QR o quitar números sigue en Conexiones › WhatsApp. Las reglas las aplica el servidor (20270213_mkt_wa_numeros_accesos.sql).
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { leerEquipo } from "@/ventas/datos";
import type { Persona } from "@/ventas/logica";
import { FUNCIONES, funcionesDe, funcionesPuesto, plural, quienAccede, type Funcion } from "./numeros-wa";
import { type Puesto } from "./permisos";
import { leerPuestos } from "./puestos";
import "./numeros.css";

type NumeroPanel = {
  numero: string; nombre: string | null; telefono: string | null; modo: "api" | "evo" | "qr"; uso: string; principal: boolean; equipo_id: string | null;
  funciones: Funcion[]; /** Se han elegido a mano (si no, las de siempre o las de su puesto). */ configurado: boolean; puestos: string[]; personas: string[];
  prueba: boolean | null; conectado: boolean; nota: string | null; calendarios: string[]; formularios: string[]; comunidades: string[];
};
type Cambio = { equipo_id: string | null; funciones: Funcion[] | null; puestos: string[]; personas: string[]; nota: string };
type Miembro = { user_id: string; puesto: string | null; rol: string };
const lista = (l: string[]) => l.map((x) => `«${x}»`).join(", ");
const titulo = (n: NumeroPanel) => n.nombre || n.telefono || "Número sin nombre";
/** Lo que sale por ese número sin que nadie lo escriba a mano. */
function automatico(n: NumeroPanel): string[] {
  const r: string[] = [];
  if (n.principal) r.push("Avisos de calendarios y formularios que no tienen otro número elegido");
  if (n.calendarios.length) r.push(`Calendarios ${lista(n.calendarios)}`);
  if (n.formularios.length) r.push(`Formularios ${lista(n.formularios)}`);
  if (n.comunidades.length) r.push(`Comunidades ${lista(n.comunidades)}`);
  return r;
}

export function VistaNumeros() {
  const { sesion, admin, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [numeros, setNumeros] = useState<NumeroPanel[] | null>(null);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [puestos, setPuestos] = useState<Puesto[]>([]);
  const [error, setError] = useState("");
  const [abierto, setAbierto] = useState<string | null>(null);

  const leer = useCallback(async () => {
    const { data, error } = await supabase().rpc("mkt_wa_numeros_panel", { eid });
    if (error) { setError(error.message); return; }
    setError(""); setNumeros(((data ?? []) as NumeroPanel[]).map((n) => ({ ...n, funciones: n.funciones ?? [], puestos: n.puestos ?? [], personas: n.personas ?? [] })));
  }, [eid]);
  useEffect(() => {
    if (!admin) return;
    void Promise.resolve().then(leer);
    leerEquipo(eid).then(setEquipo, () => {});
    leerPuestos(eid).then(setPuestos, () => {});
    supabase().from("mkt_miembros").select("user_id,puesto,rol").eq("empresa_id", eid).then(({ data }) => setMiembros((data ?? []) as Miembro[]));
  }, [admin, eid, leer]);

  if (!admin) return <div className="empty">Solo un administrador puede ver los números de la empresa. El tuyo lo conectas en <Link href="/ventas/mi-agenda">Mi agenda</Link>.</div>;
  if (error) return <div className="empty">No se pudieron leer los números: {error}</div>;
  if (!numeros) return <div className="empty">Cargando…</div>;

  const guardar = async (n: NumeroPanel, c: Cambio) => {
    const { error } = await supabase().rpc("mkt_wa_numero_guardar", { eid, p_numero: n.numero, p_equipo: c.equipo_id, p_funciones: c.funciones, p_puestos: c.puestos, p_personas: c.personas, p_nota: c.nota });
    if (error) throw new Error(error.message);
    aviso("Guardado");
    await leer();
    setAbierto(null);
  };
  const miembroDe = (p?: Persona) => miembros.find((m) => m.user_id === p?.user_id);
  const puestoDe = (p?: Persona) => {
    const m = miembroDe(p);
    return m ? puestos.find((x) => x.k === m.puesto)?.t ?? (m.rol === "admin" ? "Administrador" : "Sin puesto") : "Sin cuenta en la app";
  };
  const empresa = numeros.filter((n) => !n.equipo_id), personales = numeros.filter((n) => n.equipo_id);
  // Quien ya entra en la app y no puede escribir desde ningún número.
  const faltan = equipo.filter((p) => {
    const m = miembroDe(p);
    return m && m.rol !== "admin" && !personales.some((n) => n.equipo_id === p.id) && !empresa.some((n) => n.personas.includes(p.id) || (m.puesto && n.puestos.includes(m.puesto)));
  });
  const acceso = (n: NumeroPanel) => {
    if (!n.equipo_id) return quienAccede(n, puestos, equipo);
    const p = equipo.find((x) => x.id === n.equipo_id);
    return p ? `Solo ${p.nombre} (${puestoDe(p)})` : "Solo su dueño";
  };
  const fila = (n: NumeroPanel) => (
    <button key={n.numero} type="button" className="nums-n" onClick={() => setAbierto(n.numero)}>
      <span className={"wa-punto " + (n.conectado ? "ok" : "mal")} />
      <span className="nums-quien"><b>{titulo(n)}{n.principal && <em className="wa-est ok">Principal</em>}{n.prueba && <em className="wa-est prueba">Modo prueba</em>}</b>
        <small>{[n.telefono, n.modo === "api" ? "API oficial" : "QR", n.conectado ? null : "sin conectar", n.nota].filter(Boolean).join(" · ")}</small></span>
      <span className="nums-fs">{FUNCIONES.filter((f) => n.funciones.includes(f.k)).map((f) => <i key={f.k}>{f.t}</i>)}</span>
      <span className="nums-acc"><small>Acceso</small>{acceso(n)}</span>
      <span className="nums-editar" aria-hidden="true">Editar</span>
    </button>
  );
  const enEdicion = numeros.find((n) => n.numero === abierto);
  return (
    <div className="nums">
      <div className="nums-cab"><h1>Números de WhatsApp</h1><Link href="/configuracion/conexiones?h=whatsapp" className="btn">Conectar o quitar números</Link></div>
      <section>
        <h2>De la empresa</h2>
        {empresa.length ? <div className="nums-lista">{empresa.map(fila)}</div> : <p className="empty">Ningún número de empresa conectado.</p>}
      </section>
      <section>
        <h2>Personales del equipo</h2>
        <p className="meta">Cada persona conecta el suyo en Mi agenda y es solo para ella. Su responsable y los administradores pueden leer sus chats, pero no escribir desde él.</p>
        {personales.length ? <div className="nums-lista">{personales.map(fila)}</div> : <p className="empty">Nadie del equipo ha conectado su número todavía.</p>}
        {!!faltan.length && <p className="nums-faltan">Sin ningún número para escribir: {faltan.map((p) => `${p.nombre} (${puestoDe(p)})`).join(", ")}.</p>}
      </section>
      <section>
        <h2>Qué números hacen cada cosa</h2>
        <dl className="nums-reglas">
          {FUNCIONES.map((f) => { const l = numeros.filter((n) => n.funciones.includes(f.k)); return <div key={f.k}><dt>{f.t}</dt><dd>{l.length ? l.map(titulo).join(", ") : "Ninguno"}</dd></div>; })}
        </dl>
      </section>
      <details className="nums-ayuda">
        <summary>Desde qué número sale cada mensaje</summary>
        <dl className="nums-reglas">
          <div><dt>Contestar a alguien</dt><dd>Desde el último número por QR al que escribió, de los que puedes usar en ese apartado. Si está desconectado, da error y no usa otro.</dd></div>
          <div><dt>Escribir primero, un administrador</dt><dd>Desde el último número que se usó con esa persona. Si no hay ninguno, desde el principal.</dd></div>
          <div><dt>Escribir primero, alguien del equipo</dt><dd>Desde su número. Si no tiene, desde el de la empresa al que tiene acceso.</dd></div>
          <div><dt>Número por la API oficial</dt><dd>Va aparte: en el chat se elige entre él y el de siempre.</dd></div>
          <div><dt>Avisos automáticos</dt><dd>Desde el número elegido en cada calendario, formulario o comunidad. Si no hay ninguno elegido, desde el principal.</dd></div>
        </dl>
      </details>
      {enEdicion && <Editar key={enEdicion.numero} n={enEdicion} equipo={equipo} puestos={puestos} puestoDe={puestoDe} esAdmin={(p) => miembroDe(p)?.rol === "admin"} guardar={guardar} cerrar={() => setAbierto(null)} />}
    </div>
  );
}

function Editar({ n, equipo, puestos, puestoDe, esAdmin, guardar, cerrar }: {
  n: NumeroPanel; equipo: Persona[]; puestos: Puesto[]; puestoDe: (p?: Persona) => string; esAdmin: (p: Persona) => boolean; guardar: (n: NumeroPanel, c: Cambio) => Promise<void>; cerrar: () => void;
}) {
  const [dueno, setDueno] = useState(n.equipo_id ?? "");
  const [fs, setFs] = useState<Funcion[]>(n.funciones);
  const [tocado, setTocado] = useState(n.configurado); // personal sin tocar: siguen a su puesto
  const [ps, setPs] = useState(n.puestos);
  const [quien, setQuien] = useState(n.personas);
  const [nota, setNota] = useState(n.nota ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const caja = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = caja.current; if (d && !d.open) d.showModal(); }, []);
  const fijo = n.principal || n.modo === "api"; // siempre de la empresa
  const auto = automatico(n);
  const alternar = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  const enviar = async () => {
    setOcupado(true); setError("");
    try { await guardar(n, { equipo_id: dueno || null, funciones: dueno && !tocado ? null : fs, puestos: ps, personas: quien, nota: nota.trim() }); }
    catch (e) { setError((e as Error).message); setOcupado(false); }
  };
  return (
    <dialog ref={caja} className="nums-ed" aria-label={titulo(n)} onClose={cerrar} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <form onSubmit={(e) => { e.preventDefault(); if (!ocupado) void enviar(); }}>
        <header><h2>{titulo(n)}</h2><small>{[n.telefono, n.modo === "api" ? "API oficial" : "QR"].filter(Boolean).join(" · ")}</small></header>
        {!fijo && <label className="nums-campo">De quién es
          <select value={dueno} onChange={(e) => {
            setDueno(e.target.value);
            // Al pasar a otra persona, las funciones vuelven a salir de su puesto.
            if (e.target.value && e.target.value !== n.equipo_id) setTocado(false);
            if (e.target.value === n.equipo_id) { setTocado(n.configurado); setFs(n.funciones); }
          }}>
            <option value="">De la empresa</option>
            {equipo.map((p) => <option key={p.id} value={p.id}>Personal de {p.nombre}</option>)}
          </select></label>}
        <fieldset>
          <legend>Funciones</legend>
          {dueno && !tocado && dueno !== n.equipo_id
            ? <p className="meta">Las de su puesto ({puestoDe(equipo.find((p) => p.id === dueno))}). Cuando lo guardes podrás cambiarlas.</p>
            : funcionesDe(n.modo).map((f) => (
              <label key={f.k} className="nums-op"><input type="checkbox" checked={fs.includes(f.k)} onChange={() => { setFs(alternar(fs, f.k)); setTocado(true); }} />
                <span><b>{f.t}</b><small>{f.d}</small></span></label>))}
          {dueno && dueno === n.equipo_id && tocado && <button type="button" className="btn ghost mini" onClick={() => { setTocado(false); setFs(funcionesPuesto(n.uso)); }}>Volver a las de su puesto</button>}
        </fieldset>
        <fieldset>
          <legend>Quién tiene acceso</legend>
          {dueno ? <p className="meta">Solo {equipo.find((p) => p.id === dueno)?.nombre ?? "su dueño"}. Su responsable y los administradores pueden leer sus chats.</p> : <>
            <p className="meta">Ven los chats de este número y escriben desde él, en los apartados que ya tenga su puesto.</p>
            <div className="nums-chips">
              <label className="on fijo"><input type="checkbox" checked disabled />Administradores</label>
              {puestos.filter((p) => p.k !== "admin" && p.nivel !== "admin").map((p) => <label key={p.k} className={ps.includes(p.k) ? "on" : ""}><input type="checkbox" checked={ps.includes(p.k)} onChange={() => setPs(alternar(ps, p.k))} />{plural(p.t)}</label>)}
            </div>
            <p className="nums-sub">Personas concretas</p>
            <div className="nums-chips">
              {equipo.filter((p) => !esAdmin(p) || quien.includes(p.id)).map((p) => <label key={p.id} className={quien.includes(p.id) ? "on" : ""} title={puestoDe(p)}><input type="checkbox" checked={quien.includes(p.id)} onChange={() => setQuien(alternar(quien, p.id))} />{p.nombre}</label>)}
            </div>
          </>}
        </fieldset>
        <label className="nums-campo">Nota<input type="text" value={nota} maxLength={200} placeholder="Ej.: webinars" onChange={(e) => setNota(e.target.value)} /></label>
        {!!auto.length && <details><summary>Envíos automáticos que salen por él</summary><ul>{auto.map((a) => <li key={a}>{a}</li>)}</ul></details>}
        {error && <p className="con-mal" role="alert">{error}</p>}
        <footer>
          <button type="button" className="btn ghost" onClick={() => caja.current?.close()}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={ocupado || (!fs.length && (!dueno || tocado))}>{ocupado ? "Guardando…" : "Guardar"}</button>
        </footer>
      </form>
    </dialog>
  );
}
