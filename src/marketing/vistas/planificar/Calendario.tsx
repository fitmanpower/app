"use client";
// Vistas del calendario: mes, semana, tablero por estado y lista de lead magnets.
import Link from "next/link";
import { useMarketing } from "../../Contexto";
import { Chip, FilaLM, Tarjeta, soltarEn } from "../../componentes/Piezas";
import { claveCta, estadoDe, hoy, huecosLibres, idLM, leerHueco, lunes, pd, sumaDias, titulo, ymd, type Plan } from "../../logica/contenido";
import type { Pieza } from "../../tipos";

/** Huecos de la plantilla sin pieza ese día: se pulsan para crear la pieza ya rellenada. */
function Huecos({ dia, plan, ctas }: { dia: string; plan: Plan; ctas: string[] }) {
  const { lista, L, abrir } = useMarketing();
  if (dia < hoy()) return null;
  const delDia = lista.filter((p) => p.fecha === dia && p.estado !== "Descartado");
  return huecosLibres(plan, dia, delDia, ctas, L.ideas).map((x) => (
    <button key={x.f + "-" + x.d} className="gslot" type="button" title="Hueco de la plantilla: crear pieza"
      onClick={() => { const h = leerHueco(x.txt, ctas, L.ideas); abrir({ tipo: "ficha", id: null, fecha: dia, preset: { formato: h.formato || "Reel", tema: h.tema || null, cta: h.cta || null } }); }}>
      + {x.txt}
    </button>
  ));
}

const porTitulo = (a: Pieza, b: Pieza) => titulo(a).localeCompare(titulo(b));

export function Mes({ mes, list, plan, ctas }: { mes: Date; list: Pieza[]; plan: Plan; ctas: string[] }) {
  const { mover, abrir, editor } = useMarketing();
  const y = mes.getFullYear(), m = mes.getMonth(), h = hoy();
  const primero = new Date(y, m, 1), inicio = new Date(y, m, 1 - ((primero.getDay() + 6) % 7));
  const por: Record<string, Pieza[]> = {};
  for (const p of list) if (p.fecha) (por[p.fecha] ??= []).push(p);
  const dias: Date[] = [];
  for (let i = 0; i < 42; i++) { const d = new Date(inicio); d.setDate(inicio.getDate() + i); if (i === 35 && d.getMonth() !== m) break; dias.push(d); }
  return (
    <>
      <div className="dow">{["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => <div key={d}>{d}</div>)}</div>
      <div className="cal">
        {dias.map((d) => {
          const k = ymd(d), ps = (por[k] || []).sort(porTitulo);
          return (
            <div key={k} className={["day", d.getMonth() !== m && "out", k === h && "today", !ps.length && "none"].filter(Boolean).join(" ")} {...(editor ? soltarEn((id) => mover(id, k)) : {})}>
              <div className="dh">
                <span className="dn"><span className="wkd">{d.toLocaleDateString("es-ES", { weekday: "long" })} </span>{d.getDate()}</span>
                {editor && <button className="add" type="button" aria-label={`Nueva pieza el ${d.getDate()}`} onClick={() => abrir({ tipo: "ficha", id: null, fecha: k })}>+</button>}
              </div>
              {ps.map((p) => <Chip key={p.id} p={p} dia={k} />)}
              {editor && <Huecos dia={k} plan={plan} ctas={ctas} />}
            </div>
          );
        })}
      </div>
      <p className="meta" style={{ marginTop: 8 }}>⚠ = va tarde o urge; LM = lead magnet por preparar. Arrastra una pieza a otro día para moverla.</p>
    </>
  );
}

export function Semana({ dia, list, plan, ctas }: { dia: string; list: Pieza[]; plan: Plan; ctas: string[] }) {
  const { mover, abrir, editor } = useMarketing();
  const ini = lunes(dia), h = hoy();
  return (
    <div className="week">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const k = sumaDias(ini, i), d = pd(k), ps = list.filter((p) => p.fecha === k).sort(porTitulo);
        return (
          <section key={k} className={"wd" + (k === h ? " today" : "")} {...(editor ? soltarEn((id) => mover(id, k)) : {})}>
            <header><span>{d.toLocaleDateString("es-ES", { weekday: "long" })} {d.getDate()}</span>{k === h && <span className="tg">Hoy</span>}</header>
            {ps.map((p) => <Chip key={p.id} p={p} dia={k} />)}
            {editor && <Huecos dia={k} plan={plan} ctas={ctas} />}
            {editor && <button className="addd" type="button" onClick={() => abrir({ tipo: "ficha", id: null, fecha: k })}>+ Añadir</button>}
          </section>
        );
      })}
    </div>
  );
}

