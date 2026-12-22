import { siWhatsapp } from "simple-icons";

/** Icono de WhatsApp como el de la app: logo blanco sobre cuadro verde. Lo usa Soporte. */
export function IconoWhatsapp({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden style={{ display: "block" }}>
      <rect width="24" height="24" rx="5.5" fill="#25D366" />
      <path fill="#fff" transform="translate(3.6 3.6) scale(.7)" d={siWhatsapp.path} />
    </svg>
  );
}
