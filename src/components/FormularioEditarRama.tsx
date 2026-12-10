"use client";

import { editarRama, quitarRama } from "@/app/(app)/ramas/acciones";
import { useAvisos } from "@/components/Avisos";
import { CamposCaso } from "@/components/CamposCaso";

export type Encargable = { valor: string; nombre: string; marcado: boolean };

export function FormularioEditarRama({
  ramaId,
  nombre,
  proyecto,
  motivo,
  numeroCaso,
  tienePlan,
  encargables,
  puedeQuitar,
}: {
  ramaId: string;
  nombre: string;
  proyecto: string;
  motivo: string;
  numeroCaso: string;
  tienePlan: boolean;
  encargables: Encargable[];
  puedeQuitar: boolean;
}) {
  const { ejecutar, confirmar, navegar } = useAvisos();

  async function guardar(datos: FormData) {
    const ok = await ejecutar({
      cargando: "Guardando los cambios…",
      exito: "Cambios guardados",
      fallo: "No se pudo guardar",
      sinExito: true,
      accion: () => editarRama(ramaId, datos),
    });
    if (ok) navegar("/ramas", "Abriendo la lista…");
  }

  async function quitar() {
    const seguro = await confirmar({
      titulo: "¿Devolver esta rama a «Por documentar»?",
      mensaje: `«${nombre}» sale del registro y pierde su motivo, encargados e historial. Si sigue en GitLab, volverás a verla en «Por documentar» para registrarla de nuevo. No se puede deshacer.`,
      textoConfirmar: "Sí, devolverla",
      peligro: true,
    });
    if (!seguro) return;
    const ok = await ejecutar({
      cargando: "Devolviendo la rama…",
      exito: "Rama devuelta a «Por documentar»",
      fallo: "No se pudo devolver la rama",
      sinExito: true,
      accion: () => quitarRama(ramaId),
    });
    if (ok) navegar("/ramas", "Abriendo la lista…");
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void guardar(new FormData(e.currentTarget));
      }}
      className="panel mt-6 max-w-2xl space-y-5 p-6"
    >
      <div>
        <p className="etiqueta-campo">Rama</p>
        <p className="mt-1 font-mono text-[13px] font-bold">{nombre}</p>
        <p className="text-xs text-suave">{proyecto} · el nombre y el proyecto no se pueden cambiar</p>
      </div>

      <div>
        <label htmlFor="motivo" className="etiqueta-campo">¿Por qué se creó esta rama?</label>
        <textarea
          id="motivo"
          name="motivo"
          rows={4}
          defaultValue={motivo}
          placeholder="Qué problema resuelve o qué pidió el cliente."
          className="campo mt-1"
        />
        <p className="mt-1 text-xs text-suave">
          Puedes dejarlo vacío para quitar el motivo. La rama quedará como «Falta el motivo».
        </p>
      </div>

      <div className="border-t border-borde-suave pt-5">
        <p className="etiqueta-campo mb-2">Caso y plan de trabajo (opcional)</p>
        <CamposCaso numeroCaso={numeroCaso} tienePlan={tienePlan} />
      </div>

      <fieldset>
        <legend className="etiqueta-campo">Encargados</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {encargables.map((p) => (
            <label key={p.valor} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="encargados" value={p.valor} defaultChecked={p.marcado} />
              {p.nombre}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borde-suave pt-5">
        <div className="flex gap-3">
          <button className="boton px-5">Guardar cambios</button>
          <button
            type="button"
            onClick={() => navegar("/ramas", "Abriendo la lista…")}
            className="boton-secundario px-5"
          >
            Cancelar
          </button>
        </div>
        {puedeQuitar && (
          <button
            type="button"
            onClick={quitar}
            className="boton-peligro"
          >
            Devolver a «Por documentar»
          </button>
        )}
      </div>
    </form>
  );
}
