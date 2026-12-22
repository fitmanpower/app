"use client";
// Marco de la app de la clienta: teléfono con cabecera, menú inferior y capa para herramientas,
// y a la derecha el selector «Ver como». Cada pantalla de la app es una página propia.
import Link from "next/link";
import { createContext, useContext, useState } from "react";
import { ini } from "../../base";
import { R, useKit } from "../../kit";
import { Pagina } from "../../Marco";
import { Icono } from "../../ui";
import { Miniatura } from "../../Miniatura";
import { nutriDe, SECCIONES_EV } from "../../nutri/estado";
import { datosDeFicha, RellenarEvaluacion } from "../../nutri/Evaluacion";
import { FraseAlta, VideoAlta, idYoutube } from "./VideoAlta";

/** Logo de FitManPower: solo el cerebro (public/logo-cerebro.png). */
export const LOGO_MARCA = "/logo-cerebro.png";

export const APT: [slug: string, titulo: string, icono: string][] = [["inicio", "Inicio", "home"], ["nutricion", "Nutrición", "bowl"], ["reservas", "Seguimiento", "cal"], ["evolucion", "Evolución", "chart"], ["mas", "Más", "more"]];
export const RA = {
  sec: (cid: string, s = "inicio") => `/clientes/app/${cid}/${s}`,
  tarea: (cid: string, tid: string) => `/clientes/app/${cid}/tarea/${tid}`,
  mas: (cid: string, a: string) => `/clientes/app/${cid}/mas/${a}`,
  form: (cid: string, fid: string) => `/clientes/app/${cid}/formulario/${fid}`,
};

type Capa = { abrir: (titulo: React.ReactNode, cuerpo: React.ReactNode) => void; cerrar: () => void };
const CapaCtx = createContext<Capa>({ abrir: () => {}, cerrar: () => {} });
export const useCapa = () => useContext(CapaCtx);

