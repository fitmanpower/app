"use client";
// Marketing › Lead magnets: páginas, PDF y presentaciones que hace Claude (por encargo o desde un artefacto), con los datos de cada lead.
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "../../Contexto";
import { claudeConectado, conectarClaude, leerCasos, leerMetricas, leerPaginas, suscribir, traer, type Caso, type Metricas, type Pagina } from "../datos";
import { Casos } from "./Casos";
import { Ficha } from "./Ficha";
import { Nuevo } from "./Nuevo";

export function VistaLeadMagnets() {
  const { sesion, editor } = useMarketing(), eid = sesion.empresaId;
  const [paginas, setPaginas] = useState<Pagina[] | null>(null), [metricas, setMetricas] = useState<Map<string, Metricas>>(new Map()), [casos, setCasos] = useState<Caso[]>([]), [ver, setVer] = useState<"paginas" | "casos">("paginas");
  const [conectado, setConectado] = useState<boolean | null>(null), [error, setError] = useState(""), [abierta, setAbierta] = useState("");
  /** Lo que hay que pegarle a Claude cuando la app no puede avisarle sola. */
  const [encargo, setEncargo] = useState<{ id: string; mensaje: string; detalle: string } | null>(null);

  const leer = useCallback(() => Promise.all([leerPaginas(eid), leerMetricas(eid), leerCasos(eid)]).then(([p, m, c]) => { setPaginas(p); setMetricas(m); setCasos(c); setError(""); }, (e) => setError(String(e.message ?? e))), [eid]);
  useEffect(() => { void leer(); claudeConectado(eid).then(setConectado, () => {}); return suscribir(eid, () => void leer()); }, [eid, leer]);
  const esperando = !!paginas?.some((p) => p.estado === "esperando");
  // Por si se corta el aviso en directo mientras Claude trae una página.
  useEffect(() => { if (!esperando) return; const t = setInterval(() => void leer(), 10000); return () => clearInterval(t); }, [esperando, leer]);

  const pedir = async (id: string, cambio = "") => {
    const r = await traer(id, cambio);
    setEncargo(r.avisado ? null : { id, mensaje: r.mensaje, detalle: r.detalle });
    await leer();
  };
  if (error && !paginas) return <div className="empty">No se pudieron leer los lead magnets: {error}<br />Si se acaba de publicar, espera un par de minutos y recarga.</div>;
  if (!paginas) return <div className="center">Cargando…</div>;
  return (
    <div className="lmg">
      <h1>Lead magnets</h1>
      <div className="seg lmg-seg" role="group" aria-label="Ver">
        <button type="button" aria-pressed={ver === "paginas"} onClick={() => setVer("paginas")}>Lead magnets</button>
        <button type="button" aria-pressed={ver === "casos"} onClick={() => setVer("casos")}>Casos de éxito</button>
      </div>
      {ver === "casos" ? <Casos casos={casos} paginas={paginas} alCambiar={leer} /> : <>
      {editor && <Nuevo casos={casos} alCrear={async (id, conClaude) => { setAbierta(id); await leer(); if (conClaude) await pedir(id); }} />}
      {encargo && paginas.some((p) => p.id === encargo.id && p.estado !== "lista") && <Encargo {...encargo} onCerrar={() => setEncargo(null)} />}
      {conectado === false && sesion.rol === "admin" && <Conectar alConectar={() => setConectado(true)} />}
      <div className="lmg-lista">
        {paginas.map((p) => <Ficha key={p.id} p={p} m={metricas.get(p.id)} abierta={abierta === p.id} onAbrir={() => setAbierta(abierta === p.id ? "" : p.id)} alCambiar={leer} onPedir={(cambio) => pedir(p.id, cambio)} />)}
        {!paginas.length && <div className="empty">Aún no hay ninguno. Escribe arriba lo que quieres o pega el enlace de un artefacto.</div>}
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
