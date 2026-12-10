"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { OpcionRama } from "@/app/(app)/gitlab/acciones";

const MAXIMO = 50; // filas que se dibujan a la vez; el resto se alcanza escribiendo

// Marca en negrita la parte del nombre que coincide con lo escrito.
function resaltar(texto: string, q: string) {
  const i = q ? texto.toLowerCase().indexOf(q) : -1;
  if (i < 0) return texto;
  return (
    <>
      {texto.slice(0, i)}
      <mark className="bg-e-qa1-bg text-inherit">{texto.slice(i, i + q.length)}</mark>
      {texto.slice(i + q.length)}
    </>
  );
}

export function ComboboxRamas({
  id,
  name,
  valor,
  onCambio,
  opciones,
  cargando,
  invalido = false,
  describedBy,
}: {
  id: string;
  name: string;
  valor: string;
  onCambio: (v: string) => void;
  opciones: OpcionRama[];
  cargando: boolean;
  invalido?: boolean;
  describedBy?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const [navegado, setNavegado] = useState(false); // ¿se movió con las flechas?
  const lista = useRef<HTMLUListElement>(null);
  const idLista = useId();

  const q = valor.trim().toLowerCase();

  const filtradas = useMemo(() => {
    if (!q) return opciones;
    const coinciden = opciones.filter((o) => o.nombre.toLowerCase().includes(q));
    // Las que empiezan con lo escrito van primero (el orden previo se conserva).
    return [
      ...coinciden.filter((o) => o.nombre.toLowerCase().startsWith(q)),
      ...coinciden.filter((o) => !o.nombre.toLowerCase().startsWith(q)),
    ];
  }, [opciones, q]);

  const visibles = filtradas.slice(0, MAXIMO);
  const indiceActivo = Math.min(activo, Math.max(visibles.length - 1, 0));
  const hayPanel = abierto && (cargando || opciones.length > 0);

  function elegir(nombre: string) {
    onCambio(nombre);
    setAbierto(false);
    setNavegado(false);
  }

  function mover(delta: number) {
    if (!visibles.length) return;
    const siguiente = (indiceActivo + delta + visibles.length) % visibles.length;
    setActivo(siguiente);
    setNavegado(true);
    setAbierto(true);
    // Mantiene visible la opción activa dentro de la lista con scroll.
    requestAnimationFrame(() =>
      (lista.current?.children[siguiente] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" }),
    );
  }

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        required
        role="combobox"
        aria-expanded={hayPanel}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-invalid={invalido ? true : undefined}
        aria-describedby={describedBy}
        aria-activedescendant={hayPanel && visibles.length ? `${idLista}-${indiceActivo}` : undefined}
        autoComplete="off"
        spellCheck={false}
        value={valor}
        placeholder="Escribe para buscar o pega el nombre"
        className="campo pr-9 font-mono"
        onChange={(e) => {
          onCambio(e.target.value);
          setAbierto(true);
          setActivo(0);
          setNavegado(false);
        }}
        onFocus={() => setAbierto(true)}
        onBlur={() => setAbierto(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            mover(1);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            mover(-1);
          } else if (e.key === "Enter" && hayPanel && navegado && visibles[indiceActivo]) {
            e.preventDefault(); // elegir, no enviar el formulario
            elegir(visibles[indiceActivo].nombre);
          } else if (e.key === "Escape" && abierto) {
            e.preventDefault();
            setAbierto(false);
          }
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-suave"
      >
        ▾
      </span>

      {hayPanel && (
        <div className="panel absolute left-0 right-0 z-30 mt-1 shadow-[0_8px_24px_rgb(38_50_58_/_0.18)]">
          <p className="border-b border-borde-suave bg-fondo px-3 py-1.5 text-xs text-suave">
            {cargando
              ? "Buscando ramas en GitLab…"
              : `${filtradas.length} de ${opciones.length} ramas de GitLab sin registrar`}
          </p>

          {!cargando && (
            <ul id={idLista} role="listbox" ref={lista} className="max-h-64 overflow-y-auto">
              {visibles.map((o, i) => (
                <li
                  key={o.nombre}
                  id={`${idLista}-${i}`}
                  role="option"
                  aria-selected={i === indiceActivo}
                  // mouseDown (no click): se elige antes de que el campo pierda el foco
                  onMouseDown={(e) => {
                    e.preventDefault();
                    elegir(o.nombre);
                  }}
                  onMouseMove={() => i !== indiceActivo && setActivo(i)}
                  className={`cursor-pointer border-l-4 px-3 py-2 ${
                    i === indiceActivo ? "border-charcoal bg-fondo" : "border-transparent"
                  }`}
                >
                  <p className="truncate font-mono text-[13px] font-bold">{resaltar(o.nombre, q)}</p>
                  <p className="truncate text-xs text-suave">
                    {o.autor ?? "Autor desconocido"} · {o.fecha ?? "sin fecha"}
                  </p>
                </li>
              ))}
              {visibles.length === 0 && (
                <li className="px-3 py-3 text-sm text-suave">
                  Ninguna rama coincide. Puedes usar el nombre tal como lo escribiste.
                </li>
              )}
            </ul>
          )}

          {!cargando && filtradas.length > MAXIMO && (
            <p className="border-t border-borde-suave bg-fondo px-3 py-1.5 text-xs text-suave">
              Mostrando las {MAXIMO} más recientes. Sigue escribiendo para acotar.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
