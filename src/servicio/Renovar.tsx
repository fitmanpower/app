"use client";
// Renovar desde la tabla de Renovaciones: primero la reserva y el programa; cuando paga, la forma de pago, y el contrato sale solo.
// Se guarda como una venta más (mkt_renovacion_guardar), así que Contratos y Finanzas la tratan igual que a las demás.
import Link from "next/link";
import { useEffect, useState } from "react";
import { fdy } from "@/clientes/base";
import { MasDatos } from "@/closer/MasDatos";
import { supabase } from "@/lib/supabase";
import { ContratoAlCerrar, MandarContrato, type ContratoElegido } from "@/productos/contratos/AlCerrar";
import { ESTADOS as ESTADOS_CONTRATO } from "@/productos/contratos/contrato";
import { ContratoDeCompra } from "@/productos/contratos/Enviar";
import { hoyLocal } from "@/productos/Contexto";
import { leerCatalogo } from "@/productos/datos";
import { ElegirOferta, type Eleccion } from "@/productos/ElegirOferta";
import { euros, type Catalogo } from "@/productos/logica";
import { METODOS } from "@/productos/PagosMedida";
import "@/productos/productos.css";
import { empieza, enMarcha, type Renovacion, type Renueva } from "./renovaciones";

const alGuardar = (e: { code?: string; message: string }) => (e.code === "PGRST202" ? "Se está terminando de publicar. Prueba en un par de minutos." : e.message);

