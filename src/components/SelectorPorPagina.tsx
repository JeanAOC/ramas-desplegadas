"use client";

import { useAvisos } from "@/components/Avisos";

export function SelectorPorPagina({
  actual,
  opciones,
}: {
  actual: number;
  opciones: { valor: number; href: string }[];
}) {
  const { navegar } = useAvisos();

  return (
    <label className="flex items-center gap-2 text-sm text-suave">
      Por página
      <select
        value={actual}
        onChange={(e) => {
          const destino = opciones.find((o) => o.valor === Number(e.target.value));
          if (destino) navegar(destino.href, "Actualizando la lista…");
        }}
        className="campo-chico py-1 text-[13px] text-texto"
      >
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.valor}
          </option>
        ))}
      </select>
    </label>
  );
}
