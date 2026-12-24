"use client";
// Panel del editor: bloques para añadir, opciones del bloque elegido y diseño del email (logo, colores, letra).
import { useState } from "react";
import { COLOR, enlaceWa, esTarjeta, leerWa, portadaDe, type Alin, type Bloque, type Estilo } from "../email";
import { ESTILO_CARTA, ESTILO_MARCA, LOGO } from "../plantillas";
import { Icono } from "./Icono";
import { nombreDe, Paleta, Subir } from "./Lienzo";

type Op<T> = { v: T; t: React.ReactNode; n?: string };
export function Segmentos<T extends string | number | boolean>({ valor, ops, poner, etiqueta }: { valor: T; ops: Op<T>[]; poner: (v: T) => void; etiqueta: string }) {
  return <div className="ee-campo"><span>{etiqueta}</span><div className="ee-seg" role="radiogroup" aria-label={etiqueta}>{ops.map((o) => <button key={String(o.v)} type="button" role="radio" aria-checked={o.v === valor} aria-label={o.n} title={o.n} onClick={() => poner(o.v)}>{o.t}</button>)}</div></div>;
}
const ALIN: Op<Alin>[] = [{ v: "izq", t: <Icono n="izq" />, n: "Izquierda" }, { v: "centro", t: <Icono n="centro" />, n: "Centro" }, { v: "der", t: <Icono n="der" />, n: "Derecha" }];
const Campo = ({ t, valor, poner, pista, ayuda, modo }: { t: string; valor: string; poner: (v: string) => void; pista?: string; ayuda?: string; modo?: "tel" }) => <label className="ee-campo"><span>{t}</span><input type="text" inputMode={modo} value={valor} placeholder={pista} onChange={(e) => poner(e.target.value)} />{ayuda && <small>{ayuda}</small>}</label>;

const COLORES = ["#f9b900", "#111111", "#e5484d", "#f76b15", "#30a46c", "#0d74ce", "#8145b5", "#d6409f"], FONDOS = ["#ffffff", "#f4f4f0", "#eef1f5", "#fff7dd", "#111111"];
function Color({ t, valor, ops, poner }: { t: string; valor: string; ops: string[]; poner: (c: string) => void }) {
  return <div className="ee-campo"><span>{t}</span><div className="ee-colores">{ops.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={c === valor.toLowerCase()} style={{ background: c }} onClick={() => poner(c)} />)}
    <label title="Otro color" className={ops.includes(valor.toLowerCase()) ? "" : "otro"} style={ops.includes(valor.toLowerCase()) ? undefined : { background: valor }}><input type="color" aria-label={`Otro ${t.toLowerCase()}`} value={valor} onChange={(e) => poner(e.target.value)} />＋</label></div></div>;
}

export function Diseno({ e, poner, subir }: { e: Estilo; poner: (x: Estilo, junta?: string) => void; subir: (f: File) => Promise<string | null> }) {
  const carta = !e.logo && !e.franja && !esTarjeta(e);
  return <>
    <div className="ee-campo"><span>Aspecto</span><div className="ee-aspecto">
      <button type="button" aria-pressed={carta} onClick={() => poner({ ...ESTILO_CARTA, logo: undefined, franja: false })}><i className="carta"><u /><u /><u /></i><b>Carta</b><small>Sin adornos, llega mejor</small></button>
      <button type="button" aria-pressed={!carta} onClick={() => { if (carta) poner(ESTILO_MARCA); }}><i className="marca"><em /><u /><u /></i><b>Con marca</b><small>Logo, color y tarjeta</small></button></div></div>
    <div className="ee-campo"><span>Logo</span>{e.logo
      /* eslint-disable-next-line @next/next/no-img-element */
      ? <div className="ee-mini"><img src={e.logo} alt="Logo" /><button type="button" className="btn mini" onClick={() => poner({ logo: undefined })}>Quitar</button></div> : <button type="button" className="btn mini" onClick={() => poner({ logo: LOGO, logoAncho: 96 })}>Poner el de FITMANPOWER</button>}
      <Subir subir={async (f) => { const u = await subir(f); if (u) poner({ logo: u }); }}>{e.logo ? "Cambiar por otro" : "Subir otro"}</Subir></div>
    {e.logo && <><label className="ee-campo"><span>Tamaño del logo</span><input type="range" min={50} max={260} step={2} value={e.logoAncho ?? 120} onChange={(x) => poner({ logoAncho: Number(x.target.value) }, "logo")} /></label>
      <Segmentos etiqueta="Posición del logo" valor={e.logoAlin ?? "centro"} ops={ALIN} poner={(logoAlin) => poner({ logoAlin })} /></>}
    <Color t="Color principal" valor={e.color ?? COLOR} ops={COLORES} poner={(color) => poner({ color }, "color")} />
    <Color t="Fondo" valor={e.fondo ?? "#ffffff"} ops={FONDOS} poner={(fondo) => poner({ fondo }, "fondo")} />
    <label className="ee-check"><input type="checkbox" checked={!!e.franja} onChange={(x) => poner({ franja: x.target.checked })} />Línea de color arriba</label>
    <Segmentos etiqueta="Letra" valor={e.fuente ?? "moderna"} ops={[{ v: "moderna", t: <span style={{ fontFamily: "Helvetica,Arial,sans-serif" }}>Moderna</span> }, { v: "clasica", t: <span style={{ fontFamily: "Georgia,serif" }}>Clásica</span> }, { v: "suave", t: <span style={{ fontFamily: "'Trebuchet MS',Verdana,sans-serif" }}>Suave</span> }]} poner={(fuente) => poner({ fuente })} />
    <Segmentos etiqueta="Botones" valor={e.boton ?? "suave"} ops={[{ v: "suave", t: "Suaves" }, { v: "pildora", t: "Redondos" }, { v: "recto", t: "Rectos" }]} poner={(boton) => poner({ boton })} />
    <p className="ee-nota">Los emails nuevos salen con el último diseño que hayas usado.</p>
  </>;
}

