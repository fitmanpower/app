"use client";
// Botón de emojis de la barra de escribir (como el de WhatsApp): se abre encima, por categorías, con los últimos usados primero.
// Se pueden poner varios seguidos; se cierra al pulsar fuera o con Escape.
import { useEffect, useRef, useState } from "react";
import { IcoCarita } from "./Iconos";

const GRUPOS: { k: string; t: string; e: string }[] = [
  { k: "caras", t: "Caras", e: "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 🤤 😴 😷 🤒 🤕 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 💀 💩 🤡 👻 🙈 🙉 🙊" },
  { k: "gestos", t: "Gestos", e: "👍 👎 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💪 🦾 🦵 🦶 👀 👁️ 🧠 🫶 💅 🤦 🤷 🙋 🙆 🙅 🙇 💁 🏃 🚶 🧘 🏋️ 🤸 🚴 🏊 💃 🕺" },
  { k: "corazones", t: "Corazones", e: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❤️‍🔥 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💯 💢 💥 💫 💦 💨 🔥 ✨ ⭐ 🌟 ⚡ 🎉 🎊 🏆 🥇 🥈 🥉 🏅 🎯 ✅ ❌ ⚠️ ❗ ❓ ‼️ 💤" },
  { k: "comida", t: "Comida y deporte", e: "🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🥦 🥬 🥒 🌶️ 🥕 🧄 🧅 🥔 🍠 🥐 🍞 🥖 🧀 🥚 🍳 🥞 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🌮 🥗 🍝 🍜 🍲 🍣 🍱 🍚 🍰 🧁 🍫 🍬 🍩 🍪 🥜 🍯 🥛 ☕ 🍵 🧃 🥤 🍷 🍺 💧 ⚖️ 🏋️‍♀️ 🤾 ⛹️ 🥊 🏃‍♀️ 🧘‍♀️ ⚽ 🏀 🎾 🏐 🏓 🥅 ⏱️" },
  { k: "objetos", t: "Objetos", e: "📅 📆 ⏰ ⌛ 📌 📍 📎 📝 📋 📊 📈 📉 📞 📱 💻 📷 🎥 🎤 🎧 📩 📨 💬 🗓️ 🔔 🔕 🔑 🔒 💡 🛒 🎁 💰 💶 💳 🚀 ✈️ 🏠 🚗 ☀️ 🌙 🌈 ☔ ❄️ 🌸 🌹 🌻 🍀 🐶 🐱" },
];
const lista = (s: string) => s.split(" ").filter(Boolean);
const CLAVE = "fmp-emojis-recientes";
const recientesGuardados = (): string[] => { try { return JSON.parse(localStorage.getItem(CLAVE) ?? "[]").slice(0, 24); } catch { return []; } };

export function BotonEmojis({ alElegir, disabled }: { alElegir: (e: string) => void; disabled?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [grupo, setGrupo] = useState("recientes");
  const [recientes, setRecientes] = useState<string[]>([]);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", tecla); };
  }, [abierto]);
  const abrir = () => {
    const r = recientesGuardados();
    setRecientes(r);
    setGrupo((g) => (g === "recientes" && !r.length ? "caras" : g));
    setAbierto((x) => !x);
  };
  const elegir = (e: string) => {
    alElegir(e);
    const r = [e, ...recientesGuardados().filter((x) => x !== e)].slice(0, 24);
    try { localStorage.setItem(CLAVE, JSON.stringify(r)); } catch { /* sin almacenamiento */ }
  };
  const pestañas = [...(recientes.length ? [{ k: "recientes", t: "Recientes", e: recientes.join(" ") }] : []), ...GRUPOS];
  const actual = pestañas.find((g) => g.k === grupo) ?? pestañas[0];
  return (
    <div className="wa-emojis" ref={caja}>
      <button type="button" className={"wa-icono" + (abierto ? " on" : "")} disabled={disabled} onClick={abrir} title="Emojis" aria-label="Emojis" aria-expanded={abierto}><IcoCarita /></button>
      {abierto && (
        <div className="wa-emojis-panel" role="dialog" aria-label="Elegir emoji">
          <div className="wa-emojis-tabs" role="tablist">
            {pestañas.map((g) => (
              <button key={g.k} type="button" role="tab" aria-selected={g.k === actual.k} className={g.k === actual.k ? "on" : ""} onClick={() => setGrupo(g.k)} title={g.t}>
                {g.k === "recientes" ? "🕘" : lista(g.e)[0]}
              </button>
            ))}
          </div>
          <b className="wa-emojis-t">{actual.t}</b>
          <div className="wa-emojis-rejilla">
            {lista(actual.e).map((e, i) => <button key={e + i} type="button" onClick={() => elegir(e)} aria-label={e}>{e}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}
