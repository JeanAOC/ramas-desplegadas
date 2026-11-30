"use client";

import { useState } from "react";
import { asignarFecha } from "@/app/(app)/despliegues/acciones";
import { useAvisos } from "@/components/Avisos";

export type RamaLista = {
  id: string;
  nombre: string;
  proyecto: string;
  motivo: string | null;
  encargados: string;
};

// Ramas "Lista para producción" sin fecha: se eligen y se les asigna la fecha de despliegue.
export function PlanificadorDespliegue({
  ramas,
  puedePlanificar,
}: {
  ramas: RamaLista[];
  puedePlanificar: boolean;
}) {
  const { ejecutar } = useAvisos();
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [fecha, setFecha] = useState("");

  const todas = ramas.length > 0 && ramas.every((r) => elegidas.has(r.id));
  const hoy = new Date().toISOString().slice(0, 10);

  function alternar(id: string) {
    setElegidas((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });
  }

  async function asignar() {
    const ids = [...elegidas];
    const ok = await ejecutar({
      cargando: "Asignando la fecha…",
      exito: "Fecha asignada",
      fallo: "No se pudo asignar la fecha",
      accion: () => asignarFecha(ids, fecha),
    });
    if (ok) setElegidas(new Set());
  }

  if (ramas.length === 0) {
    return (
      <p className="border border-dashed border-slate p-6 text-suave">
        No hay ramas en «Lista para producción» sin fecha. Cambia el estado de una rama en la pantalla
        Ramas y aparecerá aquí.
      </p>
    );
  }

  return (
    <div>
      {puedePlanificar && (
        <div className="panel mb-3 flex flex-wrap items-end gap-3 border-l-4 border-l-slate p-3">
          <p className="mr-2 self-center text-sm">
            <strong>{elegidas.size}</strong> {elegidas.size === 1 ? "seleccionada" : "seleccionadas"}
          </p>
          <div>
            <label htmlFor="fecha-despliegue" className="etiqueta-campo">Fecha de despliegue</label>
            <input
              id="fecha-despliegue"
              type="date"
              min={hoy}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="campo mt-1"
            />
          </div>
          <button
            type="button"
            disabled={!elegidas.size || !fecha}
            onClick={asignar}
            className="boton"
          >
            Asignar fecha
          </button>
          {(!elegidas.size || !fecha) && (
            <p className="self-center text-xs text-suave">
              {!elegidas.size ? "Marca las ramas que saldrán juntas" : "Elige la fecha"}
            </p>
          )}
        </div>
      )}

      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[760px] text-left">
          <thead className="bg-charcoal text-xs uppercase tracking-wide text-white">
            <tr>
              {puedePlanificar && (
                <th className="w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todas"
                    checked={todas}
                    onChange={() => setElegidas(todas ? new Set() : new Set(ramas.map((r) => r.id)))}
                  />
                </th>
              )}
              <th className="px-3 py-2.5 font-bold">Rama</th>
              <th className="px-3 py-2.5 font-bold">Motivo</th>
              <th className="px-3 py-2.5 font-bold">Encargados</th>
            </tr>
          </thead>
          <tbody>
            {ramas.map((r) => (
              <tr
                key={r.id}
                className={`border-b border-borde-suave align-top last:border-0 ${
                  elegidas.has(r.id) ? "bg-fondo" : ""
                }`}
              >
                {puedePlanificar && (
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${r.nombre}`}
                      checked={elegidas.has(r.id)}
                      onChange={() => alternar(r.id)}
                    />
                  </td>
                )}
                <td className="px-3 py-3">
                  <span className="font-mono text-[13px] font-bold">{r.nombre}</span>
                  <p className="text-xs text-suave">{r.proyecto}</p>
                </td>
                <td className="max-w-md px-3 py-3">
                  {r.motivo?.trim() || <span className="text-suave">Sin motivo</span>}
                </td>
                <td className="px-3 py-3 text-suave">{r.encargados || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
