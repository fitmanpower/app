// Llamadas de venta: con la grabación, la IA rellena el resultado de la llamada (estado, follow-up, programa, forma de pago, tipo de lead, coach,
// inicio…) para que no quede ninguna sin registrar. Si el closer ya puso el resultado, se respeta y solo se completa lo que dejó vacío.
// Nunca pisa nada; lo que no se diga en la llamada se lo pide la app al closer al día siguiente.
// No rellena email ni teléfono: dictados en una llamada se transcriben mal, y ahí se mandan el contrato y los accesos.
// deno-lint-ignore no-explicit-any
type SupabaseClient = any; // sin importar el tipo de npm: así los tests de la web también leen este archivo

/** Solo «Falta resultado»: la grabación ya la ha dado por hecha (hablaron dos o más). Si solo habló uno, el lead no vino y no se toca. */
const SIN_RESULTADO = "realizada";
const FINALES = ["cerrada", "reserva", "en_fup", "no_cerrada", "realizada_no_cualifica"];
const FORMAS = [{ k: "Pago único", plazos: 1 }, { k: "2 plazos", plazos: 2 }, { k: "3 plazos", plazos: 3 }, { k: "6 plazos", plazos: 6 }, { k: "Financiado", plazos: 1 }];

const CAMPOS = "id,empresa_id,agenda_id,estado,inicio,fup_at,tipo_lead,oferta_id,pago_metodo,contratado,recolectado,comision,resultado_motivo,notas_closer,historial,coach,inicio_programa,tiempo_extra,notas_coach,updated_at";

type Oferta = { id: string; nombre: string; precio: number | null; comision_pct: number };
export type CitaVenta = {
  id: string; estado: string; inicio: string; fup_at: string | null; tipo_lead: string | null; oferta_id: string | null; pago_metodo: string | null;
  contratado: number | null; recolectado: number | null; resultado_motivo: string | null; notas_closer: unknown; historial: unknown;
  coach: string | null; inicio_programa: string | null; tiempo_extra: string | null; notas_coach: string | null; comision: number | null;
  ofertas: Oferta[]; tipos: string[]; coaches: string[];
};

/** La llamada de venta de esta grabación (calendario de leads o, sin calendario, tipo de llamada de venta), si ya se hizo (sin resultado o con el que puso el closer). */
export async function citaVenta(db: SupabaseClient, citaId: string | null, tipoClave: string | null): Promise<CitaVenta | null> {
  if (!citaId) return null;
  const { data: c } = await db.from("mkt_citas")
    .select(CAMPOS)
    .eq("id", citaId).maybeSingle();
  if (!c || (c.estado !== SIN_RESULTADO && !FINALES.includes(c.estado))) return null;
  if (c.agenda_id) {
    const { data: a } = await db.from("mkt_agendas").select("tipo").eq("id", c.agenda_id).maybeSingle();
    if ((a?.tipo || "leads") !== "leads") return null;
  } else if (tipoClave !== "venta" && tipoClave !== "follow_up") return null;
  const [{ data: of }, { data: em }, { data: eq }] = await Promise.all([
    db.from("mkt_ofertas").select("id,nombre,precio,comision_pct,activa").eq("empresa_id", c.empresa_id),
    db.from("mkt_empresas").select("repesca_cfg").eq("id", c.empresa_id).maybeSingle(),
    db.from("mkt_equipo").select("nombre").eq("empresa_id", c.empresa_id).eq("activo", true).contains("roles", ["coach"]),
  ]);
  const tipos = Array.isArray(em?.repesca_cfg?.tipos) ? (em!.repesca_cfg.tipos as unknown[]).filter((x): x is string => typeof x === "string") : [];
  return { ...c, ofertas: ((of ?? []) as (Oferta & { activa: boolean })[]).filter((o) => o.activa || o.id === c.oferta_id), tipos, coaches: ((eq ?? []) as { nombre: string }[]).map((x) => x.nombre) } as CitaVenta;
}

