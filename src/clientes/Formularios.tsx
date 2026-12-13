"use client";
// Formularios de Clientes: datos de la clienta, semana de seguimiento y pago.
import { useEffect, useState } from "react";
import { METODOS, TIPOS_VENTA, leerCoaches, type Coach, type DatosCliente, type DatosPago, type DatosSemana, type Ficha, type Pago, type Semana } from "./datos";

const DIAS = ["L", "M", "X", "J", "V", "S", "D"];
const txt = (v: unknown) => (v == null ? "" : String(v));

function Campo({ t, children, ancho }: { t: string; children: React.ReactNode; ancho?: boolean }) {
  return <label className={"cli-campo" + (ancho ? " ancho" : "")}><span>{t}</span>{children}</label>;
}

export function FormCliente({ empresaId, inicial, onGuardar, onCancelar, guardando }: {
  empresaId: string; inicial?: Ficha["cliente"]; guardando: boolean;
  onGuardar: (d: DatosCliente) => void; onCancelar: () => void;
}) {
  const [coaches, setCoaches] = useState<Coach[]>([]);
  useEffect(() => { leerCoaches(empresaId).then(setCoaches, () => {}); }, [empresaId]);
  const [d, setD] = useState<DatosCliente>(() => ({
    nombre: txt(inicial?.nombre), apellidos: txt(inicial?.apellidos), telefono: txt(inicial?.telefono), coach_id: txt(inicial?.coach_id),
    inicio: txt(inicial?.inicio), semanas: txt(inicial?.semanas ?? 24), peso_ini: txt(inicial?.peso_ini), peso_obj: txt(inicial?.peso_obj),
    notas: txt(inicial?.notas), estado: inicial?.estado ?? "activo", sin_gym: inicial?.sin_gym ?? false,
  }));
  const set = (k: keyof DatosCliente) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value });
  return (
    <form className="cli-form" onSubmit={(e) => { e.preventDefault(); if (d.nombre?.trim()) onGuardar(d); }}>
      <Campo t="Nombre *"><input required value={d.nombre} onChange={set("nombre")} autoFocus /></Campo>
      <Campo t="Apellidos"><input value={d.apellidos} onChange={set("apellidos")} /></Campo>
      <Campo t="Teléfono"><input type="tel" value={d.telefono} onChange={set("telefono")} /></Campo>
      <Campo t="Coach">
        <select value={d.coach_id} onChange={set("coach_id")}>
          <option value="">Sin coach</option>
          {coaches.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </Campo>
      <Campo t="Inicio del programa"><input type="date" value={d.inicio} onChange={set("inicio")} /></Campo>
      <Campo t="Duración (semanas)"><input type="number" min={1} max={200} value={d.semanas} onChange={set("semanas")} /></Campo>
      <Campo t="Peso inicial (kg)"><input type="number" step="0.1" value={d.peso_ini} onChange={set("peso_ini")} /></Campo>
      <Campo t="Peso objetivo (kg)"><input type="number" step="0.1" value={d.peso_obj} onChange={set("peso_obj")} /></Campo>
      <Campo t="Estado">
        <select value={d.estado} onChange={set("estado")}><option value="activo">Activa</option><option value="inactivo">Archivada</option></select>
      </Campo>
      <label className="cli-check"><input type="checkbox" checked={!!d.sin_gym} onChange={(e) => setD({ ...d, sin_gym: e.target.checked })} /> Entrena en casa (sin gimnasio)</label>
      <Campo t="Notas" ancho><textarea rows={4} value={d.notas} onChange={set("notas")} /></Campo>
      <div className="cli-form-acc">
        <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="btn primary" disabled={guardando || !d.nombre?.trim()}>{guardando ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  );
}

/** Lunes de la semana de una fecha (AAAA-MM-DD). */
export const lunes = (f: Date) => { const d = new Date(f); d.setHours(12); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

export function FormSemana({ inicial, semana: s0, onGuardar, onCancelar, guardando }: {
  inicial?: Semana; semana: string; guardando: boolean; onGuardar: (semana: string, d: DatosSemana) => void; onCancelar: () => void;
}) {
  const [semana, setSemana] = useState(s0);
  const [d, setD] = useState<DatosSemana>(() => ({
    dias: inicial?.dias?.map(Boolean) ?? [false, false, false, false, false, false, false],
    peso: txt(inicial?.peso), nota_peso: txt(inicial?.nota_peso), pasos: txt(inicial?.pasos), formulario: !!inicial?.formulario,
    notas: txt(inicial?.notas), contratiempo: !!inicial?.contratiempo, no_responde: !!inicial?.no_responde, no_cumple: !!inicial?.no_cumple,
    problema_detalle: txt(inicial?.problema_detalle),
  }));
  const set = (k: keyof DatosSemana) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value });
  const chk = (k: "formulario" | "contratiempo" | "no_responde" | "no_cumple") => <input type="checkbox" checked={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.checked })} />;
  return (
    <form className="cli-form" onSubmit={(e) => { e.preventDefault(); onGuardar(semana, d); }}>
      <Campo t="Semana (lunes)"><input type="date" value={semana} disabled={!!inicial} onChange={(e) => e.target.value && setSemana(lunes(new Date(e.target.value + "T12:00")))} /></Campo>
      <div className="cli-campo ancho"><span>Días entrenados</span>
        <span className="cli-dias editar">{DIAS.map((t, i) => (
          <button key={t} type="button" className={d.dias[i] ? "on" : ""} aria-pressed={d.dias[i]} onClick={() => setD({ ...d, dias: d.dias.map((v, j) => (j === i ? !v : v)) })}>{t}</button>
        ))}</span>
      </div>
      <Campo t="Peso (kg)"><input type="number" step="0.1" value={d.peso} onChange={set("peso")} /></Campo>
      <Campo t="Comentario del peso"><input value={d.nota_peso} onChange={set("nota_peso")} /></Campo>
      <Campo t="Pasos al día (media)"><input type="number" min={0} max={100000} value={d.pasos} onChange={set("pasos")} /></Campo>
      <label className="cli-check">{chk("formulario")} Envió el formulario semanal</label>
      <div className="cli-campo ancho"><span>Problemas</span>
        <span className="cli-checks"><label className="cli-check">{chk("contratiempo")} Contratiempo</label><label className="cli-check">{chk("no_responde")} No responde</label><label className="cli-check">{chk("no_cumple")} No cumple</label></span>
        <input placeholder="Detalle del problema" value={d.problema_detalle} onChange={set("problema_detalle")} />
      </div>
      <Campo t="Notas" ancho><textarea rows={3} value={d.notas} onChange={set("notas")} /></Campo>
      <div className="cli-form-acc">
        <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="btn primary" disabled={guardando}>{guardando ? "Guardando…" : "Guardar semana"}</button>
      </div>
    </form>
  );
}

