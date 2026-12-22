"use client";
// Barra «🔤 Variables» en los textos de una campaña: las del lanzamiento de su embudo, las suyas y, si aún no va con ningún lanzamiento, elegirlo aquí mismo.
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { cuando, leerLanzProximos, unir } from "@/marketing/embudos/lanzamientos";
import { ConVariables } from "@/marketing/vistas/embudos/Variables";
import { heredada, varsCampana, type Campana } from "./datos";
import type { Datos } from "./VistaComunidades";

export function VarsCampana({ d, c, children }: { d: Datos; c: Campana; children: React.ReactNode }) {
  // Lo que ya da el lanzamiento no se repite; lo propio de la comunidad, sí.
  const extra = varsCampana(c).filter((v) => !v.embudo && !(v.auto && v.k in (c.vars_embudo ?? {})));
  return <ConVariables edicion={c.edicion_id} extra={extra} elegir={<Elegir d={d} c={c} />} alCambiar={() => void d.recargar()}>{children}</ConVariables>;
}

function Elegir({ d, c }: { d: Datos; c: Campana }) {
  const { sesion, aviso } = useMarketing();
  const [ls, setLs] = useState<{ id: string; nombre: string; embudo: string; primera: string }[] | null>(null);
  useEffect(() => { leerLanzProximos(sesion.empresaId).then(setLs, () => setLs([])); }, [sesion.empresaId]);
  if (ls && !ls.length) return <p className="va-ley">Para tener variables que cambian solas, crea un lanzamiento con fechas en Marketing › Embudos › 🔁 Recurrencia.</p>;
  return <label>¿De qué lanzamiento salen las fechas y variables?<select value="" disabled={!ls} onChange={async (e) => {
    const l = ls?.find((x) => x.id === e.target.value);
    if (!l || !window.confirm(`Las fechas de las clases y las variables de «${c.nombre}» saldrán de «${l.nombre}», y sus mensajes programados se moverán con ellas. Lo que ya tenga con otro valor se respeta. ¿Unirla?`)) return;
    try { await unir("comunidades", c.id, l.id); await d.recargar(); aviso("Unida al lanzamiento"); } catch (x) { aviso((x as Error).message); }
  }}><option value="">{ls ? "Elige un lanzamiento…" : "Cargando…"}</option>{ls?.map((l) => <option key={l.id} value={l.id}>{l.embudo} · {l.nombre} ({cuando(l.primera)})</option>)}</select></label>;
}
