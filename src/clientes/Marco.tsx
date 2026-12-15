"use client";
// Estructura del módulo Clientes: cabecera con sus apartados, migas y menú lateral de subapartados.
// Cada apartado y subapartado es una página propia en /clientes/…
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useClientes } from "./Contexto";
import { Icono } from "./ui";

export type Sub = [slug: string, titulo: string, desc: string, icono: string];
export type Seccion = { l: string; i: string; ruta: string; items: Sub[]; oculta?: boolean };

export const SEC: Record<string, Seccion> = {
  clientes: {
    l: "Clientes", i: "users", ruta: "/clientes",
    items: [
      ["lista", "Mis clientes", "Activos, archivados y leads con su plan, pagos y cumplimiento", "users"],
      ["grupos", "Grupos", "Asigna programas y planes a varios clientes a la vez", "group"],
      ["etiquetas", "Etiquetas", "Agrupa clientes y automatiza lo que reciben", "tag"],
      ["ajustes-app", "App del cliente", "Bienvenida, reservas, cancelaciones y formulario inicial", "phone"],
    ],
  },
  equipo: { l: "Equipo", i: "team", ruta: "/clientes/equipo", items: [["colaboradores", "Colaboradores", "Profesionales de tu equipo y los clientes que llevan", "team"]] },
  libreria: {
    l: "Librería", i: "book", ruta: "/clientes/libreria",
    items: [
      ["ejercicios", "Ejercicios", "Crea y organiza los ejercicios de tus entrenamientos", "dumb"],
      ["workouts", "Workouts", "Rutinas por bloques con descansos y superseries", "bolt"],
      ["habitos", "Cardio y hábitos", "Pasos, cardio y rutinas diarias para asignar", "step"],
      ["programas", "Programas", "Semanas de tareas listas para asignar", "grid"],
      ["videos", "Vídeos", "Vídeos con etiquetas para tus clientes", "video"],
      ["documentos", "Documentos", "Archivos y guías con su visibilidad", "doc"],
      ["formularios", "Formularios", "Cuestionario inicial y formularios de seguimiento", "form"],
      ["plantillas", "Plantillas", "Rutinas listas para duplicar por nivel y lugar", "copy"],
      ["logros", "Logros", "Insignias que tus clientes desbloquean", "trophy"],
    ],
  },
  // Nutrición como el prototipo FITMANPOWER Nutrition (Carlos, 15-dic). Los planes antiguos de la librería siguen en
  // /clientes/libreria/nutricion, recetas, alimentos y agrupaciones, pero ya no salen en el menú.
  nutricion: {
    l: "Nutrición", i: "food", ruta: "/clientes/nutricion",
    items: [
      ["clientas", "Clientas", "Evaluación inicial, comidas y raciones, y sus menús", "users"],
      ["recetario", "Recetario", "Recetas del equipo, plantillas y guardadas", "book"],
      ["generador", "Generador", "Platos que cuadran con las raciones", "bolt"],
      ["alimentos", "Alimentos", "Base de datos con ración y medida casera", "apple"],
      ["plantillas", "Plantillas de menú", "Semanas guardadas por el equipo", "copy"],
    ],
  },
  agenda: {
    l: "Agenda", i: "cal", ruta: "/clientes/agenda",
    items: [
      ["calendario", "Calendario", "Mes, semana, día o lista con tus sesiones", "cal"],
      ["sesiones", "Sesiones agendadas", "Listado de sesiones pasadas y futuras", "list"],
      ["horarios", "Horario de citas", "Huecos que tus clientes pueden reservar", "clock"],
      ["tipos", "Tipos de sesión", "Color, plazas y precio de cada servicio", "palette"],
    ],
  },
  // Negocio: oculto por ahora (Carlos, 13-dic). Las páginas existen pero no salen en el menú.
  negocio: {
    l: "Negocio", i: "biz", ruta: "/clientes/negocio", oculta: true,
    items: [
      ["panel", "Panel de control", "Ingresos, ventas por producto y cumplimiento", "chart"],
      ["comprobantes", "Comprobantes de pago", "Cobros con su estado, método y descuento", "receipt"],
      ["suscripciones", "Planes de suscripción", "Cobros recurrentes con prueba y bonos incluidos", "repeat"],
      ["productos", "Productos de pago único", "Bonos de sesiones y servicios sueltos", "box"],
      ["cupones", "Cupones", "Descuentos por porcentaje o importe fijo", "coupon"],
      ["bonos", "Bonos de clientes", "Sesiones disponibles y consumidas por cliente", "ticket"],
    ],
  },
  marketing: { l: "Marketing", i: "mega", ruta: "/clientes/marketing", items: [["leads", "Leads", "Personas interesadas y su estado de captación", "target"]] },
};

