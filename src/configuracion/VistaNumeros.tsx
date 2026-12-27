"use client";
// Números de WhatsApp: para qué se usa cada uno.
// · De empresa: solo los administradores ven sus chats y escriben desde ellos. El uso se elige aquí.
// · Personales: los conecta cada persona del equipo desde Mi agenda; el uso sale de su puesto y solo escribe desde el suyo.
// Conectar, vincular por QR o quitar números sigue en Conexiones › WhatsApp. Las reglas las aplica el servidor (20270113_mkt_wa_numeros_personales.sql).
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Uso } from "@/crm/datos";
import { useMarketing } from "@/marketing/Contexto";
import { leerEquipo } from "@/ventas/datos";
import type { Persona } from "@/ventas/logica";
import { leerPuestos, type Puesto } from "./permisos";
import "./numeros.css";

type NumeroPanel = {
  numero: string; nombre: string | null; telefono: string | null; modo: "api" | "evo" | "qr"; uso: Uso; principal: boolean; equipo_id: string | null;
  prueba: boolean | null; conectado: boolean; nota: string | null; calendarios: string[]; formularios: string[]; comunidades: string[];
};
type Cambio = Partial<Pick<NumeroPanel, "uso" | "equipo_id" | "nota">>;
type Miembro = { user_id: string; puesto: string | null; rol: string };
const USOS: { k: Uso; t: string; d: string }[] = [
  { k: "setting", t: "Setting", d: "Chats con leads, en Setting › Conversaciones" },
  { k: "closer", t: "Closer", d: "Chats con quien ha agendado una llamada" },
  { k: "soporte", t: "Soporte", d: "Solo grupos con clientas, en Servicio › Soporte" },
];
const lista = (l: string[]) => l.map((x) => `«${x}»`).join(", ");
/** Lo que sale por ese número sin que nadie lo escriba a mano. */
function automatico(n: NumeroPanel): string[] {
  const r: string[] = [];
  if (n.principal) r.push("Avisos de calendarios y formularios que no tienen otro número elegido");
  if (n.principal) r.push("Crear los grupos de soporte");
  if (n.calendarios.length) r.push(`Elegido en los calendarios ${lista(n.calendarios)}`);
  if (n.formularios.length) r.push(`Elegido en los formularios ${lista(n.formularios)}`);
  if (n.comunidades.length) r.push(`Elegido en las comunidades ${lista(n.comunidades)}`);
  return r;
}

