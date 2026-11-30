"use client";

import { useEffect, useState } from "react";
import { crearRama } from "@/app/(app)/ramas/acciones";
import { useAvisos } from "@/components/Avisos";
import { ramasDeProyecto, type OpcionRama } from "@/app/(app)/gitlab/acciones";
import { ComboboxRamas } from "@/components/ComboboxRamas";

type Opcion = { id: string; nombre: string };

export function FormularioRama({
  proyectos,
  personas,
  yoId,
  proyectoInicial = "",
  nombreInicial = "",
}: {
  proyectos: Opcion[];
  personas: Opcion[];
  yoId: string;
  proyectoInicial?: string;
  nombreInicial?: string;
}) {
  const { ejecutar, navegar } = useAvisos();
  const [proyecto, setProyecto] = useState(proyectoInicial);
  const [nombreRama, setNombreRama] = useState(nombreInicial);
  const [sugeridas, setSugeridas] = useState<{ para: string; ramas: OpcionRama[] }>({
    para: "",
    ramas: [],
  });

  // Al elegir proyecto se piden a GitLab sus ramas aún no registradas.
  useEffect(() => {
    if (!proyecto) return;
    let vigente = true;
    ramasDeProyecto(proyecto).then((ramas) => {
      if (vigente) setSugeridas({ para: proyecto, ramas });
    });
    return () => {
      vigente = false;
    };
  }, [proyecto]);

  const cargando = !!proyecto && sugeridas.para !== proyecto;
  const ramas = sugeridas.para === proyecto ? sugeridas.ramas : [];

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        const ok = await ejecutar({
          cargando: "Registrando la rama…",
          exito: "Rama registrada",
          fallo: "No se pudo registrar la rama",
          sinExito: true,
          accion: () => crearRama(datos),
        });
        if (ok) navegar("/ramas", "Abriendo la lista…");
      }}
      className="panel mt-6 max-w-2xl space-y-5 p-6"
    >
      <div>
        <label htmlFor="proyecto" className="etiqueta-campo">Proyecto</label>
        <select
          id="proyecto"
          name="proyecto"
          required
          value={proyecto}
          onChange={(e) => setProyecto(e.target.value)}
          className="campo mt-1"
        >
          <option value="" disabled>Elige el proyecto…</option>
          {proyectos.map((p) => (
            <option key={p.id} value={p.id}>{p.nombre}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="nombre" className="etiqueta-campo">Nombre de la rama</label>
        <div className="mt-1">
          <ComboboxRamas
            id="nombre"
            name="nombre"
            valor={nombreRama}
            onCambio={setNombreRama}
            opciones={ramas}
            cargando={cargando}
          />
        </div>
        <p className="mt-1 text-xs text-suave">
          {ramas.length > 0
            ? "Elige una de la lista o escribe el nombre igual que en GitLab."
            : "Escríbelo igual que en GitLab."}
        </p>
      </div>

      <div>
        <label htmlFor="motivo" className="etiqueta-campo">¿Por qué se creó esta rama?</label>
        <textarea
          id="motivo"
          name="motivo"
          required
          minLength={10}
          rows={4}
          placeholder="Qué problema resuelve o qué pidió el cliente."
          className="campo mt-1"
        />
      </div>

      <fieldset>
        <legend className="etiqueta-campo">Encargados</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {personas.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="encargados" value={p.id} defaultChecked={p.id === yoId} />
              {p.nombre}
            </label>
          ))}
        </div>
      </fieldset>

      <button className="boton px-5">Registrar rama</button>
    </form>
  );
}
