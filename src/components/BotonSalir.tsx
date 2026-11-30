"use client";

import { useAvisos } from "@/components/Avisos";

export function BotonSalir() {
  const { cargandoSolo } = useAvisos();

  return (
    <form action="/auth/salir" method="post" onSubmit={() => cargandoSolo("Cerrando sesión…")}>
      <button className="boton-secundario boton-chico">
        Cerrar sesión
      </button>
    </form>
  );
}
