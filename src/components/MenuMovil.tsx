"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Navegacion } from "@/components/Navegacion";
import { BotonSalir } from "@/components/BotonSalir";
import type { EnlaceNav } from "@/components/iconos";

// Menú de hamburguesa para celular: botón ☰ + panel lateral que se abre y se cierra.
// Usa <dialog> nativo: bloquea lo de atrás, atrapa el foco y se cierra con Esc.
export function MenuMovil({
  enlaces,
  nombre,
  email,
  rol,
}: {
  enlaces: EnlaceNav[];
  nombre: string;
  email: string;
  rol: string | undefined;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);

  function abrir() {
    dialogo.current?.showModal();
    setAbierto(true);
  }
  const cerrar = () => dialogo.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        aria-label="Abrir menú"
        aria-expanded={abierto}
        aria-controls="menu-movil"
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-white/30 text-white hover:bg-white/10 md:hidden"
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      <dialog
        ref={dialogo}
        id="menu-movil"
        aria-label="Menú principal"
        className="menu-movil md:hidden"
        onClose={() => setAbierto(false)}
        // Tocar fuera del panel (en el fondo oscuro) lo cierra.
        onClick={(e) => {
          if (e.target === dialogo.current) cerrar();
        }}
      >
        <div className="flex h-full flex-col bg-charcoal text-white">
          <div className="flex items-start justify-between gap-3 border-b border-white/15 px-5 py-4">
            <div>
              <p className="text-[15px] font-bold tracking-tight">Registro de ramas</p>
              <p className="mt-0.5 text-xs text-white/70">Control de despliegues</p>
            </div>
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar menú"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center border border-white/30 text-white hover:bg-white/10"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <line x1="5" y1="5" x2="19" y2="19" />
                <line x1="19" y1="5" x2="5" y2="19" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-2">
            <Navegacion enlaces={enlaces} alNavegar={cerrar} />
          </div>

          <div className="border-t border-white/15 px-5 py-4">
            <p className="truncate text-[13px] font-bold">{nombre}</p>
            <p className="truncate text-xs text-white/70">{email}</p>
            <p className="mt-0.5 text-xs text-white/70">{rol}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 [&_button]:!border-white/40 [&_button]:!bg-transparent [&_button]:!text-white [&_button:hover]:!bg-white/10">
              <Link
                href="/perfil"
                onClick={cerrar}
                className="border border-white/40 px-3 py-[0.3rem] text-xs font-bold text-white hover:bg-white/10"
              >
                Mi perfil
              </Link>
              <BotonSalir />
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
