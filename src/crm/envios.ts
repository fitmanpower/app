// Mensajes que se están enviando desde Conversaciones. Viven fuera de la pantalla: al enviar se ven al momento, y se puede seguir escribiendo,
// cambiar de chat o de apartado sin esperar. Si uno falla, se queda en su chat para reintentarlo o descartarlo.
// Los de un mismo chat salen de uno en uno, en el orden en que se escribieron. Nada se reenvía solo.
import type { MensajeGuardado } from "./datos";

type Pendiente = { m: MensajeGuardado; hacer: () => Promise<MensajeGuardado>; fila: string; alFallar?: (error: string) => void };
type Oyente = (m: MensajeGuardado | null, error: string | null) => void;
const NADA: MensajeGuardado[] = [];
const pendientes = new Map<string, Pendiente[]>();
const fotos = new Map<string, MensajeGuardado[]>(); // lo que pinta la pantalla: misma lista mientras no cambie nada
const filas = new Map<string, Promise<void>>();
const pantallas = new Map<string, Set<() => void>>();
const oyentes = new Map<string, Set<Oyente>>();
let enCurso = 0;

const avisarAlCerrar = (e: BeforeUnloadEvent) => { e.preventDefault(); };
function contar(n: number) {
  const antes = enCurso;
  enCurso += n;
  if (typeof window === "undefined") return;
  if (!antes && enCurso) window.addEventListener("beforeunload", avisarAlCerrar);
  if (antes && !enCurso) window.removeEventListener("beforeunload", avisarAlCerrar);
}
function poner(chat: string, l: Pendiente[]) {
  if (l.length) { pendientes.set(chat, l); fotos.set(chat, l.map((p) => p.m)); } else { pendientes.delete(chat); fotos.delete(chat); }
  pantallas.get(chat)?.forEach((f) => f());
}
const cambiar = (chat: string, mid: string, c: Partial<MensajeGuardado>) =>
  poner(chat, (pendientes.get(chat) ?? []).map((p) => (p.m.mid === mid ? { ...p, m: { ...p.m, ...c } } : p)));
const apuntar = <T,>(mapa: Map<string, Set<T>>, chat: string, f: T) => {
  const s = mapa.get(chat) ?? new Set<T>();
  mapa.set(chat, s.add(f));
  return () => { s.delete(f); if (!s.size && mapa.get(chat) === s) mapa.delete(chat); };
};

export const pendientesDe = (chat: string): MensajeGuardado[] => fotos.get(chat) ?? NADA;
export const alCambiarPendientes = (chat: string, f: () => void) => apuntar(pantallas, chat, f);
/** Avisa de cada envío de ese chat al terminar: el mensaje ya guardado, o el motivo del fallo. */
export const escucharEnvios = (chat: string, f: Oyente) => apuntar(oyentes, chat, f);

function salir(chat: string, p: Pendiente): Promise<void> {
  contar(1);
  const { mid } = p.m;
  const turno = (filas.get(p.fila) ?? Promise.resolve()).then(async () => {
    try {
      const m = await p.hacer();
      descartar(chat, mid);
      oyentes.get(chat)?.forEach((f) => f(m, null));
    } catch (e) {
      const error = (e as Error)?.message || "No se pudo enviar";
      cambiar(chat, mid, { fallo: error, llego: false });
      const l = oyentes.get(chat);
      if (l?.size) l.forEach((f) => f(null, error)); else p.alFallar?.(error);
    } finally { contar(-1); }
  });
  filas.set(p.fila, turno);
  void turno.then(() => { if (filas.get(p.fila) === turno) filas.delete(p.fila); });
  return turno;
}
/** Enseña el mensaje en el chat y lo envía cuando le toque. «archivo»: va por otra fila, para que subir un vídeo no retenga lo que se escriba después.
 *  alFallar: solo si falla cuando ese chat ya no está en pantalla. */
export function encolar(chat: string, m: MensajeGuardado, hacer: () => Promise<MensajeGuardado>, opc: { archivo?: boolean; alFallar?: (error: string) => void } = {}): Promise<void> {
  const p: Pendiente = { m, hacer, fila: chat + (opc.archivo ? "|archivo" : ""), alFallar: opc.alFallar };
  poner(chat, [...(pendientes.get(chat) ?? []), p]);
  return salir(chat, p);
}
export function reintentar(chat: string, mid: string) {
  const p = pendientes.get(chat)?.find((x) => x.m.mid === mid);
  if (!p?.m.fallo) return; // ya está saliendo
  cambiar(chat, mid, { fallo: undefined });
  void salir(chat, pendientes.get(chat)!.find((x) => x.m.mid === mid)!);
}
export function descartar(chat: string, mid: string) {
  const p = pendientes.get(chat);
  const x = p?.find((y) => y.m.mid === mid);
  if (!p || !x) return;
  if (x.m.previa) URL.revokeObjectURL(x.m.previa);
  poner(chat, p.filter((y) => y !== x));
}
/** El mensaje guardado puede llegar en directo antes que la respuesta del envío: se deja de enseñar su copia para no verlo dos veces. */
export function yaLlego(chat: string, m: MensajeGuardado) {
  if (!m.nos || m.estado === "enviando") return;
  const x = pendientes.get(chat)?.find((p) => !p.m.fallo && !p.m.llego && p.m.texto === m.texto && Date.parse(m.at) > Date.parse(p.m.at) - 60e3);
  if (x) cambiar(chat, x.m.mid, { llego: true });
}