export function Renovar({ eid, r, cerrar, hecho, quitar }: { eid: string; r: Renovacion; cerrar: () => void; hecho: (aviso?: string) => void; /** Quitar la reserva. */ quitar: () => void }) {
  const reserva = r.renueva?.estado === "reserva" ? r.renueva : null, hoy = hoyLocal();
  const [fase, setFase] = useState<"reserva" | "pago">(reserva ? "pago" : "reserva");
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [email, setEmail] = useState<string | null | undefined>(r.cliente_id ? undefined : null);
  const [e, setE] = useState<Eleccion | null>(null);
  const [contrato, setContrato] = useState<ContratoElegido | null>(null);
  const [fecha, setFecha] = useState(hoy), [metodo, setMetodo] = useState("");
  const [inicioE, setInicio] = useState<string | null>(null), inicio = inicioE ?? empieza(r.fin, fecha);
  const [mas, setMas] = useState(false);
  const [error, setError] = useState<string | null>(null), [yendo, setYendo] = useState(false);
  const [mandando, setMandando] = useState<string | null>(null);
  useEffect(() => { leerCatalogo(eid).then(setCat, (x) => setError((x as Error).message)); }, [eid]);
  useEffect(() => {
    if (r.cliente_id) void supabase().from("mkt_personas").select("email").eq("cliente_id", r.cliente_id).order("created_at").limit(1).then(({ data }) => setEmail((data?.[0]?.email as string | undefined) ?? null));
  }, [r.cliente_id]);
  const pago = fase === "pago", medida = !!e?.pagos_medida.length, reservado = reserva?.cobrado ?? 0;

  const guardar = async () => {
    if (!e || e.falta) return setError(e?.falta ?? "Elige el programa.");
    if (!(Number(e.recolectado) > 0) || (pago && Number(e.recolectado) <= reservado && Number(e.contratado) > reservado)) return setError(pago ? "Marca lo que ha pagado. Si todavía no ha pagado el resto, déjalo como reserva." : "Pon el importe de la reserva.");
    if (!medida && !metodo) return setError("Marca por dónde ha pagado.");
    if (!fecha || fecha > hoy) return setError("La fecha del pago no puede ser futura.");
    const manda = pago && contrato && contrato.via !== "no" ? contrato : null;
    if (manda?.falta) return setError(manda.falta);
    setYendo(true); setError(null);
    const { data, error: mal } = await supabase().rpc("mkt_renovacion_guardar", { p_empresa: eid, p_cliente: r.cliente_id, p_anterior: r.anterior_id ?? null, p: {
      fase, compra: reserva?.id ?? null, oferta_id: e.oferta_id, forma_id: e.forma_id, forma: e.forma, cuotas: e.cuotas, pagos_medida: e.pagos_medida, contratado: e.contratado, recolectado: e.recolectado,
      fecha, metodo: medida ? "" : metodo, coach: r.coach, ...(pago ? { inicio, base_semana0: r.l0, base_semanas: r.total, base_nota: r.nota } : {}),
    } });
    if (mal) { setError(alGuardar(mal)); setYendo(false); return; }
    if (manda) setMandando(data as string); else hecho(pago ? "Renovación guardada" : "Reserva guardada");
  };
  return (
    <div className="cl-modal" role="presentation" onKeyDown={(x) => { if (x.key === "Escape" && !yendo && !mandando) cerrar(); }}>
      <div className="cl-modal-c" role="dialog" aria-modal="true" aria-label={`Renovación de ${r.nombre}`}>
        <div className="cl-modal-cab"><div><h2>{reserva ? "Completar el pago" : "Renovación"} · {r.nombre}</h2>{r.fin && <small>Su programa {r.quedan! < 0 ? "acabó" : "acaba"} el {fdy(r.fin)}</small>}</div>
          {!mandando && <button type="button" className="btn ghost mini" onClick={cerrar} disabled={yendo} aria-label="Cerrar">✕</button>}</div>
        {mandando ? <MandarContrato eid={eid} compra={mandando} elegido={contrato!} onListo={(t) => hecho(t ?? "Renovación guardada")} /> : <>
          <div className="cl-campos">
            {reserva ? <p className="cl-ancho pr-nota">Reservó con <b>{euros(reservado)}</b> el {fdy(reserva.fecha)}.</p>
              : <div className="cl-ancho"><span className="cl-lbl">¿Qué ha pagado?</span><div className="cl-pagos" role="radiogroup" aria-label="Qué ha pagado">
                <button type="button" role="radio" aria-checked={!pago} onClick={() => { setFase("reserva"); setError(null); }}>Una reserva</button>
                <button type="button" role="radio" aria-checked={pago} onClick={() => { setFase("pago"); setError(null); }}>La renovación</button></div></div>}
            {!cat ? !error && <p className="cl-ancho cl-auto">Cargando productos…</p>
              : <ElegirOferta key={fase} catalogo={cat} modo={pago ? "cierre" : "reserva"} primero="renovacion" limpio inicial={{ oferta_id: e?.oferta_id || reserva?.oferta_id, reservado }} onCambio={setE} />}
            {cat && !medida && <div className="cl-ancho"><span className="cl-lbl">¿Por dónde ha pagado? *</span><div className="cl-pagos" role="radiogroup" aria-label="Por dónde ha pagado">
              {METODOS.map((m) => <button key={m} type="button" role="radio" aria-checked={metodo === m} onClick={() => { setMetodo(m); setError(null); }}>{m}</button>)}</div></div>}
            {cat && pago && email !== undefined && <ContratoAlCerrar eid={eid} producto={cat.ofertas.find((o) => o.id === e?.oferta_id)?.producto_id ?? null} email={email} onCambio={setContrato} />}
            {cat && <MasDatos abierto={mas} onAbrir={setMas} resumen={[fecha === hoy ? "Pagado hoy" : fecha && `Pagado el ${fdy(fecha)}`, pago && inicio && `lo nuevo empieza el ${fdy(inicio)}`]}>
              <label>Fecha del pago<input type="date" max={hoy} value={fecha} onChange={(x) => setFecha(x.target.value)} /></label>
              {pago && <label>Empieza lo nuevo<input type="date" value={inicio} onChange={(x) => setInicio(x.target.value || null)} /></label>}
            </MasDatos>}
          </div>
          {error && <p className="cl-error" role="alert">{error}</p>}
          <div className="cl-modal-pie">{reserva && <><button type="button" className="fc-link" onClick={quitar} disabled={yendo}>Quitar la reserva</button><span className="sp" /></>}<button type="button" className="btn ghost" onClick={cerrar} disabled={yendo}>Cancelar</button>
            <button type="button" className="btn primary" onClick={() => void guardar()} disabled={yendo || !cat}>{yendo ? "Guardando…" : pago ? "Guardar renovación" : "Guardar reserva"}</button></div>
        </>}
      </div>
    </div>
  );
}

