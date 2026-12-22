// Pruebas del deep linking del rotador: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { appInterna, codigoInvitacion, decidir, esBot, paginaBot, paginaPuente, plataforma, urlsGrupo } from "./deeplink.ts";

const UA = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iphoneInstagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; es_ES; es; scale=3.00; 1179x2556; 657894321)",
  iphoneFacebook: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/482.0.0.38.105;FBBV/655000000;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.6;FBSS/3;FBCR/;FBID/phone;FBLC/es_ES;FBOP/80]",
  iphoneTiktok: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_36.5.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/es Region/ES",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  androidInstagram: "Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 Instagram 357.0.0.47.101 Android (34/14; 480dpi; 1080x2340; samsung; SM-S911B; dm1q; qcom; es_ES; 657894321)",
  androidFacebook: "Mozilla/5.0 (Linux; Android 13; M2101K6G Build/TKQ1.221013.002; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.107 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]",
  androidCubot: "Mozilla/5.0 (Linux; Android 12; CUBOT KINGKONG 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};
const BOTS = [
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "Facebot", "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  "WhatsApp/2.23.20.0 A", "Twitterbot/1.0", "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "TelegramBot (like TwitterBot)",
  "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)", "LinkedInBot/1.0", "curl/8.4.0", "python-requests/2.31.0",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.0.0 Safari/537.36", "",
];
const CODE = "Fk3xYw9QbZ1Lm2NoPq7RsT";

test("código de invitación: solo enlaces estándar de grupo", () => {
  assert.equal(codigoInvitacion(`https://chat.whatsapp.com/${CODE}`), CODE);
  assert.equal(codigoInvitacion(`https://chat.whatsapp.com/${CODE}/`), CODE);
  assert.equal(codigoInvitacion(`https://chat.whatsapp.com/${CODE}?mode=ac_t`), CODE);
  assert.equal(codigoInvitacion(`https://chat.whatsapp.com/invite/${CODE}`), CODE);
  assert.equal(codigoInvitacion(`http://chat.whatsapp.com/${CODE}`), null);
  assert.equal(codigoInvitacion("https://whatsapp.com/channel/0029VaABCDEFGHIJ"), null);
  assert.equal(codigoInvitacion("https://chat.whatsapp.com/"), null);
  assert.equal(codigoInvitacion("https://chat.whatsapp.com/abc"), null);
  assert.equal(codigoInvitacion(`https://chat.whatsapp.com.evil.com/${CODE}`), null);
  assert.equal(codigoInvitacion(`https://chat.whatsapp.com/${CODE}"><script>`), null);
  assert.equal(codigoInvitacion(null), null);
});

test("bots: no cuentan; personas sí", () => {
  for (const b of BOTS) assert.equal(esBot(b), true, b);
  for (const [k, u] of Object.entries(UA)) assert.equal(esBot(u), false, k);
});

test("plataforma y navegador interno", () => {
  assert.equal(plataforma(UA.iphoneSafari), "ios");
  assert.equal(plataforma(UA.iphoneInstagram), "ios");
  assert.equal(plataforma(UA.androidChrome), "android");
  assert.equal(plataforma(UA.androidFacebook), "android");
  assert.equal(plataforma(UA.mac), "desktop");
  assert.equal(plataforma(UA.windows), "desktop");
  assert.equal(appInterna(UA.iphoneInstagram), "instagram");
  assert.equal(appInterna(UA.androidInstagram), "instagram");
  assert.equal(appInterna(UA.iphoneFacebook), "facebook");
  assert.equal(appInterna(UA.androidFacebook), "facebook");
  assert.equal(appInterna(UA.iphoneTiktok), "tiktok");
  assert.equal(appInterna(UA.iphoneSafari), null);
  assert.equal(appInterna(UA.androidChrome), null);
});

test("URLs de deep link y respaldo", () => {
  const u = urlsGrupo(CODE);
  assert.equal(u.https, `https://chat.whatsapp.com/${CODE}`);
  assert.equal(u.esquema, `whatsapp://chat?code=${CODE}`);
  assert.equal(u.intent, `intent://chat.whatsapp.com/${CODE}#Intent;scheme=https;S.browser_fallback_url=https%3A%2F%2Fchat.whatsapp.com%2F${CODE};end`);
  assert.ok(!u.intent.includes("package="));
});

test("decidir: escritorio 302, móvil página puente, desactivado o enlace raro 302", () => {
  const g = `https://chat.whatsapp.com/${CODE}`;
  assert.deepEqual(decidir(g, UA.windows, true), { tipo: "302", url: g });
  assert.deepEqual(decidir(g, UA.mac, true), { tipo: "302", url: g });
  assert.equal(decidir(g, UA.iphoneInstagram, true).tipo, "puente");
  assert.equal(decidir(g, UA.androidChrome, true).tipo, "puente");
  const r = decidir(g, UA.androidFacebook, true);
  assert.ok(r.tipo === "puente" && r.plataforma === "android" && r.codigo === CODE);
  assert.deepEqual(decidir(g, UA.iphoneSafari, false), { tipo: "302", url: g });
  assert.deepEqual(decidir("https://whatsapp.com/channel/0029VaABCDEFGHIJ", UA.iphoneSafari, true), { tipo: "302", url: "https://whatsapp.com/channel/0029VaABCDEFGHIJ" });
});

test("página puente: < 5 KB, botón al enlace web y pasos correctos", () => {
  const u = urlsGrupo(CODE);
  const ios = paginaPuente("ios", u, "Webinar <FitManPower>");
  const and = paginaPuente("android", u);
  for (const h of [ios, and]) {
    assert.ok(Buffer.byteLength(h, "utf8") < 5120, `${Buffer.byteLength(h, "utf8")} bytes`);
    assert.ok(h.includes(`href="${u.https}"`));
    assert.ok(h.includes("Abrir WhatsApp ahora"));
    assert.ok(h.includes("Si WhatsApp no se abre automáticamente, pulsa el botón"));
    assert.ok(!/<(script|link|img)[^>]+src=|<link /.test(h), "sin recursos externos");
    assert.ok(h.includes("visibilitychange") && h.includes("pagehide") && h.includes("1500"));
  }
  assert.ok(ios.includes(JSON.stringify([u.esquema])));
  assert.ok(!ios.includes("intent://"));
  assert.ok(and.includes(JSON.stringify([u.intent, u.esquema])));
  assert.ok(ios.includes("Webinar &lt;FitManPower&gt;"));
  assert.ok(!ios.includes("<FitManPower>"));
});

test("página para bots: solo metadatos", () => {
  const h = paginaBot("Únete al grupo", "https://team.fitmanpower.com/wa/x");
  assert.ok(h.includes('property="og:title" content="Únete al grupo"'));
  assert.ok(!h.includes("chat.whatsapp.com"));
});
