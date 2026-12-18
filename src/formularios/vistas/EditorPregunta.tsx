"use client";
// Editor de una pregunta: contenido, lógica (mostrar/ocultar y saltos) y puntuación (por opción, por regla y manual).
import { useState } from "react";
import {
  CON_ADJUNTO, CON_COMENTARIO, CON_OPCIONES, esPantalla, nid, nombreTipo, TIPOS, nuevaPregunta,
  type Contenido, type Efecto, type Opcion, type Pregunta, type Regla, type Salto, type TipoPregunta,
} from "../motor";
import { EditorGrupo } from "./EditorGrupo";
import { EditorRico } from "./EditorRico";

type Props = { p: Pregunta; c: Contenido; onCambio: (p: Pregunta) => void };
const EFECTOS: { k: Efecto; t: string }[] = [
  { k: "nada", t: "No afecta" }, { k: "sumar", t: "Suma puntos" }, { k: "restar", t: "Resta puntos" }, { k: "eliminar", t: "Elimina (no cualifica)" }, { k: "setteo", t: "Requiere setteo" },
];

export function EditorPregunta({ p, c, onCambio }: Props) {
  const [pest, setPest] = useState<"contenido" | "logica" | "puntos">("contenido");
  const pantalla = esPantalla(p);
  const set = (x: Partial<Pregunta>) => onCambio({ ...p, ...x });
  const cfg = (x: Partial<NonNullable<Pregunta["cfg"]>>) => onCambio({ ...p, cfg: { ...p.cfg, ...x } });
  const nSaltos = p.saltos?.length ?? 0, nPuntos = (p.opciones ?? []).filter((o) => o.efecto && o.efecto !== "nada").length + (p.reglas?.length ?? 0) + (p.cfg?.manual ? 1 : 0);

  return (
    <div className="frm-ed">
      <div className="frm-pest" role="tablist">
        <button type="button" role="tab" aria-selected={pest === "contenido"} onClick={() => setPest("contenido")}>Pregunta</button>
        <button type="button" role="tab" aria-selected={pest === "logica"} onClick={() => setPest("logica")}>Lógica{(p.mostrarSi || nSaltos) ? " •" : ""}</button>
        {!pantalla && <button type="button" role="tab" aria-selected={pest === "puntos"} onClick={() => setPest("puntos")}>Puntuación{nPuntos ? ` (${nPuntos})` : ""}</button>}
      </div>
      {pest === "contenido" && <Contenido_ p={p} set={set} cfg={cfg} onCambio={onCambio} />}
      {pest === "logica" && <Logica p={p} c={c} set={set} />}
      {pest === "puntos" && !pantalla && <Puntos p={p} c={c} set={set} cfg={cfg} />}
    </div>
  );
}

