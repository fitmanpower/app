"use client";
// Página del email de acceso: la persona elige su contraseña y entra.
// El token se verifica al guardar (no al abrir), para que los antivirus del correo no gasten el enlace.
import { Suspense, use, useState } from "react";
import { supabase } from "@/lib/supabase";

type Q = { [k: string]: string | string[] | undefined };
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function Bienvenida({ searchParams }: { searchParams: Promise<Q> }) {
  return <Suspense fallback={<div className="center">Cargando…</div>}><Formulario searchParams={searchParams} /></Suspense>;
}

function Formulario({ searchParams }: { searchParams: Promise<Q> }) {
  const q = use(searchParams);
  const p = { t: uno(q.t), tipo: uno(q.tipo) === "invite" ? "invite" as const : "recovery" as const, e: uno(q.e) };
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const [caducado, setCaducado] = useState(!p.t);
  const [busy, setBusy] = useState(false);

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault();
    if (pass !== pass2) return setMsg({ t: "Las dos contraseñas no coinciden." });
    setBusy(true);
    setMsg(null);
    const sb = supabase();
    const { error } = await sb.auth.verifyOtp({ token_hash: p.t, type: p.tipo });
    if (error) { setBusy(false); setCaducado(true); return setMsg({ t: "Este enlace ya no vale (caducado o ya usado)." }); }
    const { error: e2 } = await sb.auth.updateUser({ password: pass });
    setBusy(false);
    if (e2) return setMsg({ t: "No se pudo guardar la contraseña: " + e2.message });
    window.location.replace("/");
  }

  async function otro() {
    if (!p.e) return window.location.replace("/login");
    setBusy(true);
    await supabase().functions.invoke("mkt-agenda?accion=acceso", { body: { email: p.e } });
    setBusy(false);
    setMsg({ t: `Te hemos enviado un enlace nuevo a ${p.e}. Mira también en spam.`, ok: true });
  }

  return (
    <main className="auth">
      <form onSubmit={guardar}>
        <div className="brand">FITMAN<span>POWER</span></div>
        <h1>{p.tipo === "invite" ? "Crea tu contraseña" : "Pon tu contraseña"}</h1>
        {p.e && <p className="meta" style={{ margin: 0 }}>Usuario: <b>{p.e}</b></p>}
        {!caducado && <>
          <label>Contraseña nueva
            <input type="password" required minLength={8} autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </label>
          <label>Repite la contraseña
            <input type="password" required minLength={8} autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} />
          </label>
        </>}
        {msg && <p className={msg.ok ? "msg ok" : "msg"} role="status">{msg.t}</p>}
        {!caducado
          ? <button className="primary" type="submit" disabled={busy}>{busy ? "Un momento…" : "Guardar y entrar"}</button>
          : <button className="primary" type="button" disabled={busy || !!msg?.ok} onClick={otro}>{busy ? "Enviando…" : "Enviarme un enlace nuevo"}</button>}
        <a className="link" href="/login" style={{ textAlign: "center", color: "#444" }}>Ir a entrar</a>
      </form>
    </main>
  );
}
