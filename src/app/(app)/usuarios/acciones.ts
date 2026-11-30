"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ROLES } from "@/lib/tipos";

export async function cambiarRol(perfilId: string, rol: string) {
  if (!ROLES.some((r) => r.valor === rol)) return { error: "Rol no válido." };

  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión expiró. Vuelve a entrar." };
  if (user.id === perfilId) return { error: "No puedes cambiar tu propio rol." };

  // RLS: solo un administrador puede actualizar perfiles.
  const { data, error } = await supabase
    .from("perfiles")
    .update({ rol })
    .eq("id", perfilId)
    .select("id");
  if (error || !data?.length) return { error: "No tienes permiso para cambiar roles." };

  revalidatePath("/usuarios");
  return { error: null };
}
