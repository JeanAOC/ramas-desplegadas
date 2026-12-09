"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icono, type EnlaceNav } from "@/components/iconos";

// Menú vertical: se usa en la barra lateral (escritorio) y dentro del panel del celular.
// Compacto = solo íconos (con el nombre como ayuda al pasar el cursor).
export function Navegacion({
  enlaces,
  compacto = false,
  alNavegar,
}: {
  enlaces: EnlaceNav[];
  compacto?: boolean;
  /** Se llama al elegir una opción (el panel del celular lo usa para cerrarse). */
  alNavegar?: () => void;
}) {
  const ruta = usePathname();

  return (
    <nav aria-label="Principal" className="flex flex-col">
      {enlaces.map((e) => {
        // "Ramas" no debe quedar marcada cuando se está en una subpágina con su propio enlace
        const hayMasEspecifico = enlaces.some(
          (o) => o.href !== e.href && o.href.startsWith(e.href) && ruta.startsWith(o.href),
        );
        const activo = e.href === "/" ? ruta === "/" : ruta.startsWith(e.href) && !hayMasEspecifico;
        return (
          <Link
            key={e.href}
            href={e.href}
            onClick={alNavegar}
            title={compacto ? e.texto : undefined}
            aria-label={compacto ? e.texto : undefined}
            aria-current={activo ? "page" : undefined}
            className={`flex items-center gap-3 border-l-4 py-3 text-[14px] md:py-2.5 md:text-[13px] ${
              compacto ? "justify-center px-0" : "px-5"
            } ${
              activo
                ? "border-white bg-white/10 font-bold text-white"
                : "border-transparent text-white/80 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icono nombre={e.icono} />
            {!compacto && <span className="truncate">{e.texto}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
