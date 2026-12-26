"use client";
import { useParams } from "next/navigation";
import { VistaPlantilla } from "@/productos/contratos/Plantillas";

export default function Pagina() { return <VistaPlantilla id={useParams<{ id: string }>().id} />; }
