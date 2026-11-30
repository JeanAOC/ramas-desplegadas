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
        <div className="panel mt-4 overflow-x-auto">
          <table className="w-full min-w-[960px] text-left">
            <thead className="bg-charcoal text-xs uppercase tracking-wide text-white">
              <tr>
                {editor && (
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar esta página"
                      checked={paginaCompleta}
                      onChange={alternarPagina}
                    />
                  </th>
                )}
                <th className="px-3 py-2.5 font-bold">Rama</th>
                <th className="px-3 py-2.5 font-bold">Proyecto</th>
                <th className="px-3 py-2.5 font-bold">Último commit</th>
                <th className="px-3 py-2.5 font-bold">Autor</th>
                <th className="px-3 py-2.5 font-bold">Fecha</th>
                <th className="px-3 py-2.5 font-bold"><span className="sr-only">Acción</span></th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr
                  key={f.clave}
                  className={`border-b border-borde-suave last:border-0 hover:bg-fondo/60 ${
                    elegidas.has(f.clave) ? "bg-fondo" : ""
                  }`}
                >
                  {editor && (
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${f.nombre}`}
                        checked={elegidas.has(f.clave)}
                        onChange={() => alternar(f.clave)}
                      />
                    </td>
                  )}
                  <td className="px-3 py-2 font-mono text-[13px] font-bold">{f.nombre}</td>
                  <td className="px-3 py-2 text-suave">{f.proyecto}</td>
                  <td className="max-w-sm px-3 py-2">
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
                        <span title={f.commitTitulo} className="line-clamp-2">{f.commitTitulo}</span>
                      )
                    ) : (
                      <span className="text-suave">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-suave">{f.commitAutor ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums text-suave">{f.fecha ?? "—"}</td>
                  <td className="px-3 py-2 text-right">
                    {editor && (
                      <Link
                        href={`/ramas/nueva?proyecto=${f.proyectoId}&nombre=${encodeURIComponent(f.nombre)}`}
                        className="boton-secundario boton-chico whitespace-nowrap"
                      >
                        Escribir el motivo
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
