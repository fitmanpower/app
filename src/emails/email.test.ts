import assert from "node:assert/strict";
import test from "node:test";
import { conEvento, enlacesDe, renderizar, revisar, type Bloque } from "./email.ts";

const marca = { remitente: "Carlos", direccion: "Calle 1" }, d = { nombre: "ana lópez", email: "a@b.com" };
const pinta = (bloques: Bloque[], clic?: (n: number) => string) => renderizar({ nombre: "", asunto: "Hola", previo: "", bloques }, d, marca, { baja: "https://x.com/baja", clic });

test("un email antiguo, sin bloque de diseño, sale sin tarjeta ni logo", () => {
  const { html } = pinta([{ id: "1", t: "texto", texto: "Hola {{nombre|guapa}}" }]);
  assert.match(html, /Hola Ana/); assert.match(html, /background:#ffffff/); assert.doesNotMatch(html, /<img/); assert.match(html, /Darme de baja/);
});
test("formato: negrita, cursiva, las dos, subrayado, listas y alineación", () => {
  const { html, texto } = pinta([{ id: "1", t: "texto", texto: "[centro] **a** *b* ***c*** __d__\nmás\n\n- uno\n- dos\n\n1. tres" }]);
  assert.match(html, /text-align:center"><strong>a<\/strong> <em>b<\/em> <strong><em>c<\/em><\/strong> <u>d<\/u><br>más/);
  assert.match(html, /<ul[^>]*><li[^>]*>uno<\/li><li[^>]*>dos<\/li><\/ul>/); assert.match(html, /<ol[^>]*><li[^>]*>tres/); assert.doesNotMatch(texto, /\[centro\]/);
});
test("cada enlace se mide: el de todos los bloques y el escrito tal cual", () => {
  const bs: Bloque[] = [{ id: "1", t: "texto", texto: "Mira https://a.com/x_y_z. Y [**esto**](https://b.com/a*b)" }, { id: "2", t: "video", url: "https://youtu.be/abcdefghijk", portada: "", texto: "" }, { id: "3", t: "redes", redes: [{ n: "IG", url: "https://ig.com/x" }] }, { id: "4", t: "lado", url: "https://i.com/f.png", alt: "", texto: "t", enlace: "https://c.com/" }];
  const us = enlacesDe(bs); assert.deepEqual(us, ["https://a.com/x_y_z", "https://b.com/a*b", "https://youtu.be/abcdefghijk", "https://ig.com/x", "https://c.com/"]);
  const { html } = pinta(bs, (n) => `https://m.com/${n}`); us.forEach((u, i) => { assert.ok(html.includes(`href="https://m.com/${i}"`)); assert.ok(!html.includes(`href="${u}"`)); });
  assert.match(html, /<strong>esto<\/strong>/); assert.match(html, /i\.ytimg\.com\/vi\/abcdefghijk/);
});
test("no se cuela HTML ni un color que no lo sea", () => {
  const { html } = pinta([{ id: "0", t: "estilo", color: "red;}</style><script>", fondo: "#111111" }, { id: "1", t: "testimonio", texto: "<script>x</script>", autor: "<b>" }]);
  assert.doesNotMatch(html, /<script>/); assert.match(html, /&lt;script&gt;/);
});
test("la revisión no confunde la alineación con un hueco y avisa de lo que falta", () => {
  const r = (b: Bloque[]) => revisar({ nombre: "", asunto: "Hola", previo: "x", bloques: b }).filter((x) => x.nivel === "mal").map((x) => x.t);
  assert.deepEqual(r([{ id: "1", t: "texto", texto: "[centro] Hola" }]), []);
  assert.equal(r([{ id: "1", t: "testimonio", texto: "bien", autor: "[Nombre]" }]).length, 1);
  assert.equal(r([{ id: "1", t: "video", url: "", portada: "", texto: "" }, { id: "2", t: "redes", redes: [] }]).length, 2);
});
test("los enlaces de la fecha se ponen en todos los bloques", () => {
  const c = conEvento({ bloques: [{ id: "1", t: "boton", texto: "Ir", url: "{{enlace_evento}}" }, { id: "2", t: "destacado", texto: "[aquí]({{enlace_evento}})" }] as Bloque[] }, { at: "2027-01-19T18:00:00Z", enlace: "https://z.com/1" });
  assert.deepEqual(enlacesDe(c.bloques), ["https://z.com/1"]);
});
