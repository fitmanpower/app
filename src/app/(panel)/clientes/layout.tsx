// Apartado Clientes: estado compartido (tablas mkt_cl_*) y estructura común de sus páginas.
import { ClientesProvider } from "@/clientes/Contexto";
import { Marco } from "@/clientes/Marco";
import "@/clientes/clientes.css";
import "@/clientes/nutri/nutri.css";

export default function LayoutClientes({ children }: { children: React.ReactNode }) {
  return (
    <ClientesProvider>
      <Marco>{children}</Marco>
    </ClientesProvider>
  );
}
