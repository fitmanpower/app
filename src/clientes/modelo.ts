// Correspondencia entre las colecciones del módulo Clientes (como las usa la interfaz) y sus tablas en Supabase.
// Cada colección tiene su tabla mkt_cl_*; cada campo de la interfaz va a su columna, y lo que no tiene
// columna propia se guarda en «extra». Las medidas y check-ins de cada clienta viven en tablas aparte.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Doc = { id: string; [k: string]: any };
export type Col =
  | "clients" | "programs" | "sessions" | "payments" | "plans" | "exercises" | "tasks" | "stypes" | "products"
  | "vouchers" | "leads" | "workouts" | "forms" | "team" | "recipes" | "foods" | "achievements" | "docs" | "videos"
  | "groups" | "coupons" | "schedules" | "plangroups" | "tags" | "settings" | "menus" | "mplantillas" | "nexts";

export const COLS: Col[] = [
  "clients", "programs", "sessions", "payments", "plans", "exercises", "tasks", "stypes", "products", "vouchers",
  "leads", "workouts", "forms", "team", "recipes", "foods", "achievements", "docs", "videos", "groups", "coupons",
  "schedules", "plangroups", "tags", "settings", "menus", "mplantillas", "nexts",
];

type Campo = [clave: string, columna: string, tipo?: "fecha" | "num" | "int" | "uuid" | "uuids"];
export type Mapa = { tabla: string; campos: Campo[]; fijo?: Record<string, unknown>; filtro?: [string, string] };

