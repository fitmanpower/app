"use client";
// Claves API: para que otra IA o programa (p. ej. Grok) lea los datos de la app, los cambie o proponga cambios de código.
// La clave solo se ve una vez al crearla; se puede revocar en cualquier momento.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";

type Clave = { id: string; nombre: string; prefijo: string; escribir: boolean; codigo: boolean; created_at: string; ultimo_uso: string | null; usos: number; revocada_at: string | null };
type Registro = { at: string; clave: string; accion: string; detalle: Record<string, unknown> };

const URL_API = process.env.NEXT_PUBLIC_SUPABASE_URL + "/functions/v1/mkt-api";
const fecha = (s: string | null) => (s ? new Date(s).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Nunca");

export function VistaClavesApi() {
  const { sesion, admin, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [claves, setClaves] = useState<Clave[] | null>(null);
  const [registro, setRegistro] = useState<Registro[]>([]);
  const [github, setGithub] = useState<string | null>(null);
  const [nueva, setNueva] = useState<{ nombre: string; escribir: boolean; codigo: boolean } | null>(null);
  const [creada, setCreada] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [yendo, setYendo] = useState(false);

  const leer = useCallback(() => {
    const sb = supabase();
    return Promise.all([
      sb.rpc("mkt_claves_api", { eid }), sb.rpc("mkt_registro_api", { eid, p_limite: 30 }), sb.rpc("mkt_credenciales_guardadas", { eid }),
    ]).then(([c, r, g]) => {
      if (c.error) return aviso("No se pudieron leer las claves: " + c.error.message);
      setClaves(c.data as Clave[]);
      setRegistro((r.data ?? []) as Registro[]);
      setGithub(((g.data ?? []) as { herramienta: string; updated_at: string }[]).find((x) => x.herramienta === "github")?.updated_at ?? null);
    });
  }, [eid, aviso]);
  useEffect(() => { if (admin) leer(); }, [admin, leer]);

  if (!admin) return <div className="empty">Solo un administrador puede gestionar las claves API.</div>;

  const crear = async () => {
    if (!nueva) return;
    setYendo(true);
    const { data, error } = await supabase().rpc("mkt_crear_clave_api", { eid, p_nombre: nueva.nombre, p_escribir: nueva.escribir, p_codigo: nueva.codigo });
    setYendo(false);
    if (error) return aviso("No se pudo crear: " + error.message);
    setCreada(data as string); setNueva(null); leer();
  };
  const revocar = async (k: Clave) => {
    if (!window.confirm(`¿Revocar «${k.nombre}»? Dejará de funcionar al momento.`)) return;
    const { error } = await supabase().rpc("mkt_revocar_clave_api", { eid, p_id: k.id });
    if (error) return aviso("No se pudo revocar: " + error.message);
    aviso("Clave revocada"); leer();
  };
  const guardarGithub = async (quitar = false) => {
    const { error } = await supabase().rpc("mkt_guardar_credencial", { eid, herr: "github", secreto: quitar ? "" : token.trim(), datos: { repo: "fitmanpower/app", rama: "main" } });
    if (error) return aviso("No se pudo guardar: " + error.message);
    setToken(""); aviso(quitar ? "GitHub desconectado" : "Token de GitHub guardado"); leer();
  };
  const copiar = (t: string) => navigator.clipboard.writeText(t).then(() => aviso("Copiado"), () => aviso("No se pudo copiar"));
  const textoGrok = (k: string) => `Tienes acceso a la app de FITMANPOWER mediante su API.
Base: ${URL_API}
Clave: ${k}  (cabecera «Authorization: Bearer <clave>»)
Empieza con GET ${URL_API}/ : te dice qué tablas hay, sus columnas, qué puedes hacer y el stack técnico.
Para escribir (crear/cambiar datos y proponer código) usa el conector MCP: en grok.com/connectors → New Connector → Custom, URL ${URL_API}/mcp?clave=${k}
Los cambios de código se proponen con POST /codigo/cambio: crean una PR que reviso yo antes de publicar.`;

  return (
    <div className="usr">
      <div className="usr-cab">
        <div><h2>Claves API</h2><p className="sub">Para que otra IA o programa (por ejemplo Grok) revise la app y trabaje en ella.</p></div>
        <button type="button" className="gl-nuevo" onClick={() => setNueva({ nombre: "Grok", escribir: false, codigo: true })}>+ Nueva clave</button>
      </div>
      <p className="meta">Dirección de la API: <b>{URL_API}</b> · Solo ve los datos de marketing y ventas de esta empresa; nunca contraseñas, credenciales ni usuarios.</p>

      {creada && (
        <div className="api-creada">
          <b>Copia la clave ahora: no se vuelve a mostrar.</b>
          <code>{creada}</code>
          <div className="usr-acc">
            <button type="button" className="btn" onClick={() => copiar(creada)}>Copiar clave</button>
            <button type="button" className="btn primary" onClick={() => copiar(textoGrok(creada))}>Copiar instrucciones para Grok</button>
            <button type="button" className="btn" onClick={() => copiar(`${URL_API}/mcp?clave=${creada}`)}>Copiar URL del conector MCP</button>
            <span />
            <button type="button" className="btn" onClick={() => setCreada(null)}>Hecho</button>
          </div>
        </div>
      )}

      {!claves ? <div className="empty">Cargando…</div> : !claves.length ? <div className="empty">Aún no hay claves.</div> : (
        <table className="usr-t">
          <thead><tr><th>Nombre</th><th>Puede</th><th>Último uso</th><th /></tr></thead>
          <tbody>
            {claves.map((k) => (
              <tr key={k.id} style={{ cursor: "default", opacity: k.revocada_at ? 0.5 : 1 }}>
                <td>{k.nombre}<div className="meta">{k.prefijo}… · creada {fecha(k.created_at)}</div></td>
                <td>Leer{k.escribir ? " · Cambiar datos" : ""}{k.codigo ? " · Proponer código" : ""}</td>
                <td>{fecha(k.ultimo_uso)}{k.usos ? <div className="meta">{k.usos} llamadas</div> : null}</td>
                <td>{k.revocada_at ? <span className="pill">Revocada</span> : <button type="button" className="ge-mas" onClick={() => revocar(k)}>Revocar</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3 style={{ marginTop: 28 }}>Acceso al código (GitHub)</h3>
      <p className="meta">Para que una clave con «Proponer código» lea el código y proponga cambios, pega un token de GitHub de grano fino solo para el repositorio <b>fitmanpower/app</b> con permisos Contents y Pull requests (lectura y escritura). Los cambios siempre llegan como propuesta (PR): nada se publica hasta que la fusionas.</p>
      {github ? (
        <p>✅ Conectado (actualizado {fecha(github)}) <button type="button" className="ge-mas" onClick={() => guardarGithub(true)}>Desconectar</button></p>
      ) : (
        <div className="usr-acc" style={{ marginTop: 8 }}>
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" style={{ flex: 1 }} />
          <button type="button" className="btn primary" disabled={!token.trim()} onClick={() => guardarGithub()}>Guardar token</button>
        </div>
      )}
      <p className="meta"><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Crear el token en GitHub →</a></p>

      {registro.length > 0 && (
        <>
          <h3 style={{ marginTop: 28 }}>Últimos cambios hechos con las claves</h3>
          <table className="usr-t">
            <tbody>{registro.map((r, i) => (
              <tr key={i} style={{ cursor: "default" }}>
                <td>{fecha(r.at)}</td><td>{r.clave}</td><td>{r.accion}</td>
                <td className="meta">{typeof r.detalle.pr === "string" ? <a href={r.detalle.pr} target="_blank" rel="noreferrer">Ver propuesta</a> : r.detalle.filas != null ? `${r.detalle.filas} filas` : ""}</td>
              </tr>
            ))}</tbody>
          </table>
        </>
      )}

      {nueva && (
        <div className="usr-fondo" onClick={() => setNueva(null)}>
          <div className="usr-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Nueva clave">
            <h3>Nueva clave API</h3>
            <label className="ge-campo">Nombre<input value={nueva.nombre} autoFocus onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} placeholder="Grok" /></label>
            <div className="ge-campo">Qué puede hacer
              <div className="usr-checks">
                <label><input type="checkbox" checked disabled /> Leer los datos de marketing y ventas</label>
                <label><input type="checkbox" checked={nueva.escribir} onChange={(e) => setNueva({ ...nueva, escribir: e.target.checked })} /> Cambiar datos (contenidos, lead magnets, embudos, agendas, formularios, enlaces)</label>
                <label><input type="checkbox" checked={nueva.codigo} onChange={(e) => setNueva({ ...nueva, codigo: e.target.checked })} /> Leer el código y proponer cambios (PR que revisas tú)</label>
              </div>
            </div>
            <div className="usr-acc">
              <span />
              <button type="button" className="btn" onClick={() => setNueva(null)}>Cancelar</button>
              <button type="button" className="btn primary" disabled={yendo || !nueva.nombre.trim()} onClick={crear}>{yendo ? "Creando…" : "Crear clave"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
