"use client";
// Comunidades de WhatsApp (nuestro «Sendflow»): barra fija con el semáforo de los números, alertas y «+ Nuevo envío»,
// y 4 pestañas: Campañas, Envíos y plantillas, Automatizaciones, Métricas y embudo.
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { supabase } from "@/lib/supabase";
import {
  estadoNumeros, fechaHora, leerAjustes, leerAlertas, leerCampanas, leerGrupos, leerPlantillas, marcarVistas, sincronizarGrupos,
  type Ajustes, type Alerta, type Campana, type Grupo, type NumeroWA, type Plantilla,
} from "./datos";
import { Campanas } from "./Campanas";
import { Envios, Compositor } from "./Envios";
import { Automatizaciones } from "./Automatizaciones";
import { Metricas } from "./Metricas";
import { IconoComunidad } from "./Icono";

export type Datos = {
  campanas: Campana[]; grupos: Grupo[]; plantillas: Plantilla[]; ajustes: Ajustes | null;
  recargar: () => Promise<void>; editor: boolean;
};

const PESTANAS = [
  { k: "campanas", t: "Campañas" },
  { k: "envios", t: "Envíos y plantillas" },
  { k: "auto", t: "Automatizaciones" },
  { k: "metricas", t: "Métricas y embudo" },
] as const;

/** <dialog> modal que se abre al montarse y avisa al cerrarse (Esc o botón). */
export function Modal({ onCerrar, titulo, children, ancho }: { onCerrar: () => void; titulo: string; children: React.ReactNode; ancho?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onCerrar} className={"com-dlg" + (ancho ? " ancho" : "")} aria-label={titulo}>
      <div className="com-dlg-cab"><h2>{titulo}</h2><button type="button" className="btn ghost mini" onClick={() => ref.current?.close()} aria-label="Cerrar">✕</button></div>
      <div className="com-dlg-cuerpo">{children}</div>
    </dialog>
  );
}

