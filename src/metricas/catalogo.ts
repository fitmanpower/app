// Catálogo único de métricas del apartado Métricas: cada cifra se define una sola vez (nombre, de dónde sale, fórmula, objetivo y
// si es mejor que suba o que baje). Los paneles solo eligen cuáles enseñar y en qué orden.
// m = clave guardada en mkt_metricas_mes (la escribe la función mkt-metricas desde los Sheets; más adelante, desde la app).
// f = fórmula con otras claves del mismo panel (se recalcula también en trimestres y año, nunca se suman porcentajes).
// obj = métrica del Sheet CEO cuyo «objetivo mensual / anual» se usa.
import type { Formato } from "@/marketing/embudos/logica";

export type PanelId = "ceo" | "finanzas" | "marketing" | "setting" | "closing" | "servicio";
export type Def = {
  k: string; t: string; g: string; fmt: Formato; mejor?: "alto" | "bajo";
  m?: string; f?: string; agg?: "suma" | "media"; obj?: string; ayuda?: string;
  /** Objetivo fijo, igual para un mes que para el año (p. ej. el CAC o el ROAS de un embudo). */
  objFijo?: number;
  /** Si falta en un mes, se deja vacía (no cuenta como 0). Para los datos de los embudos, que se rellenan por edición. */
  sinCero?: boolean;
  /** Sale en las tarjetas de arriba si nadie ha personalizado el panel. */
  tarjeta?: boolean;
};
export type InfoPanel = { id: PanelId; t: string; ruta: string; fuente: string; desglose?: { k: string; t: string }[]; defs: Def[] };

const FIN: Def[] = [
  { k: "facturacion", t: "Facturación", g: "Balance", fmt: "eur", mejor: "alto", m: "fin_bal_facturacion", obj: "ceo_finanzas_facturacion_total", tarjeta: true },
  { k: "gastos", t: "Gastos totales", g: "Balance", fmt: "eur", mejor: "bajo", m: "fin_bal_gastos", tarjeta: true, ayuda: "Operación + CEO + extras (sin impuestos, que van por trimestre)." },
  { k: "beneficio", t: "Beneficio antes de impuestos", g: "Balance", fmt: "eur", mejor: "alto", m: "fin_bal_beneficios_antes_de_impuestos", tarjeta: true },
  { k: "margen", t: "Margen", g: "Balance", fmt: "pct", mejor: "alto", f: "beneficio / facturacion", tarjeta: true },
  { k: "margen_personal", t: "Margen personal (beneficio sin sueldo CEO)", g: "Balance", fmt: "eur", mejor: "alto", m: "fin_bal_margen_personal", obj: "ceo_finanzas_beneficio_a_i" },
  { k: "pct_margen_personal", t: "% margen personal", g: "Balance", fmt: "pct", mejor: "alto", f: "margen_personal / facturacion", obj: "ceo_finanzas_pct_beneficio_a_i" },
  { k: "gas_operacion", t: "Operación", g: "Gastos por cuenta", fmt: "eur", mejor: "bajo", m: "fin_gas_operacion" },
  { k: "gas_ceo", t: "CEO", g: "Gastos por cuenta", fmt: "eur", m: "fin_gas_ceo" },
  { k: "gas_extras", t: "Extras", g: "Gastos por cuenta", fmt: "eur", mejor: "bajo", m: "fin_gas_extras" },
  { k: "gastos_sin_ceo", t: "Gastos sin CEO ni impuestos", g: "Gastos por cuenta", fmt: "eur", mejor: "bajo", f: "gas_operacion + gas_extras", obj: "ceo_finanzas_gastos" },
  { k: "ing_altas", t: "Ingresos por altas", g: "Altas y renovaciones", fmt: "eur", mejor: "alto", m: "fin_altren_altas" },
  { k: "ing_renov", t: "Ingresos por renovaciones", g: "Altas y renovaciones", fmt: "eur", mejor: "alto", m: "fin_altren_renovaciones" },
  { k: "pct_ing_renov", t: "% de ingresos que son renovaciones", g: "Altas y renovaciones", fmt: "pct", mejor: "alto", f: "ing_renov / (ing_altas + ing_renov)", tarjeta: true },
  { k: "recolectado", t: "Recolectado", g: "Cobro (según «Visualizar» del Sheet)", fmt: "eur", mejor: "alto", m: "fin_rec_recolectado", ayuda: "Sale del bloque «Recolectado vs contratado» del Sheet de Finanzas, que enseña lo que esté elegido en su desplegable «Visualizar» (ahora: renovaciones)." },
  { k: "contratado", t: "Contratado", g: "Cobro (según «Visualizar» del Sheet)", fmt: "eur", mejor: "alto", m: "fin_rec_contratado" },
  { k: "rec_cont", t: "Recolectado ÷ contratado", g: "Cobro (según «Visualizar» del Sheet)", fmt: "pct", mejor: "alto", f: "recolectado / contratado" },
  { k: "inv_mkv", t: "Inversión en marketing y ventas", g: "Coste de captación", fmt: "eur", m: "fin_mkv_marketing_y_ventas" },
  { k: "altas_fin", t: "Altas", g: "Coste de captación", fmt: "num", mejor: "alto", m: "fin_mkv_altas" },
  { k: "cac_fin", t: "CAC (marketing y ventas ÷ altas)", g: "Coste de captación", fmt: "eur", mejor: "bajo", f: "inv_mkv / altas_fin", obj: "ceo_marketing_cac_sin_comisiones", tarjeta: true },
];

