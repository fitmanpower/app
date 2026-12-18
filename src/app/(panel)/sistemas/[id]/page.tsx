import { EditorSistema } from "@/sistemas/EditorSistema";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorSistema id={id} />;
}
