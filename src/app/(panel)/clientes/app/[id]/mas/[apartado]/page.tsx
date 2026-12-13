import { AppMas } from "@/clientes/vistas/app/Pantallas";

export default async function Page({ params }: { params: Promise<{ id: string; apartado: string }> }) {
  const { id, apartado } = await params;
  return <AppMas key={id + apartado} cid={id} apartado={apartado} />;
}
