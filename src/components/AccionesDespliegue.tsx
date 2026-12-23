"use client";

import { useEffect, useRef, useState } from "react";
import {
  cambiarFechaDespliegue,
  cancelarDespliegue,
  marcarDesplegado,
  quitarDeDespliegue,
} from "@/app/(app)/despliegues/acciones";
import { useAvisos } from "@/components/Avisos";
import { fechaLarga } from "@/lib/fechas";
import { ModalDocumento } from "@/components/ModalDocumento";

type Props = {
  despliegueId: string;
  fecha: string;
  texto: string; // lista lista para pegar en el chat
  puedePlanificar: boolean;
};

export function AccionesDespliegue({ despliegueId, fecha, texto, puedePlanificar }: Props) {
  const { ejecutar, confirmar } = useAvisos();
  const [copiado, setCopiado] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const [nueva, setNueva] = useState(fecha);
  const dialogo = useRef<HTMLDialogElement>(null);
  const hoy = new Date().toISOString().slice(0, 10);

  // Abre o cierra el <dialog> nativo del cambio de fecha.
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (cambiando && !d.open) d.showModal();
    if (!cambiando && d.open) d.close();
  }, [cambiando]);

  // El "Copiado" del botón se quita solo a los 2 segundos.
  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(t);
  }, [copiado]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      // Solo si el navegador no deja copiar se muestra un aviso.
      await ejecutar({
        cargando: "Copiando…",
        exito: "",
        fallo: "No se pudo copiar",
        accion: async () => ({
          error: "Tu navegador no permitió copiar. Selecciona el texto y cópialo a mano.",
        }),
      });
    }
  }

  async function guardarFecha() {
    setCambiando(false);
    const ok = await ejecutar({
      cargando: "Guardando la fecha…",
      exito: "Fecha actualizada",
      fallo: "No se pudo cambiar la fecha",
      accion: () => cambiarFechaDespliegue(despliegueId, nueva),
    });
    if (!ok) setCambiando(true);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={copiar} className="boton-secundario boton-chico" aria-live="polite">
        {copiado ? "✓ Copiado" : "Copiar como texto"}
      </button>

      {puedePlanificar && (
        <>
          <ModalDocumento despliegueIds={[despliegueId]} />
          <button
            type="button"
            onClick={() => {
              setNueva(fecha);
              setCambiando(true);
            }}
            className="boton-secundario boton-chico"
          >
            Cambiar fecha
          </button>
          <button
            type="button"
            onClick={async () => {
              const seguro = await confirmar({
                titulo: "¿Marcar como desplegado?",
                mensaje:
                  `Confirmas que el despliegue del ${fechaLarga(fecha)} ya salió a producción. ` +
                  "Las ramas incluidas pasarán a «En producción» y quedará registrado en su historial.",
                textoConfirmar: "Sí, marcar como desplegado",
              });
              if (!seguro) return;
              await ejecutar({
                cargando: "Marcando como desplegado…",
                exito: "Despliegue confirmado",
                fallo: "No se pudo confirmar",
                accion: () => marcarDesplegado(despliegueId),
              });
            }}
            className="boton px-3 py-1.5 text-xs"
          >
            Marcar como desplegado
          </button>
          <button
            type="button"
            onClick={async () => {
              const seguro = await confirmar({
                titulo: "¿Cancelar el despliegue?",
                mensaje:
                  `Se cancela el despliegue del ${fechaLarga(fecha)}. Sus ramas siguen en «Lista para producción» ` +
                  "y quedan sin fecha, para que puedas asignarles otra.",
                textoConfirmar: "Sí, cancelar despliegue",
                peligro: true,
              });
              if (!seguro) return;
              await ejecutar({
                cargando: "Cancelando…",
                exito: "Despliegue cancelado",
                fallo: "No se pudo cancelar",
                accion: () => cancelarDespliegue(despliegueId),
              });
            }}
            className="boton-peligro boton-chico"
          >
            Cancelar despliegue
          </button>
        </>
      )}

      {puedePlanificar && (
        <dialog
          ref={dialogo}
          aria-labelledby={`cf-titulo-${despliegueId}`}
          className="aviso"
          onClose={() => setCambiando(false)} // Esc = cancelar
        >
          {cambiando && (
            <form
              method="dialog"
              onSubmit={(e) => {
                e.preventDefault();
                if (nueva) void guardarFecha();
              }}
              className="aviso-caja panel flex w-[min(92vw,24rem)] flex-col items-center border-t-4 border-t-slate px-6 pb-6 pt-7 text-center"
            >
              <span aria-hidden="true" className="aviso-icono border-slate text-charcoal">
                ?
              </span>
              <h2 id={`cf-titulo-${despliegueId}`} className="mt-4 text-xl font-bold">
                Cambiar la fecha
              </h2>
              <p className="mt-2 text-sm text-suave">Elige la nueva fecha de este despliegue.</p>

              <label htmlFor={`cf-${despliegueId}`} className="etiqueta-campo mt-5 self-stretch text-left">
                Nueva fecha
              </label>
              <input
                id={`cf-${despliegueId}`}
                type="date"
                min={hoy}
                required
                autoFocus
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
                className="campo mt-1"
              />

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button type="submit" disabled={!nueva || nueva === fecha} className="boton px-6 py-2.5">
                  Guardar fecha
                </button>
                <button type="button" onClick={() => setCambiando(false)} className="boton-secundario px-6 py-2.5">
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </dialog>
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