export function FormPago({ inicial, onGuardar, onCancelar, onBorrar, guardando }: {
  inicial?: Pago; guardando: boolean; onGuardar: (d: DatosPago) => void; onCancelar: () => void; onBorrar?: () => void;
}) {
  const [d, setD] = useState<DatosPago>(() => ({
    importe: txt(inicial?.importe), fecha: txt(inicial?.fecha) || new Date().toISOString().slice(0, 10), estado: inicial?.estado ?? "pagado",
    metodo: inicial?.metodo ?? "stripe", concepto: txt(inicial?.concepto), fase: txt(inicial?.fase), tipo_venta: txt(inicial?.tipo_venta),
  }));
  const set = (k: keyof DatosPago) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setD({ ...d, [k]: e.target.value });
  return (
    <form className="cli-form" onSubmit={(e) => { e.preventDefault(); if (d.importe) onGuardar(d); }}>
      <Campo t="Importe (€) *"><input type="number" step="0.01" required value={d.importe} onChange={set("importe")} autoFocus /></Campo>
      <Campo t="Fecha"><input type="date" value={d.fecha} onChange={set("fecha")} /></Campo>
      <Campo t="Estado"><select value={d.estado} onChange={set("estado")}><option value="pagado">Pagado</option><option value="pendiente">Pendiente</option></select></Campo>
      <Campo t="Método"><select value={d.metodo} onChange={set("metodo")}>{METODOS.map((m) => <option key={m}>{m}</option>)}</select></Campo>
      <Campo t="Concepto"><input value={d.concepto} onChange={set("concepto")} placeholder="F1 - 6 meses (1/6)" /></Campo>
      <Campo t="Fase"><select value={d.fase} onChange={set("fase")}><option value="">—</option>{["F1", "F2", "F3", "F4", "F5"].map((f) => <option key={f}>{f}</option>)}</select></Campo>
      <Campo t="Tipo de venta"><select value={d.tipo_venta} onChange={set("tipo_venta")}><option value="">—</option>{TIPOS_VENTA.map((t) => <option key={t}>{t}</option>)}</select></Campo>
      <div className="cli-form-acc">
        {onBorrar && <button type="button" className="btn danger" onClick={onBorrar} disabled={guardando}>Eliminar pago</button>}
        <span className="sp" />
        <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="btn primary" disabled={guardando || !d.importe}>{guardando ? "Guardando…" : "Guardar pago"}</button>
      </div>
    </form>
  );
}

/** Ventana sencilla para los formularios. */
export function Modal({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCerrar]);
  return (
    <div className="cli-modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="cli-modal" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="cli-modal-cab"><h2>{titulo}</h2><button type="button" className="btn ghost" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
        {children}
      </div>
    </div>
  );
}
