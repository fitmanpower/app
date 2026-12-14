import { EditorPlan } from "@/clientes/vistas/libreria/Nutricion";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorPlan key={id} id={id} />;
}
