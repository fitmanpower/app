import { ProductosProvider } from "@/productos/Contexto";
import { Pestanas } from "@/productos/contratos/Pestanas";
import "@/closer/closer.css";
import "@/formularios/vistas/panel.css";
import "@/productos/productos.css";
import "@/productos/contratos/contratos.css";
import "@/productos/onboarding/onboarding.css";

export default function LayoutProductos({ children }: { children: React.ReactNode }) { return <main className="pr"><Pestanas /><ProductosProvider>{children}</ProductosProvider></main>; }
