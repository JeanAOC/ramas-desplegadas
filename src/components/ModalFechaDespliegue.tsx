"use client";

import { useEffect, useRef, useState } from "react";

// Modal que aparece al dejar una rama "Lista para producción": pide la fecha de despliegue.
export function ModalFechaDespliegue({
  abierto,
  nombreRama,
  onAsignar,
  onCerrar,
}: {
  abierto: boolean;
  nombreRama: string;
  onAsignar: (fecha: string) => void;
  onCerrar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [fecha, setFecha] = useState("");
  const hoy = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="fecha-titulo"
      aria-describedby="fecha-mensaje"
      className="aviso"
      onClose={onCerrar} // Esc = "Más tarde"
    >
      {abierto && (
        <form
          method="dialog"
          onSubmit={(e) => {
            e.preventDefault();
            if (fecha) onAsignar(fecha);
          }}
          className="aviso-caja panel flex w-[min(92vw,26rem)] flex-col items-center border-t-4 border-t-slate px-6 pb-6 pt-7 text-center"
        >
          <span aria-hidden="true" className="aviso-icono border-slate text-charcoal">
            !
          </span>
          <h2 id="fecha-titulo" className="mt-4 text-xl font-bold">
            Asigna la fecha de despliegue
          </h2>
          <p id="fecha-mensaje" className="mt-2 text-sm text-suave">
            La rama <span className="font-mono font-bold text-texto">{nombreRama}</span> quedó lista para
            producción. ¿Cuándo se va a desplegar?
          </p>

          <label htmlFor="fecha-modal" className="etiqueta-campo mt-5 self-stretch text-left">
            Fecha de despliegue
          </label>
          <input
            id="fecha-modal"
            type="date"
            min={hoy}
            required
            autoFocus
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="campo mt-1"
          />

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="submit" disabled={!fecha} className="boton px-6 py-2.5">
              Asignar fecha
            </button>
            <button
              type="button"
              onClick={onCerrar}
              className="boton-secundario px-6 py-2.5"
            >
              Más tarde
            </button>
          </div>
          <p className="mt-3 text-xs text-suave">
            Si eliges «Más tarde», la rama queda en Despliegues, sin fecha.
          </p>
        </form>
      )}
    </dialog>
  );
}
