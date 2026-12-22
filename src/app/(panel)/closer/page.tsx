import { Suspense } from "react";
import { VistaCloser } from "@/closer/VistaCloser";

// Prellamadas: panel de llamadas de venta de los closers (la bandeja de WhatsApp está en /closer/chats).
export default function Pagina() { return <main className="cl-main"><Suspense><VistaCloser /></Suspense></main>; }
