"use client";

import { useState } from "react";
import {
  cambiarFechaDespliegue,
  cancelarDespliegue,
  marcarDesplegado,
  quitarDeDespliegue,
} from "@/app/(app)/despliegues/acciones";
import { useAvisos } from "@/components/Avisos";

type Props = {
  despliegueId: string;
  fecha: string;
  texto: string; // lista lista para pegar en el chat
  puedePlanificar: boolean;
};

export function AccionesDespliegue({ despliegueId, fecha, texto, puedePlanificar }: Props) {
  const { ejecutar } = useAvisos();
  const [editando, setEditando] = useState(false);
  const [nueva, setNueva] = useState(fecha);
  const hoy = new Date().toISOString().slice(0, 10);

  async function copiar() {
    await ejecutar({
      cargando: "Copiando…",
      exito: "Lista copiada",
      fallo: "No se pudo copiar",
      accion: async () => {
        try {
          await navigator.clipboard.writeText(texto);
          return { error: null, mensaje: "Ya puedes pegarla en el chat del equipo." };
        } catch {
          return { error: "Tu navegador no permitió copiar. Selecciona el texto y cópialo a mano." };
        }
      },
    });
  }

  async function guardarFecha() {
    const ok = await ejecutar({
      cargando: "Guardando la fecha…",
      exito: "Fecha actualizada",
      fallo: "No se pudo cambiar la fecha",
      accion: () => cambiarFechaDespliegue(despliegueId, nueva),
    });
    if (ok) setEditando(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={copiar}
        className="boton-secundario boton-chico"
      >
        Copiar como texto
      </button>

      {puedePlanificar && !editando && (
        <>
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="boton-secundario boton-chico"
          >
            Cambiar fecha
          </button>
          <button
            type="button"
            onClick={() =>
              ejecutar({
                cargando: "Marcando como desplegado…",
                exito: "Despliegue confirmado",
                fallo: "No se pudo confirmar",
                accion: () => marcarDesplegado(despliegueId),
              })
            }
            className="boton px-3 py-1.5 text-xs"
          >
            Marcar como desplegado
          </button>
          <button
            type="button"
            onClick={() =>
              ejecutar({
                cargando: "Cancelando…",
                exito: "Despliegue cancelado",
                fallo: "No se pudo cancelar",
                accion: () => cancelarDespliegue(despliegueId),
              })
            }
            className="boton-peligro boton-chico"
          >
            Cancelar despliegue
          </button>
        </>
      )}

      {puedePlanificar && editando && (
        <>
          <label htmlFor={`f-${despliegueId}`} className="sr-only">Nueva fecha</label>
          <input
            id={`f-${despliegueId}`}
            type="date"
            min={hoy}
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
            className="campo-chico py-1.5"
          />
          <button type="button" disabled={!nueva} onClick={guardarFecha} className="boton px-3 py-1.5 text-xs">
            Guardar
          </button>
          <button
            type="button"
            onClick={() => {
              setEditando(false);
              setNueva(fecha);
            }}
            className="boton-secundario boton-chico"
          >
            Cancelar
          </button>
        </>
      )}
    </div>
  );
}

export function BotonQuitarRama({ despliegueId, ramaId, nombre }: { despliegueId: string; ramaId: string; nombre: string }) {
  const { ejecutar } = useAvisos();
  return (
    <button
      type="button"
      aria-label={`Quitar ${nombre} del despliegue`}
      onClick={() =>
        ejecutar({
          cargando: "Quitando la rama…",
          exito: "Rama quitada",
          fallo: "No se pudo quitar la rama",
          accion: () => quitarDeDespliegue(despliegueId, ramaId),
        })
      }
      className="boton-peligro boton-chico shrink-0"
    >
      Quitar
    </button>
  );
}
