// Importa "Ramas GIT 2026.xlsx" (hoja Hoja1) a Supabase.
//
//   Revisar sin escribir nada:  node scripts/importar-excel.mjs "ruta.xlsx" --simular
//   Importar de verdad:         node --env-file=.env.local scripts/importar-excel.mjs "ruta.xlsx"
//
// Es seguro repetirlo: usa upsert por (proyecto, nombre de rama).

import ExcelJS from "exceljs";
import { createClient } from "@supabase/supabase-js";

const archivo = process.argv[2];
const simular = process.argv.includes("--simular");
if (!archivo) {
  console.error('Uso: node scripts/importar-excel.mjs "ruta.xlsx" [--simular]');
  process.exit(1);
}

// ── Reglas de limpieza ──────────────────────────────────────────────
// La dirección de GitLab sale de GITLAB_URL (.env.local); si falta, las ramas quedan sin enlace.
const GITLAB = (process.env.GITLAB_URL ?? "").replace(/\/$/, "");

// Estado del Excel → estado de la app.
// ⚠ "Desplegada" es ambiguo en el Excel (¿QA o producción?). Ajustar aquí.
const ESTADOS = {
  pendiente: "creada",
  desplegada: "en_qa2",
  "actualizada a produccion": "en_produccion",
};

// Variantes de nombre → nombre oficial
const PERSONAS = {
  "paul campana": "Paúl Campaña",
  "josselyn jacome": "Josselyn Jácome",
  "josselin jacome": "Josselyn Jácome",
  "fernanda cordova": "Fernanda Córdova",
  "jeremy munoz": "Jeremy Muñoz",
};

const plano = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const persona = (s) => {
  const limpio = String(s ?? "").trim().replace(/\s+/g, " ");
  return PERSONAS[plano(limpio)] ?? limpio;
};

const personas = (s) =>
  String(s ?? "")
    .split(/[,/]|\sy\s/)
    .map(persona)
    .filter(Boolean);

const texto = (v) =>
  v == null ? "" : typeof v === "object" ? (v.text ?? v.result ?? "") : String(v);

// ── Leer Excel ──────────────────────────────────────────────────────
const libro = new ExcelJS.Workbook();
await libro.xlsx.readFile(archivo);
const hoja = libro.getWorksheet("Hoja1") ?? libro.worksheets[0];

const filas = [];
hoja.eachRow((fila, n) => {
  if (n === 1) return;
  const [, rama, solicitante, fecha, proyecto, encargado, descripcion, url, estado] =
    fila.values;
  if (!texto(rama).trim()) return;
  filas.push({
    nombre: texto(rama).trim(),
    solicitante: persona(texto(solicitante)),
    fecha: fecha instanceof Date ? fecha.toISOString().slice(0, 10) : null,
    proyecto: texto(proyecto).trim(),
    encargados: personas(texto(encargado)),
    motivo: texto(descripcion).trim() || null,
    estadoExcel: texto(estado).trim(),
  });
});

// ── Resumen ─────────────────────────────────────────────────────────
const cuenta = (campo) =>
  filas.reduce((m, f) => ((m[campo(f)] = (m[campo(f)] ?? 0) + 1), m), {});
console.log(`Ramas leídas: ${filas.length}`);
console.log("Por proyecto:", cuenta((f) => f.proyecto));
console.log("Por estado del Excel:", cuenta((f) => f.estadoExcel || "(vacío)"));
console.log("Sin motivo:", filas.filter((f) => !f.motivo).length);
console.log(
  "Personas encontradas:",
  [...new Set(filas.flatMap((f) => [f.solicitante, ...f.encargados]))].sort(),
);

if (simular) {
  console.log("\n--simular: no se escribió nada en Supabase.");
  process.exit(0);
}

// ── Escribir en Supabase ────────────────────────────────────────────
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

const { data: proyectos, error: ep } = await supabase
  .from("proyectos")
  .select("id, nombre, gitlab_path");
if (ep) throw ep;
const porNombre = Object.fromEntries(proyectos.map((p) => [plano(p.nombre), p]));

let importadas = 0;
const sinProyecto = new Set();

for (const f of filas) {
  const proyecto = porNombre[plano(f.proyecto)];
  if (!proyecto) {
    sinProyecto.add(f.proyecto);
    continue;
  }
  const estado = ESTADOS[plano(f.estadoExcel)] ?? "creada";

  const { data: rama, error } = await supabase
    .from("ramas")
    .upsert(
      {
        proyecto_id: proyecto.id,
        nombre: f.nombre,
        motivo: f.motivo,
        solicitante: f.solicitante,
        fecha_creacion: f.fecha,
        url: GITLAB ? `${GITLAB}/${proyecto.gitlab_path}/-/tree/${encodeURIComponent(f.nombre)}` : null,
        estado,
        origen: "excel",
      },
      { onConflict: "proyecto_id,nombre" },
    )
    .select("id")
    .single();
  if (error) {
    console.error(`✗ ${f.proyecto}/${f.nombre}: ${error.message}`);
    continue;
  }

  if (f.encargados.length) {
    await supabase
      .from("ramas_encargados")
      .upsert(f.encargados.map((nombre) => ({ rama_id: rama.id, nombre })), {
        onConflict: "rama_id,nombre",
      });
  }
  importadas++;
}

console.log(`\nImportadas: ${importadas} de ${filas.length}`);
if (sinProyecto.size) console.log("Proyectos no encontrados:", [...sinProyecto]);
