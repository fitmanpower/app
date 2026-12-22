"use client";
// Un embudo: resultados por edición (tabla métrica × edición), editor de métricas y ajustes (conexiones del embudo).
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "../../Contexto";
import { actualizarAuto, borrarEdicion, borrarEmbudo, crearEdicion, guardarEdicion, guardarEmbudo, leerEmbudo } from "../../embudos/datos";
import { generar, metricasDe, type Bloques, type Edicion, type Embudo, type Metrica } from "../../embudos/logica";
import { TablaEmbudo } from "./TablaEmbudo";
import { EditorMetricas } from "./EditorMetricas";
import { Constructor } from "./Constructor";
import { Asistente } from "./Asistente";
import { PanelCuellos } from "./CuellosBotella";
import { Mapa } from "./Mapa";
import { Lanzamientos } from "./Lanzamientos";
import { aBloques, type Flujo } from "../../embudos/flujo";
import { metricasDeFlujo, metricasPiezas } from "../../embudos/piezas";
import { avisarEmbudos } from "../../componentes/Lateral";
import { supabase } from "@/lib/supabase";

type Ver = "mapa" | "recurrencia" | "resultados" | "cuellos" | "metricas" | "ajustes";
const TXT: Record<Ver, string> = { mapa: "🗺️ Mapa", recurrencia: "🔁 Recurrencia", resultados: "Resultados", cuellos: "🚦 Cuellos de botella", metricas: "Métricas", ajustes: "Ajustes" };

