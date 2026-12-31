"use client";
// Marketing › Lead magnets: páginas, PDF y presentaciones que hace Claude (por encargo o desde un artefacto), con los datos de cada lead.
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "../../Contexto";
import { borrarCarpeta, claudeConectado, conectarClaude, guardarCarpeta, leerCarpetas, leerCasos, leerMetricas, leerPaginas, suscribir, traer, type Carpeta, type Caso, type Metricas, type Pagina } from "../datos";
import { Casos } from "./Casos";
import { Ficha } from "./Ficha";
import { Nuevo } from "./Nuevo";

export function VistaLeadMagnets() {
  const { sesion, editor, aviso } = useMarketing(), eid = sesion.empresaId;
  const [paginas, setPaginas] = useState<Pagina[] | null>(null), [metricas, setMetricas] = useState<Map<string, Metricas>>(new Map()), [casos, setCasos] = useState<Caso[]>([]), [ver, setVer] = useState<"paginas" | "casos">("paginas");
  const [conectado, setConectado] = useState<boolean | null>(null), [error, setError] = useState(""), [abierta, setAbierta] = useState("");
  /** Lo que hay que pegarle a Claude cuando la app no puede avisarle sola. */
  const [encargo, setEncargo] = useState<{ id: string; mensaje: string; detalle: string } | null>(null);

  /** Carpeta que se ve: "" = todos, «sin» = los que no tienen, o su id. */
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]), [elegida, setElegida] = useState("");

  const leer = useCallback(() => Promise.all([leerPaginas(eid), leerMetricas(eid), leerCasos(eid), leerCarpetas(eid)]).then(([p, m, c, k]) => { setPaginas(p); setCarpetas(k); setMetricas(m); setCasos(c); setError(""); }, (e) => setError(String(e.message ?? e))), [eid]);
  useEffect(() => { void leer(); claudeConectado(eid).then(setConectado, () => {}); return suscribir(eid, () => void leer()); }, [eid, leer]);
  const esperando = !!paginas?.some((p) => p.estado === "esperando");
  // Por si se corta el aviso en directo mientras Claude trae una página.
  useEffect(() => { if (!esperando) return; const t = setInterval(() => void leer(), 10000); return () => clearInterval(t); }, [esperando, leer]);

  const pedir = async (id: string, cambio = "") => {
    const r = await traer(id, cambio);
    setEncargo(r.avisado ? null : { id, mensaje: r.mensaje, detalle: r.detalle });
    await leer();
  };
  const nombrar = async (c?: Carpeta) => {
    const n = window.prompt("Nombre de la carpeta", c?.nombre ?? "")?.trim();
    if (!n || n === c?.nombre) return;
    try { const id = await guardarCarpeta(eid, n, c?.id); await leer(); setElegida(id); } catch (e) { aviso((e as Error).message); }
  };
  const quitar = async (c: Carpeta) => {
    if (!window.confirm(`¿Borrar la carpeta «${c.nombre}»? Sus lead magnets no se borran: quedan sin carpeta.`)) return;
    try { await borrarCarpeta(c.id); setElegida(""); await leer(); aviso("Carpeta borrada"); } catch (e) { aviso((e as Error).message); }
  };
  if (error && !paginas) return <div className="empty">No se pudieron leer los lead magnets: {error}<br />Si se acaba de publicar, espera un par de minutos y recarga.</div>;
  if (!paginas) return <div className="center">Cargando…</div>;
  const actual = carpetas.find((c) => c.id === elegida), sueltos = paginas.filter((p) => !p.carpeta_id).length;
  // Si la carpeta que se veía ya no está, se ven todos.
  const vista = actual ? actual.id : elegida === "sin" && sueltos && carpetas.length ? "sin" : "";
  const visibles = vista ? paginas.filter((p) => (vista === "sin" ? !p.carpeta_id : p.carpeta_id === vista)) : paginas;
  return (
    <div className="lmg">
      <h1>Lead magnets</h1>
      <div className="seg lmg-seg" role="group" aria-label="Ver">
        <button type="button" aria-pressed={ver === "paginas"} onClick={() => setVer("paginas")}>Lead magnets</button>
        <button type="button" aria-pressed={ver === "casos"} onClick={() => setVer("casos")}>Casos de éxito</button>
      </div>
      {ver === "casos" ? <Casos casos={casos} paginas={paginas} alCambiar={leer} /> : <>
      {editor && <Nuevo casos={casos} carpeta={actual?.id} alCrear={async (id, conClaude) => { setAbierta(id); await leer(); if (conClaude) await pedir(id); }} />}
      {encargo && paginas.some((p) => p.id === encargo.id && p.estado !== "lista") && <Encargo {...encargo} onCerrar={() => setEncargo(null)} />}
      {conectado === false && sesion.rol === "admin" && <Conectar alConectar={() => setConectado(true)} />}
      {(carpetas.length > 0 || editor) && <nav className="lmg-carpetas" aria-label="Carpetas">
        {carpetas.length > 0 && <button type="button" aria-pressed={!vista} onClick={() => setElegida("")}>Todos <small>{paginas.length}</small></button>}
        {carpetas.map((c) => <button key={c.id} type="button" aria-pressed={vista === c.id} onClick={() => setElegida(c.id)}>📁 {c.nombre} <small>{paginas.filter((p) => p.carpeta_id === c.id).length}</small></button>)}
        {carpetas.length > 0 && sueltos > 0 && <button type="button" aria-pressed={vista === "sin"} onClick={() => setElegida("sin")}>Sin carpeta <small>{sueltos}</small></button>}
        {editor && <button type="button" className="nueva" onClick={() => nombrar()}>+ Nueva carpeta</button>}
      </nav>}
      {actual && editor && <div className="lmg-carpeta"><h2>{actual.nombre}</h2><button type="button" className="btn ghost" onClick={() => nombrar(actual)}>Renombrar</button><button type="button" className="btn ghost" onClick={() => quitar(actual)} aria-label="Borrar carpeta">Borrar</button></div>}
      <div className="lmg-lista">
        {visibles.map((p) => <Ficha key={p.id} p={p} carpetas={carpetas} m={metricas.get(p.id)} abierta={abierta === p.id} onAbrir={() => setAbierta(abierta === p.id ? "" : p.id)} alCambiar={leer} onPedir={(cambio) => pedir(p.id, cambio)} />)}
        {actual && !visibles.length && <div className="empty">Esta carpeta está vacía. Lo que crees ahora se guarda aquí; para mover uno que ya tienes, elige la carpeta en su ficha.</div>}
        {!paginas.length && !actual && <div className="empty">Aún no hay ninguno. Escribe arriba lo que quieres o pega el enlace de un artefacto.</div>}
      </div></>}
    </div>
  );
}

