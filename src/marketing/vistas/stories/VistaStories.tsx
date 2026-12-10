"use client";
// Pestaña Stories: cada día es una secuencia. Alcance, retención (views de la última ÷ views de la primera) y respuestas.
// Los datos los lee solo el sync de Instagram cada 15 min mientras la story está publicada: no hace falta captura.
import { Fragment, useEffect, useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import { cargarStories, type DatosStories } from "../../datos/stories";
import { dias, mediaDias, type Dia, type StoryF } from "../../logica/stories";
import { color } from "../../logica/contenidos";
import { rango, type Periodo } from "../../logica/perfil";
import { SelectorPeriodo, guardarPeriodo, periodoGuardado } from "../../componentes/SelectorPeriodo";
import { fPct, igNum, urlSegura } from "../../logica/formato";

const CLAVE_PERIODO = "fmpStoriesPeriodo";
const hora = (t: number) => new Date(t).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const fechaLarga = (t: number) => new Date(t).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });

type Col = { k: string; t: string; sub: string; val: (d: Dia) => number | null; txt: (d: Dia) => string; peq?: (d: Dia) => string; color?: boolean; media?: (m: ReturnType<typeof mediaDias>) => number | null };
const COLS: Col[] = [
  { k: "alcance", t: "Alcance", sub: "personas que vieron alguna story", val: (d) => d.alcance, txt: (d) => igNum(d.alcance), peq: (d) => `${d.n} stories`, color: true, media: (m) => m.alcance },
  { k: "retencion", t: "Retención", sub: "views de la última ÷ de la primera", val: (d) => d.retencion, txt: (d) => fPct(d.retencion),
    peq: (d) => (d.n > 1 ? `${igNum(d.viewsPrimera)} → ${igNum(d.viewsUltima)} views` : "solo 1 story"), color: true, media: (m) => m.retencion },
  { k: "resp", t: "Respuestas al CTA", sub: "% de las views de la primera", val: (d) => d.pctResp, txt: (d) => fPct(d.pctResp), peq: (d) => `${d.replies} por DM · ${d.boton} botón ℹ️`, color: true, media: (m) => m.pctResp },
];

