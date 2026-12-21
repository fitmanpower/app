import { Suspense } from "react";
import { VistaEmails } from "@/emails/VistaEmails";
import "@/emails/emails.css";

export default function Pagina() { return <Suspense><VistaEmails /></Suspense>; }
