import { test } from "node:test";
import assert from "node:assert/strict";
import { mezclar, noEntrenan, okrPeso, okrSemana, okrTresMeses, pasarALaApp, pesosDeLaApp, ultimaSemana, ultimoMesCerrado, videosSoporte, type Clienta, type Semana } from "../../supabase/functions/mkt-metricas/okr.ts";
import type { Fila } from "../../supabase/functions/mkt-metricas/hojas.ts";
import type { FilaMes } from "./datos.ts";
import { coachesDe, mesDe, OKR_BASE, tresMeses, valor } from "./okr.ts";

const cli = (id: number, coach_id: string | null = null, phone: string | null = null, name = "", no_gym = false): Clienta => ({ id, coach_id, name, surname: null, phone, no_gym, status: "activo", start_date: null });
const D = ["mon", "tue", "wed", "thu", "fri"];
const sem = (client_id: number, week_start: string, e: number, video = 0, ap = true): Semana =>
  ({ client_id, week_start, train_apuntado: ap, weight: null, ...Object.fromEntries(D.flatMap((d, i) => [[d + "_train", i < e], [d + "_video", i < video]])) });
const filas = (f: Fila[]) => f as unknown as FilaMes[];
const [ENTRENOS, VIDEOS, FUERZA, PESO] = OKR_BASE;

test("cada lunes toca la semana anterior entera, y el mes cambia el día 1", () => {
  assert.deepEqual(["2026-12-27", "2026-12-28", "2026-12-30", "2027-01-03", "2027-01-04"].map(ultimaSemana), ["2026-12-14", "2026-12-21", "2026-12-21", "2026-12-21", "2026-12-28"]);
  assert.deepEqual(["2026-12-31", "2027-01-01"].map(ultimoMesCerrado), ["2026-11", "2026-12"]);
  assert.deepEqual(["2026-12-21", "2026-12-28"].map(mesDe), ["2026-11", "2026-12"]); // jueves 31-dic → noviembre; jueves 7-ene → diciembre
});

test("OKR 1 y 2: sin las que no entrenan con nosotros ni las sin apuntar; los vídeos, solo de las que entrenan 3 días", () => {
  const S = "2026-12-21", clientas = [cli(1, "x"), cli(2, "x"), cli(3, "y"), cli(4, "y", null, "", true), cli(5, "y")];
  const base = { clientas, coaches: new Map([["x", "Ana"], ["y", "Eva"]]), fuera: noEntrenan(clientas, []) };
  const f = filas(okrSemana(base, [sem(1, S, 3, 3), sem(2, S, 4, 1), sem(3, S, 1, 1), sem(4, S, 0), sem(5, S, 0, 0, false), sem(3, "2026-12-14", 5)], S, new Map([[1, 3], [3, 3]])));
  assert.deepEqual(valor(ENTRENOS, f, S, ""), { si: 2, de: 3 });
  assert.deepEqual(valor(ENTRENOS, f, S, "Eva"), { si: 0, de: 1 });
  assert.deepEqual(valor({ ...ENTRENOS, dias: 1 }, f, S, ""), { si: 3, de: 3 });
  assert.deepEqual(valor(VIDEOS, f, S, ""), { si: 1, de: 1 }); // de la 2 no se encuentra su grupo
  assert.deepEqual(valor({ ...VIDEOS, fuente: "coach" }, f, S, ""), { si: 1, de: 2 });
  assert.equal(valor(VIDEOS, f, S, "Eva"), null);
  assert.deepEqual(coachesDe(f), ["Ana", "Eva"]);
});

test("«no entrena con nosotros»: manda la ficha; si no dice nada, la app anterior", () => {
  const c = [cli(1, null, "600 000 001", "", true), cli(2, null, "+34600000002"), cli(3, null, "600000003", "", true)];
  const f = [{ id: "a", nombre: "a", telefono: null, extra: { anterior: 1, sinEntreno: false } }, { id: "b", nombre: "b", telefono: "34600000002", extra: { sinEntreno: true } }];
  assert.deepEqual([...noEntrenan(c, f)], [2, 3]);
});

