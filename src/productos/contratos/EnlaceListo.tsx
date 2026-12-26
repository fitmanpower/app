"use client";
// El enlace para firmar, listo para mandárselo al cliente.
import { useState } from "react";
import { enlaceWhatsApp } from "./elegir";

export function EnlaceListo({ enlace, nombre, programa, telefono }: { enlace: string; nombre: string; programa: string; telefono?: string | null }) {
  const [copiado, setCopiado] = useState<boolean | null>(null);
  const texto = `¡Hola, ${nombre.trim().split(" ")[0]}! Aquí tienes tu contrato de ${programa}. Léelo y fírmalo desde el móvil, son dos minutos: ${enlace}`;
  return (
    <div className="ct-enlace">
      <p><b>Contrato listo.</b> Mándale este enlace a {nombre}. Ya cuenta como enviado.</p>
      <input readOnly value={enlace} onFocus={(e) => e.target.select()} aria-label="Enlace para firmar" />
      <div className="pr-acc"><button type="button" className="btn primary" onClick={() => void navigator.clipboard.writeText(enlace).then(() => setCopiado(true), () => setCopiado(false))}>{copiado ? "✓ Copiado" : "Copiar enlace"}</button>
        <a className="btn" href={enlaceWhatsApp(telefono, texto)} target="_blank" rel="noreferrer">Abrir WhatsApp con el mensaje</a></div>
      {copiado === false && <p className="cl-error">No se pudo copiar: cópialo del recuadro.</p>}
    </div>
  );
}