function Contenido_({ p, set, cfg, onCambio }: { p: Pregunta; set: (x: Partial<Pregunta>) => void; cfg: (x: Partial<NonNullable<Pregunta["cfg"]>>) => void; onCambio: (p: Pregunta) => void }) {
  const k = p.cfg ?? {};
  const cambiarTipo = (t: TipoPregunta) => {
    const base = nuevaPregunta(t);
    // Se conserva lo que tiene sentido: id, textos, lógica y opciones si el nuevo tipo las usa.
    onCambio({ ...base, id: p.id, titulo: p.titulo, ayuda: p.ayuda, mostrarSi: p.mostrarSi, saltos: p.saltos,
      opciones: base.opciones && p.opciones?.length && t !== "sino" ? p.opciones : base.opciones, obligatoria: esPantalla(base) ? false : p.obligatoria });
  };
  return (
    <div className="frm-campos">
      <label>Tipo
        <select value={p.tipo} onChange={(e) => cambiarTipo(e.target.value as TipoPregunta)}>
          {[...new Set(TIPOS.map((t) => t.g))].map((g) => <optgroup key={g} label={g}>{TIPOS.filter((t) => t.g === g).map((t) => <option key={t.k} value={t.k}>{t.ico} {t.t}</option>)}</optgroup>)}
        </select>
      </label>
      <label>{esPantalla(p) ? "Título" : "Pregunta"}<textarea rows={2} value={p.titulo} onChange={(e) => set({ titulo: e.target.value })} placeholder="Escribe la pregunta…" /></label>
      <div className="frm-ricolbl">{esPantalla(p) ? "Texto" : "Texto de ayuda"} <small>(opcional)</small><EditorRico key={p.id + ":ayuda"} filas={esPantalla(p) ? 4 : 2} value={p.ayuda ?? ""} onChange={(v) => set({ ayuda: v || undefined })} /></div>
      {!esPantalla(p) && <label className="frm-check"><input type="checkbox" checked={!!p.obligatoria} onChange={(e) => set({ obligatoria: e.target.checked })} /> Obligatoria</label>}

      {(p.tipo === "corta" || p.tipo === "email" || p.tipo === "telefono") && (
        <label>Es un dato de contacto
          <select value={k.campo ?? ""} onChange={(e) => cfg({ campo: (e.target.value || undefined) as "nombre" | "email" | "telefono" | undefined })}>
            <option value="">No</option><option value="nombre">Nombre</option><option value="email">Email</option><option value="telefono">Teléfono</option>
          </select><small>Sale en la lista de respuestas y en la búsqueda.</small></label>
      )}
      {["corta", "larga", "numero", "email", "telefono", "url"].includes(p.tipo) && <label>Texto de ejemplo<input type="text" value={k.placeholder ?? ""} onChange={(e) => cfg({ placeholder: e.target.value })} /></label>}
      {CON_COMENTARIO.includes(p.tipo) && (
        <label className="frm-check"><input type="checkbox" checked={!!k.comentario} onChange={(e) => cfg({ comentario: e.target.checked ? true : undefined })} /> Caja de comentario opcional en la misma pantalla</label>
      )}
      {CON_COMENTARIO.includes(p.tipo) && !!k.comentario && (
        <label>Texto encima del comentario<input type="text" value={typeof k.comentario === "string" ? k.comentario : ""} onChange={(e) => cfg({ comentario: e.target.value || true })} placeholder="Comentario (opcional)" /></label>
      )}
      {CON_ADJUNTO.includes(p.tipo) && (
        <label className="frm-check"><input type="checkbox" checked={!!k.adjunto} onChange={(e) => cfg({ adjunto: e.target.checked || undefined })} /> Dejar adjuntar un archivo en la misma pantalla <small>(el archivo también vale como respuesta)</small></label>
      )}
      {(p.tipo === "bienvenida" || p.tipo === "info") && <label>Texto del botón<input type="text" value={k.boton ?? ""} onChange={(e) => cfg({ boton: e.target.value })} placeholder={p.tipo === "bienvenida" ? "Empezar" : "Continuar"} /></label>}
      <label>Imagen arriba <small>(URL, opcional)</small><input type="url" value={k.imagen ?? ""} onChange={(e) => cfg({ imagen: e.target.value })} placeholder="https://…" /></label>

      {p.tipo === "numero" && <div className="frm-fila"><label>Mínimo<input type="number" value={k.min ?? ""} onChange={(e) => cfg({ min: e.target.value === "" ? undefined : Number(e.target.value) })} /></label><label>Máximo<input type="number" value={k.max ?? ""} onChange={(e) => cfg({ max: e.target.value === "" ? undefined : Number(e.target.value) })} /></label></div>}
      {(p.tipo === "escala" || p.tipo === "opinion") && (
        <>
          <div className="frm-fila">
            <label>Desde<input type="number" value={k.min ?? (p.tipo === "opinion" ? 0 : 1)} onChange={(e) => cfg({ min: Number(e.target.value) })} /></label>
            <label>Hasta<input type="number" value={k.max ?? (p.tipo === "opinion" ? 10 : 5)} onChange={(e) => cfg({ max: Math.min(Number(e.target.value), (k.min ?? 0) + 20) })} /></label>
            {p.tipo === "escala" && <label>Estilo<select value={k.estilo ?? "numeros"} onChange={(e) => cfg({ estilo: e.target.value as "numeros" | "estrellas" })}><option value="numeros">Números</option><option value="estrellas">Estrellas</option></select></label>}
          </div>
          <div className="frm-fila"><label>Etiqueta izquierda<input type="text" value={k.etqMin ?? ""} onChange={(e) => cfg({ etqMin: e.target.value })} /></label><label>Etiqueta derecha<input type="text" value={k.etqMax ?? ""} onChange={(e) => cfg({ etqMax: e.target.value })} /></label></div>
        </>
      )}
      {p.tipo === "multiple" && <label>Máximo de opciones <small>(vacío = sin límite)</small><input type="number" min={1} value={k.maxSel ?? ""} onChange={(e) => cfg({ maxSel: e.target.value === "" ? undefined : Number(e.target.value) })} /></label>}
      {p.tipo === "medios" && <label className="frm-check"><input type="checkbox" checked={!!k.multiple} onChange={(e) => cfg({ multiple: e.target.checked })} /> Puede elegir varias</label>}
      {(p.tipo === "video" || p.tipo === "audio") && <label>Duración máxima (segundos)<input type="number" min={10} max={600} value={k.segundos ?? 120} onChange={(e) => cfg({ segundos: Number(e.target.value) })} /><small>Si el navegador no deja grabar, la persona puede subir un archivo.</small></label>}
      {p.tipo === "archivo" && <div className="frm-fila"><label>Tipos de archivo<input type="text" value={k.aceptar ?? ""} onChange={(e) => cfg({ aceptar: e.target.value })} placeholder="Ej.: image/*,application/pdf" /></label><label>Máximo (MB)<input type="number" min={1} max={50} value={k.mb ?? 50} onChange={(e) => cfg({ mb: Number(e.target.value) })} /></label></div>}

      {p.tipo === "roleplay" && (
        <div className="frm-rp">
          <div className="frm-ricolbl">Lo que lee la persona antes de empezar<EditorRico key={p.id + ":instr"} value={k.instrucciones ?? ""} onChange={(v) => cfg({ instrucciones: v })} /></div>
          <label>Guion del lead (lo que la IA tiene que interpretar)
            <textarea rows={9} value={k.guion ?? ""} onChange={(e) => cfg({ guion: e.target.value })} placeholder="Quién es, qué le pasa, de dónde viene, qué objeciones saca, cómo se comporta…" />
            <small>No lo ve la persona que responde. Si lo dejas vacío, se usa un lead de prueba con diabetes tipo 2.</small></label>
          <label>Primer mensaje del lead <small>(vacío = lo escribe la IA)</small><input type="text" value={k.primerMensaje ?? ""} onChange={(e) => cfg({ primerMensaje: e.target.value })} /></label>
          <div className="frm-fila">
            <label>Intentos máximos<input type="number" min={1} max={10} value={k.intentos ?? 2} onChange={(e) => cfg({ intentos: Math.max(1, Number(e.target.value)) })} /></label>
            <label>Mensajes por intento<input type="number" min={2} max={60} value={k.turnos ?? 20} onChange={(e) => cfg({ turnos: Number(e.target.value) })} /></label>
            <label>Espera antes de contestar <small>(segundos)</small><input type="number" min={0} max={60} value={k.espera ?? 8} onChange={(e) => cfg({ espera: Math.max(0, Math.min(60, Number(e.target.value))) })} /></label>
          </div>
        </div>
      )}

      {(CON_OPCIONES.includes(p.tipo)) && <Opciones p={p} set={set} />}
    </div>
  );
}

