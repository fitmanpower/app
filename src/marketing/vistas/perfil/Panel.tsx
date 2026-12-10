"use client";
// Panel de la derecha: resumen del perfil y el embudo de cada zona (global y uno por uno).
import { useState } from "react";
import { Metrica } from "../../componentes/Metrica";
import { urlMedia } from "../../componentes/Piezas";
import { diaCorto, euros, fPct, urlSegura } from "../../logica/formato";
import { porStory, ratio, statsAnclados, statsReel, type Metricas, type PerfilP, type Rango } from "../../logica/perfil";
import type { Zona } from "./PerfilInstagram";

type Base = { D: PerfilP; M: Metricas; r: Rango; zona: Zona | null };
const de = (a: number | null, b: number | null, t: string) => `${fPct(ratio(a, b))} ${t}`;

export function Resumen({ M, r }: Base) {
  const n = r.dias;
  return (
    <section className="pb" id="pz-global">
      <h3>Resumen del perfil</h3>
      <div className="pmet">
        <Metrica dias={n} titulo="Visitas al perfil" cur={M.visitas.c} prev={M.visitas.p} />
        <Metrica dias={n} titulo="Seguidores nuevos" cur={M.seguidores.c} prev={M.seguidores.p} />
        <Metrica dias={n} titulo="Conversaciones iniciadas" cur={M.total.c.contactos} prev={M.total.p.contactos} sub="DM info, WhatsApp landing, destacadas y reels anclados" />
        <Metrica dias={n} pct titulo="Visita → conversación" cur={ratio(M.total.c.contactos, M.visitas.c)} prev={ratio(M.total.p.contactos, M.visitas.p)} />
        <Metrica dias={n} pct titulo="Seguidor nuevo → conversación" cur={ratio(M.total.c.contactos, M.seguidores.c)} prev={ratio(M.total.p.contactos, M.seguidores.p)} sub="Conversaciones por cada seguidor nuevo" />
      </div>
    </section>
  );
}

export function Enlace({ D, M, r, zona, editor, onGuardarWa }: Base & { editor: boolean; onGuardarWa: (url: string) => Promise<void> }) {
  const n = r.dias, bio = D.enlaces.find((e) => e.slug === "bio"), wa = D.enlaces.find((e) => e.slug === "whatsapp");
  const [url, setUrl] = useState(wa?.destino ?? "");
  const base = typeof window !== "undefined" ? window.location.origin + "/l/" : "/l/";
  return (
    <section className={`pb${zona === "enlace" ? " sel" : ""}`} id="pz-enlace">
      <h3>Enlace de la bio</h3>
      <div className="pmet">
        <Metrica dias={n} titulo="Clics en el enlace" cur={M.clicsBio.c} prev={M.clicsBio.p} noDisponible={bio ? "" : "Falta poner el enlace con contador"} />
        <Metrica dias={n} pct titulo="Enlace → botón WhatsApp" cur={ratio(M.clicsWa.c, M.clicsBio.c)} prev={ratio(M.clicsWa.p, M.clicsBio.p)} noDisponible={bio && wa ? "" : "Faltan los dos enlaces con contador"} sub="De los que entran, cuántos pulsan WhatsApp" />
        <Metrica dias={n} titulo="Clics en WhatsApp" cur={M.clicsWa.c} prev={M.clicsWa.p} noDisponible={wa ? "" : "Falta el enlace del botón"} />
        <Metrica dias={n} pct titulo="Botón → conversación" cur={ratio(M.whatsapp.c.contactos, M.clicsWa.c)} prev={ratio(M.whatsapp.p.contactos, M.clicsWa.p)} noDisponible={wa ? "" : "Falta el enlace del botón"} sub="De los que pulsan, cuántos escriben" />
        <Metrica dias={n} titulo="Conversaciones WhatsApp" cur={M.whatsapp.c.contactos} prev={M.whatsapp.p.contactos} sub="«He visto tu web»" />
        <Metrica dias={n} titulo="Agendas" cur={M.whatsapp.c.agendas} prev={M.whatsapp.p.agendas} sub={de(M.whatsapp.c.agendas, M.whatsapp.c.contactos, "de las conversaciones")} />
        <Metrica dias={n} titulo="Ventas" cur={M.whatsapp.c.ventas} prev={M.whatsapp.p.ventas} sub={M.whatsapp.c.importe ? euros(M.whatsapp.c.importe) : de(M.whatsapp.c.ventas, M.whatsapp.c.agendas, "de las agendas")} />
      </div>
      <div className="lnk">
        <p className="meta">Para contar clics, pon estos enlaces en lugar de los actuales. Llevan a la misma página y cuentan cada clic, sin guardar datos de la persona.</p>
        <div><b>Bio de Instagram</b> <code>{base}bio</code> → {bio?.destino ?? "sin configurar"}</div>
        <div><b>Botón de WhatsApp de la web</b> <code>{base}whatsapp</code> → {wa?.destino ?? "sin configurar"}</div>
        {editor && (
          <form className="waf" onSubmit={(e) => { e.preventDefault(); onGuardarWa(url.trim()); }}>
            <input type="url" required placeholder="Enlace actual del botón (https://wa.me/…)" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button className="btn" type="submit">Guardar</button>
          </form>
        )}
      </div>
    </section>
  );
}

