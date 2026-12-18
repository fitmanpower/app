// Tipos compartidos del módulo de marketing. Los nombres siguen las columnas de la base de datos.
import type { OrigenesCfg } from "./logica/origenes";

export type Rol = "admin" | "editor" | "lector";

export type Estado = { n: string; todo?: string; ayuda?: string };

export type Listas = { ideas?: string[]; estilos?: string[]; ctas?: string[] };

export type Pieza = {
  id: string;
  fecha: string | null;
  titulo: string | null;
  tema: string | null;
  formato: string | null;
  estilo: string | null;
  quien: string[];
  cta: string | null;
  lugar: string | null;
  guion: string | null;
  estado: string;
  link_materiales: string | null;
  link_testimonio: string | null;
  link_video: string | null;
  notion: string | null;
  portada: string | null;
  video: string | null;
  visitas: number | null;
  visualizaciones: number | null;
  inicios: number | null;
  retenidas: number | null;
  respuestas_cta: number | null;
  seguidores: number | null;
  conversaciones: number | null;
  llamadas: number | null;
  ventas: number | null;
  fuente: string | null;
  actualizado: string | null;
};

export type PerfilCfg = { anclados?: string[]; origenes?: OrigenesCfg };

export type CuentaIG = {
  ig_user_id: string; username: string | null; nombre: string | null; bio: string | null; web: string | null;
  foto_url: string | null; seguidores: number | null; siguiendo: number | null; publicaciones: number | null; ultima_sync: string | null;
};

export type MediaIG = {
  ig_media_id: string; tipo: "REELS" | "FEED" | "STORY"; media_type: string | null; permalink: string | null; caption: string | null;
  portada: string | null; thumbnail_url: string | null; publicado: string; visualizaciones: number | null; alcance: number | null;
  me_gusta: number | null; comentarios: number | null; guardados: number | null; compartidos: number | null; seguidores: number | null;
  pieza_id: string | null;
};

export type Lead = {
  usuario: string | null; usuario_id: string | null;
  fuente: string; sistema: string; subtipo: string; story_id: string | null; primer_at: string;
  respuesta_at: string | null; propuesta_at: string | null; enlace_at: string | null;
  agenda_at: string | null; agenda_aviso_at: string | null; venta_at: string | null; importe: number | null;
};

export type CuentaDia = { fecha: string; visitas_perfil: number | null; seguidores_nuevos: number | null; dejan_seguir: number | null };
export type MediaDia = { ig_media_id: string; fecha: string; visualizaciones: number | null; comentarios: number | null; seguidores: number | null };
export type Story = { ig_media_id: string; publicado: string; permalink: string | null; portada?: string | null };
export type Enlace = { slug: string; nombre: string; destino: string };
export type Clic = { slug: string; at: string };
export type Comentario = { ig_media_id: string; usuario_id: string | null; usuario: string | null; at: string };

export type DatosPerfil = {
  cuenta: CuentaIG | null; media: MediaIG[]; leads: Lead[]; dias: CuentaDia[]; stories: Story[];
  cfg: PerfilCfg; mediaDia: MediaDia[]; enlaces: Enlace[]; clics: Clic[]; comentarios: Comentario[];
};

export type LeadMagnet = { id: string; cta: string; estado: "" | "Listo" | "Por preparar" | "No hace falta"; nombre: string; link: string };
