"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ESTADOS } from "@/lib/tipos";
import { consultarRama, gitlabConfigurado, urlRama } from "@/lib/gitlab";
import { validarCaso, validarPlan } from "@/lib/casos";

export async function cambiarEstado(ramaId: string, estadoNuevo: string) {
  if (!ESTADOS.some((e) => e.valor === estadoNuevo)) {
    return { error: "Estado no válido." };
  }
  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión expiró. Vuelve a entrar." };

  const { data: actual } = await supabase
    .from("ramas")
    .select("estado")
    .eq("id", ramaId)
    .single();

  // RLS decide si puede: si no es suya, la actualización no afecta filas.
  const { data, error } = await supabase
    .from("ramas")
    .update({ estado: estadoNuevo })
    .eq("id", ramaId)
    .select("id");

  if (error) return { error: "No se pudo guardar el cambio. Inténtalo de nuevo." };
  if (!data?.length) return { error: "No tienes permiso para cambiar esta rama." };

  await supabase.from("historial_estados").insert({
    rama_id: ramaId,
    estado_anterior: actual?.estado ?? null,
    estado_nuevo: estadoNuevo,
    por: user.id,
  });

  revalidatePath("/ramas");
  revalidatePath("/");
  return { error: null };
}

/**
 * Corrige una rama ya registrada: el motivo (puede quedar vacío) y los encargados.
 * Cada encargado llega como id de perfil, o "n:Nombre" si es una persona sin cuenta (viene del Excel).
 * RLS decide quién puede: administrador, o editor si la rama es suya.
 */
export async function editarRama(
  ramaId: string,
  datos: FormData,
): Promise<{ error: string | null; mensaje?: string }> {
  const motivo = String(datos.get("motivo") ?? "").trim();
  const elegidos = datos.getAll("encargados").map(String);
  if (motivo && motivo.length < 10)
    return { error: "El motivo es muy corto (mínimo 10 caracteres). Si quieres quitarlo, déjalo vacío." };

  const { caso, error: errorCaso } = validarCaso(datos.get("numero_caso"));
  if (errorCaso) return { error: errorCaso };
  const tienePlan = datos.get("tiene_plan") === "on";
  const errorPlan = validarPlan(tienePlan, caso);
  if (errorPlan) return { error: errorPlan };

  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión expiró. Vuelve a entrar." };

  const { data: actualizada, error } = await supabase
    .from("ramas")
    .update({ motivo: motivo || null, numero_caso: caso, tiene_plan: tienePlan })
    .eq("id", ramaId)
    .select("id");
  if (error) return { error: "No se pudo guardar el cambio. Inténtalo de nuevo." };
  if (!actualizada?.length) return { error: "No tienes permiso para editar esta rama." };

  const ids = elegidos.filter((v) => !v.startsWith("n:"));
  const { data: perfiles } = ids.length
    ? await supabase.from("perfiles").select("id, nombre").in("id", ids)
    : { data: [] as { id: string; nombre: string }[] };

  const filas = [
    ...(perfiles ?? []).map((p) => ({ rama_id: ramaId, perfil_id: p.id, nombre: p.nombre })),
    ...elegidos
      .filter((v) => v.startsWith("n:"))
      .map((v) => ({ rama_id: ramaId, perfil_id: null, nombre: v.slice(2) })),
  ];

  const { error: eBorrar } = await supabase.from("ramas_encargados").delete().eq("rama_id", ramaId);
  if (eBorrar) return { error: "Se guardó el motivo, pero no se pudieron actualizar los encargados." };
  if (filas.length) {
    const { error: eIns } = await supabase.from("ramas_encargados").insert(filas);
    if (eIns) return { error: "Se guardó el motivo, pero no se pudieron guardar los encargados." };
  }

  revalidatePath("/ramas");
  revalidatePath("/");
  return { error: null, mensaje: motivo ? "Los cambios quedaron guardados." : "Se quitó el motivo de la rama." };
}

