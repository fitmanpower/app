"use client";
// Configuración → Orígenes de leads, en 3 niveles (Carlos, 18-dic):
//   1. Sistema de captación (Instagram, Webinar, VSL, Meteórico…): nombre, activo, frases y textos de enlace que lo delatan.
//   2. Subsistema (los de Instagram de serie y los propios de cualquier sistema, p. ej. tipos de Meteórico): nombre,
//      si cuenta en las métricas y sus reglas (palabras clave, regalos, frases).
//   3. CTA y contenido: salen solos de la conversación (palabra clave y reel o story).
// Debajo, las zonas del Perfil de Instagram (réplica del Perfil). Los ejemplos sirven para comprobar que se clasifican bien.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMarketing } from "@/marketing/Contexto";
import {
  BIENVENIDA_SERIE, DESTACADAS_HORAS, DM_SERIE, INBOUND_SERIE, ORIGENES, REGALOS_SERIE, SISTEMAS_SERIE, origenDe, sistemasDe, subsDe,
  type AjusteOrigen, type AjusteSub, type Origen, type OrigenesCfg, type Regalo, type Sistema, type Subsistema,
} from "@/marketing/logica/origenes";
import {
  ejemplosOrigen, estadoRecarga, guardarOrigenes, leerOrigenes, reclasificar, resumenNiveles, resumenOrigenes,
  type EjemploOrigen, type ResumenNivel, type ResumenOrigen,
} from "@/marketing/datos/origenes";
import "./origenes.css";

