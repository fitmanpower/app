import { Grupo } from "@/clientes/vistas/Organizacion";

export default async function Page({ params }: { params: Promise<{ id: string; pestana: string }> }) {
  const { id, pestana } = await params;
  return <Grupo id={id} pestana={pestana} />;
}