/** Tabla de stories por día; va dentro de Contenidos (botón «Stories»). */
export function TablaStories() {
  const { sesion, aviso } = useMarketing();
  const [D, setSs] = useState<DatosStories | null>(null);
  const ss = D?.stories ?? null;
  const [error, setError] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoGuardado(CLAVE_PERIODO, { dias: 30 }));
  const [orden, setOrden] = useState<{ k: string; d: 1 | -1 }>({ k: "fecha", d: -1 });
  const [abierto, setAbierto] = useState<string | null>(null);
  const [ahora] = useState(() => Date.now());

  useEffect(() => { cargarStories(sesion.empresaId).then(setSs, (e) => setError(String(e.message ?? e))); }, [sesion.empresaId]);
  const r = useMemo(() => rango(periodo), [periodo]);
  const ds = useMemo(() => (D ? dias(D.stories, D.toques, r.a, r.b, ahora) : []), [D, r, ahora]);
  const med = useMemo(() => mediaDias(ds), [ds]);

  if (error) return <div className="empty">No se pudieron cargar las stories: {error}</div>;
  if (!ss) return <div className="empty">Cargando stories…</div>;

  const col = COLS.find((c) => c.k === orden.k);
  const lista = [...ds].sort((a, b) => {
    if (!col) return (a.fecha - b.fecha) * orden.d;
    const va = col.val(a), vb = col.val(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return (va - vb) * orden.d;
  });
  const pulsar = (k: string) => setOrden(orden.k === k ? { k, d: orden.d === 1 ? -1 : 1 } : { k, d: -1 });
  const flecha = (k: string) => (orden.k === k ? (orden.d === 1 ? " ↑" : " ↓") : "");
  const primera = ss.length ? Date.parse(ss[0].publicado) : null;

  return (
    <>
      <div className="cper"><span className="meta">Publicadas en</span><SelectorPeriodo valor={periodo} onCambio={(p) => { setPeriodo(p); guardarPeriodo(CLAVE_PERIODO, p); }} onError={aviso} opciones={[7, 30, 90]} /></div>
      <p className="meta">
        Cada día es una secuencia: las stories en el orden en que se publicaron. <b>Alcance</b>: personas distintas que vieron al menos una story del día (no se suman entre stories porque es casi la misma gente: se toma la de más alcance).
        {" "}<b>Retención</b>: de los que ven la primera story, cuántos llegan a la última (views de la última ÷ views de la primera). <b>Respuestas al CTA</b>: respuestas por DM a las stories del día más las personas que pulsan el botón ℹ️ mientras están publicadas, en % de las views de la primera.
        {" "}Colores frente a la media de los días cerrados. Pulsa un día para ver cada story.
      </p>
      <p className="meta">No hace falta captura: la app lee las stories de Instagram cada 15 minutos mientras están publicadas y guarda el último dato antes de que desaparezcan (24 h después de publicarse). Los días «en curso» aún pueden subir.</p>

      {!lista.length ? <div className="empty">No hay stories en este periodo. La app guarda stories desde el {primera ? fechaLarga(primera) : "7 dic"}.</div> : (
        <div className="ctw">
          <table className="ctab">
            <thead>
              <tr>
                <th className="s" onClick={() => pulsar("fecha")}>Día{flecha("fecha")}<small>secuencia</small></th>
                {COLS.map((c) => <th key={c.k} className="n s" onClick={() => pulsar(c.k)}>{c.t}{flecha(c.k)}<small>{c.sub}</small></th>)}
              </tr>
            </thead>
            <tbody>
              {lista.map((d) => {
                const abre = abierto === d.k;
                const viva = d.stories.filter((x) => x.caduca > ahora);
                return (
                  <Fragment key={d.k}>
                    <tr className={`ktr${abre ? " on" : ""}`} onClick={() => setAbierto(abre ? null : d.k)}>
                      <td className="cn"><b>{abre ? "▾ " : "▸ "}{fechaLarga(d.fecha)}</b>
                        <small>{d.cerrado ? "datos finales" : `en curso · la última desaparece a las ${hora(Math.max(...viva.map((x) => x.caduca)))}`}</small></td>
                      {COLS.map((c) => <td key={c.k} className={`n ct ${c.color && d.cerrado ? color(c.val(d), c.media!(med)) : ""}`}><b>{c.txt(d)}</b>{c.peq && <small>{c.peq(d)}</small>}</td>)}
                    </tr>
                    {abre && d.stories.map((x, i) => <FilaStory key={x.s.ig_media_id} x={x} i={i} ahora={ahora} primeraViva={d.stories.findIndex((y) => !y.borrada)} />)}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr><td><b>Media por día</b><small>{med.n} días cerrados{med.stories != null ? ` · ${med.stories.toFixed(1).replace(".", ",")} stories al día` : ""}</small></td>
                <td className="n"><b>{igNum(med.alcance == null ? null : Math.round(med.alcance))}</b></td>
                <td className="n"><b>{fPct(med.retencion)}</b></td>
                <td className="n"><b>{fPct(med.pctResp)}</b><small>{med.respuestas == null ? "" : `${med.respuestas.toFixed(1).replace(".", ",")} respuestas al día`}</small></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}

function FilaStory({ x, i, ahora, primeraViva }: { x: StoryF; i: number; ahora: number; primeraViva: number }) {
  const img = urlSegura(x.s.portada), link = urlSegura(x.s.permalink);
  const portada = img ? <img src={img} alt="" loading="lazy" /> : <span className="igph" />; // eslint-disable-line @next/next/no-img-element
  const texto = (x.s.caption ?? "").split("\n").find((l) => l.trim())?.slice(0, 70) || `Story ${i + 1}`;
  const t = Date.parse(x.s.publicado);
  const estado = x.borrada ? "borrada antes de las 24 h: no cuenta" : x.caduca > ahora ? `desaparece a las ${hora(x.caduca)}` : x.final ? "dato final" : `último dato ${x.s.actualizado ? hora(Date.parse(x.s.actualizado)) : "—"}`;
  return (
    <tr className={`ksub${x.borrada ? " off" : ""}`}>
      <td className="cn"><span className="crl sub">
        {link ? <a href={link} target="_blank" rel="noreferrer" className="cver">{portada}<i>▶</i></a> : portada}
        <span><b>{i + 1}. {texto}</b><small>{hora(t)} · {estado}</small></span>
      </span></td>
      <td className="n"><b>{igNum(x.alcance)}</b><small>{igNum(x.views)} views</small></td>
      <td className="n"><b>{x.borrada ? "—" : i === primeraViva ? "100 %" : fPct(x.retencion)}</b><small>{x.borrada ? "" : i === primeraViva ? "primera" : "de la primera"}</small></td>
      <td className="n"><b>{x.respuestas ?? "—"}</b><small>{x.respuestas != null && x.views ? `${fPct(x.respuestas / x.views)} de sus views` : ""}</small></td>
    </tr>
  );
}
