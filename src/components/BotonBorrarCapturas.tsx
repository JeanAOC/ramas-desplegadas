"use client";

import { borrarCapturasDia } from "@/app/(app)/despliegues/documento-acciones";
import { useAvisos } from "@/components/Avisos";

// Borra las capturas guardadas de un día cuando ya no se va a generar más ese documento.
export function BotonBorrarCapturas({ fecha, cantidad }: { fecha: string; cantidad: number }) {
  const { ejecutar, confirmar } = useAvisos();

  async function alPulsar() {
    const seguro = await confirmar({
      titulo: "¿Borrar las capturas guardadas?",
      mensaje:
        `Se borran las ${cantidad} capturas guardadas de este día. Los documentos ya descargados no cambian, ` +
        "pero si quieres generar el documento otra vez tendrás que volver a subirlas.",
      textoConfirmar: "Sí, borrar las capturas",
      peligro: true,
    });
    if (!seguro) return;
    await ejecutar({
      cargando: "Borrando las capturas…",
      exito: "Capturas borradas",
      fallo: "No se pudieron borrar las capturas",
      accion: () => borrarCapturasDia(fecha),
    });
  }

  return (
    <button type="button" onClick={alPulsar} className="boton-peligro boton-chico">
      Borrar capturas guardadas ({cantidad})
    </button>
  );
}
