import { notFound, redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, puedeEditar, esAdmin } from "@/lib/sesion";
import { FormularioEditarRama, type Encargable } from "@/components/FormularioEditarRama";

export default async function EditarRama({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const perfil = await perfilActual();
  if (!puedeEditar(perfil)) redirect("/ramas");

  const supabase = await crearClienteServidor();
  const [{ data: rama }, { data: personas }] = await Promise.all([
    supabase
      .from("ramas")
      .select(
        "id, nombre, motivo, numero_caso, tiene_plan, proyecto:proyectos(nombre), encargados:ramas_encargados(perfil_id, nombre)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("perfiles").select("id, nombre").order("nombre"),
  ]);
  if (!rama) notFound();

  const r = rama as unknown as {
    id: string;
    nombre: string;
    motivo: string | null;
    numero_caso: string | null;
    tiene_plan: boolean;
    proyecto: { nombre: string } | null;
    encargados: { perfil_id: string | null; nombre: string }[];
  };

  // Personas con cuenta + encargados que vienen del Excel y no tienen cuenta (se conservan por nombre).
  const conCuenta = new Set((personas ?? []).map((p) => p.id));
  const nombresConCuenta = new Set((personas ?? []).map((p) => p.nombre.toLowerCase()));
  const marcadosPorId = new Set(r.encargados.map((e) => e.perfil_id).filter(Boolean) as string[]);
  const marcadosPorNombre = new Set(r.encargados.map((e) => e.nombre.toLowerCase()));

  const encargables: Encargable[] = [
    ...(personas ?? []).map((p) => ({
      valor: p.id,
      nombre: p.nombre,
      marcado: marcadosPorId.has(p.id) || marcadosPorNombre.has(p.nombre.toLowerCase()),
    })),
    ...r.encargados
      .filter((e) => (!e.perfil_id || !conCuenta.has(e.perfil_id)) && !nombresConCuenta.has(e.nombre.toLowerCase()))
      .map((e) => ({ valor: `n:${e.nombre}`, nombre: `${e.nombre} (sin cuenta)`, marcado: true })),
  ];

  return (
    <div>
      <header className="max-w-2xl border-b-2 border-charcoal pb-4">
        <h1 className="titulo-pagina">Editar rama</h1>
        <p className="text-sm text-suave">Corrige el motivo o los encargados.</p>
      </header>
      <FormularioEditarRama
        ramaId={r.id}
        nombre={r.nombre}
        proyecto={r.proyecto?.nombre ?? ""}
        motivo={r.motivo ?? ""}
        numeroCaso={r.numero_caso ?? ""}
        tienePlan={r.tiene_plan}
        encargables={encargables}
        puedeQuitar={esAdmin(perfil)}
      />
    </div>
  );
}
