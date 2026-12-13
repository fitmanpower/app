import { AppFormulario } from "@/clientes/vistas/app/Pantallas";

export default async function Page({ params }: { params: Promise<{ id: string; fid: string }> }) {
  const { id, fid } = await params;
  return <AppFormulario key={fid} cid={id} fid={fid} />;
}
