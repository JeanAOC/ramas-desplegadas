"use client";

import { useState } from "react";
import { ESTADOS } from "@/lib/tipos";
import { cambiarEstado } from "@/app/(app)/ramas/acciones";
import { asignarFecha } from "@/app/(app)/despliegues/acciones";
import { useAvisos } from "@/components/Avisos";
import { ModalFechaDespliegue } from "@/components/ModalFechaDespliegue";

export function SelectorEstado({
  ramaId,
  nombre,
  estado,
  puedePlanificar,
}: {
  ramaId: string;
  nombre: string;
  estado: string;
  puedePlanificar: boolean; // solo los administradores asignan fechas de despliegue
}) {
  const { ejecutar } = useAvisos();
  const [pidiendoFecha, setPidiendoFecha] = useState(false);

  return (
    <>
      <select
        aria-label="Cambiar estado de la rama"
        defaultValue={estado}
        onChange={async (e) => {
          const selector = e.target;
          const nuevo = selector.value;
          const aLista = nuevo === "lista_produccion";

          const ok = await ejecutar({
            cargando: "Guardando el estado…",
            exito: "Estado actualizado",
            fallo: "No se pudo cambiar el estado",
            // Al administrador se le pasa directo al modal de fecha, sin aviso de éxito intermedio.
            sinExito: aLista && puedePlanificar,
            accion: async () => {
              const r = await cambiarEstado(ramaId, nuevo);
              if (!r.error && aLista && !puedePlanificar) {
                return {
                  error: null,
                  mensaje:
                    "La rama aparecerá en Despliegues. Un administrador le asignará la fecha de despliegue.",
                };
              }
              return r;
            },
          });

          if (!ok) selector.value = estado;
          else if (aLista && puedePlanificar) setPidiendoFecha(true);
        }}
        className="campo-chico"
      >
        {ESTADOS.map((e) => (
          <option key={e.valor} value={e.valor}>
            {e.etiqueta}
          </option>
        ))}
      </select>

      <ModalFechaDespliegue
        abierto={pidiendoFecha}
        nombreRama={nombre}
        onCerrar={() => setPidiendoFecha(false)}
        onAsignar={(fecha) => {
          setPidiendoFecha(false);
          void ejecutar({
            cargando: "Asignando la fecha…",
            exito: "Fecha asignada",
            fallo: "No se pudo asignar la fecha",
            accion: () => asignarFecha([ramaId], fecha),
          });
        }}
      />
    </>
  );
}
