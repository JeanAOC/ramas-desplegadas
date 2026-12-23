"use client";

import { useEffect, useRef, useState } from "react";
import {
  borrarCapturasDia,
  guardarDetalleRamas,
  prepararDocumento,
  quitarCapturaGuardada,
} from "@/app/(app)/despliegues/documento-acciones";
import { useAvisos } from "@/components/Avisos";
import { reducirImagen } from "@/lib/imagen-cliente";
import {
  CAPTURAS,
  nombreArchivo,
  type CapturaGuardada,
  type DatosDocumento,
  type NombreDocumento,
  type PreparacionDespliegue,
  type TipoRepo,
} from "@/lib/documentos";

// Botón «Generar documento» de un despliegue. Abre un asistente de tres pasos:
//   1) Commits: para cada rama pregunta «¿es este commit?» con lo que encuentra en GitLab;
//   2) Capturas: se suben o se pegan (Ctrl+V) las capturas de cada repositorio;
//   3) Textos: responsable, actividades, forma de instalación… ya llenos con lo configurado.
// Al final descarga el Word, uno por documento (SGDE y/o SGDE ADMIN).

type Textos = {
  actividades: string;
  responsable: string;
  correo: string;
  lider: string;
  responsable_carga: string;
  instalacion: Record<TipoRepo, string>;
  requisitos: string;
  observaciones: string;
};

type Fase = "cargando" | "error" | "listo";

const PASOS = ["Commits", "Capturas", "Textos", "Encargado y cambios"];
const PASO_DETALLE = 3; // índice del paso «Encargado y cambios»
const HASH = /^[0-9a-f]{7,40}$/i;

function Miniatura({ archivo, alQuitar }: { archivo: File; alQuitar: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(archivo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [archivo]);
  return (
    <li className="relative border border-borde-suave bg-white">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={archivo.name} className="h-20 w-32 object-cover object-top" />
      )}
      <button
        type="button"
        onClick={alQuitar}
        aria-label={`Quitar ${archivo.name}`}
        className="boton-peligro boton-chico absolute right-1 top-1 !px-1.5 !py-0.5"
      >
        ✕
      </button>
    </li>
  );
}

