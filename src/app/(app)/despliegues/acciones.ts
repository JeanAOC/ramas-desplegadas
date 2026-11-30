"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, esAdmin } from "@/lib/sesion";

type Resultado = { error: string | null; mensaje?: string };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const refrescar = () => {
  revalidatePath("/despliegues");
  revalidatePath("/ramas");
  revalidatePath("/");
};

async function soloAdmin() {
  const perfil = await perfilActual();
  return esAdmin(perfil) ? perfil : null;
}

/**
 * Asigna una fecha de despliegue a ramas que están "Lista para producción".
 * Si ya hay un despliegue planificado para esa fecha, las suma a ese; si no, lo crea.
 */
export async function asignarFecha(ramaIds: string[], fecha: string): Promise<Resultado> {
  const perfil = await soloAdmin();
  if (!perfil) return { error: "Solo un administrador puede planificar despliegues." };
  if (!FECHA.test(fecha)) return { error: "Elige una fecha válida." };
  if (!ramaIds.length) return { error: "Selecciona al menos una rama." };

  const supabase = await crearClienteServidor();

  // Solo ramas que de verdad están listas para producción.
  const { data: listas } = await supabase
    .from("ramas")
    .select("id")
    .in("id", ramaIds)
    .eq("estado", "lista_produccion");
  const ids = (listas ?? []).map((r) => r.id);
  if (!ids.length) return { error: "Esas ramas ya no están en «Lista para producción»." };

  const { data: existente } = await supabase
    .from("despliegues")
    .select("id")
    .eq("ambiente", "produccion")
    .eq("estado", "planificado")
    .eq("fecha", fecha)
    .maybeSingle();

  let despliegueId = existente?.id as string | undefined;
  if (!despliegueId) {
    const { data: nuevo, error } = await supabase
      .from("despliegues")
      .insert({ ambiente: "produccion", fecha, creado_por: perfil.id })
      .select("id")
      .single();
    if (error || !nuevo) return { error: "No se pudo crear el despliegue. Inténtalo de nuevo." };
    despliegueId = nuevo.id;
  }

  const { error } = await supabase
    .from("despliegue_ramas")
    .upsert(
      ids.map((rama_id) => ({ despliegue_id: despliegueId!, rama_id })),
      { onConflict: "despliegue_id,rama_id", ignoreDuplicates: true },
    );
  if (error) return { error: "No se pudieron asignar las ramas al despliegue." };

  refrescar();
  return { error: null, mensaje: `${ids.length} ${ids.length === 1 ? "rama asignada" : "ramas asignadas"} al despliegue del ${fecha}.` };
}

export async function cambiarFechaDespliegue(despliegueId: string, fecha: string): Promise<Resultado> {
  if (!(await soloAdmin())) return { error: "Solo un administrador puede cambiar la fecha." };
  if (!FECHA.test(fecha)) return { error: "Elige una fecha válida." };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("despliegues")
    .update({ fecha })
    .eq("id", despliegueId)
    .eq("estado", "planificado")
    .select("id");
  if (error || !data?.length) return { error: "No se pudo cambiar la fecha." };

  refrescar();
  return { error: null, mensaje: `La nueva fecha es ${fecha}.` };
}

export async function quitarDeDespliegue(despliegueId: string, ramaId: string): Promise<Resultado> {
  if (!(await soloAdmin())) return { error: "Solo un administrador puede modificar despliegues." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("despliegue_ramas")
    .delete()
    .eq("despliegue_id", despliegueId)
    .eq("rama_id", ramaId);
  if (error) return { error: "No se pudo quitar la rama del despliegue." };

  // Un despliegue sin ramas no tiene sentido: se elimina.
  const { count } = await supabase
    .from("despliegue_ramas")
    .select("*", { count: "exact", head: true })
    .eq("despliegue_id", despliegueId);
  if (count === 0) await supabase.from("despliegues").delete().eq("id", despliegueId);

  refrescar();
  return { error: null, mensaje: "La rama volvió a la lista sin fecha." };
}

export async function cancelarDespliegue(despliegueId: string): Promise<Resultado> {
  if (!(await soloAdmin())) return { error: "Solo un administrador puede cancelar despliegues." };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("despliegues")
    .update({ estado: "cancelado" })
    .eq("id", despliegueId)
    .eq("estado", "planificado")
    .select("id");
  if (error || !data?.length) return { error: "No se pudo cancelar el despliegue." };

  refrescar();
  return { error: null, mensaje: "Las ramas siguen en «Lista para producción», sin fecha." };
}

/** Confirma que el despliegue se hizo: sus ramas pasan a "En producción". */
export async function marcarDesplegado(despliegueId: string): Promise<Resultado> {
  const perfil = await soloAdmin();
  if (!perfil) return { error: "Solo un administrador puede confirmar despliegues." };

  const supabase = await crearClienteServidor();
  const { data: despliegue } = await supabase
    .from("despliegues")
    .select("id, fecha, estado")
    .eq("id", despliegueId)
    .single();
  if (!despliegue || despliegue.estado !== "planificado")
    return { error: "Este despliegue ya no está planificado." };

  const { data: vinculos } = await supabase
    .from("despliegue_ramas")
    .select("rama_id")
    .eq("despliegue_id", despliegueId);
  const ids = (vinculos ?? []).map((v) => v.rama_id);

  const { data: ramas } = await supabase.from("ramas").select("id, estado").in("id", ids);

  const { error: e1 } = await supabase.from("ramas").update({ estado: "en_produccion" }).in("id", ids);
  if (e1) return { error: "No se pudieron actualizar las ramas." };

  await supabase.from("historial_estados").insert(
    (ramas ?? []).map((r) => ({
      rama_id: r.id,
      estado_anterior: r.estado,
      estado_nuevo: "en_produccion",
      por: perfil.id,
      nota: `Desplegada a producción (${despliegue.fecha})`,
    })),
  );
  await supabase.from("despliegues").update({ estado: "realizado" }).eq("id", despliegueId);

  refrescar();
  return { error: null, mensaje: `${ids.length} ramas pasaron a «En producción».` };
}
