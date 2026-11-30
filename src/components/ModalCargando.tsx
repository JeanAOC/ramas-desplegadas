"use client";

import { useEffect, useRef } from "react";

// Modal de "cargando" para cuando Next está preparando una pantalla nueva (loading.tsx).
// Se abre al aparecer y se cierra solo cuando la pantalla ya está lista (se desmonta).
export function ModalCargando({ titulo = "Cargando…" }: { titulo?: string }) {
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="cargando-titulo"
      onCancel={(e) => e.preventDefault()} // no se puede cerrar con Esc mientras carga
      className="aviso"
    >
      <div
        role="status"
        className="aviso-caja panel flex w-[min(92vw,24rem)] flex-col items-center border-t-4 border-t-slate px-6 pb-7 pt-7 text-center"
      >
        <span aria-hidden="true" className="flex h-20 w-20 items-center justify-center">
          <span className="aviso-spinner aviso-spinner-grande" />
        </span>
        <h2 id="cargando-titulo" className="mt-4 text-xl font-bold">
          {titulo}
        </h2>
        <p className="mt-2 text-sm text-suave">Por favor espere.</p>
      </div>
    </dialog>
  );
}
