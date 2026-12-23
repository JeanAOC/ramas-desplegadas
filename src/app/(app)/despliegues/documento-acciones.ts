"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, esAdmin } from "@/lib/sesion";
import { commitsDeRama, consultarRama, gitlabConfigurado, ramaProduccion } from "@/lib/gitlab";
import { cargarConfig, cargarDespliegue, cargarImagenesFijas, listarCapturas } from "@/lib/documento-datos";
import {
  IMAGENES_FIJAS,
  claveFirmaPersona,
  esClaveImagen,
  esDocumento,
  separarNombres,
  type CommitOpcion,
  type ConfigDocumento,
  type DocumentoPreparado,
  type PreparacionDespliegue,
  type RepoPreparado,
} from "@/lib/documentos";

type Resultado = { error: string | null; mensaje?: string };

/**
 * Reúne todo lo que el modal necesita para un despliegue: los documentos que le tocan (SGDE y/o
 * SGDE ADMIN), sus repositorios y ramas, y para cada rama los commits que se ofrecen para confirmar
 * «¿es este commit?»: el último de la rama, el merge a producción (si se encuentra) y los recientes.
 */
export async function prepararDocumento(
  despliegueIds: string[],
): Promise<{ error: string | null; datos?: PreparacionDespliegue }> {
  if (!esAdmin(await perfilActual())) return { error: "Solo un administrador puede generar documentos." };
  if (!Array.isArray(despliegueIds) || despliegueIds.length === 0 || despliegueIds.length > 20)
    return { error: "Despliegue no válido." };

  const supabase = await crearClienteServidor();
  const despliegue = await cargarDespliegue(supabase, despliegueIds.map(String));
  if (!despliegue) return { error: "No se encontró el despliegue." };

  const gitlabListo = gitlabConfigurado();
  const produccion = gitlabListo ? ramaProduccion() : "";

  // Un documento por cada «SGDE» / «SGDE ADMIN» que aparezca; se crean antes de recorrer los repos
  // para que el trabajo en paralelo solo tenga que agregarles su repositorio.
  const preparados = new Map<string, DocumentoPreparado>();
  for (const documento of new Set(despliegue.repos.map((r) => r.documento))) {
    preparados.set(documento, { documento, repos: [], actividades: [], config: await cargarConfig(supabase, documento) });
  }

  await Promise.all(
    despliegue.repos.map(async (repo) => {
      // Los últimos 100 commits de producción, para buscar «Merge branch 'X' into …».
      const enProduccion = gitlabListo ? await commitsDeRama(repo.gitlabPath, produccion, 100) : [];

      const ramas = await Promise.all(
        repo.ramas.map(async (r) => {
          const opciones: CommitOpcion[] = [];
          const agregar = (c: { sha: string; titulo: string; autor: string | null; fechaHora: string | null }, origen: string) => {
            if (!opciones.some((o) => o.sha === c.sha)) opciones.push({ ...c, origen });
          };

          if (gitlabListo) {
            const [consulta, recientes] = await Promise.all([
              consultarRama(repo.gitlabPath, r.nombre),
              commitsDeRama(repo.gitlabPath, r.nombre, 10),
            ]);
            // 1) El último commit de la rama: es el que aparece en los documentos anteriores.
            if (consulta.estado === "existe" && consulta.rama.commitSha) {
              agregar(
                {
                  sha: consulta.rama.commitSha,
                  titulo: consulta.rama.commitTitulo ?? "",
                  autor: consulta.rama.commitAutor,
                  fechaHora: consulta.rama.fechaHora,
                },
                "Último commit de la rama",
              );
            }
            // 2) El commit de merge de esta rama en producción.
            const merge = enProduccion.find((c) => c.titulo.includes(`Merge branch '${r.nombre}'`));
            if (merge) agregar(merge, "Merge en producción");
            // 3) Los recientes de la rama.
            recientes.forEach((c) => agregar(c, "Reciente de la rama"));
          }

          return { ramaId: r.id, nombre: r.nombre, encargados: r.encargados, motivo: r.motivo, opciones };
        }),
      );

      const repoPreparado: RepoPreparado = { proyectoId: repo.proyectoId, repo: repo.repo, tipo: repo.tipo, ramas };
      preparados.get(repo.documento)?.repos.push(repoPreparado);
    }),
  );

  // Se vuelve a ordenar: Promise.all termina en cualquier orden.
  const orden = (r: RepoPreparado) => (r.tipo === "FrontEnd" ? 0 : 1);
  const documentos = [...preparados.values()]
    .sort((a, b) => a.documento.localeCompare(b.documento))
    .map((d) => {
      d.repos.sort((a, b) => orden(a) - orden(b) || a.repo.localeCompare(b.repo));
      // Las actividades salen de los motivos de las ramas (o del nombre si no tienen motivo).
      d.actividades = d.repos.flatMap((r) => r.ramas.map((x) => x.motivo || x.nombre));
      return d;
    });

  const subidas = new Set((await cargarImagenesFijas(supabase)).map((i) => i.clave));
  const faltanImagenes: string[] = IMAGENES_FIJAS.filter((i) => !subidas.has(i.clave)).map((i) => i.etiqueta);
  // También las firmas de los responsables (los encargados de las ramas) que todavía no se han subido.
  const responsables = Array.from(
    new Set(despliegue.repos.flatMap((r) => r.ramas.flatMap((x) => separarNombres(x.encargados)))),
  );
  responsables
    .filter((n) => !subidas.has(claveFirmaPersona(n)))
    .forEach((n) => faltanImagenes.push(`Firma de ${n}`));

  return {
    error: null,
    datos: {
      fecha: despliegue.fecha,
      realizado: despliegue.estado === "realizado",
      documentos,
      guardadas: (await listarCapturas(supabase, despliegue.fecha)).flatMap((c) =>
        esDocumento(c.documento)
          ? [{ id: c.id, documento: c.documento, proyectoId: c.proyecto_id, clave: c.clave }]
          : [],
      ),
      sinDocumento: despliegue.sinDocumento,
      faltanImagenes,
      gitlabListo,
    },
  };
}

