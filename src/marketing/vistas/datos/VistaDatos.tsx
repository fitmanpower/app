"use client";
// Pestaña Datos: tabla de todas las piezas, actualización con grokbot (JSON) e importación desde Notion.
import { useMemo, useState } from "react";
import { nuevoId, useMarketing } from "../../Contexto";
import { Idea, PuntoVeredicto } from "../../componentes/Piezas";
import { ETIQUETA, FORMATOS, NUM, agregar, claveCta, fMedia, fmt, https, ideaDe, luz, pct, publicadas, titulo, unaCada, veredicto, type CampoNum } from "../../logica/contenido";
import type { LeadMagnet, Pieza } from "../../tipos";

const COLS: [string, string, boolean?][] = [
  ["fecha", "Fecha"], ["titulo", "Reel"], ["tema", "Idea ganadora"], ["cta", "CTA"], ["estado", "Estado"], ["visitas", "Visitas", true], ["visualizaciones", "Visualiz.", true],
  ["impacto", "% impacto", true], ["respuestas_cta", "Resp. CTA", true], ["r10k", "Resp.: 1 cada… visualiz.", true], ["seguidores", "Seguidores", true],
  ["conversaciones", "Conversac.", true], ["llamadas", "Llamadas", true], ["l10k", "Llam.: 1 cada… visualiz.", true], ["ventas", "Ventas", true],
  ["v10k", "Venta: 1 cada… visualiz.", true], ["v", "Semáforo"],
];
const TEXTO_ORDEN = ["fecha", "titulo", "tema", "cta", "estado"];
const RANGO = { verde: 3, ambar: 2, rojo: 1, gris: 0 };

export function VistaDatos() {
  const { P, lista, abrir } = useMarketing();
  const [q, setQ] = useState("");
  const [fe, setFe] = useState("");
  const [conDatos, setConDatos] = useState(false);
  const [orden, setOrden] = useState<{ k: string; d: number }>({ k: "fecha", d: -1 });
  const base = useMemo(() => agregar(publicadas(lista)), [lista]);

  const filas = useMemo(() => {
    const t = q.trim().toLowerCase();
    const r = lista.map((p) => { const s = agregar([p]); return { p, s, v: veredicto(s, base), val: { ...p, titulo: titulo(p), impacto: s.impacto, v10k: s.v10k, l10k: s.l10k, r10k: s.r10k } as Record<string, unknown> }; })
      .filter(({ p, s }) => (!fe || p.estado === fe) && (!conDatos || s.hay.visitas || s.fv > 0) && (!t || [p.tema, p.cta, titulo(p)].join(" ").toLowerCase().includes(t)));
    r.sort((a, b) => {
      const x = orden.k === "v" ? RANGO[a.v.c] : a.val[orden.k], y = orden.k === "v" ? RANGO[b.v.c] : b.val[orden.k];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === "number" ? x - (y as number) : String(x).localeCompare(String(y))) * orden.d;
    });
    return r;
  }, [lista, base, q, fe, conDatos, orden]);
  const ordenar = (k: string) => setOrden(orden.k === k ? { k, d: -orden.d } : { k, d: TEXTO_ORDEN.includes(k) ? 1 : -1 });
  const tc = (n: number, d: number, r: number | null, b: number | null) => <td className={"n " + (n > 0 ? luz(r, b) : "")}>{d ? unaCada(n, d).replace("1 cada ", "") : ""}</td>;

  return (
    <section className="view">
      <div className="bar"><h1>Datos</h1></div>
      <h2>Todas las piezas</h2>
      <div className="bar">
        <input type="search" placeholder="Buscar reel, idea o CTA" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Estado" value={fe} onChange={(e) => setFe(e.target.value)}>
          <option value="">Todos los estados</option>{P.todos.map((e) => <option key={e}>{e}</option>)}
        </select>
        <label className="ck"><input type="checkbox" checked={conDatos} onChange={(e) => setConDatos(e.target.checked)} /> Solo con métricas</label>
      </div>
      <div className="scroll">
        <table>
          <thead><tr>
            {COLS.map(([k, t, n]) => (
              <th key={k} className={"s" + (n ? " n" : "")} aria-sort={orden.k === k ? (orden.d > 0 ? "ascending" : "descending") : "none"} onClick={() => ordenar(k)}>
                {t}{orden.k === k ? (orden.d > 0 ? " ↑" : " ↓") : ""}
              </th>
            ))}
          </tr></thead>
          <tbody>
            {filas.length ? filas.map(({ p, s, v }) => (
              <tr key={p.id} onClick={() => abrir({ tipo: "ficha", id: p.id })} style={{ cursor: "pointer" }}>
                <td className="n">{fMedia(p.fecha)}</td><td className="tema">{titulo(p)}</td><td>{p.tema && <Idea t={p.tema} />}</td><td>{p.cta}</td>
                <td><span className={"tag e-" + String(p.estado || P.pipe[0]).split(" ")[0]}><i className="sw" />{p.estado}</span></td>
                <td className="n">{fmt(p.visitas)}</td><td className="n">{fmt(p.visualizaciones)}</td>
                <td className={"n " + luz(s.impacto, base.impacto)}>{pct(s.impacto)}</td><td className="n">{fmt(p.respuestas_cta)}</td>{tc(s.fvR, s.fv, s.r10k, base.r10k)}
                <td className="n">{fmt(p.seguidores)}</td><td className="n">{fmt(p.conversaciones)}</td>
                <td className="n">{fmt(p.llamadas)}</td>{tc(s.fvL, s.fv, s.l10k, base.l10k)}<td className="n">{fmt(p.ventas)}</td>{tc(s.fvV, s.fv, s.v10k, base.v10k)}
                <td><PuntoVeredicto v={v} /></td>
              </tr>
            )) : <tr><td colSpan={COLS.length} className="empty">Ninguna pieza con estos filtros.</td></tr>}
          </tbody>
        </table>
      </div>
      <Grokbot />
    </section>
  );
}

