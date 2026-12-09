"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "@/lib/supabase/servidor";

/**
 * Cambia el nombre con el que se muestra la persona en la app.
 * El correo (viene de Microsoft) y el rol (lo da un administrador) no se tocan aquí.
 * La base de datos refuerza esto: un disparador impide que quien no es administrador cambie su rol o su correo.
 */
export async function cambiarMiNombre(
  nombre: string,
): Promise<{ error: string | null; mensaje?: string }> {
  const limpio = nombre.trim().replace(/\s+/g, " ");
  if (limpio.length < 2) return { error: "Escribe tu nombre (mínimo 2 caracteres)." };
  if (limpio.length > 80) return { error: "El nombre es muy largo (máximo 80 caracteres)." };

  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión expiró. Vuelve a entrar." };

  // Solo la fila propia: así lo exige también la regla de la base de datos.
  const { data, error } = await supabase
    .from("perfiles")
    .update({ nombre: limpio })
    .eq("id", user.id)
    .select("id");

  if (error || !data?.length) {
    return {
      error:
        "No se pudo guardar tu nombre. Si el problema sigue, avisa a un administrador (puede faltar un permiso en la base de datos).",
    };
  }

  // El nombre aparece en la barra superior de todas las pantallas.
  revalidatePath("/", "layout");
  return { error: null, mensaje: `Ahora apareces como «${limpio}».` };
}
