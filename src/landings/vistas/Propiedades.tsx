"use client";
// Panel derecho del editor: lo que se puede cambiar del bloque, la sección o la página elegida.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cuando, leerEmbudosLanz, type datosLanz } from "@/marketing/embudos/lanzamientos";
import { aMinutos, deMinutos, FUENTES, nombreBloque, PANTALLA, videoMedible, videosDe, type Ajustes, type Alinear, type Bloque, type Estilo, type EventoPixel, type Hito, type Landing, type Seccion, esDeFuera } from "../modelo";
import { subirImagen } from "../datos";
import { supabase } from "@/lib/supabase";
import { duracionTxt, guardarPantalla, leerPantallas, type PantallaFila } from "@/pantallas/datos";

type Destinos = { formularios: { id: string; slug: string; nombre: string; activo: boolean }[]; calendarios: { slug: string; nombre: string }[] };
export type Lanz = Awaited<ReturnType<typeof datosLanz>>;
/** Crea un formulario de registro nuevo (desde el editor) y devuelve su slug. */
export type NuevoForm = (nombre: string) => Promise<string>;

export const Campo = ({ t, ayuda, children }: { t: string; ayuda?: string; children: ReactNode }) => (
  <label className="lpe-campo"><span>{t}</span>{children}{ayuda && <small>{ayuda}</small>}</label>
);
const Num = ({ v, on, min, max, paso = 1, sufijo }: { v: number | undefined; on: (n: number | undefined) => void; min?: number; max?: number; paso?: number; sufijo?: string }) => (
  <span className="lpe-num"><input type="number" value={v ?? ""} min={min} max={max} step={paso} onChange={(e) => on(e.target.value === "" ? undefined : Number(e.target.value))} />{sufijo && <i>{sufijo}</i>}</span>
);
export const Color = ({ v, on, vacio = "Automático" }: { v: string | undefined; on: (c: string | undefined) => void; vacio?: string }) => (
  <span className="lpe-color">
    <input type="color" value={v || "#ffffff"} onChange={(e) => on(e.target.value)} />
    <input type="text" value={v ?? ""} placeholder={vacio} onChange={(e) => on(e.target.value || undefined)} />
    {v && <button type="button" className="frm-x" title="Quitar" onClick={() => on(undefined)}>✕</button>}
  </span>
);
const Opciones = <T extends string>({ v, on, ops }: { v: T | undefined; on: (x: T) => void; ops: [T, string][] }) => (
  <span className="lpe-seg">{ops.map(([k, t]) => <button key={k} type="button" aria-pressed={v === k} onClick={() => on(k)}>{t}</button>)}</span>
);

export function Imagen({ v, on, eid }: { v: string; on: (u: string) => void; eid: string }) {
  const inp = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const subir = async (f?: File) => {
    if (!f) return;
    setSubiendo(true); setError("");
    try { on(await subirImagen(eid, f)); } catch (e) { setError((e as Error).message); }
    setSubiendo(false);
  };
  return <div className="lpe-imagen">
    {v && <img src={v} alt="" />}
    <div className="lpe-fila">
      <button type="button" className="btn mini" disabled={subiendo} onClick={() => inp.current?.click()}>{subiendo ? "Subiendo…" : v ? "Cambiar imagen" : "Subir imagen"}</button>
      {v && <button type="button" className="btn mini ghost" onClick={() => on("")}>Quitar</button>}
    </div>
    <input ref={inp} type="file" accept="image/*" hidden onChange={(e) => { subir(e.target.files?.[0]); e.target.value = ""; }} />
    <input type="url" placeholder="…o pega la dirección de una imagen" value={v} onChange={(e) => on(e.target.value.trim())} />
    {error && <small className="lpe-error">{error}</small>}
  </div>;
}

function Lista<T>({ items, on, nuevo, pinta, t }: { items: T[]; on: (x: T[]) => void; nuevo: () => T; pinta: (x: T, cambia: (y: T) => void) => ReactNode; t: string }) {
  const mover = (i: number, p: number) => { const n = [...items]; const j = i + p; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; on(n); };
  return <div className="lpe-lista">
    {items.map((x, i) => <div key={i} className="lpe-lista-i">
      <div className="lpe-lista-acc"><b>{i + 1}</b><span className="sp" />
        <button type="button" className="frm-x" disabled={i === 0} onClick={() => mover(i, -1)} title="Subir">↑</button>
        <button type="button" className="frm-x" disabled={i === items.length - 1} onClick={() => mover(i, 1)} title="Bajar">↓</button>
        <button type="button" className="frm-x" onClick={() => on(items.filter((_, j) => j !== i))} title="Quitar">✕</button>
      </div>
      {pinta(x, (y) => on(items.map((z, j) => (j === i ? y : z))))}
    </div>)}
    <button type="button" className="btn mini" onClick={() => on([...items, nuevo()])}>+ {t}</button>
  </div>;
}