/** A dónde lleva un botón: página, WhatsApp o un enlace que cambia solo (fecha de la secuencia, lanzamiento). */
function Destino({ url, sec, vars, poner }: { url: string; sec: boolean; vars?: Record<string, string>; poner: (u: string) => void }) {
  const wa = leerWa(url), enlaces = Object.entries(vars ?? {}).filter(([, v]) => /^https:\/\//.test(v)).map(([k]) => k);
  return <>
    <Segmentos etiqueta="Al pulsarlo" valor={wa ? "wa" : "web"} ops={[{ v: "web", t: "Abre una página" }, { v: "wa", t: "Abre WhatsApp" }]} poner={(v) => { if ((v === "wa") !== !!wa) poner(v === "wa" ? "https://wa.me/" : ""); }} />
    {!wa ? <><Campo t="Enlace" valor={url} pista="https://…" poner={poner} />
      {(sec || enlaces.length > 0) && <label className="ee-campo"><span>O un enlace que cambia solo</span><select value="" onChange={(e) => { if (e.target.value) poner(`{{${e.target.value}}}`); }}><option value="">Elegir…</option>{sec && <option value="enlace_evento">Enlace del evento de la secuencia</option>}{enlaces.map((k) => <option key={k} value={k}>{k.startsWith("evento_") ? "Añadir al calendario: " : k.startsWith("enlace_") ? "Entrar: " : ""}{k.replace(/^(evento|enlace)_/, "").replace(/_/g, " ")}</option>)}</select></label>}</>
      : <><Campo t="Número con prefijo" modo="tel" valor={wa.num} pista="34600111222" poner={(n) => poner(enlaceWa(n, wa.texto))} /><WaTexto num={wa.num} ini={wa.texto} poner={poner} />
        <p className="ee-nota">El mensaje llevará al final un código como «(ref k7m2qxa)». Con él, la app sabe quién te escribe, une su email a su ficha y deja una nota en el chat. Si la persona borra el código, no se puede saber.</p></>}
  </>;
}
/** Texto aparte del enlace para poder escribir espacios al final sin que se recorten. */
function WaTexto({ num, ini, poner }: { num: string; ini: string; poner: (u: string) => void }) {
  const [t, setT] = useState(ini);
  return <Campo t="Mensaje ya escrito" valor={t} pista="Hola, quiero información" poner={(x) => { setT(x); poner(enlaceWa(num, x)); }} />;
}

export function Opciones({ b, sec, vars, poner, subir }: { b: Bloque; sec: boolean; vars?: Record<string, string>; poner: (x: object, junta?: string) => void; subir: (campo: "url" | "portada" | "foto", f: File) => Promise<void> }) {
  const alt = (v: string) => <Campo t="Qué se ve en la imagen" valor={v} pista="Se lee si la imagen no carga" poner={(x) => poner({ alt: x }, "alt")} />;
  const enlace = (v?: string) => <Campo t="Enlace al pulsarla (opcional)" valor={v ?? ""} pista="https://…" poner={(x) => poner({ enlace: x }, "enlace")} />;
  switch (b.t) {
    case "titulo": return <><Segmentos etiqueta="Tamaño" valor={b.tam ?? "m"} ops={[{ v: "g", t: "Grande" }, { v: "m", t: "Mediano" }, { v: "p", t: "Pequeño" }]} poner={(tam) => poner({ tam })} /><Segmentos etiqueta="Posición" valor={b.alin ?? "izq"} ops={ALIN} poner={(alin) => poner({ alin })} /></>;
    case "boton": return <><Campo t="Texto del botón" valor={b.texto} pista="Reservar mi sitio" poner={(texto) => poner({ texto }, "texto")} /><Destino key={b.id} url={b.url} sec={sec} vars={vars} poner={(url) => poner({ url }, "url")} />
      <Segmentos etiqueta="Estilo" valor={!!b.borde} ops={[{ v: false, t: "Relleno" }, { v: true, t: "Solo borde" }]} poner={(borde) => poner({ borde })} />
      <Segmentos etiqueta="Ancho" valor={!!b.ancho} ops={[{ v: false, t: "Justo" }, { v: true, t: "De lado a lado" }]} poner={(ancho) => poner({ ancho })} />
      {!b.ancho && <Segmentos etiqueta="Posición" valor={b.alin ?? "izq"} ops={ALIN} poner={(alin) => poner({ alin })} />}</>;
    case "imagen": return <><Subir subir={(f) => subir("url", f)}>{b.url ? "Cambiar imagen" : "Subir imagen"}</Subir>{alt(b.alt)}{enlace(b.enlace)}
      <Segmentos etiqueta="Tamaño" valor={b.pct ?? 100} ops={[{ v: 100, t: "Entera" }, { v: 75, t: "75 %" }, { v: 50, t: "50 %" }, { v: 25, t: "25 %" }]} poner={(pct) => poner({ pct })} />
      {(b.pct ?? 100) < 100 && <Segmentos etiqueta="Posición" valor={b.alin ?? "centro"} ops={ALIN} poner={(alin) => poner({ alin })} />}</>;
    case "lado": return <><Subir subir={(f) => subir("url", f)}>{b.url ? "Cambiar imagen" : "Subir imagen"}</Subir><Segmentos etiqueta="La imagen va" valor={!!b.der} ops={[{ v: false, t: "A la izquierda" }, { v: true, t: "A la derecha" }]} poner={(der) => poner({ der })} />{alt(b.alt)}{enlace(b.enlace)}<p className="ee-nota">En el móvil, la imagen y el texto salen uno debajo del otro.</p></>;
    case "video": return <><Campo t="Enlace del vídeo" valor={b.url} pista="https://youtu.be/…" poner={(url) => poner({ url }, "url")} ayuda={portadaDe(b) && !b.portada ? "La portada se ha cogido de YouTube." : undefined} /><Campo t="Texto" valor={b.texto} pista="Ver el vídeo" poner={(texto) => poner({ texto }, "texto")} /><Subir subir={(f) => subir("portada", f)}>{b.portada ? "Cambiar portada" : "Subir portada"}</Subir>{b.portada && <button type="button" className="btn mini" onClick={() => poner({ portada: "" })}>Quitar portada</button>}<p className="ee-nota">Los buzones no reproducen vídeos: se ve la portada y al pulsarla se abre.</p></>;
    case "testimonio": return <><Subir subir={(f) => subir("foto", f)}>{b.foto ? "Cambiar foto" : "Subir foto (opcional)"}</Subir>{b.foto && <button type="button" className="btn mini" onClick={() => poner({ foto: undefined })}>Quitar foto</button>}<p className="ee-nota">El texto y el nombre se escriben en el propio email.</p></>;
    case "redes": return <>{b.redes.map((r, i) => { const uno = (x: object) => poner({ redes: b.redes.map((y, j) => (j === i ? { ...y, ...x } : y)) }, "red" + i); return <div key={i} className="ee-red"><input type="text" aria-label="Nombre" value={r.n} placeholder="Instagram" onChange={(e) => uno({ n: e.target.value })} /><input type="text" aria-label={`Enlace de ${r.n || "la red"}`} value={r.url} placeholder="https://…" onChange={(e) => uno({ url: e.target.value })} /><button type="button" aria-label="Quitar" onClick={() => poner({ redes: b.redes.filter((_, j) => j !== i) })}><Icono n="cerrar" s={15} /></button></div>; })}
      <button type="button" className="btn mini" onClick={() => poner({ redes: [...b.redes, { n: "", url: "" }] })}>+ Añadir otra</button></>;
    case "espacio": return <label className="ee-campo"><span>Alto</span><input type="range" min={8} max={80} step={4} value={b.alto ?? 24} onChange={(e) => poner({ alto: Number(e.target.value) }, "alto")} /></label>;
    case "linea": return <p className="ee-nota">Una línea fina para separar dos partes.</p>;
    default: return <p className="ee-nota">Escribe directamente en el email. Arriba tienes negrita, listas, enlaces y «Personalizar».</p>;
  }
}

export function Panel({ b, tab, setTab, soltarSel, anadir, children, opciones }: { b: Bloque | null; tab: "bloques" | "diseno"; setTab: (t: "bloques" | "diseno") => void; soltarSel: () => void; anadir: (t: string) => void; children: React.ReactNode; opciones: React.ReactNode }) {
  if (b) return <><div className="ee-panel-cab"><button type="button" className="ee-ico" aria-label="Cerrar opciones" onClick={soltarSel}><Icono n="volver" /></button><b>{nombreDe(b.t)}</b></div><div className="ee-panel-c" key={b.id}>{opciones}</div></>;
  return <><div className="ee-tabs" role="tablist"><button type="button" role="tab" aria-selected={tab === "bloques"} onClick={() => setTab("bloques")}><Icono n="bloques" />Bloques</button><button type="button" role="tab" aria-selected={tab === "diseno"} onClick={() => setTab("diseno")}><Icono n="paleta" />Diseño</button></div>
    <div className="ee-panel-c">{tab === "diseno" ? children : <><p className="ee-nota">Pulsa un bloque o arrástralo a su sitio.</p><Paleta elegir={anadir} /></>}</div></>;
}
