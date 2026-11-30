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

export const estadoInfo = (v: string) =>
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
  url: string | null;
  estado: EstadoRama;
  origen: "excel" | "gitlab" | "manual";
  existe_en_gitlab: boolean | null;
  mergeada_a_produccion: boolean | null;
  proyecto: { id: string; nombre: string } | null;
  encargados: { nombre: string }[];
};
