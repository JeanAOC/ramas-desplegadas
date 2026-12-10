"use client";

import { archivarRamasBorradas, contarRamasBorradas } from "@/app/(app)/gitlab/acciones";
import { useAvisos } from "@/components/Avisos";

export function BotonRamasBorradas() {
  const { ejecutar, confirmar } = useAvisos();

  async function alPulsar() {
    let cuantas = 0;
    const ok = await ejecutar({
      cargando: "Buscando ramas borradas…",
      exito: "",
      fallo: "No se pudo consultar",
      sinExito: true,
      accion: async () => {
        const n = await contarRamasBorradas();
        if (n === null) return { error: "No se pudieron consultar las ramas." };
        cuantas = n;
        return { error: null };
      },
    });
    if (!ok) return;

    if (cuantas === 0) {
      await ejecutar({
        cargando: "Buscando ramas borradas…",
        exito: "Nada por archivar",
        accion: async () => ({
          error: null,
          mensaje: "No hay ramas registradas que ya no existan en GitLab. Si acabas de borrar alguna, sincroniza primero.",
        }),
      });
      return;
    }

    const confirmado = await confirmar({
      titulo: `Archivar ${cuantas} ramas`,
      mensaje:
        "Son ramas que ya no existen en GitLab y siguen en Creada, QA1 o QA2. Quedan archivadas con su motivo y su historial; no se elimina nada.",
      textoConfirmar: `Archivar ${cuantas}`,
    });
    if (!confirmado) return;

    await ejecutar({
      cargando: "Archivando ramas…",
      exito: "Ramas archivadas",
      fallo: "No se pudo archivar",
      accion: archivarRamasBorradas,
    });
  }

  return (
    <button type="button" onClick={alPulsar} className="boton-secundario">
      Archivar las que ya no existen
    </button>
  );
}
