// Markdown sencillo para las respuestas del asistente: párrafos, **negrita**, *cursiva*, `código`, enlaces, listas y tablas.
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

function enLinea(s: string, k = 0): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;
  let i = 0, m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > i) out.push(s.slice(i, m.index));
    const x = m[0];
    const key = `${k}-${m.index}`;
    if (x.startsWith("**")) out.push(<b key={key}>{x.slice(2, -2)}</b>);
    else if (x.startsWith("`")) out.push(<code key={key}>{x.slice(1, -1)}</code>);
    else if (x.startsWith("[")) {
      const t = x.slice(1, x.indexOf("]")), u = x.slice(x.indexOf("(") + 1, -1);
      out.push(u.startsWith("/") ? <Link key={key} href={u}>{t}</Link>
        : /^https?:\/\//.test(u) ? <a key={key} href={u} target="_blank" rel="noopener noreferrer">{t}</a> : t);
    } else out.push(<i key={key}>{x.slice(1, -1)}</i>);
    i = m.index + x.length;
  }
  if (i < s.length) out.push(s.slice(i));
  return out;
}

export function Md({ texto }: { texto: string }) {
  const lineas = texto.replace(/\r/g, "").split("\n");
  const bloques: ReactNode[] = [];
  for (let i = 0; i < lineas.length;) {
    const l = lineas[i];
    if (!l.trim()) { i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const filas: string[][] = [];
      while (i < lineas.length && /^\s*\|.*\|\s*$/.test(lineas[i])) {
        const celdas = lineas[i].trim().slice(1, -1).split("|").map((c) => c.trim());
        if (!celdas.every((c) => /^:?-{2,}:?$/.test(c))) filas.push(celdas);
        i++;
      }
      bloques.push(<div key={i} className="asis-tabla"><table><thead><tr>{filas[0]?.map((c, j) => <th key={j}>{enLinea(c)}</th>)}</tr></thead>
        <tbody>{filas.slice(1).map((f, r) => <tr key={r}>{f.map((c, j) => <td key={j}>{enLinea(c)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    const lista = /^\s*([-*•]|\d+[.)])\s+/;
    if (lista.test(l)) {
      const ord = /^\s*\d/.test(l);
      const items: string[] = [];
      while (i < lineas.length && lista.test(lineas[i])) { items.push(lineas[i].replace(lista, "")); i++; }
      const Li = items.map((x, j) => <li key={j}>{enLinea(x, j)}</li>);
      bloques.push(ord ? <ol key={i}>{Li}</ol> : <ul key={i}>{Li}</ul>);
      continue;
    }
    const h = /^#{1,4}\s+(.*)$/.exec(l);
    if (h) { bloques.push(<p key={i} className="asis-h"><b>{enLinea(h[1])}</b></p>); i++; continue; }
    const par: string[] = [];
    while (i < lineas.length && lineas[i].trim() && !lista.test(lineas[i]) && !/^\s*\|/.test(lineas[i]) && !/^#{1,4}\s/.test(lineas[i])) { par.push(lineas[i]); i++; }
    bloques.push(<p key={i}>{par.map((x, j) => <Fragment key={j}>{j > 0 && <br />}{enLinea(x, j)}</Fragment>)}</p>);
  }
  return <>{bloques}</>;
}
