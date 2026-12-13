import { AppTarea } from "@/clientes/vistas/app/Pantallas";

export default async function Page({ params }: { params: Promise<{ id: string; tid: string }> }) {
  const { id, tid } = await params;
  return <AppTarea key={tid} cid={id} tid={tid} />;
}
