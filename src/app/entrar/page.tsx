"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { crearClienteNavegador } from "@/lib/supabase/navegador";
import { useAvisos } from "@/components/Avisos";

type Modo = "entrar" | "crear";

export default function Entrar() {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>("entrar");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const { ejecutar, navegar } = useAvisos();

  function cambiarModo(m: Modo) {
    setModo(m);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const supabase = crearClienteNavegador();

    const ok = await ejecutar({
      cargando: modo === "crear" ? "Creando tu cuenta…" : "Entrando…",
      exito: "Listo",
      fallo: modo === "crear" ? "No se pudo crear la cuenta" : "No se pudo entrar",
      sinExito: true, // al terminar bien se pasa directo a la aplicación
      accion: async () => {
        if (modo === "crear") {
          const { data, error } = await supabase.auth.signUp({
            email: correo.trim(),
            password: clave,
            options: { data: { full_name: nombre.trim() } },
          });
          if (error) {
            return {
              error: error.message.toLowerCase().includes("already")
                ? "Ese correo ya tiene una cuenta. Entra con tu contraseña."
                : "No pudimos crear la cuenta. Revisa los datos e inténtalo de nuevo.",
            };
          }
          // Supabase tiene activa la confirmación por correo: no hay sesión todavía.
          if (!data.session) {
            return {
              error:
                "La cuenta se creó, pero Supabase exige confirmar el correo. Pide al administrador que desactive «Confirm email» (Auth → Providers → Email).",
            };
          }
          return { error: null };
        }
        const { error } = await supabase.auth.signInWithPassword({
          email: correo.trim(),
          password: clave,
        });
        return { error: error ? "Correo o contraseña incorrectos." : null };
      },
    });

    if (ok) {
      navegar("/", "Abriendo la aplicación…");
      router.refresh();
    }
  }

  const creando = modo === "crear";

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
        <h2 className="text-xl font-bold">{creando ? "Crear cuenta" : "Entrar"}</h2>
        <p className="mt-1 text-sm text-suave">
          {creando
            ? "Tu cuenta nueva queda como Lector hasta que un administrador te dé permisos."
            : "Escribe tu correo y tu contraseña."}
        </p>

        <form onSubmit={enviar} className="mt-6 flex flex-col gap-3">
          {creando && (
            <>
              <label htmlFor="nombre" className="etiqueta-campo">Nombre completo</label>
              <input
                id="nombre"
                required
                autoComplete="name"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="campo"
              />
            </>
          )}

          <label htmlFor="correo" className="etiqueta-campo">Correo de trabajo</label>
          <input
            id="correo"
            type="email"
            required
            autoComplete="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            className="campo"
            placeholder="nombre@empresa.com"
          />

          <label htmlFor="clave" className="etiqueta-campo">Contraseña</label>
          <div className="relative">
            <input
              id="clave"
              type={verClave ? "text" : "password"}
              required
              minLength={creando ? 8 : undefined}
              autoComplete={creando ? "new-password" : "current-password"}
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              className="campo pr-11"
            />
            <button
              type="button"
              onClick={() => setVerClave((v) => !v)}
              aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={verClave}
              title={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
              className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-suave hover:text-charcoal"
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {verClave ? (
                  <>
                    {/* ojo tachado: la contraseña está visible, al pulsar se oculta */}
                    <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </>
                ) : (
                  <>
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </>
                )}
              </svg>
            </button>
          </div>
          {creando && <p className="text-xs text-suave">Mínimo 8 caracteres.</p>}

          <button className="boton mt-1 py-2.5">{creando ? "Crear cuenta" : "Entrar"}</button>
        </form>

        <p className="mt-6 text-sm text-suave">
          {creando ? "¿Ya tienes cuenta? " : "¿Aún no tienes cuenta? "}
          <button
            type="button"
            onClick={() => cambiarModo(creando ? "entrar" : "crear")}
            className="boton-secundario boton-chico ml-1"
          >
            {creando ? "Entrar" : "Crear una"}
          </button>
        </p>
      </main>
    </div>
  );
}
