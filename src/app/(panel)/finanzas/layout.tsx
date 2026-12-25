import { FinanzasProvider } from "@/finanzas/Contexto";

export default function LayoutFinanzas({ children }: { children: React.ReactNode }) { return <FinanzasProvider>{children}</FinanzasProvider>; }
