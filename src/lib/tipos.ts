export type Rol = "lector" | "editor" | "administrador";

export type EstadoRama =
  | "creada"
  | "en_qa1"
  | "en_qa2"
  | "lista_produccion"
  | "en_produccion"
  | "archivada";

// Orden = flujo real de una rama
export const ESTADOS: { valor: EstadoRama; etiqueta: string; clase: string }[] = [
  { valor: "creada", etiqueta: "Creada", clase: "bg-e-creada-bg text-e-creada-fg" },
  { valor: "en_qa1", etiqueta: "En QA1", clase: "bg-e-qa1-bg text-e-qa1-fg" },
  { valor: "en_qa2", etiqueta: "En QA2", clase: "bg-e-qa2-bg text-e-qa2-fg" },
  { valor: "lista_produccion", etiqueta: "Lista para producción", clase: "bg-e-lista-bg text-e-lista-fg" },
  { valor: "en_produccion", etiqueta: "En producción", clase: "bg-e-prod-bg text-e-prod-fg" },
  { valor: "archivada", etiqueta: "Archivada", clase: "bg-e-arch-bg text-e-arch-fg" },
];

/** Una rama con más de estos días, ya mezclada a producción en GitLab, se considera desplegada. */
export const DIAS_RAMA_ANTIGUA = 30;

/** Antigüedad mínima que se puede elegir en los botones de limpieza. 0 = sin mínimo (incluye las de hoy). */
export const PLAZOS_ANTIGUEDAD: { dias: number; etiqueta: string }[] = [
  { dias: 30, etiqueta: "Más de 30 días" },
  { dias: 7, etiqueta: "Más de 7 días" },
  { dias: 0, etiqueta: "Sin mínimo (también recientes)" },
];

export const estadoInfo =(v: string) =>
  ESTADOS.find((e) => e.valor === v) ?? ESTADOS[0];

export const ROLES: { valor: Rol; etiqueta: string }[] = [
  { valor: "lector", etiqueta: "Lector" },
  { valor: "editor", etiqueta: "Editor" },
  { valor: "administrador", etiqueta: "Administrador" },
];

export type Perfil = { id: string; email: string; nombre: string; rol: Rol };

export type RamaFila = {
  id: string;
  nombre: string;
  motivo: string | null;
  solicitante: string | null;
  fecha_creacion: string | null;
  ultimo_commit?: string | null; // fecha y hora del último commit en GitLab (la llena la sincronización)
  url: string | null;
  estado: EstadoRama;
  origen: "excel" | "gitlab" | "manual";
  existe_en_gitlab: boolean | null;
  mergeada_a_produccion: boolean | null;
  numero_caso: string | null; // ticket (p. ej. de JudIT) que originó la rama
  tiene_plan: boolean; // ¿ya existe el plan de trabajo de ese caso?
  proyecto: { id: string; nombre: string } | null;
  encargados: { nombre: string }[];
};
