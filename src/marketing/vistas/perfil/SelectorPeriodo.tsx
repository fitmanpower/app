"use client";
import { useState } from "react";
import type { Periodo } from "../../logica/perfil";

const hoyISO = () => new Date().toLocaleDateString("sv-SE");
const haceISO = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv-SE");

export function SelectorPeriodo({ valor, onCambio, onError }: { valor: Periodo; onCambio: (p: Periodo) => void; onError: (t: string) => void }) {
  const pers = "desde" in valor;
  const [d, setD] = useState(pers ? valor.desde : haceISO(29));
  const [h, setH] = useState(pers ? valor.hasta : hoyISO());
  const [abierto, setAbierto] = useState(pers);
  return (
    <>
      <div className="pper">
        {[7, 30, 90].map((n) => (
          <button key={n} type="button" aria-pressed={!abierto && "dias" in valor && valor.dias === n} onClick={() => { setAbierto(false); onCambio({ dias: n }); }}>{n} días</button>
        ))}
        <button type="button" aria-pressed={abierto} onClick={() => setAbierto(true)}>Personalizado</button>
      </div>
      {abierto && (
        <form className="pcus" onSubmit={(e) => { e.preventDefault(); if (!d || !h || h < d) { onError("Elige un «desde» anterior o igual al «hasta»."); return; } onCambio({ desde: d, hasta: h }); }}>
          <label>Desde <input type="date" value={d} onChange={(e) => setD(e.target.value)} required /></label>
          <label>Hasta <input type="date" value={h} onChange={(e) => setH(e.target.value)} required /></label>
          <button className="btn" type="submit">Aplicar</button>
        </form>
      )}
    </>
  );
}