function EstiloComun({ e, on, texto }: { e: Estilo; on: (x: Estilo) => void; texto?: boolean }) {
  const c = (x: Partial<Estilo>) => on({ ...e, ...x });
  return <details className="lpe-mas" open={texto}>
    <summary>Diseño</summary>
    <Campo t="Alineación"><Opciones<Alinear> v={e.alinear} on={(a) => c({ alinear: a })} ops={[["izquierda", "⟸"], ["centro", "≡"], ["derecha", "⟹"]]} /></Campo>
    {texto && <div className="lpe-dos">
      <Campo t="Tamaño"><Num v={e.tamano} on={(tamano) => c({ tamano })} min={10} max={90} sufijo="px" /></Campo>
      <Campo t="Grosor"><select value={e.peso ?? ""} onChange={(x) => c({ peso: x.target.value ? Number(x.target.value) as Estilo["peso"] : undefined })}>
        <option value="">Automático</option><option value="400">Normal</option><option value="500">Medio</option><option value="600">Seminegrita</option><option value="700">Negrita</option><option value="800">Extra</option>
      </select></Campo>
    </div>}
    {texto && <Campo t="Color del texto"><Color v={e.color} on={(color) => c({ color })} /></Campo>}
    <Campo t="Fondo del bloque"><Color v={e.fondo} on={(fondo) => c({ fondo })} vacio="Sin fondo" /></Campo>
    <div className="lpe-dos">
      <Campo t="Margen arriba"><Num v={e.arriba} on={(arriba) => c({ arriba })} min={0} max={200} sufijo="px" /></Campo>
      <Campo t="Margen abajo"><Num v={e.abajo} on={(abajo) => c({ abajo })} min={0} max={200} sufijo="px" /></Campo>
    </div>
    <Campo t="Ancho máximo"><Num v={e.ancho} on={(ancho) => c({ ancho })} min={10} max={100} sufijo="%" /></Campo>
    <Campo t="Mostrar en"><Opciones v={e.ocultar ?? ""} on={(ocultar) => c({ ocultar })} ops={[["", "Todo"], ["ordenador", "Solo móvil"], ["movil", "Solo ordenador"]]} /></Campo>
  </details>;
}

/** Embudo del que salen las fechas y variables de la página, y qué lanzamiento usa. */
export function EmbudoDe({ a, eid, on }: { a: Ajustes; eid: string; on: (x: Partial<Ajustes>) => void }) {
  const [ops, setOps] = useState<{ id: string; nombre: string }[] | null>(null);
  useEffect(() => { let vivo = true; leerEmbudosLanz(eid).then((x) => { if (vivo) setOps(x); }, () => { if (vivo) setOps([]); }); return () => { vivo = false; }; }, [eid]);
  return <>
    <Campo t="🔁 Fechas y variables de" ayuda="Con un embudo puedes escribir sus variables en los textos y botones, y poner cuentas atrás hasta sus clases">
      <select value={a.embudo ?? ""} disabled={!ops} onChange={(e) => on({ embudo: e.target.value || undefined })}><option value="">Ningún embudo</option>{(ops ?? []).map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}</select></Campo>
    {a.embudo && <Campo t="De qué lanzamiento"><select value={a.lanz ?? "capta"} onChange={(e) => on({ lanz: e.target.value as Ajustes["lanz"] })}><option value="capta">El próximo (página de registro)</option><option value="clases">El que ya está en clases (página de venta)</option></select></Campo>}
  </>;
}

