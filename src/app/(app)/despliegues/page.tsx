import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, esAdmin } from "@/lib/sesion";
import { fechaLarga, diasHasta } from "@/lib/fechas";
import { PlanificadorDespliegue, type RamaLista } from "@/components/PlanificadorDespliegue";
import { AccionesDespliegue, BotonQuitarRama } from "@/components/AccionesDespliegue";
import { EnlaceCarga } from "@/components/EnlaceCarga";

type RamaEnDespliegue = {
  id: string;
  nombre: string;
  motivo: string | null;
  proyecto: { nombre: string } | null;
};
type Despliegue = {
  id: string;
  fecha: string;
  ramas: { rama: RamaEnDespliegue | null }[];
};

function cuando(fecha: string) {
  const d = diasHasta(fecha);
  if (d === 0) return "Hoy";
  if (d === 1) return "Mañana";
  if (d > 1) return `En ${d} días`;
  return `Hace ${-d} ${d === -1 ? "día" : "días"} (pendiente de confirmar)`;
}

// Texto listo para pegar en el chat del equipo.
function comoTexto(d: Despliegue) {
  const porProyecto = new Map<string, RamaEnDespliegue[]>();
  d.ramas.forEach(({ rama }) => {
    if (!rama) return;
    const p = rama.proyecto?.nombre ?? "Sin proyecto";
    porProyecto.set(p, [...(porProyecto.get(p) ?? []), rama]);
  });
  const bloques = [...porProyecto.entries()].map(
    ([p, ramas]) =>
      `${p}\n` + ramas.map((r) => `- ${r.nombre}`).join("\n"),
  );
  return `Despliegue a producción · ${fechaLarga(d.fecha)}\n\n${bloques.join("\n\n")}`;
}

export default async function Despliegues() {
  const perfil = await perfilActual();
  const admin = esAdmin(perfil);
  const supabase = await crearClienteServidor();

  const [{ data: listasBd, error }, { data: planificadosBd }] = await Promise.all([
    supabase
      .from("ramas")
      .select("id, nombre, motivo, proyecto:proyectos(nombre), encargados:ramas_encargados(nombre)")
      .eq("estado", "lista_produccion")
      .order("nombre"),
    supabase
      .from("despliegues")
      .select("id, fecha, ramas:despliegue_ramas(rama:ramas(id, nombre, motivo, proyecto:proyectos(nombre)))")
      .eq("estado", "planificado")
      .order("fecha"),
  ]);

  if (error) {
    return (
      <p role="alert" className="text-peligro">
        No se pudieron cargar los despliegues. Revisa que el esquema esté creado en Supabase.
      </p>
    );
  }

  const planificados = (planificadosBd ?? []) as unknown as Despliegue[];
  const yaPlanificadas = new Set(
    planificados.flatMap((d) => d.ramas.map((x) => x.rama?.id).filter(Boolean) as string[]),
  );

  const sinFecha: RamaLista[] = (
    (listasBd ?? []) as unknown as {
      id: string;
      nombre: string;
      motivo: string | null;
      proyecto: { nombre: string } | null;
      encargados: { nombre: string }[];
    }[]
  )
    .filter((r) => !yaPlanificadas.has(r.id))
    .map((r) => ({
      id: r.id,
      nombre: r.nombre,
      motivo: r.motivo,
      proyecto: r.proyecto?.nombre ?? "",
      encargados: r.encargados.map((e) => e.nombre).join(", "),
    }));

  return (
    <div className="max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-charcoal pb-4">
        <div>
          <h1 className="titulo-pagina">Despliegues</h1>
          <p className="text-sm text-suave">
            Qué ramas salen a producción y cuándo.
            {!admin && " Solo un administrador puede asignar fechas."}
          </p>
        </div>
        {admin && (
          <EnlaceCarga href="/despliegues/documentos" texto="Abriendo la configuración…" className="boton-secundario">
            Configurar documentos
          </EnlaceCarga>
        )}
      </header>

      <section aria-labelledby="proximos" className="mt-6">
        <h2 id="proximos" className="mb-2 text-sm font-bold">
          Próximos despliegues <span className="font-normal text-suave">· {planificados.length}</span>
        </h2>

        {planificados.length === 0 ? (
          <p className="border border-dashed border-slate p-6 text-suave">
            Todavía no hay despliegues con fecha. Asigna una fecha a las ramas de abajo.
          </p>
        ) : (
          <div className="space-y-4">
            {planificados.map((d) => {
              const ramas = d.ramas.flatMap((x) => (x.rama ? [x.rama] : []));
              return (
                <article key={d.id} className="panel border-l-4 border-l-charcoal">
                  <header className="flex flex-wrap items-start justify-between gap-3 border-b border-borde-suave px-4 py-3">
                    <div>
                      <h3 className="text-base font-bold first-letter:uppercase">{fechaLarga(d.fecha)}</h3>
                      <p className="text-xs text-suave">
                        {cuando(d.fecha)} · {ramas.length} {ramas.length === 1 ? "rama" : "ramas"}
                      </p>
                    </div>
                    <AccionesDespliegue
                      despliegueId={d.id}
                      fecha={d.fecha}
                      texto={comoTexto(d)}
                      puedePlanificar={admin}
                    />
                  </header>
                  <ul className="divide-y divide-borde-suave">
                    {ramas.map((r) => (
                      <li key={r.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                        <div className="min-w-0">
                          <p className="font-mono text-[13px] font-bold">{r.nombre}</p>
                          <p className="text-xs text-suave">{r.proyecto?.nombre}</p>
                          {r.motivo?.trim() && <p className="mt-0.5 text-sm">{r.motivo}</p>}
                        </div>
                        {admin && <BotonQuitarRama despliegueId={d.id} ramaId={r.id} nombre={r.nombre} />}
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="sin-fecha" className="mt-10">
        <h2 id="sin-fecha" className="mb-2 text-sm font-bold">
          Listas para producción, sin fecha{" "}
          <span className="font-normal text-suave">· {sinFecha.length}</span>
        </h2>
        <PlanificadorDespliegue ramas={sinFecha} puedePlanificar={admin} />
      </section>
    </div>
  );
}
