"use client";

import { sincronizarGitlab } from "@/app/(app)/gitlab/acciones";
import { useAvisos } from "@/components/Avisos";

export function BotonSincronizar() {
  const { ejecutar } = useAvisos();

  return (
    <button
      type="button"
      onClick={() =>
        ejecutar({
          cargando: "Leyendo GitLab…",
          exito: "Sincronización lista",
          fallo: "No se pudo sincronizar",
          accion: sincronizarGitlab,
        })
      }
      className="boton"
    >
      Sincronizar con GitLab
    </button>
  );
}
