"use client";
import { useParams } from "next/navigation";
import { VistaContrato } from "@/productos/contratos/VistaContrato";

export default function Pagina() { const { id } = useParams<{ id: string }>(); return <VistaContrato key={id} id={id} />; }
