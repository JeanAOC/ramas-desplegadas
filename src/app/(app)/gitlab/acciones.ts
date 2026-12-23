"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, esAdmin, puedeEditar } from "@/lib/sesion";
import { DIAS_RAMA_ANTIGUA, PLAZOS_ANTIGUEDAD } from "@/lib/tipos";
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

/** Solo se aceptan los plazos de la lista; cualquier otro valor usa el predeterminado. */
const plazoValido = (dias: number) =>
  PLAZOS_ANTIGUEDAD.some((p) => p.dias === dias) ? dias : DIAS_RAMA_ANTIGUA;

const notaPlazo = (dias: number) => (dias === 0 ? "sin antigüedad mínima" : `más de ${dias} días`);

/** Texto del aviso final: resumen y lista de ramas ("proyecto · rama"), con tope para que quepa en pantalla. */
function resumenConLista(resumen: string, items: string[]) {
  const MAX = 30;
  const lista = items
    .slice(0, MAX)
    .map((t) => `• ${t}`)
    .join("\n");
  const resto = items.length > MAX ? `\n…y ${items.length - MAX} más.` : "";
  return items.length ? `${resumen}\n\n${lista}${resto}` : resumen;
}

type ClienteSupabase = Awaited<ReturnType<typeof crearClienteServidor>>;

/** Nombre de cada proyecto por id, para mostrar "proyecto · rama" en los avisos. */
async function nombresDeProyectos(supabase: ClienteSupabase) {
  const { data } = await supabase.from("proyectos").select("id, nombre");
  return new Map((data ?? []).map((p) => [p.id as string, p.nombre as string]));
}

