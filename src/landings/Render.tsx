// Pinta una landing. Sirve igual en la página pública (en el servidor) y dentro del editor (lienzo).
// En el editor cada sección, columna y bloque lleva data-lp-* para seleccionarlo y arrastrarlo; no hay funciones aquí.
// Es HTML puro: lo que se mueve (cuenta atrás, formularios, ventana emergente, medición) lo hace public/lp/lp-1.js en la página pública.
import type { CSSProperties, ReactNode } from "react";
import { aMinutos, enlaceWhatsApp, videoDe, type Bloque, type Estilo, type Landing, type Seccion, esDeFuera, srcIncrustado } from "./modelo";

// ── Texto con formato sencillo: **negrita**, *cursiva*, ==resaltado== (color de acento), [texto](enlace) ─────────────
const RE = /(\*\*[^*]+\*\*|==[^=]+==|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/g;
/** Trozos de una línea con sus marcas; se pueden anidar (p. ej. **==negrita en color==**). */
function trozos(l: string, k: string): ReactNode[] {
  return l.split(RE).map((p, j) => {
    const key = `${k}-${j}`;
    if (!p) return null;
    if (p.length > 4 && p.startsWith("**") && p.endsWith("**")) return <strong key={key}>{trozos(p.slice(2, -2), key)}</strong>;
    if (p.length > 4 && p.startsWith("==") && p.endsWith("==")) return <span key={key} className="lp-acento">{trozos(p.slice(2, -2), key)}</span>;
    const m = p.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (m) return /^(https?:|mailto:|tel:|#|\/)/.test(m[2]) ? <a key={key} href={m[2]}>{m[1]}</a> : m[1];
    if (p.length > 2 && p.startsWith("*") && p.endsWith("*")) return <em key={key}>{trozos(p.slice(1, -1), key)}</em>;
    return p;
  });
}

export function Rico({ texto }: { texto: string }) {
  const lineas = (texto ?? "").split("\n");
  return <>{lineas.map((l, i) => <span key={i}>{i > 0 && <br />}{trozos(l, String(i))}</span>)}</>;
}

const TAM = { titular: 36, subtitulo: 22, parrafo: 17, pretitular: 16 } as const;
const PESO = { titular: 800, subtitulo: 500, parrafo: 400, pretitular: 600 } as const;

function estiloDe(e: Estilo, extra: CSSProperties = {}): CSSProperties {
  return {
    textAlign: e.alinear === "izquierda" ? "left" : e.alinear === "derecha" ? "right" : e.alinear === "centro" ? "center" : undefined,
    color: e.color || undefined, background: e.fondo || undefined,
    marginTop: e.arriba ?? undefined, marginBottom: e.abajo ?? undefined,
    maxWidth: e.ancho && e.ancho < 100 ? `${e.ancho}%` : undefined,
    marginLeft: e.ancho && e.ancho < 100 && e.alinear !== "izquierda" ? "auto" : undefined,
    marginRight: e.ancho && e.ancho < 100 && e.alinear !== "derecha" ? "auto" : undefined,
    padding: e.fondo ? "12px 16px" : undefined, borderRadius: e.fondo ? "var(--lp-radio)" : undefined,
    ...extra,
  };
}

/** Lleva los parámetros de la visita (utm, fbclid…) a formularios, calendarios y enlaces propios. */
export const conConsulta = (url: string, consulta: string) => {
  if (!consulta || !url) return url;
  const [base, hash] = url.split("#");
  return base + (base.includes("?") ? "&" : "?") + consulta + (hash ? "#" + hash : "");
};

type Ctx = { landing: Landing; editor: boolean; consulta: string; enlaceLanding?: (slug: string) => string; publica: boolean };

// ── Imágenes ligeras: en la página pública pasan por el optimizador (WebP/AVIF y del tamaño de la pantalla) ─────────
const OPTIMIZABLE = /^https:\/\/(storage\.googleapis\.com|assets\.cdn\.filesafe\.space|[a-z0-9]+\.supabase\.co)\//;
/** Imagen reducida a «w» píxeles de ancho (solo las de sitios conocidos; el resto, tal cual). */
export const optim = (url: string, w: number) => (OPTIMIZABLE.test(url) ? `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75` : url);
const srcSet = (url: string, ws: number[]) => (OPTIMIZABLE.test(url) ? ws.map((w) => `${optim(url, w)} ${w}w`).join(", ") : undefined);
/** Fondo de una sección (con su capa oscura), a «w» píxeles; sin w = la imagen original. */
export function fondoDe(s: Seccion, w?: number): string | undefined {
  if (!s.fondoImagen) return undefined;
  const u = (w ? optim(s.fondoImagen, w) : s.fondoImagen).replace(/"/g, "");
  return `${s.oscurecer ? `linear-gradient(rgba(0,0,0,${s.oscurecer / 100}),rgba(0,0,0,${s.oscurecer / 100})),` : ""}url("${u}") center/cover`;
}

function hrefBoton(b: Extract<Bloque, { tipo: "boton" }>, c: Ctx): string {
  const d = b.destino.trim();
  switch (b.accion) {
    case "seccion": return "#" + d.replace(/^#/, "");
    case "whatsapp": return enlaceWhatsApp(d) || "#";
    case "emergente": return "#lp-emergente";
    case "landing": return d ? conConsulta(c.enlaceLanding ? c.enlaceLanding(d) : `/p/${d}`, c.consulta) : "#";
    default: {
      if (!d) return "#";
      const propio = d.startsWith("/") || /fitmanpower\.com/.test(d);
      return propio ? conConsulta(d, c.consulta) : d;
    }
  }
}

function PintaBloque({ b, c }: { b: Bloque; c: Ctx }): ReactNode {
  const e = b.estilo ?? {};
  switch (b.tipo) {
    case "texto": {
      const Tag = b.variante === "titular" ? "h1" : b.variante === "subtitulo" ? "h2" : b.variante === "pretitular" ? "p" : "div";
      return <Tag className={`lp-txt lp-${b.variante}`} style={estiloDe(e, { ["--t" as string]: e.tamano ?? TAM[b.variante], fontWeight: e.peso ?? PESO[b.variante] })}><Rico texto={b.texto} /></Tag>;
    }
    case "lista": {
      const ico = { check: "✓", punto: "•", flecha: "➜", cruz: "✕", numero: "" }[b.icono];
      return <ul className={`lp-lista lp-ico-${b.icono}`} style={estiloDe(e, { ["--t" as string]: e.tamano ?? 17 })}>
        {b.items.map((t, i) => <li key={i}><span className="lp-li-ico" aria-hidden>{b.icono === "numero" ? i + 1 : ico}</span><span><Rico texto={t} /></span></li>)}
      </ul>;
    }
    case "imagen": {
      if (!b.url) return c.editor ? <div className="lp-vacio">🖼 Elige una imagen</div> : null;
      const ancho = Math.round((c.landing.ajustes.ancho || 960) * (e.ancho && e.ancho < 100 ? e.ancho / 100 : 1));
      const img = c.publica
        ? <img src={optim(b.url, 1200)} srcSet={srcSet(b.url, [384, 640, 828, 1200, 1920])} sizes={`(max-width: 720px) 100vw, ${ancho}px`} alt={b.alt} loading="lazy" decoding="async" style={{ borderRadius: b.radio ?? 0 }} />
        : <img src={b.url} alt={b.alt} loading="lazy" style={{ borderRadius: b.radio ?? 0 }} />;
      return <div className="lp-img" style={estiloDe(e)}>{b.enlace ? <a href={b.enlace}>{img}</a> : img}</div>;
    }
    case "galeria": {
      if (!b.urls.length) return c.editor ? <div className="lp-vacio">▦ Añade imágenes a la galería</div> : null;
      return <div className={`lp-galeria${b.formato === "original" ? " lp-galeria-orig" : ""}`} style={estiloDe(e, { ["--cols" as string]: b.columnas || 3, ["--cols-m" as string]: b.columnasMovil || 1 })}>
        {b.urls.map((u, i) => c.publica
          ? <img key={i} src={optim(u, 640)} srcSet={srcSet(u, [256, 384, 640, 828])} sizes={`(max-width: 720px) ${Math.round(100 / (b.columnasMovil || 1))}vw, ${Math.round((c.landing.ajustes.ancho || 960) / (b.columnas || 3))}px`} alt="" loading="lazy" decoding="async" style={{ borderRadius: b.radio ?? 8 }} />
          : <img key={i} src={u} alt="" loading="lazy" style={{ borderRadius: b.radio ?? 8 }} />)}
      </div>;
    }
    case "video": {
      const v = videoDe(b.url, b.auto);
      if (!v) return c.editor ? <div className="lp-vacio lp-vacio-video">▶ Elige una grabación de pantalla o pega el enlace del vídeo (YouTube, Vimeo, Loom, Wistia o .mp4)</div> : null;
      return <div className="lp-video" data-lp-video={b.id} data-lp-hitos={b.hitos?.length ? JSON.stringify(b.hitos) : undefined} style={estiloDe(e, { borderRadius: b.radio ?? "var(--lp-radio)" })}>
        {v.tipo === "mp4" ? <video src={v.src} controls playsInline autoPlay={b.auto} muted={b.auto} preload={c.publica && !b.auto ? "none" : "metadata"} data-lp-cerca={c.publica && !b.auto ? "1" : undefined} />
          : <iframe src={v.src} title="Vídeo" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen loading="lazy" />}
      </div>;
    }
    case "boton": {
      const href = hrefBoton(b, c);
      const externo = b.accion === "whatsapp" || (b.accion === "url" && /^https?:/.test(b.destino) && !/fitmanpower\.com/.test(b.destino));
      const llevaQ = b.accion === "landing" || (b.accion === "url" && !externo && href !== "#");
      return <div className="lp-boton-caja" style={estiloDe(e)}>
        <a className={"lp-boton" + (b.completo ? " completo" : "")} href={href} data-lp-clic={b.id} data-lp-pixel={b.pixel || undefined}
          data-lp-emergente={b.accion === "emergente" ? "1" : undefined} data-lp-q={llevaQ ? "1" : undefined} target={externo ? "_blank" : undefined} rel={externo ? "noopener" : undefined}
          style={{ background: b.colorBoton || undefined, color: b.colorTexto || undefined, ["--t" as string]: e.tamano ?? 20 }}>
          <span className="lp-boton-t">{b.texto}</span>
          {b.subtexto && <span className="lp-boton-s">{b.subtexto}</span>}
        </a>
      </div>;
    }
    case "formulario":
    case "calendario": {
      if (!b.slug) return c.editor ? <div className="lp-vacio">{b.tipo === "formulario" ? "📝 Elige qué formulario va aquí" : "📅 Elige qué calendario va aquí"}</div> : null;
      const src = srcIncrustado(b.tipo, b.slug, c.consulta);
      if (c.editor) return <div className="lp-incrustado-ed" style={{ minHeight: Math.min(b.alto ?? 560, 420) }}>
        <span>{b.tipo === "formulario" ? "📝 Formulario" : "📅 Calendario"} <b>{esDeFuera(b.slug) ? "de fuera (enlace)" : `/${b.tipo === "formulario" ? "f" : "r"}/${b.slug}`}</b></span>
        <small>Se verá completo en la vista previa y en la página publicada</small>
      </div>;
      return <div style={estiloDe(e)}><Marco src={src} alto={b.alto ?? (b.tipo === "calendario" ? 720 : 560)} titulo={b.tipo === "formulario" ? "Formulario" : "Reserva tu llamada"} /></div>;
    }
    case "cuenta": return <div style={estiloDe(e)}><div className="lp-cuenta" aria-live="off" data-lp-cuenta={JSON.stringify({ id: b.id, modo: b.modo, fecha: b.fecha, minutos: b.minutos, fin: b.textoFin || "¡Se acabó el tiempo!" })}>
      {["días", "horas", "min", "seg"].map((k) => <div key={k} data-k={k}><b>--</b><span>{k}</span></div>)}
    </div></div>;
    case "testimonios": return <div className="lp-testis" style={estiloDe(e)}>
      {b.items.map((t, i) => <figure key={i} className="lp-testi">
        <blockquote><Rico texto={t.texto} /></blockquote>
        <figcaption>{t.foto && <img src={t.foto} alt="" loading="lazy" />}<span><b>{t.nombre}</b>{t.detalle && <small>{t.detalle}</small>}</span></figcaption>
      </figure>)}
    </div>;
    case "faq": return <div className="lp-faq" style={estiloDe(e)}>
      {b.items.map((q, i) => <details key={i} open={c.editor && i === 0}><summary>{q.p}</summary><div><Rico texto={q.r} /></div></details>)}
    </div>;
    case "progreso": return <div className="lp-progreso" style={estiloDe(e)}>
      <div className="lp-progreso-barra"><span style={{ width: `${Math.max(0, Math.min(100, b.valor))}%` }} /></div>
      {b.texto && <p>{b.texto}</p>}
    </div>;
    case "espacio": return <div style={{ height: b.alto }} aria-hidden />;
    case "separador": return <hr className="lp-hr" style={estiloDe(e, { borderColor: e.color || undefined })} />;
    case "html": return <iframe className="lp-html" sandbox="allow-scripts allow-popups allow-forms" srcDoc={b.codigo} style={{ height: b.alto ?? 200 }} title="Contenido" />;
  }
}

function PintaSeccion({ s, c }: { s: Seccion; c: Ctx }) {
  const fondoImg = fondoDe(s, c.publica ? 1920 : undefined);
  const cols = s.columnas.length;
  return (
    <section id={s.id} data-lp-s={c.editor ? s.id : undefined} data-lp-sid={s.id} className={`lp-sec lp-ancho-${s.ancho}${s.ocultar ? " lp-oculto-" + s.ocultar : ""}${s.borde ? " lp-borde" : ""}`}
      style={{ background: fondoImg ?? (s.fondo || undefined), color: s.colorTexto || undefined, paddingTop: s.relleno, paddingBottom: s.relleno }}>
      <div className="lp-cont">
        <div className="lp-fila" style={{ gridTemplateColumns: s.columnas.map((x) => `${x.ancho ?? 1}fr`).join(" ") }} data-cols={cols}>
          {s.columnas.map((col) => (
            <div key={col.id} className="lp-col" data-lp-c={c.editor ? col.id : undefined}>
              {col.bloques.map((b) => (
                <div key={b.id} id={c.editor ? undefined : "b-" + b.id} className={"lp-b" + (b.estilo?.ocultar ? " lp-oculto-" + b.estilo.ocultar : "") + (b.estilo?.revelar ? " lp-revelar" : "")}
                  data-lp-b={c.editor ? b.id : undefined} data-lp-id={b.id} draggable={c.editor || undefined}
                  data-lp-revelar={b.estilo?.revelar ? `${b.estilo.revelar.video}:${b.estilo.revelar.seg}` : undefined}>
                  {c.editor && b.estilo?.revelar && <span className="lp-revelar-marca">⏱ Aparece en el {aMinutos(b.estilo.revelar.seg)} del vídeo</span>}
                  <PintaBloque b={b} c={c} />
                </div>
              ))}
              {c.editor && !col.bloques.length && <div className="lp-col-vacia">Arrastra aquí un bloque o pulsa «+ Añadir»</div>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Variables de la página (colores, fuente, ancho) que usan los estilos de pagina.css. */
export function variablesDe(l: Landing): CSSProperties {
  const a = l.ajustes;
  return {
    ["--lp-texto" as string]: a.colorTexto, ["--lp-fondo" as string]: a.colorFondo, ["--lp-acento" as string]: a.colorAcento,
    ["--lp-boton" as string]: a.colorBoton, ["--lp-boton-t" as string]: a.colorTextoBoton, ["--lp-ancho" as string]: `${a.ancho}px`,
    ["--lp-radio" as string]: `${a.radio}px`, ["--lp-fuente" as string]: `"${a.fuente}", system-ui, sans-serif`,
  };
}

export const urlFuente = (f: string) => `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f).replace(/%20/g, "+")}:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&display=swap`;

/** publica: la página que ve la gente (imágenes optimizadas). Los utm de la visita los añade lp-1.js en el navegador. */
export function Render({ landing, editor = false, consulta = "", enlaceLanding, publica = false }: { landing: Landing; editor?: boolean; consulta?: string; enlaceLanding?: (slug: string) => string; publica?: boolean }) {
  const c: Ctx = { landing, editor, consulta, enlaceLanding, publica };
  return (
    <div className={"lp" + (editor ? " lp-ed" : "")} style={variablesDe(landing)}>
      {landing.secciones.map((s) => <PintaSeccion key={s.id} s={s} c={c} />)}
      {editor && !landing.secciones.length && <div className="lp-pagina-vacia">Empieza añadiendo una sección o un bloque desde «+ Añadir», o elige una plantilla.</div>}
    </div>
  );
}

/** Formulario o calendario en un marco. lp-1.js le pone la dirección (con los utm de la visita) al acercarse y ajusta su alto. */
function Marco({ src, alto, titulo }: { src: string; alto: number; titulo: string }) {
  return <iframe className="lp-incrustado" data-lp-src={src} title={titulo} style={{ height: alto }} allow="camera; microphone; autoplay; clipboard-write" />;
}
