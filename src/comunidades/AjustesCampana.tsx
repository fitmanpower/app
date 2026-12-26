"use client";
// Ajustes de cada campaña: cómo son sus grupos (nombre, descripción, foto, quién escribe y quién edita la info),
// cuándo se considera lleno un grupo, cuántos se crean y si se crean solos al llenarse.
// También las variables de texto de la campaña ({{enlace_clase_1}}, {{fecha_clase_1}}…) para mensajes, nombres y descripciones.
import { useEffect, useState } from "react";
import { VarsCampana } from "./VarsCampana";
import { MetaCampana } from "./MetaCampana";
import { useMarketing } from "@/marketing/Contexto";
import {
  cambioMasivo, cfgGrupo, claveDe, crearGrupos, heredada, guardarCampana, leerTodosNumeros, reponerGrupos, subirArchivo, topeDe, varsCampana,
  type Campana, type CfgGrupo, type NumeroTodo,
} from "./datos";
import { Modal, type Datos } from "./VistaComunidades";

export function AjustesCampana({ d, c }: { d: Datos; c: Campana }) {
  const { sesion, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const inicial = cfgGrupo(c);
  const [cfg, setCfg] = useState<CfgGrupo>({ nombre: `{{campana}} {n}`, cerrar: true, bloquear: true, auto_crear: true, reserva: 2, cantidad: 1, emisores: [], ...inicial });
  const [nums, setNums] = useState<NumeroTodo[]>([]);
  useEffect(() => { leerTodosNumeros(eid).then((n) => setNums(n.filter((x) => x.modo === "evo")), () => {}); }, [eid]);
  const creador = cfg.creador || c.numero || "";
  const [tope, setTope] = useState(topeDe(c, d.ajustes));
  const [foto, setFoto] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const gs = d.grupos.filter((g) => g.campana_id === c.id && !g.fuera);
  const abiertos = gs.filter((g) => g.invitacion && g.miembros < tope).length;
  const set = (x: Partial<CfgGrupo>) => setCfg({ ...cfg, ...x });
  const editor = d.editor;

  const guardar = async () => {
    setOcupado("guardar");
    try {
      const ruta = foto ? await subirArchivo(eid, foto, foto.name) : cfg.foto ?? null;
      const nuevo: CfgGrupo = { ...cfg, foto: ruta, reserva: Math.min(10, Math.max(0, Number(cfg.reserva) || 0)), cantidad: Math.min(10, Math.max(1, Number(cfg.cantidad) || 1)),
        creador: cfg.creador || null, emisores: (cfg.emisores ?? []).filter((x) => x !== (cfg.creador || c.numero)),
        // Los administradores extra (auto.grupo.admins) se conservan tal cual al guardar.
        ...(cfg.admins ? { admins: cfg.admins } : {}) };
      await guardarCampana({ id: c.id, empresa_id: eid, tope: Math.min(1024, Math.max(10, Number(tope) || 850)), auto: { ...c.auto, grupo: nuevo } });
      setCfg(nuevo); setFoto(null);
      // Lo que ha cambiado (nombre, descripción, foto, quién escribe o edita) se pone también en todos los grupos que ya tiene la campaña.
      const antes = cfgGrupo(c), cambios: Parameters<typeof cambioMasivo>[2] = {};
      if ((nuevo.nombre ?? "").trim() && (nuevo.nombre ?? "") !== (antes.nombre ?? "{{campana}} {n}")) cambios.nombre = nuevo.nombre;
      if ((nuevo.descripcion ?? "") !== (antes.descripcion ?? "")) cambios.descripcion = nuevo.descripcion ?? "";
      if (foto && ruta) cambios.foto = ruta;
      if ((nuevo.cerrar !== false) !== (antes.cerrar !== false)) cambios.cerrar = nuevo.cerrar !== false;
      if ((nuevo.bloquear !== false) !== (antes.bloquear !== false)) cambios.bloquear = nuevo.bloquear !== false;
      if (Object.keys(cambios).length && gs.length) {
        setOcupado("aplicar:0");
        const r = await cambioMasivo(eid, gs.map((x) => x.id), cambios, (n) => setOcupado(`aplicar:${n}`));
        const mal = r.filter((x) => !x.ok);
        aviso(mal.length ? `Guardado. ${r.length - mal.length} grupos cambiados; ${mal.length} con error: ${mal[0].error}` : `Guardado y cambiado en los ${r.length} grupos`);
      } else aviso("Ajustes guardados");
      await d.recargar();
      return nuevo;
    } catch (e) { aviso((e as Error).message); return null; }
    finally { setOcupado(null); }
  };
  const guardarYReponer = async () => {
    const g = await guardar();
    if (!g?.auto_crear) return;
    if (gs.filter((x) => x.invitacion && x.miembros < tope).length >= 1 + (g.reserva ?? 0)) return;
    setOcupado("reponer");
    try { const r = await reponerGrupos(eid, c.id); if (r.length) aviso(`${r.length} grupos creados`); await d.recargar(); }
    catch (e) { aviso((e as Error).message); }
    setOcupado(null);
  };
  const aplicar = async () => {
    if (!gs.length) return;
    if (!confirm(`¿Poner la descripción, la foto y los permisos a los ${gs.length} grupos que ya tiene la campaña? Va con pausas para no bloquear el número.`)) return;
    const g = await guardar();
    if (!g) return;
    setOcupado("aplicar");
    try {
      const r = await cambioMasivo(eid, gs.map((x) => x.id), { descripcion: g.descripcion ?? "", foto: g.foto ?? undefined, cerrar: g.cerrar !== false, bloquear: g.bloquear !== false },
        (n) => setOcupado(`aplicar:${n}`));
      const mal = r.filter((x) => !x.ok);
      aviso(mal.length ? `${r.length - mal.length} grupos cambiados; ${mal.length} con error: ${mal[0].error}` : `${r.length} grupos cambiados`);
      await d.recargar();
    } catch (e) { aviso((e as Error).message); }
    setOcupado(null);
  };
  const crearAhora = async () => {
    const g = await guardar();
    if (!g) return;
    setOcupado("crear");
    try {
      const r = await crearGrupos(eid, c.id, "", g.descripcion ?? "", g.cantidad ?? 1);
      aviso(`${r.length} grupos creados`);
      await d.recargar();
    } catch (e) { aviso((e as Error).message); }
    setOcupado(null);
  };

  return (
    <section className="com-ajustes">
      <div className="sis-sec">
        <h3>👥 Grupos de esta campaña</h3>
        <p className="sis-mut">Así se crean los grupos nuevos de la campaña (a mano, al llenarse o desde la secuencia). Al guardar, lo que cambies aquí se cambia también en todos los grupos que ya tiene (con pausas; no cierres la pantalla hasta que acabe).</p>
        <VarsCampana d={d} c={c}>
        <div className="sis-ed">
          <label>Nombre de cada grupo
            <input type="text" value={cfg.nombre ?? ""} disabled={!editor} onChange={(e) => set({ nombre: e.target.value })} placeholder="{{campana}} {n}" />
            <small className="sis-mut">{"{n}"} = número del grupo (1, 2, 3…). Puedes usar variables.</small>
          </label>
          <label>Descripción<textarea rows={4} value={cfg.descripcion ?? ""} disabled={!editor} onChange={(e) => set({ descripcion: e.target.value })} placeholder="Bienvenido al grupo del webinar. La clase 1 es el {{fecha_clase_1}} a las {{hora_clase_1}}…" /></label>
          <label>Foto
            <input type="file" accept="image/*" disabled={!editor} onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
            {(cfg.foto || foto) && <small>{foto ? `Nueva: ${foto.name}` : "✓ Hay una foto puesta"} {editor && <button type="button" className="btn mini ghost" onClick={() => { setFoto(null); set({ foto: null }); }}>Quitar</button>}</small>}
          </label>
          <label>¿Quién puede escribir?
            <select value={cfg.cerrar === false ? "todos" : "admins"} disabled={!editor} onChange={(e) => set({ cerrar: e.target.value === "admins" })}>
              <option value="admins">Solo los administradores (grupo de avisos)</option><option value="todos">Todos los miembros</option>
            </select>
          </label>
          <label>¿Quién puede cambiar nombre, foto y descripción?
            <select value={cfg.bloquear === false ? "todos" : "admins"} disabled={!editor} onChange={(e) => set({ bloquear: e.target.value === "admins" })}>
              <option value="admins">Solo los administradores</option><option value="todos">Todos los miembros</option>
            </select>
          </label>
        </div>
        </VarsCampana>
      </div>

      <div className="sis-sec">
        <h3>📈 Cuándo está lleno y grupos de reserva</h3>
        <div className="sis-ed">
          <label>Un grupo está lleno a los
            <span className="com-fila"><input type="number" min={10} max={1024} value={tope} disabled={!editor} onChange={(e) => setTope(Number(e.target.value))} style={{ width: 110 }} /> miembros</span>
            <small className="sis-mut">Al llegar, el enlace de la campaña manda a la gente al siguiente grupo. WhatsApp admite hasta 1.024.</small>
          </label>
          <label className="com-check"><input type="checkbox" checked={!!cfg.auto_crear} disabled={!editor} onChange={(e) => set({ auto_crear: e.target.checked })} /> Tener siempre grupos de reserva (se crean solos)</label>
          {cfg.auto_crear && (
            <label>Grupos de reserva, además del que se está llenando
              <input type="number" min={0} max={10} value={cfg.reserva ?? 2} disabled={!editor} onChange={(e) => set({ reserva: Number(e.target.value) })} style={{ width: 110 }} />
              <small className="sis-mut">Al guardar se crean ya los que falten ({abiertos} con hueco ahora). Cuando uno se llena, se crea otro para que siempre haya {1 + (Number(cfg.reserva) || 0)} con hueco.</small>
            </label>
          )}
          <label>Grupos que se crean al pulsar «Crear ahora»
            <input type="number" min={1} max={10} value={cfg.cantidad ?? 1} disabled={!editor} onChange={(e) => set({ cantidad: Number(e.target.value) })} style={{ width: 110 }} />
          </label>
        </div>
      </div>

      <div className="sis-sec">
        <h3>🔗 Enlace de la campaña</h3>
        <label className="com-check">
          <input type="checkbox" disabled={!editor} checked={c.deep_linking_enabled !== false} onChange={async (e) => {
            try { await guardarCampana({ id: c.id, empresa_id: eid, deep_linking_enabled: e.target.checked }); await d.recargar(); aviso(e.target.checked ? "El enlace abrirá WhatsApp directamente" : "El enlace irá a la web de WhatsApp"); }
            catch (er) { aviso((er as Error).message); }
          }} /> Abrir la app de WhatsApp directamente en el móvil (deep link)
        </label>
        <small className="sis-mut">Recomendado: desde Instagram, Facebook o TikTok entra más gente porque se salta la página web de WhatsApp. En el ordenador siempre va a la web.</small>
      </div>

      <MetaCampana d={d} c={c} />

      <div className="sis-sec">
        <h3>📱 Números</h3>
        {!nums.length ? <p className="sis-mut">Conecta números por QR en Configuración › Conexiones › WhatsApp.</p> : (
          <div className="sis-ed">
            <label>Número que crea los grupos
              <select value={creador} disabled={!editor} onChange={(e) => set({ creador: e.target.value || null, emisores: (cfg.emisores ?? []).filter((x) => x !== e.target.value) })}>
                {!creador && <option value="">El principal</option>}
                {nums.map((n) => <option key={n.numero} value={n.numero}>{n.nombre}</option>)}
              </select>
              <small className="sis-mut">Queda de administrador de todos los grupos. Lo ideal es que no mande mensajes: así, si a un número de envío lo bloquean, no pierdes los grupos.</small>
            </label>
            <div>
              <b className="com-lbl">Números que mandan los mensajes</b>
              {nums.filter((n) => n.numero !== creador).map((n) => (
                <label key={n.numero} className="com-check"><input type="checkbox" disabled={!editor} checked={(cfg.emisores ?? []).includes(n.numero)}
                  onChange={(e) => set({ emisores: e.target.checked ? [...(cfg.emisores ?? []), n.numero] : (cfg.emisores ?? []).filter((x) => x !== n.numero) })} /> {n.nombre}</label>
              ))}
              {nums.length < 2 && <p className="sis-mut">Solo tienes un número: crea y manda el mismo. Conecta otro para separarlos.</p>}
              <small className="sis-mut">Al crear cada grupo se mete a uno de estos como administrador (por turnos si hay varios) y será el que mande. Si no eliges ninguno, manda el que crea. En la pestaña Grupos puedes cambiar el que manda en cada grupo.</small>
            </div>
            {(cfg.admins ?? []).length > 0 && (
              <p className="sis-mut">👑 Administradores extra en cada grupo nuevo (no mandan mensajes): {(cfg.admins ?? []).map((x) => nums.find((n) => n.numero === x)?.nombre ?? x).join(", ")}.</p>
            )}
          </div>
        )}
      </div>

      {editor && (
        <div className="com-fila">
          <button type="button" className="btn primary" disabled={!!ocupado} onClick={guardarYReponer}>{ocupado === "guardar" ? "Guardando…" : ocupado?.startsWith("aplicar") ? `Cambiando los grupos… ${ocupado.split(":")[1] ?? 0}/${gs.length}` : ocupado === "reponer" ? "Creando grupos de reserva (con pausas)…" : "Guardar ajustes"}</button>
          <button type="button" className="btn" disabled={!!ocupado} onClick={crearAhora}>{ocupado === "crear" ? "Creando (con pausas)…" : `Crear ${cfg.cantidad ?? 1} grupo${(cfg.cantidad ?? 1) > 1 ? "s" : ""} ahora`}</button>
          <button type="button" className="btn" disabled={!!ocupado || !gs.length} onClick={aplicar} title="Pone la descripción, la foto y los permisos de arriba a los grupos que ya tiene la campaña">
            {ocupado?.startsWith("aplicar") ? `Aplicando… ${ocupado.split(":")[1] ?? 0}/${gs.length}` : `Volver a aplicar todo a los ${gs.length} grupos`}</button>
        </div>
      )}

      <VariablesCampana d={d} c={c} />
    </section>
  );
}

/** Variables de texto de la campaña: las automáticas (nombre y fechas clave escritas) y las propias (enlaces de las clases…). */
export function VariablesCampana({ d, c }: { d: Datos; c: Campana }) {
  const { sesion, aviso } = useMarketing();
  const [ed, setEd] = useState(false);
  const vs = varsCampana(c);
  const copiar = (k: string) => navigator.clipboard.writeText(`{{${k}}}`).then(() => aviso(`{{${k}}} copiado`), () => aviso(`{{${k}}}`));
  return (
    <div className="sis-sec">
      <div className="com-fila"><h3>🔤 Variables de texto</h3><span className="sp" />
        {d.editor && <button type="button" className="btn mini" onClick={() => setEd(true)}>{Object.keys(c.variables ?? {}).some((k) => !heredada(c, k)) ? "Editar variables" : "+ Añadir variables"}</button>}</div>
      <p className="sis-mut">Escríbelas entre dobles llaves en mensajes, nombres y descripciones, y se cambian solas por su valor. Al duplicar la campaña se copian; cambia los enlaces en la nueva y todos sus mensajes quedan al día. Pulsa una para copiarla.</p>
      {c.edicion_id && <p className="sis-mut">🔁 Las marcadas vienen del lanzamiento del embudo y se cambian allí. Si aquí pones otro valor con el mismo nombre, en esta campaña manda el tuyo.</p>}
      <div className="com-vars">
        {vs.map((v) => (
          <button key={v.k} type="button" className={"com-var" + (v.auto ? " auto" : "")} onClick={() => copiar(v.k)} title={v.embudo ? "Del lanzamiento del embudo" : v.auto ? "Automática (sale del nombre o de las fechas clave)" : "Propia de esta campaña"}>
            <code>{v.embudo ? "🔁 " : ""}{`{{${v.k}}}`}</code><span>{v.v || <i>vacía</i>}</span>
          </button>
        ))}
      </div>
      {ed && <EditorVariables c={c} onCerrar={() => setEd(false)} onGuardar={async (variables) => {
        try { await guardarCampana({ id: c.id, empresa_id: sesion.empresaId, variables }); await d.recargar(); setEd(false); aviso("Variables guardadas"); }
        catch (e) { aviso((e as Error).message); }
      }} />}
    </div>
  );
}

function EditorVariables({ c, onCerrar, onGuardar }: { c: Campana; onCerrar: () => void; onGuardar: (v: Record<string, string>) => Promise<void> }) {
  const [filas, setFilas] = useState<{ k: string; v: string }[]>(() => {
    const f = Object.entries(c.variables ?? {}).filter(([k]) => !heredada(c, k)).map(([k, v]) => ({ k, v: String(v) }));
    return f.length ? f : [{ k: c.edicion_id ? "" : "enlace_clase_1", v: "" }];
  });
  const reservadas = new Set(c.edicion_id ? ["campana"] : varsCampana({ ...c, variables: {} }).map((x) => x.k));
  return (
    <Modal titulo="Variables de texto" onCerrar={onCerrar}>
      <div className="sis-ed">
        {filas.map((f, i) => (
          <div key={i} className="com-fila">
            <input value={f.k} onChange={(e) => setFilas(filas.map((x, j) => j === i ? { ...x, k: e.target.value } : x))} placeholder="enlace_clase_1" style={{ width: 170 }} aria-label="Nombre" />
            <input value={f.v} onChange={(e) => setFilas(filas.map((x, j) => j === i ? { ...x, v: e.target.value } : x))} placeholder="https://… o el texto que quieras" style={{ flex: 1 }} aria-label="Valor" />
            <button type="button" className="btn mini ghost" aria-label="Quitar variable" onClick={() => setFilas(filas.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <button type="button" className="btn mini" onClick={() => setFilas([...filas, { k: "", v: "" }])}>+ Variable</button>
        <small className="sis-mut">Ejemplos: enlace_clase_1, enlace_clase_2, enlace_compra, precio, fechas_texto. Ya existen solas {"{{campana}}"} y, por cada fecha clave, {"{{fecha_…}}"} y {"{{hora_…}}"}.</small>
        <div className="com-fila"><span className="sp" /><button type="button" className="btn primary" onClick={() => {
          const out: Record<string, string> = {};
          for (const f of filas) {
            const k = claveDe(f.k);
            if (!f.k.trim() || !k) continue;
            if (reservadas.has(k)) { alert(`«${k}» ya es una variable automática; ponle otro nombre.`); return; }
            out[k] = f.v;
          }
          // Las del embudo se quedan como estaban, salvo las que aquí tienen un valor propio.
          void onGuardar({ ...Object.fromEntries(Object.entries(c.vars_embudo ?? {})), ...out });
        }}>Guardar</button></div>
      </div>
    </Modal>
  );
}
