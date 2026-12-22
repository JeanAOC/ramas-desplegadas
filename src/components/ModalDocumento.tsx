"use client";

import { useEffect, useRef, useState } from "react";
import { prepararDocumento } from "@/app/(app)/despliegues/documento-acciones";
import { useAvisos } from "@/components/Avisos";
import { reducirImagen } from "@/lib/imagen-cliente";
import {
  CAPTURAS,
  nombreArchivo,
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
}: {
  etiqueta: string;
  archivos: File[];
  alCambiar: (nuevos: File[]) => void;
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
      {archivos.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {archivos.map((f, i) => (
            <Miniatura key={`${f.name}-${f.size}-${i}`} archivo={f} alQuitar={() => alCambiar(archivos.filter((_, j) => j !== i))} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function ModalDocumento({ despliegueId }: { despliegueId: string }) {
  const { ejecutar, navegar } = useAvisos();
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
    // Si ya se preparó y no hubo error, se reabre tal cual: no se pierden las capturas.
    if (prep && fase === "listo") return;
    setFase("cargando");
    try {
      const r = await prepararDocumento(despliegueId);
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
      accion: async () => {
        const fd = new FormData();
        fd.append("despliegueId", despliegueId);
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
    if (!ok) setAbierto(true);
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
        Generar documento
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
                      </p>
                      {doc.repos.map((repo) => (
                        <section key={repo.proyectoId} className="mb-5">
                          <h3 className="text-sm font-bold">
                            {repo.tipo} · <span className="font-mono">{repo.repo}</span>
                          </h3>
                          {CAPTURAS.map((c) => {
                            const clave = `${repo.proyectoId}|${c.clave}`;
                            return (
                              <ZonaCapturas
                                key={clave}
                                etiqueta={c.etiqueta}
                                archivos={capturas[clave] ?? []}
                                alCambiar={(nuevos) => setCapturas((prev) => ({ ...prev, [clave]: nuevos }))}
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
                        />
                      </section>
                    </>
                  )}

                  {paso === PASO_DETALLE && (
                    <div>
                      <p className="mb-3 text-sm text-suave">
                        Cada rama debe tener su encargado y lo que se cambió: sin eso no se genera el documento. Lo que
                        escribas aquí solo cambia este documento; para dejarlo guardado en la rama usa «Editar» en
                        Ramas.
                      </p>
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
                      <div className="grid gap-3 sm:grid-cols-2">
                        {campoTexto("t-responsable", "Responsable del despliegue", t.responsable, (v) =>
                          cambiarTexto("responsable", v),
                        )}
                        {campoTexto("t-correo", "Correo de contacto", t.correo, (v) => cambiarTexto("correo", v))}
                      </div>
                      <p className="pt-1 text-xs font-bold text-suave">Al final, en la tabla de «Aprobaciones»</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {campoTexto("t-carga", "Responsable de carga", t.responsable_carga, (v) =>
                          cambiarTexto("responsable_carga", v),
                        )}
                        {campoTexto("t-lider", "Líder de equipo", t.lider, (v) => cambiarTexto("lider", v))}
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