// Una zona para las capturas de un tipo: se puede elegir archivos o hacer clic y pegar con Ctrl+V.
function ZonaCapturas({
  etiqueta,
  archivos,
  alCambiar,
  guardadas = [],
  alQuitarGuardada,
}: {
  etiqueta: string;
  archivos: File[];
  alCambiar: (nuevos: File[]) => void;
  guardadas?: CapturaGuardada[]; // ya guardadas de antes: no hay que volver a subirlas
  alQuitarGuardada?: (id: number) => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const agregar = (lista: FileList | File[] | null) => {
    const imagenes = Array.from(lista ?? []).filter((f) => f.type.startsWith("image/"));
    if (imagenes.length) alCambiar([...archivos, ...imagenes].slice(0, 10));
  };
  return (
    <div
      tabIndex={0}
      onPaste={(e) => agregar(e.clipboardData.files)}
      className="mt-2 border border-dashed border-slate p-3 focus:border-charcoal focus:outline-2 focus:outline-charcoal"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold">{etiqueta}</p>
        <button type="button" onClick={() => entrada.current?.click()} className="boton-secundario boton-chico">
          Elegir imágenes
        </button>
      </div>
      <p className="mt-1 text-xs text-suave">O haz clic en este recuadro y pega la captura con Ctrl+V.</p>
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          agregar(e.target.files);
          e.target.value = "";
        }}
      />
      {(archivos.length > 0 || guardadas.length > 0) && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {guardadas.map((g) => (
            <li key={g.id} className="relative border border-borde-suave bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/despliegues/captura?id=${g.id}`} alt="Captura guardada" className="h-20 w-32 object-cover object-top" />
              <span className="absolute bottom-1 left-1 bg-e-prod-bg px-1 text-[10px] font-bold text-e-prod-fg">Guardada</span>
              {alQuitarGuardada && (
                <button
                  type="button"
                  onClick={() => alQuitarGuardada(g.id)}
                  aria-label="Quitar la captura guardada"
                  className="boton-peligro boton-chico absolute right-1 top-1 !px-1.5 !py-0.5"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
          {archivos.map((f, i) => (
            <Miniatura key={`${f.name}-${f.size}-${i}`} archivo={f} alQuitar={() => alCambiar(archivos.filter((_, j) => j !== i))} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function ModalDocumento({
  despliegueIds,
  etiqueta = "Generar documento",
}: {
  despliegueIds: string[]; // normalmente uno; varios si el mismo día tiene más de un despliegue
  etiqueta?: string;
}) {
  const despliegueId = despliegueIds.join("-"); // solo para los identificadores de la ventana
  const { ejecutar, confirmar, navegar } = useAvisos();
  const dialogo = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [fase, setFase] = useState<Fase>("cargando");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [prep, setPrep] = useState<PreparacionDespliegue | null>(null);
  const [activo, setActivo] = useState<NombreDocumento>("SGDE");
  const [paso, setPaso] = useState(0);
  const [commits, setCommits] = useState<Record<string, string>>({}); // ramaId -> hash elegido
  const [manual, setManual] = useState<Record<string, string>>({}); // ramaId -> hash escrito a mano
  const [capturas, setCapturas] = useState<Record<string, File[]>>({}); // `${proyectoId}|${clave}` y `variables|${documento}`
  const [textos, setTextos] = useState<Record<string, Textos>>({});
  const [detalle, setDetalle] = useState<Record<string, { encargados: string; cambios: string }>>({}); // ramaId -> encargado y cambios
  const [guardadas, setGuardadas] = useState<CapturaGuardada[]>([]); // capturas ya guardadas de este día
  const [guardandoDetalle, setGuardandoDetalle] = useState(false);
  const [mensajeDetalle, setMensajeDetalle] = useState("");

  // Abre o cierra el <dialog> nativo.
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  async function abrir() {
    setAbierto(true);
    setAviso("");
    // Si ya se preparó y no hubo error, se reabre tal cual: no se pierden las capturas ni lo escrito.
    // Pero el encargado y los cambios que estén vacíos se vuelven a leer de las ramas, por si se
    // completaron mientras tanto (por ejemplo, desde «Editar»).
    if (prep && fase === "listo") {
      prepararDocumento(despliegueIds)
        .then((r) => {
          const nuevo = r.datos;
          if (!nuevo) return;
          setGuardadas(nuevo.guardadas);
          setDetalle((prev) => {
            const sig = { ...prev };
            nuevo.documentos.forEach((d) =>
              d.repos.forEach((repo) =>
                repo.ramas.forEach((x) => {
                  const antes = sig[x.ramaId];
                  sig[x.ramaId] = {
                    encargados: antes?.encargados.trim() ? antes.encargados : x.encargados,
                    cambios: antes?.cambios.trim() ? antes.cambios : x.motivo,
                  };
                }),
              ),
            );
            return sig;
          });
        })
        .catch(() => {});
      return;
    }
    setFase("cargando");
    try {
      const r = await prepararDocumento(despliegueIds);
      if (r.error || !r.datos) {
        setError(r.error ?? "No se pudo preparar el documento.");
        setFase("error");
        return;
      }
      const d = r.datos;
      if (!d.documentos.length) {
        setPrep(d);
        setError(
          "Ninguna rama de este despliegue pertenece a un documento (SGDE o SGDE ADMIN). " +
            "Revisa que sus proyectos tengan documento y tipo asignados.",
        );
        setFase("error");
        return;
      }
      const iniciales: Record<string, string> = {};
      const det: Record<string, { encargados: string; cambios: string }> = {};
      const t: Record<string, Textos> = {};
      for (const doc of d.documentos) {
        doc.repos.forEach((repo) =>
          repo.ramas.forEach((x) => {
            iniciales[x.ramaId] = x.opciones[0]?.sha ?? "";
            det[x.ramaId] = { encargados: x.encargados, cambios: x.motivo };
          }),
        );
        t[doc.documento] = {
          actividades: doc.actividades.join("\n"),
          responsable: doc.config.responsable,
          correo: doc.config.correo,
          lider: doc.config.lider,
          responsable_carga: doc.config.responsable_carga,
          instalacion: { FrontEnd: doc.config.instalacion_frontend, BackEnd: doc.config.instalacion_backend },
          requisitos: doc.config.requisitos,
          observaciones: doc.config.observaciones,
        };
      }
      setPrep(d);
      setCommits(iniciales);
      setGuardadas(d.guardadas);
      setDetalle(det);
      setTextos(t);
      setActivo(d.documentos[0].documento);
      setPaso(0);
      setFase("listo");
    } catch {
      setError("Ocurrió un problema inesperado. Inténtalo de nuevo.");
      setFase("error");
    }
  }

  const doc = prep?.documentos.find((d) => d.documento === activo);
  const t = textos[activo];

  // Ramas del documento al que le falta el encargado o los cambios realizados: bloquean la generación.
  const faltaDato = (id: string) => !detalle[id]?.encargados.trim() || !detalle[id]?.cambios.trim();
  const ramasConFalta = (doc?.repos.flatMap((r) => r.ramas) ?? []).filter((r) => faltaDato(r.ramaId));
  const cambiarDetalle = (id: string, campo: "encargados" | "cambios", valor: string) =>
    setDetalle((prev) => ({ ...prev, [id]: { ...prev[id], [campo]: valor } }));

  // Lo que ya está completo se guarda en la propia rama: así no se pierde si se recarga la página.
  const detalleCompleto = () =>
    (doc?.repos.flatMap((r) => r.ramas) ?? [])
      .map((r) => ({ ramaId: r.ramaId, encargados: detalle[r.ramaId]?.encargados ?? "", cambios: detalle[r.ramaId]?.cambios ?? "" }))
      .filter((i) => i.encargados.trim() && i.cambios.trim());

  async function quitarGuardada(id: number) {
    const r = await quitarCapturaGuardada(id);
    if (!r.error) setGuardadas((prev) => prev.filter((g) => g.id !== id));
  }

  // Vuelve a leer qué capturas hay guardadas (después de generar, las que se subieron ya quedaron guardadas).
  async function refrescarGuardadas() {
    try {
      const r = await prepararDocumento(despliegueIds);
      if (r.datos) setGuardadas(r.datos.guardadas);
    } catch {
      /* si falla, la lista se actualiza la próxima vez que se abra */
    }
  }

  async function guardarEnRamas() {
    const items = detalleCompleto();
    if (!items.length) {
      setMensajeDetalle("Todavía no hay ninguna rama completa para guardar.");
      return;
    }
    setGuardandoDetalle(true);
    setMensajeDetalle("");
    try {
      const r = await guardarDetalleRamas(items);
      setMensajeDetalle(r.error ?? r.mensaje ?? "Guardado.");
    } catch {
      setMensajeDetalle("No se pudo guardar. Inténtalo de nuevo.");
    } finally {
      setGuardandoDetalle(false);
    }
  }

  const cambiarTexto = (campo: keyof Omit<Textos, "instalacion">, valor: string) =>
    setTextos((prev) => ({ ...prev, [activo]: { ...prev[activo], [campo]: valor } }));
  const cambiarInstalacion = (tipo: TipoRepo, valor: string) =>
    setTextos((prev) => ({
      ...prev,
      [activo]: { ...prev[activo], instalacion: { ...prev[activo].instalacion, [tipo]: valor } },
    }));

  function elegirCommit(ramaId: string, sha: string) {
    setCommits((prev) => ({ ...prev, [ramaId]: sha }));
    setManual((prev) => ({ ...prev, [ramaId]: "" }));
  }
  function escribirCommit(ramaId: string, valor: string) {
    setManual((prev) => ({ ...prev, [ramaId]: valor }));
    if (HASH.test(valor.trim())) setCommits((prev) => ({ ...prev, [ramaId]: valor.trim() }));
  }

  async function generar() {
    if (!prep || !doc || !t) return;
    const sinCommit = doc.repos.flatMap((r) => r.ramas).filter((r) => !HASH.test(commits[r.ramaId] ?? ""));
    if (sinCommit.length) {
      setAviso(`Falta confirmar el commit de: ${sinCommit.map((r) => r.nombre).join(", ")}.`);
      setPaso(0);
      return;
    }
    if (ramasConFalta.length) {
      setAviso(`Falta el encargado o los cambios realizados de: ${ramasConFalta.map((r) => r.nombre).join(", ")}.`);
      setPaso(PASO_DETALLE);
      return;
    }
    setAviso("");

    const datos: DatosDocumento = {
      commits: Object.fromEntries(doc.repos.flatMap((r) => r.ramas).map((r) => [r.ramaId, commits[r.ramaId]])),
      detalle: Object.fromEntries(
        doc.repos.flatMap((r) => r.ramas).map((r) => [r.ramaId, { encargados: detalle[r.ramaId].encargados.trim(), cambios: detalle[r.ramaId].cambios.trim() }]),
      ),
      actividades: t.actividades.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      responsable: t.responsable,
      correo: t.correo,
      lider: t.lider,
      responsable_carga: t.responsable_carga,
      instalacion: t.instalacion,
      requisitos: t.requisitos,
      observaciones: t.observaciones,
    };
    const nombre = nombreArchivo(prep.fecha, doc.documento);

    setAbierto(false); // se cierra el asistente mientras se genera; si falla, se vuelve a abrir
    const ok = await ejecutar({
      cargando: "Generando el documento…",
      exito: "Documento generado",
      fallo: "No se pudo generar el documento",
      sinExito: prep.realizado, // si ya se desplegó, en lugar del éxito se pregunta si se borran las capturas
      accion: async () => {
        // Antes de generar, lo escrito en el paso 4 queda guardado en las ramas.
        const guardado = await guardarDetalleRamas(detalleCompleto());
        if (guardado.error) return { error: guardado.error };

        const fd = new FormData();
        despliegueIds.forEach((id) => fd.append("despliegueId", id));
        fd.append("documento", doc.documento);
        fd.append("datos", JSON.stringify(datos));
        const agregarImagenes = async (campo: string, archivos: File[]) => {
          for (const f of archivos) {
            const { blob } = await reducirImagen(f); // más pequeñas = más rápido y caben en el límite de Vercel
            fd.append(campo, blob, "captura.jpg");
          }
        };
        try {
          for (const repo of doc.repos) {
            for (const c of CAPTURAS) {
              if (c.clave === "artefacto" && !prep.realizado) continue; // el artefacto va después del despliegue
              await agregarImagenes(`captura:${repo.proyectoId}:${c.clave}`, capturas[`${repo.proyectoId}|${c.clave}`] ?? []);
            }
          }
          await agregarImagenes("variables", capturas[`variables|${doc.documento}`] ?? []);
        } catch {
          return { error: "No se pudo procesar alguna de las imágenes. Prueba con otra." };
        }

        const r = await fetch("/api/despliegues/documento", { method: "POST", body: fd });
        if (!r.ok) {
          const j = (await r.json().catch(() => null)) as { error?: string } | null;
          return { error: j?.error ?? "No se pudo generar el documento." };
        }
        const archivo = await r.blob();
        const url = URL.createObjectURL(archivo);
        const a = document.createElement("a");
        a.href = url;
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        return { error: null, mensaje: `Se descargó «${nombre}».` };
      },
    });
    if (!ok) {
      setAbierto(true);
      return;
    }

    // Lo que se subió ya quedó guardado en el servidor: se limpia la lista local para no volver a subirlo.
    setCapturas({});
    void refrescarGuardadas();

    // Ya desplegado: este suele ser el último documento. Se pregunta si se liberan las capturas guardadas.
    if (prep.realizado) {
      const borrar = await confirmar({
        titulo: "Documento descargado",
        mensaje:
          `Se descargó «${nombre}». ¿Ya no necesitas generar este documento otra vez? ` +
          "Si es así, borro las capturas guardadas de este día para no llenar la base de datos. " +
          "Si pulsas Cancelar, se conservan.",
        textoConfirmar: "Sí, borrar las capturas",
        peligro: true,
      });
      if (borrar) {
        const borrado = await ejecutar({
          cargando: "Borrando las capturas…",
          exito: "Capturas borradas",
          fallo: "No se pudieron borrar las capturas",
          accion: () => borrarCapturasDia(prep.fecha),
        });
        if (borrado) setGuardadas([]);
      }
    }
  }

  const campoTexto = (id: string, etiqueta: string, valor: string, alCambiar: (v: string) => void) => (
    <div>
      <label htmlFor={id} className="etiqueta-campo">
        {etiqueta}
      </label>
      <input id={id} value={valor} onChange={(e) => alCambiar(e.target.value)} className="campo mt-1" />
    </div>
  );
  const areaTexto = (id: string, etiqueta: string, valor: string, alCambiar: (v: string) => void, filas = 3) => (
    <div>
      <label htmlFor={id} className="etiqueta-campo">
        {etiqueta}
      </label>
      <textarea id={id} rows={filas} value={valor} onChange={(e) => alCambiar(e.target.value)} className="campo mt-1" />
    </div>
  );

  return (
    <>
      <button type="button" onClick={abrir} className="boton-secundario boton-chico">
        {etiqueta}
      </button>

      <dialog ref={dialogo} aria-labelledby={`doc-titulo-${despliegueId}`} className="aviso" onClose={() => setAbierto(false)}>
        {abierto && (
          <div className="aviso-caja panel flex max-h-[90vh] w-[min(94vw,52rem)] flex-col border-t-4 border-t-slate">
            <header className="border-b border-borde-suave px-6 py-4">
              <h2 id={`doc-titulo-${despliegueId}`} className="text-lg font-bold">
                Generar documento de despliegue
              </h2>
              {prep && <p className="text-xs text-suave">Despliegue del {prep.fecha}</p>}
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              {fase === "cargando" && (
                <div className="flex items-center gap-3 py-8" role="status">
                  <span className="aviso-spinner" aria-hidden="true" />
                  <p className="text-sm text-suave">Consultando GitLab… Por favor espere.</p>
                </div>
              )}

              {fase === "error" && (
                <div role="alert" className="border-l-4 border-peligro pl-3 text-sm">
                  <p className="font-bold text-peligro">No se puede generar el documento</p>
                  <p className="mt-1 text-suave">{error}</p>
                  {prep && prep.sinDocumento.length > 0 && (
                    <ul className="mt-2 list-disc pl-5 text-xs text-suave">
                      {prep.sinDocumento.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {fase === "listo" && prep && doc && t && (
                <>
                  {prep.documentos.length > 1 && (
                    <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Documento">
                      {prep.documentos.map((d) => (
                        <button
                          key={d.documento}
                          type="button"
                          role="tab"
                          aria-selected={d.documento === activo}
                          onClick={() => setActivo(d.documento)}
                          className={d.documento === activo ? "boton boton-chico" : "boton-secundario boton-chico"}
                        >
                          {d.documento}
                        </button>
                      ))}
                    </div>
                  )}

                  {prep.sinDocumento.length > 0 && (
                    <p className="mb-3 border-l-4 border-e-qa1-fg bg-e-qa1-bg px-3 py-2 text-xs">
                      Estas ramas no se incluyen porque su proyecto no tiene documento asignado:{" "}
                      {prep.sinDocumento.join(", ")}.
                    </p>
                  )}
                  {prep.faltanImagenes.length > 0 && (
                    <div className="mb-3 border-l-4 border-e-qa1-fg bg-e-qa1-bg px-3 py-2 text-xs">
                      <p>
                        Faltan imágenes fijas ({prep.faltanImagenes.join(", ")}). El documento saldrá sin ellas.
                      </p>
                      <button
                        type="button"
                        className="boton-secundario boton-chico mt-2"
                        onClick={() => {
                          setAbierto(false);
                          navegar("/despliegues/documentos", "Abriendo la configuración…");
                        }}
                      >
                        Ir a Configurar documentos
                      </button>
                    </div>
                  )}
                  {!prep.gitlabListo && (
                    <p className="mb-3 border-l-4 border-peligro px-3 py-2 text-xs text-peligro">
                      GitLab no está conectado: no se pueden sugerir commits. Escríbelos a mano.
                    </p>
                  )}

                  <ol className="mb-4 flex gap-2 text-xs font-bold" aria-label="Pasos">
                    {PASOS.map((nombre, i) => (
                      <li key={nombre} aria-current={i === paso ? "step" : undefined}>
                        <button
                          type="button"
                          onClick={() => setPaso(i)}
                          className={`px-3 py-1.5 ${i === paso ? "bg-charcoal text-white" : "border border-borde bg-white text-suave"}`}
                        >
                          {i + 1}. {nombre}
                          {i === PASO_DETALLE && ramasConFalta.length > 0 && (
                            <span className="ml-2 bg-peligro px-1.5 py-0.5 text-white">
                              {ramasConFalta.length} {ramasConFalta.length === 1 ? "falta" : "faltan"}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ol>

                  {paso === 0 &&
                    doc.repos.map((repo) => (
                      <section key={repo.proyectoId} className="mb-5">
                        <h3 className="text-sm font-bold">
                          {repo.tipo} · <span className="font-mono">{repo.repo}</span>
                        </h3>
                        {repo.ramas.map((r) => (
                          <fieldset key={r.ramaId} className="mt-2 border border-borde-suave p-3">
                            <legend className="px-1 text-sm">
                              ¿Qué commit de <span className="font-mono font-bold">{r.nombre}</span> se despliega?
                            </legend>
                            <p className="text-xs text-suave">Encargado: {r.encargados || "—"}</p>
                            {r.opciones.length === 0 && (
                              <p className="mt-2 text-sm text-suave">
                                No se pudieron leer commits de esta rama en GitLab. Escribe el hash abajo.
                              </p>
                            )}
                            {r.opciones.map((o) => {
                              const marcado = commits[r.ramaId] === o.sha;
                              return (
                                <label
                                  key={o.sha}
                                  className={`mt-2 flex cursor-pointer items-start gap-2 border p-2 text-sm ${
                                    marcado ? "border-charcoal bg-fondo" : "border-borde-suave"
                                  }`}
                                >
                                  <input
                                    type="radio"
                                    name={`commit-${r.ramaId}`}
                                    checked={marcado}
                                    onChange={() => elegirCommit(r.ramaId, o.sha)}
                                    className="mt-1"
                                  />
                                  <span className="min-w-0">
                                    <span className="font-mono font-bold">{o.sha.slice(0, 8)}</span>{" "}
                                    <span className="bg-e-creada-bg px-1.5 py-0.5 text-xs">{o.origen}</span>
                                    <span className="block break-words">{o.titulo}</span>
                                    <span className="block text-xs text-suave">
                                      {o.autor ?? "Autor desconocido"} · {o.fechaHora ?? "sin fecha"}
                                    </span>
                                  </span>
                                </label>
                              );
                            })}
                            <label htmlFor={`manual-${r.ramaId}`} className="etiqueta-campo mt-3 block">
                              Otro commit (hash completo)
                            </label>
                            <input
                              id={`manual-${r.ramaId}`}
                              value={manual[r.ramaId] ?? ""}
                              onChange={(e) => escribirCommit(r.ramaId, e.target.value)}
                              placeholder="p. ej. 9cb68f0822ff09ad5c7bb528c5f827d9715eb4e9"
                              className="campo campo-chico mt-1 font-mono"
                            />
                          </fieldset>
                        ))}
                      </section>
                    ))}

                  {paso === 1 && (
                    <>
                      <p className="mb-3 text-sm text-suave">
                        Todas son opcionales: solo salen en el documento las que subas.
                        {!prep.realizado &&
                          " Las capturas del artefacto desplegado se agregan después del despliegue: cuando lo marques como desplegado, aparecerá en «Despliegues realizados» para generar el documento otra vez con ellas."}
                      </p>
                      {doc.repos.map((repo) => (
                        <section key={repo.proyectoId} className="mb-5">
                          <h3 className="text-sm font-bold">
                            {repo.tipo} · <span className="font-mono">{repo.repo}</span>
                          </h3>
                          {CAPTURAS.filter((c) => c.clave !== "artefacto" || prep.realizado).map((c) => {
                            const clave = `${repo.proyectoId}|${c.clave}`;
                            return (
                              <ZonaCapturas
                                key={clave}
                                etiqueta={c.etiqueta}
                                archivos={capturas[clave] ?? []}
                                alCambiar={(nuevos) => setCapturas((prev) => ({ ...prev, [clave]: nuevos }))}
                                guardadas={guardadas.filter(
                                  (g) => g.documento === doc.documento && g.proyectoId === repo.proyectoId && g.clave === c.clave,
                                )}
                                alQuitarGuardada={quitarGuardada}
                              />
                            );
                          })}
                        </section>
                      ))}
                      <section>
                        <h3 className="text-sm font-bold">Variables de entorno</h3>
                        <ZonaCapturas
                          etiqueta="Captura de las variables de entorno"
                          archivos={capturas[`variables|${doc.documento}`] ?? []}
                          alCambiar={(nuevos) => setCapturas((prev) => ({ ...prev, [`variables|${doc.documento}`]: nuevos }))}
                          guardadas={guardadas.filter(
                            (g) => g.documento === doc.documento && g.proyectoId === null && g.clave === "variables",
                          )}
                          alQuitarGuardada={quitarGuardada}
                        />
                      </section>
                    </>
                  )}

                  {paso === PASO_DETALLE && (
                    <div>
                      <p className="mb-3 text-sm text-suave">
                        Cada rama debe tener su encargado y lo que se cambió: sin eso no se genera el documento. Lo que
                        completes se guarda en la rama (como su motivo y sus encargados) al generar el documento o con
                        el botón de abajo, para que no se pierda.
                      </p>
                      <div className="mb-3 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={guardarEnRamas}
                          disabled={guardandoDetalle}
                          className="boton-secundario boton-chico"
                        >
                          {guardandoDetalle ? "Guardando…" : "Guardar en las ramas"}
                        </button>
                        {mensajeDetalle && (
                          <p role="status" className="text-xs text-suave">
                            {mensajeDetalle}
                          </p>
                        )}
                      </div>
                      {ramasConFalta.length > 0 && (
                        <p role="alert" className="mb-3 border-l-4 border-peligro px-3 py-2 text-sm text-peligro">
                          Falta completar {ramasConFalta.length} {ramasConFalta.length === 1 ? "rama" : "ramas"}:{" "}
                          {ramasConFalta.map((r) => r.nombre).join(", ")}.
                        </p>
                      )}
                      {doc.repos.map((repo) => (
                        <section key={repo.proyectoId} className="mb-5">
                          <h3 className="text-sm font-bold">
                            {repo.tipo} · <span className="font-mono">{repo.repo}</span>
                          </h3>
                          {repo.ramas.map((r) => {
                            const d = detalle[r.ramaId] ?? { encargados: "", cambios: "" };
                            const falta = faltaDato(r.ramaId);
                            return (
                              <fieldset
                                key={r.ramaId}
                                className={`mt-2 border p-3 ${falta ? "border-peligro" : "border-borde-suave"}`}
                              >
                                <legend className="px-1 text-sm">
                                  <span className="font-mono font-bold">{r.nombre}</span>
                                  {falta ? (
                                    <span className="ml-2 bg-peligro px-1.5 py-0.5 text-xs font-bold text-white">Falta</span>
                                  ) : (
                                    <span className="ml-2 bg-e-prod-bg px-1.5 py-0.5 text-xs font-bold text-e-prod-fg">
                                      Completo
                                    </span>
                                  )}
                                </legend>
                                <div className="grid gap-3 sm:grid-cols-2">
                                  {campoTexto(`enc-${r.ramaId}`, "Encargado", d.encargados, (v) =>
                                    cambiarDetalle(r.ramaId, "encargados", v),
                                  )}
                                  {areaTexto(
                                    `cam-${r.ramaId}`,
                                    "Cambios realizados",
                                    d.cambios,
                                    (v) => cambiarDetalle(r.ramaId, "cambios", v),
                                    2,
                                  )}
                                </div>
                              </fieldset>
                            );
                          })}
                        </section>
                      ))}
                    </div>
                  )}

                  {paso === 2 && (
                    <div className="space-y-3">
                      {areaTexto(
                        "t-actividades",
                        "Actividades que se despliegan (una por línea)",
                        t.actividades,
                        (v) => cambiarTexto("actividades", v),
                        4,
                      )}
                      <p className="text-xs font-bold text-suave">Arriba, en «Información General»</p>
                      <p className="text-xs text-suave">
                        Los responsables salen solos: son los encargados de cada rama (paso 4).
                      </p>
                      {campoTexto("t-correo", "Correo de contacto (déjalo vacío para no mostrarlo)", t.correo, (v) =>
                        cambiarTexto("correo", v),
                      )}
                      <p className="pt-1 text-xs font-bold text-suave">Al final, en la tabla de «Aprobaciones»</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {campoTexto("t-carga", "Responsable de carga", t.responsable_carga, (v) =>
                          cambiarTexto("responsable_carga", v),
                        )}
                        {campoTexto("t-lider", "Revisado por", t.lider, (v) => cambiarTexto("lider", v))}
                      </div>
                      {doc.repos.map((repo) =>
                        areaTexto(
                          `t-inst-${repo.proyectoId}`,
                          `Forma de instalación · ${repo.tipo} (una línea por viñeta)`,
                          t.instalacion[repo.tipo],
                          (v) => cambiarInstalacion(repo.tipo, v),
                          2,
                        ),
                      )}
                      {areaTexto("t-requisitos", "Requisitos previos", t.requisitos, (v) => cambiarTexto("requisitos", v), 2)}
                      {areaTexto(
                        "t-observaciones",
                        "Observaciones y notas",
                        t.observaciones,
                        (v) => cambiarTexto("observaciones", v),
                        2,
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-borde-suave px-6 py-4">
              <p role="alert" className="min-w-0 flex-1 text-xs text-peligro">
                {aviso}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setAbierto(false)} className="boton-secundario">
                  {fase === "error" ? "Cerrar" : "Cancelar"}
                </button>
                {fase === "listo" && paso > 0 && (
                  <button type="button" onClick={() => setPaso(paso - 1)} className="boton-secundario">
                    Atrás
                  </button>
                )}
                {fase === "listo" && paso < PASOS.length - 1 && (
                  <button type="button" onClick={() => setPaso(paso + 1)} className="boton">
                    Siguiente
                  </button>
                )}
                {fase === "listo" && paso === PASOS.length - 1 && (
                  <button
                    type="button"
                    onClick={generar}
                    disabled={ramasConFalta.length > 0}
                    title={ramasConFalta.length > 0 ? "Completa el encargado y los cambios de todas las ramas" : undefined}
                    className="boton"
                  >
                    Generar y descargar
                  </button>
                )}
              </div>
            </footer>
          </div>
        )}
      </dialog>
    </>
  );
}
