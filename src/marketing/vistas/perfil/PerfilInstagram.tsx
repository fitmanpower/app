"use client";
// Réplica del perfil de Instagram con un número de color en cada zona.
import { Bola, FilaKpi, Paso } from "../../componentes/Metrica";
import { fPct, igNum, urlSegura } from "../../logica/formato";
import { ratio, semaforo, statsAnclados, statsReel, type Metricas, type PerfilP, type Rango } from "../../logica/perfil";

export type Zona = "global" | "enlace" | "dm" | "boton" | "destacadas" | "anclados";
type Props = { D: PerfilP; M: Metricas; r: Rango; zona: Zona | null; onZona: (z: Zona) => void; eligiendo: boolean; onPin: (id: string) => void; soloReels: boolean; onSoloReels: (v: boolean) => void };

const PIN = <svg viewBox="0 0 24 24" aria-label="Anclado"><path d="M15 3l6 6-3 1-4 4 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 4-4z" fill="currentColor" /></svg>;
const ENLACE = <svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" strokeWidth="2" /></svg>;
const REJILLA = <svg viewBox="0 0 24 24"><path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18" fill="none" stroke="currentColor" strokeWidth="2" /></svg>;
const REELS = <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M3 8h18M8 3l3 5M14 3l3 5M10 11v6l5-3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>;

function Pastilla({ icono, cur, prev, pct }: { icono: string; cur: number | null; prev: number | null; pct?: boolean }) {
  return <span className={`tp ${semaforo(cur, prev)}`}>{icono} {cur == null ? "—" : pct ? fPct(cur) : igNum(cur)}{cur != null && prev ? (cur >= prev ? " ▲" : " ▼") : ""}</span>;
}

