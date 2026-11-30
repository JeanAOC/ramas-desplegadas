"use client";

import Link from "next/link";
import { useAvisos } from "@/components/Avisos";

// Enlace que muestra "cargando" mientras llega la página nueva (útil cuando tarda, como con GitLab).
export function EnlaceCarga({
  href,
  texto = "Cargando…",
  children,
  ...resto
}: Omit<React.ComponentProps<typeof Link>, "href"> & { href: string; texto?: string }) {
  const { navegar } = useAvisos();

  return (
    <Link
      href={href}
      onClick={(e) => {
        // Respeta Ctrl/Cmd/Shift/clic central: abrir en pestaña nueva sigue funcionando.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navegar(href, texto);
      }}
      {...resto}
    >
      {children}
    </Link>
  );
}