export function Destacadas({ D, M, r, zona }: Base) {
  const n = r.dias, filas = porStory(D, r);
  return (
    <section className={`pb${zona === "destacadas" ? " sel" : ""}`} id="pz-destacadas">
      <h3>Historias destacadas</h3>
      <p className="meta">Personas que responden a una story publicada hace más de 24 h (solo pueden haberla visto en una destacada). Instagram no da las vistas de las destacadas.</p>
      <div className="pmet">
        <Metrica dias={n} titulo="Conversaciones desde destacadas" cur={M.destacadas.c.contactos} prev={M.destacadas.p.contactos} />
        <Metrica dias={n} pct titulo="Visita → destacadas" cur={ratio(M.destacadas.c.contactos, M.visitas.c)} prev={ratio(M.destacadas.p.contactos, M.visitas.p)} sub="De las visitas al perfil, cuántas escriben desde una destacada" />
        <Metrica dias={n} pct titulo="Responden" cur={ratio(M.destacadas.c.conversaciones, M.destacadas.c.contactos)} prev={ratio(M.destacadas.p.conversaciones, M.destacadas.p.contactos)} sub={`${M.destacadas.c.conversaciones} contestan a la 1ª pregunta`} />
        <Metrica dias={n} pct titulo="Propuesta de llamada" cur={ratio(M.destacadas.c.propuestas, M.destacadas.c.contactos)} prev={ratio(M.destacadas.p.propuestas, M.destacadas.p.contactos)} sub={`${M.destacadas.c.propuestas} propuestas`} />
        <Metrica dias={n} pct titulo="Agendas" cur={ratio(M.destacadas.c.agendas, M.destacadas.c.contactos)} prev={ratio(M.destacadas.p.agendas, M.destacadas.p.contactos)} sub={`${M.destacadas.c.agendas} agendas · reales cuando se conecte el CRM`} />
        <Metrica dias={n} titulo="Ventas" cur={M.destacadas.c.ventas} prev={M.destacadas.p.ventas} sub={M.destacadas.c.importe ? euros(M.destacadas.c.importe) : "Llegarán con el CRM"} />
      </div>
      <h4 className="psub">Qué story genera más conversaciones</h4>
      {filas.length ? (
        <div className="sts">{filas.map((f) => {
          const u = urlMedia(f.story?.portada), link = urlSegura(f.story?.permalink ?? "");
          const img = u ? <img src={u} alt="" loading="lazy" /> : <span className="stv">sin imagen</span>;
          return (
            <div key={f.id} className="st">
              {link ? <a href={link} target="_blank" rel="noreferrer">{img}</a> : img}
              <b>{f.embudo.contactos}</b>
              <small>{f.story ? diaCorto(f.story.publicado) : "anterior al 7 dic"}{f.embudo.agendas ? ` · ${f.embudo.agendas} ag.` : ""}</small>
            </div>
          );
        })}</div>
      ) : <p className="meta">Ninguna respuesta a destacadas en este periodo.</p>}
      <p className="meta">Instagram no dice en qué destacada está cada story, así que se cuenta story a story. Las imágenes se guardan desde el 9 de diciembre.</p>
    </section>
  );
}

