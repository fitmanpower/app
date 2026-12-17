import { Grabacion } from "@/crm/vistas/Grabacion";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Grabacion id={id} />;
}