const SERV: Def[] = [
  { k: "altas", t: "Altas", g: "Crecimiento", fmt: "num", mejor: "alto", m: "ceo_crecimiento_altas_totales", obj: "ceo_crecimiento_altas_totales", tarjeta: true },
  { k: "bajas", t: "Bajas", g: "Crecimiento", fmt: "num", mejor: "bajo", m: "ceo_crecimiento_bajas", tarjeta: true },
  { k: "crecimiento", t: "Crecimiento neto (altas − bajas)", g: "Crecimiento", fmt: "num", mejor: "alto", f: "altas - bajas", obj: "ceo_crecimiento_crecimiento", tarjeta: true },
  { k: "a_renovar_6", t: "A renovar a los 6 meses", g: "Renovaciones", fmt: "num", m: "ceo_crecimiento_a_renovar_6_meses" },
  { k: "renovados_6", t: "Renuevan antes de 6 meses", g: "Renovaciones", fmt: "num", mejor: "alto", m: "ceo_crecimiento_renovados_6_meses" },
  { k: "pct_renov_6", t: "% renovación a 6 meses", g: "Renovaciones", fmt: "pct", mejor: "alto", f: "renovados_6 / a_renovar_6", obj: "ceo_servicio_pct_renovacion_6_meses", tarjeta: true },
  { k: "a_renovar", t: "A renovar (todas)", g: "Renovaciones", fmt: "num", m: "ceo_crecimiento_a_renovar_total" },
  { k: "renovados", t: "Renovados (todas)", g: "Renovaciones", fmt: "num", mejor: "alto", m: "ceo_crecimiento_renovados_totales" },
  { k: "pct_renov", t: "% renovación global", g: "Renovaciones", fmt: "pct", mejor: "alto", f: "renovados / a_renovar", obj: "ceo_servicio_pct_renovacion_global", tarjeta: true },
  { k: "evaluados", t: "Clientes evaluados", g: "Resultados", fmt: "num", m: "ceo_crecimiento_exitos_evaluados" },
  { k: "exitos", t: "Casos de éxito", g: "Resultados", fmt: "num", mejor: "alto", m: "ceo_crecimiento_exitos" },
  { k: "pct_exito", t: "% casos de éxito", g: "Resultados", fmt: "pct", mejor: "alto", f: "exitos / evaluados", obj: "ceo_servicio_pct_casos_de_exito", tarjeta: true },
];

