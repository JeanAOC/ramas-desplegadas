"use client";

import { useState } from "react";
import { Navegacion } from "@/components/Navegacion";
import { BotonSalir } from "@/components/BotonSalir";
import { MenuMovil } from "@/components/MenuMovil";
import { EnlaceCarga } from "@/components/EnlaceCarga";
import type { EnlaceNav } from "@/components/iconos";

// Estructura de las pantallas con sesión:
//   - Barra superior de ancho completo: botón ☰ y nombre de la app a la izquierda, la persona a la derecha.
//   - Debajo: barra lateral y contenido.
// En escritorio el ☰ alterna la barra lateral entre completa y compacta (solo íconos); el contenido
// ocupa el ancho que quede, y la elección se recuerda en una cookie.
// En celular el ☰ abre un panel lateral (MenuMovil).
export function Cascaron({
  enlaces,
  nombre,
  email,
  rol,
  iniciales,
  compactoInicial,
  children,
}: {
  enlaces: EnlaceNav[];
  nombre: string;
  email: string;
  rol: string | undefined;
  iniciales: string;
  compactoInicial: boolean;
  children: React.ReactNode;
}) {
  const [compacto, setCompacto] = useState(compactoInicial);

  function alternar() {
    const nuevo = !compacto;
    setCompacto(nuevo);
    // Una cookie (y no localStorage) permite que el servidor dibuje ya el menú como se dejó, sin parpadeo.
    document.cookie = `menu=${nuevo ? "compacto" : "completo"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 bg-charcoal-oscuro px-3 text-white md:px-4">
        <div className="flex min-w-0 items-center gap-3">
          {/* Celular: abre el panel lateral */}
          <div className="md:hidden">
            <MenuMovil enlaces={enlaces} nombre={nombre} email={email} rol={rol} />
          </div>
          {/* Escritorio: achica o agranda la barra lateral */}
          <button
            type="button"
            onClick={alternar}
            aria-label={compacto ? "Expandir el menú" : "Contraer el menú"}
            aria-pressed={compacto}
            title={compacto ? "Expandir el menú" : "Contraer el menú"}
            className="hidden h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-white/30 text-white hover:bg-white/10 md:flex"
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-bold tracking-tight">Registro de ramas</p>
            <p className="hidden truncate text-xs text-white/70 md:block">Control de despliegues</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Tu nombre e iniciales llevan a "Mi perfil" */}
          <EnlaceCarga
            href="/perfil"
            texto="Abriendo tu perfil…"
            title="Mi perfil"
            aria-label={`Mi perfil: ${nombre}`}
            className="flex min-w-0 items-center gap-3 px-1.5 py-1 hover:bg-white/10"
          >
            <span className="hidden min-w-0 text-right leading-tight md:block">
              <span className="block truncate text-[13px] font-bold">{nombre}</span>
              <span className="block truncate text-xs text-white/70">
                {rol} · {email}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center bg-white text-xs font-bold text-charcoal"
            >
              {iniciales}
            </span>
          </EnlaceCarga>
          <div className="hidden md:block">
            <BotonSalir />
          </div>
        </div>
      </header>

      <div
        className={`grid flex-1 grid-cols-1 transition-[grid-template-columns] duration-200 motion-reduce:transition-none ${
          compacto ? "md:grid-cols-[4rem_minmax(0,1fr)]" : "md:grid-cols-[15rem_minmax(0,1fr)]"
        }`}
      >
        {/* Barra lateral: solo en pantallas medianas y grandes; queda fija debajo de la barra superior */}
        <aside className="hidden overflow-hidden bg-charcoal py-2 text-white md:sticky md:top-14 md:block md:h-[calc(100vh-3.5rem)]">
          <Navegacion enlaces={enlaces} compacto={compacto} />
        </aside>

        <main className="min-w-0 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
