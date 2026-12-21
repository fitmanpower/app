import { Suspense } from "react";
import { VistaBandeja } from "@/crm/vistas/VistaBandeja";

export default function Pagina() { return <main className="cv-main"><Suspense><VistaBandeja modo="closer" /></Suspense></main>; }
