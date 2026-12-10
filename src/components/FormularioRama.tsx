"use client";

import { useEffect, useState } from "react";
import { crearRama } from "@/app/(app)/ramas/acciones";
import { useAvisos } from "@/components/Avisos";
import { ramasDeProyecto, type OpcionRama } from "@/app/(app)/gitlab/acciones";
import { ComboboxRamas } from "@/components/ComboboxRamas";
import { CamposCaso } from "@/components/CamposCaso";
import { validarCaso, validarPlan } from "@/lib/casos";

type Opcion = { id: string; nombre: string };

export type InfoGitlab = {
  commitTitulo: string | null;
  commitAutor: string | null;
  fecha: string | null;
  commitUrl: string | null;
};

type Errores = Partial<Record<"proyecto" | "nombre" | "motivo" | "encargados" | "caso", string>>;

function Seccion({ titulo, nota, children }: { titulo: React.ReactNode; nota?: string; children: React.ReactNode }) {
  return (
    <section className="panel">
      <header className="border-b border-borde bg-fondo px-4 py-2.5">
        <h2 className="text-sm font-bold">{titulo}</h2>
        {nota && <p className="text-xs text-suave">{nota}</p>}
      </header>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}

const Obligatorio = () => (
  <>
    <span aria-hidden="true" className="text-peligro"> *</span>
    <span className="sr-only"> (obligatorio)</span>
  </>
);

const MensajeError = ({ id, texto }: { id: string; texto?: string }) =>
  texto ? (
    <p id={id} role="alert" className="mt-1 text-xs font-bold text-peligro">
      {texto}
    </p>
  ) : null;

export function FormularioRama({
  proyectos,
  personas,
  yoId,
  proyectoInicial = "",
  nombreInicial = "",
  bloqueada = false,
  info = null,
  gitlabListo = false,
}: {
  proyectos: Opcion[];
  personas: Opcion[];
  yoId: string;
  proyectoInicial?: string;
  nombreInicial?: string;
  /** Si el proyecto y la rama vienen de "Por documentar", se muestran fijos: no se pueden cambiar. */
  bloqueada?: boolean;
  info?: InfoGitlab | null;
  /** ¿Hay conexión configurada con GitLab? Si sí, la rama solo puede elegirse de su lista. */
  gitlabListo?: boolean;
}) {
  const { ejecutar, navegar } = useAvisos();
  const [proyecto, setProyecto] = useState(proyectoInicial);
  const [nombreRama, setNombreRama] = useState(nombreInicial);
  const [motivo, setMotivo] = useState("");
  const [errores, setErrores] = useState<Errores>({});
  const [sugeridas, setSugeridas] = useState<{ para: string; ramas: OpcionRama[] }>({ para: "", ramas: [] });

  const proyectoNombre = proyectos.find((p) => p.id === proyecto)?.nombre ?? "";

  // Al elegir proyecto se piden a GitLab sus ramas aún no registradas (no hace falta si ya vienen fijas).
  useEffect(() => {
    if (bloqueada || !proyecto) return;
    let vigente = true;
    ramasDeProyecto(proyecto).then((ramas) => {
      if (vigente) setSugeridas({ para: proyecto, ramas });
    });
    return () => {
      vigente = false;
    };
  }, [proyecto, bloqueada]);

  const cargando = !bloqueada && !!proyecto && sugeridas.para !== proyecto;
  const ramas = sugeridas.para === proyecto ? sugeridas.ramas : [];

  const limpiar = (campo: keyof Errores) => setErrores((e) => (e[campo] ? { ...e, [campo]: undefined } : e));

  function validar(datos: FormData): Errores {
    const e: Errores = {};
    if (!proyecto) e.proyecto = "Elige el proyecto.";

    const rama = nombreRama.trim();
    if (!rama) e.nombre = "Elige la rama.";
    else if (!bloqueada && gitlabListo) {
      if (cargando) e.nombre = "Espera a que termine de cargar la lista de ramas de GitLab.";
      else if (!ramas.some((r) => r.nombre === rama))
        e.nombre = "Elige una rama de la lista: tiene que existir en GitLab y no estar registrada.";
    }

    if (motivo.trim().length < 10)
      e.motivo = "Cuenta en una frase por qué se creó la rama (mínimo 10 caracteres).";
    if (!datos.getAll("encargados").length) e.encargados = "Elige al menos un encargado.";

    const { caso, error: errorCaso } = validarCaso(datos.get("numero_caso"));
    e.caso = errorCaso ?? validarPlan(datos.get("tiene_plan") === "on", caso) ?? undefined;
    if (!e.caso) delete e.caso;
    return e;
  }

  return (
    <form
      noValidate
      onSubmit={async (ev) => {
        ev.preventDefault();
        const datos = new FormData(ev.currentTarget);
        const e = validar(datos);
        setErrores(e);
        const primero = (["proyecto", "nombre", "motivo", "encargados", "caso"] as const).find((k) => e[k]);
        if (primero) {
          const ids = { proyecto: "proyecto", nombre: "nombre", motivo: "motivo", encargados: "grupo-encargados", caso: "numero_caso" };
          document.getElementById(ids[primero])?.focus();
          return;
        }

        const ok = await ejecutar({
          cargando: "Registrando la rama…",
          exito: "Rama registrada",
          fallo: "No se pudo registrar la rama",
          sinExito: true,
          accion: () => crearRama(datos),
        });
        if (ok) navegar("/ramas", "Abriendo la lista…");
      }}
      className="mt-6"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-6">
          <Seccion
            titulo="La rama"
            nota={bloqueada ? "Viene de GitLab y no se puede cambiar." : "Elige el proyecto y la rama tal como están en GitLab."}
          >
            {bloqueada ? (
              <>
                <input type="hidden" name="proyecto" value={proyecto} />
                <input type="hidden" name="nombre" value={nombreRama} />
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  <div>
                    <dt className="etiqueta-campo">Proyecto</dt>
                    <dd className="mt-1 font-bold">{proyectoNombre}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="etiqueta-campo">Rama</dt>
                    <dd className="mt-1 break-all font-mono text-[13px] font-bold">{nombreRama}</dd>
                  </div>
                  {info && (info.commitTitulo || info.commitAutor) && (
                    <div className="border-t border-borde-suave pt-3 sm:col-span-2">
                      <dt className="etiqueta-campo">Último commit en GitLab</dt>
                      <dd className="mt-1">
                        {info.commitTitulo &&
                          (info.commitUrl ? (
                            <a
                              href={info.commitUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline-offset-2 hover:underline"
                            >
                              {info.commitTitulo}
                            </a>
                          ) : (
                            info.commitTitulo
                          ))}
                        <span className="block text-xs text-suave">
                          {info.commitAutor ?? "Autor desconocido"} · {info.fecha ?? "sin fecha"}
                        </span>
                      </dd>
                    </div>
                  )}
                </dl>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="proyecto" className="etiqueta-campo">
                    Proyecto<Obligatorio />
                  </label>
                  <select
                    id="proyecto"
                    name="proyecto"
                    value={proyecto}
                    aria-invalid={errores.proyecto ? true : undefined}
                    aria-describedby={errores.proyecto ? "error-proyecto" : undefined}
                    onChange={(e) => {
                      setProyecto(e.target.value);
                      setNombreRama(""); // la rama pertenece al proyecto: al cambiar de proyecto se vuelve a elegir
                      limpiar("proyecto");
                      limpiar("nombre");
                    }}
                    className="campo mt-1"
                  >
                    <option value="" disabled>Elige el proyecto…</option>
                    {proyectos.map((p) => (
                      <option key={p.id} value={p.id}>{p.nombre}</option>
                    ))}
                  </select>
                  <MensajeError id="error-proyecto" texto={errores.proyecto} />
                </div>

                <div>
                  <label htmlFor="nombre" className="etiqueta-campo">
                    Rama<Obligatorio />
                  </label>
                  <div className="mt-1">
                    <ComboboxRamas
                      id="nombre"
                      name="nombre"
                      valor={nombreRama}
                      onCambio={(v) => {
                        setNombreRama(v);
                        limpiar("nombre");
                      }}
                      opciones={ramas}
                      cargando={cargando}
                      invalido={!!errores.nombre}
                      describedBy={errores.nombre ? "error-nombre" : "ayuda-nombre"}
                    />
                  </div>
                  {errores.nombre ? (
                    <MensajeError id="error-nombre" texto={errores.nombre} />
                  ) : (
                    <p id="ayuda-nombre" className="mt-1 text-xs text-suave">
                      {!proyecto
                        ? "Primero elige el proyecto."
                        : gitlabListo
                          ? "Elige una de las ramas de GitLab que aún no están registradas."
                          : "Escríbela igual que en GitLab."}
                    </p>
                  )}
                </div>
              </>
            )}
          </Seccion>

          <Seccion titulo={<>¿Por qué se creó esta rama?<Obligatorio /></>} nota="Lo que GitLab no guarda: qué problema resuelve o qué pidió el cliente.">
            <div>
              <label htmlFor="motivo" className="sr-only">Motivo</label>
              <textarea
                id="motivo"
                name="motivo"
                rows={5}
                value={motivo}
                onChange={(e) => {
                  setMotivo(e.target.value);
                  limpiar("motivo");
                }}
                aria-invalid={errores.motivo ? true : undefined}
                aria-describedby={errores.motivo ? "error-motivo" : undefined}
                placeholder="Qué problema resuelve o qué pidió el cliente."
                className="campo"
              />
              <MensajeError id="error-motivo" texto={errores.motivo} />
            </div>
          </Seccion>
        </div>

        <div className="space-y-6">
          <Seccion titulo="Caso y plan de trabajo" nota="Opcional. Para no olvidar de qué ticket era la rama.">
            <CamposCaso error={errores.caso} alCambiar={() => limpiar("caso")} />
          </Seccion>

          <Seccion titulo={<>Encargados<Obligatorio /></>} nota="Quién tiene a cargo la rama. Elige al menos uno.">
            <fieldset
              id="grupo-encargados"
              tabIndex={-1}
              aria-describedby={errores.encargados ? "error-encargados" : undefined}
              className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"
            >
              <legend className="sr-only">Encargados</legend>
              {personas.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="encargados"
                    value={p.id}
                    defaultChecked={p.id === yoId}
                    onChange={() => limpiar("encargados")}
                  />
                  {p.nombre}
                </label>
              ))}
            </fieldset>
            <MensajeError id="error-encargados" texto={errores.encargados} />
          </Seccion>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-borde pt-5">
        <button className="boton px-6 py-2.5">Registrar rama</button>
        <button
          type="button"
          onClick={() =>
            navegar(bloqueada ? "/ramas/por-documentar" : "/ramas", bloqueada ? "Leyendo GitLab…" : "Abriendo la lista…")
          }
          className="boton-secundario px-6 py-2.5"
        >
          Cancelar
        </button>
        <span className="text-xs text-suave">
          <span aria-hidden="true" className="text-peligro">*</span> Obligatorio
        </span>
      </div>
    </form>
  );
}
