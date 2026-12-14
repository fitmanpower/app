import { AppSeccion } from "@/clientes/vistas/app/Pantallas";

export default async function Page({ params }: { params: Promise<{ id: string; seccion: string }> }) {
  const { id, seccion } = await params;
  return <AppSeccion key={id + seccion} cid={id} sec={seccion} />;
}
