import Ficha from "@/clientes/vistas/Ficha";

export default async function Page({ params }: { params: Promise<{ id: string; pestana: string }> }) {
  const { id, pestana } = await params;
  return <Ficha id={id} pestana={pestana} />;
}