const SET: Def[] = [
  { k: "contactos", t: "Contactos", g: "Conversaciones", fmt: "num", mejor: "alto", m: "set_contactos", tarjeta: true },
  { k: "respuestas", t: "Responden (1.ª respuesta)", g: "Conversaciones", fmt: "num", mejor: "alto", m: "set_respuestas" },
  { k: "pct_resp", t: "% que responde", g: "Conversaciones", fmt: "pct", mejor: "alto", f: "respuestas / contactos", tarjeta: true },
  { k: "propuestas", t: "Llamadas propuestas", g: "Hacia la llamada", fmt: "num", mejor: "alto", m: "set_propuestas" },
  { k: "enlaces", t: "Enlaces enviados", g: "Hacia la llamada", fmt: "num", mejor: "alto", m: "set_enlaces", tarjeta: true },
  { k: "pct_enlace", t: "% de los que responden que recibe enlace", g: "Hacia la llamada", fmt: "pct", mejor: "alto", f: "enlaces / respuestas" },
  { k: "agendadas", t: "Llamadas agendadas", g: "Agendas", fmt: "num", mejor: "alto", m: "set_agendadas", tarjeta: true },
  { k: "pct_agenda_enlace", t: "% de enlaces que agenda", g: "Agendas", fmt: "pct", mejor: "alto", f: "agendadas / enlaces", tarjeta: true },
  { k: "pct_agenda", t: "% de contactos que agenda", g: "Agendas", fmt: "pct", mejor: "alto", f: "agendadas / contactos", tarjeta: true },
];

const CLO: Def[] = [
  { k: "agendadas", t: "Llamadas agendadas (todas)", g: "Agenda", fmt: "num", m: "clo_agendadas" },
  { k: "no_cualifica", t: "No cualifican en la prellamada", g: "Agenda", fmt: "num", mejor: "bajo", m: "clo_no_cualifica_pre" },
  { k: "cualificadas", t: "Agendadas cualificadas", g: "Agenda", fmt: "num", mejor: "alto", f: "agendadas - no_cualifica", obj: "ceo_ventas_llamadas_totales_cualificadas", tarjeta: true },
  { k: "canceladas", t: "Canceladas", g: "Agenda", fmt: "num", mejor: "bajo", m: "clo_canceladas" },
  { k: "no_show", t: "No asisten", g: "Agenda", fmt: "num", mejor: "bajo", m: "clo_no_show" },
  { k: "pct_cancel", t: "% canceladas", g: "Agenda", fmt: "pct", mejor: "bajo", f: "canceladas / cualificadas" },
  { k: "pendientes", t: "Pendientes / por reagendar", g: "Agenda", fmt: "num", f: "pend + reag" },
  { k: "pend", t: "Pendientes", g: "Agenda", fmt: "num", m: "clo_pendientes" },
  { k: "reag", t: "Por reagendar", g: "Agenda", fmt: "num", m: "clo_reagendar" },
  { k: "realizadas", t: "Realizadas (cualificadas)", g: "Llamadas", fmt: "num", mejor: "alto", m: "clo_realizadas", obj: "ceo_ventas_llamadas_realizadas_cualificadas", tarjeta: true },
  { k: "realizadas_nc", t: "Realizadas que no cualifican", g: "Llamadas", fmt: "num", mejor: "bajo", m: "clo_realizadas_nc" },
  { k: "show", t: "% asistencia", g: "Llamadas", fmt: "pct", mejor: "alto", f: "(realizadas + realizadas_nc) / cualificadas", obj: "ceo_ventas_pct_asistencia", tarjeta: true },
  { k: "cerradas", t: "Cierres", g: "Cierres", fmt: "num", mejor: "alto", m: "clo_cerradas", tarjeta: true },
  { k: "cierre", t: "% cierre (cierres ÷ realizadas)", g: "Cierres", fmt: "pct", mejor: "alto", f: "cerradas / realizadas", obj: "ceo_ventas_pct_cierre", tarjeta: true },
  { k: "contratado", t: "Contratado", g: "Dinero", fmt: "eur", mejor: "alto", m: "clo_contratado", tarjeta: true },
  { k: "recolectado", t: "Recolectado", g: "Dinero", fmt: "eur", mejor: "alto", m: "clo_recolectado" },
  { k: "rec_cont", t: "Recolectado ÷ contratado", g: "Dinero", fmt: "pct", mejor: "alto", f: "recolectado / contratado" },
  { k: "ticket", t: "Ticket medio", g: "Dinero", fmt: "eur", mejor: "alto", f: "contratado / cerradas" },
  { k: "com_setter", t: "Comisiones setter", g: "Dinero", fmt: "eur", m: "clo_comision_setter" },
  { k: "com_closer", t: "Comisiones closer", g: "Dinero", fmt: "eur", m: "clo_comision_closer" },
];

