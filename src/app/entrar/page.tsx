"use client";

import { useEffect } from "react";
import { crearClienteNavegador } from "@/lib/supabase/navegador";
import { useAvisos } from "@/components/Avisos";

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
    <div className="grid min-h-screen md:grid-cols-[1fr_minmax(400px,480px)]">
      <section className="hidden bg-charcoal p-12 text-white md:flex md:flex-col md:justify-between">
        <p className="text-sm font-bold tracking-wide">Registro de ramas</p>
        <div className="max-w-md border-l-4 border-slate pl-6">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            Qué rama se creó, por qué, y cuándo sale a producción.
          </h1>
          <p className="mt-4 text-white/75">
            Un solo lugar para el equipo, conectado a GitLab, en lugar de una hoja de cálculo.
          </p>
        </div>
        <p className="text-xs text-white/60">QA1 · QA2 · Producción</p>
      </section>

      <main className="flex flex-col justify-center bg-superficie px-8 py-12 md:px-12">
        <p className="mb-6 text-sm font-bold tracking-wide md:hidden">Registro de ramas</p>
        <h2 className="text-xl font-bold">Entrar</h2>
        <p className="mt-1 text-sm text-suave">
          Usa tu cuenta de la empresa. No necesitas crear otra contraseña.
        </p>

        <button type="button" onClick={entrarConMicrosoft} className="boton mt-6 flex items-center justify-center gap-3 py-3">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 21 21">
            <rect x="1" y="1" width="9" height="9" fill="#f25022" />
            <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
            <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
            <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
          </svg>
          Entrar con la cuenta de la empresa
        </button>

        <p className="mt-6 text-xs text-suave">
          Si es tu primera vez, tu usuario queda como Lector hasta que un administrador te dé permisos.
        </p>
      </main>
    </div>
  );
}
