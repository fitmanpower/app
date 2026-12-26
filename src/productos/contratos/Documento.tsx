// El contrato tal como se lee: texto con sus variables puestas y, al final, las dos firmas.
import { useMemo } from "react";
import { bloques } from "@/formularios/rico-texto";
import { RicoBloques } from "@/formularios/rico";
import { rellenar, type Valores } from "./contrato";

/* eslint-disable @next/next/no-img-element -- las firmas son imágenes incrustadas (data:) */
export function Documento({ texto, valores, empresa, cliente }: {
  texto: string; valores: Valores; empresa?: { firmante?: string; cargo?: string; firma?: string }; cliente?: { nombre: string; firma?: string; cuando?: string };
}) {
  const doc = useMemo(() => rellenar(bloques(texto), valores), [texto, valores]);
  return (
    <article className="ct-doc">
      <RicoBloques bloques={doc} />
      {(empresa || cliente) && <div className="ct-firmas">
        <div><small>La empresa</small><span className="ct-firma-img">{empresa?.firma && <img src={empresa.firma} alt="Firma de la empresa" />}</span><b>{empresa?.firmante}</b><span>{empresa?.cargo}</span></div>
        <div><small>El cliente</small><span className="ct-firma-img">{cliente?.firma && <img src={cliente.firma} alt="Firma del cliente" />}</span><b>{cliente?.nombre}</b><span>{cliente?.cuando}</span></div>
      </div>}
    </article>
  );
}
