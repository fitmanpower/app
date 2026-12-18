"use client";
// Pestaña Automatizaciones: qué hace la app al entrar, salir o mover grupos (conectado al CRM, sin webhooks a GHL),
// protección anti-bloqueo, alertas externas y el registro completo (auditoría).
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { AUTO_DEF, fechaHora, guardarAjustes, leerAlertas, probarAlerta, type Ajustes, type Alerta, type Auto } from "./datos";
import type { Datos } from "./VistaComunidades";

const TIPOS_LOG: Record<string, string> = {
  envio: "Envío", fallo: "Fallo", alta: "Alta", baja: "Baja", snapshot: "Foto de hito", movimiento: "Movimiento", sesion: "Número", rotador: "Rotador", grupos: "Grupos", prueba: "Prueba",
};

export function Automatizaciones({ d }: { d: Datos }) {
  const { sesion, aviso, admin } = useMarketing();
  const [a, setA] = useState<Ajustes | null>(d.ajustes);
  const [guardando, setGuardando] = useState(false);
  const auto: Auto = { ...AUTO_DEF, ...(a?.auto ?? {}) };
  const setAuto = (c: Partial<Auto>) => a && setA({ ...a, auto: { ...auto, ...c } });
  // Hitos que existen en alguna campaña (para «si se fue antes de…»).
  const hitos = [...new Map(d.campanas.flatMap((c) => c.hitos).filter((h) => h.k).map((h) => [h.k, h.nombre])).entries()];

  const guardar = async () => {
    if (!a) return;
    if (a.pausa_min < 2 || a.pausa_max < a.pausa_min) return aviso("La pausa mínima es de 2 s y la máxima no puede ser menor");
    if (a.max_por_minuto < 1 || a.max_por_minuto > 20) return aviso("Entre 1 y 20 mensajes por minuto");
    if (a.alerta_webhook && !/^https:\/\//.test(a.alerta_webhook)) return aviso("El webhook tiene que empezar por https://");
    setGuardando(true);
    try { await guardarAjustes({ ...a, privado_activo: false }); await d.recargar(); aviso("Guardado"); }
    catch (e) { aviso((e as Error).message); }
    setGuardando(false);
  };
  if (!a) return <p className="sis-mut">Cargando…</p>;
  const ed = d.editor;
  return (
    <section className="com-auto">
      <div className="sis-sec">
        <h3>🟢 Al entrar en un grupo</h3>
        <p className="sis-mut">Se identifica a la persona por su teléfono en el CRM (o se crea), se vincula a la campaña y se apunta el origen estimado del clic.</p>
        <label className="com-check"><input type="checkbox" disabled={!ed} checked={auto.entrar.marcar} onChange={(e) => setAuto({ entrar: { marcar: e.target.checked } })} /> Marcarla como «En WhatsApp» (para que otros módulos dejen de mandarle recordatorios de «únete al grupo»)</label>
        <p className="com-nota">🛡️ No se manda ningún mensaje privado automático al entrar: en picos de anuncios puede bloquear el número. Está desactivado y bloqueado por seguridad.</p>
      </div>
      <div className="sis-sec">
        <h3>🔴 Al salir de un grupo</h3>
        <p className="sis-mut">Se guarda la fecha y hora y se vincula al último mensaje enviado al grupo en los {a.ventana_baja_min} minutos anteriores (ventana de atribución).</p>
        <div className="com-fila">
          <label>Ventana de atribución (min)<input type="number" min={15} max={1440} disabled={!ed} value={a.ventana_baja_min} onChange={(e) => setA({ ...a, ventana_baja_min: Number(e.target.value) || 120 })} /></label>
        </div>
        <div className="com-fila">
          <label>Acción
            <select disabled={!ed} value={auto.salir.accion} onChange={(e) => setAuto({ salir: { ...auto.salir, accion: e.target.value as Auto["salir"]["accion"] } })}>
              <option value="nada">Solo registrarlo</option>
              <option value="etiqueta">Poner una etiqueta en el CRM (p. ej. rescate por email)</option>
            </select>
          </label>
          {auto.salir.accion === "etiqueta" && <>
            <label>Etiqueta<input disabled={!ed} value={auto.salir.etiqueta} onChange={(e) => setAuto({ salir: { ...auto.salir, etiqueta: e.target.value } })} /></label>
            <label>Solo si se fue antes del hito
              <select disabled={!ed} value={auto.salir.antes_de} onChange={(e) => setAuto({ salir: { ...auto.salir, antes_de: e.target.value } })}>
                <option value="">Siempre</option>
                {hitos.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
            </label>
          </>}
        </div>
      </div>
      <div className="sis-sec">
        <h3>↔️ Al mover un grupo de campaña</h3>
        <label className="com-check"><input type="checkbox" disabled={!ed} checked={auto.mover.congelar} onChange={(e) => setAuto({ mover: { congelar: e.target.checked } })} /> Congelar las métricas de la campaña de origen por defecto</label>
        <p className="sis-mut">La transición (renombrar, descripción y mensaje) se elige al mover.</p>
      </div>
      <div className="sis-sec">
        <h3>🛡️ Protección anti-bloqueo</h3>
        <div className="com-fila">
          <label>Pausa entre grupos (s)<span className="com-fila"><input type="number" min={2} disabled={!ed} value={a.pausa_min} onChange={(e) => setA({ ...a, pausa_min: Number(e.target.value) })} />a<input type="number" min={2} disabled={!ed} value={a.pausa_max} onChange={(e) => setA({ ...a, pausa_max: Number(e.target.value) })} /></span></label>
          <label>Máx. mensajes por minuto y número<input type="number" min={1} max={20} disabled={!ed} value={a.max_por_minuto} onChange={(e) => setA({ ...a, max_por_minuto: Number(e.target.value) })} /></label>
          <label>Tope por grupo (por defecto)<input type="number" min={10} max={1024} disabled={!ed} value={a.tope} onChange={(e) => setA({ ...a, tope: Math.min(1024, Number(e.target.value) || 850) })} /></label>
          <label>Avisar si quedan menos huecos que<input type="number" min={0} disabled={!ed} value={a.aviso_huecos} onChange={(e) => setA({ ...a, aviso_huecos: Number(e.target.value) })} /></label>
        </div>
        <p className="sis-mut">Cada envío por grupo tiene una clave única (envío + grupo): nunca se manda dos veces. Si falla, se reintenta solo con espera creciente (30 s, 1, 2, 4 min…) hasta 5 veces y luego salta una alerta. Si un envío se corta a mitad, no se reenvía solo: queda «para revisar».</p>
      </div>
      <div className="sis-sec">
        <h3>🔔 Alertas</h3>
        <p className="sis-mut">Los números se comprueban cada 5 minutos. Si uno se desconecta, falla un envío programado o un grupo se llena, sale arriba en la app y, si pones un webhook, también allí (Slack u otro).</p>
        <div className="com-fila">
          <input disabled={!ed} style={{ flex: 1 }} value={a.alerta_webhook ?? ""} onChange={(e) => setA({ ...a, alerta_webhook: e.target.value || null })} placeholder="https://hooks.slack.com/services/…" />
          {admin && <button type="button" className="btn mini" disabled={!d.ajustes?.alerta_webhook} onClick={() => probarAlerta(sesion.empresaId).then(() => aviso("Alerta de prueba enviada"), (e) => aviso((e as Error).message))}>Probar</button>}
        </div>
      </div>
      {ed && <div className="sis-pie"><span className="sp" /><button type="button" className="btn primary" disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar"}</button></div>}
      <Registro />
    </section>
  );
}

/** Registro completo: envíos, errores, altas, bajas, fotos de hitos y movimientos. */
function Registro() {
  const { sesion } = useMarketing();
  const [log, setLog] = useState<Alerta[]>([]);
  const [tipo, setTipo] = useState("");
  const cargar = useCallback(() => leerAlertas(sesion.empresaId, true).then(setLog, () => {}), [sesion.empresaId]);
  useEffect(() => { void cargar(); }, [cargar]);
  const lista = log.filter((l) => !tipo || l.tipo === tipo);
  return (
    <div className="sis-sec" id="registro">
      <div className="com-fila"><h3>Registro (auditoría)</h3><span className="sp" />
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Filtrar"><option value="">Todo</option>{Object.entries(TIPOS_LOG).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <button type="button" className="btn mini" onClick={cargar}>↻</button>
      </div>
      <ul className="com-log">
        {lista.map((l) => <li key={l.id} className={l.nivel}><span>{l.nivel === "error" ? "🔴" : l.nivel === "aviso" ? "🟡" : "•"}</span><div><b>{TIPOS_LOG[l.tipo] ?? l.tipo}</b> · {l.texto}<small>{fechaHora(l.at)}</small></div></li>)}
        {!lista.length && <li className="sis-mut">Sin registros.</li>}
      </ul>
      <p className="sis-mut">Las altas y bajas de cada persona quedan en su ficha del CRM y en las métricas de la campaña.</p>
    </div>
  );
}
