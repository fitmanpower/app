import { Suspense } from "react";
import { Prueba } from "@/landings/publico/Prueba";
import { CSS_LANDING } from "@/landings/estilos";

// Vista previa del borrador (solo con sesión del equipo): /p/<slug>?prueba=1 (proxy.ts la trae aquí). &v=b = versión B del test.
export const metadata = { robots: { index: false } };

export default function PaginaBorrador({ params }: { params: Promise<{ slug: string }> }) {
  return <><style dangerouslySetInnerHTML={{ __html: CSS_LANDING }} /><Suspense fallback={null}><Prueba params={params} /></Suspense></>;
}