/** Ramas candidatas: GitLab las marcó como ya mezcladas a producción, siguen sin estar "En producción" y superan la antigüedad mínima. */
async function ramasAntiguasPendientes(dias: number) {
  const supabase = await crearClienteServidor();
  const limite = new Date(Date.now() - plazoValido(dias) * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("ramas")
    .select("id, nombre, estado, proyecto_id")
    .eq("mergeada_a_produccion", true)
    .not("estado", "in", "(archivada,en_produccion)")
    .lte("fecha_creacion", limite);
  return { supabase, ramas: data ?? [], error };
}

/** Cuántas ramas pasaría a "En producción" la acción de abajo (para mostrarlo antes de confirmar). */
export async function contarRamasAntiguas(dias: number): Promise<number | null> {
  if (!esAdmin(await perfilActual())) return null;
  const { ramas, error } = await ramasAntiguasPendientes(dias);
  return error ? null : ramas.length;
}

/** Pasa a "En producción" las ramas antiguas que GitLab ya tiene mezcladas. Solo administradores; queda en el historial. */
export async function pasarAntiguasAProduccion(dias: number): Promise<Resultado> {
  const perfil = await perfilActual();
  if (!esAdmin(perfil)) return { error: "Solo un administrador puede hacer esto." };
  const minimo = plazoValido(dias);

  const { supabase, ramas, error } = await ramasAntiguasPendientes(minimo);
  if (error) return { error: "No se pudieron consultar las ramas." };
  if (!ramas.length) return { error: null, mensaje: "No había ramas antiguas por pasar a producción." };

  const proyectos = await nombresDeProyectos(supabase);
  const movidas: string[] = [];
  for (let i = 0; i < ramas.length; i += 200) {
    const lote = ramas.slice(i, i + 200);
    const { data, error: errUpd } = await supabase
      .from("ramas")
      .update({ estado: "en_produccion" })
      .in("id", lote.map((r) => r.id))
      .select("id");
    if (errUpd) return { error: "No se pudieron actualizar las ramas." };
    const ids = new Set((data ?? []).map((r) => r.id));
    lote
      .filter((r) => ids.has(r.id))
      .forEach((r) => movidas.push(`${proyectos.get(r.proyecto_id) ?? "—"} · ${r.nombre}`));
    await supabase.from("historial_estados").insert(
      lote
        .filter((r) => ids.has(r.id))
        .map((r) => ({
          rama_id: r.id,
          estado_anterior: r.estado,
          estado_nuevo: "en_produccion",
          por: perfil.id,
          nota: `Ya mezclada a producción en GitLab (${notaPlazo(minimo)})`,
        })),
    );
  }

  revalidatePath("/ramas");
  revalidatePath("/despliegues");
  revalidatePath("/");
  return {
    error: null,
    mensaje: resumenConLista(`${movidas.length} ramas pasaron a «En producción»:`, movidas),
  };
}

/**
 * Registra como "En producción" las ramas de GitLab que nadie ha documentado, tienen más de 30 días
 * desde su último commit y ya están mezcladas a producción. Quedan sin motivo (se puede escribir después).
 * Solo administradores. Las recientes se dejan en "Por documentar": pueden ser ramas vacías recién creadas.
 */
export async function registrarYaEnProduccion(dias: number): Promise<Resultado> {
  const perfil = await perfilActual();
  if (!esAdmin(perfil)) return { error: "Solo un administrador puede hacer esto." };
  const minimo = plazoValido(dias);
  if (!gitlabConfigurado()) return { error: "Falta GITLAB_TOKEN en las variables de entorno." };

  const supabase = await crearClienteServidor();
  const [{ data: proyectos }, { data: registradas }] = await Promise.all([
    supabase.from("proyectos").select("id, nombre, gitlab_path").eq("vigilado", true),
    supabase.from("ramas").select("proyecto_id, nombre"),
  ]);
  if (!proyectos?.length) return { error: "No hay proyectos para revisar." };
  const yaRegistrada = new Set((registradas ?? []).map((r) => `${r.proyecto_id}|${r.nombre}`));
  const limite = new Date(Date.now() - minimo * 86_400_000).toISOString().slice(0, 10);

  let revisadas = 0;
  let registradasAhora = 0;
  const registradasLista: string[] = [];
  const fallos: string[] = [];

  for (const p of proyectos) {
    try {
      const candidatas = (await listarRamas(p.gitlab_path))
        .filter(esRamaDeTrabajo)
        .filter((r) => !yaRegistrada.has(`${p.id}|${r.nombre}`))
        .filter((r) => r.fecha !== null && r.fecha <= limite);
      revisadas += candidatas.length;

      const mergeadas: typeof candidatas = [];
      for (let i = 0; i < candidatas.length; i += 8) {
        await Promise.all(
          candidatas.slice(i, i + 8).map(async (r) => {
            if (await estaMergeada(p.gitlab_path, r.nombre)) mergeadas.push(r);
          }),
        );
      }

      for (let i = 0; i < mergeadas.length; i += 200) {
        const lote = mergeadas.slice(i, i + 200);
        const { data, error } = await supabase
          .from("ramas")
          .upsert(
            lote.map((r) => ({
              proyecto_id: p.id,
              nombre: r.nombre,
              motivo: null,
              solicitante: perfil.nombre,
              solicitante_id: perfil.id,
              url: urlRama(p.gitlab_path, r.nombre),
              estado: "en_produccion",
              origen: "gitlab",
              creado_por: perfil.id,
              existe_en_gitlab: true,
              mergeada_a_produccion: true,
              fecha_creacion: r.fecha, // fecha del último commit en GitLab
            })),
            { onConflict: "proyecto_id,nombre", ignoreDuplicates: true },
          )
          .select("id, nombre");
        if (error) throw new Error(error.message);
        registradasAhora += data?.length ?? 0;
        data?.forEach((r) => registradasLista.push(`${p.nombre} · ${r.nombre}`));
        if (data?.length) {
          await supabase.from("historial_estados").insert(
            data.map((r) => ({
              rama_id: r.id,
              estado_nuevo: "en_produccion",
              por: perfil.id,
              nota: `Ya mezclada a producción en GitLab (${notaPlazo(minimo)})`,
            })),
          );
        }
      }
    } catch (e) {
      fallos.push(`${p.nombre}: ${e instanceof Error ? e.message : "error desconocido"}`);
    }
  }

  revalidatePath("/ramas");
  revalidatePath("/ramas/por-documentar");
  revalidatePath("/");

  if (fallos.length === proyectos.length) return { error: `No se pudo leer GitLab. ${fallos[0]}` };
  return {
    error: null,
    mensaje:
      resumenConLista(
        registradasAhora
          ? `De ${revisadas} ramas revisadas, ${registradasAhora} ya estaban en producción y quedaron registradas como «En producción»:`
          : `Se revisaron ${revisadas} ramas y ninguna está mezclada a producción todavía.`,
        registradasLista,
      ) + (fallos.length ? `\n\nCon problemas: ${fallos.join("; ")}.` : ""),
  };
}

/** Ramas registradas que ya no existen en GitLab y siguen "Creada", "QA1" o "QA2". */
async function ramasBorradasPendientes() {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("ramas")
    .select("id, nombre, estado, proyecto_id")
    .eq("existe_en_gitlab", false)
    .in("estado", ["creada", "en_qa1", "en_qa2"]);
  return { supabase, ramas: data ?? [], error };
}

/** Cuántas ramas archivaría la acción de abajo (para mostrarlo antes de confirmar). */
export async function contarRamasBorradas(): Promise<number | null> {
  if (!esAdmin(await perfilActual())) return null;
  const { ramas, error } = await ramasBorradasPendientes();
  return error ? null : ramas.length;
}

/** Archiva las ramas que ya no existen en GitLab. Solo administradores; queda en el historial. */
export async function archivarRamasBorradas(): Promise<Resultado> {
  const perfil = await perfilActual();
  if (!esAdmin(perfil)) return { error: "Solo un administrador puede hacer esto." };

  const { supabase, ramas, error } = await ramasBorradasPendientes();
  if (error) return { error: "No se pudieron consultar las ramas." };
  if (!ramas.length) return { error: null, mensaje: "No había ramas por archivar." };

  const proyectos = await nombresDeProyectos(supabase);
  const archivadas: string[] = [];
  for (let i = 0; i < ramas.length; i += 200) {
    const lote = ramas.slice(i, i + 200);
    const { data, error: errUpd } = await supabase
      .from("ramas")
      .update({ estado: "archivada" })
      .in("id", lote.map((r) => r.id))
      .select("id");
    if (errUpd) return { error: "No se pudieron actualizar las ramas." };
    const ids = new Set((data ?? []).map((r) => r.id));
    lote
      .filter((r) => ids.has(r.id))
      .forEach((r) => archivadas.push(`${proyectos.get(r.proyecto_id) ?? "—"} · ${r.nombre}`));
    await supabase.from("historial_estados").insert(
      lote
        .filter((r) => ids.has(r.id))
        .map((r) => ({
          rama_id: r.id,
          estado_anterior: r.estado,
          estado_nuevo: "archivada",
          por: perfil.id,
          nota: "La rama ya no existe en GitLab",
        })),
    );
  }

  revalidatePath("/ramas");
  revalidatePath("/");
  return { error: null, mensaje: resumenConLista(`${archivadas.length} ramas archivadas:`, archivadas) };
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
      const ramasGitlab = await listarRamas(p.gitlab_path);
      const fechasGitlab = new Map(ramasGitlab.map((r) => [r.nombre, r.fecha]));
      const commitsGitlab = new Map(ramasGitlab.map((r) => [r.nombre, r.commitIso]));
      const enGitlab = new Set(fechasGitlab.keys());

      type FilaRama = { id: string; nombre: string; fecha_creacion: string | null; ultimo_commit?: string | null };
      const lectura = await supabase
        .from("ramas")
        .select("id, nombre, fecha_creacion, ultimo_commit")
        .eq("proyecto_id", p.id);
      // Si todavía falta la columna «ultimo_commit» (falta correr el SQL), se sigue sin ella.
      const conUltimoCommit = !lectura.error;
      const ramas = (
        conUltimoCommit
          ? lectura.data
          : (await supabase.from("ramas").select("id, nombre, fecha_creacion").eq("proyecto_id", p.id)).data
      ) as FilaRama[] | null;

      // La fecha y hora exacta del último commit de cada rama: con ella se ordena la lista de Ramas.
      if (conUltimoCommit) {
        const distintas = (ramas ?? []).filter((r) => {
          const iso = commitsGitlab.get(r.nombre);
          return !!iso && (!r.ultimo_commit || new Date(r.ultimo_commit).getTime() !== new Date(iso).getTime());
        });
        for (let i = 0; i < distintas.length; i += 8) {
          await Promise.all(
            distintas.slice(i, i + 8).map((r) =>
              supabase.from("ramas").update({ ultimo_commit: commitsGitlab.get(r.nombre) }).eq("id", r.id),
            ),
          );
        }
      }

      // Las ramas que quedaron sin fecha toman la de su último commit en GitLab.
      const sinFecha = (ramas ?? []).filter((r) => !r.fecha_creacion && fechasGitlab.get(r.nombre));
      for (let i = 0; i < sinFecha.length; i += 8) {
        await Promise.all(
          sinFecha.slice(i, i + 8).map((r) =>
            supabase.from("ramas").update({ fecha_creacion: fechasGitlab.get(r.nombre) }).eq("id", r.id),
          ),
        );
      }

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