export function PropsBloque({ b, on, eid, destinos, secciones, l, nuevoForm, lanz, ponerAjustes }: { lanz: Lanz; ponerAjustes: (x: Partial<Ajustes>) => void; b: Bloque; on: (x: Partial<Bloque>) => void; eid: string; destinos: Destinos; secciones: Seccion[]; l: Landing; nuevoForm?: NuevoForm }) {
  const est = <EstiloComun e={b.estilo ?? {}} on={(estilo) => on({ estilo })} texto={b.tipo === "texto" || b.tipo === "lista"} />;
  switch (b.tipo) {
    case "texto": return <>
      <Campo t="Tipo"><select value={b.variante} onChange={(e) => on({ variante: e.target.value as typeof b.variante })}>
        <option value="pretitular">Antetítulo</option><option value="titular">Titular</option><option value="subtitulo">Subtítulo</option><option value="parrafo">Párrafo</option>
      </select></Campo>
      <Campo t="Texto" ayuda="**negrita** · *cursiva* · ==resaltado en color== · [texto](https://enlace)">
        <textarea rows={b.variante === "parrafo" ? 8 : 4} value={b.texto} onChange={(e) => on({ texto: e.target.value })} autoFocus />
      </Campo>
      {est}
    </>;
    case "lista": return <>
      <Campo t="Icono"><select value={b.icono} onChange={(e) => on({ icono: e.target.value as typeof b.icono })}>
        <option value="check">✓ Visto</option><option value="flecha">➜ Flecha</option><option value="punto">• Punto</option><option value="numero">1, 2, 3</option><option value="cruz">✕ Cruz (problemas)</option>
      </select></Campo>
      <Campo t="Elementos (uno por línea)"><textarea rows={6} value={b.items.join("\n")} onChange={(e) => on({ items: e.target.value.split("\n") })} /></Campo>
      {est}
    </>;
    case "imagen": return <>
      <Imagen v={b.url} on={(url) => on({ url })} eid={eid} />
      <Campo t="Texto alternativo" ayuda="Lo que lee Google y quien no ve la imagen"><input value={b.alt} onChange={(e) => on({ alt: e.target.value })} /></Campo>
      <Campo t="Enlace al pulsar (opcional)"><input type="url" value={b.enlace ?? ""} placeholder="https://" onChange={(e) => on({ enlace: e.target.value || undefined })} /></Campo>
      <Campo t="Esquinas redondeadas"><Num v={b.radio} on={(radio) => on({ radio })} min={0} max={60} sufijo="px" /></Campo>
      {est}
    </>;
    case "galeria": return <>
      <Campo t="Columnas en ordenador"><Opciones v={String(b.columnas)} on={(x) => on({ columnas: Number(x) })} ops={[["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]]} /></Campo>
      <Campo t="Columnas en móvil"><Opciones v={String(b.columnasMovil || 1)} on={(x) => on({ columnasMovil: Number(x) })} ops={[["1", "1"], ["2", "2"], ["3", "3"]]} /></Campo>
      <Campo t="Imágenes" ayuda="«Enteras» respeta el alto de cada una (capturas, testimonios)"><Opciones v={b.formato ?? "cuadrado"} on={(x) => on({ formato: x as "cuadrado" | "original" })} ops={[["cuadrado", "Cuadradas"], ["original", "Enteras"]]} /></Campo>
      <Lista t="Añadir imagen" items={b.urls} on={(urls) => on({ urls })} nuevo={() => ""} pinta={(u, c) => <Imagen v={u} on={c} eid={eid} />} />
      {est}
    </>;
    case "video": return <>
      <ElegirPantalla eid={eid} url={b.url} on={(url) => on({ url })} />
      <Campo t="Enlace del vídeo" ayuda="Grabación de pantalla, YouTube, Vimeo, Loom, Wistia o un archivo .mp4"><input type="url" value={b.url} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => on({ url: e.target.value.trim() })} autoFocus /></Campo>
      <label className="lpe-check"><input type="checkbox" checked={!!b.auto} onChange={(e) => on({ auto: e.target.checked })} /> Empezar solo (sin sonido)</label>
      {est}
    </>;
    case "boton": return <>
      <Campo t="Texto del botón"><input value={b.texto} onChange={(e) => on({ texto: e.target.value })} autoFocus /></Campo>
      <Campo t="Texto pequeño debajo (opcional)"><input value={b.subtexto ?? ""} onChange={(e) => on({ subtexto: e.target.value || undefined })} /></Campo>
      <Campo t="Al pulsar"><select value={b.accion} onChange={(e) => on({ accion: e.target.value as typeof b.accion, destino: "" })}>
        <option value="emergente">Abrir la ventana emergente (formulario o calendario)</option>
        <option value="landing">Ir a otra landing de la app</option>
        <option value="seccion">Bajar a una sección de esta página</option>
        <option value="url">Ir a una dirección web</option>
        <option value="whatsapp">Abrir WhatsApp</option>
      </select></Campo>
      {b.accion === "url" && <Campo t="Dirección" ayuda="Si es de la app (/r/…, /f/…, /p/…) se le pasan solos los utm de la visita"><input type="url" value={b.destino} placeholder="https://" onChange={(e) => on({ destino: e.target.value.trim() })} /></Campo>}
      {b.accion === "landing" && <Campo t="Dirección de la landing" ayuda="Lo que va después de /p/"><input value={b.destino} placeholder="gracias-webinar" onChange={(e) => on({ destino: e.target.value.trim() })} /></Campo>}
      {b.accion === "seccion" && <Campo t="Sección"><select value={b.destino} onChange={(e) => on({ destino: e.target.value })}>
        <option value="">Elige…</option>{secciones.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
      </select></Campo>}
      {b.accion === "whatsapp" && <Campo t="Número y mensaje" ayuda="Número con prefijo, y si quieres, | y el mensaje: 34600111222|Hola, quiero info"><input value={b.destino} onChange={(e) => on({ destino: e.target.value })} /></Campo>}
      {b.accion === "emergente" && <p className="frm-mut">{l.ajustes.emergente?.slug ? `Abre: ${l.ajustes.emergente.tipo} /${l.ajustes.emergente.tipo === "calendario" ? "r" : "f"}/${l.ajustes.emergente.slug}` : "⚠️ Configura la ventana emergente en «Página»."}</p>}
      <label className="lpe-check"><input type="checkbox" checked={!!b.completo} onChange={(e) => on({ completo: e.target.checked })} /> Ocupa todo el ancho</label>
      <div className="lpe-dos">
        <Campo t="Color del botón"><Color v={b.colorBoton} on={(colorBoton) => on({ colorBoton })} vacio="El de la página" /></Campo>
        <Campo t="Color del texto"><Color v={b.colorTexto} on={(colorTexto) => on({ colorTexto })} vacio="El de la página" /></Campo>
      </div>
      <Campo t="Evento del píxel de Meta al pulsar"><select value={b.pixel ?? ""} onChange={(e) => on({ pixel: e.target.value as EventoPixel })}>
        <option value="">Ninguno</option><option value="Lead">Lead</option><option value="Contact">Contact</option><option value="Schedule">Schedule</option>
        <option value="CompleteRegistration">CompleteRegistration</option><option value="InitiateCheckout">InitiateCheckout</option><option value="ViewContent">ViewContent</option>
      </select></Campo>
      {est}
    </>;
    case "formulario": return <>
      <Campo t="Formulario" ayuda="Elige uno de Herramientas › Formularios o crea uno aquí"><select value={b.slug} onChange={(e) => on({ slug: e.target.value })}>
        <option value="">{esDeFuera(b.slug) ? "Formulario de fuera (enlace de abajo)" : "Elige…"}</option>{destinos.formularios.map((f) => <option key={f.slug} value={f.slug}>{f.nombre}{f.activo ? "" : " (sin publicar)"}</option>)}
      </select></Campo>
      <CrearOEditar slug={b.slug} destinos={destinos} nuevoForm={nuevoForm} nombre={`Registro · ${l.ajustes.titulo || "landing"}`} on={(slug) => on({ slug })} />
      <EnlaceFuera v={b.slug} on={(slug) => on({ slug })} />
      <Campo t="Alto inicial" ayuda="Luego se ajusta solo al contenido"><Num v={b.alto} on={(alto) => on({ alto })} min={200} max={2000} sufijo="px" /></Campo>
      {est}
    </>;
    case "calendario": return <>
      <Campo t="Calendario" ayuda="Los calendarios se crean en Ventas › Calendarios"><select value={b.slug} onChange={(e) => on({ slug: e.target.value })}>
        <option value="">Elige…</option>{destinos.calendarios.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}
      </select></Campo>
      <Campo t="Alto inicial"><Num v={b.alto} on={(alto) => on({ alto })} min={300} max={2000} sufijo="px" /></Campo>
      {est}
    </>;
    case "cuenta": return <>
      <Campo t="Cuenta atrás"><Opciones v={b.modo} on={(modo) => on({ modo })} ops={[["minutos", "Desde que entra"], ["fecha", "Hasta una fecha"], ["lanzamiento", "🔁 Hasta una clase"]]} /></Campo>
      {b.modo === "minutos" ? <Campo t="Minutos" ayuda="Cada persona ve su propia cuenta (se recuerda si vuelve)"><Num v={b.minutos} on={(minutos) => on({ minutos })} min={1} max={10080} sufijo="min" /></Campo>
        : b.modo === "lanzamiento" ? <>
          <EmbudoDe a={l.ajustes} eid={eid} on={ponerAjustes} />
          {l.ajustes.embudo && <Campo t="Hasta cuándo" ayuda="Al mover la clase o empezar el siguiente lanzamiento, la cuenta cambia sola"><select value={b.lanz_k ?? ""} onChange={(e) => on({ lanz_k: e.target.value })}>
            <option value="">La primera clase</option>{(lanz?.lista ?? []).map((f) => <option key={f.k} value={f.k}>{f.nombre} · {cuando(f.at)}</option>)}{b.lanz_k && lanz && !lanz.lista.some((f) => f.k === b.lanz_k) && <option value={b.lanz_k}>⚠️ {b.lanz_k} (ya no existe)</option>}
          </select></Campo>}
        </> : <Campo t="Fecha y hora (hora de España)"><input type="datetime-local" value={b.fecha?.slice(0, 16) ?? ""} onChange={(e) => on({ fecha: e.target.value })} /></Campo>}
      <Campo t="Texto al terminar"><input value={b.textoFin ?? ""} onChange={(e) => on({ textoFin: e.target.value })} /></Campo>
      {est}
    </>;
    case "testimonios": return <>
      <Lista t="Añadir testimonio" items={b.items} on={(items) => on({ items })} nuevo={(): (typeof b.items)[number] => ({ nombre: "", texto: "" })} pinta={(x, c) => <>
        <input placeholder="Nombre (María, 47 años)" value={x.nombre} onChange={(e) => c({ ...x, nombre: e.target.value })} />
        <input placeholder="Resultado (-12 kg en 4 meses)" value={x.detalle ?? ""} onChange={(e) => c({ ...x, detalle: e.target.value })} />
        <textarea rows={3} placeholder="Lo que dice" value={x.texto} onChange={(e) => c({ ...x, texto: e.target.value })} />
        <Imagen v={x.foto ?? ""} on={(foto) => c({ ...x, foto: foto || undefined })} eid={eid} />
      </>} />
      {est}
    </>;
    case "faq": return <>
      <Lista t="Añadir pregunta" items={b.items} on={(items) => on({ items })} nuevo={() => ({ p: "", r: "" })} pinta={(x, c) => <>
        <input placeholder="Pregunta" value={x.p} onChange={(e) => c({ ...x, p: e.target.value })} />
        <textarea rows={3} placeholder="Respuesta" value={x.r} onChange={(e) => c({ ...x, r: e.target.value })} />
      </>} />
      {est}
    </>;
    case "progreso": return <>
      <Campo t="Porcentaje"><Num v={b.valor} on={(v) => on({ valor: v ?? 0 })} min={0} max={100} sufijo="%" /></Campo>
      <Campo t="Texto"><input value={b.texto} onChange={(e) => on({ texto: e.target.value })} /></Campo>
      {est}
    </>;
    case "espacio": return <Campo t="Alto"><Num v={b.alto} on={(v) => on({ alto: v ?? 0 })} min={0} max={400} sufijo="px" /></Campo>;
    case "separador": return est;
    case "html": return <>
      <Campo t="Código" ayuda="Va dentro de un marco aislado: no puede tocar el resto de la página"><textarea rows={10} className="lpe-codigo" value={b.codigo} onChange={(e) => on({ codigo: e.target.value })} /></Campo>
      <Campo t="Alto"><Num v={b.alto} on={(alto) => on({ alto })} min={20} max={3000} sufijo="px" /></Campo>
      {est}
    </>;
  }
}

export function PropsSeccion({ s, on, eid, nCols, onCols }: { s: Seccion; on: (x: Partial<Seccion>) => void; eid: string; nCols: number; onCols: (n: number) => void }) {
  return <>
    <Campo t="Nombre de la sección" ayuda="Solo lo ves tú; sirve para los botones que bajan a una sección"><input value={s.nombre} onChange={(e) => on({ nombre: e.target.value })} /></Campo>
    <Campo t="Columnas"><Opciones v={String(nCols)} on={(x) => onCols(Number(x))} ops={[["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]]} /></Campo>
    <Campo t="Ancho del contenido"><Opciones v={s.ancho} on={(ancho) => on({ ancho })} ops={[["estrecho", "Estrecho"], ["normal", "Normal"], ["completo", "Completo"]]} /></Campo>
    <Campo t="Relleno arriba y abajo"><input type="range" min={0} max={160} step={4} value={s.relleno} onChange={(e) => on({ relleno: Number(e.target.value) })} /><small>{s.relleno} px</small></Campo>
    <Campo t="Color de fondo"><Color v={s.fondo} on={(fondo) => on({ fondo })} vacio="El de la página" /></Campo>
    <Campo t="Imagen de fondo"><Imagen v={s.fondoImagen ?? ""} on={(fondoImagen) => on({ fondoImagen: fondoImagen || undefined })} eid={eid} /></Campo>
    {s.fondoImagen && <Campo t="Oscurecer la imagen"><input type="range" min={0} max={90} step={5} value={s.oscurecer ?? 0} onChange={(e) => on({ oscurecer: Number(e.target.value) })} /><small>{s.oscurecer ?? 0} %</small></Campo>}
    <Campo t="Color del texto"><Color v={s.colorTexto} on={(colorTexto) => on({ colorTexto })} vacio="El de la página" /></Campo>
    <label className="lpe-check"><input type="checkbox" checked={!!s.borde} onChange={(e) => on({ borde: e.target.checked })} /> Línea debajo</label>
    <Campo t="Mostrar en"><Opciones v={s.ocultar ?? ""} on={(ocultar) => on({ ocultar })} ops={[["", "Todo"], ["ordenador", "Solo móvil"], ["movil", "Solo ordenador"]]} /></Campo>
  </>;
}

export function PropsPagina({ a, on, eid, destinos, nombre, slug, grupo, onNombre, onSlug, onGrupo, grupos, nuevoForm }: {
  a: Ajustes; on: (x: Partial<Ajustes>) => void; eid: string; destinos: Destinos; nuevoForm?: NuevoForm;
  nombre: string; slug: string; grupo: string; onNombre: (x: string) => void; onSlug: (x: string) => void; onGrupo: (x: string) => void; grupos: string[];
}) {
  const [s, setS] = useState(slug);
  return <>
    <h3 className="lpe-h">General</h3>
    <Campo t="Nombre interno"><input value={nombre} onChange={(e) => onNombre(e.target.value)} /></Campo>
    <Campo t="Embudo" ayuda="Para agruparla con sus otros pasos (registro, gracias…)"><input list="lpe-grupos" value={grupo} placeholder="Webinar, VSL…" onChange={(e) => onGrupo(e.target.value)} /><datalist id="lpe-grupos">{grupos.map((g) => <option key={g} value={g} />)}</datalist></Campo>
    <Campo t="Dirección" ayuda="team.fitmanpower.com/p/…">
      <span className="lpe-fila"><input value={s} onChange={(e) => setS(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />{s !== slug && <button type="button" className="btn mini" onClick={() => onSlug(s)}>Guardar</button>}</span>
    </Campo>
    <EmbudoDe a={a} eid={eid} on={on} />
    <h3 className="lpe-h">Al compartir y en Google</h3>
    <Campo t="Título" ayuda="Sale en la pestaña del navegador y al compartir por WhatsApp"><input value={a.titulo} onChange={(e) => on({ titulo: e.target.value })} /></Campo>
    <Campo t="Descripción"><textarea rows={2} value={a.descripcion} onChange={(e) => on({ descripcion: e.target.value })} /></Campo>
    <Campo t="Imagen al compartir"><Imagen v={a.imagen ?? ""} on={(imagen) => on({ imagen: imagen || undefined })} eid={eid} /></Campo>
    <label className="lpe-check"><input type="checkbox" checked={!!a.indexar} onChange={(e) => on({ indexar: e.target.checked })} /> Que salga en Google</label>
    <h3 className="lpe-h">Estilo</h3>
    <Campo t="Tipo de letra"><select value={a.fuente} onChange={(e) => on({ fuente: e.target.value })}>{FUENTES.map((f) => <option key={f}>{f}</option>)}</select></Campo>
    <div className="lpe-dos">
      <Campo t="Texto"><Color v={a.colorTexto} on={(c) => on({ colorTexto: c ?? "#111111" })} /></Campo>
      <Campo t="Fondo"><Color v={a.colorFondo} on={(c) => on({ colorFondo: c ?? "#ffffff" })} /></Campo>
      <Campo t="Resaltado"><Color v={a.colorAcento} on={(c) => on({ colorAcento: c ?? "#f9b900" })} /></Campo>
      <Campo t="Botones"><Color v={a.colorBoton} on={(c) => on({ colorBoton: c ?? "#f9b900" })} /></Campo>
      <Campo t="Texto de botones"><Color v={a.colorTextoBoton} on={(c) => on({ colorTextoBoton: c ?? "#111111" })} /></Campo>
    </div>
    <div className="lpe-dos">
      <Campo t="Ancho en ordenador"><Num v={a.ancho} on={(n) => on({ ancho: n ?? 960 })} min={480} max={1600} paso={20} sufijo="px" /></Campo>
      <Campo t="Esquinas"><Num v={a.radio} on={(n) => on({ radio: n ?? 0 })} min={0} max={40} sufijo="px" /></Campo>
    </div>
    <h3 className="lpe-h">Ventana emergente</h3>
    <p className="frm-mut">La abren los botones con «Abrir la ventana emergente». Como en GHL: el botón grande abre el formulario sin salir de la página.</p>
    <Campo t="Qué se abre"><select value={a.emergente?.tipo ?? ""} onChange={(e) => on({ emergente: e.target.value ? { tipo: e.target.value as "formulario" | "calendario", slug: "", titulo: a.emergente?.titulo } : undefined })}>
      <option value="">Nada</option><option value="formulario">Un formulario</option><option value="calendario">Un calendario</option>
    </select></Campo>
    {a.emergente && <>
      <Campo t={a.emergente.tipo === "calendario" ? "Calendario" : "Formulario"}><select value={a.emergente.slug} onChange={(e) => on({ emergente: { ...a.emergente!, slug: e.target.value } })}>
        <option value="">Elige…</option>
        {(a.emergente.tipo === "calendario" ? destinos.calendarios : destinos.formularios).map((x) => <option key={x.slug} value={x.slug}>{x.nombre}</option>)}
        {esDeFuera(a.emergente.slug) && <option value={a.emergente.slug}>De fuera (enlace de abajo)</option>}
      </select></Campo>
      {a.emergente.tipo === "formulario" && <CrearOEditar slug={a.emergente.slug} destinos={destinos} nuevoForm={nuevoForm} nombre={`Registro · ${a.titulo || nombre || "landing"}`} on={(slug) => on({ emergente: { ...a.emergente!, slug } })} />}
      <EnlaceFuera v={a.emergente.slug} on={(slug) => on({ emergente: { ...a.emergente!, slug } })} />
      <Campo t="Título de la ventana (opcional)"><input value={a.emergente.titulo ?? ""} onChange={(e) => on({ emergente: { ...a.emergente!, titulo: e.target.value || undefined } })} /></Campo>
    </>}
    <h3 className="lpe-h">Seguimiento</h3>
    <Campo t="Píxel de Meta (ID)" ayuda="Manda PageView al entrar; cada botón puede mandar su evento"><input inputMode="numeric" value={a.pixelMeta ?? ""} placeholder="123456789012345" onChange={(e) => on({ pixelMeta: e.target.value.replace(/\D/g, "") || undefined })} /></Campo>
    <Campo t="Código en la cabecera" ayuda="Google Analytics, TikTok, Hotjar… Se pone tal cual: solo código de confianza"><textarea rows={4} className="lpe-codigo" value={a.codigoCabecera ?? ""} onChange={(e) => on({ codigoCabecera: e.target.value || undefined })} /></Campo>
  </>;
}

export const tituloProps = (b: Bloque) => nombreBloque(b);

/** Automatización: el bloque aparece cuando el vídeo llega a un punto (como el botón de compra que sale en el minuto X del VSL). */
export function PropsAparecer({ b, l, on }: { b: Bloque; l: Landing; on: (e: Estilo) => void }) {
  const vids = videosDe(l).filter((v) => v.id !== b.id);
  const r = b.estilo?.revelar;
  const [t, setT] = useState(r ? aMinutos(r.seg) : "");
  if (!vids.length) return null;
  return <details className="lpe-mas" open={!!r}>
    <summary>⏱ Aparecer con el vídeo</summary>
    <label className="lpe-check"><input type="checkbox" checked={!!r} onChange={(e) => on({ ...b.estilo, revelar: e.target.checked ? { video: vids[0].id, seg: deMinutos(t) ?? 60 } : undefined })} /> Esconderlo hasta un punto del vídeo</label>
    {r && <>
      {vids.length > 1 && <Campo t="Vídeo"><select value={r.video} onChange={(e) => on({ ...b.estilo, revelar: { ...r, video: e.target.value } })}>
        {vids.map((v, i) => <option key={v.id} value={v.id}>Vídeo {i + 1} · {v.seccion}</option>)}
      </select></Campo>}
      <Campo t="Aparece en el minuto" ayuda="Por ejemplo 12:30. Si ya lo vio en otra visita, le sale directamente.">
        <input value={t} placeholder="12:30" onChange={(e) => { setT(e.target.value); const s = deMinutos(e.target.value); if (s != null) on({ ...b.estilo, revelar: { ...r, seg: s } }); }} />
      </Campo>
      {!videoMedible(vids.find((v) => v.id === r.video)?.url ?? "") && <small className="lpe-error">Solo funciona con grabaciones de pantalla y vídeos de YouTube, Vimeo o .mp4.</small>}
    </>}
  </details>;
}

/** Eventos del píxel de Meta en puntos del vídeo (por ejemplo, «ViewContent» al ver el 50 %). */
export function PropsHitos({ b, on }: { b: Extract<Bloque, { tipo: "video" }>; on: (h: Hito[]) => void }) {
  const hs = b.hitos ?? [];
  return <details className="lpe-mas" open={!!hs.length}>
    <summary>⚡ Al llegar a un punto</summary>
    <p className="frm-mut">Manda un evento al píxel de Meta cuando la persona llega a ese minuto (para crear públicos de quien vio el vídeo). Para mostrar un botón, elige el botón y usa «Aparecer con el vídeo».</p>
    {hs.map((h, i) => <div key={i} className="lpe-fila">
      <input style={{ maxWidth: 80 }} defaultValue={aMinutos(h.seg)} placeholder="5:00" onChange={(e) => { const s = deMinutos(e.target.value); if (s != null) on(hs.map((x, j) => (j === i ? { ...x, seg: s } : x))); }} />
      <select value={h.pixel} onChange={(e) => on(hs.map((x, j) => (j === i ? { ...x, pixel: e.target.value as EventoPixel } : x)))}>
        <option value="ViewContent">ViewContent</option><option value="Lead">Lead</option><option value="Schedule">Schedule</option><option value="CompleteRegistration">CompleteRegistration</option><option value="InitiateCheckout">InitiateCheckout</option>
      </select>
      <button type="button" className="frm-x" onClick={() => on(hs.filter((_, j) => j !== i))}>✕</button>
    </div>)}
    <button type="button" className="btn mini" onClick={() => on([...hs, { seg: 300, pixel: "ViewContent" }])}>+ Añadir punto</button>
  </details>;
}

/** Elegir una de las grabaciones de pantalla de la app para el bloque de vídeo (activa su enlace público, que es lo que ve la visita). */
function ElegirPantalla({ eid, url, on }: { eid: string; url: string; on: (u: string) => void }) {
  const [l, setL] = useState<PantallaFila[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [yoId, setYoId] = useState<string | null>(null);
  const abrir = async () => {
    setError(null);
    try {
      const [filas, u] = await Promise.all([leerPantallas(eid, { vista: "todas" }), supabase().auth.getUser()]);
      setYoId(u.data.user?.id ?? null);
      setL(filas.filter((p) => p.tipo !== "feedback" && p.estado !== "grabando" && (p.video?.partes ?? 0) > 0));
    } catch (e) { setError((e as Error).message); }
  };
  const actual = url.match(PANTALLA)?.[1];
  const elegir = async (id: string) => {
    const p = l?.find((x) => x.id === id);
    if (!p) return;
    setError(null);
    if (!p.publico) {
      if (p.user_id !== yoId) { setError("Esa grabación no tiene el enlace público activado: pídeselo a quien la grabó (botón «Copiar enlace»)."); return; }
      try { await guardarPantalla(p.id, { publico: true }); } catch (e) { setError((e as Error).message); return; }
    }
    on(`${window.location.origin}/v/${p.token}`);
  };
  if (!l) return <div style={{ marginBottom: 10 }}><button type="button" className="btn mini" onClick={abrir}>🎬 Elegir una grabación de pantalla</button>{error && <small className="lpe-error">{error}</small>}</div>;
  return (
    <Campo t="Grabación de pantalla" ayuda="Quien visite la página la verá aunque no tenga cuenta: se activa su enlace público">
      <select value={l.find((p) => p.token === actual)?.id ?? ""} onChange={(e) => void elegir(e.target.value)} autoFocus>
        <option value="">— Elige una grabación —</option>
        {l.map((p) => <option key={p.id} value={p.id}>{p.titulo}{p.duracion_s ? ` · ${duracionTxt(p.duracion_s)}` : ""}{p.publico ? "" : " (se activará su enlace)"}</option>)}
      </select>
      {!l.length && <small>Aún no hay grabaciones. Graba una con el botón «⏺ Grabar» del lateral.</small>}
      {error && <small className="lpe-error">{error}</small>}
    </Campo>
  );
}

/** Formulario o calendario de otra herramienta (p. ej. GHL: …/widget/form/<id>): se pega el enlace completo. */
function EnlaceFuera({ v, on }: { v: string; on: (slug: string) => void }) {
  const [t, setT] = useState(esDeFuera(v) ? v : "");
  return <Campo t="…o enlace de otra herramienta" ayuda="Por ejemplo el de un formulario de GHL (https://api.leadconnectorhq.com/widget/form/…)">
    <input value={t} placeholder="https://…" onChange={(e) => { setT(e.target.value); const x = e.target.value.trim(); if (esDeFuera(x)) on(x); else if (!x && esDeFuera(v)) on(""); }} />
  </Campo>;
}

/** Debajo del selector de formulario: crear uno de registro sin salir del editor, o abrir el elegido en Formularios para cambiarlo. */
function CrearOEditar({ slug, destinos, nuevoForm, nombre, on }: { slug: string; destinos: Destinos; nuevoForm?: NuevoForm; nombre: string; on: (slug: string) => void }) {
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actual = destinos.formularios.find((f) => f.slug === slug);
  const crear = async () => {
    if (!nuevoForm) return;
    setCreando(true); setError(null);
    try { on(await nuevoForm(nombre)); } catch (e) { setError((e as Error).message); }
    setCreando(false);
  };
  return <div className="lpe-fila" style={{ gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
    {nuevoForm && <button type="button" className="btn mini" disabled={creando} onClick={() => void crear()} title="Nombre, email y WhatsApp, ya publicado. Luego lo cambias en Formularios">{creando ? "Creando…" : "＋ Crear formulario de registro"}</button>}
    {actual && <a className="btn mini ghost" href={`/formularios/${actual.id}`} target="_blank" rel="noopener">✏️ Editar este formulario</a>}
    {error && <small className="lpe-error">{error}</small>}
  </div>;
}