test("vídeos en Soporte: días distintos, hora de España, sin los del equipo ni los de grupos comunes", () => {
  const S = "2026-12-21", m = (contacto: string, tel: string, at: string, adjunto: string | null = "st:x|video/mp4||9") => ({ contacto, autor_tel: "34" + tel, at, adjunto });
  const ms = [m("ana@g.us", "600000001", "2026-12-21T10:00:00Z"), m("ana@g.us", "600000001", "2026-12-21T11:00:00Z"), m("ana@g.us", "600000001", "2026-12-22T23:30:00Z"), // 23-dic en España
    m("ana@g.us", "600000001", "2026-12-24T10:00:00Z", "st:x|image/jpeg||"), m("ana@g.us", "600000001", "2026-12-27T23:30:00Z"), // ya es lunes 28
    ...["ana", "eva", "g3", "g4", "g5", "g6"].map((g) => m(g + "@g.us", "699999999", "2026-12-25T10:00:00Z")), // la coach
    ...["600000001", "600000002", "600000003"].map((t) => m("comun@g.us", t, "2026-12-26T10:00:00Z")),
    m("eva@g.us", "611111111", "2026-12-23T10:00:00Z", null)];
  const r = videosSoporte([cli(1, null, "600000001", "Ana"), cli(2, null, null, "Eva López"), cli(3, null, "600000003", "Sara")], [{ id: "e", nombre: "Eva", telefono: "600000002", extra: { anterior: 2 } }], [{ jid: "eva@g.us", nombre: "Seg. Eva Lopez" }], ms, S);
  assert.deepEqual([...r], [[1, 2], [2, 0]]);
});

test("OKR 4: media de kilos por semana en las 4 últimas del mes, solo con los dos pesos", () => {
  const w = (client_id: number, week_start: string, weight: number): Semana => ({ client_id, week_start, train_apuntado: false, weight });
  const f = filas(okrPeso({ clientas: [1, 2, 3, 4].map((i) => cli(i, "x")), coaches: new Map([["x", "Ana"]]), fuera: new Set() },
    [w(1, "2026-11-02", 72), w(1, "2026-11-30", 70), w(2, "2026-11-02", 72), w(2, "2026-11-30", 70.4), w(3, "2026-11-23", 60), w(4, "2026-11-02", 80), w(4, "2026-12-07", 70)], "2026-11"));
  assert.deepEqual(valor(PESO, f, "2026-12-21", "Ana"), { si: 1, de: 2 });
  assert.deepEqual(valor({ ...PESO, kg: 0.4 }, f, "2026-12-21", ""), { si: 2, de: 2 });
  assert.equal(valor(PESO, f, "2026-12-28", ""), null);
});

test("OKR 3: lo apuntado a mano ese mes, sumado para el equipo", () => {
  const a = { fuerza: { "2026-11": { Ana: [3, 10], Eva: [5, 10] } } } as Record<string, Record<string, Record<string, [number, number]>>>;
  assert.deepEqual(valor(FUERZA, [], "2026-12-21", "", a), { si: 8, de: 20 });
  assert.equal(valor(FUERZA, [], "2026-12-21", "Sara", a), null);
});

test("OKR 3: solo cuentan las activas con 13 semanas o más desde su semana 0", () => {
  const c = (id: number, start_date: string | null, status = "activo") => ({ ...cli(id, "x"), start_date, status });
  const f = filas(okrTresMeses({ clientas: [c(1, "2026-08-25"), c(2, "2026-09-14"), c(3, null), c(4, "2026-01-05", "inactivo"), c(5, "2026-01-05")], coaches: new Map([["x", "Ana"]]), fuera: new Set([5]) },
    new Map([[2, "2026-08-31"], [3, "2026-09-07"]]), "2026-11"));
  assert.equal(tresMeses(f, "2026-11", "Ana"), 2); // la 1 por su inicio y la 2 por la semana 0 ajustada
  assert.equal(tresMeses(f, "2026-12", "Ana"), 0);
});