export const MAPAS: Record<Col, Mapa> = {
  team: { tabla: "mkt_cl_equipo", campos: [["name", "nombre"], ["email", "email"], ["role", "rol"]] },
  settings: {
    tabla: "mkt_cl_ajustes",
    campos: [["welcome", "bienvenida"], ["welcomeVideo", "video_bienvenida"], ["initialFormId", "formulario_inicial_id", "uuid"],
      ["bookAhead", "reservar_dias", "int"], ["viewAhead", "ver_dias", "int"], ["cancelHours", "cancelar_horas", "int"],
      ["recovery", "recuperar"], ["recoveryDays", "recuperar_dias", "int"]],
  },
  exercises: { tabla: "mkt_cl_ejercicios", campos: [["name", "nombre"], ["muscle", "grupo"], ["equip", "material"], ["video", "video"], ["cues", "descripcion"]] },
  workouts: { tabla: "mkt_cl_workouts", campos: [["name", "nombre"], ["desc", "descripcion"], ["wtype", "tipo"], ["text", "texto"], ["items", "items"], ["created", "creado"]] },
  plans: {
    tabla: "mkt_cl_planes",
    campos: [["name", "nombre"], ["desc", "descripcion"], ["ptype", "tipo"], ["target", "objetivo"], ["days", "dias"], ["meals", "comidas"],
      ["kcal", "kcal", "num"], ["p", "p", "num"], ["c", "c", "num"], ["f", "f", "num"]],
  },
  programs: {
    tabla: "mkt_cl_programas",
    campos: [["name", "nombre"], ["desc", "descripcion"], ["level", "nivel"], ["weeks", "semanas", "int"], ["days", "dias"], ["plan", "plan"],
      ["nextProgram", "siguiente_id", "uuid"], ["archiveEnd", "archivar_al_terminar"], ["created", "creado"]],
  },
  recipes: {
    tabla: "mkt_cl_recetas",
    campos: [["name", "nombre"], ["mins", "minutos", "int"], ["kcal", "kcal", "num"], ["p", "p", "num"], ["c", "c", "num"], ["f", "f", "num"],
      ["tags", "etiquetas"], ["ingredients", "ingredientes"], ["steps", "pasos"]],
  },
  foods: { tabla: "mkt_cl_alimentos", campos: [["name", "nombre"], ["kcal", "kcal", "num"], ["p", "p", "num"], ["c", "c", "num"], ["f", "f", "num"]] },
  plangroups: { tabla: "mkt_cl_agrupaciones", campos: [["name", "nombre"], ["desc", "descripcion"], ["planIds", "plan_ids", "uuids"]] },
  forms: { tabla: "mkt_cl_formularios", campos: [["name", "nombre"], ["kind", "tipo"], ["questions", "preguntas"]] },
  docs: {
    tabla: "mkt_cl_documentos", fijo: { tipo: "documento" }, filtro: ["tipo", "documento"],
    campos: [["name", "nombre"], ["desc", "descripcion"], ["url", "url"], ["cats", "categorias"], ["vis", "visible_para"], ["tags", "etiquetas"]],
  },
  videos: {
    tabla: "mkt_cl_documentos", fijo: { tipo: "video" }, filtro: ["tipo", "video"],
    campos: [["name", "nombre"], ["desc", "descripcion"], ["url", "url"], ["cats", "categorias"], ["vis", "visible_para"], ["tags", "etiquetas"]],
  },
  // Nutrición: Menú 1…6 de cada clienta y plantillas de menú del equipo (misma tabla, distinto tipo).
  menus: {
    tabla: "mkt_cl_menus", fijo: { tipo: "menu" }, filtro: ["tipo", "menu"],
    campos: [["clientId", "cliente_id", "uuid"], ["n", "numero", "int"], ["mes", "mes", "fecha"], ["status", "estado"], ["meals", "comidas"],
      ["week", "semana"], ["changes", "cambios"]],
  },
  mplantillas: {
    tabla: "mkt_cl_menus", fijo: { tipo: "plantilla" }, filtro: ["tipo", "plantilla"],
    campos: [["name", "nombre"], ["meals", "comidas"], ["week", "semana"]],
  },
  achievements: {
    tabla: "mkt_cl_logros",
    campos: [["cat", "categoria"], ["name", "nombre"], ["desc", "descripcion"], ["cond", "condicion"], ["ex", "ejercicio"], ["goal", "meta", "num"], ["dur", "duracion"]],
  },
  tags: { tabla: "mkt_cl_etiquetas", campos: [["name", "nombre"], ["programId", "programa_id", "uuid"], ["planId", "plan_id", "uuid"]] },
  clients: {
    tabla: "mkt_cl_clientes",
    campos: [["name", "nombre"], ["email", "email"], ["phone", "telefono"], ["goal", "objetivo"], ["sex", "sexo"], ["birth", "nacimiento", "fecha"],
      ["age", "edad", "int"], ["height", "altura", "num"], ["tags", "etiquetas"], ["allergies", "alergias"], ["clinical", "clinica"], ["notes", "notas"],
      ["fee", "cuota", "num"], ["status", "estado"], ["coachId", "coach_id", "uuid"], ["start", "alta", "fecha"], ["archiveOn", "archivar_el", "fecha"],
      ["nutritionId", "plan_nutricional_id", "uuid"], ["subId", "suscripcion_id", "uuid"], ["subStart", "suscripcion_inicio", "fecha"]],
  },
  tasks: {
    tabla: "mkt_cl_tareas",
    campos: [["clientId", "cliente_id", "uuid"], ["type", "tipo"], ["date", "fecha", "fecha"], ["time", "hora"], ["title", "titulo"],
      ["wid", "workout_id", "uuid"], ["wtype", "workout_tipo"], ["items", "items"], ["text", "texto"], ["habId", "habito_id"],
      ["planId", "plan_id", "uuid"], ["msg", "mensaje"], ["dist", "distancia", "num"], ["mins", "minutos", "num"],
      ["programId", "programa_id", "uuid"], ["programName", "programa_nombre"], ["done", "hecha"], ["doneAt", "hecha_el"],
      ["result", "resultado"], ["rpe", "rpe", "int"], ["loads", "cargas"], ["res", "res"], ["note", "nota"]],
  },
  // Programa enlazado que espera a que acabe el anterior. Al entrar en el calendario se marca puesto_el y deja de cargarse.
  nexts: { tabla: "mkt_cl_siguientes", campos: [["clientId", "cliente_id", "uuid"], ["programId", "programa_id", "uuid"], ["afterId", "tras_id", "uuid"], ["date", "empieza", "fecha"]] },
  groups: {
    tabla: "mkt_cl_grupos",
    campos: [["name", "nombre"], ["desc", "descripcion"], ["members", "miembros", "uuids"], ["canComment", "pueden_comentar"], ["programs", "programas"]],
  },
  stypes: { tabla: "mkt_cl_tipos_sesion", campos: [["name", "nombre"], ["color", "color"], ["capacity", "plazas", "int"], ["dur", "duracion", "int"], ["price", "precio", "num"]] },
  schedules: {
    tabla: "mkt_cl_horarios",
    campos: [["title", "titulo"], ["mode", "modo"], ["dur", "duracion", "int"], ["stypeId", "tipo_id", "uuid"], ["org", "organizador"], ["desc", "descripcion"], ["hours", "franjas"]],
  },
  sessions: {
    tabla: "mkt_cl_sesiones",
    campos: [["stypeId", "tipo_id", "uuid"], ["participants", "participantes", "uuids"], ["date", "fecha", "fecha"], ["time", "hora"],
      ["dur", "duracion", "int"], ["mode", "modo"], ["done", "hecha"], ["note", "nota"]],
  },
  products: {
    tabla: "mkt_cl_productos",
    campos: [["name", "nombre"], ["desc", "descripcion"], ["kind", "tipo"], ["price", "precio", "num"], ["tax", "iva", "num"], ["every", "cada", "int"],
      ["unit", "periodo"], ["trial", "prueba_dias", "int"], ["setup", "alta", "num"], ["sessions", "sesiones", "int"], ["stypeId", "tipo_sesion_id", "uuid"],
      ["programId", "programa_id", "uuid"], ["tag", "etiqueta"], ["visible", "visible"]],
  },
  coupons: {
    tabla: "mkt_cl_cupones",
    campos: [["code", "codigo"], ["ctype", "tipo"], ["off", "descuento", "num"], ["dur", "duracion"], ["months", "meses", "int"], ["used", "usos", "int"], ["max", "max_usos", "int"]],
  },
  payments: {
    tabla: "mkt_cl_pagos",
    campos: [["clientId", "cliente_id", "uuid"], ["productId", "producto_id", "uuid"], ["concept", "concepto"], ["amount", "importe", "num"],
      ["discount", "descuento", "num"], ["coupon", "cupon"], ["date", "fecha", "fecha"], ["paid", "pagado"], ["method", "metodo"]],
  },
  vouchers: {
    tabla: "mkt_cl_bonos",
    campos: [["clientId", "cliente_id", "uuid"], ["productId", "producto_id", "uuid"], ["name", "nombre"], ["total", "total", "int"],
      ["used", "usadas", "int"], ["date", "fecha", "fecha"], ["log", "historial"]],
  },
  leads: {
    tabla: "mkt_cl_leads",
    campos: [["name", "nombre"], ["email", "email"], ["phone", "telefono"], ["source", "origen"], ["status", "estado"], ["productId", "producto_id", "uuid"],
      ["notes", "notas"], ["date", "fecha", "fecha"]],
  },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const vacio = (v: unknown) => v === undefined || v === null || v === "";

function aColumna(v: unknown, tipo?: Campo[2]) {
  if (tipo === "uuid") return typeof v === "string" && UUID.test(v) ? v : null;
  if (tipo === "uuids") return Array.isArray(v) ? v.filter((x) => typeof x === "string" && UUID.test(x)) : [];
  if (tipo === "fecha") return vacio(v) ? null : String(v).slice(0, 10);
  if (tipo === "num" || tipo === "int") {
    if (vacio(v)) return null;
    const n = parseFloat(String(v).replace(",", "."));
    return isFinite(n) ? (tipo === "int" ? Math.round(n) : n) : null;
  }
  return v === undefined ? null : v;
}

function deColumna(v: unknown, tipo?: Campo[2]) {
  if (v === null || v === undefined) return tipo === "uuids" ? [] : undefined;
  if (tipo === "num" || tipo === "int") return Number(v);
  return v;
}

/** Documento de la interfaz → fila de la tabla. */
export function aFila(col: Col, empresaId: string, d: Doc): Record<string, unknown> {
  const m = MAPAS[col];
  const fila: Record<string, unknown> = { empresa_id: empresaId, ...(m.fijo || {}) };
  if (col !== "settings") fila.id = d.id;
  // «semanas» es obligatoria: el editor de programas solo guarda el plan semana a semana.
  if (col === "programs") d = { ...d, weeks: Array.isArray(d.plan) && d.plan.length ? d.plan.length : Number(d.weeks) > 0 ? Number(d.weeks) : 1 };
  const usadas = new Set(["id", "metrics", "checkins", "formsReq"]);
  for (const [k, c, t] of m.campos) {
    usadas.add(k);
    const v = aColumna(d[k], t);
    if (c === "creado" && v == null) continue;
    if (k === "doneAt") fila[c] = v ? new Date(String(v).replace(" ", "T")).toISOString() : null;
    else if (c === "items" || c === "cargas" || c === "historial" || c === "dias" || c === "comidas" || c === "plan" || c === "preguntas" || c === "programas" || c === "semana" || c === "cambios")
      fila[c] = v ?? [];
    else if (c === "franjas") fila[c] = v ?? {};
    else if (c === "etiquetas" && col !== "recipes") fila[c] = Array.isArray(v) ? v : [];
    else if (c === "categorias") fila[c] = Array.isArray(v) ? v : [];
    else if ((c === "hecha" || c === "visible" || c === "recuperar" || c === "pueden_comentar" || c === "archivar_al_terminar")) fila[c] = c === "visible" || c === "pueden_comentar" ? v !== false : !!v;
    else fila[c] = v;
  }
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) if (!usadas.has(k) && v !== undefined) extra[k] = v;
  fila.extra = extra;
  return fila;
}

/** Fila de la tabla → documento de la interfaz. */
export function aDoc(col: Col, fila: Record<string, unknown>): Doc {
  const m = MAPAS[col];
  const d: Doc = { ...((fila.extra as object) || {}), id: col === "settings" ? "app" : String(fila.id) };
  for (const [k, c, t] of m.campos) {
    const v = deColumna(fila[c], t);
    if (v === undefined) continue;
    // Un programa sin semanas detalladas usa sus «días»: una lista vacía equivale a no tener plan.
    if (col === "programs" && k === "plan" && Array.isArray(v) && !v.length) continue;
    if (k === "doneAt" && typeof v === "string") {
      const f = new Date(v);
      const p = (n: number) => String(n).padStart(2, "0");
      d[k] = `${f.getFullYear()}-${p(f.getMonth() + 1)}-${p(f.getDate())} ${p(f.getHours())}:${p(f.getMinutes())}`;
    } else if (k === "created" && typeof v === "string") d[k] = v.slice(0, 10);
    else d[k] = v;
  }
  return d;
}
