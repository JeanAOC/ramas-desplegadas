import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual } from "@/lib/sesion";
import { ROLES } from "@/lib/tipos";
import { fechaLarga } from "@/lib/fechas";
import { FormularioPerfil } from "@/components/FormularioPerfil";

const DESCRIPCION_ROL: Record<string, string> = {
  lector: "Puedes ver el tablero y las ramas.",
  editor: "Registras ramas y cambias el estado de las tuyas.",
  administrador: "Tienes todos los permisos, incluidos usuarios y despliegues.",
};

export default async function MiPerfil() {
  const perfil = await perfilActual();
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("perfiles").select("creado_en").eq("id", perfil.id).maybeSingle();
  const rol = ROLES.find((r) => r.valor === perfil.rol)?.etiqueta ?? perfil.rol;

  return (
    <div>
      <header className="max-w-2xl border-b-2 border-charcoal pb-4">
        <h1 className="titulo-pagina">Mi perfil</h1>
        <p className="text-sm text-suave">Tus datos en la app.</p>
      </header>
      <FormularioPerfil
        nombre={perfil.nombre}
        email={perfil.email}
        rol={rol}
        descripcionRol={DESCRIPCION_ROL[perfil.rol] ?? ""}
        creado={data?.creado_en ? fechaLarga(String(data.creado_en).slice(0, 10)) : null}
      />
    </div>
  );
}
