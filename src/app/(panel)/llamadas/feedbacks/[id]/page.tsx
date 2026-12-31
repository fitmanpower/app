import { Feedback } from "@/llamadas/feedback/Feedback";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Feedback key={id} id={id} />;
}
