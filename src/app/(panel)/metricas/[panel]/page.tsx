import { notFound } from "next/navigation";
import { VistaPanel } from "@/metricas/VistaPanel";
import { VistaMarketing } from "@/metricas/VistaMarketing";

const PANELES = ["finanzas", "setting", "closing", "servicio"] as const;

export default async function PaginaMetricas({ params }: { params: Promise<{ panel: string }> }) {
  const { panel } = await params;
  if (panel === "marketing") return <main><VistaMarketing /></main>;
  const p = PANELES.find((x) => x === panel);
  if (!p) notFound();
  return <main><VistaPanel key={p} id={p} /></main>;
}
