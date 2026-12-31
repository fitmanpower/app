"use client";
// Mensajes al entrar en un grupo: uno al entrar, qué se le manda si contesta y cómo se le repesca si no contesta.
// Es una regla más de la campaña (accion «flujo»). Lo ejecuta mkt-comunidades por la API oficial de WhatsApp.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerOficiales, leerPlantillas, type NumeroOficial, type PlantillaWa } from "@/crm/datos";
import { VarsCampana } from "./VarsCampana";
import { leerFlujos, num, probarFlujo, subirArchivo, subirNotaDeVoz, type Campana, type MensajeFlujo, type Regla, type ResumenFlujo } from "./datos";
import { Modal, type Datos } from "./VistaComunidades";

const plantilla = (x: Partial<MensajeFlujo> = {}): MensajeFlujo => ({ id: crypto.randomUUID(), tipo: "plantilla", plantilla: "", idioma: "es", valores: [], ...x });
const texto = (x: Partial<MensajeFlujo> = {}): MensajeFlujo => ({ id: crypto.randomUUID(), tipo: "texto", texto: "", espera_min: 0, ...x });
/** Punto de partida: bienvenida, una pregunta a quien contesta y una repesca a las 4 h. Empieza apagada. */
export const flujoNuevo = (): Regla => ({
  id: crypto.randomUUID(), cuando: "entra", accion: "flujo", activa: false, numero: "", espera_min: 1, tope_dia: 500, horario: true, sin_nombre: "😊",
  bienvenida: plantilla(), respuesta: [texto()], repesca: [plantilla({ horas: 4 })],
});
const horas = (h?: number) => ((h ?? 4) % 24 === 0 ? `${(h ?? 4) / 24} d` : `${h ?? 4} h`);
export function resumenFlujo(r: Regla) {
  const res = r.respuesta?.length ?? 0, rep = r.repesca ?? [];
  return [`Le mandamos «${r.bienvenida?.plantilla || "…"}»`, res ? `si contesta, ${res === 1 ? "1 mensaje" : `${res} mensajes`}` : "", rep.length ? `si no, repesca a las ${rep.map((m) => horas(m.horas)).join(" y ")}` : ""].filter(Boolean).join(" · ");
}

export function ResultadosFlujo({ cid, regla }: { cid: string; regla: string }) {
  const [r, setR] = useState<ResumenFlujo | null>(null);
  useEffect(() => {
    const leer = () => { leerFlujos(cid).then((x) => setR(x[regla] ?? null), () => {}); };
    leer();
    const t = setInterval(leer, 30000);
    return () => clearInterval(t);
  }, [cid, regla]);
  if (!r) return null;
  return <small>{num(r.escritos)} con mensaje · {num(r.respondieron)} han contestado{r.escritos ? ` (${Math.round((r.respondieron / r.escritos) * 100)} %)` : ""} · {num(r.esperando)} en marcha{r.fallidos ? <span className="com-r"> · {num(r.fallidos)} sin salir: {r.fallo}</span> : null}</small>;
}

const MEDIA = {
  video: { t: "Vídeo", acepta: "video/mp4", vale: (m: string) => m === "video/mp4", mb: 16, pide: "un vídeo MP4" },
  image: { t: "Foto", acepta: "image/jpeg,image/png", vale: (m: string) => /^image\/(jpeg|png)$/.test(m), mb: 5, pide: "una foto JPG o PNG" },
  document: { t: "PDF", acepta: "application/pdf", vale: (m: string) => m === "application/pdf", mb: 100, pide: "un PDF" },
} as const;
const deMime = (m: string) => (m.startsWith("audio/") ? null : (Object.keys(MEDIA) as (keyof typeof MEDIA)[]).find((k) => MEDIA[k].vale(m)));

/** Archivo ya guardado con la plantilla (Plantillas de WhatsApp): mkt-wa-oficial lo pone solo si aquí no se sube otro. */
const guardadoDe = (p?: PlantillaWa) => (p as { archivo?: { nombre: string } | null } | undefined)?.archivo ?? null;

