import { Suspense } from "react";
import { Secuencia } from "@/emails/Secuencia";
import "@/emails/emails.css";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><Secuencia id={id} /></Suspense>;
}
