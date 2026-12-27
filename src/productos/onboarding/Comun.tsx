"use client";
// Piezas comunes del apartado Onboarding.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useEditaContratos } from "../contratos/VistaContratos";
import { enlaceWhatsApp } from "../contratos/elegir";

export const useEdita = useEditaContratos;
/** Onboardings y explicaciones los cambia quien define los productos; los demás solo ven el avance de sus clientes. */
export function SubMenu() {
  const r = usePathname(), edita = useEdita(), B = "/productos/onboarding";
  const ps = [...(edita ? [{ h: B, t: "Onboardings" }] : []), { h: B + "/clientes", t: "Clientes" }, ...(edita ? [{ h: B + "/guias", t: "Explicaciones gráficas" }] : [])];
  return ps.length > 1 ? <nav className="ct-filtros" aria-label="Onboarding"><div>{ps.map((p) => <Link key={p.h} href={p.h} className="ob-tab" aria-current={r === p.h ? "page" : undefined}>{p.t}</Link>)}</div></nav> : null;
}
export function EnlaceOnb({ enlace, nombre, telefono }: { enlace: string; nombre: string; telefono: string | null }) {
  const [ok, setOk] = useState<boolean | null>(null), texto = `¡Hola, ${nombre.trim().split(" ")[0]}! Aquí tienes tus primeros pasos. Los puedes hacer desde el móvil: ${enlace}`;
  return <div className="ct-enlace"><input readOnly value={enlace} onFocus={(e) => e.target.select()} aria-label="Enlace del cliente" />
    <div className="pr-acc"><button type="button" className="btn mini" onClick={() => void navigator.clipboard.writeText(enlace).then(() => setOk(true), () => setOk(false))}>{ok ? "✓ Copiado" : "Copiar enlace"}</button><a className="btn mini" href={enlaceWhatsApp(telefono, texto)} target="_blank" rel="noreferrer">Abrir WhatsApp con el mensaje</a></div>
    {ok === false && <p className="cl-error">No se pudo copiar: cópialo del recuadro.</p>}</div>;
}
