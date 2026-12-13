import { EditorFormulario } from "@/clientes/vistas/libreria/Contenido";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorFormulario key={id} id={id} />;
}
