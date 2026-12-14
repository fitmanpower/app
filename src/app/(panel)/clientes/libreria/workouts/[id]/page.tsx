import { EditorWorkout } from "@/clientes/vistas/libreria/Entreno";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorWorkout key={id} id={id} />;
}
