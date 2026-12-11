"use client";

import { useEffect } from "react";
import { crearClienteNavegador } from "@/lib/supabase/navegador";
import { useAvisos } from "@/components/Avisos";
import { FondoRamas } from "@/components/FondoRamas";

// Inicio de sesión único (SSO) con la cuenta de la empresa en Microsoft Entra ID.
// No hay correo ni contraseña propios: Microsoft valida a la persona y Supabase crea la sesión.
export default function Entrar() {
  const { ejecutar, cargandoSolo } = useAvisos();

  useEffect(() => {
    // Si la vuelta desde Microsoft falló, /auth/callback nos manda aquí con ?error=...
    const parametros = new URLSearchParams(window.location.search);
    const motivo = parametros.get("error");
    const detalle = (parametros.get("detalle") ?? "").replace(/\+/g, " ").slice(0, 160);
    if (motivo) {
      window.history.replaceState(null, "", "/entrar");
      const mensajes: Record<string, string> = {
        permiso:
          "Microsoft pidió permiso para leer tu nombre y correo, y no se concedió. Inténtalo de nuevo y pulsa «Aceptar» en esa pantalla. Si no te deja, pide a un administrador de Microsoft que apruebe la aplicación.",
        perfil:
          "Microsoft te dejó entrar, pero no entregó tu perfil o tu correo. Avisa a un administrador de Microsoft: debe revisar los permisos de la aplicación (email, profile, User.Read) y que tu cuenta tenga un correo registrado.",
      };
      const base =
        mensajes[motivo] ??
        "No se pudo completar el inicio de sesión con Microsoft. Inténtalo de nuevo; si sigue igual, avisa a un administrador.";
      void ejecutar({
        cargando: "Revisando…",
        exito: "",
        fallo: "No se pudo iniciar sesión",
        accion: async () => ({ error: detalle ? `${base} (Detalle: ${detalle})` : base }),
      });
    }

    // Si se vuelve con la flecha "atrás" desde Microsoft, el navegador puede restaurar esta página
    // con el aviso de carga abierto: se recarga para empezar limpio.
    const alVolver = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, [ejecutar]);

  async function entrarConMicrosoft() {
    const supabase = crearClienteNavegador();
    cargandoSolo("Abriendo el inicio de sesión de Microsoft…");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "azure",
      options: {
        scopes: "email", // Entra no siempre entrega el correo si no se pide
        redirectTo: `${window.location.origin}/auth/callback`, // al volver, /auth/callback lleva al inicio
      },
    });
    // Si todo sale bien el navegador se va a Microsoft y no llega aquí.
    if (error) {
      void ejecutar({
        cargando: "Revisando…",
        exito: "",
        fallo: "No se pudo iniciar con Microsoft",
        accion: async () => ({
          error: "El inicio de sesión con Microsoft no está disponible por ahora. Avisa a un administrador.",
        }),
      });
    }
  }

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-fondo px-4 py-10">
      <FondoRamas />
      {/* Un resplandor claro detrás de la tarjeta, para que destaque sobre el gráfico. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[min(100vw,52rem)] -translate-x-1/2 -translate-y-1/2"
        style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.85), rgba(255,255,255,0) 100%)" }}
      />

      <main className="relative w-[min(100%,26rem)]">
        <div className="panel tarjeta-entrada border-t-4 border-t-charcoal px-8 pb-8 pt-9 shadow-[0_24px_50px_-24px_rgba(54,69,79,0.45)]">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 items-center justify-center bg-charcoal text-white"
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="6" cy="5" r="2.2" />
              <circle cx="6" cy="19" r="2.2" />
              <circle cx="18" cy="9" r="2.2" />
              <path d="M6 7.2v9.6M18 11.2c0 4-6 3-12 5.6" />
            </svg>
          </span>

          <h1 className="mt-5 text-2xl font-bold tracking-tight">Registro de ramas</h1>
          <p className="mt-1 text-sm text-suave">Entra con tu cuenta de la empresa.</p>

          <button
            type="button"
            onClick={entrarConMicrosoft}
            className="boton mt-7 flex w-full items-center justify-center gap-3 py-3"
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 21 21">
              <rect x="1" y="1" width="9" height="9" fill="#f25022" />
              <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
              <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
              <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
            </svg>
            Continuar con Microsoft
          </button>
        </div>
      </main>
    </div>
  );
}
