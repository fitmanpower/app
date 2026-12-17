// Texto con los enlaces clicables (se abren en otra pestaña). Acepta http(s)://… y www.…
const RE = /((?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:!?)\]])/gi;

export function Enlazado({ texto }: { texto: string }) {
  const trozos = texto.split(RE);
  return (
    <>
      {trozos.map((t, i) => (i % 2 === 1
        ? <a key={i} href={/^https?:/i.test(t) ? t : "https://" + t} target="_blank" rel="noopener noreferrer" className="frm-enlace" onClick={(e) => e.stopPropagation()}>{t}</a>
        : t))}
    </>
  );
}

/** Debajo de una caja de texto: los enlaces que contiene, para abrirlos con un clic. */
export function EnlacesDe({ texto }: { texto: string }) {
  const urls = [...new Set(texto.match(RE) ?? [])];
  if (!urls.length) return null;
  return <span className="frm-enlaces">🔗 {urls.map((u, i) => <span key={u}>{i > 0 && " · "}<Enlazado texto={u} /></span>)}</span>;
}