/** Elegir y subir el archivo de un mensaje. tipo = el que pide la plantilla; sin él vale vídeo, foto, PDF o audio. */
function Archivo({ m, tipo, onCambio }: { m: MensajeFlujo; tipo?: keyof typeof MEDIA; onCambio: (x: Partial<MensajeFlujo>) => void }) {
  const { sesion, aviso } = useMarketing();
  const [subiendo, setSubiendo] = useState(false);
  const elegir = async (f?: File) => {
    if (!f) return;
    const audio = !tipo && f.type.startsWith("audio/"), k = tipo ?? deMime(f.type);
    if (!audio && (!k || !MEDIA[k].vale(f.type))) return aviso(tipo ? `Esta plantilla lleva ${MEDIA[tipo].pide}` : "Vale un vídeo MP4, una foto JPG o PNG, un PDF o un audio");
    const mb = audio ? 100 : MEDIA[k!].mb;
    if (f.size > mb * 1024 * 1024) return aviso(`WhatsApp admite como mucho ${mb} MB y este archivo pesa ${Math.ceil(f.size / 1048576)} MB. Comprímelo y vuelve a subirlo`);
    setSubiendo(true);
    try {
      const ruta = audio ? await subirNotaDeVoz(sesion.empresaId, f, f.name) : await subirArchivo(sesion.empresaId, f, f.name);
      onCambio({ ruta, mime: audio ? "audio/ogg" : f.type, archivo: f.name });
    } catch (e) { aviso((e as Error).message); }
    setSubiendo(false);
  };
  if (m.ruta) return <div className="com-fila"><span className="sis-chip">📎 {m.archivo || "Archivo"}</span><button type="button" className="btn mini ghost" onClick={() => onCambio({ ruta: null, mime: null, archivo: null })}>Quitar</button></div>;
  return <label>{tipo ? `${MEDIA[tipo].t} de la plantilla (hasta ${MEDIA[tipo].mb} MB)` : "Archivo (opcional): vídeo, foto, PDF o nota de voz"}
    <input type="file" disabled={subiendo} accept={tipo ? MEDIA[tipo].acepta : "video/mp4,image/jpeg,image/png,application/pdf,audio/*"} onChange={(e) => void elegir(e.target.files?.[0])} />
    {subiendo && <small className="sis-mut">Subiendo…</small>}</label>;
}

function EdPlantilla({ m, lista, onCambio }: { m: MensajeFlujo; lista: PlantillaWa[] | null; onCambio: (x: Partial<MensajeFlujo>) => void }) {
  const clave = (x: { nombre: string; idioma: string }) => `${x.nombre}|${x.idioma}`;
  const sel = m.plantilla ? `${m.plantilla}|${m.idioma ?? "es"}` : "", p = lista?.find((x) => clave(x) === sel);
  const vista = p?.cuerpo.replace(/\{\{\s*(\w+)\s*\}\}/g, (t, k) => m.valores?.[p.variables.indexOf(k)]?.trim() || t);
  return <>
    <label>Plantilla aprobada
      <select value={sel} disabled={!lista} onChange={(e) => {
        const x = lista?.find((y) => clave(y) === e.target.value);
        onCambio({ plantilla: x?.nombre ?? "", idioma: x?.idioma ?? "es", valores: (x?.variables ?? []).map((v, i) => (v === "nombre" || (i === 0 && /^\d+$/.test(v)) ? "{nombre}" : "")), ruta: null, mime: null, archivo: null });
      }}>
        <option value="">{lista ? "Elige una…" : "Elige antes el número"}</option>
        {sel && lista && !p && <option value={sel}>{m.plantilla} (ya no está aprobada)</option>}
        {!lista && sel && <option value={sel}>{m.plantilla}</option>}
        {lista?.map((x) => <option key={clave(x)} value={clave(x)} disabled={!!x.no_vale && !x.media}>{x.nombre}{x.media ? ` · con ${MEDIA[x.media].t.toLowerCase()}` : ""}{x.no_vale && !x.media ? `: ${x.no_vale}` : ""}</option>)}
      </select></label>
    {p?.variables.map((v, i) => <label key={v}>Hueco {`{{${v}}}`}<input type="text" value={m.valores?.[i] ?? ""} placeholder="{nombre}" onChange={(e) => onCambio({ valores: p.variables.map((_, j) => (j === i ? e.target.value : m.valores?.[j] ?? "")) })} /></label>)}
    {p?.media && guardadoDe(p) && !m.ruta && <small className="sis-mut">📎 Se manda el archivo guardado con la plantilla: {guardadoDe(p)!.nombre}. Si subes otro aquí, va ese.</small>}
    {p?.media && <Archivo m={m} tipo={p.media} onCambio={onCambio} />}
    {p && <div className="com-burbuja">{[p.cabecera, vista, p.pie].filter(Boolean).join("\n\n")}</div>}
  </>;
}

