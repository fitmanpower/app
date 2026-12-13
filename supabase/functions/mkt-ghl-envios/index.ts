// Copia en mkt_ghl_envios los envíos de los formularios de GoHighLevel que usan los embudos (Ajustes › Formulario de registro).
// Sin datos personales: id del envío, id del contacto, fecha, campaña/anuncio/conjunto (utm) y página.
// Marca como prueba los envíos cuyo nombre o email contiene «prueba» o «test» (el email no se guarda).
// Cada vuelta (cron cada 15 min): relee los 3 últimos días enteros y, con el tiempo que sobre, va hacia atrás
// por semanas hasta el inicio de la edición más antigua del embudo. Protegida con x-sync-key.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const API = "https://services.leadconnectorhq.com";
const PRESUPUESTO_MS = 100_000;
const dia = (d: Date) => d.toISOString().slice(0, 10);
const mas = (s: string, n: number) => dia(new Date(Date.parse(s + "T12:00:00Z") + n * 864e5));
const PRUEBA = /prueba|test/i;

async function pagina(clave: string, loc: string, form: string, desde: string, hasta: string, p: number) {
  const u = new URL(API + "/forms/submissions");
  for (const [k, v] of Object.entries({ locationId: loc, formId: form, startAt: desde, endAt: hasta, limit: "100", page: String(p) })) u.searchParams.set(k, v);
  for (let intento = 0; ; intento++) {
    const r = await fetch(u, { headers: { Authorization: `Bearer ${clave}`, Version: "2021-07-28", Accept: "application/json" } });
    if (r.status === 429 && intento < 3) { await new Promise((ok) => setTimeout(ok, 3000)); continue; }
    const t = await r.text();
    if (!r.ok) throw new Error(r.status === 401 ? "falta el permiso de formularios (forms.readonly)" : `GHL ${r.status}: ${t.slice(0, 200)}`);
    return JSON.parse(t) as { submissions?: any[]; meta?: { total?: number } };
  }
}

/** Lee todos los envíos entre dos días (incluidos) y los guarda. Devuelve cuántos ha leído. */
async function leer(empresa_id: string, clave: string, loc: string, form: string, desde: string, hasta: string) {
  let n = 0;
  for (let p = 1; p <= 200; p++) {
    const j = await pagina(clave, loc, form, desde, hasta, p);
    const subs = j.submissions ?? [];
    if (!subs.length) break;
    const filas = subs.map((s) => {
      const o = s.others ?? {}, ev = o.eventData ?? {}, up = ev.url_params ?? {};
      const at = s.createdAt ?? (ev.timestamp ? new Date(ev.timestamp).toISOString() : null);
      return {
        id: String(s.id), empresa_id, form_id: form, contact_id: s.contactId ?? null, at,
        campana: up.utm_campaign ?? ev.campaign ?? null, anuncio: up.utm_content ?? null, conjunto: up.utm_term ?? null,
        pagina: o.funneEventData?.page_url ?? null,
        prueba: PRUEBA.test(`${s.name ?? ""} ${s.email ?? ""}`),
      };
    }).filter((f) => f.at);
    const { error } = await db.from("mkt_ghl_envios").upsert(filas, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    n += subs.length;
    if (subs.length < 100) break;
  }
  return n;
}

Deno.serve(async (req) => {
  const t0 = Date.now();
  const { data: cfg } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!cfg?.valor || req.headers.get("x-sync-key") !== cfg.valor) return new Response("no autorizado", { status: 401 });

  const { data: embs } = await db.from("mkt_embudos").select("id,empresa_id,cfg,archivado").eq("archivado", false);
  const forms = new Map<string, { empresa_id: string; embudos: string[] }>();
  for (const e of embs ?? []) {
    const f = (e.cfg as any)?.ghl?.form;
    if (!f) continue;
    const x = forms.get(f) ?? { empresa_id: e.empresa_id as string, embudos: [] as string[] };
    x.embudos.push(e.id); forms.set(f, x);
  }
  const out: unknown[] = [];
  for (const [form, x] of forms) {
    const { data: cr } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", x.empresa_id).eq("herramienta", "ghl").maybeSingle();
    const loc = (cr?.datos as any)?.location_id;
    if (!cr?.secreto || !loc) { out.push({ form, error: "GHL sin conectar" }); continue; }
    try {
      const hoy = dia(new Date());
      const reciente = await leer(x.empresa_id, cr.secreto, loc, form, mas(hoy, -2), mas(hoy, 1));
      // Histórico hacia atrás, por semanas, hasta la edición más antigua.
      const { data: eds } = await db.from("mkt_embudo_ediciones").select("inicio,fecha_clave").in("embudo_id", x.embudos);
      const min = (eds ?? []).map((e) => e.inicio ?? e.fecha_clave).filter(Boolean).sort()[0] ?? mas(hoy, -30);
      const { data: st } = await db.from("mkt_ghl_sync").select("*").eq("form_id", form).maybeSingle();
      let bf: string = st?.bf_hasta ?? mas(hoy, -2);
      let historico = 0;
      while (bf > min && Date.now() - t0 < PRESUPUESTO_MS) {
        const desde = [mas(bf, -6), min].sort()[1];
        historico += await leer(x.empresa_id, cr.secreto, loc, form, desde, bf);
        bf = desde;
        await db.from("mkt_ghl_sync").upsert({ form_id: form, empresa_id: x.empresa_id, bf_hasta: bf, bf_min: min, at: new Date().toISOString() });
      }
      await db.from("mkt_ghl_sync").upsert({ form_id: form, empresa_id: x.empresa_id, bf_hasta: bf, bf_min: min, at: new Date().toISOString() });
      out.push({ form, reciente, historico, historico_hasta: bf, completo: bf <= min });
    } catch (e) { out.push({ form, error: String(e).slice(0, 300) }); }
  }
  return Response.json(out);
});
