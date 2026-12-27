"use client";
// La evaluación inicial dentro de Formularios: qué pregunta, cómo la ve el cliente, quién la ha contestado y en qué onboardings se usa. No es un formulario propio (mkt_frm_*): sus respuestas van a la ficha del cliente y de ellas sale su menú.
import Link from "next/link";
import { useEffect, useState } from "react";
import { PARA_LA_LLAMADA, SECCIONES_EV, type PreguntaEv } from "@/clientes/nutri/cuestionario";
import { useMarketing } from "@/marketing/Contexto";
import { EvaluacionCliente } from "@/productos/onboarding/EvaluacionCliente";
import { leerEvaluaciones, type EvaluacionHecha } from "../evaluacionInicial";
import "@/productos/contratos/contratos.css";
import "@/productos/onboarding/onboarding.css";

const TIPO: Record<PreguntaEv["tipo"], string> = { text: "Texto corto", area: "Escrita", number: "Número", date: "Fecha", radio: "Elige una", check: "Elige varias", siNo: "Sí o no", comidas: "Número y horas", quitar: "Quita lo que no quiere" };
const TODAS = SECCIONES_EV.flatMap((s) => s.preguntas), texto = (id: string) => TODAS.find((q) => q.id === id)?.texto ?? "";
const fecha = (d: string) => new Date(d).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
const cuando = (q: PreguntaEv) => (q.contacto ? "Solo si no lo tenemos" : q.si ? (q.si.es !== undefined ? `Solo si en «${texto(q.si.id) || "peso"}» contesta «${q.si.es}»` : TODAS.some((x) => x.noDecir?.id === q.si!.id) ? "No sale a quien prefiere no hablar de su peso" : `No sale si contesta «${q.si.no}»`) : q.obligatoria ? "" : "Opcional");

export function VistaEvaluacion() {
  const { sesion } = useMarketing(), [d, setD] = useState<{ hechas: EvaluacionHecha[]; usos: { id: string; nombre: string; activo: boolean }[] } | null>(null), [error, setError] = useState<string | null>(null), [ver, setVer] = useState(0), [fin, setFin] = useState(false);
  useEffect(() => { let vivo = true; leerEvaluaciones(sesion.empresaId).then((x) => vivo && setD(x), (e) => vivo && setError((e as Error).message)); return () => { vivo = false; }; }, [sesion.empresaId]);
  return <>
    <p className="sub"><Link href="/formularios">‹ Formularios</Link></p>
    <div className="bar"><h1>🥗 Evaluación inicial</h1><span className="sp" /><button type="button" className="btn primary" onClick={() => { setFin(false); setVer(ver ? 0 : Date.now()); }}>{ver ? "Cerrar la vista previa" : "👁 Verla como el cliente"}</button></div>
    <p className="sub">La contesta el cliente en su enlace de bienvenida, una pregunta por pantalla. Las respuestas van a su ficha y con ellas se crea su menú.</p>
    {!!ver && <div className="ev-previa cf ob"><p className="cf-peq">Vista previa: no se guarda nada.</p>{fin ? <><h2>¡Listo!</h2><p>Aquí el cliente vuelve a sus pasos.</p></> : <EvaluacionCliente key={ver} datos={{ nombre: "Nombre", email: "email@ejemplo.com", tel: "600000000" }} enviar={async () => setFin(true)} oir={async () => "Aquí saldrá escrito lo que diga en el audio."} />}</div>}
    <div className="ev-cols">
      <section><h2>Qué pregunta <small>{TODAS.length}</small></h2>
        {SECCIONES_EV.map((s) => <div key={s.titulo} className="ev-sec"><h3>{s.titulo}</h3><ol>{s.preguntas.map((q) => <li key={q.id}><b>{q.texto}</b><small>{[q.audio ? "🎙 Escrita o en audio" : TIPO[q.tipo], cuando(q)].filter(Boolean).join(" · ")}</small></li>)}</ol></div>)}
        <div className="ev-sec"><h3>📞 Para la primera llamada</h3><ul>{PARA_LA_LLAMADA.map((x) => <li key={x}>{x}</li>)}</ul><small>No se preguntan aquí. Al coach le llegan apuntadas junto a las respuestas.</small></div>
      </section>
      <section><h2>Respuestas {d && <small>{d.hechas.length}</small>}</h2>
        {error ? <p className="empty">No se han podido leer: {error}</p> : !d ? <p className="empty">Cargando…</p> : <>
          {d.hechas.length ? <ul className="ev-lista">{d.hechas.map((x) => <li key={x.href}><Link href={x.href}><b>{x.nombre}</b><small>{x.ficha ? "En su ficha" : "En su onboarding"} · {fecha(x.at)}</small></Link></li>)}</ul> : <p className="empty">Todavía no la ha contestado nadie.</p>}
          <h2>Dónde se usa</h2>{d.usos.length ? <ul className="ev-lista">{d.usos.map((x) => <li key={x.id}><Link href={`/productos/onboarding/${x.id}`}><b>{x.nombre}</b><small>{x.activo ? "Activo" : "Sin activar"}</small></Link></li>)}</ul> : <p className="empty">En ningún onboarding todavía.</p>}
          <p className="sub">Para mandársela a alguien, saca un enlace desde el onboarding.</p></>}
      </section>
    </div>
  </>;
}
