const API = "https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-grabaciones";
const $ = (id) => document.getElementById(id);
const est = (t, ok) => { $("est").textContent = t; $("est").style.color = ok ? "#188038" : "#d93025"; };
async function comprobar(token) {
  if (!token) return est("Falta tu código", false);
  try {
    const r = await fetch(`${API}?accion=ext_yo`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
    const j = await r.json();
    if (j.ok) est("✓ Conectado como " + j.nombre, true); else est(j.error || "Código no válido", false);
  } catch { est("No se pudo comprobar (¿sin internet?)", false); }
}
chrome.storage.sync.get({ token: "", auto: true }, (c) => { $("tk").value = c.token; $("auto").checked = c.auto; comprobar(c.token); });
$("ok").onclick = () => { const token = $("tk").value.trim(); chrome.storage.sync.set({ token }, () => comprobar(token)); };
$("auto").onchange = (e) => chrome.storage.sync.set({ auto: e.target.checked });
