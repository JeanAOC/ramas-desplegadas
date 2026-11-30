import { EnlaceCarga } from "@/components/EnlaceCarga";

// Números de página con "…" cuando son muchas: 1 … 4 5 [6] 7 8 … 20
function paginasVisibles(actual: number, total: number): (number | "…")[] {
  const set = new Set([1, total, actual - 1, actual, actual + 1].filter((n) => n >= 1 && n <= total));
  if (actual <= 3) [2, 3, 4].forEach((n) => n <= total && set.add(n));
  if (actual >= total - 2) [total - 3, total - 2, total - 1].forEach((n) => n >= 1 && set.add(n));
  const orden = [...set].sort((a, b) => a - b);
  const salida: (number | "…")[] = [];
  orden.forEach((n, i) => {
    if (i > 0 && n - orden[i - 1] > 1) salida.push("…");
    salida.push(n);
  });
  return salida;
}

const celda =
  "flex h-9 min-w-9 items-center justify-center border px-2.5 text-[13px] tabular-nums";

export function Paginacion({
  pagina,
  paginas,
  total,
  porPagina,
  enlace,
  selector,
}: {
  pagina: number;
  paginas: number;
  total: number;
  porPagina: number;
  enlace: (n: number) => string;
  selector?: React.ReactNode;
}) {
  if (total === 0) return null;
  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(pagina * porPagina, total);

  return (
    <nav
      aria-label="Paginación"
      className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-borde pt-4"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <p className="text-sm text-suave">
          Mostrando <strong className="text-texto tabular-nums">{desde}–{hasta}</strong> de{" "}
          <strong className="text-texto tabular-nums">{total}</strong>
        </p>
        {selector}
      </div>

      {paginas > 1 && (
        <ul className="flex items-center gap-1">
          <li>
            {pagina > 1 ? (
              <EnlaceCarga
                href={enlace(pagina - 1)}
                aria-label="Página anterior"
                className={`${celda} border-slate bg-superficie font-bold text-charcoal hover:bg-fondo`}
              >
                ‹
              </EnlaceCarga>
            ) : (
              <span aria-hidden="true" className={`${celda} border-borde text-slate/50`}>‹</span>
            )}
          </li>

          {paginasVisibles(pagina, paginas).map((n, i) => (
            <li key={`${n}-${i}`}>
              {n === "…" ? (
                <span className={`${celda} border-transparent text-suave`}>…</span>
              ) : n === pagina ? (
                <span
                  aria-current="page"
                  className={`${celda} border-charcoal bg-charcoal font-bold text-white`}
                >
                  {n}
                </span>
              ) : (
                <EnlaceCarga
                  href={enlace(n)}
                  aria-label={`Ir a la página ${n}`}
                  className={`${celda} border-borde bg-superficie text-charcoal hover:border-slate hover:bg-fondo`}
                >
                  {n}
                </EnlaceCarga>
              )}
            </li>
          ))}

          <li>
            {pagina < paginas ? (
              <EnlaceCarga
                href={enlace(pagina + 1)}
                aria-label="Página siguiente"
                className={`${celda} border-slate bg-superficie font-bold text-charcoal hover:bg-fondo`}
              >
                ›
              </EnlaceCarga>
            ) : (
              <span aria-hidden="true" className={`${celda} border-borde text-slate/50`}>›</span>
            )}
          </li>
        </ul>
      )}
    </nav>
  );
}