function Opciones({ p, set }: { p: Pregunta; set: (x: Partial<Pregunta>) => void }) {
  const ops = p.opciones ?? [];
  const cambiar = (i: number, x: Partial<Opcion>) => set({ opciones: ops.map((o, j) => (j === i ? { ...o, ...x } : o)) });
  const mover = (i: number, d: number) => { const a = [...ops]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set({ opciones: a }); };
  return (
    <div className="frm-ops">
      <span className="frm-lbl">Opciones</span>
      {ops.map((o, i) => (
        <div key={o.id} className="frm-op">
          <span className="frm-letra">{String.fromCharCode(65 + i)}</span>
          <div className="frm-op-c">
            <input type="text" value={o.t} onChange={(e) => cambiar(i, { t: e.target.value })} placeholder={`Opción ${i + 1}`} />
            {p.tipo === "medios" && (
              <div className="frm-fila">
                <select value={o.media?.tipo ?? "imagen"} onChange={(e) => cambiar(i, { media: { tipo: e.target.value as "imagen" | "video", url: o.media?.url ?? "" } })}><option value="imagen">Imagen</option><option value="video">Vídeo</option></select>
                <input type="url" value={o.media?.url ?? ""} onChange={(e) => cambiar(i, { media: { tipo: o.media?.tipo ?? "imagen", url: e.target.value } })} placeholder="URL de la imagen o del vídeo" />
              </div>
            )}
          </div>
          <button type="button" className="frm-x" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir">↑</button>
          <button type="button" className="frm-x" onClick={() => mover(i, 1)} disabled={i === ops.length - 1} aria-label="Bajar">↓</button>
          <button type="button" className="frm-x" onClick={() => set({ opciones: ops.filter((_, j) => j !== i) })} disabled={ops.length <= 1} aria-label="Quitar">×</button>
        </div>
      ))}
      <button type="button" className="btn mini" onClick={() => set({ opciones: [...ops, { id: nid("o"), t: "", ...(p.tipo === "medios" ? { media: { tipo: "imagen" as const, url: "" } } : {}) }] })}>+ Añadir opción</button>
    </div>
  );
}

