// Icono de Comunidades de WhatsApp (menú lateral y cabecera).
/** Burbuja de chat con varias personas dentro (comunidad). */
export function IconoComunidad({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path fill="#25D366" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Z" />
      <g fill="#fff">
        <circle cx="12" cy="9" r="2.2" /><path d="M8.3 15.6c.4-2 1.9-3.3 3.7-3.3s3.3 1.3 3.7 3.3Z" />
        <circle cx="7.6" cy="10.4" r="1.6" /><path d="M5 15.2c.3-1.4 1.3-2.4 2.6-2.4.6 0 1.1.2 1.5.5-.6.6-1 1.2-1.2 1.9Z" />
        <circle cx="16.4" cy="10.4" r="1.6" /><path d="M19 15.2c-.3-1.4-1.3-2.4-2.6-2.4-.6 0-1.1.2-1.5.5.6.6 1 1.2 1.2 1.9Z" />
      </g>
    </svg>
  );
}