const PERIODOS = [7, 30, 90];
const pct = (a: number, b: number) => (b ? Math.round((a * 100) / b) + " %" : "—");
const lineas = (t: string) => t.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
const fecha = (s: string) => new Date(s).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function VistaOrigenes() {
  const { sesion, admin, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [cfg, setCfg] = useState<OrigenesCfg | null>(null);
  const [guardado, setGuardado] = useState("");
  const [dias, setDias] = useState(30);
  const [cifras, setCifras] = useState<{ dias: number; m: Map<string, ResumenOrigen> } | null>(null);
  const [niveles, setNiveles] = useState<{ dias: number; ls: ResumenNivel[] } | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [recarga, setRecarga] = useState<{ hist_desde: string | null } | null>(null);
  const [yendo, setYendo] = useState(false);

  useEffect(() => {
    leerOrigenes(eid, true).then((c) => { setCfg(c); setGuardado(JSON.stringify(c)); }, (e) => aviso("No se pudieron leer los orígenes: " + e.message));
    estadoRecarga(eid).then(setRecarga, () => {});
  }, [eid, aviso]);
  useEffect(() => {
    const desde = new Date(Date.now() - dias * 864e5);
    resumenOrigenes(eid, desde).then((r) => setCifras({ dias, m: new Map(r.map((x) => [x.fuente, x])) }), (e) => aviso("No se pudieron leer las cifras: " + e.message));
    resumenNiveles(eid, desde).then((ls) => setNiveles({ dias, ls }), () => setNiveles({ dias, ls: [] })); // sin la migración de 3 niveles, vacío
  }, [eid, dias, aviso]);

  const res = cifras?.dias === dias ? cifras.m : null; // null mientras carga el periodo elegido
  const cambiado = cfg != null && JSON.stringify(cfg) !== guardado;
  const reglasCambiadas = useMemo(() => {
    if (!cfg) return false;
    const g = JSON.parse(guardado || "{}") as OrigenesCfg, sinAjustes = (c: OrigenesCfg) => JSON.stringify({ ...c, ajustes: undefined, subs: Object.fromEntries(Object.entries(c.subs ?? {}).map(([k, v]) => [k, { ...v, nombre: undefined }])) });
    return sinAjustes(cfg) !== sinAjustes(g);
  }, [cfg, guardado]);

  const ajustar = (k: string, a: Partial<AjusteOrigen>) => setCfg((c) => ({ ...c, ajustes: { ...c?.ajustes, [k]: { ...c?.ajustes?.[k], ...a } } }));
  const guardar = async () => {
    if (!cfg) return;
    setYendo(true);
    try {
      await guardarOrigenes(eid, cfg);
      setGuardado(JSON.stringify(cfg));
      aviso(reglasCambiadas ? "Guardado. Las conversaciones nuevas ya usan estas reglas; para las antiguas, pulsa «Reclasificar»." : "Guardado");
    } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
    setYendo(false);
  };
  const lanzarRecarga = async (n: number) => {
    try {
      const ya = await reclasificar(eid, n);
      if (ya) aviso(`Ya hay una reclasificación en marcha (desde el ${new Date(ya).toLocaleDateString("es-ES")}). Espera a que termine.`);
      else aviso(`Reclasificando los últimos ${n} días. Tarda un rato; las cifras se irán actualizando.`);
      setRecarga(await estadoRecarga(eid));
    } catch (e) { aviso("No se pudo: " + (e as Error).message); }
  };

  if (!admin) return <div className="empty">Solo un administrador puede configurar los orígenes.</div>;
  if (!cfg) return <div className="empty">Cargando…</div>;

  const totalCuenta = ORIGENES.filter((o) => !o.derivado && origenDe(cfg, o.k).cuenta).reduce((s, o) => s + (res?.get(o.k)?.contactos ?? 0), 0);

  return (
    <div className="usr org">
      <div className="usr-cab">
        <div>
          <h2>Orígenes de leads</h2>
          <p className="sub">Tres niveles: <b>sistema de captación</b> (Instagram, Webinar, VSL…), <b>subsistema</b> (DM info, Inbound reel…) y <b>CTA y contenido</b> (la palabra clave y el reel o story, que la app saca sola). Los calendarios de leads solo llevan el sistema.</p>
        </div>
        <div className="seg" role="group" aria-label="Periodo">
          {PERIODOS.map((n) => <button key={n} type="button" aria-pressed={dias === n} onClick={() => setDias(n)}>{n} días</button>)}
        </div>
      </div>

      <Niveles cfg={cfg} setCfg={setCfg} eid={eid} ls={niveles?.dias === dias ? niveles.ls : null} />

      <h3 className="org-h">Zonas del Perfil de Instagram</h3>
      <p className="meta">Por qué parte del perfil entra cada conversación de Instagram. Sirve para la réplica del Perfil y para Contenidos.</p>
      <table className="usr-t org-t">
        <thead>
          <tr>
            <th>Zona</th><th className="n">Conversaciones</th><th className="n">Responden</th><th className="n">Propuestas</th><th className="n">Agendas</th>
            <th title="Si está apagado, no se cuenta en Perfil ni Contenidos (como la Bienvenida)">Cuenta en métricas</th>
            <th title="Suma en «conversaciones iniciadas» de la réplica del Perfil">Suma en el Perfil</th>
          </tr>
        </thead>
        <tbody>
          {ORIGENES.map((o0) => {
            const o = origenDe(cfg, o0.k), r = res?.get(o.k);
            const abiertoAqui = abierto === o.k;
            return [
              <tr key={o.k} className={(abiertoAqui ? "sel " : "") + (o.cuenta ? "" : "fuera")} onClick={() => setAbierto(abiertoAqui ? null : o.k)}>
                <td><span className="org-ico" aria-hidden>{o.icono}</span><b>{o.nombre}</b>{o.nombre !== o0.nombre && <span className="meta"> ({o0.nombre})</span>}
                  <div className="meta">{o.como}</div></td>
                {o.derivado ? <td className="n meta" colSpan={4}>Se separa de «{origenDe(cfg, o.derivado).nombre}» en el Perfil</td> : <>
                  <td className="n"><b>{res ? (r?.contactos ?? 0).toLocaleString("es-ES") : "…"}</b></td>
                  <td className="n">{r ? pct(r.conversaciones, r.contactos) : "—"}</td>
                  <td className="n">{r ? r.propuestas : "—"}</td>
                  <td className="n">{r ? r.agendas : "—"}</td>
                </>}
                <td onClick={(e) => e.stopPropagation()}>
                  <label className="org-sw"><input type="checkbox" checked={o.cuenta} onChange={(e) => ajustar(o.k, { cuenta: e.target.checked })} /><span>{o.cuenta ? "Sí" : "No"}</span></label>
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <label className="org-sw"><input type="checkbox" checked={o.perfil} disabled={!o.cuenta} onChange={(e) => ajustar(o.k, { perfil: e.target.checked })} /><span>{o.perfil ? "Sí" : "No"}</span></label>
                </td>
              </tr>,
              abiertoAqui && (
                <tr key={o.k + "-d"} className="org-det"><td colSpan={7}>
                  <Detalle o={o} serie={o0} cfg={cfg} setCfg={setCfg} ajustar={ajustar} eid={eid} />
                </td></tr>
              ),
            ];
          })}
        </tbody>
        <tfoot>
          <tr><td><b>Total que cuenta</b><div className="meta">Suma de los orígenes con «Cuenta en métricas»</div></td><td className="n"><b>{res ? totalCuenta.toLocaleString("es-ES") : "…"}</b></td><td colSpan={5} /></tr>
        </tfoot>
      </table>

      <div className="org-recarga">
        <div>
          <b>Aplicar las reglas a conversaciones antiguas</b>
          <p className="meta">Las reglas nuevas se usan cada hora con las conversaciones nuevas. Para volver a clasificar las anteriores, reclasifica un periodo (tarda unos minutos por cada mes).</p>
          {recarga?.hist_desde && <p className="meta"><span className="pill warn">Reclasificando</span> conversaciones desde el {new Date(recarga.hist_desde).toLocaleDateString("es-ES")}…</p>}
        </div>
        <div className="usr-acc">
          {[30, 90, 365].map((n) => <button key={n} type="button" className="btn" disabled={!!recarga?.hist_desde || cambiado} title={cambiado ? "Guarda primero los cambios" : undefined} onClick={() => lanzarRecarga(n)}>Reclasificar {n} días</button>)}
        </div>
      </div>

      {cambiado && (
        <div className="org-barra">
          <span>Tienes cambios sin guardar{reglasCambiadas ? " (reglas de detección)" : ""}.</span>
          <button type="button" className="btn" onClick={() => setCfg(JSON.parse(guardado || "{}"))}>Descartar</button>
          <button type="button" className="btn primary" disabled={yendo} onClick={guardar}>{yendo ? "Guardando…" : "Guardar cambios"}</button>
        </div>
      )}
    </div>
  );
}

type PropsDetalle = {
  o: Origen; serie: Origen; cfg: OrigenesCfg; eid: string;
  setCfg: React.Dispatch<React.SetStateAction<OrigenesCfg | null>>; ajustar: (k: string, a: Partial<AjusteOrigen>) => void;
};

function Detalle({ o, serie, cfg, setCfg, ajustar, eid }: PropsDetalle) {
  const pon = (c: Partial<OrigenesCfg>) => setCfg((x) => ({ ...x, ...c }));
  return (
    <div className="org-card">
      <div className="org-cols">
        <label className="ge-campo">Nombre en la app
          <input type="text" value={cfg.ajustes?.[o.k]?.nombre ?? ""} placeholder={serie.nombre} maxLength={40} onChange={(e) => ajustar(o.k, { nombre: e.target.value })} />
        </label>
        <div className="ge-campo">Cómo se detecta<p className="org-como">{o.como}</p></div>
      </div>

      {o.regla === "inbound" && <ReglaReels cfg={cfg} pon={pon} />}
      {o.regla === "bienvenida" && (
        <Frases titulo="Frases de nuestro mensaje de bienvenida" ayuda="Si el primer mensaje lo enviamos nosotros y contiene alguna, es Bienvenida. Una por línea."
          serie={BIENVENIDA_SERIE} valor={cfg.bienvenida ?? []} onChange={(v) => pon({ bienvenida: v })} />
      )}
      {o.regla === "dmInfo" && (
        <Frases titulo="Frases con las que piden info por DM" ayuda="Además de info, precio, programa, cómo funciona… Una por línea."
          serie={DM_SERIE} valor={cfg.dmInfo ?? []} onChange={(v) => pon({ dmInfo: v })} />
      )}
      {o.regla === "destacadas" && (
        <label className="ge-campo org-horas">Horas para que una story cuente como destacada
          <span><input type="number" min={1} max={720} value={cfg.destacadasHoras ?? DESTACADAS_HORAS}
            onChange={(e) => pon({ destacadasHoras: Math.max(1, Math.min(720, Number(e.target.value) || DESTACADAS_HORAS)) })} /> h</span>
          <small className="meta">Si responde a una story publicada hace más de estas horas, es Destacadas; si no, Stories.</small>
        </label>
      )}
      {o.regla === "anclados" && <p className="meta">Los reels anclados se eligen en <Link href="/marketing/perfil">Instagram → Perfil</Link> (botón 📌 de cada reel).</p>}
      {o.regla === "enlace" && <p className="meta">Se mide con los contadores <b>/l/bio</b> (enlace de la bio) y <b>/l/whatsapp</b> (botones de la web). Las conversaciones llegarán cuando conectes WhatsApp en <Link href="/configuracion/conexiones">Conexiones</Link>.</p>}

      {!o.derivado && <Ejemplos eid={eid} fuente={o.k} />}
    </div>
  );
}

function ReglaReels({ cfg, pon, parte }: { cfg: OrigenesCfg; pon: (c: Partial<OrigenesCfg>) => void; parte?: "inbound" | "regalos" }) {
  const inbound = cfg.inbound ?? INBOUND_SERIE;
  const regalos = cfg.regalos ?? REGALOS_SERIE;
  const ponRegalos = (rs: Regalo[]) => pon({ regalos: rs });
  return (
    <>
      {parte !== "regalos" && <label className="ge-campo">Palabras clave que piden info del programa
        <CampoLista key={cfg.inbound ? "propias" : "serie"} valor={inbound} onChange={(v) => pon({ inbound: v.map((x) => x.toUpperCase()) })} />
        <small className="meta">Separadas por comas. Son siempre de información, nunca de regalo. Añade aquí los nombres que uses como palabra en testimonios (p. ej. ANA). Las palabras de reels que en Lead magnets están como «No hace falta» también cuentan como información. {cfg.inbound && <button type="button" className="org-link" onClick={() => pon({ inbound: undefined })}>Volver a las de serie</button>}</small>
      </label>}
      {parte !== "inbound" && <div className="ge-campo">Regalos (lead magnets) y cómo reconocerlos
        <small className="meta">Si el mensaje contiene alguna de las palabras o frases, la conversación es de ese regalo.</small>
        <div className="org-regalos">
          {regalos.map((r, i) => (
            <div key={(cfg.regalos ? "p" : "s") + i} className="org-regalo">
              <input type="text" value={r.k} aria-label="Regalo" placeholder="Nombre corto" onChange={(e) => ponRegalos(regalos.map((x, j) => (j === i ? { ...x, k: e.target.value } : x)))} />
              <CampoLista valor={r.frases} etiqueta="Palabras o frases" onChange={(v) => ponRegalos(regalos.map((x, j) => (j === i ? { ...x, frases: v } : x)))} />
              <button type="button" className="ge-mas" title="Quitar" aria-label={"Quitar " + r.k} onClick={() => ponRegalos(regalos.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
        </div>
        <div className="usr-acc">
          <button type="button" className="btn" onClick={() => ponRegalos([...regalos, { k: "", frases: [] }])}>+ Añadir regalo</button>
          {cfg.regalos && <button type="button" className="org-link" onClick={() => pon({ regalos: undefined })}>Volver a los de serie</button>}
        </div>
      </div>}
    </>
  );
}

/** Lista separada por comas: guarda el texto tal cual mientras se escribe (para volver a los de serie, se cambia su key). */
function CampoLista({ valor, onChange, etiqueta }: { valor: string[]; onChange: (v: string[]) => void; etiqueta?: string }) {
  const [txt, setTxt] = useState(valor.join(", "));
  return <input type="text" value={txt} aria-label={etiqueta} placeholder="palabras, frases…" onChange={(e) => { setTxt(e.target.value); onChange(lineas(e.target.value)); }} />;
}

function Frases({ titulo, ayuda, serie, valor, onChange }: { titulo: string; ayuda: string; serie: string[]; valor: string[]; onChange: (v: string[]) => void }) {
  const [txt, setTxt] = useState(valor.join("\n"));
  return (
    <label className="ge-campo">{titulo}
      <small className="meta">{ayuda} Ya se usan siempre: {serie.map((s) => `«${s}»`).join(", ")}.</small>
      <textarea rows={3} value={txt} placeholder="Añade otras frases…" onChange={(e) => { setTxt(e.target.value); onChange(e.target.value.split("\n").map((x) => x.trim()).filter(Boolean)); }} />
    </label>
  );
}

function Ejemplos({ eid, fuente, col = "fuente", titulo = "Últimas conversaciones de este origen" }: { eid: string; fuente: string; col?: "fuente" | "subsistema" | "captacion"; titulo?: string }) {
  const [ls, setLs] = useState<EjemploOrigen[] | null>(null);
  const [error, setError] = useState("");
  const leer = useCallback(() => { ejemplosOrigen(eid, fuente, 12, col).then(setLs, (e) => setError(e.message)); }, [eid, fuente, col]);
  useEffect(() => { leer(); }, [leer]);
  return (
    <div className="ge-campo">{titulo}
      <small className="meta">Para comprobar que se clasifican bien. Si alguna no encaja, añade o quita palabras y reclasifica.</small>
      {error ? <div className="empty">{error}</div> : !ls ? <div className="meta">Cargando…</div> : !ls.length ? <div className="empty">Ninguna todavía.</div> : (
        <table className="org-ej">
          <tbody>
            {ls.map((l) => (
              <tr key={l.conv_id}>
                <td>{l.usuario ? <a href={`https://instagram.com/${encodeURIComponent(l.usuario)}`} target="_blank" rel="noopener noreferrer">@{l.usuario}</a> : "—"}</td>
                <td>{fecha(l.primer_at)}</td>
                <td>{l.subtipo ? <span className="pill">{l.subtipo}</span> : null}</td>
                <td className="meta">{l.motivo ?? ""}</td>
                <td>{l.respuesta_at ? <span className="pill good">Responde</span> : <span className="meta">Sin respuesta</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---------------- Niveles 1 y 2: sistemas de captación y subsistemas ----------------
type SetCfg = React.Dispatch<React.SetStateAction<OrigenesCfg | null>>;
const sumar = (ls: ResumenNivel[]) => ls.reduce((a, r) => ({ contactos: a.contactos + r.contactos, conversaciones: a.conversaciones + r.conversaciones, agendas: a.agendas + r.agendas, ventas: a.ventas + r.ventas }), { contactos: 0, conversaciones: 0, agendas: 0, ventas: 0 });
const clave = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "nuevo";

function Cifras({ ls }: { ls: ResumenNivel[] | null }) {
  if (!ls) return <><td className="n">…</td><td className="n" /><td className="n" /><td className="n" /></>;
  const t = sumar(ls);
  return <>
    <td className="n"><b>{t.contactos.toLocaleString("es-ES")}</b></td>
    <td className="n">{t.contactos ? pct(t.conversaciones, t.contactos) : "—"}</td>
    <td className="n">{t.agendas || "—"}</td>
    <td className="n">{t.ventas || "—"}</td>
  </>;
}

function Niveles({ cfg, setCfg, eid, ls }: { cfg: OrigenesCfg; setCfg: SetCfg; eid: string; ls: ResumenNivel[] | null }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const sistemas = sistemasDe(cfg), subs = subsDe(cfg);
  const ponSistemas = (f: (x: Sistema[]) => Sistema[]) => setCfg((c) => ({ ...c, sistemas: f(sistemasDe(c ?? undefined)) }));
  const ajustarSis = (k: string, a: Partial<Sistema>) => ponSistemas((xs) => xs.map((x) => (x.k === k ? { ...x, ...a } : x)));
  const nuevoSistema = () => {
    const k = clave("sistema " + (sistemas.length + 1)) + "_" + Math.random().toString(36).slice(2, 5);
    ponSistemas((xs) => [...xs, { k, nombre: "Nuevo sistema", icono: "✳️", frases: [], utm: [] }]);
    setAbierto("s:" + k);
  };
  const nuevoSub = (sistema: string) => {
    const k = "p_" + Math.random().toString(36).slice(2, 8);
    setCfg((c) => ({ ...c, subsPropios: [...(c?.subsPropios ?? []), { k, nombre: "Nuevo subsistema", icono: "✳️", sistema, cuenta: true, como: "", palabras: [], utm: [] }] }));
    setAbierto("u:" + k);
  };
  const sinSistema = ls?.filter((r) => !r.captacion) ?? [];

  return (
    <>
      <h3 className="org-h">1 · Sistemas de captación</h3>
      <table className="usr-t org-t">
        <thead><tr><th>Sistema</th><th className="n">Leads</th><th className="n">Responden</th><th className="n">Agendas</th><th className="n">Ventas</th><th>Activo</th></tr></thead>
        <tbody>
          {sistemas.map((x) => {
            const ab = abierto === "s:" + x.k, misSubs = subs.filter((u) => u.sistema === x.k);
            const filas = ls?.filter((r) => r.captacion === x.k) ?? null;
            return [
              <tr key={x.k} className={(ab ? "sel " : "") + (x.activo === false ? "fuera" : "")} onClick={() => setAbierto(ab ? null : "s:" + x.k)}>
                <td><span className="org-ico" aria-hidden>{x.icono}</span><b>{x.nombre}</b>{misSubs.length > 0 && <span className="meta"> · {misSubs.length} subsistemas</span>}
                  {x.como && <div className="meta">{x.como}</div>}</td>
                <Cifras ls={filas} />
                <td onClick={(e) => e.stopPropagation()}>
                  <label className="org-sw"><input type="checkbox" checked={x.activo !== false} onChange={(e) => ajustarSis(x.k, { activo: e.target.checked })} /><span>{x.activo !== false ? "Sí" : "No"}</span></label>
                </td>
              </tr>,
              ab && (
                <tr key={x.k + "-d"} className="org-det"><td colSpan={6}>
                  <div className="org-card">
                    <div className="org-cols">
                      <label className="ge-campo">Nombre<input type="text" value={x.nombre} maxLength={40} onChange={(e) => ajustarSis(x.k, { nombre: e.target.value })} /></label>
                      <label className="ge-campo">Icono<input type="text" value={x.icono} maxLength={4} onChange={(e) => ajustarSis(x.k, { icono: e.target.value })} /></label>
                    </div>
                    <label className="ge-campo">Frases del primer mensaje que lo delatan
                      <CampoLista valor={x.frases ?? []} etiqueta="Frases" onChange={(v) => ajustarSis(x.k, { frases: v.map((f) => f.toLowerCase()) })} />
                      <small className="meta">Separadas por comas. Si alguien empieza una conversación (Instagram o WhatsApp) con una de ellas, es de este sistema. Ej.: «vengo de facebook».</small>
                    </label>
                    <label className="ge-campo">Texto del enlace (utm u origen)
                      <CampoLista valor={x.utm ?? []} etiqueta="Textos del enlace" onChange={(v) => ajustarSis(x.k, { utm: v.map((f) => f.toLowerCase()) })} />
                      <small className="meta">Si el enlace con el que reserva o se registra lleva este texto (utm_source, utm_campaign…), cuenta para este sistema.</small>
                    </label>
                    <div className="usr-acc">
                      <button type="button" className="btn" onClick={() => nuevoSub(x.k)}>+ Añadir subsistema de {x.nombre}</button>
                      {!SISTEMAS_SERIE.some((s) => s.k === x.k) && <button type="button" className="btn" onClick={() => { ponSistemas((xs) => xs.filter((s) => s.k !== x.k)); setAbierto(null); }}>Quitar sistema</button>}
                    </div>
                    <Ejemplos eid={eid} fuente={x.k} col="captacion" titulo="Últimas conversaciones de este sistema" />
                  </div>
                </td></tr>
              ),
            ];
          })}
        </tbody>
        <tfoot><tr><td colSpan={6}>
          <button type="button" className="btn" onClick={nuevoSistema}>+ Añadir sistema</button>
          {sinSistema.length > 0 && <span className="meta"> · {sumar(sinSistema).contactos.toLocaleString("es-ES")} conversaciones aún sin sistema (se rellenan al reclasificar)</span>}
        </td></tr></tfoot>
      </table>

      <h3 className="org-h">2 · Subsistemas</h3>
      <p className="meta">De serie, los de Instagram. Puedes añadir otros a cualquier sistema (por ejemplo, tipos de Meteórico) desde la ficha del sistema.</p>
      <table className="usr-t org-t">
        <thead><tr><th>Subsistema</th><th className="n">Leads</th><th className="n">Responden</th><th className="n">Agendas</th><th className="n">Ventas</th><th title="Si está apagado, no cuenta como conversación de captación (como la Bienvenida)">Cuenta en métricas</th></tr></thead>
        <tbody>
          {sistemas.filter((x) => subs.some((u) => u.sistema === x.k)).map((x) => [
            <tr key={"g" + x.k} className="org-grupo"><td colSpan={6}>{x.icono} {x.nombre}</td></tr>,
            ...subs.filter((u) => u.sistema === x.k).map((u) => {
              const ab = abierto === "u:" + u.k;
              return [
                <tr key={u.k} className={(ab ? "sel " : "") + (u.cuenta ? "" : "fuera")} onClick={() => setAbierto(ab ? null : "u:" + u.k)}>
                  <td><span className="org-ico" aria-hidden>{u.icono}</span><b>{u.nombre}</b>{u.propio && <span className="pill">propio</span>}{u.como && <div className="meta">{u.como}</div>}</td>
                  <Cifras ls={ls?.filter((r) => r.subsistema === u.k) ?? null} />
                  <td onClick={(e) => e.stopPropagation()}>
                    <label className="org-sw"><input type="checkbox" checked={u.cuenta} onChange={(e) => setCfg((c) => ({ ...c, subs: { ...c?.subs, [u.k]: { ...c?.subs?.[u.k], cuenta: e.target.checked } } }))} /><span>{u.cuenta ? "Sí" : "No"}</span></label>
                  </td>
                </tr>,
                ab && <tr key={u.k + "-d"} className="org-det"><td colSpan={6}><DetalleSub u={u} cfg={cfg} setCfg={setCfg} eid={eid} sistemas={sistemas} cerrar={() => setAbierto(null)} /></td></tr>,
              ];
            }),
          ])}
        </tbody>
      </table>
      <p className="meta org-n3"><b>3 · CTA y contenido.</b> La palabra clave (CAMBIO, MEGAGUIA…) y el reel o la story concretos se guardan solos con cada conversación. Las palabras se configuran arriba, en Inbound reel y en los Lead magnet.</p>
    </>
  );
}

function DetalleSub({ u, cfg, setCfg, eid, sistemas, cerrar }: { u: Subsistema; cfg: OrigenesCfg; setCfg: SetCfg; eid: string; sistemas: Sistema[]; cerrar: () => void }) {
  const pon = (c: Partial<OrigenesCfg>) => setCfg((x) => ({ ...x, ...c }));
  const ajustar = (a: Partial<AjusteSub>) => setCfg((c) => ({ ...c, subs: { ...c?.subs, [u.k]: { ...c?.subs?.[u.k], ...a } } }));
  const ponPropio = (a: Partial<Subsistema>) => setCfg((c) => ({ ...c, subsPropios: (c?.subsPropios ?? []).map((s) => (s.k === u.k ? { ...s, ...a } : s)) }));
  const serie = !u.propio;
  return (
    <div className="org-card">
      <div className="org-cols">
        <label className="ge-campo">Nombre en la app
          {serie
            ? <input type="text" value={cfg.subs?.[u.k]?.nombre ?? ""} placeholder={u.nombre} maxLength={40} onChange={(e) => ajustar({ nombre: e.target.value })} />
            : <input type="text" value={u.nombre} maxLength={40} onChange={(e) => ponPropio({ nombre: e.target.value })} />}
        </label>
        {serie
          ? <div className="ge-campo">Cómo se detecta<p className="org-como">{u.como}</p></div>
          : <label className="ge-campo">Sistema<select value={u.sistema} onChange={(e) => ponPropio({ sistema: e.target.value })}>{sistemas.map((s) => <option key={s.k} value={s.k}>{s.icono} {s.nombre}</option>)}</select></label>}
      </div>

      {u.regla === "inbound" && <ReglaReels cfg={cfg} pon={pon} parte="inbound" />}
      {u.regla === "regalos" && <ReglaReels cfg={cfg} pon={pon} parte="regalos" />}
      {u.regla === "bienvenida" && (
        <Frases titulo="Frases de nuestro mensaje de bienvenida" ayuda="Si el primer mensaje lo enviamos nosotros y contiene alguna, es Bienvenida. Una por línea."
          serie={BIENVENIDA_SERIE} valor={cfg.bienvenida ?? []} onChange={(v) => pon({ bienvenida: v })} />
      )}
      {u.regla === "dmInfo" && (
        <Frases titulo="Frases con las que piden info por DM" ayuda="Además de info, precio, programa, cómo funciona… Una por línea."
          serie={DM_SERIE} valor={cfg.dmInfo ?? []} onChange={(v) => pon({ dmInfo: v })} />
      )}
      {u.regla === "destacadas" && <p className="meta">Las palabras de información son las mismas que las de Inbound reel. Las horas para separar Stories de Destacadas se ajustan abajo, en la zona Destacadas.</p>}
      {u.k === "wa_landing" && <p className="meta">Se mide con el contador <b>/l/whatsapp</b> de los botones de la web. Las conversaciones llegarán cuando conectes WhatsApp en <Link href="/configuracion/conexiones">Conexiones</Link>.</p>}

      {u.propio && <>
        <label className="ge-campo">Cómo se reconoce (para leer)
          <input type="text" value={u.como} maxLength={200} placeholder="Ej.: Meteórico de Navidad, con la palabra NAVIDAD" onChange={(e) => ponPropio({ como: e.target.value })} />
        </label>
        <label className="ge-campo">Palabras clave
          <CampoLista valor={u.palabras ?? []} etiqueta="Palabras clave" onChange={(v) => ponPropio({ palabras: v.map((x) => x.toUpperCase()) })} />
          <small className="meta">Si en una conversación de Instagram escribe o comenta una de estas palabras, va a este subsistema (y a su sistema).</small>
        </label>
        <label className="ge-campo">Texto del enlace (utm u origen)
          <CampoLista valor={u.utm ?? []} etiqueta="Textos del enlace" onChange={(v) => ponPropio({ utm: v.map((x) => x.toLowerCase()) })} />
          <small className="meta">Si reserva en un calendario de este sistema con un enlace que lleva este texto, va a este subsistema.</small>
        </label>
        <div className="usr-acc"><button type="button" className="btn" onClick={() => { setCfg((c) => ({ ...c, subsPropios: (c?.subsPropios ?? []).filter((s) => s.k !== u.k) })); cerrar(); }}>Quitar subsistema</button></div>
      </>}

      <Ejemplos eid={eid} fuente={u.k} col="subsistema" titulo="Últimas conversaciones de este subsistema" />
    </div>
  );
}
