// Número de caso y si tiene plan de trabajo. El estado nunca depende solo del color: lleva texto.
export function InsigniaCaso({
  numeroCaso,
  tienePlan,
}: {
  numeroCaso: string | null;
  tienePlan: boolean;
}) {
  if (!numeroCaso && !tienePlan) return null;

  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {numeroCaso && (
        <span className="border border-slate px-1.5 py-0.5 font-mono text-[11px] font-bold">
          Caso {numeroCaso}
        </span>
      )}
      {tienePlan ? (
        <span className="bg-e-prod-bg px-1.5 py-0.5 text-[11px] font-bold text-e-prod-fg">
          Con plan de trabajo
        </span>
      ) : (
        // "Sin plan" solo tiene sentido cuando ya hay un caso: sin caso no hay nada que planear.
        numeroCaso && (
          <span className="bg-e-qa1-bg px-1.5 py-0.5 text-[11px] font-bold text-e-qa1-fg">
            Sin plan de trabajo
          </span>
        )
      )}
    </p>
  );
}
