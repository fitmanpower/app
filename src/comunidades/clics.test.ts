import { test } from "node:test";
import assert from "node:assert/strict";
import { descarte, esIpMeta, marcaVisto } from "./clics.ts";

test("IP de Meta: las de la revisión de anuncios sí, las de personas no", () => {
  for (const ip of ["57.141.2.2", "57.141.2.86", "57.144.0.1", "57.147.255.255", "173.252.95.1", "2a03:2880:f00a::1", "::ffff:57.141.2.2"]) assert.ok(esIpMeta(ip), ip);
  for (const ip of ["95.61.252.17", "104.28.224.77", "57.142.0.1", "57.148.0.0", "31.13.128.1", "2a02:9130::1", "", null, "57.141.2", "999.1.1.1"]) assert.ok(!esIpMeta(ip), String(ip));
});

test("descarte: Meta, repetido o cuenta", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  assert.equal(descarte(h({ "x-forwarded-for": "95.61.252.17, 10.0.0.1" })), null);
  assert.equal(descarte(h({ "x-forwarded-for": "57.141.2.2, 95.61.252.17" })), "meta");
  assert.equal(descarte(h({ "x-forwarded-for": "57.141.2.2", cookie: "wa_visto=1" })), "meta");
  assert.equal(descarte(h({ "x-forwarded-for": "95.61.252.17", cookie: "_fbp=x; wa_visto=1" })), "repe");
  assert.equal(descarte(h({ cookie: "otra_wa_visto=1" })), null);
  assert.match(marcaVisto("/wa/enero"), /^wa_visto=1; Path=\/wa\/enero; Max-Age=86400;/);
});