export const rutaSub = (sec: string, sub: string) => SEC[sec].ruta + "/" + sub;

function Cabecera() {
  const ruta = usePathname();
  const activa = (k: string) => {
    if (k === "clientes") return /^\/clientes(\/(lista|grupos|etiquetas|ajustes-app|ficha)|$)/.test(ruta) && ruta !== "/clientes";
    return ruta.startsWith(SEC[k].ruta);
  };
  return (
    <header>
      <Link className="logo" href="/clientes" aria-label="Fitmanpower, inicio">
        <i><svg viewBox="0 0 24 24"><path d="M13.5 2 5 13.5h6L9.5 22 19 9.5h-6.2z" fill="#ffd400" /></svg></i><span>FITMANPOWER</span>
      </Link>
      <nav className="top" aria-label="Secciones">
        {Object.entries(SEC).filter(([, s]) => !s.oculta).map(([k, s]) => (
          <Link key={k} href={rutaSub(k, s.items[0][0])} className={activa(k) ? "on" : ""}><Icono k={s.i} />{s.l}</Link>
        ))}
      </nav>
      <div className="right">
        <Link className="s hbtn" href="/clientes/app" title="Ver la app como la ve tu cliente"><Icono k="phone" /><span>App del cliente</span></Link>
      </div>
    </header>
  );
}

/** Página del módulo: migas, menú lateral de la sección (si tiene varias subpáginas) y contenido. */
export function Pagina({ sec, sub, migas, mas, lateral, children }: {
  sec?: string; sub?: string; migas?: React.ReactNode; mas?: string; lateral?: [href: string, titulo: string, desc: string, icono: string, on: boolean][]; children: React.ReactNode;
}) {
  const { ui, setUi } = useClientes();
  const [tip, setTip] = useState<{ t: string; x: number; y: number } | null>(null);
  const verTip = (t: string) => (e: React.MouseEvent | React.FocusEvent) => {
    if (!ui.col) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTip({ t, x: r.right + 8, y: r.top + r.height / 2 });
  };
  const S2 = sec ? SEC[sec] : null;
  const it = S2?.items.find((x) => x[0] === sub);
  const crumb = migas ?? (S2 && it ? (
    <><Link href={rutaSub(sec!, S2.items[0][0])}><Icono k={S2.i} style={{ width: 18, height: 18 }} /></Link>
      <Link href={rutaSub(sec!, S2.items[0][0])}>{S2.l}</Link><span className="sep">/</span>
      {mas ? <><Link href={rutaSub(sec!, it[0])}>{it[1]}</Link><span className="sep">/</span><b>{mas}</b></> : <b>{it[1]}</b>}</>
  ) : <><Link href="/clientes"><Icono k="home" style={{ width: 18, height: 18 }} /></Link><b>Inicio</b></>);
  const side = lateral ?? (S2 && S2.items.length > 1 ? S2.items.map(([k, l, d, ic]) => [rutaSub(sec!, k), l, d, ic, k === sub] as [string, string, string, string, boolean]) : null);
  return (
    <div className="frame">
      <div className="crumb">{crumb}</div>
      <div className={"body " + (side ? (ui.col ? "col" : "") : "nos")}>
        {side && (
          <aside>
            <div className="hd"><span>Menú</span>
              <button className="g ic s" onClick={() => { setTip(null); setUi({ col: !ui.col }); }} aria-label={(ui.col ? "Abrir" : "Cerrar") + " menú lateral"}><Icono k={ui.col ? "right" : "collapse"} /></button>
            </div>
            {side.map(([h, l, d, ic, on]) => (
              <Link key={h} href={h} className={on ? "on" : ""} aria-current={on ? "page" : undefined} aria-label={l}
                onMouseEnter={verTip(l)} onFocus={verTip(l)} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)} onClick={() => setTip(null)}>
                <Icono k={ic} /><div><b>{l}</b><span>{d}</span></div>
              </Link>
            ))}
          </aside>
        )}
        {side && ui.col && tip && <div className="mtip" role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.t}</div>}
        <div className="content" id="content">{children}</div>
      </div>
    </div>
  );
}

export function Marco({ children }: { children: React.ReactNode }) {
  return (
    <div className="fpm fpm-raiz">
      <div className="shell">
        <Cabecera />
        {children}
      </div>
    </div>
  );
}
