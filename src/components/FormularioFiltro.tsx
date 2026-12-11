"use client";

import { usePathname, useSearchParams } from "next/navigation";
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
  const consulta = useSearchParams().toString();
  const { navegar } = useAvisos();

  return (
    <form
      // Al cambiar la dirección (filtrar o «Limpiar») se vuelve a crear el formulario,
      // para que los campos muestren de nuevo lo que dice la dirección y no lo que se había escrito.
      key={consulta}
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