export function Tablero({ list, rango }: { list: Pieza[]; rango: number }) {
  const { P, cambiarEstado, editor } = useMarketing();
  const h = hoy(), hasta = rango ? sumaDias(h, rango) : "9999-12-31", desde = sumaDias(h, -14), viejo = sumaDias(h, -30);
  const columna = (p: Pieza) => (p.estado === "Reutilizar" ? P.pipe[P.reut] : P.pipe.includes(p.estado) ? p.estado : P.pipe[0]);
  const dentro = (p: Pieza) => (p.estado === "Publicado" ? !!p.fecha && p.fecha >= desde && p.fecha <= h : !p.fecha || (p.fecha <= hasta && p.fecha >= viejo));
  const sel = list.filter(dentro);
  return (
    <>
      <div className="board">
        {P.pipe.map((e) => {
          const ps = sel.filter((p) => columna(p) === e).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
          return (
            <section key={e} className="col" {...(editor ? soltarEn((id) => { const p = list.find((x) => x.id === id); if (p && estadoDe(P, p) !== e) cambiarEstado(id, e); }) : {})}>
              <header><b><span>{e}</span><span>{ps.length}</span></b><span>{P.ayuda[e]}</span></header>
              {ps.length ? ps.map((p) => <Tarjeta key={p.id} p={p} conFecha />) : <span className="meta" style={{ padding: 4 }}>Nada aquí</span>}
            </section>
          );
        })}
      </div>
      <p className="meta" style={{ marginTop: 8 }}>Arrastra una tarjeta a otra columna para cambiar su estado, o pulsa el paso en la tarjeta.</p>
    </>
  );
}

export function LeadMagnets() {
  const { lista, lms } = useMarketing();
  const h = hoy(), claves = new Map<string, { k: string; n: number; sig: string | null }>();
  for (const p of lista) {
    if (p.estado === "Descartado") continue;
    const k = claveCta(p.cta);
    if (!k) continue;
    const e = claves.get(k) || { k, n: 0, sig: null };
    e.n++;
    if (p.fecha && p.fecha >= h && (!e.sig || p.fecha < e.sig)) e.sig = p.fecha;
    claves.set(k, e);
  }
  for (const l of lms.values()) { const k = claveCta(l.cta); if (k && !claves.has(k)) claves.set(k, { k, n: 0, sig: null }); }
  const arr = [...claves.values()].sort((a, b) => (a.sig ? 0 : 1) - (b.sig ? 0 : 1) || String(a.sig).localeCompare(String(b.sig)) || b.n - a.n);
  const est = (k: string) => lms.get(idLM(k))?.estado || "";
  const n = (f: (e: string) => boolean) => arr.filter((x) => f(est(x.k))).length;
  return (
    <>
      <p className="sub">Cada palabra clave (CTA) entrega algo: una guía, una clase, un test… Marca si ya existe o si hay que prepararlo. Así cada pieza del calendario avisa si su lead magnet no está. Las páginas, sus respuestas y los casos de éxito están en <Link href="/marketing/lead-magnets">Marketing › Lead magnets</Link>.</p>
      <div className="lmsum">
        <span className="pill bad">⚠ {n((e) => e === "Por preparar")} por preparar</span>
        <span className="pill">{n((e) => !e)} sin marcar</span>
        <span className="pill good">✓ {n((e) => e === "Listo")} listos</span>
      </div>
      <div className="lml">{arr.length ? arr.map((x) => <FilaLM key={x.k} clave={x.k} conUsos />) : <div className="empty">Aún no hay piezas con CTA.</div>}</div>
    </>
  );
}
