import { ProductosProvider } from "@/productos/Contexto";
import { VistaPrecios } from "@/productos/VistaPrecios";
import "@/closer/closer.css";
import "@/formularios/vistas/panel.css";
import "@/productos/productos.css";

// Precios y enlaces para los coaches: empieza por las renovaciones.
export default function Pagina() { return <main className="pr"><h1>Precios y enlaces</h1><ProductosProvider><VistaPrecios inicial="renovacion" /></ProductosProvider></main>; }