function Logica({ p, c, set }: { p: Pregunta; c: Contenido; set: (x: Partial<Pregunta>) => void }) {
  const idx = c.preguntas.findIndex((q) => q.id === p.id);
  const despues = c.preguntas.slice(idx + 1);
  const saltos = p.saltos ?? [];
  const cambiar = (i: number, x: Partial<Salto>) => set({ saltos: saltos.map((s, j) => (j === i ? { ...s, ...x } : s)) });
  return (
    <div className="frm-campos">
      <section className="frm-bloque">
        <h3>Mostrar esta pantalla</h3>
        <p className="frm-mut">Si pones condiciones, solo la verá quien las cumpla. Si no, la ve todo el mundo.</p>
        <EditorGrupo g={p.mostrarSi} c={c} hasta={p.id} onCambio={(g) => set({ mostrarSi: g })} vacio="Siempre se muestra." />
      </section>
      <section className="frm-bloque">
        <h3>Después de esta pantalla</h3>
        <p className="frm-mut">Por defecto pasa a la siguiente. Aquí puedes saltar a otra pregunta, terminar o ir a una pantalla final concreta. Manda la primera regla que se cumpla.</p>
        {saltos.map((s, i) => (
          <div key={s.id} className="frm-salto">
            <EditorGrupo g={s.si} c={c} hasta={p.id} incluirPropia onCambio={(g) => cambiar(i, { si: g ?? { modo: "todas", c: [] } })} vacio="Siempre (sin condición)" />
            <div className="frm-fila">
              <span className="frm-cond-y">ir a</span>
              <select value={s.ir} onChange={(e) => cambiar(i, { ir: e.target.value })}>
                {despues.map((q, j) => <option key={q.id} value={q.id}>{idx + j + 2}. {(q.titulo || nombreTipo(q.tipo)).slice(0, 60)}</option>)}
                <option value="fin">Terminar el formulario</option>
                {c.finales.map((f) => <option key={f.id} value={`fin:${f.id}`}>Terminar en «{f.titulo.slice(0, 40)}»</option>)}
              </select>
              <button type="button" className="frm-x" onClick={() => set({ saltos: saltos.filter((_, j) => j !== i) })} aria-label="Quitar">×</button>
            </div>
          </div>
        ))}
        <button type="button" className="btn mini" onClick={() => set({ saltos: [...saltos, { id: nid("s"), si: { modo: "todas", c: [] }, ir: despues[0]?.id ?? "fin" }] })}>+ Añadir salto</button>
      </section>
    </div>
  );
}

