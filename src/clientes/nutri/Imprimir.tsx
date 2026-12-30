"use client";
// Menú de la clienta en papel (A4), con la estructura del documento de entrega de FITMANPOWER: una hoja por comida con sus 7
// opciones para elegir, instrucciones, equivalencias, preguntas frecuentes y lista de la compra. Primero se ve a pantalla completa, tal como sale.
// Va colgado de <body> para que al imprimir solo salga el menú, no el panel.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import M from "./motor";
import { listaCompra } from "./compra";
import { escalaQueCabe, PARTIDA, repartirHojas } from "./hojas";
import { cantidadDe, Reparto } from "./piezas";
import { ComerFuera, Equivalencias, Instrucciones, Preguntas } from "./GuiaMenu";
import "./imprimir.css";

type Parte = "menu" | "instrucciones" | "equivalencias" | "preguntas" | "compra";
const PARTES: [Parte, string][] = [["menu", "Menú"], ["instrucciones", "Instrucciones"], ["equivalencias", "Equivalencias"], ["preguntas", "Preguntas frecuentes"], ["compra", "Lista de la compra"]];
const COLUMNAS: [string, string][] = [["V", "Vegetales y libres"], ["P", "Proteínas"], ["C", "Carbohidratos"], ["G", "Grasas"], ["D", "De despensa: mira si ya lo tienes"]];
/** Libres que no son vegetales: aquí la cantidad de la receta sí orienta. */
const CON_CANTIDAD = /limon|lima|caldo|edulcorante|sirope|jengibre|perejil|cilantro|fresa|zumo|vinagre|salsa/;

function cantidad(r: any, i: number, sinCantidades?: boolean) {
  const f = M.byId(r.items[i][0]), enOlla = r.cuchara && i < r.cuchara.n;
  if (f.libre && !f.pizca && !enOlla && (sinCantidades || !CON_CANTIDAD.test(M.norm(f.n)))) return "Libre";
  return cantidadDe(r, i, sinCantidades);
}

function Ingredientes({ r, sinCantidades }: { r: any; sinCantidades?: boolean }) {
  const olla = r.cuchara, ids: number[] = r.items.map((_: unknown, i: number) => i).filter((i: number) => M.byId(r.items[i][0]));
  const linea = (i: number) => <li key={i}><span>{M.byId(r.items[i][0]).n}</span><b>{cantidad(r, i, sinCantidades)}</b></li>;
  return <>
    {olla && <p className="ip-olla">Para toda la olla ({olla.personas} raciones)</p>}
    <ul>{ids.filter((i) => !olla || i < olla.n).map(linea)}{r.veg?.length > 0 && <li><span>{r.veg.join(", ")}</span><b>Libre</b></li>}</ul>
    {olla && ids.some((i) => i >= olla.n) && <><p className="ip-olla">Aparte, para completar</p><ul>{ids.filter((i) => i >= olla.n).map(linea)}</ul></>}
  </>;
}

