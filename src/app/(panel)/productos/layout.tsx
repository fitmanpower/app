import { ProductosProvider } from "@/productos/Contexto";
import "@/closer/closer.css";
import "@/formularios/vistas/panel.css";
import "@/productos/productos.css";

export default function LayoutProductos({ children }: { children: React.ReactNode }) { return <main className="pr"><ProductosProvider>{children}</ProductosProvider></main>; }
