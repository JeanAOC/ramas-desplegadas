// Cliente de solo lectura para la API de GitLab.
// IMPORTANTE: usar únicamente desde el servidor (páginas de servidor y acciones).
// El token nunca debe llegar al navegador: por eso la variable no lleva NEXT_PUBLIC_.

export type RamaGitlab = {
  nombre: string;
  protegida: boolean;
  porDefecto: boolean;
  fecha: string | null; // fecha del último commit
  commitTitulo: string | null; // primera línea del mensaje del último commit
  commitAutor: string | null; // quién hizo el último commit
  commitUrl: string | null;
};

// Nada de GitLab está escrito en el código: la dirección, el token y el nombre de la rama de
// producción salen de las variables de entorno (GITLAB_URL, GITLAB_TOKEN, GITLAB_RAMA_PRODUCCION).
export const gitlabConfigurado = () =>
  !!process.env.GITLAB_TOKEN && !!process.env.GITLAB_URL && !!process.env.GITLAB_RAMA_PRODUCCION;

export const ramaProduccion = () => process.env.GITLAB_RAMA_PRODUCCION ?? "";

const base = () => (process.env.GITLAB_URL ?? "").replace(/\/$/, "");

/** Dirección de una rama en GitLab, o null si GITLAB_URL no está configurada. */
export function urlRama(gitlabPath: string, rama: string): string | null {
  const raiz = base();
  return raiz ? `${raiz}/${gitlabPath}/-/tree/${encodeURIComponent(rama)}` : null;
}

async function pedir(ruta: string): Promise<Response> {
  const token = process.env.GITLAB_TOKEN;
  if (!token || !base()) throw new Error("Falta configurar GITLAB_URL y GITLAB_TOKEN en las variables de entorno.");
  return fetch(`${base()}/api/v4${ruta}`, {
    headers: { "PRIVATE-TOKEN": token },
    cache: "no-store",
  });
}

const idProyecto = (gitlabPath: string) => encodeURIComponent(gitlabPath);

/** Todas las ramas de un proyecto (GitLab responde de 100 en 100). */
export async function listarRamas(gitlabPath: string): Promise<RamaGitlab[]> {
  const ramas: RamaGitlab[] = [];
  for (let pagina = 1; pagina <= 50; pagina++) {
    const r = await pedir(
      `/projects/${idProyecto(gitlabPath)}/repository/branches?per_page=100&page=${pagina}`,
    );
    if (!r.ok) throw new Error(`GitLab respondió ${r.status} al listar ${gitlabPath}.`);
    const lote = (await r.json()) as {
      name: string;
      protected: boolean;
      default: boolean;
      commit?: { committed_date?: string; title?: string; author_name?: string; web_url?: string };
    }[];
    for (const b of lote) {
      ramas.push({
        nombre: b.name,
        protegida: b.protected,
        porDefecto: b.default,
        fecha: b.commit?.committed_date?.slice(0, 10) ?? null,
        commitTitulo: b.commit?.title ?? null,
        commitAutor: b.commit?.author_name ?? null,
        commitUrl: b.commit?.web_url ?? null,
      });
    }
    if (lote.length < 100) break;
  }
  return ramas;
}

/**
 * ¿La rama ya está dentro de la rama de producción?
 * Compara producción → rama: si no hay commits que producción no tenga, está mergeada.
 */
export async function estaMergeada(gitlabPath: string, rama: string): Promise<boolean | null> {
  const r = await pedir(
    `/projects/${idProyecto(gitlabPath)}/repository/compare?from=${encodeURIComponent(
      ramaProduccion(),
    )}&to=${encodeURIComponent(rama)}`,
  );
  if (!r.ok) return null; // no se pudo saber (p. ej. el repo no tiene rama de producción)
  const datos = (await r.json()) as { commits?: unknown[] };
  return (datos.commits?.length ?? 1) === 0;
}

export type ConsultaRama =
  | { estado: "existe"; rama: RamaGitlab }
  | { estado: "no_existe" }
  | { estado: "error" };

/** Consulta UNA rama de un proyecto: sirve para mostrar su último commit y para comprobar que existe. */
export async function consultarRama(gitlabPath: string, nombre: string): Promise<ConsultaRama> {
  try {
    const r = await pedir(
      `/projects/${idProyecto(gitlabPath)}/repository/branches/${encodeURIComponent(nombre)}`,
    );
    if (r.status === 404) return { estado: "no_existe" };
    if (!r.ok) return { estado: "error" };
    const b = (await r.json()) as {
      name: string;
      protected: boolean;
      default: boolean;
      commit?: { committed_date?: string; title?: string; author_name?: string; web_url?: string };
    };
    return {
      estado: "existe",
      rama: {
        nombre: b.name,
        protegida: b.protected,
        porDefecto: b.default,
        fecha: b.commit?.committed_date?.slice(0, 10) ?? null,
        commitTitulo: b.commit?.title ?? null,
        commitAutor: b.commit?.author_name ?? null,
        commitUrl: b.commit?.web_url ?? null,
      },
    };
  } catch {
    return { estado: "error" };
  }
}

export type TipoRama = "trabajo" | "despliegue" | "base";

export const TIPOS_RAMA: { valor: TipoRama; etiqueta: string }[] = [
  { valor: "trabajo", etiqueta: "Ramas de trabajo" },
  { valor: "despliegue", etiqueta: "Despliegues y respaldos" },
  { valor: "base", etiqueta: "Base / desarrollo" },
];

/** Clasifica por el nombre: las de despliegue y respaldo no necesitan un "motivo" de negocio. */
export function tipoRama(nombre: string): TipoRama {
  if (/^(backup[_-])?despliegues?[_-]/i.test(nombre) || /^backup[_-]/i.test(nombre)) return "despliegue";
  if (/^(development|develop|dev|main|master|base_desarrollo|desarrollo|staging|release)$/i.test(nombre))
    return "base";
  return "trabajo";
}

/** Ramas que no son de trabajo: la principal y las protegidas (QA, producción…). */
export const esRamaDeTrabajo = (r: RamaGitlab) =>
  !r.porDefecto && !r.protegida && r.nombre !== ramaProduccion();