export function Anclados({ D, M, r, zona, editor, eligiendo, onElegir, onEnlace, onQuitar, onMover }: Base & { editor: boolean; eligiendo: boolean; onElegir: () => void; onEnlace: (url: string) => Promise<boolean>; onQuitar: (id: string) => void; onMover: (id: string, d: number) => void }) {
  const n = r.dias, med = new Map(D.media.map((m) => [m.ig_media_id, m])), A = statsAnclados(D, r);
  const [enlace, setEnlace] = useState("");
  return (
    <section className={`pb${zona === "anclados" ? " sel" : ""}`} id="pz-anclados">
      <h3>Reels anclados</h3>
      <div className="pmet">
        <Metrica dias={n} titulo="Views del periodo (todos)" cur={A.views.c} prev={A.views.p} />
        <Metrica dias={n} titulo="Conversaciones (todos)" cur={A.conv.c} prev={A.conv.p} />
        <Metrica dias={n} pct titulo="View → conversación" cur={A.convPct.c} prev={A.convPct.p} sub="De las views, cuántas acaban escribiendo" />
        <Metrica dias={n} titulo="Agendas" cur={M.anclados.c.agendas} prev={M.anclados.p.agendas} sub={de(M.anclados.c.agendas, M.anclados.c.contactos, "de las conversaciones")} />
        <Metrica dias={n} titulo="Ventas" cur={M.anclados.c.ventas} prev={M.anclados.p.ventas} sub={de(M.anclados.c.ventas, M.anclados.c.agendas, "de las agendas")} />
      </div>
      {D.pins.length ? (
        <div className="pins">{D.pins.map((id) => {
          const m = med.get(id);
          if (!m) return null;
          const { c, p } = statsReel(D, r, id), img = urlSegura(m.portada), i = D.pins.indexOf(id);
          return (
            <div className="pin" key={id}>
              {img ? <img src={img} alt="" /> : <span className="igph pimg" />}
              <div>
                <b>{i + 1}. {m.cta || "Sin palabra clave"}</b>
                {editor && <span className="pinb">
                  <button type="button" className="lnkb" disabled={i === 0} onClick={() => onMover(id, -1)} title="Mover antes">←</button>
                  <button type="button" className="lnkb" disabled={i === D.pins.length - 1} onClick={() => onMover(id, 1)} title="Mover después">→</button>
                  <button type="button" className="lnkb" onClick={() => onQuitar(id)}>Quitar</button>
                </span>}
                <div className="pmet sm">
                  <Metrica dias={n} titulo="Views del periodo" cur={c.views} prev={p.views} />
                  <Metrica dias={n} titulo="Conversaciones" cur={c.conv} prev={p.conv} />
                  <Metrica dias={n} pct titulo="View → conversación" cur={c.convPct} prev={p.convPct} />
                </div>
              </div>
            </div>
          );
        })}</div>
      ) : <p className="meta">Todavía no has marcado qué reels están anclados.</p>}
      {editor && <>
        <form className="waf" onSubmit={async (e) => { e.preventDefault(); if (await onEnlace(enlace)) setEnlace(""); }}>
          <input type="url" required placeholder="Pega el enlace del reel anclado (instagram.com/reel/…)" value={enlace} onChange={(e) => setEnlace(e.target.value)} />
          <button className="btn" type="submit">Añadir</button>
        </form>
        <button type="button" className={`btn${eligiendo ? " primary" : ""}`} onClick={onElegir}>{eligiendo ? "Listo" : "O elígelos en la cuadrícula"}</button>
        {eligiendo && <p className="meta">Pulsa en la cuadrícula los reels que tienes anclados (hasta 6).</p>}
        <p className="meta">Solo cuenta quien comentó en el propio reel anclado. Si usó la misma palabra en otro reel, va a ese reel. Al marcar un anclado, sus comentarios se leen en unos 15 minutos.</p>
      </>}
      <p className="meta">Las views del periodo salen de una foto diaria de cada reel (se toma desde que lo marcas como anclado): con una sola foto aún no hay views del periodo. Mientras no haya datos del periodo anterior, el color compara con el ritmo medio de views que llevaba el reel antes.</p>
    </section>
  );
}

export function Otras({ M, r, zona }: Base) {
  const n = r.dias;
  return (
    <section className={`pb${zona === "dm" ? " sel" : ""}`} id="pz-otras">
      <h3>DM info</h3>
      <p className="meta">Escriben sin palabra clave pidiendo info del programa.</p>
      <div className="pmet">
        <Metrica dias={n} titulo="Conversaciones DM info" cur={M.dm.c.contactos} prev={M.dm.p.contactos} />
        <Metrica dias={n} pct titulo="Visita → DM info" cur={ratio(M.dm.c.contactos, M.visitas.c)} prev={ratio(M.dm.p.contactos, M.visitas.p)} sub="De las visitas al perfil, cuántas escriben" />
        <Metrica dias={n} pct titulo="Responden" cur={ratio(M.dm.c.conversaciones, M.dm.c.contactos)} prev={ratio(M.dm.p.conversaciones, M.dm.p.contactos)} sub={`${M.dm.c.conversaciones} contestan a la 1ª pregunta`} />
        <Metrica dias={n} pct titulo="Propuesta de llamada" cur={ratio(M.dm.c.propuestas, M.dm.c.contactos)} prev={ratio(M.dm.p.propuestas, M.dm.p.contactos)} sub={`${M.dm.c.propuestas} propuestas`} />
        <Metrica dias={n} pct titulo="Agendas" cur={ratio(M.dm.c.agendas, M.dm.c.contactos)} prev={ratio(M.dm.p.agendas, M.dm.p.contactos)} sub={`${M.dm.c.agendas} agendas · reales cuando se conecte el CRM`} />
        <Metrica dias={n} titulo="Ventas" cur={M.dm.c.ventas} prev={M.dm.p.ventas} sub={M.dm.c.importe ? euros(M.dm.c.importe) : "Llegarán con el CRM"} />
      </div>
    </section>
  );
}
