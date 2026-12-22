import { crearClienteServidor } from "@/lib/supabase/servidor";
import { gitlabConfigurado, ramaProduccion } from "@/lib/gitlab";
import { cargarDespliegue, cargarImagenesFijas } from "@/lib/documento-datos";
import { construirDocumento, leerImagen, type ImagenBuf } from "@/lib/documento-docx";
import { CAPTURAS, esDocumento, nombreArchivo, type DatosDocumento } from "@/lib/documentos";

export const runtime = "nodejs";
export const maxDuration = 60;

const fallo = (error: string, status: number) => Response.json({ error }, { status });

const texto = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Valida lo que manda el navegador: solo textos cortos y hashes de commit. */
function limpiarDatos(crudo: unknown): DatosDocumento {
  const o = (crudo ?? {}) as Record<string, unknown>;
  const commits: Record<string, string> = {};
  for (const [k, v] of Object.entries((o.commits ?? {}) as Record<string, unknown>)) {
    if (typeof v === "string") commits[k] = v.trim();
  }
  const detalle: Record<string, { encargados: string; cambios: string }> = {};
  for (const [k, v] of Object.entries((o.detalle ?? {}) as Record<string, unknown>)) {
    const d = (v ?? {}) as Record<string, unknown>;
    detalle[k] = { encargados: texto(d.encargados, 300), cambios: texto(d.cambios, 1000) };
  }
  const inst = (o.instalacion ?? {}) as Record<string, unknown>;
  return {
    commits,
    detalle,
    actividades: Array.isArray(o.actividades) ? o.actividades.slice(0, 60).map((a) => texto(a, 1000)) : [],
    responsable: texto(o.responsable, 120),
    correo: texto(o.correo, 160),
    lider: texto(o.lider, 120),
    responsable_carga: texto(o.responsable_carga, 120),
    instalacion: { FrontEnd: texto(inst.FrontEnd), BackEnd: texto(inst.BackEnd) },
    requisitos: texto(o.requisitos),
    observaciones: texto(o.observaciones),
  };
}

export async function POST(req: Request) {
  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fallo("Tu sesión terminó. Vuelve a entrar.", 401);
  const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", user.id).single();
  if (perfil?.rol !== "administrador") return fallo("Solo un administrador puede generar documentos.", 403);
  if (!gitlabConfigurado()) return fallo("Falta conectar GitLab (variables de entorno).", 500);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fallo("No se pudo leer lo enviado. Prueba con menos o más pequeñas imágenes.", 400);
  }

  const despliegueId = String(form.get("despliegueId") ?? "");
  const documento = form.get("documento");
  if (!esDocumento(documento)) return fallo("Documento no válido.", 400);

  let datos: DatosDocumento;
  try {
    datos = limpiarDatos(JSON.parse(String(form.get("datos") ?? "")));
  } catch {
    return fallo("Los datos del documento no son válidos.", 400);
  }

  // Ramas, repositorios y encargados se vuelven a leer aquí: no se confía en lo que mande el navegador.
  const despliegue = await cargarDespliegue(supabase, despliegueId);
  if (!despliegue) return fallo("No se encontró el despliegue.", 404);
  const repos = despliegue.repos.filter((r) => r.documento === documento);
  if (!repos.length) return fallo("Este despliegue no tiene ramas para ese documento.", 400);

  for (const r of repos) {
    for (const x of r.ramas) {
      const sha = datos.commits[x.id] ?? "";
      if (!/^[0-9a-f]{7,40}$/i.test(sha)) return fallo(`Falta confirmar el commit de la rama «${x.nombre}».`, 400);
      // Sin encargado y sin cambios realizados no se genera el documento (se valida aquí aunque el asistente ya lo haga).
      const d = datos.detalle[x.id];
      if (!(d?.encargados || x.encargados) || !(d?.cambios || x.motivo))
        return fallo(`Falta el encargado o los cambios realizados de la rama «${x.nombre}».`, 400);
    }
  }

  const imagenesFijas: Record<string, ImagenBuf | undefined> = {};
  for (const i of await cargarImagenesFijas(supabase)) {
    const img = leerImagen(Buffer.from(i.base64, "base64"));
    if (img) imagenesFijas[i.clave] = img;
  }

  const archivos = async (clave: string) => {
    const lista: ImagenBuf[] = [];
    for (const f of form.getAll(clave).slice(0, 10)) {
      if (typeof f === "string") continue;
      const img = leerImagen(Buffer.from(await f.arrayBuffer()));
      if (img) lista.push(img);
    }
    return lista;
  };

  const capturas: Record<string, ImagenBuf[]> = {};
  for (const r of repos) {
    for (const c of CAPTURAS) {
      capturas[`${r.proyectoId}|${c.clave}`] = await archivos(`captura:${r.proyectoId}:${c.clave}`);
    }
  }
  const variables = await archivos("variables");

  const produccion = ramaProduccion();
  const raiz = (process.env.GITLAB_URL ?? "").replace(/\/$/, "");

  let buffer: Buffer;
  try {
    buffer = await construirDocumento({
      fecha: despliegue.fecha,
      documento,
      repos,
      datos,
      produccion,
      urlRepo: (r) => `${raiz}/${r.gitlabPath}/-/tree/${produccion}`,
      imagenesFijas,
      capturas,
      variables,
    });
  } catch {
    return fallo("No se pudo armar el documento. Inténtalo de nuevo.", 500);
  }

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nombreArchivo(despliegue.fecha, documento))}`,
      "Cache-Control": "no-store",
    },
  });
}