export function EditorFlujo({ d, c, r: inicial, otroPrivado, onCerrar, onGuardar }: { d: Datos; c: Campana; r: Regla; otroPrivado: boolean; onCerrar: () => void; onGuardar: (r: Regla) => Promise<boolean> }) {
  const { sesion, aviso } = useMarketing();
  const [r, setR] = useState<Regla>(inicial);
  const [guardado, setGuardado] = useState(inicial);
  const [nums, setNums] = useState<NumeroOficial[] | null>(null);
  const [plant, setPlant] = useState<{ numero: string; lista: PlantillaWa[] | null; error: string }>({ numero: "", lista: null, error: "" });
  const [tel, setTel] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { leerOficiales(sesion.empresaId).then(setNums, () => setNums([])); }, [sesion.empresaId]);
  useEffect(() => {
    if (!r.numero) return;
    let vivo = true;
    const numero = r.numero;
    leerPlantillas(sesion.empresaId, numero).then((lista) => vivo && setPlant({ numero, lista, error: "" }), (e) => vivo && setPlant({ numero, lista: null, error: (e as Error).message }));
    return () => { vivo = false; };
  }, [sesion.empresaId, r.numero]);
  const lista = plant.numero === r.numero ? plant.lista : null;
  const set = (x: Partial<Regla>) => setR((v) => ({ ...v, ...x }));
  const cambiar = (k: "respuesta" | "repesca", id: string, x: Partial<MensajeFlujo>) => setR((v) => ({ ...v, [k]: (v[k] ?? []).map((m) => (m.id === id ? { ...m, ...x } : m)) }));
  const quitar = (k: "respuesta" | "repesca", id: string) => setR((v) => ({ ...v, [k]: (v[k] ?? []).filter((m) => m.id !== id) }));

  const falta = (): string | null => {
    if (!r.numero) return "Elige el número oficial desde el que se escribe";
    const deP = (m: MensajeFlujo | undefined, donde: string) => {
      if (!m?.plantilla) return `Elige la plantilla de ${donde}`;
      const p = lista?.find((x) => x.nombre === m.plantilla && x.idioma === m.idioma);
      if (lista && !p) return `La plantilla de ${donde} ya no está aprobada: elige otra`;
      if (p?.variables.some((_, i) => !m.valores?.[i]?.trim())) return `Rellena los huecos de la plantilla de ${donde}`;
      if (p?.media && !m.ruta && !guardadoDe(p)) return `Sube ${MEDIA[p.media].pide} para la plantilla de ${donde}`;
      return null;
    };
    const e = deP(r.bienvenida, "la bienvenida");
    if (e) return e;
    for (const [i, m] of (r.respuesta ?? []).entries()) {
      if (!m.texto?.trim() && !m.ruta) return `Escribe el mensaje ${i + 1} de «Si contesta» o quítalo`;
      if (m.mime?.startsWith("audio/") && m.texto?.trim()) return "Una nota de voz no puede llevar texto: ponlo en otro mensaje";
    }
    for (const [i, m] of (r.repesca ?? []).entries()) { const x = deP(m, `la repesca ${i + 1}`); if (x) return x; }
    return null;
  };
  const guardar = async (activa: boolean) => {
    const f = activa ? falta() : null;
    if (f) return void aviso(f);
    setOcupado(true);
    const n = { ...r, activa };
    if (await onGuardar(n)) { setR(n); setGuardado(n); aviso(activa ? "Encendida: desde ahora se escribe a quien entre" : "Guardada, sin encender"); }
    setOcupado(false);
  };
  const probar = async () => {
    const f = falta(), t = tel.replace(/\D/g, "");
    if (f) return void aviso(f);
    if (t.length < 9) return void aviso("Escribe el teléfono");
    setOcupado(true);
    try {
      if (JSON.stringify(r) !== JSON.stringify(guardado)) { if (!(await onGuardar(r))) return setOcupado(false); setGuardado(r); }
      await probarFlujo(sesion.empresaId, c.id, r.id, t.length === 9 ? `34${t}` : t);
      aviso("Prueba en marcha: míralo en ese teléfono. Las repescas salen cada 2 minutos si no contestas");
    } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };

  return (
    <Modal titulo="Mensajes al entrar en el grupo" ancho onCerrar={onCerrar}>
      <VarsCampana d={d} c={c}>
        <div className="sis-ed com-flujo">
          {otroPrivado && <p className="com-nota">⚠ Esta campaña ya tiene otra automatización encendida que escribe al entrar. Deja solo una, o recibirán dos mensajes.</p>}
          <label>Se escribe desde
            <select value={r.numero ?? ""} onChange={(e) => set({ numero: e.target.value })}>
              <option value="">Elige el número oficial…</option>
              {nums?.map((n) => <option key={n.numero} value={n.numero}>{n.nombre || n.telefono}{n.telefono && n.nombre ? ` (${n.telefono})` : ""}{n.prueba ? " · en modo prueba" : ""}</option>)}
            </select>
            {nums && !nums.length && <small className="sis-mut">No hay ningún número de la API oficial conectado (Configuración › Conexiones › WhatsApp).</small>}
            {plant.numero === r.numero && plant.error && <small className="com-r">No se pudieron leer las plantillas: {plant.error}</small>}
          </label>

          <section className="com-paso">
            <h3>1. Al entrar</h3>
            {r.bienvenida && <EdPlantilla m={r.bienvenida} lista={lista} onCambio={(x) => setR((v) => ({ ...v, bienvenida: { ...v.bienvenida!, ...x } }))} />}
          </section>

          <section className="com-paso si">
            <h3>2. Si contesta</h3>
            {(r.respuesta ?? []).map((m, i) => (
              <div key={m.id} className="com-flujo-msg">
                <div className="com-fila"><b>Mensaje {i + 1}</b><span className="sp" /><button type="button" className="btn mini ghost" onClick={() => quitar("respuesta", m.id)}>Quitar</button></div>
                <label>Texto<textarea rows={3} value={m.texto ?? ""} onChange={(e) => cambiar("respuesta", m.id, { texto: e.target.value })} placeholder="¡Genial, {nombre}! Cuéntame, ¿qué es lo que más te cuesta ahora mismo?" /></label>
                <Archivo m={m} onCambio={(x) => cambiar("respuesta", m.id, x)} />
                <label className="com-corto">Minutos de espera<input type="number" min={0} max={1440} value={m.espera_min ?? 0} onChange={(e) => cambiar("respuesta", m.id, { espera_min: Math.max(0, Number(e.target.value) || 0) })} /></label>
              </div>
            ))}
            {(r.respuesta?.length ?? 0) < 4 && <button type="button" className="btn mini" onClick={() => set({ respuesta: [...(r.respuesta ?? []), texto()] })}>+ Añadir mensaje</button>}
            <small className="sis-mut">Después sigue tu equipo desde Conversaciones. Si alguien del equipo escribe antes, la automatización se para.</small>
          </section>

          <section className="com-paso no">
            <h3>3. Si no contesta</h3>
            {(r.repesca ?? []).map((m, i) => (
              <div key={m.id} className="com-flujo-msg">
                <div className="com-fila"><b>Repesca {i + 1}</b><span className="sp" /><button type="button" className="btn mini ghost" onClick={() => quitar("repesca", m.id)}>Quitar</button></div>
                <label className="com-corto">Horas sin contestar desde el mensaje anterior<input type="number" min={0.5} max={720} step={0.5} value={m.horas ?? 4} onChange={(e) => cambiar("repesca", m.id, { horas: Number(e.target.value) || 4 })} /></label>
                <EdPlantilla m={m} lista={lista} onCambio={(x) => cambiar("repesca", m.id, x)} />
              </div>
            ))}
            {(r.repesca?.length ?? 0) < 4 && <button type="button" className="btn mini" onClick={() => set({ repesca: [...(r.repesca ?? []), plantilla({ horas: r.repesca?.length ? 24 : 4 })] })}>+ Añadir repesca</button>}
            <label className="com-check"><input type="checkbox" checked={r.horario !== false} onChange={(e) => set({ horario: e.target.checked })} /> No repescar de noche (lo que toque entre las 21 y las 9 h sale a las 9 h)</label>
            <small className="sis-mut">Mientras no conteste, WhatsApp solo deja mandar plantillas aprobadas. A quien sale del grupo no se le repesca.</small>
          </section>

          <details className="com-destino"><summary>Más ajustes</summary>
            <div className="com-fila">
              <label>Minutos entre que entra y se le escribe<input type="number" min={0} max={1440} value={r.espera_min ?? 1} onChange={(e) => set({ espera_min: Math.max(0, Number(e.target.value) || 0) })} /></label>
              <label>Máximo de personas en 24 h<input type="number" min={1} max={2000} value={r.tope_dia ?? 500} onChange={(e) => set({ tope_dia: Math.min(2000, Math.max(1, Number(e.target.value) || 500)) })} /></label>
              <label>Si no sabemos su nombre, poner<input type="text" value={r.sin_nombre ?? ""} onChange={(e) => set({ sin_nombre: e.target.value })} /></label>
            </div>
          </details>

          <section className="com-paso">
            <h3>Probar en un teléfono</h3>
            <div className="com-fila"><input type="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="600 000 000" aria-label="Teléfono de prueba" />
              <button type="button" className="btn" disabled={ocupado} onClick={probar}>Mandar la prueba</button></div>
            <small className="sis-mut">Manda mensajes de verdad a ese teléfono, aunque esté apagada. Las repescas salen a los 2 minutos en vez de a sus horas.</small>
          </section>

          <div className="sis-pie"><span className="sp" />
            <button type="button" className="btn" disabled={ocupado} onClick={() => void guardar(false)}>{guardado.activa ? "Guardar y apagar" : "Guardar sin encender"}</button>
            <button type="button" className="btn primary" disabled={ocupado} onClick={() => void guardar(true)}>{guardado.activa ? "Guardar" : "Guardar y encender"}</button>
          </div>
        </div>
      </VarsCampana>
    </Modal>
  );
}