/**
 * Guarda en cada rama el encargado y los «cambios realizados» escritos en el asistente, para que
 * no se pierdan y queden también en el registro. Los cambios se guardan como motivo de la rama.
 * Los nombres que coinciden con una persona de la app quedan ligados a su perfil.
 * Se omiten las ramas incompletas o con menos de 10 caracteres de cambios (mínimo del motivo).
 */
export async function guardarDetalleRamas(
  items: { ramaId: string; encargados: string; cambios: string }[],
): Promise<Resultado> {
  if (!esAdmin(await perfilActual())) return { error: "Solo un administrador puede guardar estos datos." };
  if (!Array.isArray(items) || items.length === 0 || items.length > 200) return { error: "No hay nada que guardar." };

  const supabase = await crearClienteServidor();
  const { data: perfiles } = await supabase.from("perfiles").select("id, nombre");
  const porNombre = new Map((perfiles ?? []).map((p) => [String(p.nombre).trim().toLowerCase(), p.id as string]));

  let guardadas = 0;
  let omitidas = 0;
  for (const it of items) {
    const cambios = String(it.cambios ?? "").trim().slice(0, 1000);
    const nombres = Array.from(
      new Set(String(it.encargados ?? "").split(/[,;]/).map((s) => s.trim()).filter(Boolean)),
    ).slice(0, 10);
    if (!nombres.length || cambios.length < 10) {
      omitidas++;
      continue;
    }

    const { data: actualizada, error } = await supabase
      .from("ramas")
      .update({ motivo: cambios })
      .eq("id", String(it.ramaId))
      .select("id");
    if (error || !actualizada?.length) return { error: "No se pudo guardar una de las ramas." };

    const { error: eBorrar } = await supabase.from("ramas_encargados").delete().eq("rama_id", it.ramaId);
    if (eBorrar) return { error: "Se guardaron los cambios, pero no se pudieron actualizar los encargados." };
    const { error: eIns } = await supabase.from("ramas_encargados").insert(
      nombres.map((n) => ({ rama_id: it.ramaId, perfil_id: porNombre.get(n.toLowerCase()) ?? null, nombre: n })),
    );
    if (eIns) return { error: "Se guardaron los cambios, pero no se pudieron guardar los encargados." };
    guardadas++;
  }

  revalidatePath("/ramas");
  revalidatePath("/despliegues");
  revalidatePath("/");
  return {
    error: null,
    mensaje:
      `${guardadas} ${guardadas === 1 ? "rama guardada" : "ramas guardadas"}.` +
      (omitidas ? ` ${omitidas} sin guardar: les falta el encargado o los cambios tienen menos de 10 caracteres.` : ""),
  };
}