function Encargo({ mensaje, detalle, onCerrar }: { mensaje: string; detalle: string; onCerrar: () => void }) {
  const { aviso } = useMarketing();
  return (
    <section className="lmg-caja" aria-label="Pásaselo a Claude">
      <h2>Pega este mensaje a Claude</h2>
      <p>{detalle && `${detalle} `}Cuando acabe, la página aparece aquí sola. El mensaje vale un día.</p>
      <textarea readOnly rows={4} value={mensaje} aria-label="Mensaje para Claude" onFocus={(e) => e.target.select()} />
      <div className="bar"><button type="button" className="btn primary" onClick={() => navigator.clipboard?.writeText(mensaje).then(() => aviso("Mensaje copiado"), () => aviso("No se ha podido copiar: selecciónalo a mano"))}>Copiar mensaje</button><button type="button" className="btn ghost" onClick={onCerrar}>Cerrar</button></div>
    </section>
  );
}

/** Una sola vez: la dirección y el token de la tarea de Claude que trae los artefactos. */
function Conectar({ alConectar }: { alConectar: () => void }) {
  const { sesion, aviso } = useMarketing(), [url, setUrl] = useState(""), [token, setToken] = useState(""), [msg, setMsg] = useState("");
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg("");
    try { await conectarClaude(sesion.empresaId, url, token); alConectar(); aviso("Claude conectado"); } catch (x) { setMsg((x as Error).message); }
  };
  return (
    <details className="lmg-caja">
      <summary>Conecta Claude para que lo haga solo, sin copiar mensajes (una sola vez)</summary>
      <ol>
        <li>Abre <a href="https://claude.ai/code/routines" target="_blank" rel="noopener">tus tareas de Claude</a> y entra en «Lead magnets de la app».</li>
        <li>En su menú elige «Edit». En «Trigger», pulsa «+» y elige «API».</li>
        <li>Copia la «Fire URL», pulsa «Generate token» y copia el token. Pega aquí las dos cosas.</li>
      </ol>
      <form onSubmit={enviar}>
        <label className="f">Fire URL<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://api.anthropic.com/v1/claude_code/routines/…/fire" /></label>
        <label className="f">Token<input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} /></label>
        <div className="bar"><button type="submit" className="btn primary" disabled={!url.trim() || !token.trim()}>Conectar</button></div>
        {msg && <p className="err" role="alert">{msg}</p>}
      </form>
    </details>
  );
}
