"use client";
// Configuración → Orígenes de Instagram: de dónde viene cada conversación, cómo lo detecta la app y cómo cuenta en las métricas.
// Cada origen se puede renombrar, sacar de las métricas o sumar a «conversaciones del perfil», y se ajustan sus reglas
// (palabras clave, regalos, frases). Los ejemplos sirven para comprobar que se clasifican bien.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMarketing } from "@/marketing/Contexto";
import {
  BIENVENIDA_SERIE, DESTACADAS_HORAS, DM_SERIE, INBOUND_SERIE, ORIGENES, REGALOS_SERIE, origenDe,
  type AjusteOrigen, type Origen, type OrigenesCfg, type Regalo,
} from "@/marketing/logica/origenes";
import {
  ejemplosOrigen, estadoRecarga, guardarOrigenes, leerOrigenes, reclasificar, resumenOrigenes,
  type EjemploOrigen, type ResumenOrigen,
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
  const [abierto, setAbierto] = useState<string | null>(null);
  const [recarga, setRecarga] = useState<{ hist_desde: string | null } | null>(null);
  const [yendo, setYendo] = useState(false);

  useEffect(() => {
    leerOrigenes(eid, true).then((c) => { setCfg(c); setGuardado(JSON.stringify(c)); }, (e) => aviso("No se pudieron leer los orígenes: " + e.message));
    estadoRecarga(eid).then(setRecarga, () => {});
  }, [eid, aviso]);
  useEffect(() => {
    resumenOrigenes(eid, new Date(Date.now() - dias * 864e5)).then((r) => setCifras({ dias, m: new Map(r.map((x) => [x.fuente, x])) }), (e) => aviso("No se pudieron leer las cifras: " + e.message));
  }, [eid, dias, aviso]);

  const res = cifras?.dias === dias ? cifras.m : null; // null mientras carga el periodo elegido
  const cambiado = cfg != null && JSON.stringify(cfg) !== guardado;
  const reglasCambiadas = useMemo(() => {
    if (!cfg) return false;
    const g = JSON.parse(guardado || "{}") as OrigenesCfg, sinAjustes = (c: OrigenesCfg) => JSON.stringify({ ...c, ajustes: undefined });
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
          <h2>Orígenes de Instagram</h2>
          <p className="sub">De dónde viene cada conversación, cómo lo detecta la app y si cuenta en las métricas.</p>
        </div>
        <div className="seg" role="group" aria-label="Periodo">
          {PERIODOS.map((n) => <button key={n} type="button" aria-pressed={dias === n} onClick={() => setDias(n)}>{n} días</button>)}
        </div>
      </div>

      <table className="usr-t org-t">
        <thead>
          <tr>
            <th>Origen</th><th className="n">Conversaciones</th><th className="n">Responden</th><th className="n">Propuestas</th><th className="n">Agendas</th>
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

function ReglaReels({ cfg, pon }: { cfg: OrigenesCfg; pon: (c: Partial<OrigenesCfg>) => void }) {
  const inbound = cfg.inbound ?? INBOUND_SERIE;
  const regalos = cfg.regalos ?? REGALOS_SERIE;
  const ponRegalos = (rs: Regalo[]) => pon({ regalos: rs });
  return (
    <>
      <label className="ge-campo">Palabras clave que piden info del programa
        <CampoLista key={cfg.inbound ? "propias" : "serie"} valor={inbound} onChange={(v) => pon({ inbound: v.map((x) => x.toUpperCase()) })} />
        <small className="meta">Separadas por comas. Son siempre de información, nunca de regalo. Añade aquí los nombres que uses como palabra en testimonios (p. ej. ANA). Las palabras de reels que en Lead magnets están como «No hace falta» también cuentan como información. {cfg.inbound && <button type="button" className="org-link" onClick={() => pon({ inbound: undefined })}>Volver a las de serie</button>}</small>
      </label>
      <div className="ge-campo">Regalos (lead magnets) y cómo reconocerlos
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
      </div>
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

function Ejemplos({ eid, fuente }: { eid: string; fuente: string }) {
  const [ls, setLs] = useState<EjemploOrigen[] | null>(null);
  const [error, setError] = useState("");
  const leer = useCallback(() => { ejemplosOrigen(eid, fuente).then(setLs, (e) => setError(e.message)); }, [eid, fuente]);
  useEffect(() => { leer(); }, [leer]);
  return (
    <div className="ge-campo">Últimas conversaciones de este origen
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
