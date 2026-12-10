"use client";

import { registrarYaEnProduccion } from "@/app/(app)/gitlab/acciones";
import { useAvisos } from "@/components/Avisos";

export function BotonYaEnProduccion() {
  const { ejecutar, elegirPlazo } = useAvisos();

  async function alPulsar() {
    const dias = await elegirPlazo({
      titulo: "Registrar las ramas ya desplegadas",
      mensaje:
        "Se revisan en GitLab las ramas sin registrar. Las que ya estén mezcladas a producción quedan " +
        "registradas como «En producción», sin motivo, y dejan de aparecer aquí. Puede tardar un poco.",
      etiqueta: "Antigüedad mínima (según su último commit)",
      avisoSinMinimo:
        "Sin mínimo también entran ramas recién creadas desde producción que aún no tienen cambios propios.",
      textoConfirmar: "Revisar y registrar",
    });
    if (dias === null) return;

    await ejecutar({
      cargando: "Revisando ramas en GitLab…",
      exito: "Revisión terminada",
      fallo: "No se pudo completar",
      accion: () => registrarYaEnProduccion(dias),
    });
  }

  return (
    <button type="button" onClick={alPulsar} className="boton-secundario">
      Registrar las que ya están en producción
    </button>
  );
}
