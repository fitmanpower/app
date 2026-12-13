"use client";
// Un embudo: resultados por edición (tabla métrica × edición), editor de métricas y ajustes (conexiones del embudo).
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "../../Contexto";
import { actualizarAuto, borrarEdicion, borrarEmbudo, crearEdicion, guardarEdicion, guardarEmbudo, leerEmbudo } from "../../embudos/datos";
import { generar, type Bloques, type Edicion, type Embudo, type Metrica } from "../../embudos/logica";
import { TablaEmbudo } from "./TablaEmbudo";
import { EditorMetricas } from "./EditorMetricas";
import { Constructor } from "./Constructor";
import { Asistente } from "./Asistente";
import { avisarEmbudos } from "../../componentes/Lateral";
import { supabase } from "@/lib/supabase";

type Ver = "resultados" | "metricas" | "ajustes";
const TXT: Record<Ver, string> = { resultados: "Resultados", metricas: "Pasos y métricas", ajustes: "Ajustes" };

export function VistaEmbudo({ id }: { id: string }) {
  const { editor, aviso, sesion } = useMarketing();
  const router = useRouter();
  const qs = useSearchParams();
  const [ver, setVer] = useState<Ver>((qs.get("ver") as Ver) || "resultados");
  const [emb, setEmb] = useState<Embudo | null>(null);
  const [eds, setEds] = useState<Edicion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [avanzado, setAvanzado] = useState(false);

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
    const deBloques = generar(emb.cfg?.bloques ?? {}).map((m) => m.k);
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

  return (
    <>
      <p className="meta"><Link href="/marketing/embudos">← Embudos</Link></p>
      <div className="bar">
        <h1>{emb.nombre}</h1>
        <span className="sp" />
        <div className="seg" role="group" aria-label="Vista">
          {(["resultados", "metricas", "ajustes"] as Ver[]).map((v) => (
            <button key={v} type="button" aria-pressed={ver === v} onClick={() => setVer(v)}>{TXT[v]}</button>
          ))}
        </div>
      </div>
      {emb.descripcion && <p className="sub">{emb.descripcion}</p>}

      {ver === "resultados" && (
        <TablaEmbudo emb={emb} eds={eds} editor={editor} onCambiar={cambiarEdicion} onNueva={nuevaEdicion} onBorrar={quitarEdicion} onRefrescar={refrescar}
          irAMetricas={() => setVer("metricas")}
          onVistas={async (vistas) => {
            const cfg = { ...emb.cfg, vistas };
            setEmb({ ...emb, cfg });
            try { await guardarEmbudo(emb.id, { cfg }); } catch (e) { aviso("No se pudo guardar la vista: " + (e as Error).message); }
          }} />
      )}
      {ver === "metricas" && (avanzado ? (
        <>
          <p className="note" style={{ margin: "0 0 10px" }}>Modo avanzado: fórmulas y orden a mano. Si luego cambias los pasos en el modo sencillo, las métricas de los pasos vuelven a su forma original (los datos extra y los objetivos se mantienen).
            {" "}<button className="btn ghost" type="button" onClick={() => setAvanzado(false)}>← Volver al modo sencillo</button></p>
          <EditorMetricas inicial={emb.metricas} editor={editor} onGuardar={guardarMetricas} />
        </>
      ) : (
        <>
        <Asistente emb={emb} editor={editor} onAplicar={guardarMetricas} />
        <Constructor key={JSON.stringify(emb.cfg?.bloques ?? {}) + emb.metricas.length} bloques={emb.cfg?.bloques ?? {}} metricas={emb.metricas} editor={editor} onGuardar={guardarPasos} onAvanzado={() => setAvanzado(true)}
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
    cuenta: emb.cfg?.meta?.cuenta ?? "", filtro: emb.cfg?.meta?.filtro ?? "",
  });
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

      <Contador emb={emb} />

      {editor && (
        <div className="bar">
          <button className="btn primary" type="button" onClick={() => onGuardar({
            nombre: f.nombre.trim() || emb.nombre, descripcion: f.descripcion.trim(), edicion_nombre: f.edicion_nombre.trim() || "Edición",
            fecha_clave_nombre: f.fecha_clave_nombre.trim() || "Fecha clave",
            cfg: { ...emb.cfg, meta: { cuenta: f.cuenta.trim(), filtro: f.filtro.trim() } },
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

/** Código de una línea para la página del embudo (GHL u otra) que cuenta visitas y registros en la app. */
const fragmento = (embudo: string, tipo: "visita" | "registro") =>
  `<script>(function(){try{var k="fmp_v",v=localStorage.getItem(k);if(!v){v=Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem(k,v)}` +
  `navigator.sendBeacon("${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-contador",JSON.stringify({e:"${embudo}",t:"${tipo}",v:v,u:location.href}))}catch(e){}})()</script>`;

function Contador({ emb }: { emb: Embudo }) {
  const [hoy, setHoy] = useState<{ visita: number; registro: number } | null>(null);
  const [copiado, setCopiado] = useState("");
  useEffect(() => {
    let vivo = true;
    const dia = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
    Promise.all((["visita", "registro"] as const).map((t) =>
      supabase().from("mkt_pagina_eventos").select("id", { count: "exact", head: true }).eq("embudo_id", emb.id).eq("tipo", t).eq("dia", dia).then((r) => r.count ?? 0),
    )).then(([visita, registro]) => { if (vivo) setHoy({ visita, registro }); });
    return () => { vivo = false; };
  }, [emb.id]);
  const copiar = async (t: "visita" | "registro") => {
    await navigator.clipboard.writeText(fragmento(emb.id, t));
    setCopiado(t); setTimeout(() => setCopiado(""), 2000);
  };
  return (
    <>
      <h2>Contador de la página</h2>
      <p className="meta">Cuenta las visitas y los registros de tu página (por ejemplo, la del webinar en GoHighLevel) directamente en la app. Una vez por persona y día, sin datos personales.</p>
      <ol className="meta" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
        <li>En GHL abre el embudo → la página de <b>registro</b> → Ajustes → <b>Tracking code</b> → «Header» y pega el código 1.</li>
        <li>Haz lo mismo en la página de <b>gracias</b> (la que sale después de registrarse) con el código 2.</li>
        <li>Guarda y publica. Las cifras entran solas en las ediciones cuya captación empiece después de pegarlo.</li>
      </ol>
      <div className="bar">
        <button className="btn" type="button" onClick={() => copiar("visita")}>{copiado === "visita" ? "✓ Copiado" : "📋 Copiar código 1 (página de registro)"}</button>
        <button className="btn" type="button" onClick={() => copiar("registro")}>{copiado === "registro" ? "✓ Copiado" : "📋 Copiar código 2 (página de gracias)"}</button>
      </div>
      {hoy && <p className="meta">Hoy: {hoy.visita} visitas · {hoy.registro} registros{hoy.visita + hoy.registro === 0 ? " (aún no ha llegado nada: ¿está pegado el código?)" : ""}</p>}
    </>
  );
}
