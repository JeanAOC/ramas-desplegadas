// Tipos y constantes compartidos por el modal, las acciones del servidor y el generador del Word.
// No importa nada del servidor: se puede usar también en componentes de cliente.

export const DOCUMENTOS = ["SGDE", "SGDE ADMIN"] as const;
export type NombreDocumento = (typeof DOCUMENTOS)[number];
export const esDocumento = (v: unknown): v is NombreDocumento =>
  typeof v === "string" && (DOCUMENTOS as readonly string[]).includes(v);

export type TipoRepo = "FrontEnd" | "BackEnd";
export const TIPOS_REPO: TipoRepo[] = ["FrontEnd", "BackEnd"];

// Capturas que se pueden adjuntar por repositorio (todas opcionales).
export const CAPTURAS = [
  { clave: "aprobados", etiqueta: "Commits aprobados" },
  { clave: "a_desplegar", etiqueta: "Commit a desplegar" },
  { clave: "desplegado", etiqueta: "Commit desplegado" },
  { clave: "artefacto", etiqueta: "Artefacto desplegado" },
] as const;

// Imágenes que se suben una sola vez en «Configurar documentos».
export const IMAGENES_FIJAS = [
  { clave: "logo", etiqueta: "Logo del encabezado" },
  { clave: "banner", etiqueta: "Banner del pie de página" },
  { clave: "firma_responsable_carga", etiqueta: "Firma del responsable de carga" },
  { clave: "firma_lider", etiqueta: "Firma del líder de equipo" },
] as const;
export const esClaveImagenFija = (v: unknown): v is (typeof IMAGENES_FIJAS)[number]["clave"] =>
  IMAGENES_FIJAS.some((i) => i.clave === v);

export type ConfigDocumento = {
  responsable: string;
  correo: string;
  lider: string;
  responsable_carga: string;
  instalacion_frontend: string;
  instalacion_backend: string;
  requisitos: string;
  observaciones: string;
};

export const CONFIG_VACIA: ConfigDocumento = {
  responsable: "",
  correo: "",
  lider: "",
  responsable_carga: "",
  instalacion_frontend: "",
  instalacion_backend: "",
  requisitos: "No aplica",
  observaciones: "No aplica",
};

// Un commit que se ofrece en el modal para confirmar «¿es este commit?».
export type CommitOpcion = {
  sha: string;
  titulo: string;
  autor: string | null;
  fechaHora: string | null;
  origen: string; // de dónde sale la sugerencia
};

export type RamaPreparada = {
  ramaId: string;
  nombre: string;
  encargados: string;
  motivo: string;
  opciones: CommitOpcion[]; // la primera es la sugerida
};

export type RepoPreparado = {
  proyectoId: string;
  repo: string; // nombre del repositorio
  tipo: TipoRepo;
  ramas: RamaPreparada[];
};

export type DocumentoPreparado = {
  documento: NombreDocumento;
  repos: RepoPreparado[];
  actividades: string[];
  config: ConfigDocumento;
};

export type PreparacionDespliegue = {
  fecha: string; // AAAA-MM-DD
  documentos: DocumentoPreparado[];
  sinDocumento: string[]; // ramas cuyo proyecto aún no tiene documento asignado
  faltanImagenes: string[]; // etiquetas de las imágenes fijas que aún no se han subido
  gitlabListo: boolean;
};

// Lo que el modal manda al generar el documento (las ramas, repos y nombres se vuelven a leer en el servidor).
export type DatosDocumento = {
  commits: Record<string, string>; // ramaId -> hash elegido
  // Encargado y «cambios realizados» de cada rama (ramaId -> textos). Parten de lo registrado en la app y se
  // pueden completar en el asistente; si falta alguno, no se genera el documento.
  detalle: Record<string, { encargados: string; cambios: string }>;
  actividades: string[];
  responsable: string;
  correo: string;
  lider: string;
  responsable_carga: string;
  instalacion: Record<TipoRepo, string>;
  requisitos: string;
  observaciones: string;
};

export const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/** "2026-10-16" -> "16 de Octubre de 2026" (como en los documentos existentes). */
export function fechaDocumento(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/** "2026-10-16" -> "Despliegue 16 Octubre 2026 SGDE.docx" */
export function nombreArchivo(iso: string, documento: string) {
  const [a, m, d] = iso.split("-").map(Number);
  return `Despliegue ${d} ${MESES[m - 1]} ${a} ${documento}.docx`;
}
