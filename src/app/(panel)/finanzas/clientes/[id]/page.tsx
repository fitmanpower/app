import { FichaFinanzas } from "@/finanzas/FichaFinanzas";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) { return <FichaFinanzas id={(await params).id} />; }