export function PerfilInstagram({ D, M, r, zona, onZona, eligiendo, onPin, soloReels, onSoloReels }: Props) {
  const c = D.cuenta!, A = statsAnclados(D, r);
  const todas = D.media.filter((m) => m.tipo !== "STORY");
  const visibles = eligiendo ? todas.filter((m) => !soloReels || m.tipo === "REELS")
    : D.pins.map((id) => todas.find((m) => m.ig_media_id === id)).filter((m): m is (typeof todas)[number] => !!m);
  // Instagram no siempre devuelve la web de la bio: si falta, se muestra el enlace con contador.
  const web = String(c.web ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "")
    || (D.enlaces.some((e) => e.slug === "bio") ? (typeof window !== "undefined" ? window.location.host : "team.fitmanpower.com") + "/l/bio" : "");
  const foto = urlSegura(c.foto_url);
  const bio = M.clicsBio.c ?? M.whatsapp.c.contactos, bioP = M.clicsBio.p ?? M.whatsapp.p.contactos;
  const zc = (z: Zona, cur: number | null, prev: number | null, t: string) => <Bola cur={cur} prev={prev} titulo={t} activa={zona === z} onClick={() => onZona(z)} />;
  return (
    <div className="ig">
      <div className="igtop">
        <b>{c.username}</b>
        <svg viewBox="0 0 24 24" className="chev"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>
      </div>
      <div className="kfil">
        <FilaKpi t="Seguidores nuevos" cur={M.seguidores.c} prev={M.seguidores.p} pc={ratio(M.total.c.contactos, M.seguidores.c)} pp={ratio(M.total.p.contactos, M.seguidores.p)} onClick={() => onZona("global")} />
        <FilaKpi t="Visitas al perfil" cur={M.visitas.c} prev={M.visitas.p} pc={ratio(M.total.c.contactos, M.visitas.c)} pp={ratio(M.total.p.contactos, M.visitas.p)} onClick={() => onZona("global")} />
      </div>
      <div className="ighd">
        <div className="igav"><span className="ring">{foto ? <img src={foto} alt="" /> : <span className="igph round" />}</span></div>
        <div className="igst">
          <div><b>{igNum(c.publicaciones)}</b><span>publicaciones</span></div>
          <div><b>{igNum(c.seguidores)}</b><span>seguidores</span></div>
          <div><b>{igNum(c.siguiendo)}</b><span>seguidos</span></div>
        </div>
      </div>
      <div className="igbio">
        <b>{c.nombre}</b>
        <div style={{ whiteSpace: "pre-line" }}>{c.bio}</div>
        {web && <span className="igl">{ENLACE}{web}</span>}
        {web && (
          <button type="button" className={`kpasos${zona === "enlace" ? " on" : ""}`} onClick={() => onZona("enlace")}>
            <Paso t="Clics" cur={M.clicsBio.c} prev={M.clicsBio.p} />
            <span className="kfl">→</span>
            <Paso t="WhatsApp" cur={M.clicsWa.c} prev={M.clicsWa.p} pc={ratio(M.clicsWa.c, M.clicsBio.c)} pp={ratio(M.clicsWa.p, M.clicsBio.p)} />
            <span className="kfl">→</span>
            <Paso t="Conv." cur={M.whatsapp.c.contactos} prev={M.whatsapp.p.contactos} pc={ratio(M.whatsapp.c.contactos, M.clicsWa.c)} pp={ratio(M.whatsapp.p.contactos, M.clicsWa.p)} />
          </button>
        )}
      </div>
      <div className="igbt">
        <span>Seguir</span>
        <span className="zw">Mensaje {zc("dm", M.dm.c.contactos, M.dm.p.contactos, "DM info: escriben sin palabra clave pidiendo info del programa")}<Bola pct cur={ratio(M.dm.c.contactos, M.visitas.c)} prev={ratio(M.dm.p.contactos, M.visitas.p)} titulo="% de visitas al perfil que escriben por DM info" activa={zona === "dm"} onClick={() => onZona("dm")} /></span>
      </div>
      <div className="ighl">
        <span className="zw">{zc("destacadas", M.destacadas.c.contactos, M.destacadas.p.contactos, "Conversaciones desde historias destacadas")}<Bola pct cur={ratio(M.destacadas.c.contactos, M.visitas.c)} prev={ratio(M.destacadas.p.contactos, M.visitas.p)} titulo="% de visitas al perfil que escriben desde una destacada" activa={zona === "destacadas"} onClick={() => onZona("destacadas")} /></span>
        {[1, 2, 3, 4].map((i) => <div key={i}><span className="hlc" /><small>Destacada {i}</small></div>)}
      </div>
      <div className="igtabs">
        <button type="button" data-igtab="grid" aria-pressed={!soloReels} aria-label="Publicaciones" onClick={() => onSoloReels(false)}>{REJILLA}</button>
        <button type="button" data-igtab="reels" aria-pressed={soloReels} aria-label="Reels" onClick={() => onSoloReels(true)}>{REELS}</button>
        <span className="zw" title="Todos los reels anclados">📌{zc("anclados", A.conv.c, A.conv.p, "Conversaciones de todos los anclados")}<Bola pct cur={A.convPct.c} prev={A.convPct.p} titulo="% de views de los anclados que acaban en conversación" activa={zona === "anclados"} onClick={() => onZona("anclados")} /></span>
      </div>
      <div className="iggrid">
        {visibles.length ? visibles.map((m) => {
          const pin = D.pins.includes(m.ig_media_id), S = pin ? statsReel(D, r, m.ig_media_id) : null, img = urlSegura(m.portada);
          const abrir = () => { if (eligiendo) onPin(m.ig_media_id); else if (urlSegura(m.permalink)) window.open(m.permalink!, "_blank", "noopener"); };
          return (
            <button key={m.ig_media_id} type="button" className={`igt${pin ? " pinned" : ""}${eligiendo ? " pick" : ""}`} onClick={abrir} title={(m.cta ? m.cta + " · " : "") + (m.caption ?? "").split("\n")[0].slice(0, 100)}>
              {img ? <img src={img} alt="" loading="lazy" /> : <span className="igph" />}
              <span className="igic">{pin && PIN}</span>
              {S && <span className="tps">
                <Pastilla icono="👁" cur={S.c.views} prev={S.p.views} />
                <Pastilla icono="💬" cur={S.c.conv} prev={S.p.conv} />
                <Pastilla icono="%" cur={S.c.convPct} prev={S.p.convPct} pct />
              </span>}
            </button>
          );
        }) : <div className="empty" style={{ gridColumn: "1/-1" }}>{eligiendo ? "Sin publicaciones." : "Añade tus reels anclados a la derecha (pegando su enlace)."}</div>}
      </div>
      {!eligiendo && visibles.length > 0 && <p className="meta igpl">Solo se muestran los reels anclados, en su orden. 👁 views del periodo · 💬 conversaciones · % views que acaban en conversación.</p>}
    </div>
  );
}