export function VistaEmbudo({ id }: { id: string }) {
  const { editor, aviso, sesion } = useMarketing();
  const router = useRouter();
  const qs = useSearchParams();
  const [ver, setVer] = useState<Ver>(() => { const v = qs.get("ver"); return v === "lanzamientos" ? "recurrencia" : (v as Ver) || "mapa"; });
  const [emb, setEmb] = useState<Embudo | null>(null);
  const [eds, setEds] = useState<Edicion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [avanzado, setAvanzado] = useState(false);
  const [edCuellos, setEdCuellos] = useState<string | null>(qs.get("ed"));
  /** Abre los cuellos de botella de una edición (desde la tabla o el selector) y lo deja en la dirección para compartirlo. */
  const verCuellos = useCallback((edId: string) => {
    setEdCuellos(edId); setVer("cuellos");
    router.replace(`/marketing/embudos/${id}?ver=cuellos&ed=${edId}`, { scroll: false });
  }, [router, id]);

  const cargar = useCallback(() => leerEmbudo(id).then((r) => {
    if (!r.embudo) { setError("Este embudo no existe o no tienes acceso."); return; }
    setEmb(r.embudo); setEds(r.ediciones);
  }, (e) => setError(String(e.message ?? e))), [id]);
  useEffect(() => { cargar(); }, [cargar]);

  if (error) return <div className="empty">{error} <Link href="/marketing/embudos">Volver</Link></div>;
  if (!emb || !eds) return <div className="empty">Cargando…</div>;

  const cambiarEdicion = async (edId: string, cambios: Partial<Edicion>) => {
    const antes = eds.find((e) => e.id === edId);
    setEds((l) => l!.map((e) => (e.id === edId ? { ...e, ...cambios } : e)));
    try { await guardarEdicion(edId, cambios); }
    catch (e) { if (antes) setEds((l) => l!.map((x) => (x.id === edId ? antes : x))); aviso("No se pudo guardar: " + (e as Error).message); }
  };
  const nuevaEdicion = async () => {
    try {
      const n = eds.length + 1;
      const ed = await crearEdicion({ embudo_id: emb.id, empresa_id: emb.empresa_id, nombre: `${emb.edicion_nombre} ${n}`, inicio: null, fin: null, fecha_clave: null });
      setEds([ed, ...eds]);
      return ed.id;
    } catch (e) { aviso("No se pudo crear: " + (e as Error).message); return null; }
  };
  const quitarEdicion = async (edId: string) => {
    try { await borrarEdicion(edId); setEds(eds.filter((e) => e.id !== edId)); aviso("Edición borrada"); }
    catch (e) { aviso("No se pudo borrar: " + (e as Error).message); }
  };
  const refrescar = async (edId?: string) => {
    try {
      await actualizarAuto(sesion.empresaId, edId);
      aviso("Pidiendo datos a las conexiones… se actualiza en unos segundos");
      setTimeout(cargar, 8000);
    } catch (e) { aviso("No se pudo actualizar: " + (e as Error).message); }
  };
  /** IA o edición a mano: lo que no sale de los pasos se guarda como «dato extra» y se recuerdan los pasos quitados. */
  const guardarMetricas = async (ms: Metrica[]) => {
    const deBloques = (emb.cfg?.flujo ? metricasPiezas(emb.cfg.flujo) : generar(emb.cfg?.bloques ?? {})).map((m) => m.k);
    const ks = new Set(ms.map((m) => m.k));
    const cfg = { ...emb.cfg, extra: ms.filter((m) => !deBloques.includes(m.k)), quitadas: deBloques.filter((k) => !ks.has(k)) };
    try { await guardarEmbudo(emb.id, { metricas: ms, cfg }); setEmb({ ...emb, metricas: ms, cfg }); aviso("Métricas guardadas"); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); throw e; }
  };
  const guardarPasos = async (b: Bloques, extra: Metrica[], ms: Metrica[]) => {
    const cfg = { ...emb.cfg, bloques: b, extra };
    try { await guardarEmbudo(emb.id, { metricas: ms, cfg }); setEmb({ ...emb, metricas: ms, cfg }); aviso("Guardado"); setVer("resultados"); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); }
  };

  /** Guarda el mapa: de él salen los pasos (y las métricas) y los filtros de Meta y del formulario de registro. */
  const guardarMapa = async (flujo: Flujo) => {
    const b = aBloques(flujo);
    // Las métricas salen de las piezas del mapa; lo que el usuario añadió a mano («datos extra») se conserva.
    const ms = metricasDeFlujo(flujo, emb.cfg?.extra ?? [], emb.metricas, emb.cfg?.quitadas);
    const ads = flujo.pasos.find((p) => p.tipo === "anuncios" && p.cfg.filtro);
    const cfg = { ...emb.cfg, flujo, bloques: b, meta: ads ? { ...emb.cfg?.meta, filtro: String(ads.cfg.filtro) } : emb.cfg?.meta };
    try { await guardarEmbudo(emb.id, { metricas: ms, cfg }); setEmb({ ...emb, metricas: ms, cfg }); aviso("Mapa guardado"); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); throw e; }
  };

  return (
    <>
      <p className="meta"><Link href="/marketing/embudos">← Embudos</Link></p>
      <div className="bar">
        <h1>{emb.nombre}</h1>
        <span className="sp" />
        <div className="seg" role="group" aria-label="Vista">
          {(["mapa", "recurrencia", "resultados", "cuellos", "metricas", "ajustes"] as Ver[]).map((v) => (
            <button key={v} type="button" aria-pressed={ver === v} onClick={() => setVer(v)}>{TXT[v]}</button>
          ))}
        </div>
      </div>
      {emb.descripcion && <p className="sub">{emb.descripcion}</p>}

      {ver === "mapa" && <Mapa emb={emb} eds={eds} editor={editor} onGuardar={guardarMapa} irATabla={() => setVer("resultados")} empezarEditando={qs.get("editar") === "1"} />}
      {ver === "recurrencia" && <Lanzamientos emb={emb} eds={eds} recargar={cargar} />}
      {ver === "resultados" && (
        <TablaEmbudo emb={emb} eds={eds} editor={editor} onCambiar={cambiarEdicion} onNueva={nuevaEdicion} onBorrar={quitarEdicion} onRefrescar={refrescar}
          irAMetricas={() => setVer("metricas")} onCuellos={verCuellos}
          onVistas={async (vistas) => {
            const cfg = { ...emb.cfg, vistas };
            setEmb({ ...emb, cfg });
            try { await guardarEmbudo(emb.id, { cfg }); } catch (e) { aviso("No se pudo guardar la vista: " + (e as Error).message); }
          }} />
      )}
      {ver === "cuellos" && <PanelCuellos emb={emb} eds={eds} edId={edCuellos} editor={editor} onElegir={verCuellos} />}
      {ver === "metricas" && (avanzado ? (
        <>
          <p className="note" style={{ margin: "0 0 10px" }}>Modo avanzado: fórmulas y orden a mano. Si luego cambias los pasos en el modo sencillo, las métricas de los pasos vuelven a su forma original (los datos extra y los objetivos se mantienen).
            {" "}<button className="btn ghost" type="button" onClick={() => setAvanzado(false)}>← Volver al modo sencillo</button></p>
          <EditorMetricas inicial={emb.metricas} editor={editor} onGuardar={guardarMetricas} />
        </>
      ) : (
        <>
        <Asistente emb={emb} editor={editor} onAplicar={guardarMetricas} />
        <Constructor key={JSON.stringify(emb.cfg?.bloques ?? {}) + emb.metricas.length} bloques={emb.cfg?.bloques ?? {}} flujo={emb.cfg?.flujo} metricas={emb.metricas} editor={editor} onGuardar={guardarPasos} onAvanzado={() => setAvanzado(true)} conMapa={!!emb.cfg?.flujo} irAMapa={() => setVer("mapa")}
          extra={emb.cfg?.extra ?? (emb.cfg?.bloques ? [] : emb.metricas)} quitadas={emb.cfg?.quitadas} />
        </>
      ))}
      {ver === "ajustes" && (
        <Ajustes emb={emb} editor={editor}
          onGuardar={async (c) => { try { await guardarEmbudo(emb.id, c); setEmb({ ...emb, ...c }); avisarEmbudos(); aviso("Guardado"); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); } }}
          onBorrar={async () => { try { await borrarEmbudo(emb.id); avisarEmbudos(); router.push("/marketing/embudos"); } catch (e) { aviso("No se pudo borrar: " + (e as Error).message); } }} />
      )}
    </>
  );
}