/* ---------- grokbot: JSON con nombres de campo del formato antiguo (camelCase) ---------- */
const CAMPOS_TEXTO: Record<string, keyof Pieza> = {
  fecha: "fecha", titulo: "titulo", tema: "tema", formato: "formato", cta: "cta", lugar: "lugar", estilo: "estilo", guion: "guion", estado: "estado",
  linkMateriales: "link_materiales", linkTestimonio: "link_testimonio", linkVideo: "link_video", notion: "notion", fuente: "fuente",
};
const CAMPOS_NUM: Record<string, CampoNum> = Object.fromEntries(NUM.map((k) => [k === "respuestas_cta" ? "respuestasCTA" : k, k]));
type Entrada = Record<string, unknown>;

function limpiar(o: Entrada): Partial<Pieza> {
  const d: Partial<Record<keyof Pieza, unknown>> = {};
  for (const [k, col] of Object.entries(CAMPOS_TEXTO)) {
    const raw = o[k] ?? o[col];
    if (typeof raw !== "string" || !raw.trim()) continue;
    const v = raw.trim(), x = col.startsWith("link_") || col === "notion" ? https(v) : v;
    if (x) d[col] = x;
  }
  if (!d.titulo && typeof o.angulo === "string" && o.angulo.trim()) d.titulo = o.angulo.trim();
  const q = Array.isArray(o.quien) ? o.quien.filter((x) => typeof x === "string") : typeof o.quien === "string" && o.quien ? [o.quien] : [];
  if (q.length) d.quien = q;
  for (const [k, col] of Object.entries(CAMPOS_NUM)) {
    const raw = o[k] ?? o[col], v = typeof raw === "string" && raw.trim() !== "" ? Number(raw.replace(",", ".")) : raw;
    if (typeof v === "number" && isFinite(v)) d[col] = v;
  }
  if (typeof d.cta === "string") d.cta = d.cta.toUpperCase();
  if (typeof d.tema === "string") d.tema = ideaDe(d.tema);
  return d as Partial<Pieza>;
}

