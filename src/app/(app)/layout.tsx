import { perfilActual, esAdmin } from "@/lib/sesion";
import { ROLES } from "@/lib/tipos";
import { Navegacion } from "@/components/Navegacion";
import { BotonSalir } from "@/components/BotonSalir";
import { MenuMovil } from "@/components/MenuMovil";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const perfil = await perfilActual();
  const rol = ROLES.find((r) => r.valor === perfil.rol)?.etiqueta;
  const iniciales = perfil.nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  const enlaces = [
    { href: "/", texto: "Resumen" },
    { href: "/ramas", texto: "Ramas" },
    { href: "/despliegues", texto: "Despliegues" },
    { href: "/ramas/por-documentar", texto: "Por documentar" },
    ...(esAdmin(perfil) ? [{ href: "/usuarios", texto: "Usuarios y roles" }] : []),
  ];

  return (
    <div className="grid min-h-screen grid-cols-1 md:grid-cols-[240px_1fr]">
      {/* Barra lateral: solo en pantallas medianas y grandes */}
      <aside className="hidden flex-col bg-charcoal text-white md:sticky md:top-0 md:flex md:h-screen">
        <div className="border-b border-white/15 px-5 py-5">
          <p className="text-[15px] font-bold tracking-tight">Registro de ramas</p>
          <p className="mt-0.5 text-xs text-white/70">Control de despliegues</p>
        </div>
        <div className="py-2">
          <Navegacion enlaces={enlaces} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-borde bg-superficie px-4 py-2.5 md:justify-end md:px-10">
          {/* Celular: botón de hamburguesa + nombre de la app */}
          <div className="flex min-w-0 items-center gap-3 md:hidden">
            <MenuMovil enlaces={enlaces} nombre={perfil.nombre} email={perfil.email} rol={rol} />
            <p className="truncate text-[15px] font-bold tracking-tight">Registro de ramas</p>
          </div>

          {/* Escritorio: datos de la persona y cerrar sesión */}
          <div className="hidden min-w-0 text-right leading-tight md:block">
            <p className="truncate text-[13px] font-bold">{perfil.nombre}</p>
            <p className="truncate text-xs text-suave">
              {rol} · {perfil.email}
            </p>
          </div>
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center bg-charcoal text-xs font-bold text-white"
          >
            {iniciales}
          </span>
          <div className="hidden md:block">
            <BotonSalir />
          </div>
        </header>
        <main className="min-w-0 px-4 py-6 md:px-10 md:py-8">{children}</main>
      </div>
    </div>
  );
}
