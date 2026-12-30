import { EditorPrograma } from "@/clientes/vistas/libreria/Programas";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorPrograma key={id} id={id} />;
}
