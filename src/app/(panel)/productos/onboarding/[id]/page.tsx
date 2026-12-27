"use client";
import { useParams } from "next/navigation";
import { VistaEditor } from "@/productos/onboarding/Editor";

export default function Pagina() { return <VistaEditor id={useParams<{ id: string }>().id} />; }
