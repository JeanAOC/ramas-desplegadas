import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, esAdmin } from "@/lib/sesion";
import { SelectorRol } from "@/components/SelectorRol";
import type { Perfil } from "@/lib/tipos";

export default async function Usuarios() {
  const yo = await perfilActual();
  if (!esAdmin(yo)) redirect("/");

  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("perfiles")
    .select("id, email, nombre, rol")
    .order("nombre");
  const perfiles = (data ?? []) as Perfil[];

  return (
    <div className="max-w-3xl">
      <header className="border-b-2 border-charcoal pb-4">
        <h1 className="titulo-pagina">Usuarios y roles</h1>
        <p className="text-sm text-suave">
          Quien entra por primera vez queda como Lector. Súbelo a Editor para que pueda registrar ramas.
        </p>
      </header>

      <ul className="panel mt-5 divide-y divide-borde-suave">
        {perfiles.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-bold">{p.nombre}</p>
              <p className="truncate text-xs text-suave">{p.email}</p>
            </div>
            <SelectorRol perfilId={p.id} rol={p.rol} esYo={p.id === yo.id} />
          </li>
        ))}
      </ul>

      <dl className="mt-6 space-y-1 border-l-4 border-slate pl-4 text-sm text-suave">
        <div><dt className="inline font-bold text-texto">Lector: </dt><dd className="inline">solo ve el tablero y las ramas.</dd></div>
        <div><dt className="inline font-bold text-texto">Editor: </dt><dd className="inline">registra ramas y cambia el estado de las suyas.</dd></div>
        <div><dt className="inline font-bold text-texto">Administrador: </dt><dd className="inline">todo lo anterior, más usuarios y despliegues.</dd></div>
      </dl>
    </div>
  );
}
