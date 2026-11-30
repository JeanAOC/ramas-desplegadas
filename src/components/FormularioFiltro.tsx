"use client";

import { usePathname } from "next/navigation";
import { useAvisos } from "@/components/Avisos";

// Formulario de filtros (GET): navega sin recargar toda la página y muestra "cargando".
export function FormularioFiltro({
  children,
  className,
  texto = "Buscando…",
}: {
  children: React.ReactNode;
  className?: string;
  texto?: string;
}) {
  const ruta = usePathname();
  const { navegar } = useAvisos();

  return (
    <form
      method="get"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const params = new URLSearchParams();
        new FormData(e.currentTarget).forEach((valor, clave) => {
          if (typeof valor === "string" && valor !== "") params.append(clave, valor);
        });
        navegar(`${ruta}${params.size ? `?${params}` : ""}`, texto);
      }}
    >
      {children}
    </form>
  );
}