export function VistaComunidades() {
  const { sesion, editor, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const tab = (params.get("t") ?? "campanas") as (typeof PESTANAS)[number]["k"];
  const ir = (t: string, extra = "") => router.push(`${ruta}?t=${t}${extra}`);

  const [campanas, setCampanas] = useState<Campana[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [ajustes, setAjustes] = useState<Ajustes | null>(null);
  const [cargado, setCargado] = useState(false);
  const recargar = useCallback(() => Promise.all([leerCampanas(eid), leerGrupos(eid), leerPlantillas(eid), leerAjustes(eid)])
    .then(([c, g, p, a]) => { setCampanas(c); setGrupos(g); setPlantillas(p); setAjustes(a); }, (e) => aviso((e as Error).message))
    .finally(() => setCargado(true)), [eid, aviso]);
  useEffect(() => { void recargar(); }, [recargar]);

  // Semáforo de los números (se comprueba al entrar y cada 2 min mientras la pantalla está abierta).
  const [numeros, setNumeros] = useState<NumeroWA[] | null>(null);
  const [comprobando, setComprobando] = useState(false);
  const comprobar = useCallback(async () => {
    setComprobando(true);
    try { setNumeros(await estadoNumeros(eid)); } catch (e) { setNumeros([]); aviso((e as Error).message); }
    setComprobando(false);
  }, [eid, aviso]);
  useEffect(() => {
    const leer = () => estadoNumeros(eid).then(setNumeros, (e) => { setNumeros([]); aviso((e as Error).message); });
    void leer();
    const t = setInterval(leer, 120000);
    return () => clearInterval(t);
  }, [eid, aviso]);

  // Alertas sin ver (en directo).
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const leerA = useCallback(() => leerAlertas(eid).then(setAlertas, () => {}), [eid]);
  useEffect(() => {
    void leerA();
    const ch = supabase().channel("com-log-" + eid).on("postgres_changes", { event: "INSERT", schema: "public", table: "mkt_com_log", filter: `empresa_id=eq.${eid}` }, () => { void leerA(); }).subscribe();
    return () => { void supabase().removeChannel(ch); };
  }, [eid, leerA]);

  const [verNumeros, setVerNumeros] = useState(false);
  const [verAlertas, setVerAlertas] = useState(false);
  const [nuevoEnvio, setNuevoEnvio] = useState(false);
  const [sinc, setSinc] = useState(false);

  const conectados = numeros?.filter((n) => n.estado === "conectado").length ?? 0;
  const total = numeros?.length ?? 0;
  const semaforo = numeros === null ? "gr" : total === 0 ? "r" : conectados === total ? "g" : conectados === 0 ? "r" : "a";
  const ultima = numeros?.map((n) => n.comprobado_at).filter(Boolean).sort().pop() ?? null;
  const d: Datos = { campanas, grupos, plantillas, ajustes, recargar, editor };

  const sincronizar = async (numero?: string) => {
    setSinc(true);
    try { const r = await sincronizarGrupos(eid, numero); aviso(`${r.grupos} grupos encontrados`); await recargar(); }
    catch (e) { aviso((e as Error).message); }
    setSinc(false);
  };

  return (
    <main className="com">
      <div className="com-barra">
        <h1><span className="com-ico" aria-hidden><IconoComunidad /></span>Comunidades de WhatsApp</h1>
        <button type="button" className={`com-sem ${semaforo}`} onClick={() => setVerNumeros(true)} title="Estado de los números de WhatsApp">
          <i aria-hidden />
          {numeros === null ? "Comprobando…" : total === 0 ? "Sin números" : conectados === total ? `${total === 1 ? "Conectado" : `${total} conectados`}` : `${total - conectados} desconectado${total - conectados === 1 ? "" : "s"}`}
          <small>{ultima ? fechaHora(ultima) : ""}</small>
        </button>
        {alertas.length > 0 && (
          <button type="button" className={"com-alertas" + (alertas.some((a) => a.nivel === "error") ? " r" : "")} onClick={() => setVerAlertas(true)}>
            ⚠ {alertas.length} alerta{alertas.length === 1 ? "" : "s"}
          </button>
        )}
        <span className="sp" />
        {editor && <button type="button" className="btn primary" onClick={() => setNuevoEnvio(true)}>+ Nuevo envío</button>}
      </div>
      <nav className="sis-tabs com-tabs" aria-label="Pestañas">
        {PESTANAS.map((p) => <button key={p.k} type="button" className={"sis-tab" + (tab === p.k ? " on" : "")} onClick={() => ir(p.k)}>{p.t}</button>)}
      </nav>

      {!cargado ? <p className="sis-mut">Cargando…</p>
        : tab === "campanas" ? <Campanas d={d} sincronizar={sincronizar} sincronizando={sinc} />
        : tab === "envios" ? <Envios d={d} />
        : tab === "auto" ? <Automatizaciones key={JSON.stringify(ajustes)} d={d} />
        : <Metricas d={d} />}

      {verNumeros && (
        <Modal titulo="Números de WhatsApp" onCerrar={() => setVerNumeros(false)}>
          <p className="sis-mut">Los números son los de Configuración › Conexiones › WhatsApp (servidor propio, sesión por QR). Se comprueban solos cada 5 minutos y, si uno se desconecta, salta una alerta aquí y en el aviso externo.</p>
          <div className="com-nums">
            {(numeros ?? []).map((n) => (
              <div key={n.numero} className="com-num">
                <span className={`com-punto ${n.estado === "conectado" ? "g" : "r"}`} aria-hidden />
                <div className="t"><b>{n.nombre ?? n.numero}{n.principal ? " · principal" : ""}</b><small>{n.telefono ?? ""} {n.error ? `· ${n.error}` : ""}</small><small>Comprobado {fechaHora(n.comprobado_at)}</small></div>
                {editor && <button type="button" className="btn mini" disabled={sinc} onClick={() => sincronizar(n.numero)}>{sinc ? "…" : "Sincronizar grupos"}</button>}
              </div>
            ))}
            {numeros?.length === 0 && <p className="sis-vacio">No hay números de WhatsApp en el servidor propio.</p>}
          </div>
          <div className="com-fila">
            <button type="button" className="btn" disabled={comprobando} onClick={comprobar}>{comprobando ? "Comprobando…" : "↻ Comprobar ahora"}</button>
            <Link className="btn" href="/configuracion/conexiones?h=whatsapp">Gestionar números / reconectar (QR)</Link>
          </div>
        </Modal>
      )}
      {verAlertas && (
        <Modal titulo="Alertas" onCerrar={() => setVerAlertas(false)}>
          <ul className="com-log">
            {alertas.map((a) => <li key={a.id} className={a.nivel}><span>{a.nivel === "error" ? "🔴" : "🟡"}</span><div>{a.texto}<small>{fechaHora(a.at)}</small></div></li>)}
          </ul>
          <div className="com-fila">
            <button type="button" className="btn" onClick={async () => { await marcarVistas(alertas.map((a) => a.id)).catch(() => {}); setAlertas([]); setVerAlertas(false); }}>Marcar todas como vistas</button>
            <button type="button" className="btn ghost" onClick={() => { setVerAlertas(false); ir("auto", "#registro"); }}>Ver el registro completo</button>
          </div>
        </Modal>
      )}
      {nuevoEnvio && (
        <Modal titulo="Nuevo envío" ancho onCerrar={() => setNuevoEnvio(false)}>
          <Compositor d={d} onHecho={() => { setNuevoEnvio(false); if (tab !== "envios") ir("envios"); }} />
        </Modal>
      )}
    </main>
  );
}