export function Telefono({ cid, sec, titulo, atras, children }: { cid: string; sec?: string; titulo: React.ReactNode; atras?: string; children: React.ReactNode }) {
  const k = useKit();
  const cs = k.d.arr("clients").filter((c) => c.status !== "archivado").sort((a, b) => a.name.localeCompare(b.name));
  const c = k.S.clients[cid];
  const cf = k.d.CFG();
  const [capa, setCapa] = useState<{ titulo: React.ReactNode; cuerpo: React.ReactNode } | null>(() =>
    c && !atras && sec === "inicio" && cf.welcome && !c.welcomed ? { titulo: "¡Te damos la bienvenida!", cuerpo: <Bienvenida cid={cid} /> } : null);
  const ctx: Capa = { abrir: (t, b) => setCapa({ titulo: t, cuerpo: b }), cerrar: () => setCapa(null) };
  const migas = <><Link href={R.lista}><Icono k="users" style={{ width: 18, height: 18 }} /></Link><Link href={R.lista}>Clientes</Link><span className="sep">/</span><b>App del cliente</b></>;
  if (!c) return <Pagina migas={migas}><div className="empty"><h2>Sin clientes</h2><p>Añade un cliente para ver su app.</p></div></Pagina>;
  /* Alta: nada más entrar en la app, la clienta rellena el formulario inicial; hasta terminarlo no ve nada más. */
  const vid = videoAlta(k);
  const alta = !nutriDe(c).eval || (!!vid && (!c.altaVideo || (!!cf.altaFrase && !c.altaFrase)));
  return (
    <CapaCtx.Provider value={ctx}>
      <Pagina migas={migas}>
        <div className="appwrap">
          <div><div className="phone" role="region" aria-label={"App de " + c.name} style={{ position: "relative" }}>
            <div className="ph-hd">
              {atras && !alta ? <Link className="ic s g hbtn" href={atras} aria-label="Volver"><Icono k="left" /></Link>
                : <LogoApp src={cf.appLogo || LOGO_MARCA} alt={cf.appName} />}
              <h2>{alta ? "Tu alta" : titulo}</h2>
              <span className="av y" style={{ width: 32, height: 32, fontSize: 12 }}>{ini(c.name)}</span>
            </div>
            <div className="ph-bd">{alta ? <Alta cid={cid} /> : children}</div>
            {!alta && <nav className="ph-nav" aria-label="Menú de la app">{APT.map(([s, l, ic]) => (
              <button key={s} className={sec === s ? "on" : ""} aria-current={sec === s ? "page" : undefined} onClick={() => k.go(RA.sec(cid, s))}><Icono k={ic} />{l}</button>
            ))}</nav>}
            {capa && !alta && <div className="ph-ov">
              <div className="ph-hd"><button className="ic s g" onClick={() => setCapa(null)} aria-label="Cerrar"><Icono k="left" /></button><h2>{capa.titulo}</h2></div>
              <div className="ph-bd">{capa.cuerpo}</div>
            </div>}
          </div></div>
          <div className="appside">
            <h1 className="apx" style={{ marginTop: 0 }}>App del cliente</h1>
            {alta && <div className="card apx" style={{ marginBottom: 12 }}><b>Aún no ha hecho su alta.</b> Lo primero que ve al entrar en la app es el formulario inicial; hasta que lo termine no puede usar nada más. También puedes rellenarlo tú desde su ficha, en Nutrición › Evaluación inicial.{nutriDe(c).eval && <> Ya lo ha rellenado: le falta {c.altaVideo ? "enviar su frase por WhatsApp" : "ver el vídeo"}. <button className="hbtn" type="button" onClick={() => k.put("clients", { ...c, altaVideo: c.altaVideo || "coach", altaFrase: c.altaFrase || { por: "coach" } })}>Dar el alta por terminada</button></>}</div>}
            <p className="muted apx">Así ve tu cliente su app en el móvil, con tus colores y tu logo. Todo lo que marques aquí queda guardado como si lo hubiera hecho él: completar entrenos con sus kilos, registrar medidas, reservar sesiones o escribir en la comunidad.</p>
            <label>Ver como<select value={c.id} onChange={(e) => k.go(RA.sec(e.target.value, sec || "inicio"))}>{cs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            <div className="row apx" style={{ marginTop: 12 }}><Link className="hbtn" href={R.ficha(c.id)}><Icono k="users" />Ver su ficha</Link></div>
            <div className="card apx" style={{ marginTop: 16 }}><h3 style={{ marginTop: 0 }}>Secciones de la app</h3>
              <ul className="list">{[["Inicio", "Calendario de la semana, tareas del día, cumplimiento y esfuerzo"], ["Nutrición", "Sus menús del mes, cambios de ingrediente, ideas y lista de la compra"], ["Seguimiento", "Reservar llamada con su coach, próximas llamadas y el resumen y acuerdo de las ya hechas"], ["Evolución", "Peso, medidas, fotos y logros"], ["Más", "Cuenta, tienda, vídeos, documentos y comunidad"]].map(([a, b]) => (
                <li key={a}><b style={{ width: 90, flex: "none" }}>{a}</b><span className="muted">{b}</span></li>
              ))}</ul></div>
          </div>
        </div>
      </Pagina>
    </CapaCtx.Provider>
  );
}

function Bienvenida({ cid }: { cid: string }) {
  const k = useKit();
  const capa = useCapa();
  const cf = k.d.CFG();
  return (
    <>
      <div className="card f" style={{ whiteSpace: "pre-wrap" }}>{cf.welcome}</div>
      <Miniatura url={cf.welcomeVideo} alt="Vídeo de bienvenida" sinVideo={null} alto={170} />
      <button className="p" onClick={() => { capa.cerrar(); const c = k.S.clients[cid]; if (c) k.put("clients", { ...c, welcomed: true }); }}>Empezar</button>
    </>
  );
}

/** Vídeo obligatorio tras el alta (Ajustes de la app); vacío = sin vídeo. */
function videoAlta(k: ReturnType<typeof useKit>): string {
  const u = String(k.d.CFG().altaVideo || "");
  return idYoutube(u) ? u : "";
}

function Alta({ cid }: { cid: string }) {
  const k = useKit();
  const c = k.S.clients[cid];
  const n = nutriDe(c);
  const vid = videoAlta(k);
  const nombre = String(c.name || "").split(" ")[0];
  const frase = !!vid && !!k.d.CFG().altaFrase;
  const total = SECCIONES_EV.length + (vid ? 1 : 0) + (frase ? 1 : 0);
  const barra = (paso: number) => <div className="alta-prog" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < paso ? "on" : ""} />)}</div>;
  if (n.eval && vid && c.altaVideo && frase) return (
    <div className="nu napp alta">
      <div className="panel ev-form">
        {barra(total)}
        <p className="eyebrow">Paso {total} de {total}</p>
        <h3 style={{ fontSize: 18, textTransform: "none", letterSpacing: 0 }}>Tu frase para tu entrenador</h3>
        <FraseAlta claves={String(k.d.CFG().altaClaves || "")} enviada={(texto) => { k.put("clients", { ...c, altaFrase: { texto, at: new Date().toISOString() } }); k.toast("¡Bienvenida! Ya puedes usar tu app"); }} />
      </div>
    </div>
  );
  if (n.eval && vid) return (
    <div className="nu napp alta">
      <div className="panel ev-form">
        {barra(SECCIONES_EV.length + 1)}
        <p className="eyebrow">Paso {SECCIONES_EV.length + 1} de {total}</p>
        <h3 style={{ fontSize: 18, textTransform: "none", letterSpacing: 0 }}>Tu vídeo de bienvenida</h3>
        <VideoAlta url={vid} siguiente={frase} visto={() => { k.put("clients", { ...c, altaVideo: new Date().toISOString() }); if (!frase) k.toast("¡Bienvenida! Ya puedes usar tu app"); }} />
      </div>
    </div>
  );
  return (
    <div className="nu napp alta">
      <RellenarEvaluacion k={k} c={c} n={n} alta total={total} listo={() => {}} intro={<>
        <p className="mm-hello" style={{ margin: "2px 0 4px" }}>¡Hola, <b>{nombre}</b>! 👋</p>
        <p className="alta-intro">Antes de empezar, completa tu alta: {SECCIONES_EV.length} pasos cortos sobre ti, tu día a día y cómo comes{vid ? ", y un vídeo final" : ""}. Con tus respuestas tu entrenador prepara tu plan.</p>
        {Object.keys(datosDeFicha(c)).length > 0 && <p className="alta-intro"><b>Ya hemos rellenado lo que tenemos de ti:</b> revisa que esté bien y corrige lo que haga falta.</p>}
      </>} />
    </div>
  );
}

/** Logo de la app; si no carga, el rayo de siempre. */
function LogoApp({ src, alt }: { src: string; alt: string }) {
  const [mal, setMal] = useState("");
  if (mal === src) return <span className="lg"><svg viewBox="0 0 24 24"><path d="M13.5 2 5 13.5h6L9.5 22 19 9.5h-6.2z" fill="#ffd400" /></svg></span>;
  return (
    <span className="lg logo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} onError={() => setMal(src)} />
    </span>
  );
}
