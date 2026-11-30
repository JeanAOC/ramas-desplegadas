import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import type { Perfil } from "@/lib/tipos";

// Devuelve el perfil del usuario con sesión, o lo manda a /entrar.
export async function perfilActual(): Promise<Perfil> {
  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/entrar");

  const { data } = await supabase
    .from("perfiles")
    .select("id, email, nombre, rol")
    .eq("id", user.id)
    .single();

  // Si el esquema aún no está cargado o el perfil no existe, se trata como lector.
  return (
    (data as Perfil | null) ?? {
      id: user.id,
      email: user.email ?? "",
      nombre: user.email?.split("@")[0] ?? "Usuario",
      rol: "lector",
    }
  );
}

export const puedeEditar = (p: Perfil) =>
  p.rol === "editor" || p.rol === "administrador";
export const esAdmin = (p: Perfil) => p.rol === "administrador";