/** Lo que se le pide a la IA (va dentro del JSON del análisis). */
export function pideVenta(c: CitaVenta) {
  const d = new Date(c.inicio);
  return {
    texto: `Es una llamada de venta del ${d.toISOString().slice(0, 10)} (${d.toLocaleDateString("es-ES", { weekday: "long", timeZone: "Europe/Madrid" })}). ` +
      "Rellena «venta» con cómo acabó y los demás datos, cada uno solo si se dice claramente en la llamada; si no, null." +
      (c.estado !== SIN_RESULTADO ? ` El equipo ya la ha apuntado como «${c.estado}».` : ""),
    forma: {
      estado: "cerrada (compra y paga el programa) | reserva (paga solo una señal) | en_fup (quedan en volver a hablar) | no_cerrada (no compra) | realizada_no_cualifica (no es para el programa) | null",
      fup: "AAAA-MM-DD: día acordado para volver a hablar (solo en_fup), o null",
      programa: c.ofertas.length ? `uno de: ${c.ofertas.map((o) => o.nombre).join(" / ")}, o null` : "nombre del programa que compra, o null",
      forma_pago: `una de: ${FORMAS.map((f) => f.k).join(" / ")}, o null`,
      importe: "número en euros: lo que paga hoy (la señal en una reserva), o null",
      tipo_lead: c.tipos.length ? `si no compra, el que mejor encaje: ${c.tipos.join(" / ")}, o null` : "null",
      motivo: "una frase: por qué no compra o no cualifica, o null",
      coach: c.coaches.length ? `si compra, el coach que se le asigna: ${c.coaches.join(" / ")}, o null` : "null",
      inicio: "AAAA-MM-DD: si compra, el lunes en que dicen que empieza el programa, o null",
      tiempo_extra: "si compra y se le regala tiempo de más, cuánto (p. ej. «+2 semanas»), o null",
      notas_coach: "si compra, 1-3 frases para su coach: objetivo, qué le preocupa, horarios y salud, solo lo que haya dicho, o null",
    },
  };
}

const num = (v: unknown) => { const n = Number(String(v ?? "").replace(",", ".").replace(/[^\d.-]/g, "")); return v != null && v !== "" && Number.isFinite(n) ? n : null; };
const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const NOMBRES: Record<string, string> = { fup_at: "día de follow-up", resultado_motivo: "motivo", tipo_lead: "tipo de lead", oferta_id: "programa", pago_metodo: "forma de pago", contratado: "contratado",
  recolectado: "recolectado", coach: "coach", inicio_programa: "fecha de inicio", tiempo_extra: "tiempo extra", notas_coach: "notas para el coach" };
const vacio = (x: unknown) => x == null || x === "";
const texto = (x: unknown, n: number) => (typeof x === "string" && x.trim().toLowerCase() !== "null" ? x.trim().slice(0, n) : "");
const fecha = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) ? x : null);

