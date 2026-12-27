"use client";
// /bienvenida/<enlace>: los primeros pasos del cliente. Se puede cerrar y volver: lo hecho se queda.
import { useCallback, useEffect, useState } from "react";
import { dictarCliente, evaluacionCliente, hechoCliente, leerComoCliente, quitarArchivo, subirArchivo, type LeidoCliente } from "./datos";
import { Recorrido, type AlCliente } from "./Recorrido";

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
export function PaginaBienvenida({ token }: { token: string }) {
  const [d, setD] = useState<LeidoCliente | null>(null), [malo, setMalo] = useState<string | null>(null);
  const leer = useCallback(() => leerComoCliente(token).then((x) => { setD(x); setMalo(null); }), [token]);
  useEffect(() => { leer().catch((e) => setMalo((e as Error).message)); }, [leer]);
  // Al volver a esta pestaña (del grupo, del formulario o del contrato) se mira qué ha cambiado.
  useEffect(() => { const f = () => { if (!document.hidden) leer().catch(() => {}); }; document.addEventListener("visibilitychange", f); window.addEventListener("pageshow", f); return () => { document.removeEventListener("visibilitychange", f); window.removeEventListener("pageshow", f); }; }, [leer]);
  // ?hecho=contrato: vuelve de terminar ese paso. Se quita de la dirección para que al recargar salga la lista.
  const [viene] = useState(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("hecho")));
  useEffect(() => { if (viene) window.history.replaceState(null, "", window.location.pathname); }, [viene]);
  const espera = !!d?.grupo || !!d?.pasos.some((p) => p.tipo === "grupo" && p.abierto && !p.hecho); useEffect(() => { if (!espera) return; const i = setInterval(() => { if (!document.hidden) leer().catch(() => {}); }, 25_000); return () => clearInterval(i); }, [espera, leer]);
  const marco = (x: React.ReactNode) => <div className="cf ob"><header>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={LOGO} alt="FitManPower" /></header><main>{x}</main></div>;
  if (malo && !d) return marco(<div className="cf-aviso"><h1>No se puede abrir</h1><p>{malo}</p></div>);
  if (!d) return marco(<p className="cf-aviso">Cargando tus pasos…</p>);
  if (d.estado === "anulado") return marco(<div className="cf-aviso"><h1>Este enlace ya no está activo</h1><p>Mira si te hemos mandado otro o escríbenos.</p></div>);
  const tras = async (x: Promise<{ terminado: boolean }>) => { const { terminado } = await x; await leer(); if (terminado) window.scrollTo({ top: 0, behavior: "smooth" }); };
  const al: AlCliente = { hecho: (p) => tras(hechoCliente(token, p)), evaluacion: (p, a) => tras(evaluacionCliente(token, p, a)), oir: (p, q, b) => dictarCliente(token, p, q, b), subir: async (p, k, f, m, av) => { await subirArchivo(token, p, k, f, m, av); await leer(); }, quitar: async (id) => { await quitarArchivo(token, id); await leer(); } };
  return marco(<Recorrido d={d} al={al} clave={token.slice(0, 12)} viene={viene} />);
}
