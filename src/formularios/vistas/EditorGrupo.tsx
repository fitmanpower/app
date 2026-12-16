"use client";
// Editor de condiciones: «si responde A y además B…». Sirve para mostrar/ocultar, saltos, puntos condicionales y finales.
import { OPS, esPantalla, type Condicion, type Contenido, type Grupo, type Op, type Pregunta } from "../motor";

type Fuente = { id: string; t: string; p?: Pregunta };

/** Preguntas (y campos ocultos) que se pueden usar en una condición: las anteriores a `hasta` (o todas). */
export function fuentes(c: Contenido, hasta?: string, incluirPropia = false): Fuente[] {
  const out: Fuente[] = [];
  for (const p of c.preguntas) {
    if (p.id === hasta && !incluirPropia) break;
    if (!esPantalla(p)) out.push({ id: p.id, t: p.titulo || "(sin título)", p });
    if (p.id === hasta) break;
  }
  for (const o of c.ocultos ?? []) out.push({ id: o.id, t: `Oculto: ${o.nombre}` });
  return out;
}

const tipoDato = (p?: Pregunta): "opciones" | "numero" | "texto" =>
  !p ? "texto" : p.opciones?.length ? "opciones" : ["numero", "escala", "opinion"].includes(p.tipo) ? "numero" : "texto";

export function EditorGrupo({ g, onCambio, c, hasta, incluirPropia, vacio = "Siempre" }: {
  g: Grupo | null | undefined; onCambio: (g: Grupo | null) => void; c: Contenido; hasta?: string; incluirPropia?: boolean; vacio?: string;
}) {
  const fs = fuentes(c, hasta, incluirPropia);
  const grupo: Grupo = g ?? { modo: "todas", c: [] };
  const poner = (cs: Condicion[], modo = grupo.modo) => onCambio(cs.length ? { modo, c: cs } : null);
  const cambiar = (i: number, x: Partial<Condicion>) => poner(grupo.c.map((k, j) => (j === i ? { ...k, ...x } : k)));
  const nueva = (): Condicion | null => {
    const f = fs[0];
    if (!f) return null;
    const td = tipoDato(f.p);
    return { p: f.id, op: td === "numero" ? "mayor" : "es", v: td === "opciones" ? f.p!.opciones![0].id : td === "numero" ? 0 : "" };
  };

  if (!fs.length) return <p className="frm-mut">No hay preguntas antes de esta para poner condiciones.</p>;
  return (
    <div className="frm-grupo">
      {!grupo.c.length && <span className="frm-mut">{vacio}</span>}
      {grupo.c.map((k, i) => {
        const f = fs.find((x) => x.id === k.p);
        const td = tipoDato(f?.p);
        const ops = OPS.filter((o) => o.para === "todas" || o.para === td);
        return (
          <div key={i} className="frm-cond">
            <span className="frm-cond-y">{i === 0 ? "Si" : grupo.modo === "todas" ? "y" : "o"}</span>
            <select value={k.p} onChange={(e) => {
              const nf = fs.find((x) => x.id === e.target.value);
              const ntd = tipoDato(nf?.p);
              cambiar(i, { p: e.target.value, op: ntd === "numero" ? "mayor" : "es", v: ntd === "opciones" ? nf!.p!.opciones![0].id : ntd === "numero" ? 0 : "" });
            }}>
              {fs.map((x) => <option key={x.id} value={x.id}>{x.t.slice(0, 60)}</option>)}
              {!f && <option value={k.p}>(pregunta borrada)</option>}
            </select>
            <select value={k.op} onChange={(e) => cambiar(i, { op: e.target.value as Op })}>
              {ops.map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}
            </select>
            {!["respondida", "vacia"].includes(k.op) && (td === "opciones" ? (
              <select value={String(k.v ?? "")} onChange={(e) => cambiar(i, { v: e.target.value })}>
                {f?.p?.opciones?.map((o) => <option key={o.id} value={o.id}>{o.t.slice(0, 50) || "(sin texto)"}</option>)}
              </select>
            ) : td === "numero" ? (
              <>
                <input type="number" value={k.v == null ? "" : Number(k.v)} onChange={(e) => cambiar(i, { v: e.target.value === "" ? null : Number(e.target.value) })} />
                {k.op === "entre" && <><span>y</span><input type="number" value={k.v2 == null ? "" : Number(k.v2)} onChange={(e) => cambiar(i, { v2: e.target.value === "" ? null : Number(e.target.value) })} /></>}
              </>
            ) : (
              <input type="text" value={String(k.v ?? "")} onChange={(e) => cambiar(i, { v: e.target.value })} placeholder="texto" />
            ))}
            <button type="button" className="frm-x" aria-label="Quitar condición" onClick={() => poner(grupo.c.filter((_, j) => j !== i))}>×</button>
          </div>
        );
      })}
      <div className="frm-grupo-acc">
        <button type="button" className="btn mini" onClick={() => { const n = nueva(); if (n) poner([...grupo.c, n]); }}>+ Condición</button>
        {grupo.c.length > 1 && (
          <select value={grupo.modo} onChange={(e) => poner(grupo.c, e.target.value as Grupo["modo"])} aria-label="Cómo se combinan">
            <option value="todas">Tienen que cumplirse todas (y)</option>
            <option value="alguna">Basta con una (o)</option>
          </select>
        )}
      </div>
    </div>
  );
}

/** Texto corto de un grupo, para resúmenes («Si Experiencia es Ninguna y Horas…»). */
export function resumenGrupo(g: Grupo | null | undefined, c: Contenido): string {
  if (!g?.c?.length) return "";
  const t = (k: Condicion) => {
    const p = c.preguntas.find((x) => x.id === k.p);
    const nom = p?.titulo || c.ocultos?.find((o) => o.id === k.p)?.nombre || "?";
    const op = OPS.find((o) => o.k === k.op)?.t ?? k.op;
    const v = p?.opciones?.find((o) => o.id === k.v)?.t ?? k.v;
    return `«${nom.slice(0, 40)}» ${op}${["respondida", "vacia"].includes(k.op) ? "" : ` ${v ?? ""}${k.op === "entre" ? ` y ${k.v2}` : ""}`}`;
  };
  return "Si " + g.c.map(t).join(g.modo === "todas" ? " y " : " o ");
}