/** Qué se cambia en la llamada con lo que dice la grabación: solo lo que está vacío. null si no hay nada que poner. */
export function cambiosVenta(c: CitaVenta, v: Record<string, any> | null | undefined): { estado: string; cambios: Record<string, unknown> } | null {
  if (!v || typeof v !== "object") return null;
  // Manda el resultado que puso el closer; si no hay, el que dice la grabación.
  const nuevo = c.estado === SIN_RESULTADO;
  const estado = nuevo ? (FINALES.includes(v.estado) ? v.estado as string : null) : c.estado;
  if (!estado || !FINALES.includes(estado)) return null;
  const cambios: Record<string, unknown> = {};
  const pon = (k: keyof CitaVenta, x: unknown) => { if (vacio(c[k]) && !vacio(x)) cambios[k] = x; };
  // Si la IA entendió otro final que el closer, lo que diga de ese final (motivo, día, dinero…) no vale para este.
  const coincide = nuevo || v.estado === estado;
  const compra = estado === "cerrada" || estado === "reserva";
  if (coincide) {
    const fup = fecha(v.fup);
    if (estado === "en_fup" && fup) pon("fup_at", `${fup}T08:00:00Z`);
    if (estado === "no_cerrada" || estado === "realizada_no_cualifica") pon("resultado_motivo", texto(v.motivo, 200));
    if (!compra && typeof v.tipo_lead === "string") pon("tipo_lead", c.tipos.find((x) => igual(x, v.tipo_lead)));
  }
  if (compra && coincide) {
    // Con dinero ya apuntado no se toca nada del cobro: cambiarlo rehace los pagos de esa venta.
    if (nuevo || (c.contratado == null && c.recolectado == null)) {
      const o = c.ofertas.find((x) => x.id === c.oferta_id) ?? (typeof v.programa === "string" ? c.ofertas.find((x) => igual(x.nombre, v.programa)) : undefined);
      if (o) pon("oferta_id", o.id);
      const f = typeof v.forma_pago === "string" ? FORMAS.find((x) => igual(x.k, v.forma_pago) || v.forma_pago.toLowerCase().startsWith(x.k.toLowerCase())) : undefined;
      if (f && estado === "cerrada") pon("pago_metodo", f.k);
      const precio = o?.precio ?? null;
      if (c.contratado == null && precio != null) {
        cambios.contratado = precio;
        cambios.comision = Math.round(precio * (o?.comision_pct ?? 0)) / 100;
      }
      if (c.recolectado == null) {
        const imp = num(v.importe);
        // La forma de pago del closer manda sobre la que entendió la IA.
        const plazos = c.pago_metodo ? FORMAS.find((x) => x.k === c.pago_metodo)?.plazos : f?.plazos;
        if (estado === "reserva" && imp != null) cambios.recolectado = imp;
        else if (estado === "cerrada" && precio != null && plazos) cambios.recolectado = Math.round((precio / plazos) * 100) / 100;
        else if (estado === "cerrada" && imp != null) cambios.recolectado = imp;
      }
    }
    // Coach: por su nombre completo o por el de pila, si solo hay uno que se llame así.
    const quien = texto(v.coach, 80);
    const porPila = quien ? c.coaches.filter((x) => igual(x.trim().split(/\s+/)[0], quien.split(/\s+/)[0])) : [];
    pon("coach", quien && (c.coaches.find((x) => igual(x, quien)) ?? (porPila.length === 1 ? porPila[0] : undefined)));
    // El programa empieza siempre en lunes: otra fecha (o una lejana) es que se ha entendido mal.
    const ini = fecha(v.inicio), dias = ini ? (Date.parse(ini) - Date.parse(c.inicio)) / 864e5 : -9;
    if (ini && new Date(ini + "T12:00:00Z").getUTCDay() === 1 && dias > -1 && dias < 120) pon("inicio_programa", ini);
    pon("tiempo_extra", texto(v.tiempo_extra, 60));
    pon("notas_coach", texto(v.notas_coach, 600));
  }
  if (nuevo) Object.assign(cambios, { estado, resultado_at: new Date().toISOString() });
  return Object.keys(cambios).length ? { estado, cambios } : null;
}

/** Pone en la llamada lo que dice la grabación (solo lo que está vacío) y lo deja en sus notas y su historial. */
export async function completarVenta(db: SupabaseClient, antes: CitaVenta, v: Record<string, any> | null | undefined, grabId: string, resultado: string) {
  // El análisis tarda: se vuelve a leer la llamada por si el closer ha puesto algo mientras tanto.
  const { data: ya } = await db.from("mkt_citas").select(CAMPOS).eq("id", antes.id).maybeSingle();
  if (!ya) return null;
  const c = { ...antes, ...ya } as CitaVenta;
  const r = cambiosVenta(c, v);
  if (!r) return null;
  const nuevo = c.estado === SIN_RESULTADO, at = new Date().toISOString();
  const motivo = texto(v?.motivo, 200);
  const puesto = Object.keys(r.cambios).filter((k) => NOMBRES[k]).map((k) => NOMBRES[k]).join(", ");
  const notas = Array.isArray(c.notas_closer) ? c.notas_closer : [];
  const historial = Array.isArray(c.historial) ? c.historial : [];
  const cambios = { ...r.cambios, updated_at: at,
    notas_closer: [...notas, { t: at, quien: "Grabación", texto: nuevo
      ? "Según la grabación: " + [resultado, motivo && !resultado.includes(motivo) ? motivo : ""].filter(Boolean).join(". ") + (puesto ? `\nCompletado: ${puesto}. Repásalo.` : "")
      : `Completado con la grabación: ${puesto}. Repásalo.` }],
    ...(nuevo ? { historial: [...historial, { t: at, tipo: "estado", por: "grabacion", de: c.estado, a: r.estado, grabacion: grabId, detalle: "Resultado según la grabación" }] } : {}) };
  // Solo si nadie la ha cambiado mientras tanto.
  const { error } = await db.from("mkt_citas").update(cambios).eq("id", c.id).eq("updated_at", (ya as { updated_at: string }).updated_at);
  if (error) throw new Error(error.message);
  return r.estado;
}