export function VistaNumeros() {
  const { sesion, admin, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [numeros, setNumeros] = useState<NumeroPanel[] | null>(null);
  const [equipo, setEquipo] = useState<Persona[]>([]);
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [puestos, setPuestos] = useState<Puesto[]>([]);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState<string | null>(null);

  const leer = useCallback(async () => {
    const { data, error } = await supabase().rpc("mkt_wa_numeros_panel", { eid });
    if (error) { setError(error.message); return; }
    setError(""); setNumeros((data ?? []) as NumeroPanel[]);
  }, [eid]);
  useEffect(() => {
    if (!admin) return;
    void Promise.resolve().then(leer);
    leerEquipo(eid).then(setEquipo, () => {});
    leerPuestos(eid).then(setPuestos, () => {});
    supabase().from("mkt_miembros").select("user_id,puesto,rol").eq("empresa_id", eid).then(({ data }) => setMiembros((data ?? []) as Miembro[]));
  }, [admin, eid, leer]);

  if (!admin) return <div className="empty">Solo un administrador puede ver los números de la empresa. El tuyo lo conectas en <Link href="/ventas/mi-agenda">Mi agenda</Link>.</div>;
  if (error) return <div className="empty">No se pudieron leer los números: {error}</div>;
  if (!numeros) return <div className="empty">Cargando…</div>;

  const guardar = async (n: NumeroPanel, c: Cambio) => {
    const x = { ...n, ...c };
    setGuardando(n.numero);
    const { error } = await supabase().rpc("mkt_wa_numero_uso", { eid, p_numero: n.numero, p_uso: x.uso, p_equipo: x.equipo_id, p_nota: x.nota ?? "" });
    if (error) aviso("No se pudo guardar: " + error.message);
    else aviso("Guardado");
    await leer();
    setGuardando(null);
  };
  const miembroDe = (p?: Persona) => miembros.find((m) => m.user_id === p?.user_id);
  const puestoDe = (p?: Persona) => {
    const m = miembroDe(p);
    return m ? puestos.find((x) => x.k === m.puesto)?.t ?? (m.rol === "admin" ? "Administrador" : "Sin puesto") : "Sin cuenta en la app";
  };
  const empresa = numeros.filter((n) => !n.equipo_id), personales = numeros.filter((n) => n.equipo_id);
  // Quien ya entra en la app y aún no ha conectado su número (los administradores pueden usar los de empresa).
  const faltan = equipo.filter((p) => { const m = miembroDe(p); return m && m.rol !== "admin" && !personales.some((n) => n.equipo_id === p.id); });
  const tarjeta = (n: NumeroPanel) => (
    <Tarjeta key={`${n.numero}-${n.nota ?? ""}`} n={n} equipo={equipo} ocupado={guardando === n.numero} guardar={guardar}
      puesto={n.equipo_id ? puestoDe(equipo.find((p) => p.id === n.equipo_id)) : null} />
  );
  return (
    <div className="nums">
      <div className="nums-cab"><h1>Números de WhatsApp</h1><Link href="/configuracion/conexiones?h=whatsapp" className="btn">Conectar o quitar números</Link></div>
      <section>
        <h2>De la empresa</h2>
        <p className="meta">Solo los administradores ven sus chats y escriben desde ellos.</p>
        {empresa.map(tarjeta)}
        {!empresa.length && <p className="empty">Ningún número de empresa conectado.</p>}
      </section>
      <section>
        <h2>Personales del equipo</h2>
        <p className="meta">Cada persona conecta el suyo en Mi agenda y se usa para su puesto. Solo ve y contesta los chats de su número, y su responsable también puede leerlos.</p>
        {personales.map(tarjeta)}
        {!personales.length && <p className="empty">Nadie del equipo ha conectado su número todavía.</p>}
        {!!faltan.length && <p className="nums-faltan">Sin conectar: {faltan.map((p) => `${p.nombre} (${puestoDe(p)})`).join(", ")}.</p>}
      </section>
      <section>
        <h2>Desde qué número sale cada mensaje</h2>
        <dl className="nums-reglas">
          <div><dt>Contestar a alguien</dt><dd>Desde el número por QR al que escribió la última vez. Si está desconectado, da error y no usa otro.</dd></div>
          <div><dt>Escribir primero, un administrador</dt><dd>Desde el último número que se usó con esa persona. Si no hay ninguno, desde el principal.</dd></div>
          <div><dt>Escribir primero, alguien del equipo</dt><dd>Siempre desde su número.</dd></div>
          <div><dt>Número por la API oficial</dt><dd>Va aparte. Si la persona ha escrito a ese número, en su chat eliges entre él y el de siempre. Su modo prueba no afecta a los demás.</dd></div>
          <div><dt>Avisos automáticos</dt><dd>Desde el número elegido en cada calendario, formulario o comunidad. Si no hay ninguno elegido, desde el principal.</dd></div>
        </dl>
      </section>
    </div>
  );
}

function Tarjeta({ n, equipo, puesto, ocupado, guardar }: { n: NumeroPanel; equipo: Persona[]; puesto: string | null; ocupado: boolean; guardar: (n: NumeroPanel, c: Cambio) => Promise<void> }) {
  const [nota, setNota] = useState(n.nota ?? "");
  const auto = automatico(n), uso = USOS.find((u) => u.k === n.uso);
  const nombre = n.nombre || n.telefono || "Número sin nombre";
  const fijo = n.principal || n.modo === "api"; // siempre de la empresa
  return (
    <article className="nums-n" aria-label={nombre}>
      <header>
        <span className={"wa-punto " + (n.conectado ? "ok" : "mal")} />
        <div><b>{nombre}</b><small>{[n.telefono, n.modo === "api" ? "API oficial" : "QR", n.conectado ? null : "sin conectar"].filter(Boolean).join(" · ")}</small></div>
        {n.principal && <em className="wa-est ok">Principal</em>}
        {n.prueba && <em className="wa-est prueba">Modo prueba</em>}
      </header>
      <div className="nums-campos">
        <label>De quién es
          <select value={n.equipo_id ?? ""} disabled={ocupado || fijo} onChange={(e) => void guardar(n, { equipo_id: e.target.value || null })}>
            <option value="">De la empresa</option>
            {equipo.map((p) => <option key={p.id} value={p.id}>{p.nombre} (personal)</option>)}
          </select></label>
        <label>Para qué se usa
          {n.equipo_id
            ? <span className="nums-uso">{uso?.t} <small>por su puesto: {puesto}</small></span>
            : <select value={n.uso} disabled={ocupado} onChange={(e) => void guardar(n, { uso: e.target.value as Uso })}>
              {USOS.filter((u) => u.k !== "soporte" || n.modo !== "api").map((u) => <option key={u.k} value={u.k}>{u.t}</option>)}
            </select>}</label>
        <label>Nota
          <input type="text" value={nota} maxLength={200} disabled={ocupado} placeholder="Ej.: webinars" onChange={(e) => setNota(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={() => { if (nota.trim() !== (n.nota ?? "")) void guardar(n, { nota: nota.trim() }); }} /></label>
      </div>
      <ul>
        <li>{uso?.d}</li>
        {auto.map((a) => <li key={a}>{a}</li>)}
      </ul>
    </article>
  );
}
