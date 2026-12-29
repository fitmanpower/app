"use client";
// Menú lateral de la app, por áreas. Configuración es un único apartado abajo, con sus propias pestañas.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "../Contexto";
import { leerEmbudos } from "../embudos/datos";
import type { Embudo } from "../embudos/logica";
import { siInstagram } from "simple-icons";
import { leerDatosPM } from "@/configuracion/VistaPuestaEnMarcha";
import { resumen } from "@/configuracion/pasos";
import { apartadoDeRuta, CRM_APARTADOS, inicioDe } from "@/configuracion/permisos";
import { IconoComunidad } from "@/comunidades/Icono";
import { IconoWhatsapp } from "@/crm/IconoWhatsapp";
import { sinVer } from "@/pantallas/datos";
import { avisoRevisiones } from "@/closer/datos";

/** Avisa al menú de que la lista de embudos ha cambiado (crear, renombrar, archivar, borrar). */
export const avisarEmbudos = () => window.dispatchEvent(new Event("fmp-embudos"));

/** Ocultar o mostrar el menú en ordenador. Se recuerda en este navegador. */
const cambiarOculto = () => {
  const o = document.documentElement.classList.toggle("lat-oculto");
  try { localStorage.setItem("fmpLatOculto", o ? "1" : "0"); } catch { /* sin almacenamiento */ }
};

/** Icono de cada embudo según su nombre (webinar = cámara, reto = trofeo…). */
const iconoEmbudo = (n: string) => {
  const t = n.toLowerCase();
  if (/webinar|clase|directo|masterclass/.test(t)) return "🎥";
  if (/reto|challenge/.test(t)) return "🏆";
  if (/vsl|v[ií]deo/.test(t)) return "▶️";
  if (/lead ?magnet|regalo|gu[ií]a|ebook/.test(t)) return "🎁";
  if (/whats/.test(t)) return "💬";
  if (/email|newsletter/.test(t)) return "✉️";
  if (/podcast/.test(t)) return "🎙️";
  if (/llamada|cita/.test(t)) return "📞";
  return "🔻";
};
const LogoIg = () => <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden style={{ fill: "currentColor" }}><path d={siInstagram.path} /></svg>;

/** Logo de FitManPower (copiado de su web a nuestro almacenamiento público). */
const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;

const IG = ["/marketing/instagram", "/marketing/hoy", "/marketing/planificar", "/marketing/perfil", "/marketing/contenidos", "/marketing/stories"];

/** Paneles de Métricas, en el orden en que se busca el primero que puede ver cada persona. */
const METRICAS = ["/metricas", "/metricas/finanzas", "/metricas/marketing", "/metricas/setting", "/metricas/closing", "/metricas/servicio"];

