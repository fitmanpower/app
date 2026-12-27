// Dibujos propios para las explicaciones gráficas: fotos bien y mal hechas, peso y medidas. Se usan cuando no se tiene una foto de ejemplo.
type Vista = "frente" | "perfil" | "espalda";
const PIEL = "#dba888", PELO = "#4a342a", ROPA = "#23262d", PARED = "#eef1f4", SUELO = "#d8c9b6";
/** Persona de 60 × 140, de pie, con los pies en y = 140. */
function Persona({ v, ropa, brazos = "caidos" }: { v: Vista; ropa?: "ancha"; brazos?: "caidos" | "movil" }) {
  if (v === "perfil") return <g>
    <path d="M26 34 q-7 12 -5 30 q-3 12 -1 22 l2 50 h12 l1 -48 q3 -12 1 -24 q2 -18 -3 -30z" fill={PIEL} /><path d="M20.300 72 q-2 12 0 26 h16 q2 -14 0 -26z" fill={ROPA} /><path d="M22 41 q-1.500 7 -1.200 14 h15 q.6 -7 -.8 -14z" fill={ROPA} />
    <path d="M28 40 q-2 18 -1 34 l1 14" fill="none" stroke="#c08f70" strokeWidth="7" strokeLinecap="round" /><rect x="25" y="26" width="8" height="10" rx="3" fill={PIEL} /><ellipse cx="29" cy="17" rx="9.500" ry="11.500" fill={PIEL} /><path d="M37.500 14.500 q3 4 2.500 5 l-3 1z" fill={PIEL} /><path d="M36 9 q-6 -7 -13 -2 q-6 6 -3 18 q5 0 6 -8 q7 0 10 -8z" fill={PELO} /><path d="M21 136 h18 q2 4 -2 4 h-16z" fill={PIEL} /></g>;
  return <g>
    <path d="M20 78 l1 58 h7.500 l1.500 -44 1.500 44 h7.500 l1 -58z" fill={PIEL} /><path d="M17 38 q13 -6 26 0 q1.500 14 -2 26 l1 16 h-24 l1 -16 q-3.500 -12 -2 -26z" fill={PIEL} />
    <path d="M17 40 q-6 14 -7 28 l-2 16" fill="none" stroke={PIEL} strokeWidth="6.500" strokeLinecap="round" />{brazos === "movil" ? <path d="M43 40 q9 6 9 14 l-10 -14" fill="none" stroke={PIEL} strokeWidth="6.500" strokeLinecap="round" /> : <path d="M43 40 q6 14 7 28 l2 16" fill="none" stroke={PIEL} strokeWidth="6.500" strokeLinecap="round" />}
    {ropa === "ancha" ? <><path d="M12 37 q18 -7 36 0 l6 26 -8 3 1 24 h-34 l1 -24 -8 -3z" fill="#7d8ba0" /><path d="M14 88 h32 l3 46 h-15 l-4 -30 -4 30 h-15z" fill="#4f5a6c" /></>
      : <><path d="M17.500 41 q12.500 4 25 0 l-.4 13 h-24.200z" fill={ROPA} /><path d="M18.500 74 h23 l1.500 24 h-11 l-2 -8 -2 8 h-11z" fill={ROPA} /></>}
    <rect x="26" y="25" width="8" height="11" rx="3" fill={PIEL} /><ellipse cx="30" cy="16" rx="9.500" ry="11.500" fill={v === "espalda" ? PELO : PIEL} />
    {v === "frente" ? <><path d="M20.500 15 q0 -12 9.500 -12 t9.500 12 q-4 -5 -9.500 -5 t-9.500 5z" fill={PELO} /><circle cx="26.500" cy="17" r="1" fill="#333" /><circle cx="33.500" cy="17" r="1" fill="#333" /><path d="M27 22 q3 2 6 0" fill="none" stroke="#8a5a44" strokeWidth="1" strokeLinecap="round" /></> : <path d="M30 42 v28" stroke="#c08f70" strokeWidth="1.200" />}
    {brazos === "movil" && <rect x="37" y="33" width="9" height="16" rx="2" fill="#111" />}
    <path d="M18 136 h11 v4 h-13 q0 -3 2 -4z M31 136 h11 q2 1 2 4 h-13z" fill={PIEL} /></g>;
}
/** En sentadilla, de lado: 90 × 130, con los pies en y = 126. */
const Cuclillas = () => <g strokeLinecap="round" strokeLinejoin="round" fill="none">
  <path d="M34 82 L68 80 L58 120" stroke={PIEL} strokeWidth="14" /><path d="M57 122 h15" stroke={PIEL} strokeWidth="8" /><path d="M33 82 L50 81" stroke={ROPA} strokeWidth="17" />
  <path d="M34 79 L50 44" stroke={PIEL} strokeWidth="17" /><path d="M44 56 L50 44" stroke={ROPA} strokeWidth="18" /><path d="M51 45 L82 50" stroke="#c98f70" strokeWidth="7" />
  <path d="M53 38 l3 -7" stroke={PIEL} strokeWidth="8" /><g transform="translate(32 4) rotate(8 29 17)"><ellipse cx="29" cy="17" rx="9.500" ry="11.500" fill={PIEL} /><path d="M37.500 14.500 q3 4 2.500 5 l-3 1z" fill={PIEL} /><path d="M36 9 q-6 -7 -13 -2 q-6 6 -3 18 q5 0 6 -8 q7 0 10 -8z" fill={PELO} /></g></g>;
