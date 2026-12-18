"use client";
// CRM › Duplicados: fichas que parecen la misma persona (mismo teléfono, email o Instagram, o mismo nombre con una ficha
// solo de email, p. ej. la del webinar, y otra solo de teléfono). Se unen con un clic: todo pasa a la que se queda.
// Las que el sistema ve claras (un contacto que trae el email de una y el teléfono de otra) ya se unen solas.
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Par = { a: string; b: string; motivo: string; a_nombre: string | null; a_datos: string; b_nombre: string | null; b_datos: string };

export function Duplicados({ empresa, aviso, alCerrar, alUnir }: { empresa: string; aviso: (t: string) => void; alCerrar: () => void; alUnir: () => void }) {
  const [l, setL] = useState<Par[] | null>(null);
  const [ocupado, setOcupado] = useState("");
  const [hechos, setHechos] = useState<Set<string>>(new Set());
  useEffect(() => {
    supabase().rpc("mkt_duplicados", { eid: empresa }).then(({ data, error }) => {
      if (error) { aviso("No se pudieron buscar duplicados: " + error.message); setL([]); } else setL((data ?? []) as Par[]);
    });
  }, [empresa, aviso]);
  const unir = async (p: Par, quedar: string, quitar: string) => {
    const k = p.a + p.b;
    setOcupado(k);
    const { error } = await supabase().rpc("mkt_unir_personas", { eid: empresa, quedar, quitar });
    setOcupado("");
    if (error) { aviso("No se pudo unir: " + error.message); return; }
    setHechos((h) => new Set(h).add(k).add(quitar));
    aviso("Fichas unidas");
    alUnir();
  };
  const pend = (l ?? []).filter((p) => !hechos.has(p.a + p.b) && !hechos.has(p.a) && !hechos.has(p.b));
  return (
    <div className="crm-dup">
      <div className="crm-dup-cab">
        <b>🔗 Posibles fichas duplicadas</b>
        <button type="button" className="btn mini" onClick={alCerrar}>Cerrar</button>
      </div>
      <small>Al unir, mensajes, llamadas, reservas y notas pasan a la ficha que eliges y la otra desaparece. Los datos que falten se completan con los de la otra. Cuando alguien da el email de una ficha y el teléfono de otra, se unen solas.</small>
      {!l ? <p className="crm-vacio">Buscando…</p> : !pend.length ? <p className="crm-vacio">No hay duplicados a la vista. 🎉</p> : pend.map((p) => (
        <div key={p.a + p.b} className="crm-dup-f">
          <span className="crm-dup-m">{p.motivo}</span>
          <div className="crm-dup-p"><Link href={`/crm/persona/${p.a}`} target="_blank">{p.a_nombre || "(sin nombre)"}</Link><small>{p.a_datos}</small>
            <button type="button" className="btn mini" disabled={!!ocupado} onClick={() => unir(p, p.a, p.b)}>Quedarme con esta</button></div>
          <div className="crm-dup-p"><Link href={`/crm/persona/${p.b}`} target="_blank">{p.b_nombre || "(sin nombre)"}</Link><small>{p.b_datos}</small>
            <button type="button" className="btn mini" disabled={!!ocupado} onClick={() => unir(p, p.b, p.a)}>Quedarme con esta</button></div>
        </div>
      ))}
    </div>
  );
}