export function Lateral() {
  const ruta = usePathname();
  const { sesion, admin } = useMarketing();
  const [embudos, setEmbudos] = useState<Embudo[]>([]);
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const abierto = abiertoEn === ruta; // al cambiar de página el menú del móvil se cierra solo
  const setAbierto = (v: boolean) => setAbiertoEn(v ? ruta : null);

  useEffect(() => {
    try { if (localStorage.getItem("fmpLatOculto") === "1") document.documentElement.classList.add("lat-oculto"); } catch { /* sin almacenamiento */ }
  }, []);

  // Contador de «Puesta en marcha» (solo administradores).
  const [pm, setPm] = useState<{ hechos: number; total: number } | null>(null);
  useEffect(() => { if (admin) leerDatosPM(sesion.empresaId).then((d) => setPm(resumen(d)), () => {}); }, [admin, sesion.empresaId, ruta]);

  // Feedback en vídeo que me han mandado y aún no he visto.
  const [nuevos, setNuevos] = useState(0);
  const vePantallas = sesion.apartados.includes("pantallas");
  useEffect(() => {
    if (!vePantallas) return;
    const leer = () => sinVer(sesion.empresaId).then(setNuevos, () => {});
    void leer();
    const i = setInterval(leer, 120000);
    return () => clearInterval(i);
  }, [vePantallas, sesion.empresaId, ruta]);

  // Revisiones de llamadas: las que me toca revisar y las respuestas a las mías sin ver.
  const [revs, setRevs] = useState(0);
  const veCloser = sesion.apartados.includes("conv_closer") || sesion.apartados.includes("crm_llamadas") || admin;
  useEffect(() => {
    if (!veCloser) return;
    const leer = () => avisoRevisiones(sesion.empresaId).then((a) => setRevs(a.por_revisar + a.respuestas), () => {});
    void leer();
    const i = setInterval(leer, 120000);
    window.addEventListener("fmp-revisiones", leer);
    return () => { clearInterval(i); window.removeEventListener("fmp-revisiones", leer); };
  }, [veCloser, sesion.empresaId, ruta]);

  useEffect(() => {
    const leer = () => leerEmbudos(sesion.empresaId).then((e) => setEmbudos(e.filter((x) => !x.archivado)), () => {});
    leer();
    window.addEventListener("fmp-embudos", leer);
    return () => window.removeEventListener("fmp-embudos", leer);
  }, [sesion.empresaId]);

  // Cada uno solo ve los apartados de su puesto; si entra por enlace a otro, se le lleva al suyo.
  const ve = (href: string) => {
    const a = apartadoDeRuta(href);
    if (!a) return true;
    if (a === "crm") return CRM_APARTADOS.some((k) => sesion.apartados.includes(k));
    if (a === "conversaciones") return sesion.apartados.includes(a) || sesion.apartados.includes("crm_setting"); // setters con apartados propios de antes
    if (a === "conv_closer") return sesion.apartados.includes(a) || sesion.apartados.includes("crm_llamadas"); // closers con apartados propios de antes
    if (a === "soporte") return sesion.apartados.includes(a) || sesion.apartados.includes("crm_clientes"); // coaches con apartados propios de antes
    if (a === "contratos") return sesion.apartados.includes(a) || sesion.apartados.includes("productos"); // quien define los productos lleva también sus contratos
    if (a === "renovaciones") return sesion.apartados.includes(a) || sesion.apartados.includes("renovaciones_todas");
    return sesion.apartados.includes(a);
  };
  useEffect(() => { if (!ve(ruta) || (ruta.startsWith("/configuracion/") && ruta !== "/configuracion/conexiones" && !admin)) window.location.replace(inicioDe(sesion.apartados)); });
  const item = (href: string, t: string, activo: boolean, extra?: React.ReactNode, fin?: React.ReactNode) => !ve(href) ? null : (
    <Link key={href} href={href} className="lat-i" aria-current={activo ? "page" : undefined}>{extra}{t}{fin}</Link>
  );

  return (
    <>
      <button type="button" className="lat-movil btn" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>☰ Menú</button>
      <button type="button" className="lat-mostrar" onClick={cambiarOculto} title="Mostrar el menú" aria-label="Mostrar el menú">☰</button>
      {abierto && <div className="lat-velo" onClick={() => setAbierto(false)} aria-hidden />}
      <aside className={"lateral" + (abierto ? " abierto" : "")} aria-label="Menú principal">
        <div className="lat-top">
          <Link href="/marketing/hoy" className="lat-marca" aria-label="FitManPower"><img src={LOGO} alt="FitManPower" /></Link>
          <button type="button" className="lat-ocultar" onClick={cambiarOculto} title="Ocultar el menú" aria-label="Ocultar el menú">«</button>
        </div>
        <nav>
          {/* Un solo apartado en el menú: los paneles (CEO, Finanzas…) son pestañas arriba. Abre el primero que puede ver. */}
          {(() => { const m = METRICAS.find((x) => ve(x)); return m ? <>
            <div className="lat-sec">Métricas</div>
            {item(m, "Métricas", ruta.startsWith("/metricas"), <span className="lat-ico" aria-hidden>📊</span>)}
          </> : null; })()}

          {ve("/finanzas") && <div className="lat-sec">Finanzas</div>}
          {item("/finanzas", "Pagos y LTV", ruta.startsWith("/finanzas"), <span className="lat-ico" aria-hidden>💶</span>)}

          {(ve("/marketing/hoy") || ve("/comunidades") || ve("/emails") || ve("/salas")) && <div className="lat-sec">Marketing</div>}
          {item("/marketing/instagram", "Instagram", IG.includes(ruta), <span className="lat-ico" aria-hidden><LogoIg /></span>)}
          {item("/marketing/lead-magnets", "Lead magnets", ruta.startsWith("/marketing/lead-magnets"), <span className="lat-ico" aria-hidden>🧲</span>)}
          {item("/comunidades", "Comunidades de WhatsApp", ruta.startsWith("/comunidades"), <span className="lat-ico" aria-hidden><IconoComunidad size={16} /></span>)}
          {item("/emails", "Emails", ruta.startsWith("/emails"), <span className="lat-ico" aria-hidden>✉️</span>)}
          {item("/salas", "Clases en directo", ruta.startsWith("/salas"), <span className="lat-ico" aria-hidden>🎓</span>)}

          {ve("/marketing/embudos") && <div className="lat-sec">Embudos</div>}
          {ve("/marketing/embudos") && embudos.map((e) => item(`/marketing/embudos/${e.id}`, e.nombre, ruta === `/marketing/embudos/${e.id}`, <span className="lat-ico" aria-hidden>{iconoEmbudo(e.nombre)}</span>))}
          {ve("/marketing/embudos") && item("/marketing/embudos", "Todos los embudos", ruta === "/marketing/embudos", <span className="lat-ico" aria-hidden>➕</span>)}

          {ve("/marketing/anuncios") && <div className="lat-sec">Anuncios</div>}
          {item("/marketing/anuncios", "Meta Ads", ruta.startsWith("/marketing/anuncios"), <span className="lat-ico" aria-hidden>📣</span>)}

          {ve("/conversaciones") && <div className="lat-sec">Setting</div>}
          {item("/conversaciones", "Conversaciones", ruta.startsWith("/conversaciones"), <span className="lat-ico" aria-hidden>💬</span>)}

          {ve("/closer") && <div className="lat-sec">Closer</div>}
          {item("/closer", "Llamadas de venta", ruta.startsWith("/closer"), <span className="lat-ico" aria-hidden><svg viewBox="0 0 24 24" width="16" height="16" fill="#25D366"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg></span>,
            revs ? <span className="lat-cont" title="Revisiones de llamadas">{revs}</span> : undefined)}

          {(ve("/productos") || ve("/productos/contratos")) && <div className="lat-sec">Productos</div>}
          {item("/productos", "Productos y contratos", ruta.startsWith("/productos"), <span className="lat-ico" aria-hidden>🏷️</span>)}
          {!ve("/productos") && item("/productos/contratos", "Contratos", ruta.startsWith("/productos/contratos"), <span className="lat-ico" aria-hidden>📄</span>)}

          {ve("/crm") && <div className="lat-sec">CRM</div>}
          {item("/crm", "Personas", ruta.startsWith("/crm"), <span className="lat-ico" aria-hidden>🗂️</span>)}

          {(ve("/llamadas") || ve("/grabaciones-pantalla")) && <div className="lat-sec">Grabaciones</div>}
          {item("/llamadas", "Llamadas grabadas", ruta.startsWith("/llamadas"), <span className="lat-ico" aria-hidden>🎥</span>)}
          {item("/grabaciones-pantalla", "Grabaciones de pantalla", ruta.startsWith("/grabaciones-pantalla"), <span className="lat-ico" aria-hidden>🎬</span>,
            nuevos ? <span className="lat-cont" title="Feedback sin ver">{nuevos}</span> : undefined)}

          {(ve("/clientes") || ve("/servicio/soporte") || ve("/servicio/renovaciones")) && <div className="lat-sec">Servicio</div>}
          {item("/servicio/soporte", "Soporte", ruta.startsWith("/servicio/soporte"), <span className="lat-ico" aria-hidden><IconoWhatsapp size={17} /></span>)}
          {item("/servicio/renovaciones", "Renovaciones", ruta.startsWith("/servicio/renovaciones"), <span className="lat-ico" aria-hidden>🔄</span>)}
          {item("/servicio/precios", "Precios y enlaces", ruta.startsWith("/servicio/precios"), <span className="lat-ico" aria-hidden>🏷️</span>)}
          {item("/clientes", "Planificador clientes", ruta.startsWith("/clientes"), <span className="lat-ico" aria-hidden>🏋️</span>)}

          {(ve("/ventas/mi-agenda") || ve("/ventas/calendario")) && <div className="lat-sec">Ventas</div>}
          {item("/ventas/mi-agenda", "Mi agenda", ruta === "/ventas/mi-agenda", <span className="lat-ico" aria-hidden>🙋</span>)}
          {item("/ventas/calendario", "Calendarios", ruta.startsWith("/ventas") && ruta !== "/ventas/mi-agenda", <span className="lat-ico" aria-hidden>📅</span>)}

          {ve("/sistemas") && <div className="lat-sec">Sistemas</div>}
          {item("/sistemas", "SOPs, playbooks y scorecards", ruta.startsWith("/sistemas"), <span className="lat-ico" aria-hidden>🧭</span>)}

          {(ve("/formularios") || ve("/landings")) && <div className="lat-sec">Herramientas</div>}
          {item("/formularios", "Formularios", ruta.startsWith("/formularios"), <span className="lat-ico" aria-hidden>📝</span>)}
          {item("/landings", "Landings", ruta.startsWith("/landings"), <span className="lat-ico" aria-hidden>🧱</span>)}
        </nav>
        <div className="lat-pie">
          {(admin || ve("/configuracion/conexiones")) && (
            <Link href={admin ? "/configuracion/usuarios" : "/configuracion/conexiones"} className="lat-i" aria-current={ruta.startsWith("/configuracion") ? "page" : undefined}>
              <span className="lat-ico" aria-hidden>⚙️</span>Configuración
              {admin && pm && pm.hechos < pm.total ? <span className="lat-cont">{pm.hechos}/{pm.total}</span> : null}
            </Link>
          )}
          <a className="lat-i lat-salir" href="/salir">Salir</a>
        </div>
      </aside>
    </>
  );
}
