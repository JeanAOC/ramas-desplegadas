"use client";

import { contarRamasAntiguas, pasarAntiguasAProduccion } from "@/app/(app)/gitlab/acciones";
import { useAvisos } from "@/components/Avisos";

const textoPlazo = (dias: number) =>
  dias === 0 ? "sin antigüedad mínima" : `con más de ${dias} días`;

export function BotonRamasAntiguas() {
  const { ejecutar, confirmar, elegirPlazo } = useAvisos();

  async function alPulsar() {
    const dias = await elegirPlazo({
      titulo: "Pasar ramas a «En producción»",
      mensaje:
        "Pasa a «En producción» las ramas registradas que GitLab indica que ya están mezcladas a producción. " +
        "Antes de cambiar nada te mostraré cuántas son.",
      etiqueta: "Antigüedad mínima de las ramas",
      avisoSinMinimo:
        "Sin mínimo también entran ramas recién creadas desde producción que aún no tienen cambios propios.",
      textoConfirmar: "Buscar ramas",
    });
    if (dias === null) return;

    let cuantas = 0;
    const ok = await ejecutar({
      cargando: "Buscando ramas…",
      exito: "",
      fallo: "No se pudo consultar",
      sinExito: true,
      accion: async () => {
        const n = await contarRamasAntiguas(dias);
        if (n === null) return { error: "No se pudieron consultar las ramas." };
        cuantas = n;
        return { error: null };
      },
    });
    if (!ok) return;

    if (cuantas === 0) {
      await ejecutar({
        cargando: "Buscando ramas…",
        exito: "Nada por pasar",
        accion: async () => ({
          error: null,
          mensaje: `No hay ramas ${textoPlazo(dias)} que GitLab marque como ya mezcladas. Si acabas de mezclar alguna, sincroniza primero.`,
        }),
      });
      return;
    }

    const confirmado = await confirmar({
      titulo: `Pasar ${cuantas} ramas a «En producción»`,
      mensaje: `Son ramas ${textoPlazo(dias)} que GitLab indica que ya están mezcladas a producción. Cada cambio queda en el historial.`,
      textoConfirmar: `Pasar ${cuantas} a producción`,
    });
    if (!confirmado) return;

    await ejecutar({
      cargando: "Actualizando ramas…",
      exito: "Ramas actualizadas",
      fallo: "No se pudo actualizar",
      accion: () => pasarAntiguasAProduccion(dias),
    });
  }

  return (
    <button type="button" onClick={alPulsar} className="boton-secundario">
      Pasar ramas a producción
    </button>
  );
}