export function ImprimirMenu({ nombre, titulo, week, meals, sinCantidades, avisos, cerrar }: {
  nombre: string; titulo: string; week: any[]; meals: string[]; sinCantidades?: boolean; avisos: string[]; cerrar: () => void;
}) {
  // Con el menú «sin cantidades», las tablas de equivalencias (todo gramos) no salen si no se marcan.
  const [partes, setPartes] = useState<Record<Parte, boolean>>({ menu: true, instrucciones: true, equivalencias: !sinCantidades, preguntas: true, compra: true });
  const [hojas, setHojas] = useState<{ comidas: Record<string, { escala: number; hojas: number[][]; dos?: boolean }>; fijas: Record<string, number> } | null>(null);
  const [zoom, setZoom] = useState(1);
  const medir = useRef<HTMLDivElement>(null);
  const compra = listaCompra(week, meals);

  // Se mide todo a tamaño normal para saber cuántas hojas ocupa el menú y cuánto hay que ajustar la letra.
  useLayoutEffect(() => {
    let vivo = true;
    const calcular = () => {
      const caja = medir.current;
      if (!vivo || !caja) return;
      const alto = (e: Element) => e.getBoundingClientRect().height;
      const con = (e: HTMLElement) => (x: number) => { e.style.setProperty("--ip-escala", String(x)); return alto(e); };
      const todas = (q: string) => [...caja.querySelectorAll<HTMLElement>(q)];
      const comidas = Object.fromEntries(todas("[data-comida]").map((e) => {
        const ops = [...e.querySelectorAll<HTMLElement>("[data-d]")], escala = escalaQueCabe(con(e));
        if (escala) return [e.dataset.comida!, { escala, hojas: [ops.map((o) => +o.dataset.d!)] }];
        // Recetas largas: en dos columnas entra más, y así la comida sigue en una sola hoja.
        e.classList.add("ip-dos");
        const dos = escalaQueCabe(con(e));
        e.classList.remove("ip-dos");
        if (dos) return [e.dataset.comida!, { escala: dos, dos: true, hojas: [ops.map((o) => +o.dataset.d!)] }];
        const total = con(e)(PARTIDA), altos = ops.map((o): [number, number] => [+o.dataset.d!, alto(o)]);
        return [e.dataset.comida!, { escala: PARTIDA, hojas: repartirHojas(total - altos.reduce((x, [, h]) => x + h, 0), altos) }];
      }));
      const fijas = Object.fromEntries(todas("[data-fija]").map((e) => [e.dataset.fija!, escalaQueCabe(con(e)) ?? PARTIDA]));
      setHojas({ comidas, fijas });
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
    document.title = `${nombre} - ${titulo}`;
    document.body.classList.add("ip-abierto");
    return () => { document.title = antes; document.body.classList.remove("ip-abierto"); };
  }, [titulo, nombre]);

  // eslint-disable-next-line @next/next/no-img-element
  const logo = <img src="/marca/logo-email.png" alt="FITMANPOWER" />;
  const comida = (m: string, dias: number[]) => <>
    <header className="ip-cab">{logo}<h1>{M.MN[m]}</h1><p><b>{nombre}</b>{titulo}</p></header>
    <p className="ip-elige">Elige una de estas opciones cada día. Puedes repetir la que más te guste.</p>
    <div className="ip-opciones">{dias.map((d) => { const r = week[d][m]; return (
      <article key={d} className="ip-opcion" data-d={d}>
        <b className="ip-n">Opción<span>{d + 1}</span></b>
        <h3>{r.name}{r.time && <small>{r.time}</small>}</h3>
        <div className="ip-ing"><Ingredientes r={r} sinCantidades={sinCantidades} /></div>
        <div className="ip-prep"><ol>{(r.steps || []).map((s: string, j: number) => <li key={j}>{s}</li>)}</ol>{r.sabor && <p>Sabor: {r.sabor}</p>}{r.cuchara && <Reparto r={r} sinCantidades={sinCantidades} />}</div>
      </article>); })}</div>
  </>;
  const conPlato = (m: string) => week.map((_, d) => d).filter((d) => week[d]?.[m]);
  const comidas = meals.filter((m) => conPlato(m).length);
  const FIJAS: [string, Parte, React.ReactNode][] = [
    ["instrucciones", "instrucciones", <Instrucciones key="i" sinCantidades={sinCantidades} />],
    ["equivalencias", "equivalencias", <Equivalencias key="e" />],
    ["preguntas", "preguntas", <Preguntas key="p" />],
    ["fuera", "preguntas", <ComerFuera key="f" />],
    ["compra", "compra", <div key="c">
      <header className="ip-cab">{logo}<h1>Tu lista de la compra</h1><p><b>{nombre}</b>{titulo}</p></header>
      <p className="ip-elige">Lleva lo necesario para preparar todas las opciones una vez. Si vas a repetir o a saltarte alguna, compra solo lo de las que elijas.</p>
      <div className="ip-lc">{COLUMNAS.map(([g, l]) => <section key={g} className={"g" + g}><h3>{l}</h3><ul>{compra.filter((a) => a.g === g).map((a) => <li key={a.key}><i /><span>{a.name}</span><b>{a.q}</b></li>)}</ul></section>)}</div>
    </div>],
  ];
  const escala = (x: number) => ({ "--ip-escala": x } as React.CSSProperties);

  return createPortal(
    <div className="ip" role="dialog" aria-modal="true" aria-label="Vista previa del menú">
      <style>{"@page{size:A4 portrait;margin:12mm}"}</style>
      <div className="ip-barra">
        <div className="ip-fila">
          <button type="button" onClick={cerrar}>Cerrar</button>
          <div className="ip-partes">{PARTES.map(([p, l]) => <label key={p}><input type="checkbox" checked={partes[p]} onChange={() => setPartes({ ...partes, [p]: !partes[p] })} />{l}</label>)}</div>
          <button type="button" className="ip-ok" disabled={!hojas || !PARTES.some(([p]) => partes[p])} onClick={() => window.print()}>Imprimir</button>
        </div>
        {avisos.length > 0 && <p role="alert">Antes de imprimir: {avisos.join("; ")}.</p>}
      </div>
      <div className="ip-hojas" style={{ "--ip-zoom": zoom } as React.CSSProperties}>
        {partes.menu && hojas && comidas.map((m) => hojas.comidas[m]?.hojas.map((dias, i) => <section key={m + i} className={"ip-hoja ip-menu" + (hojas.comidas[m].dos ? " ip-dos" : "")} style={escala(hojas.comidas[m].escala)}>{comida(m, dias)}</section>))}
        {hojas && FIJAS.filter(([, p]) => partes[p]).map(([id, , x]) => <section key={id} className={"ip-hoja ip-" + id} style={escala(hojas.fijas[id])}>{x}</section>)}
      </div>
      <div className="ip-medir" ref={medir} aria-hidden="true">
        {comidas.map((m) => <div key={m} className="ip-menu" data-comida={m}>{comida(m, conPlato(m))}</div>)}
        {FIJAS.map(([id, , x]) => <div key={id} className={"ip-" + id} data-fija={id}>{x}</div>)}
      </div>
    </div>, document.body);
}
