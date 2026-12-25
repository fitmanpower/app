import { Suspense } from "react";
import { VistaCloser } from "@/closer/VistaCloser";

// Llamadas de venta: panel de llamadas de venta de los closers (la bandeja de WhatsApp está en /closer/chats).
export default function Pagina() { return <main className="cl-main"><Suspense><VistaCloser /></Suspense></main>; }