test("al empezar a entrenar en la app, cada clienta pasa a contar por ella, sin contar dos veces", () => {
  const S0 = "2027-01-04", S1 = "2027-01-11", S2 = "2027-01-18";
  const ficha = (id: string, anterior: number | null, mas = {}) => ({ id, nombre: "Ficha " + id, telefono: null, extra: anterior ? { anterior } : {}, coach_id: null, estado: "activo", ...mas });
  const t = (cliente_id: string, fecha: string, hecha = true, app: string | null = "true") => ({ cliente_id, fecha, hecha, app });
  const fichas = [ficha("a", 1), ficha("b", 2), ficha("c", null, { coach_id: "e1" }), ficha("d", null, { extra: { demo: "true" } })];
  const tareas = [
    t("a", "2027-01-11"), t("a", "2027-01-13"), t("a", "2027-01-15", true, null), // empieza el lunes 11; el del 15 se lo marca el coach en la ficha
    t("a", "2027-01-18"), t("a", "2027-01-20", false),
    t("b", "2027-01-11", true, null), // solo lo ha marcado el coach: sigue por la app anterior
    t("c", "2027-01-11"), t("c", "2027-01-11"), t("c", "2027-01-12"), t("c", "2027-01-18", false), // dos el mismo día son un día
    t("d", "2027-01-11")];
  const r = pasarALaApp({ clientas: [cli(1, "x"), cli(2, "x")], fichas, coaches: new Map([["x", "Ana"], ["y", "Eva Ruiz"]]) }, tareas, [{ id: "e1", nombre: "eva" }]);
  const tr = [S0, S1, S2].flatMap((s) => [sem(1, s, 4, 2), sem(2, s, 3)]);
  const f = filas([S0, S1, S2].flatMap((s) => okrSemana({ ...r, fuera: new Set() }, mezclar(tr, r.app, s), s, null)));
  const hay = (s: string, coach = "") => f.filter((x) => x.dim === "sem:" + s + (coach && "|coach:" + coach) && x.metrica.startsWith("okr_dias_")).map((x) => x.metrica.slice(9) + "x" + x.valor).sort();
  assert.deepEqual(hay(S0), ["3x1", "4x1"]); // aún todo de la app anterior
  assert.deepEqual(hay(S1), ["2x1", "3x1", "5x1"]); // la 1: lunes a jueves de la anterior y viernes de la app
  assert.deepEqual(hay(S2), ["0x1", "1x1", "3x1"]); // la 1 ya solo por la app, aunque el coach marque 4
  assert.deepEqual(hay(S1, "Eva Ruiz"), ["2x1"]);
});

test("en la app, una semana sin entrenos puestos o de una clienta en pausa no cuenta", () => {
  const t = (fecha: string, hecha: boolean) => ({ cliente_id: "a", fecha, hecha, app: hecha ? "true" : null });
  const dias = (estado: string, s: string) => {
    const r = pasarALaApp({ clientas: [], fichas: [{ id: "a", nombre: "Ana", telefono: null, extra: null, estado }], coaches: new Map() }, [t("2027-01-04", true), t("2027-01-11", false)], []);
    return okrSemana({ ...r, fuera: new Set() }, mezclar([], r.app, s), s, null).map((x) => x.metrica);
  };
  assert.deepEqual(dias("activo", "2027-01-11"), ["okr_dias_0"]);
  assert.deepEqual(dias("pausado", "2027-01-11"), []);
  assert.deepEqual(dias("activo", "2027-01-18"), []);
});

test("OKR 4 en la app: sigue con el peso de la ficha, sin repetir la semana, y entra quien nunca estuvo en la anterior", () => {
  const w = (client_id: number, week_start: string, weight: number): Semana => ({ client_id, week_start, train_apuntado: false, weight });
  const m = (cliente_id: string, fecha: string, peso: number) => ({ cliente_id, fecha, peso });
  const medidas = [m("a", "2026-12-14", 99), m("a", "2027-01-06", 50), m("a", "2027-01-27", 70), m("n", "2026-12-30", 80), m("n", "2027-01-25", 79)];
  const r = pasarALaApp({ clientas: [cli(1, "x")], fichas: [{ id: "a", nombre: "Ana", telefono: null, extra: { anterior: 1 } }, { id: "n", nombre: "Nueva", telefono: null, extra: null, estado: "activo" }], coaches: new Map([["x", "Ana"]]) }, [], [], medidas);
  const tr = [w(1, "2026-12-28", 72), w(1, "2027-01-04", 71)], nuevos = pesosDeLaApp(r, tr, medidas);
  assert.deepEqual(nuevos.map((x) => [x.client_id, x.week_start, x.weight]), [[-1, "2026-12-28", 80], [-1, "2027-01-25", 79], [1, "2027-01-25", 70]]);
  const f = filas(okrPeso({ ...r, fuera: new Set() }, [...tr, ...nuevos], "2027-01"));
  assert.deepEqual(valor(PESO, f, "2027-02-01", ""), { si: 1, de: 2 });
  assert.equal(r.app.size, 0); // pesarse en la app no cambia de dónde salen los entrenos
});