/** Marketing: suma de todos los embudos (m = clave de la métrica del embudo). Cada embudo tiene además su propia tabla. */
const MKT: Def[] = [
  { k: "inversion", t: "Inversión en anuncios", g: "Todos los embudos", fmt: "eur", m: "inversion", tarjeta: true },
  { k: "leads", t: "Registros", g: "Todos los embudos", fmt: "num", mejor: "alto", m: "leads" },
  { k: "agendas", t: "Agendas", g: "Todos los embudos", fmt: "num", mejor: "alto", m: "agendas", tarjeta: true },
  { k: "cierres", t: "Cierres", g: "Todos los embudos", fmt: "num", mejor: "alto", m: "cierres", tarjeta: true },
  { k: "contratado", t: "Contratado", g: "Todos los embudos", fmt: "eur", mejor: "alto", m: "contratado" },
  { k: "cobrado", t: "Cobrado", g: "Todos los embudos", fmt: "eur", mejor: "alto", m: "cobrado" },
  { k: "cac", t: "CAC (inversión ÷ cierres)", g: "Todos los embudos", fmt: "eur", mejor: "bajo", f: "inversion / cierres", obj: "ceo_marketing_cac_sin_comisiones", tarjeta: true },
  { k: "roas", t: "ROAS (contratado ÷ inversión)", g: "Todos los embudos", fmt: "x", mejor: "alto", f: "contratado / inversion", obj: "ceo_marketing_roas", tarjeta: true },
];

export const PANELES: InfoPanel[] = [
  { id: "ceo", t: "CEO", ruta: "/metricas", fuente: "Resumen de cada área (cada cifra sale de su panel)", defs: [] },
  { id: "finanzas", t: "Finanzas", ruta: "/metricas/finanzas", fuente: "Sheet «FINANZAS FITMANPOWER (OFICIAL)» › GLOBAL", defs: FIN },
  { id: "marketing", t: "Marketing", ruta: "/metricas/marketing", fuente: "Embudos de la app (cada edición cuenta en el mes de su fecha clave)", defs: MKT },
  { id: "setting", t: "Setting", ruta: "/metricas/setting", fuente: "Sheet «MARKETING Y VENTAS» › Setter KPI + Setter KPI IA",
    desglose: [{ k: "setter", t: "Setter" }, { k: "sistema", t: "Sistema de captación" }], defs: SET },
  { id: "closing", t: "Closing", ruta: "/metricas/closing", fuente: "Sheet «MARKETING Y VENTAS» › 📞 Llamadas (por fecha de la llamada)",
    desglose: [{ k: "closer", t: "Closer" }, { k: "setter", t: "Setter" }, { k: "sistema", t: "Sistema de captación" }], defs: CLO },
  { id: "servicio", t: "Servicio", ruta: "/metricas/servicio", fuente: "Sheet «CUADRO DE MANDOS» › CEO", defs: SERV },
];
export const panel = (id: PanelId) => PANELES.find((p) => p.id === id)!;

/** Lo que enseña el panel CEO de cada área (claves del catálogo de su panel). */
export const RESUMEN_CEO: { panel: PanelId; ks: string[] }[] = [
  { panel: "finanzas", ks: ["facturacion", "gastos", "beneficio", "margen"] },
  { panel: "servicio", ks: ["altas", "bajas", "pct_renov", "pct_exito"] },
  { panel: "marketing", ks: ["inversion", "cierres", "cac", "roas"] },
  { panel: "setting", ks: ["contactos", "agendadas", "pct_agenda"] },
  { panel: "closing", ks: ["realizadas", "show", "cierre", "contratado"] },
];
