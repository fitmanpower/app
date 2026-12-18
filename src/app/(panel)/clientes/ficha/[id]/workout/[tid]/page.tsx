import { EditorWorkoutTarea } from "@/clientes/vistas/libreria/EditorWorkout";

export default async function Page({ params }: { params: Promise<{ id: string; tid: string }> }) {
  const { id, tid } = await params;
  return <EditorWorkoutTarea key={id + tid} cid={id} tid={tid} />;
}
