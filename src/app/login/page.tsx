"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const [modo, setModo] = useState<"entrar" | "crear">("entrar");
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
      if (error) setMsg({ t: "No se pudo entrar: revisa el email y la contraseña." });
      else window.location.replace("/marketing/contenido");
    } else {
      const { data, error } = await sb.auth.signUp({
        email,
        password: pass,
        options: { emailRedirectTo: window.location.origin + "/marketing/contenido" },
      });
      if (error) setMsg({ t: "No se pudo crear la cuenta: " + error.message });
      else if (data.session) window.location.replace("/marketing/contenido");
      else setMsg({ t: "Te hemos enviado un email para confirmar la cuenta.", ok: true });
    }
    setBusy(false);
  }

  return (
    <main className="auth">
      <form onSubmit={enviar}>
        <div className="brand">FITMAN<span>POWER</span></div>
        <h1>{modo === "entrar" ? "Entrar" : "Crear cuenta"}</h1>
        <label>
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            required
            minLength={8}
            autoComplete={modo === "entrar" ? "current-password" : "new-password"}
            value={pass}
            onChange={(e) => setPass(e.target.value)}
          />
        </label>
        {msg && <p className={msg.ok ? "msg ok" : "msg"} role="status">{msg.t}</p>}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "Un momento…" : modo === "entrar" ? "Entrar" : "Crear cuenta"}
        </button>
        <button className="link" type="button" onClick={() => setModo(modo === "entrar" ? "crear" : "entrar")}>
          {modo === "entrar" ? "¿Primera vez? Crea tu cuenta" : "Ya tengo cuenta"}
        </button>
      </form>
    </main>
  );
}
