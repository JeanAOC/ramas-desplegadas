import Link from "next/link";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, puedeEditar, esAdmin } from "@/lib/sesion";
import { ESTADOS } from "@/lib/tipos";
import { BotonSincronizar } from "@/components/BotonSincronizar";

export default async function Resumen() {
  const perfil = await perfilActual();
  const supabase = await crearClienteServidor();
  const { data: ramas, error } = await supabase.from("ramas").select("estado, motivo");

  if (error) return <ErrorEsquema />;

  const total = ramas?.length ?? 0;
  const porEstado = (v: string) => ramas?.filter((r) => r.estado === v).length ?? 0;
  // Las archivadas no cuentan como pendientes de documentar.
  const sinMotivo = ramas?.filter((r) => r.estado !== "archivada" && !r.motivo?.trim()).length ?? 0;

  return (
    <div className="max-w-5xl">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-charcoal pb-4">
        <div>
          <h1 className="titulo-pagina">Resumen</h1>
          <p className="text-sm text-suave">{total} ramas registradas en total.</p>
        </div>
        {puedeEditar(perfil) && (
          <Link href="/ramas/nueva" className="boton">
            Registrar rama
          </Link>
        )}
      </header>

      <section aria-label="Ramas por estado" className="mt-6">
        <h2 className="etiqueta-campo uppercase">Ramas por estado</h2>
        <dl className="mt-2 grid grid-cols-2 gap-px border border-borde bg-borde md:grid-cols-5">
          {ESTADOS.filter((e) => e.valor !== "archivada").map((e) => (
            <Link
              key={e.valor}
              href={`/ramas?estado=${e.valor}`}
              className="bg-superficie px-4 py-4 hover:bg-fondo"
            >
              <dt className="text-xs text-suave">{e.etiqueta}</dt>
              <dd className="mt-2 text-3xl font-bold tabular-nums">{porEstado(e.valor)}</dd>
            </Link>
          ))}
        </dl>
      </section>

      {esAdmin(perfil) && (
        <section className="panel mt-6 p-4">
          <h2 className="text-sm font-bold">GitLab</h2>
          <p className="mb-3 mt-1 text-sm text-suave">
            Revisa qué ramas registradas ya no existen o ya están en producción según GitLab.
          </p>
          <BotonSincronizar />
        </section>
      )}

      {sinMotivo > 0 && (
        <section className="panel mt-6 border-l-4 border-l-slate p-4">
          <h2 className="text-sm font-bold">Ramas por documentar</h2>
          <p className="mt-1 text-sm text-suave">
            {sinMotivo} {sinMotivo === 1 ? "rama no tiene" : "ramas no tienen"} escrito el motivo por el que
            se crearon.
          </p>
          <Link
            href="/ramas?motivo=falta"
            className="boton-secundario mt-1"
          >
            Ver ramas sin motivo
          </Link>
        </section>
      )}
    </div>
  );
}

function ErrorEsquema() {
  return (
    <div role="alert" className="panel max-w-xl border-l-4 border-l-peligro p-5">
      <h1 className="font-bold">Falta preparar la base de datos</h1>
      <p className="mt-1 text-sm text-suave">
        Ejecuta el archivo <span className="font-mono">supabase/schema.sql</span> en el SQL Editor de
        Supabase y recarga esta página.
      </p>
    </div>
  );
}
