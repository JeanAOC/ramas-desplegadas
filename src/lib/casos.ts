// Número de caso (ticket) y plan de trabajo de una rama: reglas compartidas por los formularios.

/**
 * Limpia y valida el número de caso. Vacío = sin caso (null).
 * Acepta letras, números y . _ - (p. ej. "1105455" o "INC-1105455"), hasta 30 caracteres.
 */
export function validarCaso(valor: FormDataEntryValue | null): { caso: string | null; error?: string } {
  const caso = String(valor ?? "").trim();
  if (!caso) return { caso: null };
  if (caso.length > 30) return { caso: null, error: "El número de caso es muy largo (máximo 30 caracteres)." };
  if (!/^[A-Za-z0-9._-]+$/.test(caso))
    return {
      caso: null,
      error: "El número de caso solo puede llevar letras, números, puntos y guiones (sin espacios).",
    };
  return { caso };
}

/** Un plan de trabajo siempre pertenece a un caso: si se marca el plan, hace falta el número. */
export function validarPlan(tienePlan: boolean, caso: string | null): string | null {
  return tienePlan && !caso ? "Para marcar que tiene plan de trabajo, escribe el número de caso." : null;
}
