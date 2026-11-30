import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, puedeEditar } from "@/lib/sesion";
import { FormularioRama } from "@/components/FormularioRama";

export default async function NuevaRama({
  searchParams,
}: {
  searchParams: Promise<{ proyecto?: string; nombre?: string }>;
}) {
  const { proyecto, nombre } = await searchParams;
  const perfil = await perfilActual();
  if (!puedeEditar(perfil)) redirect("/ramas");

  const supabase = await crearClienteServidor();
  const [{ data: proyectos }, { data: personas }] = await Promise.all([
    supabase.from("proyectos").select("id, nombre").order("nombre"),
    supabase.from("perfiles").select("id, nombre").order("nombre"),
  ]);

  return (
    <div>
      <header className="max-w-2xl border-b-2 border-charcoal pb-4">
        <h1 className="titulo-pagina">Registrar rama</h1>
        <p className="text-sm text-suave">Quedará a tu nombre como solicitante.</p>
      </header>
      <FormularioRama
        proyectos={proyectos ?? []}
        personas={personas ?? []}
        yoId={perfil.id}
        proyectoInicial={proyecto ?? ""}
        nombreInicial={nombre ?? ""}
      />
    </div>
  );
}
