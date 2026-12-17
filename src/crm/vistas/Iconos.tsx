// Iconos de la conversación, dibujados como los de WhatsApp (sin emojis).
const I = ({ d, t = 22 }: { d: string; t?: number }) => <svg viewBox="0 0 24 24" width={t} height={t} aria-hidden="true"><path fill="currentColor" d={d} /></svg>;
export const IcoMicro = ({ t }: { t?: number }) => <I t={t} d="M12 14.2a3.2 3.2 0 0 0 3.2-3.2V5.2a3.2 3.2 0 1 0-6.4 0V11a3.2 3.2 0 0 0 3.2 3.2Zm5.3-3.2a5.3 5.3 0 0 1-10.6 0H5a7 7 0 0 0 6.1 6.9V21h1.8v-3.1A7 7 0 0 0 19 11h-1.7Z" />;
export const IcoClip = ({ t }: { t?: number }) => <I t={t} d="M16.6 6.4v10a4.6 4.6 0 1 1-9.2 0V5.1a3.1 3.1 0 1 1 6.2 0v10.6a1.6 1.6 0 1 1-3.2 0V6.4H8.9v9.3a3.1 3.1 0 1 0 6.2 0V5.1a4.6 4.6 0 1 0-9.2 0v11.3a6.1 6.1 0 1 0 12.2 0v-10h-1.5Z" />;
export const IcoEnviar = ({ t }: { t?: number }) => <I t={t} d="M3.4 20.4 21.5 12 3.4 3.6v6.5L16 12 3.4 13.9v6.5Z" />;
export const IcoCandado = ({ t }: { t?: number }) => <I t={t} d="M17 9h-1V7a4 4 0 1 0-8 0v2H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2Zm-7-2a2 2 0 1 1 4 0v2h-4V7Zm2 11a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z" />;
export const IcoPersona = ({ t }: { t?: number }) => <I t={t} d="M12 12.2a4.1 4.1 0 1 0 0-8.2 4.1 4.1 0 0 0 0 8.2Zm0 2.1c-4.6 0-8.3 2.3-8.3 5.2V21h16.6v-1.5c0-2.9-3.7-5.2-8.3-5.2Z" />;
export const IcoGrupo = ({ t }: { t?: number }) => <I t={t} d="M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.5 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM9 13.5c-3.6 0-6.5 1.8-6.5 4.2V20h13v-2.3c0-2.4-2.9-4.2-6.5-4.2Zm7.5.5c-.6 0-1.2.1-1.7.2 1.3.9 2.2 2.1 2.2 3.5V20h4.5v-2c0-2.2-2.2-4-5-4Z" />;
export const IcoPlay = ({ t }: { t?: number }) => <I t={t} d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />;
export const IcoPausa = ({ t }: { t?: number }) => <I t={t} d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />;
export const IcoPapelera = ({ t }: { t?: number }) => <I t={t} d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12Zm2.5-9h1.8v8H8.5v-8Zm5.2 0h1.8v8h-1.8v-8ZM15.5 4l-1-1h-5l-1 1H5v2h14V4h-3.5Z" />;
export const IcoParar = ({ t }: { t?: number }) => <I t={t} d="M7 7h10v10H7z" />;
export const IcoDoc = ({ t }: { t?: number }) => <I t={t} d="M14 2H6.5A2.5 2.5 0 0 0 4 4.5v15A2.5 2.5 0 0 0 6.5 22h11a2.5 2.5 0 0 0 2.5-2.5V8l-6-6Zm-1 7V3.5L18.5 9H13Z" />;
export const IcoChispa = ({ t }: { t?: number }) => <I t={t} d="M12 2.5 13.9 9 20.5 11l-6.6 2L12 19.5 10.1 13 3.5 11l6.6-2L12 2.5Zm7 12 .9 2.6 2.6.9-2.6.9L19 21.5l-.9-2.6-2.6-.9 2.6-.9.9-2.6Z" />;
export const IcoChincheta = ({ t }: { t?: number }) => <I t={t} d="M16 3v2h-1v5.5l2.5 3.5v2h-4.6v5L12 22l-.9-1v-5H6.5v-2L9 10.5V5H8V3h8Z" />;
export const IcoReloj = ({ t }: { t?: number }) => <I t={t} d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2ZM12 20a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7Z" />;
export const IcoNota = ({ t }: { t?: number }) => <I t={t} d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10l6-6V5a2 2 0 0 0-2-2ZM7 8h10v2H7V8Zm5 6H7v-2h5v2Zm2 5.5V14h5.5L14 19.5Z" />;
export const IcoCarita = ({ t }: { t?: number }) => <I t={t} d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm-3.5-9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm7 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM12 17.5c2.3 0 4.3-1.4 5.1-3.5H6.9c.8 2.1 2.8 3.5 5.1 3.5Z" />;
export const IcoResponder = ({ t }: { t?: number }) => <I t={t} d="M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11Z" />;
/** Checks de nuestros mensajes: uno (enviado) o dos (entregado / leído, en azul). */
export const IcoCheck = ({ doble, t = 16 }: { doble?: boolean; t?: number }) => (
  <svg viewBox="0 0 18 12" width={t} height={Math.round(t * 0.67)} aria-hidden="true">
    {doble
      ? <path fill="currentColor" d="M17.4 1.1 16.3.2 8.6 9.6 5.4 6.6l-.9 1 4.2 4 8.7-10.5ZM12.4 1.1 11.3.2 4 9.1 1.2 6.4l-1 1L4.1 11l8.3-9.9Z" />
      : <path fill="currentColor" d="M13.4 1.1 12.3.2 5.1 9.1 1.9 6.1l-1 1 4.3 4L13.4 1.1Z" />}
  </svg>
);
