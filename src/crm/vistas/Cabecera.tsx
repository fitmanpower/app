"use client";
// Cabecera del CRM: una pestaña por puesto (Todos, Setting, Llamadas, Grabaciones, Clientes). Cada uno ve solo las suyas.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { etapaDe } from "../tipos";

export const VISTAS = [
  { k: "crm_todos", href: "/crm/todos", t: "Todas las personas" },
  { k: "crm_setting", href: "/crm/setting", t: "Setting" },
  { k: "crm_llamadas", href: "/crm/llamadas", t: "Llamadas" },
  { k: "crm_grabaciones", href: "/crm/grabaciones", t: "Grabaciones" },
  { k: "crm_clientes", href: "/crm/clientes", t: "Clientes" },
];
export const useVistasCrm = () => { const { sesion } = useMarketing(); return VISTAS.filter((v) => sesion.apartados.includes(v.k)); };
/** Apartados del CRM que tiene quien ha entrado (sin repetir). */
export const useApartadosCrm = () => [...new Set(useVistasCrm().map((v) => v.k))];

export function Cabecera({ extra }: { extra?: React.ReactNode }) {
  const ruta = usePathname();
  const vistas = useVistasCrm();
  return (
    <div className="crm-cab">
      <h1>CRM</h1>
      {vistas.length > 1 && (
        <nav className="crm-tabs">
          {vistas.map((v) => <Link key={v.href} href={v.href} className={"crm-tab" + (ruta.startsWith(v.href) ? " on" : "")}>{v.t}</Link>)}
        </nav>
      )}
      <span style={{ flex: 1 }} />
      {extra}
    </div>
  );
}

export function Etapa({ k }: { k: string }) {
  const e = etapaDe(k);
  return <span className="crm-chip" style={{ color: e.c, background: e.c + "1f" }}><i />{e.t}</span>;
}
export function Chip({ t, c }: { t: string | null; c: string }) {
  if (!t) return <span className="m">—</span>;
  return <span className="crm-chip" style={{ color: c, background: c + "1f" }}><i />{t}</span>;
}
export function Paginas({ pagina, total, por, ir }: { pagina: number; total: number; por: number; ir: (p: number) => void }) {
  const ult = Math.max(0, Math.ceil(total / por) - 1);
  if (total <= por) return null;
  return (
    <div className="crm-pag">
      <button className="btn" disabled={pagina === 0} onClick={() => ir(pagina - 1)}>‹ Anterior</button>
      <span className="crm-tot">Página {pagina + 1} de {ult + 1}</span>
      <button className="btn" disabled={pagina >= ult} onClick={() => ir(pagina + 1)}>Siguiente ›</button>
    </div>
  );
}
/** Valor con retraso (para buscar mientras se escribe sin pedir en cada tecla). */
export function useRetraso<T>(v: T, ms = 350): T {
  const [x, setX] = useState(v);
  useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return x;
}
