"use client";
import { useParams } from "next/navigation";
import { VistaProducto } from "@/productos/VistaProductos";

export default function Pagina() { return <VistaProducto id={useParams<{ id: string }>().id} />; }
