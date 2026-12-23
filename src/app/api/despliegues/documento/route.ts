import { crearClienteServidor } from "@/lib/supabase/servidor";
import { gitlabConfigurado, ramaProduccion } from "@/lib/gitlab";
import { cargarCapturas, cargarDespliegue, cargarImagenesFijas } from "@/lib/documento-datos";
import { construirDocumento, leerImagen, type ImagenBuf } from "@/lib/documento-docx";
import { CAPTURAS, MAX_CAPTURAS_POR_ZONA, esDocumento, nombreArchivo, type DatosDocumento } from "@/lib/documentos";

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

  // Puede venir más de un despliegue (varios del mismo día se juntan en un solo documento).
  const despliegueIds = form.getAll("despliegueId").map(String).filter(Boolean).slice(0, 20);
  const documento = form.get("documento");
  if (!esDocumento(documento)) return fallo("Documento no válido.", 400);

  let datos: DatosDocumento;
  try {
    datos = limpiarDatos(JSON.parse(String(form.get("datos") ?? "")));
  } catch {
    return fallo("Los datos del documento no son válidos.", 400);
  }

  // Ramas, repositorios y encargados se vuelven a leer aquí: no se confía en lo que mande el navegador.
  const despliegue = await cargarDespliegue(supabase, despliegueIds);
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

  // El artefacto desplegado solo se agrega después del despliegue (cuando ya está marcado como realizado).
  const realizado = despliegue.estado === "realizado";

  // Capturas nuevas que llegan en esta petición.
  const nuevas: { proyectoId: string | null; clave: string; img: ImagenBuf }[] = [];
  for (const r of repos) {
    for (const c of CAPTURAS) {
      if (c.clave === "artefacto" && !realizado) continue;
      for (const img of await archivos(`captura:${r.proyectoId}:${c.clave}`)) {
        nuevas.push({ proyectoId: r.proyectoId, clave: c.clave, img });
      }
    }
  }
  for (const img of await archivos("variables")) nuevas.push({ proyectoId: null, clave: "variables", img });

  // Se guardan por fecha para no pedirlas otra vez (por ejemplo, al agregar el artefacto después del despliegue).
  // Si la tabla todavía no existe (falta el SQL), se usan solo las que llegaron ahora.
  const yaGuardadas = await cargarCapturas(supabase, despliegue.fecha, documento);
  let guardadas = yaGuardadas;
  if (yaGuardadas !== null && nuevas.length) {
    const cuenta = new Map<string, number>();
    yaGuardadas.forEach((g) => cuenta.set(`${g.proyecto_id}|${g.clave}`, (cuenta.get(`${g.proyecto_id}|${g.clave}`) ?? 0) + 1));
    const filas = [];
    for (const n of nuevas) {
      const zona = `${n.proyectoId}|${n.clave}`;
      const usadas = cuenta.get(zona) ?? 0;
      if (usadas >= MAX_CAPTURAS_POR_ZONA) continue;
      cuenta.set(zona, usadas + 1);
      filas.push({
        fecha: despliegue.fecha,
        documento,
        proyecto_id: n.proyectoId,
        clave: n.clave,
        tipo: n.img.tipo === "png" ? "image/png" : "image/jpeg",
        base64: n.img.data.toString("base64"),
      });
    }
    if (filas.length) await supabase.from("despliegue_capturas").insert(filas);
    guardadas = await cargarCapturas(supabase, despliegue.fecha, documento);
  }

  // Para el Word se usan todas las guardadas (las de antes y las nuevas).
  const capturas: Record<string, ImagenBuf[]> = {};
  const variables: ImagenBuf[] = [];
  const agregar = (proyectoId: string | null, clave: string, img: ImagenBuf) => {
    if (clave === "artefacto" && !realizado) return;
    if (clave === "variables") variables.push(img);
    else (capturas[`${proyectoId}|${clave}`] ??= []).push(img);
  };
  if (guardadas !== null) {
    for (const g of guardadas) {
      const img = leerImagen(Buffer.from(g.base64, "base64"));
      if (img) agregar(g.proyecto_id, g.clave, img);
    }
  } else {
    nuevas.forEach((n) => agregar(n.proyectoId, n.clave, n.img));
  }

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
