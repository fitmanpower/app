import { Campana } from "@/emails/Campana";
import "@/emails/emails.css";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  return <Campana id={(await params).id} />;
}