/** Quitar una reserva: por error, o porque al final no renueva. */
export function QuitarReserva({ r, cerrar, hecho }: { r: Renovacion; cerrar: () => void; hecho: (aviso: string) => void }) {
  const [yendo, setYendo] = useState(false), [error, setError] = useState("");
  const quitar = async (porError: boolean) => {
    setYendo(true);
    const { error: mal } = await supabase().rpc("mkt_renovacion_quitar", { p_compra: r.renueva!.id, p_error: porError });
    if (mal) { setError(alGuardar(mal)); setYendo(false); } else hecho("Reserva quitada");
  };
  return (
    <div className="cl-modal" role="presentation" onKeyDown={(x) => { if (x.key === "Escape" && !yendo) cerrar(); }}>
      <div className="cl-modal-c rn-modal" role="dialog" aria-modal="true" aria-label={`Quitar la reserva de ${r.nombre}`}>
        <h2>Quitar la reserva de {r.nombre}</h2>
        <p className="meta">Si al final no renueva, los {euros(r.renueva!.cobrado)} siguen contando como cobrados. Si fue un error, se borra de la app; si ya salió en la hoja de Finanzas, esa fila se quita allí a mano.</p>
        {error && <p className="cl-error" role="alert">{error}</p>}
        <div className="cl-modal-pie"><button type="button" className="btn ghost" onClick={cerrar} disabled={yendo}>Cancelar</button>
          <button type="button" className="btn" onClick={() => void quitar(true)} disabled={yendo}>Fue un error</button>
          <button type="button" className="btn primary" autoFocus onClick={() => void quitar(false)} disabled={yendo}>No renueva</button></div>
      </div>
    </div>
  );
}

/** Lo ya renovado: qué, cuánto falta y cómo va su contrato. */
export function VerRenovada({ eid, r, hoy, cerrar, releer }: { eid: string; r: Renovacion; hoy: string; cerrar: () => void; releer: () => void }) {
  const x = r.renueva!, c = contratoAlDia(x, hoy), falta = Math.max(0, Number(x.contratado ?? 0) - Number(x.cobrado));
  return (
    <div className="cl-modal" role="presentation" onKeyDown={(e) => { if (e.key === "Escape") cerrar(); }}>
      <div className="cl-modal-c rn-modal" role="dialog" aria-modal="true" aria-label={`Renovación de ${r.nombre}`}>
        <div className="cl-modal-cab"><h2>Renovación · {r.nombre}</h2><button type="button" className="btn ghost mini" autoFocus onClick={cerrar} aria-label="Cerrar">✕</button></div>
        <dl className="rn-datos">
          <dt>Programa</dt><dd>{x.programa}</dd>
          <dt>Empieza</dt><dd>{fdy(x.inicio ?? x.fecha)}</dd>
          <dt>Cobrado</dt><dd>{euros(x.cobrado)}{x.contratado != null && ` de ${euros(x.contratado)}`}{falta > 0 && <> · <Link href={`/crm/persona/${x.persona_id}`}>Apuntar otro pago</Link></>}</dd>
          <dt>Contrato</dt><dd><ContratoDeCompra eid={eid} compraId={x.id} activa contrato={c && { id: c.id, ...ESTADOS_CONTRATO[c.estado], vivo: c.estado !== "caducado" }} onCambio={releer} /></dd>
        </dl>
      </div>
    </div>
  );
}
const contratoAlDia = (x: Renueva, hoy: string) => x.contrato && { ...x.contrato, estado: x.contrato.estado !== "firmado" && x.contrato.caduca.slice(0, 10) < hoy ? "caducado" as const : x.contrato.estado };

/** En la tabla, un solo botón por clienta: lo demás se ve al abrirlo. */
export function BotonRenueva({ r, hoy, abrir }: { r: Renovacion; hoy: string; abrir: () => void }) {
  const x = enMarcha(r, hoy), firmado = x?.contrato?.estado === "firmado";
  const [clase, texto, que] = !x ? ["", "Renueva", "Renovar a"] : x.estado === "reserva" ? ["reserva", `Reserva ${euros(x.cobrado)}`, "Completar el pago de"] : firmado ? ["hecha", "Renovada", "Ver la renovación de"] : ["hecha", "Renovada · sin firmar", "Ver la renovación de"];
  return <button type="button" className={`rn-boton ${clase}`} title={x ? `${que} ${r.nombre}` : undefined} aria-label={x ? `${texto}. ${que} ${r.nombre}` : `${que} ${r.nombre}`} onClick={abrir}>{texto}</button>;
}
