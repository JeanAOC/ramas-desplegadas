// "2026-11-28" → "sábado 28 de noviembre de 2026" (sin desfases por zona horaria).
export function fechaLarga(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

// Días que faltan desde hoy: 0 = hoy, negativo = ya pasó.
export function diasHasta(iso: string): number {
  const hoy = new Date().toISOString().slice(0, 10);
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000);
}
