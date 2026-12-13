"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function Login() {
  // «acceso»: primera vez o contraseña olvidada → email con enlace para poner la contraseña.
  const [modo, setModo] = useState<"entrar" | "acceso">("entrar");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const sb = supabase();
    if (modo === "entrar") {
      const { error } = await sb.auth.signInWithPassword({ email, password: pass });
      if (error) setMsg({ t: "No se pudo entrar: revisa el email y la contraseña. Si es tu primera vez o no la recuerdas, pulsa abajo." });
      else window.location.replace("/");
    } else {
      const { error } = await sb.functions.invoke("mkt-agenda?accion=acceso", { body: { email: email.trim() } });
      if (error) setMsg({ t: "No se pudo enviar el email. Prueba otra vez en un momento." });
      else setMsg({ t: `Si ${email.trim()} tiene acceso a la app, te acaba de llegar un email para poner tu contraseña. Mira también en spam.`, ok: true });
    }
    setBusy(false);
  }

  return (
    <main className="auth">
      <form onSubmit={enviar}>
        <div className="brand">FITMAN<span>POWER</span></div>
        <h1>{modo === "entrar" ? "Entrar" : "Poner contraseña"}</h1>
        {modo === "acceso" && <p className="meta" style={{ margin: 0 }}>Escribe el email con el que te dieron acceso y te mandamos un enlace para elegir tu contraseña.</p>}
        <label>
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {modo === "entrar" && (
          <label>
            Contraseña
            <input type="password" required autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </label>
        )}
        {msg && <p className={msg.ok ? "msg ok" : "msg"} role="status">{msg.t}</p>}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "Un momento…" : modo === "entrar" ? "Entrar" : "Enviarme el enlace"}
        </button>
        <button className="link" type="button" onClick={() => { setModo(modo === "entrar" ? "acceso" : "entrar"); setMsg(null); }}>
          {modo === "entrar" ? "¿Primera vez u olvidaste tu contraseña?" : "Ya tengo contraseña"}
        </button>
      </form>
    </main>
  );
}
