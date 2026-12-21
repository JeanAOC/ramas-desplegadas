// Lectura de los datos de un despliegue para armar su documento. Solo servidor.
// Lo usan tanto la acción que prepara el modal como la ruta que genera el Word, para que
// los nombres de ramas, repositorios y encargados siempre salgan de la base de datos
// y nunca de lo que mande el navegador.

import type { crearClienteServidor } from "@/lib/supabase/servidor";
import {
  CONFIG_VACIA,
  esDocumento,
  type ConfigDocumento,
  type NombreDocumento,
  type TipoRepo,
} from "@/lib/documentos";

type Cliente = Awaited<ReturnType<typeof crearClienteServidor>>;

export type RamaCargada = { id: string; nombre: string; motivo: string; encargados: string };
export type RepoCargado = {
  proyectoId: string;
  repo: string; // último tramo de la ruta de GitLab
  gitlabPath: string;
  tipo: TipoRepo;
  documento: NombreDocumento;
  ramas: RamaCargada[];
};
export type DespliegueCargado = { fecha: string; repos: RepoCargado[]; sinDocumento: string[] };

type FilaDespliegue = {
  fecha: string;
  ramas: {
    rama: {
      id: string;
      nombre: string;
      motivo: string | null;
      proyecto: {
        id: string;
        nombre: string;
        gitlab_path: string;
        documento: string | null;
        tipo_repo: string | null;
      } | null;
      encargados: { nombre: string }[];
    } | null;
  }[];
};

export async function cargarDespliegue(supabase: Cliente, despliegueId: string): Promise<DespliegueCargado | null> {
  const { data, error } = await supabase
    .from("despliegues")
    .select(
      "fecha, ramas:despliegue_ramas(rama:ramas(id, nombre, motivo, proyecto:proyectos(id, nombre, gitlab_path, documento, tipo_repo), encargados:ramas_encargados(nombre)))",
    )
    .eq("id", despliegueId)
    .single();
  if (error || !data) return null;
  const d = data as unknown as FilaDespliegue;

  const repos = new Map<string, RepoCargado>();
  const sinDocumento: string[] = [];

  for (const { rama } of d.ramas) {
    if (!rama) continue;
    const p = rama.proyecto;
    const tipo = p?.tipo_repo === "FrontEnd" || p?.tipo_repo === "BackEnd" ? p.tipo_repo : null;
    if (!p || !esDocumento(p.documento) || !tipo) {
      sinDocumento.push(`${p?.nombre ?? "Sin proyecto"} · ${rama.nombre}`);
      continue;
    }
    const existente = repos.get(p.id) ?? {
      proyectoId: p.id,
      repo: p.gitlab_path.split("/").pop() ?? p.nombre,
      gitlabPath: p.gitlab_path,
      tipo,
      documento: p.documento,
      ramas: [],
    };
    existente.ramas.push({
      id: rama.id,
      nombre: rama.nombre,
      motivo: (rama.motivo ?? "").trim(),
      encargados: rama.encargados.map((e) => e.nombre).join(", "),
    });
    repos.set(p.id, existente);
  }

  // FrontEnd antes que BackEnd, como en los documentos existentes.
  const lista = [...repos.values()].sort(
    (a, b) => (a.tipo === b.tipo ? 0 : a.tipo === "FrontEnd" ? -1 : 1) || a.repo.localeCompare(b.repo),
  );
  return { fecha: d.fecha, repos: lista, sinDocumento };
}

export async function cargarConfig(supabase: Cliente, documento: NombreDocumento): Promise<ConfigDocumento> {
  const { data } = await supabase.from("documento_config").select("*").eq("documento", documento).maybeSingle();
  if (!data) return { ...CONFIG_VACIA };
  const c = data as Partial<ConfigDocumento>;
  return {
    responsable: c.responsable ?? "",
    correo: c.correo ?? "",
    lider: c.lider ?? "",
    responsable_carga: c.responsable_carga ?? "",
    instalacion_frontend: c.instalacion_frontend ?? "",
    instalacion_backend: c.instalacion_backend ?? "",
    requisitos: c.requisitos ?? "No aplica",
    observaciones: c.observaciones ?? "No aplica",
  };
}

export type ImagenFija = { clave: string; tipo: string; base64: string };

export async function cargarImagenesFijas(supabase: Cliente): Promise<ImagenFija[]> {
  const { data } = await supabase.from("documento_imagenes").select("clave, tipo, base64");
  return (data ?? []) as ImagenFija[];
}
