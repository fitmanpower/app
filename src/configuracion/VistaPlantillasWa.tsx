"use client";
// Configuración › Plantillas de WhatsApp: las de la cuenta que paga los mensajes del número de la API, con su estado en Meta, y crear nuevas.
// Las que llevan foto, vídeo o PDF arriba necesitan su archivo guardado aquí: WhatsApp lo pide en cada envío.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { leerOficiales, type NumeroOficial } from "@/crm/datos";
import { useMarketing } from "@/marketing/Contexto";
import { EditorPlantillaWa, VistaPrevia } from "./EditorPlantillaWa";
import { ARCHIVOS, errorArchivo, ESTADOS, IDIOMAS, motivoRechazo, nombreMeta, type NuevaPlantilla, type PlantillaCuenta } from "./plantillas-wa";
import "./plantillas-wa.css";

async function pedir<T>(accion: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().functions.invoke(`mkt-wa-oficial?accion=${accion}`, { body });
  if (error) throw new Error((await (error as { context?: Response }).context?.json?.().catch(() => null))?.error ?? error.message);
  return data as T;
}
/** Sube el archivo al almacén privado y devuelve dónde ha quedado. */
async function subir(empresa: string, f: File): Promise<{ ruta: string; nombre: string }> {
  const { ruta, token } = await pedir<{ ruta: string; token: string }>("plantilla_subida", { empresa, nombre: f.name });
  const { error } = await supabase().storage.from("mkt-wa").uploadToSignedUrl(ruta, token, f, { contentType: f.type });
  if (error) throw new Error("No se ha podido subir el archivo: " + error.message);
  return { ruta, nombre: f.name };
}
const GRUPOS = [
  { k: "", t: "Todas", de: () => true },
  { k: "ok", t: "Aprobadas", de: (e: string) => e === "APPROVED" },
  { k: "rev", t: "En revisión", de: (e: string) => ["PENDING", "IN_APPEAL"].includes(e) },
  { k: "mal", t: "Con problemas", de: (e: string) => !["APPROVED", "PENDING", "IN_APPEAL"].includes(e) },
];
const CATEGORIAS: Record<string, string> = { MARKETING: "Marketing", UTILITY: "Utilidad", AUTHENTICATION: "Código de acceso" };
const VACIA: NuevaPlantilla = { nombre: "", idioma: "es", categoria: "MARKETING", titulo: "", media: null, cuerpo: "", ejemplos: {}, pie: "", botones: [] };
type Edicion = { base: NuevaPlantilla; archivo: { ruta: string; nombre: string; url: string | null } | null };

