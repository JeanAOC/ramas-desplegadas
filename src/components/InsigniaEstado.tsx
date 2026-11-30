import { estadoInfo } from "@/lib/tipos";

// Color + texto: el estado nunca depende solo del color.
export function InsigniaEstado({ estado }: { estado: string }) {
  const e = estadoInfo(estado);
  return (
    <span className={`inline-block whitespace-nowrap px-2 py-0.5 text-xs font-bold ${e.clase}`}>
      {e.etiqueta}
    </span>
  );
}
