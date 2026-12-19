"use client";
// Por dónde sale un email automático: el Gmail conectado o un gestor de envíos (Resend, Brevo, SendGrid, Mailgun, Postmark) de Conexiones.
export const OPCIONES_ENVIO_EMAIL: { k: string; t: string }[] = [
  { k: "", t: "Gmail conectado (si falla, el gestor de envíos)" },
  { k: "gestor", t: "Gestor de envíos conectado (Resend, Brevo…)" },
  { k: "resend", t: "Resend" }, { k: "brevo", t: "Brevo" }, { k: "sendgrid", t: "SendGrid" }, { k: "mailgun", t: "Mailgun" }, { k: "postmark", t: "Postmark" },
];

export function SelectEnvioEmail({ valor, onCambio, editor, titulo = "Enviar el email por" }: { valor?: string | null; onCambio: (v: string | undefined) => void; editor: boolean; titulo?: string }) {
  return (
    <label title="El gestor de envíos se conecta en Configuración › Conexiones. Si el elegido no está conectado o falla, se prueba con el siguiente.">{titulo}
      <select value={valor ?? ""} disabled={!editor} onChange={(e) => onCambio(e.target.value || undefined)}>
        {OPCIONES_ENVIO_EMAIL.map((o) => <option key={o.k} value={o.k}>{o.t}</option>)}
      </select></label>
  );
}
