"use client";
import { useParams } from "next/navigation";
import { VistaGuia } from "@/productos/onboarding/Guias";

export default function Pagina() { return <VistaGuia id={useParams<{ id: string }>().id} />; }