function Grokbot() {
  const { P, L, lista, piezas, lms, editor, guardar, guardarLeadMagnet } = useMarketing();
  const [texto, setTexto] = useState("");
  const [res, setRes] = useState<React.ReactNode>(null);
  const [pend, setPend] = useState<{ ops: (Partial<Pieza> & { id: string })[]; lms: Entrada[] } | null>(null);
  const [boton, setBoton] = useState<string | null>(null);
  const [copia, setCopia] = useState<React.ReactNode>(null);
  const [imp, setImp] = useState<React.ReactNode>(null);

  function buscar(u: Entrada): Pieza | null {
    if (u.id && piezas.has(String(u.id))) return piezas.get(String(u.id))!;
    const lv = https(u.linkVideo ?? u.link_video ?? "");
    if (lv) { const n = (x: string) => x.replace(/[?#].*$/, "").replace(/\/$/, ""); const p = lista.find((p) => p.link_video && n(p.link_video) === n(lv)); if (p) return p; }
    if (u.fecha && u.cta) { const c = String(u.cta).toUpperCase(); return lista.find((p) => p.fecha === u.fecha && String(p.cta || "").toUpperCase() === c) ?? null; }
    return null;
  }
  function revisar() {
    setPend(null);
    let arr: unknown;
    try { arr = JSON.parse(texto); } catch (e) { setRes(<><span className="err">No es un JSON válido.</span> {(e as Error).message}</>); return; }
    let lmIn: Entrada[] = [];
    const o = arr as { piezas?: unknown; leadmagnets?: unknown };
    if (o && !Array.isArray(o) && Array.isArray(o.piezas)) { lmIn = Array.isArray(o.leadmagnets) ? o.leadmagnets : []; arr = o.piezas; }
    const lista2 = Array.isArray(arr) ? arr : [arr];
    const ops: (Partial<Pieza> & { id: string })[] = [];
    let upd = 0, nw = 0, mal = 0;
    for (const u of lista2 as Entrada[]) {
      if (!u || typeof u !== "object") { mal++; continue; }
      const p = buscar(u), d = limpiar(u);
      if (p) { ops.push({ ...d, id: p.id }); upd++; }
      else if (d.fecha && (d.tema || d.cta)) { ops.push({ estado: "Publicado", quien: [], ...d, id: u.id ? String(u.id).replace(/[^\w.~:@+-]/g, "").slice(0, 80) || nuevoId() : nuevoId() }); nw++; }
      else mal++;
    }
    const L2 = lmIn.filter((l) => l && l.cta);
    setPend({ ops, lms: L2 });
    setRes(<>{upd} piezas se actualizan, {nw} se crean nuevas{L2.length ? `, ${L2.length} lead magnets` : ""}{mal ? <>, <span className="err">{mal} sin identificar</span> (necesitan id, linkVideo o fecha + cta)</> : null}.</>);
  }
  async function aplicar() {
    if (!pend) return;
    let i = 0;
    try {
      for (const op of pend.ops) { setBoton(`Guardando ${++i}/${pend.ops.length}`); await guardar({ ...op, fuente: "grokbot" }); }
      let j = 0;
      for (const l of pend.lms) { setBoton(`Lead magnets ${++j}/${pend.lms.length}`); await guardarLeadMagnet(claveCta(l.cta), { estado: String(l.estado || "") as LeadMagnet["estado"], nombre: String(l.nombre || ""), link: String(l.link || "") }); }
      setRes(<span className="ok">Hecho: {pend.ops.length} piezas{pend.lms.length ? ` y ${pend.lms.length} lead magnets` : ""} guardados.</span>);
      setPend(null); setTexto("");
    } catch (e) { setRes(<><span className="err">Error al guardar:</span> {(e as Error).message}</>); }
    setBoton(null);
  }
  async function copiar(t: string) {
    try { await navigator.clipboard.writeText(t); setCopia(<span className="ok">Copiado.</span>); }
    catch { setCopia("No se pudo copiar automáticamente: selecciona el texto en el cuadro de la izquierda."); setTexto(t); }
  }
  const prompt = () => `Actualiza las métricas de Instagram de FitManPower. Devuélveme SOLO un JSON: una lista de objetos, uno por pieza publicada que haya cambiado hoy.
Para identificar la pieza usa "linkVideo" (URL del reel) o, si no la tienes, "fecha" (AAAA-MM-DD) + "cta" (palabra clave en mayúsculas).
Incluye solo los campos que conozcas, como números enteros:
visitas, visualizaciones, inicios (personas que inician la reproducción), retenidas (personas que ven más del X % del vídeo), respuestasCTA (gente que comentó o escribió la palabra clave), seguidores (nuevos seguidores), conversaciones (gente que responde al primer mensaje), llamadas (llamadas agendadas), ventas.
También puedes enviar: titulo (de qué va el reel), tema (idea ganadora, el mensaje del vídeo; usa una de estas: ${L.ideas.join(" / ")}; si el vídeo enseña un cambio físico es «Casos de éxito»), estado (${P.todos.join(", ")}), linkMateriales, linkTestimonio.
Ejemplo: [{"linkVideo":"https://www.instagram.com/reel/XXXX/","visitas":4200,"visualizaciones":5100,"respuestasCTA":38,"conversaciones":12,"llamadas":2,"ventas":1}]`;
  async function importar() {
    try {
      const r = await fetch("/marketing/seed.json", { cache: "no-cache" });
      if (!r.ok) throw new Error("no se encontró el archivo de Notion");
      const faltan = ((await r.json()) as Entrada[]).filter((p) => p && p.id && !piezas.has(String(p.id)));
      if (!faltan.length) { setImp(<span className="ok">Todas las piezas de Notion ya están aquí.</span>); return; }
      let i = 0;
      for (const p of faltan) { setImp(`Importando ${++i} de ${faltan.length}…`); await guardar({ quien: [], ...limpiar(p), id: String(p.id), fuente: "notion" }); }
      setImp(<span className="ok">Importadas {faltan.length} piezas.</span>);
    } catch (e) { setImp(<><span className="err">Se paró la importación:</span> {(e as Error).message}. Puedes volver a pulsar para seguir.</>); }
  }
  const esquema: [string, string, string][] = [
    ["id", "texto", "Identificador; si falta se crea uno"], ["fecha", "AAAA-MM-DD", "2026-12-05"], ["titulo", "texto", "Título del reel: de qué va"],
    ["tema", "texto", "Idea ganadora: " + L.ideas.join(" / ")], ["formato", "texto", FORMATOS.join(", ")], ["quien", "lista", '["Carlos","Marina"]'],
    ["cta", "texto", "Palabra clave: CAMBIO"], ["lugar", "texto", "Dónde se graba: Casa, Cocina, Gimnasio…"], ["estilo", "texto", "Cómo está hecho el vídeo: POV, A cámara, Lista…"],
    ["guion", "texto", "Guion completo"], ["estado", "texto", P.todos.join(", ")], ["linkMateriales", "url https", "Carpeta de brutos"],
    ["linkTestimonio", "url https", "Materiales del testimonio"], ["linkVideo", "url https", "Reel publicado"],
    ...Object.entries(CAMPOS_NUM).map(([k, col]) => [k, "número", ETIQUETA[col]] as [string, string, string]),
  ];

  return (
    <>
      <h2>Actualizar con grokbot</h2>
      <div className="cols">
        <div>
          <h3>Pegar la actualización diaria</h3>
          <p className="sub">Pega el JSON que te dé grokbot: una lista de piezas. Cada una se busca por <code>id</code>, después por <code>linkVideo</code> y si no, por <code>fecha</code> + <code>cta</code>. Solo se cambian los campos que vengan; lo que no encuentre se crea como pieza nueva.</p>
          <textarea spellCheck={false} value={texto} onChange={(e) => { setTexto(e.target.value); setPend(null); }}
            placeholder='[{"linkVideo":"https://www.instagram.com/reel/...","visitas":4200,"visualizaciones":5100,"respuestasCTA":38,"conversaciones":12,"llamadas":2,"ventas":1}]' />
          <div className="bar" style={{ marginTop: 10 }}>
            <button className="btn" type="button" onClick={revisar}>Revisar</button>
            <button className="btn primary" type="button" disabled={!editor || !pend || !(pend.ops.length || pend.lms.length) || !!boton} onClick={aplicar}>{boton ?? "Aplicar cambios"}</button>
          </div>
          <p className="sub" aria-live="polite">{res}</p>
          <h3>Copiar datos</h3>
          <div className="bar">
            <button className="btn" type="button" onClick={() => copiar(prompt())}>Copiar instrucciones para grokbot</button>
            <button className="btn" type="button" onClick={() => copiar(JSON.stringify({ piezas: lista, leadmagnets: [...lms.values()] }, null, 1))}>Copiar todo en JSON</button>
          </div>
          <p className="sub" aria-live="polite">{copia}</p>
          {editor && <>
            <h3>Importar desde Notion</h3>
            <p className="sub">Trae las piezas de «Planificación de contenidos» que todavía no están aquí. Se puede repetir sin duplicar.</p>
            <button className="btn" type="button" onClick={importar}>Importar desde Notion</button>
            <p className="sub" aria-live="polite">{imp}</p>
          </>}
        </div>
        <div>
          <h3>Campos que entiende</h3>
          <p className="sub">Los lead magnets van aparte, en <code>{"{piezas:[…], leadmagnets:[…]}"}</code>: <code>cta</code>, <code>estado</code> (Listo, Por preparar, No hace falta), <code>nombre</code> y <code>link</code>.</p>
          <div className="scroll">
            <table><thead><tr><th>Campo</th><th>Tipo</th><th>Ejemplo / uso</th></tr></thead>
              <tbody>{esquema.map((r) => <tr key={r[0]}><td><code>{r[0]}</code></td><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody></table>
          </div>
        </div>
      </div>
    </>
  );
}
