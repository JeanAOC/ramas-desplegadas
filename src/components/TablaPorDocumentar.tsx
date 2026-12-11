"use client";

import Link from "next/link";
import { useState } from "react";
import { registrarEnLote } from "@/app/(app)/gitlab/acciones";
import { useAvisos } from "@/components/Avisos";

export type FilaGitlab = {
  clave: string; // "proyectoId|rama"
  proyectoId: string;
  proyecto: string;
  nombre: string;
  fecha: string | null;
  fechaHora: string | null; // "AAAA-MM-DD HH:mm"
  commitTitulo: string | null;
  commitAutor: string | null;
  commitUrl: string | null;
  tipo: string;
};

export function TablaPorDocumentar({
  filas,
  todas,
  editor,
}: {
  filas: FilaGitlab[];
  todas: string[]; // claves de todo lo que coincide con el filtro (todas las páginas)
  editor: boolean;
}) {
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [motivo, setMotivo] = useState("");
  const { ejecutar } = useAvisos();

  // El diseño depende del ANCHO REAL de la tabla (container queries), no del de la pantalla:
  // así cambia solo cuando se contrae o se expande el menú lateral.
  //   < @3xl : tarjetas apiladas (celular)
  //   ≥ @3xl : columnas Rama (con su proyecto) · Último commit (con autor y fecha) · botón
  //   ≥ @6xl : tabla completa, con Proyecto, Autor y Fecha en columnas propias
  // La última columna tiene ancho fijo para que encabezado y filas queden alineados.
  const columnas = editor
    ? "@3xl:grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1.4fr)_9.5rem] @6xl:grid-cols-[1.75rem_minmax(0,1.5fr)_minmax(0,0.85fr)_minmax(0,1.6fr)_minmax(0,0.65fr)_6.5rem_9.5rem]"
    : "@3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] @6xl:grid-cols-[minmax(0,1.5fr)_minmax(0,0.85fr)_minmax(0,1.6fr)_minmax(0,0.65fr)_6.5rem]";
  // En celular el contenido se sangra para alinearlo con el nombre de la rama (a la derecha de la casilla).
  const sangria = editor ? "col-start-2 @3xl:col-start-auto" : "";

  const clavesPagina = filas.map((f) => f.clave);
  const paginaCompleta = clavesPagina.length > 0 && clavesPagina.every((c) => elegidas.has(c));

  function alternar(clave: string) {
    setElegidas((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(clave)) nuevo.delete(clave);
      else nuevo.add(clave);
      return nuevo;
    });
  }

  function alternarPagina() {
    setElegidas((prev) => {
      const nuevo = new Set(prev);
      clavesPagina.forEach((c) => (paginaCompleta ? nuevo.delete(c) : nuevo.add(c)));
      return nuevo;
    });
  }

  async function aplicar(modo: "archivar" | "motivo") {
    const claves = [...elegidas];
    const ok = await ejecutar({
      cargando: modo === "archivar" ? "Archivando ramas…" : "Registrando ramas…",
      exito: modo === "archivar" ? "Ramas archivadas" : "Ramas registradas",
      fallo: "No se pudo guardar",
      accion: () => registrarEnLote(claves, modo, motivo),
    });
    if (ok) {
      setElegidas(new Set());
      setMotivo("");
    }
  }

  return (
    <div>
      {editor && (
        <div className="panel mt-4 border-l-4 border-l-slate p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <strong>{elegidas.size} seleccionadas</strong>
            {filas.length > 0 && (
              <button type="button" onClick={alternarPagina} className="boton-secundario boton-chico">
                {paginaCompleta ? "Quitar esta página" : "Seleccionar esta página"}
              </button>
            )}
            {todas.length > clavesPagina.length && (
              <button
                type="button"
                onClick={() => setElegidas(new Set(todas))}
                className="boton-secundario boton-chico"
              >
                Seleccionar las {todas.length} que coinciden con el filtro
              </button>
            )}
            {elegidas.size > 0 && (
              <button
                type="button"
                onClick={() => setElegidas(new Set())}
                className="boton-secundario boton-chico"
              >
                Quitar selección
              </button>
            )}
          </div>

          {elegidas.size > 0 && (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div>
                <label htmlFor="motivo-lote" className="etiqueta-campo">
                  Registrar todas con el mismo motivo
                </label>
                <textarea
                  id="motivo-lote"
                  rows={2}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Por qué se crearon estas ramas (mínimo 10 caracteres)."
                  className="campo mt-1"
                />
                <button type="button" onClick={() => aplicar("motivo")} className="boton mt-2">
                  Registrar {elegidas.size} con este motivo
                </button>
              </div>
              <div>
                <p className="etiqueta-campo">O dejarlas fuera</p>
                <p className="mt-1 text-sm text-suave">
                  Quedan como <strong>Archivadas</strong>, sin motivo, y dejan de aparecer aquí ni cuentan
                  como pendientes. Sirve para ramas viejas.
                </p>
                <button
                  type="button"
                  onClick={() => aplicar("archivar")}
                  className="boton-secundario mt-2"
                >
                  Archivar {elegidas.size}
                </button>
              </div>
            </div>
          )}

        </div>
      )}

      {filas.length === 0 ? (
        <p className="mt-4 border border-dashed border-slate p-8 text-suave">
          No hay ramas con esos filtros.
        </p>
      ) : (
        // Sin ancho fijo: nunca hace falta deslizar a los lados (ver "columnas" arriba).
        <div className="@container mt-4">
        <div className="panel">
          <div
            className={`hidden items-center gap-x-4 bg-charcoal px-3 py-2.5 text-xs font-bold uppercase tracking-wide text-white @3xl:grid ${columnas}`}
          >
            {editor && (
              <input
                type="checkbox"
                aria-label="Seleccionar esta página"
                checked={paginaCompleta}
                onChange={alternarPagina}
              />
            )}
            <span>Rama</span>
            <span className="hidden @6xl:block">Proyecto</span>
            <span>Último commit</span>
            <span className="hidden @6xl:block">Autor</span>
            <span className="hidden @6xl:block">Fecha</span>
            {editor && <span aria-hidden="true" />}
          </div>

          <ul>
            {filas.map((f) => (
              <li
                key={f.clave}
                className={`grid items-start gap-x-4 gap-y-2 border-b border-borde-suave px-3 py-3 last:border-0 hover:bg-fondo/60 ${
                  editor ? "grid-cols-[1.75rem_minmax(0,1fr)]" : "grid-cols-1"
                } ${columnas} ${elegidas.has(f.clave) ? "bg-fondo" : ""}`}
              >
                {editor && (
                  <input
                    type="checkbox"
                    className="mt-1"
                    aria-label={`Seleccionar ${f.nombre}`}
                    checked={elegidas.has(f.clave)}
                    onChange={() => alternar(f.clave)}
                  />
                )}

                <div className="min-w-0">
                  <p className="break-all font-mono text-[13px] font-bold">{f.nombre}</p>
                  <p className="text-xs text-suave @6xl:hidden">{f.proyecto}</p>
                </div>

                <p className="hidden min-w-0 truncate text-suave @6xl:block" title={f.proyecto}>
                  {f.proyecto}
                </p>

                <div className={`min-w-0 ${sangria}`}>
                  {f.commitTitulo ? (
                    f.commitUrl ? (
                      <a
                        href={f.commitUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={f.commitTitulo}
                        className="line-clamp-2 underline-offset-2 hover:underline"
                      >
                        {f.commitTitulo}
                      </a>
                    ) : (
                      <span title={f.commitTitulo} className="line-clamp-2">
                        {f.commitTitulo}
                      </span>
                    )
                  ) : (
                    <span className="text-suave">Sin mensaje de commit</span>
                  )}
                  <p className="mt-0.5 text-xs text-suave @6xl:hidden">
                    {f.commitAutor ?? "Autor desconocido"} · <span className="tabular-nums">{f.fechaHora ?? "sin fecha"}</span>
                  </p>
                </div>

                <p className="hidden min-w-0 truncate text-suave @6xl:block" title={f.commitAutor ?? undefined}>
                  {f.commitAutor ?? "—"}
                </p>
                <p className="hidden tabular-nums text-suave @6xl:block">
                  {f.fecha ?? "—"}
                  {f.fechaHora && <span className="block text-xs">{f.fechaHora.slice(11)}</span>}
                </p>

                {editor && (
                  <Link
                    href={`/ramas/nueva?proyecto=${f.proyectoId}&nombre=${encodeURIComponent(f.nombre)}`}
                    className={`boton-secundario boton-chico justify-self-start whitespace-nowrap @3xl:justify-self-end ${sangria}`}
                  >
                    Escribir el motivo
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
        </div>
      )}
    </div>
  );
}
