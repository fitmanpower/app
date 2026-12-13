import { VistaFicha } from "@/clientes/VistaFicha";
import "@/clientes/clientes.css";

export default async function PaginaCliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main><VistaFicha id={Number(id)} /></main>;
}