/** Lo que se ve en el móvil mientras graba. */
const Pantalla = ({ children }: { children: React.ReactNode }) => <><rect width="120" height="160" fill="#dfe4ea" /><rect x="16" y="6" width="88" height="148" rx="11" fill="#111" /><svg x="21" y="15" width="78" height="130" viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice"><g>{children}</g></svg><circle cx="60" cy="149.500" r="3" fill="#e5484d" /></>;
const Fondo = ({ pared = PARED, suelo = SUELO }) => <><rect width="120" height="160" fill={pared} /><rect y="138" width="120" height="22" fill={suelo} /><path d="M0 138 h120" stroke="#0002" /></>;
const buena = (v: Vista) => <><Fondo /><g transform="translate(30 10)"><Persona v={v} /></g></>;
const Cinta = ({ y, a = 15, b = 45 }: { y: number; a?: number; b?: number }) => <><path d={`M${a} ${y} q${(b - a) / 2} 5 ${b - a} 0`} fill="none" stroke="#f9b900" strokeWidth="4" /><path d={`M${b} ${y} h26`} stroke="#111" strokeWidth="1" strokeDasharray="2 2" /></>;
const medida = (y: number, a?: number, b?: number) => <><Fondo /><g transform="translate(20 10)"><Persona v="frente" /><Cinta y={y} a={a} b={b} /></g></>;
export const DIBUJOS: { k: string; t: string; g: "bien" | "mal" | "otros"; d: React.ReactNode }[] = [
  { k: "frente", t: "De frente, bien", g: "bien", d: buena("frente") }, { k: "perfil", t: "De perfil, bien", g: "bien", d: buena("perfil") }, { k: "espalda", t: "De espaldas, bien", g: "bien", d: buena("espalda") },
  { k: "cortada", t: "Cuerpo cortado", g: "mal", d: <><Fondo suelo={PARED} /><g transform="translate(-16 14) scale(2.500)"><Persona v="frente" /></g></> },
  { k: "lejos", t: "Demasiado lejos", g: "mal", d: <><Fondo /><g transform="translate(46 84) scale(.42)"><Persona v="frente" /></g></> },
  { k: "oscura", t: "Con poca luz", g: "mal", d: <>{buena("frente")}<rect width="120" height="160" fill="#070a14" opacity=".8" /></> },
  { k: "ropa", t: "Con ropa ancha", g: "mal", d: <><Fondo /><g transform="translate(30 10)"><Persona v="frente" ropa="ancha" /></g></> },
  { k: "torcida", t: "Foto torcida", g: "mal", d: <><rect width="120" height="160" fill={PARED} /><g transform="rotate(17 60 80)"><rect x="-60" y="138" width="260" height="90" fill={SUELO} /><g transform="translate(30 10)"><Persona v="frente" /></g></g></> },
  { k: "espejo", t: "En el espejo, con el móvil", g: "mal", d: <><rect width="120" height="160" fill="#cfd6dd" /><rect x="12" y="6" width="96" height="150" rx="4" fill={PARED} stroke="#8b949e" strokeWidth="4" /><g transform="translate(30 12)"><Persona v="frente" brazos="movil" /></g></> },
  { k: "desorden", t: "Fondo con cosas", g: "mal", d: <><Fondo pared="#e9d9c4" /><rect x="4" y="86" width="30" height="52" fill="#8b5e3c" /><rect x="8" y="62" width="18" height="24" fill="#c0392b" /><rect x="86" y="70" width="30" height="68" fill="#5b7c99" /><path d="M88 60 h26 v10 h-26z" fill="#2e7d5b" /><circle cx="100" cy="24" r="13" fill="#f4c542" /><path d="M6 20 h24 v26 h-24z" fill="#7b5ea7" /><g transform="translate(30 10)"><Persona v="frente" /></g></> },
  { k: "movil", t: "Móvil apoyado y temporizador", g: "otros", d: <><Fondo /><g transform="translate(66 30) scale(.78)"><Persona v="frente" /></g><rect x="6" y="96" width="34" height="42" fill="#a57c55" /><rect x="15" y="66" width="16" height="30" rx="3" fill="#111" /><circle cx="23" cy="72" r="2" fill="#6cf" /><path d="M34 80 L70 46 M34 84 L70 130" stroke="#f9b900" strokeWidth="2" strokeDasharray="4 4" /></> },
  { k: "tripode", t: "Móvil en vertical, a la altura de la cadera", g: "otros", d: <><Fondo /><g transform="translate(66 30) scale(.78)"><Persona v="perfil" /></g><path d="M22 92 v18 M22 110 l-11 28 M22 110 l11 28 M22 110 v28" stroke="#30343c" strokeWidth="3" strokeLinecap="round" /><rect x="13" y="62" width="18" height="32" rx="3" fill="#111" /><circle cx="22" cy="68" r="2" fill="#6cf" /><path d="M34 76 L74 32 M34 80 L74 138" stroke="#f9b900" strokeWidth="2" strokeDasharray="4 4" /><path d="M24 150 h64 m-5 -3 l5 3 -5 3 M29 147 l-5 3 5 3" stroke="#111" strokeWidth="1.500" fill="none" /></> },
  { k: "encuadre", t: "Cuerpo entero dentro de la pantalla", g: "bien", d: <Pantalla><Fondo /><g transform="translate(24 32) scale(.8)"><Cuclillas /></g></Pantalla> },
  { k: "encuadre-mal", t: "Se sale de la pantalla", g: "mal", d: <Pantalla><Fondo suelo={PARED} /><g transform="translate(-34 -28) scale(1.600)"><Cuclillas /></g></Pantalla> },
  { k: "sentadilla", t: "Sentadilla de lado", g: "bien", d: <><Fondo /><g transform="translate(14 14)"><Cuclillas /></g></> },
  { k: "bascula", t: "En la báscula", g: "otros", d: <><Fondo /><g transform="translate(30 0)"><Persona v="frente" /></g><rect x="36" y="140" width="48" height="9" rx="3" fill="#30343c" /><rect x="50" y="142" width="20" height="5" rx="1" fill="#9fe3b4" /></> },
  { k: "cintura", t: "Medir la cintura", g: "otros", d: medida(62, 18, 42) }, { k: "cadera", t: "Medir la cadera", g: "otros", d: medida(80, 17, 43) }, { k: "pecho", t: "Medir el pecho", g: "otros", d: medida(47, 17, 43) }, { k: "muslo", t: "Medir el muslo", g: "otros", d: medida(102, 30, 41) },
];
export function Dibujo({ k, className }: { k: string; className?: string }) {
  const x = DIBUJOS.find((y) => y.k === k);
  return x ? <svg className={className} viewBox="0 0 120 160" role="img" aria-label={x.t}>{x.d}</svg> : null;
}
