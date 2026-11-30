"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";

type Estado =
  | { tipo: "cargando"; titulo: string }
  | { tipo: "exito"; titulo: string; mensaje?: string }
  | { tipo: "error"; titulo: string; mensaje: string }
  | { tipo: "confirmar"; titulo: string; mensaje: string; textoConfirmar: string; peligro: boolean };

type Resultado = { error: string | null; mensaje?: string };

type Opciones = {
  /** Texto mientras se espera, p. ej. "Leyendo GitLab…" */
  cargando: string;
  /** Título del aviso de éxito. */
  exito: string;
  /** Título del aviso de error. Por defecto "No se pudo completar". */
  fallo?: string;
  accion: () => Promise<Resultado>;
  /** Si es true, al terminar bien el aviso se cierra sin mostrar éxito (p. ej. antes de cambiar de página). */
  sinExito?: boolean;
};

type OpcionesConfirmar = {
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
  /** Pinta la confirmación en rojo (acciones que no se pueden deshacer). */
  peligro?: boolean;
};

type Contexto = {
  ejecutar: (o: Opciones) => Promise<boolean>;
  /** Pregunta antes de una acción delicada. Devuelve true si la persona confirma. */
  confirmar: (o: OpcionesConfirmar) => Promise<boolean>;
  /** Va a otra dirección mostrando "cargando" hasta que la página nueva esté lista. */
  navegar: (href: string, texto?: string) => void;
  /** Muestra "cargando" sin acción propia (p. ej. un formulario que recarga la página). */
  cargandoSolo: (texto: string) => void;
};

const AvisosContexto = createContext<Contexto | null>(null);

export function useAvisos() {
  const c = useContext(AvisosContexto);
  if (!c) throw new Error("useAvisos debe usarse dentro de <Avisos>.");
  return c;
}

const COLOR = {
  cargando: "border-t-slate",
  exito: "border-t-e-prod-fg",
  error: "border-t-peligro",
  confirmar: "border-t-slate",
} as const;

export function Avisos({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const respuesta = useRef<((ok: boolean) => void) | null>(null);

  // Abre o cierra el <dialog> nativo según haya aviso.
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (estado && !d.open) d.showModal();
    if (!estado && d.open) d.close();
  }, [estado]);

  const cerrar = useCallback(() => setEstado(null), []);

  const resolver = useCallback((ok: boolean) => {
    respuesta.current?.(ok);
    respuesta.current = null;
    setEstado(null);
  }, []);

  const ejecutar = useCallback(async (o: Opciones) => {
    setEstado({ tipo: "cargando", titulo: o.cargando });
    try {
      const r = await o.accion();
      if (r.error) {
        setEstado({ tipo: "error", titulo: o.fallo ?? "No se pudo completar", mensaje: r.error });
        return false;
      }
      if (o.sinExito) {
        setEstado(null);
        return true;
      }
      // El aviso de éxito se queda hasta que la persona pulse "Aceptar".
      setEstado({ tipo: "exito", titulo: o.exito, mensaje: r.mensaje });
      return true;
    } catch {
      setEstado({
        tipo: "error",
        titulo: o.fallo ?? "No se pudo completar",
        mensaje: "Ocurrió un problema inesperado. Inténtalo de nuevo.",
      });
      return false;
    }
  }, []);

  const confirmar = useCallback(
    (o: OpcionesConfirmar) =>
      new Promise<boolean>((resolve) => {
        respuesta.current = resolve;
        setEstado({
          tipo: "confirmar",
          titulo: o.titulo,
          mensaje: o.mensaje,
          textoConfirmar: o.textoConfirmar ?? "Confirmar",
          peligro: !!o.peligro,
        });
      }),
    [],
  );

  // Navegación con aviso: la transición dura hasta que la página nueva se muestra.
  const router = useRouter();
  const [navegando, iniciarNavegacion] = useTransition();
  const esperandoPagina = useRef(false);

  useEffect(() => {
    if (!navegando && esperandoPagina.current) {
      esperandoPagina.current = false;
      setEstado(null);
    }
  }, [navegando]);

  const navegar = useCallback(
    (href: string, texto = "Cargando…") => {
      esperandoPagina.current = true;
      setEstado({ tipo: "cargando", titulo: texto });
      iniciarNavegacion(() => router.push(href));
    },
    [router],
  );

  const cargandoSolo = useCallback((texto: string) => {
    setEstado({ tipo: "cargando", titulo: texto });
  }, []);

  const peligro = estado?.tipo === "confirmar" && estado.peligro;

  return (
    <AvisosContexto.Provider value={{ ejecutar, confirmar, navegar, cargandoSolo }}>
      {children}
      <dialog
        ref={dialogo}
        aria-labelledby="aviso-titulo"
        aria-describedby="aviso-mensaje"
        // Mientras carga no se puede cerrar con Esc; en una confirmación, Esc = cancelar.
        onCancel={(e) => {
          if (estado?.tipo === "cargando") e.preventDefault();
          else if (estado?.tipo === "confirmar") {
            e.preventDefault();
            resolver(false);
          } else cerrar();
        }}
        onClose={() => {
          if (estado && estado.tipo !== "cargando" && estado.tipo !== "confirmar") setEstado(null);
        }}
        className="aviso"
      >
        {estado && (
          <div
            role={estado.tipo === "error" || estado.tipo === "confirmar" ? "alertdialog" : "status"}
            className={`aviso-caja panel flex w-[min(92vw,24rem)] flex-col items-center border-t-4 px-6 pb-6 pt-7 text-center ${
              peligro ? "border-t-peligro" : COLOR[estado.tipo]
            }`}
          >
            <span aria-hidden="true" className="flex h-20 w-20 items-center justify-center">
              {estado.tipo === "cargando" && <span className="aviso-spinner aviso-spinner-grande" />}
              {estado.tipo === "exito" && (
                <span className="aviso-icono border-e-prod-fg text-e-prod-fg">✓</span>
              )}
              {estado.tipo === "error" && (
                <span className="aviso-icono border-peligro text-peligro">✕</span>
              )}
              {estado.tipo === "confirmar" && (
                <span className={`aviso-icono ${peligro ? "border-peligro text-peligro" : "border-slate text-charcoal"}`}>
                  ?
                </span>
              )}
            </span>

            <h2 id="aviso-titulo" className="mt-4 text-xl font-bold">
              {estado.titulo}
            </h2>
            {estado.tipo === "cargando" ? (
              <p id="aviso-mensaje" className="mt-2 text-sm text-suave">
                Por favor espere.
              </p>
            ) : (
              "mensaje" in estado &&
              estado.mensaje && (
                <p id="aviso-mensaje" className="mt-2 text-sm text-suave">
                  {estado.mensaje}
                </p>
              )
            )}

            {estado.tipo === "confirmar" && (
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  autoFocus
                  onClick={() => resolver(true)}
                  className={`boton px-6 py-2.5 ${peligro ? "!border-peligro !bg-peligro" : ""}`}
                >
                  {estado.textoConfirmar}
                </button>
                <button
                  type="button"
                  onClick={() => resolver(false)}
                  className="boton-secundario px-6 py-2.5"
                >
                  Cancelar
                </button>
              </div>
            )}

            {(estado.tipo === "exito" || estado.tipo === "error") && (
              <button type="button" autoFocus onClick={cerrar} className="boton mt-6 px-8 py-2.5">
                Aceptar
              </button>
            )}
          </div>
        )}
      </dialog>
    </AvisosContexto.Provider>
  );
}