function Ajustes({ emb, editor, onGuardar, onBorrar }: { emb: Embudo; editor: boolean; onGuardar: (c: Partial<Embudo>) => Promise<void>; onBorrar: () => void }) {
  const [f, setF] = useState({
    nombre: emb.nombre, descripcion: emb.descripcion, edicion_nombre: emb.edicion_nombre, fecha_clave_nombre: emb.fecha_clave_nombre,
    cuenta: emb.cfg?.meta?.cuenta ?? "", filtro: emb.cfg?.meta?.filtro ?? "", form: emb.cfg?.ghl?.form ?? "",
  });
  const [forms, setForms] = useState<{ id: string; name: string }[] | null>(null);
  useEffect(() => {
    let vivo = true;
    supabase().from("mkt_conexiones").select("cfg,detalle").eq("empresa_id", emb.empresa_id).eq("herramienta", "ghl").maybeSingle()
      .then(({ data }) => { if (vivo) setForms(((data?.cfg as { formularios?: { id: string; name: string }[] } | null)?.formularios) ?? []); });
    return () => { vivo = false; };
  }, [emb.empresa_id]);
  const [borrar, setBorrar] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const usaMeta = emb.metricas.some((m) => m.origen === "auto" && m.fuente?.startsWith("meta."));
  return (
    <section style={{ maxWidth: 760 }}>
      <h2>Embudo</h2>
      <div className="formrow">
        <label style={{ flex: 1 }}>Nombre<input type="text" value={f.nombre} onChange={set("nombre")} disabled={!editor} /></label>
      </div>
      <div className="formrow">
        <label style={{ flex: 1 }}>Descripción<input type="text" value={f.descripcion} onChange={set("descripcion")} disabled={!editor} placeholder="Para qué sirve, a quién va…" /></label>
      </div>
      <div className="formrow">
        <label>Cada vuelta se llama<input type="text" value={f.edicion_nombre} onChange={set("edicion_nombre")} disabled={!editor} placeholder="Webinar, Mes, Reto…" /></label>
        <label>Fecha clave de cada vuelta<input type="text" value={f.fecha_clave_nombre} onChange={set("fecha_clave_nombre")} disabled={!editor} placeholder="Clase de ventas" /></label>
      </div>

      <h2>Meta Ads</h2>
      <p className="meta">
        {usaMeta ? "Las métricas automáticas de Meta se leen cada hora" : "Ninguna métrica de este embudo usa Meta Ads todavía (puedes elegirlo en Métricas → Automática)"}:
        suma de las campañas de esta cuenta cuyo nombre contiene el texto del filtro, entre el inicio y el fin de captación de cada edición.
      </p>
      <div className="formrow">
        <label>Cuenta publicitaria<input type="text" value={f.cuenta} onChange={set("cuenta")} disabled={!editor} placeholder="act_123456789" /></label>
        <label style={{ flex: 1 }}>El nombre de la campaña contiene<input type="text" value={f.filtro} onChange={set("filtro")} disabled={!editor} placeholder="WEBINAR (vacío = toda la cuenta)" /></label>
      </div>

      <h2>GoHighLevel</h2>
      <p className="meta">Los registros son los envíos de este formulario entre el inicio y el fin de captación de cada edición (se leen cada hora).</p>
      <div className="formrow">
        <label style={{ flex: 1 }}>Formulario de registro
          <select value={f.form} disabled={!editor} onChange={(e) => setF({ ...f, form: e.target.value })}>
            <option value="">{forms === null ? "Cargando…" : forms.length ? "Elige el formulario" : "Conecta GoHighLevel (con permiso de formularios) en Configuración › Conexiones"}</option>
            {(forms ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
      </div>

      <Contador emb={emb} />

      {editor && (
        <div className="bar">
          <button className="btn primary" type="button" onClick={() => onGuardar({
            nombre: f.nombre.trim() || emb.nombre, descripcion: f.descripcion.trim(), edicion_nombre: f.edicion_nombre.trim() || "Edición",
            fecha_clave_nombre: f.fecha_clave_nombre.trim() || "Fecha clave",
            cfg: { ...emb.cfg, meta: { cuenta: f.cuenta.trim(), filtro: f.filtro.trim() }, ghl: f.form ? { form: f.form } : undefined },
          })}>Guardar ajustes</button>
          <span className="sp" />
          <button className="btn" type="button" onClick={() => onGuardar({ archivado: !emb.archivado })}>{emb.archivado ? "Recuperar" : "Archivar"}</button>
          {!borrar ? <button className="btn danger" type="button" onClick={() => setBorrar(true)}>Borrar embudo</button>
            : <button className="btn danger" type="button" onClick={onBorrar}>Sí, borrar con todas sus ediciones</button>}
        </div>
      )}
    </section>
  );
}

/** Código único para todo el sitio/embudo (GHL lo pone en todas sus páginas): según la dirección de la página
 *  cuenta un registro (página de gracias), una visita (página de registro) o nada (el resto de páginas). */
const limpio = (t: string) => t.trim().toLowerCase().replace(/[^a-z0-9\-_/]/g, "");
const fragmento = (embudo: string, registro: string, gracias: string) =>
  `<script>(function(){try{var p=location.pathname.toLowerCase(),g=${JSON.stringify(limpio(gracias))},r=${JSON.stringify(limpio(registro))},t=g&&p.indexOf(g)>-1?"registro":(!r||p.indexOf(r)>-1?"visita":"");if(!t)return;` +
  `var k="fmp_v",v=localStorage.getItem(k);if(!v){v=Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem(k,v)}` +
  `navigator.sendBeacon("${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-contador",JSON.stringify({e:"${embudo}",t:t,v:v,u:location.href}))}catch(e){}})()</script>`;

function Contador({ emb }: { emb: Embudo }) {
  const [hoy, setHoy] = useState<{ visita: number; registro: number } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [registro, setRegistro] = useState("");
  const [gracias, setGracias] = useState("gracias");
  useEffect(() => {
    let vivo = true;
    const dia = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
    Promise.all((["visita", "registro"] as const).map((t) =>
      supabase().from("mkt_pagina_eventos").select("id", { count: "exact", head: true }).eq("embudo_id", emb.id).eq("tipo", t).eq("dia", dia).not("visitante", "like", "prueba%").then((r) => r.count ?? 0),
    )).then(([visita, registro]) => { if (vivo) setHoy({ visita, registro }); });
    return () => { vivo = false; };
  }, [emb.id]);
  const copiar = async () => {
    await navigator.clipboard.writeText(fragmento(emb.id, registro, gracias));
    setCopiado(true); setTimeout(() => setCopiado(false), 2000);
  };
  return (
    <>
      <h2>Contador de la página</h2>
      <p className="meta">Cuenta las visitas y los registros de tu página (por ejemplo, la del webinar en GoHighLevel) directamente en la app. Una vez por persona y día, sin datos personales.
        Es <b>un solo código para todo el sitio</b>: mira la dirección de cada página y decide si es la de registro, la de gracias o ninguna.</p>
      <div className="formrow">
        <label style={{ flex: 1 }}>La dirección de la página de registro contiene<input type="text" value={registro} onChange={(e) => setRegistro(e.target.value)} placeholder="p. ej. webinar-registro (vacío = cualquier otra página)" /></label>
        <label style={{ flex: 1 }}>La dirección de la página de gracias contiene<input type="text" value={gracias} onChange={(e) => setGracias(e.target.value)} placeholder="gracias" /></label>
      </div>
      <p className="meta">Copia la parte final de cada dirección (lo que va después de la barra «/»). Después pulsa copiar y pégalo en GHL › tu embudo › Settings › <b>Tracking code</b> › Head. Guarda y publica.</p>
      <div className="bar">
        <button className="btn primary" type="button" onClick={copiar} disabled={!gracias.trim()}>{copiado ? "✓ Copiado" : "📋 Copiar código"}</button>
      </div>
      {hoy && <p className="meta">Hoy: {hoy.visita} visitas · {hoy.registro} registros{hoy.visita + hoy.registro === 0 ? " (aún no ha llegado nada: ¿está pegado el código?)" : ""}</p>}
    </>
  );
}
