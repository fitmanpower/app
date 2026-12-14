import { Suspense } from "react";
import { Ficha } from "@/crm/vistas/Ficha";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><Ficha id={id} /></Suspense>;
}
