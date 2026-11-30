"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, esAdmin, puedeEditar } from "@/lib/sesion";
import { esRamaDeTrabajo, estaMergeada, gitlabConfigurado, listarRamas, urlRama } from "@/lib/gitlab";

type Resultado = { error: string | null; mensaje?: string };

export type OpcionRama = { nombre: string; autor: string | null; fecha: string | null };

/** Ramas de trabajo de un proyecto aún sin registrar (más recientes primero), para el selector del formulario. */
export async function ramasDeProyecto(proyectoId: string): Promise<OpcionRama[]> {
  const perfil = await perfilActual();
  if (!puedeEditar(perfil) || !gitlabConfigurado()) return [];

  const supabase = await crearClienteServidor();
  const { data: proyecto } = await supabase
    .from("proyectos")
    .select("gitlab_path")
    .eq("id", proyectoId)
    .single();
  if (!proyecto) return [];

  try {
    const [enGitlab, { data: registradas }] = await Promise.all([
      listarRamas(proyecto.gitlab_path),
      supabase.from("ramas").select("nombre").eq("proyecto_id", proyectoId),
    ]);
    const yaRegistradas = new Set((registradas ?? []).map((r) => r.nombre));
    return enGitlab
      .filter(esRamaDeTrabajo)
      .filter((r) => !yaRegistradas.has(r.nombre))
      .map((r) => ({ nombre: r.nombre, autor: r.commitAutor, fecha: r.fecha }))
      .sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? "") || a.nombre.localeCompare(b.nombre));
  } catch {
    return [];
  }
}

const MOTIVO_MIN = 10;

/**
 * Registra varias ramas de GitLab de una vez. Cada clave es "proyectoId|nombreRama".
 * - "archivar": quedan como Archivada, sin motivo (ramas viejas que no vale la pena documentar).
 * - "motivo": quedan como Creada, con el motivo que se escribió y tú como encargado.
 * Las que ya estaban registradas se omiten.
 */
export async function registrarEnLote(
  claves: string[],
  modo: "archivar" | "motivo",
  motivo: string,
): Promise<Resultado> {
  const perfil = await perfilActual();
  if (!puedeEditar(perfil)) return { error: "Necesitas rol de Editor para registrar ramas." };
  if (!claves.length) return { error: "Selecciona al menos una rama." };
  if (claves.length > 1000) return { error: "Son demasiadas ramas a la vez (máximo 1000)." };
  const texto = motivo.trim();
  if (modo === "motivo" && texto.length < MOTIVO_MIN)
    return { error: `Escribe el motivo (mínimo ${MOTIVO_MIN} caracteres).` };

  const supabase = await crearClienteServidor();
  const { data: proyectos } = await supabase.from("proyectos").select("id, gitlab_path");
  const porId = new Map((proyectos ?? []).map((p) => [p.id, p.gitlab_path]));

  const filas = claves.flatMap((c) => {
    const i = c.indexOf("|");
    const proyectoId = c.slice(0, i);
    const nombre = c.slice(i + 1);
    const path = porId.get(proyectoId);
    if (i < 1 || !nombre || !path) return [];
    return [
      {
        proyecto_id: proyectoId,
        nombre,
        motivo: modo === "motivo" ? texto : null,
        solicitante: perfil.nombre,
        solicitante_id: perfil.id,
        url: urlRama(path, nombre),
        estado: modo === "archivar" ? "archivada" : "creada",
        origen: "gitlab",
        creado_por: perfil.id,
      },
    ];
  });
  if (!filas.length) return { error: "No se reconocieron las ramas seleccionadas." };

  let nuevas = 0;
  for (let i = 0; i < filas.length; i += 200) {
    const { data, error } = await supabase
      .from("ramas")
      .upsert(filas.slice(i, i + 200), { onConflict: "proyecto_id,nombre", ignoreDuplicates: true })
      .select("id");
    if (error)
      return { error: "No se pudieron guardar las ramas. Revisa que tengas rol de Editor." };
    nuevas += data?.length ?? 0;

    if (modo === "motivo" && data?.length) {
      await supabase
        .from("ramas_encargados")
        .insert(data.map((r) => ({ rama_id: r.id, perfil_id: perfil.id, nombre: perfil.nombre })));
    }
  }

  revalidatePath("/ramas");
  revalidatePath("/ramas/por-documentar");
  revalidatePath("/");

  const omitidas = filas.length - nuevas;
  return {
    error: null,
    mensaje:
      (modo === "archivar" ? `${nuevas} ramas archivadas.` : `${nuevas} ramas registradas con ese motivo.`) +
      (omitidas ? ` ${omitidas} ya estaban registradas.` : ""),
  };
}

/**
 * Lee GitLab y actualiza en cada rama registrada si todavía existe y si ya está
 * mergeada a producción. Solo administradores. No cambia estados: solo marca avisos.
 */
export async function sincronizarGitlab(): Promise<Resultado> {
  const perfil = await perfilActual();
  if (!esAdmin(perfil)) return { error: "Solo un administrador puede sincronizar." };
  if (!gitlabConfigurado()) return { error: "Falta GITLAB_TOKEN en las variables de entorno." };

  const supabase = await crearClienteServidor();
  const { data: proyectos } = await supabase
    .from("proyectos")
    .select("id, nombre, gitlab_path")
    .eq("vigilado", true);
  if (!proyectos?.length) return { error: "No hay proyectos para sincronizar." };

  const ahora = new Date().toISOString();
  let revisadas = 0;
  let mergeadas = 0;
  let borradas = 0;
  const fallos: string[] = [];

  for (const p of proyectos) {
    try {
      const enGitlab = new Set((await listarRamas(p.gitlab_path)).map((r) => r.nombre));
      const { data: ramas } = await supabase
        .from("ramas")
        .select("id, nombre")
        .eq("proyecto_id", p.id);

      const grupos = new Map<string, string[]>(); // "existe|mergeada" -> ids
      const lote = ramas ?? [];
      for (let i = 0; i < lote.length; i += 8) {
        await Promise.all(
          lote.slice(i, i + 8).map(async (r) => {
            const existe = enGitlab.has(r.nombre);
            const mergeada = existe ? await estaMergeada(p.gitlab_path, r.nombre) : null;
            const clave = `${existe}|${mergeada}`;
            grupos.set(clave, [...(grupos.get(clave) ?? []), r.id]);
            revisadas++;
            if (!existe) borradas++;
            if (mergeada) mergeadas++;
          }),
        );
      }

      for (const [clave, ids] of grupos) {
        const [existe, mergeada] = clave.split("|");
        const { error } = await supabase
          .from("ramas")
          .update({
            existe_en_gitlab: existe === "true",
            mergeada_a_produccion: mergeada === "null" ? null : mergeada === "true",
            ultima_sincronizacion: ahora,
          })
          .in("id", ids);
        if (error) throw new Error(error.message);
      }
    } catch (e) {
      fallos.push(`${p.nombre}: ${e instanceof Error ? e.message : "error desconocido"}`);
    }
  }

  revalidatePath("/ramas");
  revalidatePath("/ramas/por-documentar");
  revalidatePath("/");

  if (fallos.length === proyectos.length)
    return { error: `No se pudo leer GitLab. ${fallos[0]}` };

  return {
    error: null,
    mensaje:
      `Se revisaron ${revisadas} ramas: ${mergeadas} ya están en producción en GitLab y ` +
      `${borradas} ya no existen.` +
      (fallos.length ? ` Con problemas: ${fallos.join("; ")}.` : ""),
  };
}
