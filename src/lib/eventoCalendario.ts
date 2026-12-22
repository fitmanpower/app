// Un evento para añadir al calendario: enlace de Google Calendar relleno y archivo .ics (Apple, Outlook).
export type EventoCal = { uid: string; titulo: string; desc: string; lugar: string; inicio: Date; min: number };
const z = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const fin = (e: EventoCal) => new Date(e.inicio.getTime() + e.min * 60e3);

export function enlaceGoogle(e: EventoCal): string {
  return "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: e.titulo, dates: `${z(e.inicio)}/${z(fin(e))}`, details: e.desc, location: e.lugar, ctz: "Europe/Madrid" });
}
const texto = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Líneas de 75 bytes como mucho (RFC 5545); las siguientes empiezan por un espacio. */
function doblar(l: string): string {
  const out: string[] = []; let act = "", n = 0;
  for (const ch of l) {
    const b = new TextEncoder().encode(ch).length;
    if (n + b > 73) { out.push(act); act = " "; n = 1; }
    act += ch; n += b;
  }
  return [...out, act].join("\r\n");
}
export function archivoIcs(e: EventoCal, ahora = new Date()): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FitManPower//Clases//ES", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:${e.uid}@fitmanpower.com`, `DTSTAMP:${z(ahora)}`, `DTSTART:${z(e.inicio)}`, `DTEND:${z(fin(e))}`,
    `SUMMARY:${texto(e.titulo)}`, `DESCRIPTION:${texto(e.desc)}`, ...(e.lugar ? [`LOCATION:${texto(e.lugar)}`, `URL:${e.lugar}`] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M", `DESCRIPTION:${texto(e.titulo)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR"].map(doblar).join("\r\n") + "\r\n";
}
