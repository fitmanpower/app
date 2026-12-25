import { test } from "node:test";
import assert from "node:assert/strict";
import { eventoMeta, sha, telWa } from "../../supabase/functions/mkt-comunidades/meta.ts";
import { datosMeta } from "./deeplink.ts";

test("teléfono de WhatsApp: solo dígitos reales, no los ocultos", () => {
  assert.equal(telWa("34600111222"), "34600111222");
  assert.equal(telWa("lid:123456789"), null);
  assert.equal(telWa("123"), null);
});

test("evento con datos del clic: web, teléfono cifrado, fbc e IP", async () => {
  const e = await eventoMeta({ activo: true, pixel_id: "1", evento: "Lead", valor: 5 },
    { id: 7, tel: "34600111222", at: "2026-12-27T10:00:00Z", persona_id: null, slug: "web" },
    { ua: "Mozilla iPhone", ip: "1.2.3.4", fbc: "fb.1.1.abc", url: "https://team.fitmanpower.com/wa/web" }, { nombre: "Ana Pérez", email: "Ana@x.com" },
    Date.parse("2026-12-27T10:01:00Z"));
  assert.ok(e);
  assert.equal(e.event_name, "Lead");
  assert.equal(e.action_source, "website");
  assert.equal(e.event_id, "com_alta_7");
  assert.equal(e.event_source_url, "https://team.fitmanpower.com/wa/web");
  const u = e.user_data as Record<string, unknown>;
  assert.deepEqual(u.ph, [await sha("34600111222")]);
  assert.deepEqual(u.em, [await sha("ana@x.com")]);
  assert.deepEqual(u.fn, [await sha("ana")]);
  assert.equal(u.fbc, "fb.1.1.abc");
  assert.equal(u.client_ip_address, "1.2.3.4");
  assert.deepEqual(e.custom_data, { value: 5, currency: "EUR" });
});

test("sin clic: evento del sistema solo con el teléfono; sin nada con qué emparejar, no se manda", async () => {
  const a = { id: 8, tel: "34600111222", at: "2026-12-27T10:00:00Z", persona_id: "p1" };
  const e = await eventoMeta({ evento: "" }, a, null, null);
  assert.equal(e?.action_source, "system_generated");
  assert.equal(e?.event_name, "Lead");
  assert.equal(e?.event_source_url, undefined);
  assert.equal(await eventoMeta({}, { ...a, tel: "lid:99999999" }, null, null), null);
});

test("datos del clic: fbclid → fbc, cookies _fbc/_fbp, IP y dirección sin parámetros", () => {
  const r = new Request("https://team.fitmanpower.com/wa/web?fbclid=IwAR0abcdefghijk&utm=x", { headers: { "x-forwarded-for": "9.9.9.9, 10.0.0.1", cookie: "_fbp=fb.1.2.3" } });
  assert.deepEqual(datosMeta(r, 1000), { ip: "9.9.9.9", fbc: "fb.1.1000.IwAR0abcdefghijk", fbp: "fb.1.2.3", url: "https://team.fitmanpower.com/wa/web" });
  const r2 = new Request("https://team.fitmanpower.com/wa/web?fbclid=IwAR0abcdefghijk", { headers: { cookie: "a=1; _fbc=fb.1.5.zzz" } });
  assert.equal(datosMeta(r2).fbc, "fb.1.5.zzz");
  assert.equal(datosMeta(new Request("https://team.fitmanpower.com/wa/web")).fbc, undefined);
});