// ───────────── Capturas guardadas ─────────────

/** Quita UNA captura guardada (la ✕ de su miniatura). */
export async function quitarCapturaGuardada(id: number): Promise<Resultado> {
  if (!esAdmin(await perfilActual())) return { error: "Solo un administrador puede quitar capturas." };
  if (!Number.isInteger(id)) return { error: "Captura no válida." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("despliegue_capturas").delete().eq("id", id);
  if (error) return { error: "No se pudo quitar la captura." };
  revalidatePath("/despliegues");
  return { error: null };
}

/** Borra todas las capturas guardadas de un día, para liberar espacio cuando ya no se necesita el documento. */
export async function borrarCapturasDia(fecha: string): Promise<Resultado> {
  if (!esAdmin(await perfilActual())) return { error: "Solo un administrador puede borrar capturas." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: "Fecha no válida." };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("despliegue_capturas").delete().eq("fecha", fecha).select("id");
  if (error) return { error: "No se pudieron borrar las capturas." };
  revalidatePath("/despliegues");
  const n = data?.length ?? 0;
  return { error: null, mensaje: n ? `Se borraron ${n} capturas.` : "No había capturas guardadas." };
}

// ───────────── Configuración de los documentos ─────────────

export async function guardarConfigDocumento(documento: string, datos: ConfigDocumento): Promise<Resultado> {
  if (!esAdmin(await perfilActual())) return { error: "Solo un administrador puede cambiar la configuración." };
  if (!esDocumento(documento)) return { error: "Documento no válido." };

  const limpio = (v: unknown, max = 2000) => String(v ?? "").trim().slice(0, max);
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("documento_config").upsert({
    documento,
    responsable: limpio(datos.responsable, 120),
    correo: limpio(datos.correo, 160),
    lider: limpio(datos.lider, 120),
    responsable_carga: limpio(datos.responsable_carga, 120),
    instalacion_frontend: limpio(datos.instalacion_frontend),
    instalacion_backend: limpio(datos.instalacion_backend),
    requisitos: limpio(datos.requisitos) || "No aplica",
    observaciones: limpio(datos.observaciones) || "No aplica",
    actualizado_en: new Date().toISOString(),
  });
  if (error) return { error: "No se pudo guardar. ¿Ya ejecutaste el SQL de documentos en Supabase?" };

  revalidatePath("/despliegues/documentos");
  return { error: null, mensaje: `Configuración de «${documento}» guardada.` };
}

/** Guarda una imagen fija (logo, banner o firma). Llega ya reducida desde el navegador, en base64. */
export async function subirImagenFija(clave: string, tipo: string, base64: string): Promise<Resultado> {
  if (!esAdmin(await perfilActual())) return { error: "Solo un administrador puede subir imágenes." };
  if (!esClaveImagen(clave)) return { error: "Imagen no válida." };
  if (tipo !== "image/png" && tipo !== "image/jpeg") return { error: "Solo se aceptan imágenes PNG o JPG." };
  if (!/^[A-Za-z0-9+/=]+$/.test(base64) || base64.length > 900_000)
    return { error: "La imagen es demasiado grande. Prueba con una más pequeña." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("documento_imagenes")
    .upsert({ clave, tipo, base64, actualizado_en: new Date().toISOString() });
  if (error) return { error: "No se pudo guardar la imagen. ¿Ya ejecutaste el SQL de documentos en Supabase?" };

  revalidatePath("/despliegues/documentos");
  return { error: null, mensaje: "Imagen guardada." };
}

export async function quitarImagenFija(clave: string): Promise<Resultado> {
  if (!esAdmin(await perfilActual())) return { error: "Solo un administrador puede quitar imágenes." };
  if (!esClaveImagen(clave)) return { error: "Imagen no válida." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("documento_imagenes").delete().eq("clave", clave);
  if (error) return { error: "No se pudo quitar la imagen." };
  revalidatePath("/despliegues/documentos");
  return { error: null, mensaje: "Imagen quitada." };
}
