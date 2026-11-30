"use client";

import { ROLES } from "@/lib/tipos";
import { cambiarRol } from "@/app/(app)/usuarios/acciones";
import { useAvisos } from "@/components/Avisos";

export function SelectorRol({ perfilId, rol, esYo }: { perfilId: string; rol: string; esYo: boolean }) {
  const { ejecutar } = useAvisos();

  return (
    <select
      aria-label="Rol del usuario"
      defaultValue={rol}
      disabled={esYo}
      onChange={async (e) => {
        const selector = e.target;
        const nuevo = selector.value;
        const ok = await ejecutar({
          cargando: "Guardando el rol…",
          exito: "Rol actualizado",
          fallo: "No se pudo cambiar el rol",
          accion: () => cambiarRol(perfilId, nuevo),
        });
        if (!ok) selector.value = rol;
      }}
      className="campo-chico py-1.5 text-sm disabled:opacity-60"
    >
      {ROLES.map((r) => (
        <option key={r.valor} value={r.valor}>{r.etiqueta}</option>
      ))}
    </select>
  );
}