/** Quita una rama del registro (por ejemplo, si se registró por error). Solo administradores. */
export async function quitarRama(ramaId: string): Promise<{ error: string | null; mensaje?: string }> {
  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión expiró. Vuelve a entrar." };

  // RLS: solo un administrador puede borrar; si no, no se afecta ninguna fila.
  const { data, error } = await supabase.from("ramas").delete().eq("id", ramaId).select("id");
  if (error) return { error: "No se pudo quitar la rama. Inténtalo de nuevo." };
  if (!data?.length) return { error: "Solo un administrador puede quitar ramas del registro." };

  revalidatePath("/ramas");
  revalidatePath("/ramas/por-documentar");
  revalidatePath("/despliegues");
  revalidatePath("/");
  return { error: null, mensaje: "Si la rama sigue en GitLab, ya puedes verla en «Por documentar»." };
}

export async function crearRama(datos: FormData): Promise<{ error: string | null; mensaje?: string }> {
  const proyectoId = String(datos.get("proyecto") ?? "");
  const nombre = String(datos.get("nombre") ?? "").trim();
  const motivo = String(datos.get("motivo") ?? "").trim();
  const encargados = datos.getAll("encargados").map(String);

  if (!proyectoId) return { error: "Elige el proyecto." };
  if (!nombre) return { error: "Escribe el nombre de la rama." };
  if (motivo.length < 10)
    return { error: "Cuenta en una frase por qué se creó la rama (mínimo 10 caracteres)." };
  if (!encargados.length) return { error: "Elige al menos un encargado." };

  const { caso, error: errorCaso } = validarCaso(datos.get("numero_caso"));
  if (errorCaso) return { error: errorCaso };
  const tienePlan = datos.get("tiene_plan") === "on";
  const errorPlan = validarPlan(tienePlan, caso);
  if (errorPlan) return { error: errorPlan };

  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión expiró. Vuelve a entrar." };

  const [{ data: proyecto }, { data: yo }, { data: lista }] = await Promise.all([
    supabase.from("proyectos").select("gitlab_path").eq("id", proyectoId).single(),
    supabase.from("perfiles").select("nombre").eq("id", user.id).single(),
    supabase.from("perfiles").select("id, nombre").in("id", encargados),
  ]);
  if (!proyecto) return { error: "No encontramos ese proyecto." };

  // El proyecto y la rama vienen de GitLab: se comprueba aquí, en el servidor, que la rama existe de verdad
  // (la pantalla ya lo limita, pero esto evita que se registren nombres inventados).
  let existeEnGitlab: boolean | null = null;
  if (gitlabConfigurado()) {
    const consulta = await consultarRama(proyecto.gitlab_path, nombre);
    if (consulta.estado === "no_existe")
      return { error: "Esa rama no existe en GitLab en el proyecto elegido. Elige una de la lista." };
    if (consulta.estado === "error")
      return { error: "No se pudo verificar la rama en GitLab. Inténtalo de nuevo en un momento." };
    existeEnGitlab = true;
  }

  const { data: rama, error } = await supabase
    .from("ramas")
    .insert({
      proyecto_id: proyectoId,
      nombre,
      motivo,
      solicitante: yo?.nombre ?? null,
      solicitante_id: user.id,
      fecha_creacion: new Date().toISOString().slice(0, 10),
      url: urlRama(proyecto.gitlab_path, nombre),
      numero_caso: caso,
      tiene_plan: tienePlan,
      existe_en_gitlab: existeEnGitlab,
      origen: "manual",
      creado_por: user.id,
    })
    .select("id")
    .single();

  if (error) {
    return {
      error:
        error.code === "23505"
          ? "Esa rama ya está registrada en este proyecto."
          : "No se pudo registrar la rama. Revisa que tengas rol de Editor.",
    };
  }

  await supabase.from("ramas_encargados").insert(
    (lista ?? []).map((p) => ({ rama_id: rama.id, perfil_id: p.id, nombre: p.nombre })),
  );
  await supabase.from("historial_estados").insert({
    rama_id: rama.id,
    estado_nuevo: "creada",
    por: user.id,
    nota: "Rama registrada",
  });

  revalidatePath("/ramas");
  revalidatePath("/ramas/por-documentar");
  revalidatePath("/");
  return { error: null, mensaje: `La rama ${nombre} quedó registrada.` };
}