export function VistaPlantillasWa() {
  const { sesion, admin, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [numeros, setNumeros] = useState<NumeroOficial[] | null>(null);
  const [numero, setNumero] = useState("");
  const [lista, setLista] = useState<PlantillaCuenta[] | null>(null);
  const [error, setError] = useState("");
  const [leyendo, setLeyendo] = useState(false);
  const [grupo, setGrupo] = useState("");
  const [edicion, setEdicion] = useState<Edicion | null>(null);

  const leer = useCallback(async (n: string) => {
    setLeyendo(true);
    try { const r = await pedir<{ plantillas: PlantillaCuenta[] }>("plantillas_cuenta", { empresa: eid, numero: n }); setLista(r.plantillas); setError(""); }
    catch (e) { setError((e as Error).message); }
    setLeyendo(false);
  }, [eid]);
  useEffect(() => {
    if (!admin) return;
    let vivo = true;
    leerOficiales(eid).then((l) => { if (!vivo) return; setNumeros(l); if (l[0]) { setNumero(l[0].numero); void leer(l[0].numero); } }, (e) => vivo && setError((e as Error).message));
    return () => { vivo = false; };
  }, [admin, eid, leer]);

  if (!admin) return <div className="empty">Solo un administrador puede ver y crear las plantillas de WhatsApp.</div>;
  if (numeros && !numeros.length) return <div className="empty">Las plantillas son de los números conectados por la API oficial, y todavía no hay ninguno. Se conecta en <Link href="/configuracion/conexiones?h=whatsapp">Conexiones › WhatsApp</Link>.</div>;
  if (edicion) return (
    <EditorPlantillaWa inicial={edicion.base} guardado={edicion.archivo} usados={(lista ?? []).map((p) => `${p.nombre}|${p.idioma}`)} cerrar={() => setEdicion(null)}
      enviar={async (p, archivo) => {
        const a = archivo instanceof File ? await subir(eid, archivo) : archivo;
        const r = await pedir<{ estado: string }>("plantilla_crear", { empresa: eid, numero, plantilla: { ...p, archivo: a && { ruta: a.ruta, nombre: a.nombre } } });
        setEdicion(null); setGrupo("");
        aviso(r.estado === "APPROVED" ? "Plantilla creada y aprobada" : r.estado === "REJECTED" ? "Meta la ha rechazado: mira el motivo en la lista" : "Enviada a revisión de Meta");
        await leer(numero);
      }} />
  );
  const n = numeros?.find((x) => x.numero === numero);
  const de = GRUPOS.find((g) => g.k === grupo)!, ver = (lista ?? []).filter((p) => de.de(p.estado));
  const duplicar = (p: PlantillaCuenta) => {
    let nombre = nombreMeta(p.nombre).replace(/_?\d*$/, "") || "plantilla", i = 2;
    while (lista?.some((x) => x.nombre === `${nombre}_${i}`)) i++;
    nombre = `${nombre}_${i}`;
    setEdicion({ base: { nombre, idioma: IDIOMAS[p.idioma] ? p.idioma : "es", categoria: p.categoria === "UTILITY" ? "UTILITY" : "MARKETING", titulo: p.titulo, media: p.media, cuerpo: p.cuerpo, ejemplos: p.ejemplos, pie: p.pie, botones: p.botones.filter((b) => b.tipo !== "otro") }, archivo: p.archivo });
  };
  return (
    <div className="pwa">
      <div className="pwa-cab">
        <div><h1>Plantillas de WhatsApp</h1><p className="meta">Es lo único que se puede enviar a quien no ha escrito en las últimas 24 horas. Meta las revisa antes.</p></div>
        <button type="button" className="btn" disabled={leyendo || !numero} onClick={() => void leer(numero)}>{leyendo && lista ? "Actualizando…" : "Actualizar"}</button>
        <button type="button" className="btn primary" disabled={!numero} onClick={() => setEdicion({ base: VACIA, archivo: null })}>+ Nueva plantilla</button>
      </div>
      {numeros && numeros.length > 1
        ? <label className="pwa-numero">Número <select value={numero} onChange={(e) => { setNumero(e.target.value); setLista(null); void leer(e.target.value); }}>{numeros.map((x) => <option key={x.numero} value={x.numero}>{x.nombre || x.telefono}</option>)}</select></label>
        : n && <p className="meta pwa-numero">Del número {n.nombre} {n.telefono ? `(${n.telefono})` : ""}</p>}
      {error && <p className="con-mal" role="alert">No se pudieron leer las plantillas: {error}</p>}
      {!lista ? !error && <div className="empty">Leyendo las plantillas de Meta…</div> : <>
        <div className="pwa-filtros" role="group" aria-label="Estado">{GRUPOS.map((g) => <button key={g.k} type="button" aria-pressed={g.k === grupo} onClick={() => setGrupo(g.k)}>{g.t} <span>{lista.filter((p) => g.de(p.estado)).length}</span></button>)}</div>
        {ver.map((p) => <Fila key={`${p.nombre}|${p.idioma}`} p={p} duplicar={() => duplicar(p)} poner={async (f) => {
          const a = f instanceof File ? await subir(eid, f) : f;
          await pedir("plantilla_archivo", { empresa: eid, numero, nombre: p.nombre, idioma: p.idioma, archivo: a });
          aviso("Archivo guardado");
          await leer(numero);
        }} />)}
        {!ver.length && <p className="empty">{lista.length ? "Ninguna en este estado." : "Todavía no hay ninguna plantilla."}</p>}
      </>}
    </div>
  );
}

function Fila({ p, duplicar, poner }: { p: PlantillaCuenta; duplicar: () => void; poner: (f: File | { de_meta: true; nombre: string }) => Promise<void> }) {
  const [abierta, setAbierta] = useState(false);
  const [msg, setMsg] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [nombre, setNombre] = useState("");
  const entrada = useRef<HTMLInputElement>(null);
  const e = ESTADOS[p.estado] ?? { t: p.estado, c: "" as const, d: "" }, falta = !!p.media && !p.archivo, a = p.media ? ARCHIVOS[p.media] : null;
  const elegir = async (f?: File) => {
    if (!f || !p.media) return;
    const mal = errorArchivo(p.media, f.type, f.size);
    if (mal) { setMsg(mal); return; }
    await guardar(f);
  };
  const guardar = async (f: Parameters<typeof poner>[0]) => {
    setMsg(""); setSubiendo(true);
    try { await poner(f); } catch (x) { setMsg((x as Error).message); }
    setSubiendo(false);
  };
  return (
    <article className="pwa-p">
      <button type="button" className="pwa-fila" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
        <span className="pwa-txt"><b>{p.nombre}</b><small>{p.cuerpo}</small></span>
        {falta && <span className="pill warn">{p.media === "image" ? "Falta la foto" : p.media === "video" ? "Falta el vídeo" : "Falta el PDF"}</span>}
        <span className={`pill ${e.c}`}>{e.t}</span>
        <span className="pwa-flecha" aria-hidden>{abierta ? "▴" : "▾"}</span>
      </button>
      {abierta && <div className="pwa-det">
        <VistaPrevia p={p} url={p.archivo?.url ?? null} nombre={p.archivo?.nombre} />
        <div className="pwa-info">
          {p.estado === "REJECTED" ? <p className="pwa-nota mal"><b>Por qué la han rechazado.</b> {motivoRechazo(p.motivo)} Corrígela con «Duplicar y cambiar».</p> : e.d && <p className="pwa-nota">{e.d}</p>}
          {p.calidad === "RED" && <p className="pwa-nota mal">Calidad baja: mucha gente la bloquea o la denuncia. Si sigue así, Meta la pausará.</p>}
          {p.calidad === "YELLOW" && <p className="pwa-nota">Calidad media: algunas personas la bloquean o la denuncian.</p>}
          <dl><dt>Tipo</dt><dd>{CATEGORIAS[p.categoria] ?? p.categoria}</dd><dt>Idioma</dt><dd>{IDIOMAS[p.idioma] ?? p.idioma}</dd>
            {p.media && <><dt>{a!.t}</dt><dd>{p.archivo ? p.archivo.nombre : "Sin subir. Hasta que lo subas no se puede enviar desde la app."}</dd></>}</dl>
          {p.no_vale && !falta && <p className="pwa-nota">No se puede enviar desde la app: {p.no_vale}.</p>}
          {msg && <p className="con-mal" role="alert">{msg}</p>}
          {falta && <div className="pwa-meta"><span>Si Meta ya tiene el archivo (como en las copiadas de Funnelchat), no hace falta que lo subas.</span>
            {p.media === "document" && <input aria-label="Nombre del PDF" value={nombre} maxLength={100} placeholder="Nombre que verá quien lo reciba" onChange={(x) => setNombre(x.target.value)} />}
            <button type="button" className="btn" disabled={subiendo || (p.media === "document" && !nombre.trim())} onClick={() => void guardar({ de_meta: true, nombre: nombre.trim() || p.nombre })}>Traer el de Meta</button></div>}
          <div className="pwa-acc">
            {a && <><button type="button" className={"btn" + (falta ? " primary" : "")} disabled={subiendo} onClick={() => entrada.current?.click()}>{subiendo ? "Subiendo…" : p.archivo ? "Cambiar el archivo" : `Subir ${a.t === "Foto" ? "la foto" : a.t === "PDF" ? "el PDF" : "el vídeo"}`}</button>
              <input ref={entrada} type="file" hidden accept={a.mimes.join(",")} aria-label={`Archivo de ${p.nombre}`} onChange={(x) => { void elegir(x.target.files?.[0]); x.target.value = ""; }} /></>}
            <button type="button" className="btn" onClick={duplicar}>Duplicar y cambiar</button>
          </div>
        </div>
      </div>}
    </article>
  );
}
