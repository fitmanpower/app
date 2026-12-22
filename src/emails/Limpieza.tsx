"use client";
// Limpieza: dejar de escribir a quien nunca abre, para que Gmail siga fiándose de nosotros.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { crearCampana, despertar, leerLimpieza, limpiar, limpiezaAuto, nf, type Ajustes, type Limpieza as TLimpieza } from "./datos";
import { guardarSegmento, leerSegmentos } from "./datosSecuencias";
import { nuevoId } from "./plantillas";

export function Limpieza({ aj, alCambiar }: { aj: Ajustes | null; alCambiar: () => void }) {
  const { sesion, editor, aviso } = useMarketing();
  const eid = sesion.empresaId, router = useRouter(), ini = aj?.limpieza ?? { auto: false, n: 10, dias: 60 };
  const [n, setN] = useState(ini.n), [dias, setDias] = useState(ini.dias), [auto, setAuto] = useState(ini.auto);
  const [d, setD] = useState<TLimpieza | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const leer = useCallback(() => leerLimpieza(eid, n, dias).then(setD, (e) => aviso((e as Error).message)), [eid, n, dias, aviso]);
  useEffect(() => { void leer(); }, [leer]);
  const hacer = async (f: () => Promise<string>) => { setOcupado(true); try { aviso(await f()); await leer(); alCambiar(); } catch (e) { aviso((e as Error).message); } setOcupado(false); };
  const regla = (nn: number, dd: number) => { setN(nn); setDias(dd); if (auto) void limpiezaAuto(eid, true, nn, dd).then(alCambiar, (e) => aviso((e as Error).message)); };
  const intento = () => hacer(async () => {
    const nombre = `No abren (${n} emails seguidos)`;
    const sg = (await leerSegmentos(eid)).find((s) => s.nombre === nombre)?.id ?? await guardarSegmento(eid, { nombre, reglas: { modo: "todas", reglas: [{ c: "sin_abrir", op: "si", n }] } });
    router.push(`/emails/${await crearCampana(eid, { nombre: "Último intento", segmento_id: sg, asunto: "{{nombre|Hola}}, ¿sigo escribiéndote?", previo: "Si no te interesa, dejo de hacerlo",
      bloques: [{ id: nuevoId(), t: "texto", texto: "Hola {{nombre|qué tal}},\n\nHace tiempo que no abres mis emails y no quiero molestarte.\n\nSi quieres seguir recibiéndolos, pulsa el botón. Si no, no hagas nada y dejaré de escribirte.\n\nUn abrazo,\nCarlos" }, { id: nuevoId(), t: "boton", texto: "Sí, quiero seguir", url: "" }] })}`);
    return "Borrador creado";
  });
  if (!d) return <p className="em-mut">Cargando…</p>;
  const e = d.estados;
  return <section>
    <div className="em-kpis">
      <div><b>{nf(e.activo ?? 0)}</b><small>reciben tus emails</small></div><div><b>{nf(e.dormido ?? 0)}</b><small>dormidos: no abren</small></div>
      <div><b>{nf(e.rebote ?? 0)}</b><small>no existen o rebotan</small></div><div><b>{nf((e.baja ?? 0) + (e.queja ?? 0))}</b><small>bajas y spam</small></div>
    </div>
    <p className="em-mut">A los que rebotan, se dan de baja o marcan spam ya no se les escribe: de eso se encarga la app. Aquí decides qué hacer con los que nunca abren.</p>
    <div className="em-caja"><h2>Los que nunca abren</h2>
      <div className="em-regla"><span>No han abierto los últimos</span><select aria-label="Emails" value={n} disabled={!editor} onChange={(x) => regla(+x.target.value, dias)}>{[...new Set([5, 10, 15, 20, 30, n])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x} emails</option>)}</select>
        <span>y llevan al menos</span><select aria-label="Días" value={dias} disabled={!editor} onChange={(x) => regla(n, +x.target.value)}>{[...new Set([30, 60, 90, 120, 180, dias])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x} días sin abrir</option>)}</select></div>
      <p><b className="em-grande">{nf(d.dormibles)}</b> personas</p>
      {editor && <div className="em-fila">
        <button type="button" className="btn primary" disabled={!d.dormibles || ocupado} onClick={() => { if (window.confirm(`Se dejará de escribir a ${nf(d.dormibles)} personas. No se borran y puedes deshacerlo. ¿Seguimos?`)) void hacer(async () => `Hecho: ${nf(await limpiar(eid, n, dias))} personas dejan de recibir emails`); }}>Dejar de escribirles</button>
        <button type="button" className="btn" disabled={ocupado} onClick={intento}>Mandarles antes un último intento</button></div>}
      <label className="em-check"><input type="checkbox" checked={auto} disabled={!editor || ocupado} onChange={(x) => { const v = x.target.checked; setAuto(v); void hacer(async () => { try { await limpiezaAuto(eid, v, n, dias); } catch (err) { setAuto(!v); throw err; } return v ? "La limpieza se hará sola cada noche" : "Limpieza automática apagada"; }); }} />Hacerlo solo, cada noche</label>
      <small className="em-mut">Si alguien abre un email antiguo, hace clic o rellena un formulario, vuelve a recibir tus emails sin que hagas nada. Algunos móviles bloquean el aviso de apertura, así que puede haber gente que te lea y aquí salga como que no abre: por eso conviene el último intento.</small>
    </div>
    {!!e.dormido && <div className="em-fila"><Link className="btn" href="/emails?v=contactos&estado=dormido">Ver los dormidos</Link>
      {editor && <button type="button" className="btn ghost" disabled={ocupado} onClick={() => { if (window.confirm(`¿Volver a escribir a los ${nf(e.dormido ?? 0)} dormidos?`)) void hacer(async () => `${nf(await despertar(eid))} personas vuelven a recibir emails`); }}>Volver a escribirles a todos</button>}</div>}
  </section>;
}