function Puntos({ p, c, set, cfg }: { p: Pregunta; c: Contenido; set: (x: Partial<Pregunta>) => void; cfg: (x: Partial<NonNullable<Pregunta["cfg"]>>) => void }) {
  const ops = p.opciones ?? [];
  const dims = c.ajustes?.dims ?? [];
  const reglas = p.reglas ?? [];
  const [abierta, setAbierta] = useState<string | null>(null);
  const cambiar = (i: number, x: Partial<Opcion>) => set({ opciones: ops.map((o, j) => (j === i ? { ...o, ...x } : o)) });
  const cambiarR = (i: number, x: Partial<Regla>) => set({ reglas: reglas.map((r, j) => (j === i ? { ...r, ...x } : r)) });
  return (
    <div className="frm-campos">
      {ops.length > 0 && p.tipo !== "ordenar" && (
        <section className="frm-bloque">
          <h3>Por respuesta</h3>
          {ops.map((o, i) => (
            <div key={o.id} className="frm-pt">
              <div className="frm-fila">
                <span className="frm-pt-t">{o.t || `Opción ${i + 1}`}</span>
                <select value={o.efecto ?? "nada"} onChange={(e) => cambiar(i, { efecto: e.target.value as Efecto, puntos: e.target.value === "sumar" || e.target.value === "restar" ? o.puntos || 1 : 0 })}>
                  {EFECTOS.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}
                </select>
                {(o.efecto === "sumar" || o.efecto === "restar") && <input type="number" className="frm-num" min={0} value={o.puntos ?? 0} onChange={(e) => cambiar(i, { puntos: Math.abs(Number(e.target.value)) })} aria-label="Puntos" />}
                {dims.length > 0 && (o.efecto === "sumar" || o.efecto === "restar") && <select value={o.dim ?? ""} onChange={(e) => cambiar(i, { dim: e.target.value || null })}><option value="">Total</option>{dims.map((d) => <option key={d} value={d}>{d}</option>)}</select>}
                {o.efecto && o.efecto !== "nada" && <button type="button" className={"btn mini" + (o.si ? " on" : "")} onClick={() => setAbierta(abierta === o.id ? null : o.id)}>{o.si ? "Solo si… ✓" : "Solo si…"}</button>}
              </div>
              {abierta === o.id && <div className="frm-pt-si"><EditorGrupo g={o.si} c={c} hasta={p.id} onCambio={(g) => cambiar(i, { si: g })} vacio="Siempre que elija esta opción." /></div>}
            </div>
          ))}
        </section>
      )}
      <section className="frm-bloque">
        <h3>Reglas con condiciones</h3>
        <p className="frm-mut">Para números y escalas («si es menor que 3, resta 2») o combinaciones con otras respuestas.</p>
        {reglas.map((r, i) => (
          <div key={r.id} className="frm-salto">
            <EditorGrupo g={r.si} c={c} hasta={p.id} incluirPropia onCambio={(g) => cambiarR(i, { si: g ?? { modo: "todas", c: [] } })} />
            <div className="frm-fila">
              <span className="frm-cond-y">entonces</span>
              <select value={r.efecto} onChange={(e) => cambiarR(i, { efecto: e.target.value as Regla["efecto"] })}>{EFECTOS.filter((x) => x.k !== "nada").map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select>
              {(r.efecto === "sumar" || r.efecto === "restar") && <input type="number" className="frm-num" min={0} value={r.puntos ?? 0} onChange={(e) => cambiarR(i, { puntos: Math.abs(Number(e.target.value)) })} />}
              {dims.length > 0 && (r.efecto === "sumar" || r.efecto === "restar") && <select value={r.dim ?? ""} onChange={(e) => cambiarR(i, { dim: e.target.value || null })}><option value="">Total</option>{dims.map((d) => <option key={d} value={d}>{d}</option>)}</select>}
              <input type="text" value={r.motivo ?? ""} onChange={(e) => cambiarR(i, { motivo: e.target.value })} placeholder="Motivo (sale en el desglose)" />
              <button type="button" className="frm-x" onClick={() => set({ reglas: reglas.filter((_, j) => j !== i) })} aria-label="Quitar">×</button>
            </div>
          </div>
        ))}
        <button type="button" className="btn mini" onClick={() => set({ reglas: [...reglas, { id: nid("r"), si: { modo: "todas", c: [{ p: p.id, op: "respondida" }] }, efecto: "sumar", puntos: 1 }] })}>+ Añadir regla</button>
      </section>
      <section className="frm-bloque">
        <h3>Puntuar a mano en la revisión</h3>
        <label className="frm-check"><input type="checkbox" checked={!!p.cfg?.manual} onChange={(e) => cfg({ manual: e.target.checked ? { max: 10 } : null })} /> Se puntúa después, al revisar la respuesta (vídeo, audio, test con IA, respuesta larga…)</label>
        {p.cfg?.manual && (
          <div className="frm-fila">
            <label>Puntos máximos<input type="number" min={1} value={p.cfg.manual.max} onChange={(e) => cfg({ manual: { ...p.cfg!.manual!, max: Math.max(1, Number(e.target.value)) } })} /></label>
            <label className="crece">Qué valorar <small>(lo ve quien revisa)</small><input type="text" value={p.cfg.manual.criterios ?? ""} onChange={(e) => cfg({ manual: { ...p.cfg!.manual!, criterios: e.target.value } })} /></label>
          </div>
        )}
      </section>
    </div>
  );
}
