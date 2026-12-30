"use client";
// Menú de la clienta en papel (A4): vista previa a pantalla completa y, desde ella, imprimir o guardar como PDF.
// Lo que se ve son las hojas que salen. Va colgado de <body> para que al imprimir solo salga el menú, no el panel.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import M from "./motor";
import { GRUPOS, listaCompra } from "./compra";
import { ALTO, repartirHojas, type HojaDia } from "./hojas";
import { cantidadDe, Reparto } from "./piezas";
import "./imprimir.css";

type Parte = "semana" | "recetas" | "compra";
const PARTES: [Parte, string][] = [["semana", "La semana"], ["recetas", "Las recetas"], ["compra", "La lista de la compra"]];
function PlatoPapel({ m, r, sinCantidades }: { m: string; r: any; sinCantidades?: boolean }) {
  const olla = r.cuchara;
  const linea = (i: number) => { const f = M.byId(r.items[i][0]); return f && <li key={i}><span>{f.n}</span><b>{cantidadDe(r, i, sinCantidades)}</b></li>; };
  const ids: number[] = r.items.map((_: unknown, i: number) => i);
  return (
    <article className="ip-plato" data-m={m}>
      <header><small>{M.MN[m]}</small><h3>{r.name}</h3>{r.time && <span>{r.time}</span>}</header>
      <div className="ip-cols">
        <div>
          {olla && <p className="ip-olla">Para toda la olla ({olla.personas} raciones)</p>}
          <ul>{ids.filter((i) => !olla || i < olla.n).map(linea)}
            {r.veg?.length > 0 && <li><span>{r.veg.join(", ")}</span><b>libre</b></li>}</ul>
          {olla && ids.length > olla.n && <><p className="ip-olla">Aparte, para completar</p><ul>{ids.filter((i) => i >= olla.n).map(linea)}</ul></>}
        </div>
        <div>
          <ol>{(r.steps || []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ol>
          {r.sabor && <p>Sabor: {r.sabor}</p>}
          {olla && <Reparto r={r} sinCantidades={sinCantidades} />}
        </div>
      </div>
    </article>
  );
}

export function ImprimirMenu({ nombre, titulo, week, meals, sinCantidades, avisos, cerrar }: {
  nombre: string; titulo: string; week: any[]; meals: string[]; sinCantidades?: boolean; avisos: string[]; cerrar: () => void;
}) {
  const [partes, setPartes] = useState<Record<Parte, boolean>>({ semana: true, recetas: true, compra: true });
  const [hojas, setHojas] = useState<{ dias: HojaDia[][]; compra: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const medir = useRef<HTMLDivElement>(null);
  const compra = listaCompra(week, meals);

  // Se mide cada plato a tamaño normal para saber cuántas hojas ocupa cada día.
  useLayoutEffect(() => {
    let vivo = true;
    const calcular = () => {
      const caja = medir.current;
      if (!vivo || !caja) return;
      const alto = (e: Element) => e.getBoundingClientRect().height;
      const dias = [...caja.querySelectorAll("[data-dia]")].map((d) => {
        const platos = [...d.querySelectorAll<HTMLElement>("[data-m]")].map((p): [string, number] => [p.dataset.m!, alto(p)]);
        return repartirHojas(alto(d) - platos.reduce((a, [, h]) => a + h, 0), platos);
      });
      setHojas({ dias, compra: Math.min(1, Math.floor((ALTO / alto(caja.querySelector("[data-compra]")!)) * 100) / 100) });
    };
    document.fonts.ready.then(calcular);
    return () => { vivo = false; };
  }, [week, meals, sinCantidades]);

  useEffect(() => {
    const ajustar = () => setZoom(Math.min(1, (document.documentElement.clientWidth - 24) / 794));
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); };
    ajustar();
    window.addEventListener("resize", ajustar);
    document.addEventListener("keydown", tecla);
    return () => { window.removeEventListener("resize", ajustar); document.removeEventListener("keydown", tecla); };
  }, [cerrar]);

  // El título de la página es el nombre que propone el navegador al guardar en PDF.
  useEffect(() => {
    const antes = document.title;
    document.title = `${titulo} - ${nombre}`;
    document.body.classList.add("ip-abierto");
    return () => { document.title = antes; document.body.classList.remove("ip-abierto"); };
  }, [titulo, nombre]);

  const cab = (t: string) => <div className="ip-cab"><h2>{t}</h2><span>{nombre} · {titulo}</span></div>;
  const dia = (d: number, platos: string[]) => <>
    {cab(M.DAYS[d])}
    {platos.map((m) => <PlatoPapel key={m} m={m} r={week[d][m]} sinCantidades={sinCantidades} />)}
  </>;
  const conPlato = (d: number) => meals.filter((m) => week[d]?.[m]);
  const hojaCompra = <>
    {cab("Lista de la compra")}
    <div className="ip-compra">{GRUPOS.map(([g, l]) => {
      const its = compra.filter((a) => a.g === g);
      return its.length > 0 && <section key={g}><h3>{l}</h3><ul>{its.map((a) => <li key={a.key}><i /><span>{a.name}</span><b>{a.q}</b></li>)}</ul></section>;
    })}</div>
  </>;
  const algo = PARTES.some(([p]) => partes[p]);

  return createPortal(
    <div className="ip" role="dialog" aria-modal="true" aria-label="Vista previa del menú">
      <style>{"@page{size:A4 portrait;margin:12mm}"}</style>
      <div className="ip-barra">
        <div className="ip-fila">
          <button type="button" onClick={cerrar}>Cerrar</button>
          <div className="ip-partes">{PARTES.map(([p, l]) => <label key={p}><input type="checkbox" checked={partes[p]} onChange={() => setPartes({ ...partes, [p]: !partes[p] })} />{l}</label>)}</div>
          <button type="button" className="ip-ok" disabled={!hojas || !algo} onClick={() => window.print()}>Imprimir</button>
        </div>
        {avisos.length > 0 && <p role="alert">Antes de imprimir: {avisos.join("; ")}.</p>}
      </div>
      <div className="ip-hojas" style={{ "--ip-zoom": zoom } as React.CSSProperties}>
        {partes.semana && <section className="ip-hoja">
          <div className="ip-portada">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/marca/logo-email.png" alt="FITMANPOWER" />
            <div><h1>{nombre}</h1><p>{titulo}</p></div>
          </div>
          <table><thead><tr><th />{meals.map((m) => <th key={m}>{M.MN[m]}</th>)}</tr></thead>
            <tbody>{week.map((x, d) => <tr key={d}><th>{M.DAYS[d]}</th>{meals.map((m) => <td key={m}>{x?.[m]?.name || ""}</td>)}</tr>)}</tbody></table>
        </section>}
        {partes.recetas && hojas?.dias.map((hs, d) => hs.map((h, i) => <section key={d + "-" + i} className="ip-hoja" style={{ "--ip-escala": h.escala } as React.CSSProperties}>{dia(d, h.platos)}</section>))}
        {partes.compra && hojas && <section className="ip-hoja" style={{ "--ip-escala": hojas.compra } as React.CSSProperties}>{hojaCompra}</section>}
      </div>
      <div className="ip-medir" ref={medir} aria-hidden="true">
        {week.map((_, d) => <div key={d} data-dia={d}>{dia(d, conPlato(d))}</div>)}
        <div data-compra>{hojaCompra}</div>
      </div>
    </div>, document.body);
}
