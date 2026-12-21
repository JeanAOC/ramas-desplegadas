"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, esAdmin } from "@/lib/sesion";
import { commitsDeRama, consultarRama, gitlabConfigurado, ramaProduccion } from "@/lib/gitlab";
import { cargarConfig, cargarDespliegue, cargarImagenesFijas } from "@/lib/documento-datos";
import {
  IMAGENES_FIJAS,
  esClaveImagenFija,
  esDocumento,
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
  despliegueId: string,
): Promise<{ error: string | null; datos?: PreparacionDespliegue }> {
  if (!esAdmin(await perfilActual())) return { error: "Solo un administrador puede generar documentos." };

  const supabase = await crearClienteServidor();
  const despliegue = await cargarDespliegue(supabase, despliegueId);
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
  const faltanImagenes = IMAGENES_FIJAS.filter((i) => !subidas.has(i.clave)).map((i) => i.etiqueta);

  return {
    error: null,
    datos: {
      fecha: despliegue.fecha,
      documentos,
      sinDocumento: despliegue.sinDocumento,
      faltanImagenes,
      gitlabListo,
    },
  };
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
  if (!esClaveImagenFija(clave)) return { error: "Imagen no válida." };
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
  if (!esClaveImagenFija(clave)) return { error: "Imagen no válida." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("documento_imagenes").delete().eq("clave", clave);
  if (error) return { error: "No se pudo quitar la imagen." };
  revalidatePath("/despliegues/documentos");
  return { error: null, mensaje: "Imagen quitada." };
}
